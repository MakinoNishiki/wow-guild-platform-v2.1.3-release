'use strict';
// Run offline with the approved nine-season source, gallery/public and a private
// output directory. Reads CASC and DB2, never writes to the previous release.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [looks,base,out]=process.argv.slice(2).map(x=>path.resolve(x));
const {open,req,SRC,tableReader,groupFiles}=require(path.join(looks,'models/base.cjs'));
const {readVariants,variantFor}=req('../req229-dressing-room/attach.cjs');
const {modelFor}=req('../../scripts/req231-wardrobe-bodies.cjs');
const {surface}=require('../export-fx.cjs');
const read=(dir,f)=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const notes=read(looks,'index/fx-notes.json');
const own=Object.keys(notes).filter(k=>notes[k].checks.some(c=>['untested-shader','environment-uv','missing-emissive-map'].includes(c)));
const keys=new Set(own.map(Number));
assert.equal(keys.size,148);
fs.mkdirSync(path.join(out,'draws'),{recursive:true});
const write=(f,data)=>fs.writeFileSync(path.join(out,f),JSON.stringify(data));
const family={'头部':27,'肩部':26,'腰部':18},anchors={'头部':[11],'肩部':[6,5],'腰部':[53],'背部':[12]};
function allowed(row,component,display,type,active){
  const resource=component.modelResourceId;
  if(row.held)return resource===73156?[0,401]:resource===82039?[0,101]:[0];
  if(type!==0)return display.attachmentGeosets;
  if([47039,47040].includes(resource)&&active.every(n=>n===401))return [401];
  const selected=display.attachmentGeosets.find(x=>Math.floor(x/100)===family[row.part]);
  if(selected&&active.includes(selected)&&active.every(x=>x===0||Math.floor(x/100)===family[row.part]))return [0,selected];
  return [resource===77751&&display.attachmentGeosets.includes(1801)?1801:0];
}
const round=n=>Math.round(n*1e6)/1e6;
function keysOf(model,track,divisor=1){
  const values=track?.values?.[0];
  if(!values?.length)return;
  const keys=values.map((v,i)=>[track.timestamps[0][i],...[v].flat().map(n=>round(n/divisor))]);
  const duration=model.loopMS[track.globalSeq]||model.animations?.[0]?.duration||keys.at(-1)[0];
  return {keys,duration,step:track.interpolation===0,other:track.values.slice(1).some(r=>r?.some(v=>v!==0))};
}
async function extract(){
  const source=await open(),db=tableReader(source);
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const mapper=require(path.join(SRC,'3D/ShaderMapper.js'));
  const variants=await readVariants(source);
  const mods=(await db('ItemModifiedAppearance')).getAllRows(),looksTable=await db('ItemAppearance');
  const displays=await db('ItemDisplayInfo');
  const armor=read(looks,'models/armor.json');
  const rows=armor.filter(r=>keys.has(r.itemId));
  const hands=read(looks,'models/weapon-ready.json').filter(r=>keys.has(r.key));
  const meshes=groupFiles(await db('ModelFileData'),new Set(hands.map(r=>r.resource)));
  for(const h of hands){
    const d=displays.getRow(h.display),slot=d.modelResources.indexOf(h.resource);
    assert.equal(d.modelMaterials[slot],h.material);
    assert.deepEqual(meshes.get(h.resource),h.modelIds);
    rows.push({original:h.id,itemId:h.key,source:h.src,displayId:h.display,held:true,part:'手持',
      models:[{slot,modelResourceId:h.resource,modelIds:h.modelIds}]});
  }
  assert.equal(rows.length,keys.size);
  const WDC=require(path.join(SRC,'db/WDCReader.js')),T=require(path.join(SRC,'db/FieldType.js'));
  const links=new WDC('DBFilesClient/ItemDisplayInfoModelMatRes.db2');
  links.loadSchema=async hash=>{
    assert.equal(hash,'52510D63');links.idField='ID';
    for(const [k,t] of Object.entries({ID:T.NonInlineID,resource:T.UInt32,kind:T.UInt32,slot:T.UInt32,display:T.Relation}))
      links.schema.set(k,t);
  };
  await links.parse();
  const peers=armor.filter(r=>[250023,250025,250027].includes(r.original));
  assert.equal(peers.length,12);
  const ids=new Set([...rows,...peers].map(r=>r.displayId));
  const mapped=Array.from(links.getAllRows().values()).filter(r=>ids.has(r.display));
  const textures=groupFiles(await db('TextureFileData'),new Set(mapped.map(x=>x.resource)),true);
  const mapping=new Map();
  for(const x of mapped){
    const files=textures.get(x.resource);
    if(files?.length===1)mapping.set([x.display,x.slot,x.kind].join('/'),files[0]);
  }
  const equivalents={};
  for(const r of peers){
    const mod=mods.get(r.source),d=displays.getRow(r.displayId);
    assert.equal(mod.ItemID,r.original);
    assert.equal(looksTable.getRow(mod.ItemAppearanceID).ItemDisplayInfoID,r.displayId);
    const [{modelResourceId,materialResourceId,slot}]=r.models;
    assert.equal(modelResourceId,82349);
    assert.equal(d.modelResources[slot],modelResourceId);
    assert.equal(d.modelMaterials[slot],materialResourceId);
    const links=mapped.filter(l=>l.display===r.displayId&&l.slot===slot)
      .map(l=>({kind:l.kind,resource:l.resource,files:textures.get(l.resource)}));
    equivalents[r.itemId]={display:r.displayId,modelResourceId,materialResourceId,links};
  }
  write('equivalents.json',equivalents);
  const clothes=read(looks,'models/clothes.json').items;
  const chars=read(base,'wardrobe/quick/index.json').characters;
  const bodies=new Map(chars.map(c=>[c.id,read(base,'wardrobe/quick/'+c.id+'.json').equipment]));
  const catalog=read(base,'catalog.json');
  const items=new Map(catalog.items.flatMap(i=>i.variants.map(v=>[v.key,{...v,item:i.id}])));
  const audit={},seen=new Map(),images=new Set();
  console.log('Client',source.build.Version,'material links',mapping.size);
  for(const row of rows){
    const {itemId:key,source:src,displayId:display}=row,item=items.get(key),mod=mods.get(src);
    assert.equal(mod.ItemID,row.original);
    assert.equal(item.item,row.original);
    assert.equal(item.source,src);
    assert.equal(looksTable.getRow(mod.ItemAppearanceID).ItemDisplayInfoID,display);
    const result=audit[key]={display,byBody:{},components:{}};
    const view=clothes[key];
    for(const ch of (row.held?[null]:chars)){
      if(ch&&!bodies.get(ch.id)[key]?.mesh)continue;
      const selected=result.byBody[ch?.id||'all']=[];
      for(const c of row.models){
        const id=row.held?c.modelIds[0]:variantFor(c.modelIds,variants,ch.raceId,ch.sex,
          row.part==='肩部'?c.slot:-1,modelFor(ch.id).modelFallback);
        const type=row.held||row.part==='背部'?0:view.modelTypes[c.slot];
        const point=row.held?0:type===0?anchors[row.part]?.[row.part==='背部'?0:c.slot]:null;
        const ref=id+'-'+c.slot;
        selected.push(ref);
        if(result.components[ref])continue;
        let pair=seen.get(id);
        if(!pair){
          const file=await source.getFile(id,false,true,false),model=new M2(file);await model.load();
          const start=model.md21Ofs,offset=start+file.raw.readUInt32LE(start+24);
          model.loopMS=Array.from({length:file.raw.readUInt32LE(start+20)},(_,n)=>file.raw.readUInt32LE(offset+4*n));
          pair={m:model,skin:await model.getSkin(0)};
          if(seen.size>120)seen.clear();
          seen.set(id,pair);
        }
        const {m,skin}=pair;
        const active=skin.subMeshes.filter(x=>x.triangleCount).map(x=>x.submeshID);
        const geosets=allowed(row,c,view,type,active);
        const draws=[];
        for(const [index,u] of skin.textureUnits.entries()){
          const sub=skin.subMeshes[u.skinSectionIndex];
          if(!geosets.includes(sub.submeshID)||!sub.triangleCount)continue;
          const {blendingMode:blend,flags}=m.materials[u.materialIndex],shader=u.shaderID;
          const maps=Array.from({length:u.textureCount},(_,i)=>{
            const slot=m.textureCombos[u.textureComboIndex+i],kind=m.textureTypes[slot],tex=m.textures[slot];
            const image=kind===0?tex.fileDataID:mapping.get([display,c.slot,kind].join('/'));
            const tr=m.textureTransforms[m.textureTransformsLookup[u.textureTransformComboIndex+i]];
            const weight=m.textureWeights[m.transparencyLookup[u.textureWeightComboIndex+i]];
            return {kind,image,direct:tex.fileDataID,flags:tex.flags,move:keysOf(m,tr?.translation),scale:keysOf(m,tr?.scaling),
              rotation:keysOf(m,tr?.rotation),weight:keysOf(m,weight,32767)};
          });
          const color=m.colors[u.colorIndex],tint=keysOf(m,color?.color),alpha=keysOf(m,color?.alpha,32767);
          const change=tint?.keys.some(v=>v.slice(1).some(n=>n!==1))||alpha?.keys.some(v=>v[1]!==1);
          const isExtra=blend>2||blend===2&&(maps.some(t=>t.move?.keys.length>1)||maps[0]?.weight?.keys.length>1);
          const skipped=maps.some(t=>t.rotation)||change||![2,4,7].includes(blend)||![16,20,16401,16404,32789,32801].includes(shader);
          if(blend<=1&&shader===32771&&maps.some(t=>!t.image)){
            draws.push({index,shader,blend,maps,missing:true});continue;
          }
          if(!isExtra||!skipped||point==null)continue;
          const name=id+'-'+index+'.json';
          {
            const data=surface(m,skin,sub,maps.length>1);
            const indices=new Set();
            for(let i=sub.triangleStart;i<sub.triangleStart+sub.triangleCount;i++)indices.add(skin.indices[skin.triangles[i]]);
            data.normals=[...indices].flatMap(i=>m.normals.slice(3*i,3*i+3).map(round));
            const rigid=[...indices].map(i=>m.boneIndices[4*i]);
            if(rigid.some(i=>m.bones[i]&&((m.bones[i].flags&0x78)||
              ['translation','rotation','scale'].some(k=>m.bones[i][k]?.values?.[0]?.length>1)))){
              data.joints=[...new Set(rigid)].map(i=>{
                const b=m.bones[i];
                return {index:i,pivot:b.pivot.map(round),flags:b.flags&0x78,parent:b.parentBone,
                  translate:keysOf(m,b.translation),rotation:keysOf(m,b.rotation),scale:keysOf(m,b.scale)};
              });
              data.bones=rigid;
              data.single=[...indices].every(i=>m.boneWeights[4*i]===255);
            }
            assert.equal(data.normals.length*5,data.vertices.length*3);
            write('draws/'+name,data);
          }
          const vs=mapper.getVertexShader(maps.length,shader<<16>>16);
          const ps=mapper.getPixelShader(maps.length,shader);
          draws.push({index,name,shader,vs,ps,blend,flags,maps,tint,alpha});
          if(ps!=='Combiners_Mod_Depth'&&!(alpha&&!alpha.other&&alpha.keys.every(k=>k[1]===0))){
            for(const map of maps)if(map.image)images.add(map.image);
          }
        }
        result.components[ref]={id,point,draws};
      }
    }
  }
  write('audit.json',audit);
  console.log('Audited',Object.keys(audit).length,'texture count',images.size);
  const {texture}=require(path.join(looks,'models/mesh.cjs'));
  const target=path.join(out,'public/wardrobe/assets/effects');
  fs.mkdirSync(target,{recursive:true});
  for(const id of images)if(!fs.existsSync(path.join(base,'wardrobe/assets/effects/t-'+id+'.webp')))await texture(source,id,target);
}
extract().catch(err=>{console.error(err);process.exitCode=1});
