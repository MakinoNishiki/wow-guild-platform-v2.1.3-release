'use strict';
// Offline overlay for the single validated human body from REQ-228. A model
// for this body alone does not enable the multi-race dressing room.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {gzipSync,gunzipSync}=require('node:zlib');
const {openLocal,BUILD,SRC}=require('./build-sockets.cjs');
const {tableReader,groupFiles}=require('../req231-trading-post/scan-appearances.cjs');
const {scan,resolve}=require('../req229-dressing-room/clothes.cjs');
const {createAttacher}=require('../req229-dressing-room/attach.cjs');
const {bindings}=require('../req229-dressing-room/motion-export.cjs');
const {compact,packStaticGroups,texture}=require('../req229-dressing-room/mesh.cjs');
const {outsideCheckout}=require('../../lib/trading-post/release.cjs');
const {body,modelFor}=require('../../scripts/req231-wardrobe-bodies.cjs');
const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
const preview=path.join(local,'preview/loot-refresh');
const release=path.join(local,'releases/req228/766c44dc56a1/public');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const dest=path.join(preview,'appearance/armor'),cache=path.join(dest,'cache');
const labels=new Map([[4,'随机'],[0,'普通'],[1,'英雄'],[3,'史诗']]);
const slots={'头部':[1],'肩部':[3],'胸部':[5,20],'腰部':[6],'腿部':[7],'脚部':[8],'腕部':[9],'手部':[10],'背部':[16]};
async function candidates(db){
  const {aliases}=read(path.join(preview,'journal.json'));
  const known=new Set(read(path.join(release,'catalog.json')).items.map(x=>x.id));
  const catalog=read(path.join(preview,'catalog.json'));
  const outfits=new Map(catalog.rows.filter(x=>slots[x.slot]&&!known.has(x.id)).map(x=>[aliases[x.id]||x.id,x]));
  const items=await db('Item'),looks=await db('ItemAppearance'),displays=await db('ItemDisplayInfo');
  const mods=[...(await db('ItemModifiedAppearance')).getAllRows().values()].filter(x=>outfits.has(x.ItemID));
  const rows=[];
  for(const [id,item] of outfits){
    const inv=items.getRow(id)?.InventoryType;
    if(!slots[item.slot].includes(inv))continue;
    const found=mods.filter(m=>m.ItemID===id);
    for(const mod of found){
      const mode=mod.ItemAppearanceModifierID;
      if(found.length>1&&(item.source==='dungeon'?mode!==0:!labels.has(mode)))continue;
      if(found.filter(m=>m.ItemAppearanceModifierID===mode).length!==1)continue;
      const difficulty=item.source==='dungeon'||found.length===1?'基础':labels.get(mode);
      const displayId=looks.getRow(mod.ItemAppearanceID)?.ItemDisplayInfoID;
      const display=displays.getRow(displayId);
      if(!display)continue;
      const models=[];
      for(const [slot,modelResourceId] of display.modelResources.entries()){
        if(modelResourceId)models.push({slot,modelResourceId,materialResourceId:display.modelMaterials[slot]});
      }
      rows.push({original:id,name:item.name,itemId:1000000+mod.ID,source:mod.ID,displayId,models,part:item.slot,difficulty,inventory:inv,
        cape:item.slot==='背部'?display.modelMaterials[0]:0});
    }
  }
  const components=rows.flatMap(x=>x.models);
  const meshes=groupFiles(await db('ModelFileData'),new Set(components.map(x=>x.modelResourceId)));
  const textureDB=await db('TextureFileData');
  const textures=groupFiles(textureDB,new Set(components.map(x=>x.materialResourceId)),true);
  for(const c of components){
    c.modelIds=meshes.get(c.modelResourceId)||[];
    c.textureIds=textures.get(c.materialResourceId)||[];
  }
  // Remove only variants whose own diffuse map is absent. The shared scanner
  // deliberately rejects the entire batch if any required texture is absent.
  const valid=new Set([...textureDB.getAllRows().values()].filter(t=>!t.usage).map(t=>t.resource));
  const WDC=require(path.join(SRC,'db/WDCReader.js'));
  const {NonInlineID,UInt32,Relation}=require(path.join(SRC,'db/FieldType.js'));
  const table=new WDC('DBFilesClient/ItemDisplayInfoMaterialRes.db2');
  table.loadSchema=async hash=>{
    assert.equal(hash,'AA462C0E');
    table.idField='ID';
    for(const [name,type] of Object.entries({ID:NonInlineID,section:UInt32,resource:UInt32,displayId:Relation}))table.schema.set(name,type);
  };
  await table.parse();
  const invalid=new Set([...table.getAllRows().values()].filter(t=>!valid.has(t.resource)).map(t=>t.displayId));
  const bad=rows.filter(r=>invalid.has(r.displayId)||(r.cape&&!valid.has(r.cape)));
  return {rows:rows.filter(r=>!bad.includes(r)),bad};
}
// Some rigid helmets, buckles and shoulders have no base material on group
// zero. Only use the group explicitly selected by the client's attachment
// index, never the entire SKIN or the alternate tint at *02.
function rigidSections({row,display,skin,type,standard}){
  if(type!==0)return standard;
  const ids=new Set(skin.subMeshes.filter(x=>x.triangleCount).map(x=>x.submeshID));
  const family={头部:27,腰部:18,肩部:26}[row.part];
  const selected=display.attachmentGeosets.find(x=>Math.floor(x/100)===family);
  if(!selected||!ids.has(selected))return standard;
  if(ids.size===1)return [selected];
  const reviewed=[84489,84491,84978].includes(row.models[0]?.modelResourceId);
  if(reviewed&&[...ids].every(x=>x===0||Math.floor(x/100)===family))return [0,selected];
  return standard;
}
async function fitAttachments(attach,args,part,models){
  let inactive=0;
  args.sections=config=>{
    // Mechagnomes preserve the hip atlas. These race-specific collection
    // files contain other slots but no relevant leg or belt region. Retain
    // the actual hip diffuse maps and the separately attached belt buckle.
    const mechanicalLeg=part==='腿部'&&models.length===1&&
      [82253,81712,84348,82835].includes(models[0].modelResourceId);
    const mechanicalBelt=part==='腰部'&&models.length===2&&
      models[0].modelResourceId===82043&&models[1].modelResourceId===82553;
    if(args.raceId===37&&config.type===1&&(mechanicalLeg||mechanicalBelt)&&
      config.display.sections.some(s=>s.section===5)&&
      config.skin.subMeshes.every(s=>!s.triangleCount||!config.display.attachmentGeosets.includes(s.submeshID))){
      inactive++;
      return null;
    }
    // 84348 also contains shirt, trouser and chest regions. On bodies
    // without foot geometry, the native boot is the 506 shin plus its two
    // diffuse layers. Do not attach these unrelated parts or borrow feet.
    if(part==='脚部'&&models.length===1&&models[0].modelResourceId===84348&&
      config.type===1&&args.shinOnly&&config.display.attachmentGeosets.includes(2001)&&
      config.skin.subMeshes.every(s=>!s.triangleCount||[801,1301,2201].includes(s.submeshID))){
      inactive++;
      return null;
    }
    // The companion mesh 80533 contains gloves, boots and leg plates
    // only. None belongs to this helmet's selected attachment groups.
    if(part==='头部'&&models[1]?.modelResourceId===80533&&config.type===1&&
      config.skin.subMeshes.every(s=>!s.triangleCount||!config.display.attachmentGeosets.includes(s.submeshID))){
      inactive++;
      return null;
    }
    return rigidSections(config);
  };
  const groups=await attach(args);
  assert.equal(groups.length+inactive,models.length,'unresolved body component');
  return groups;
}
module.exports={candidates,fitAttachments};
async function build(){
  for(const dir of [dest,cache]){
    fs.mkdirSync(dir,{recursive:true});
    outsideCheckout(path.resolve(__dirname,'../..'),fs.realpathSync.native(dir));
  }
  const source=await openLocal(),{rows,bad}=await candidates(tableReader(source));
  const index=read(path.join(release,'wardrobe/index.json'));
  // The active item DB and the exported avatar have separate versions.
  // scan() verifies each DB2 layout hash, then we validate the rig and slots.
  assert.equal(BUILD,'12.1.7.71535');
  const clothes=await scan({source,rows,additionalSlots:{腕部:[9,[]]}});
  assert.equal(clothes.build,index.build);
  const attach=await createAttacher(source,{clothes,scan:{build:index.build,rows},embedded:true,singleBack:true});
  const id='1-0',ch=modelFor(id),character=index.characters.find(x=>x.id===id);
  const {model,bones,load}=await body(source,ch);
  const previous=process.argv.includes('--retry')?read(path.join(dest,'index.json')):null;
  if(previous)assert(previous.build===BUILD&&previous.avatar===index.build);
  const raw=gunzipSync(fs.readFileSync(path.join(previous?dest:path.join(release,'wardrobe/motion'),id+'.bin')));
  const offset=4+raw.readUInt32LE(0),meta=JSON.parse(raw.toString('utf8',4,offset));
  assert(meta.id===id&&meta.bones.length===bones.length&&meta.version===2);
  const skin=bindings(bones),used=new Map(),available=new Set(character.sections.map(s=>s.geo));
  const layout=clothes.layouts[ch.layoutId];
  const ready=previous?.rows||[],skipped=bad.map(r=>({id:r.original,key:r.itemId,why:'missing diffuse map'}));
  const done=new Set(ready.map(r=>r.key));
  console.log('Preparing',rows.length,'armor variants');
  for(const {original,name,itemId,source:src,part,models,difficulty} of rows){
    if(done.has(itemId))continue;
    try{
      const piece=clothes.items[itemId],args={model,raceId:ch.raceId,sex:ch.sex,itemId,modelFallback:ch.modelFallback};
      assert(!index.items[itemId]&&!character.hiddenSlots.includes(part)&&Number.isInteger(piece.layer));
      const groups=await fitAttachments(attach,args,part,models);
      const layers=[];
      for(const {fileId,section} of resolve(clothes,itemId,ch.raceId,ch.sex,ch.textureFallback?.raceId)){
        const {x,y,w,h}=layout.sections[section];
        layers.push({file:await texture(source,fileId,dest),rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height]});
      }
      const shapes=piece.geosets.filter(g=>available.has(g));
      const cape=!groups.length&&piece.capeFileId?await texture(source,piece.capeFileId,dest):null;
      assert(!cape||shapes.some(g=>Math.floor(g/100)===15),'missing cape');
      assert(groups.length||layers.length||cape,'empty armor');
      let mesh=null;
      if(groups.length){
        mesh=id+'-'+itemId+'.glb';
        const glb=await packStaticGroups(source,groups.map(compact),cache);
        assert(glb.toString('ascii',0,4)==='glTF'&&glb.readUInt32LE(8)===glb.length);
        fs.writeFileSync(path.join(dest,mesh),glb);
        meta.parts[itemId]=groups.flatMap(g=>{
          if(g.attachmentId==null){
            if(!used.has(g.modelId))used.set(g.modelId,new Set());
            for(const p of g.parts)for(const v of p.indices)used.get(g.modelId).add(v);
          }else assert(meta.points[g.attachmentId]);
          return g.parts.map(()=>g.attachmentId);
        });
      }
      ready.push({id:original,key:itemId,name,slot:part,difficulty,src,layer:piece.layer,
        equipment:{layers,mesh,cape,shapes,hide:attach.hideGroups(args)}});
    }catch(e){skipped.push({id:original,key:itemId,why:e.message.split('\n')[0]})}
  }
  for(const [modelId,vertices] of used)skin.add(await load(modelId),null,vertices);
  const header=Buffer.alloc(4),data=Buffer.from(JSON.stringify(meta));
  header.writeUInt32LE(data.length);
  fs.writeFileSync(path.join(dest,id+'.bin'),gzipSync(Buffer.concat([header,data,skin.pack(),raw.subarray(offset)]),{level:3}));
  fs.writeFileSync(path.join(dest,'index.json'),JSON.stringify({build:BUILD,avatar:index.build,rows:ready,skipped}));
  console.log('items',new Set(ready.map(x=>x.id)).size,'variants',ready.length,'skips',skipped.length);
  console.log(skipped.slice(0,4));
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
