// REQ-229. Offline clothing effects and hand slots, derived from the same retail build.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {folder,products}=require('../req231-trading-post/models.cjs');
const {openLocal,SRC,BUILD}=require('../req231-trading-post/check-client.cjs');
const {readVariants,variantFor,anchors}=require('./attach.cjs');
const {texture}=require('./mesh.cjs');
const wd=path.resolve(folder,'../../req229',BUILD), out=path.join(wd,'public/effects');
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const db=path.resolve(__dirname,'../../scripts/decor/out/room-data');
async function handItems(source,extra) {
  const WDC=require(path.join(SRC,'db/WDCReader.js')),BufferWrapper=require(path.join(SRC,'buffer.js'));
  const tables=new Map(json(path.join(db,'manifest.json')).map(t=>[t.tableName,t.db2FileDataID]));
  const previous=source.getVirtualFileByName, get=source.cache.getFile;
  const acc=[];
  try {
    source.getVirtualFileByName=name=>source.getFile(tables.get(path.basename(name,'.db2')),true,true,false);
    source.cache.getFile=async name=>new BufferWrapper(fs.readFileSync(path.join(db,path.basename(name))));
    const item=new WDC('DBFilesClient/Item.db2');await item.parse();
    const modified=new WDC('DBFilesClient/ItemModifiedAppearance.db2');await modified.parse();
    const byItem=new Map();
    for(const mod of modified.getAllRows().values()) if(mod.ItemAppearanceModifierID===0) {
      byItem.set(mod.ItemID,byItem.has(mod.ItemID)?null:mod.ID);
    }
    const seen=new Set();
    for (const p of [...products,...extra]) {
      if(seen.has(p.id)) continue;
      seen.add(p.id);
      const row=item.getRow(p.id), inv=row.InventoryType;
      if(![13,14,15,17,21,22,23,25,26].includes(inv)) continue;
      assert(fs.existsSync(path.join(folder,p.dir||'',p.id+'.glb')));
      acc.push({id:p.id,name:p.name,type:p.clientType||p.type,inv,sheath:row.SheatheType,source:byItem.get(p.id),...(p.dir?{archive:true}:{})});
    }
  } finally {source.getVirtualFileByName=previous;source.cache.getFile=get}
  assert.equal(acc.filter(h=>!h.archive).length,13);
  return acc;
}
const round=n=>+n.toFixed(5);
function keyframes(track) {
  const keys=track?.timestamps?.[0], values=track?.values?.[0];
  if(!keys?.length||!values?.length) return;
  const frames=[];
  for(let i=0;i<keys.length;i++) {
    if(i%3&&i<keys.length-1) continue;
    const val=values[i];
    frames.push([keys[i],...(Array.isArray(val)?val.slice(0,2):[val/32767]).map(round)]);
  }
  return frames;
}
async function layers(source,modelId,skinColor) {
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js')), model=new M2(await source.getFile(modelId,false,true,false));
  await model.load();
  const skin=await model.getSkin(0), list=[];
  for(const unit of skin.textureUnits) {
    const section=skin.subMeshes[unit.skinSectionIndex], blend=model.materials[unit.materialIndex].blendingMode;
    if(![2,3,4].includes(blend)||!section.triangleCount) continue;
    const images=[];
    for(let i=0;i<unit.textureCount;i++) {
      const slot=model.textureCombos[unit.textureComboIndex+i],kind=model.textureTypes[slot];
      const file=kind===0?model.textures[slot]?.fileDataID:kind===2?skinColor:null;
      // A missing primary mask cannot be replaced with the scrolling second
      // image. Treating that as the base draws rectangles outside the model.
      if (!file) {if(i===0) break;continue}
      const tr=model.textureTransforms[model.textureTransformsLookup[unit.textureTransformComboIndex+i]];
      images.push({file:await texture(source,file,out),move:keyframes(tr?.translation)});
    }
    if(!images.length) continue;
    const vertices=[],indices=[],map=new Map();
    for(const t of skin.triangles.slice(section.triangleStart,section.triangleStart+section.triangleCount)) {
      const n=skin.indices[t];
      if(!map.has(n)) {
        map.set(n,map.size);
        vertices.push(...model.vertices.slice(3*n,3*n+3).map(round),round(model.uv[2*n]),round(1-model.uv[2*n+1]));
      }
      indices.push(map.get(n));
    }
    const weight=model.textureWeights[model.transparencyLookup[unit.textureWeightComboIndex]];
    list.push({vertices,indices,blend,images,alpha:keyframes(weight)});
  }
  return list;
}
async function run() {
  fs.mkdirSync(out,{recursive:true});
  const scan=json(path.join(folder,'appearances.json'));
  assert.equal(scan.build,BUILD);
  const archive=require('../req231-trading-post/archive.cjs')({strict:true});
  const extra=archive.rows.filter(r=>r.dir==='history-models').concat([...archive.groupPieces.values()]);
  if(extra.length) {
    const past=json(path.join(folder,'history-models','appearances.json'));
    assert.equal(past.build,BUILD);
    if(archive.groupPieces.size) past.rows.push(...json(path.join(folder,'history-models','groups.json')).appearances);
    scan.rows.push(...past.rows.filter(r=>extra.some(p=>p.id===r.itemId)).map(r=>({...r,archive:true})));
  }
  const source=await openLocal(), hands=await handItems(source,extra), variants=await readVariants(source);
  const characters=['base','base-extra','base-special'].flatMap(k=>json(path.join(wd,k+'.json')).characters).filter(c=>c.raceId!==52);
  const refs={}, files=new Map();
  for(const row of scan.rows) {
    const hand=hands.find(h=>h.id===row.itemId);
    if(!hand&&(row.archive||!anchors[row.part])) continue;
    if(!row.models.some(m=>m.draws.some(d=>d.blend>1))) continue;
    const refsForItem={};
    for(const c of (hand?[null]:characters)) {
      const ref=[];
      for(const m of row.models) {
        const modelId=hand?m.modelId:variantFor(m.modelIds,variants,c.raceId,c.sex,row.part==='肩部'?m.slot:-1,c.modelFallback);
        if(!modelId) continue;
        const skin=m.textureIds[0]||m.baseTextureId;
        if(!skin)continue;
        const key=modelId+'-'+skin;
        if(!files.has(key)) {
          let effect;
          try {effect=await layers(source,modelId,m.textureIds[0])} catch(error) {
            if(!row.archive) throw error;
            console.warn('附加图层不可读',row.itemId,error.message);continue;
          }
          if(effect.length) fs.writeFileSync(path.join(out,key+'.json'),JSON.stringify(effect));
          files.set(key,effect.length);
        }
        if(files.get(key)) ref.push({key,point:hand?0:anchors[row.part][m.slot]});
      }
      if(ref.length) refsForItem[hand?'all':c.raceId+'-'+c.sex]=ref;
    }
    if(Object.keys(refsForItem).length) refs[row.itemId]=refsForItem;
  }
  console.log(hands.length,'handheld appearances',Object.keys(refs).length,'items with effects',files.size,'variants');
  fs.writeFileSync(path.join(out,'index.json'),JSON.stringify({build:BUILD,hands,refs}));
}
run().catch(e=>{console.error(e);process.exitCode=1});
