'use strict';
// Strictly local. Join on Item.ID and source, never on name or icon.
// 71535 handheld base materials are additive to the reviewed REQ-228 release.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {openLocal,SRC,BUILD}=require('./build-sockets.cjs');
const {tableReader,groupFiles}=require('../req231-trading-post/scan-appearances.cjs');
const {compact,packStaticGroups}=require('../req229-dressing-room/mesh.cjs');
const {outsideCheckout}=require('../../lib/trading-post/release.cjs');

const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
const preview=path.join(local,'preview/loot-refresh');
const release=path.join(local,'releases/req228/766c44dc56a1/public');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const dest=path.join(preview,'appearance');
const cache=path.join(dest,'cache');
const labels=new Map([[4,'随机'],[0,'普通'],[1,'英雄'],[3,'史诗']]);
const known=new Set(read(path.join(release,'catalog.json')).items.map(x=>x.id));
// Inventory 21 (main hand only) can be inspected, but does not fit the
// existing share-code validator. Keep it out of the dressing room.
const inventory=[13,14,15,17,21,23,26];

async function build(){
  for(const dir of [dest,cache]){
    fs.mkdirSync(dir,{recursive:true});
    outsideCheckout(path.resolve(__dirname,'../..'),fs.realpathSync.native(dir));
  }
  const source=await openLocal(),db=tableReader(source);
  const catalog=read(path.join(preview,'catalog.json'));
  const rows=new Map(catalog.rows.filter(x=>['单手','双手','副手','副手物品','远程'].includes(x.slot)&&!known.has(x.id)).map(x=>[x.id,x]));
  const items=await db('Item'),appearances=await db('ItemAppearance'),displays=await db('ItemDisplayInfo');
  const mods=[...(await db('ItemModifiedAppearance')).getAllRows().values()].filter(x=>rows.has(x.ItemID));
  const candidates=[],skipped=[];
  for(const row of rows.values()){
    const {InventoryType:inv,SheatheType:sheath}=items.getRow(row.id);
    const found=mods.filter(m=>m.ItemID===row.id);
    const eligible=found.filter(m=>row.source==='dungeon'?m.ItemAppearanceModifierID===0||found.length===1:labels.has(m.ItemAppearanceModifierID));
    for(const mod of eligible){
      const difficulty=row.source==='dungeon'||found.length===1?'基础':labels.get(mod.ItemAppearanceModifierID);
      const display=appearances.getRow(mod.ItemAppearanceID)?.ItemDisplayInfoID;
      const data=displays.getRow(display),models=data?.modelResources.filter(Boolean);
      if(!models||models.length!==1||!inventory.includes(inv)||eligible.filter(m=>m.ItemAppearanceModifierID===mod.ItemAppearanceModifierID).length!==1){
        skipped.push({id:row.id,difficulty,why:'unverified model or slot',inv});continue;
      }
      candidates.push({id:row.id,name:row.name,type:inv===23?'副手物品':row.type,inv,sheath,
        src:mod.ID,key:1000000+mod.ID,display,difficulty,resource:models[0],material:data.modelMaterials[data.modelResources.indexOf(models[0])]});
    }
  }
  const meshes=groupFiles(await db('ModelFileData'),new Set(candidates.map(x=>x.resource)));
  const textures=groupFiles(await db('TextureFileData'),new Set(candidates.map(x=>x.material)),true);
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const result=[];
  for (const row of candidates) {
    try{
      const ids=meshes.get(row.resource),maps=textures.get(row.material);
      const embedded=!row.material&&!maps?.length;
      assert(ids?.length===1&&(embedded||maps?.length===1),'ambiguous mesh or material');
      const model=new M2(await source.getFile(ids[0],false,true,false));
      await model.load();
      const skin=await model.getSkin(0),parts=[];
      // Resource 82039 has one rigid blade (0) and its only second base
      // draw (101). Both share the same variant texture, and there is no
      // alternate 102+ geometry. Keep both as in the rigid attachment path.
      const blade=row.resource===82039&&row.inv===13&&
        skin.subMeshes.every(s=>!s.triangleCount||[0,101].includes(s.submeshID))&&
        skin.subMeshes.some(s=>s.submeshID===0&&s.triangleCount===4818);
      for(const unit of skin.textureUnits){
        const sub=skin.subMeshes[unit.skinSectionIndex];
        const blend=model.materials[unit.materialIndex].blendingMode;
        if(blend>1||!sub.triangleCount)continue;
        assert(sub.submeshID===0||(blade&&sub.submeshID===101&&sub.triangleCount===102),'variable geometry');
        const textureSlot=model.textureCombos[unit.textureComboIndex],type=model.textureTypes[textureSlot];
        const id=type===2&&!embedded?maps[0]:type===0?model.textures[textureSlot].fileDataID:0;
        assert(Number.isSafeInteger(id)&&id>0,'missing texture');
        const indices=skin.triangles.slice(sub.triangleStart,sub.triangleStart+sub.triangleCount).map(n=>skin.indices[n]);
        assert(indices.length===sub.triangleCount&&indices.length%3===0);
        parts.push({id,blend,indices});
      }
      assert(parts.length&&(embedded||parts.some(p=>p.id===maps[0])),'missing diffuse variant');
      const mesh=compact({vertices:model.vertices,normals:model.normals,uv:model.uv,parts});
      const glb=await packStaticGroups(source,[mesh],cache);
      assert(glb.toString('ascii',0,4)==='glTF'&&glb.readUInt32LE(8)===glb.length);
      fs.writeFileSync(path.join(dest,row.key+'.glb'),glb);
      result.push(row);
    }catch(e){skipped.push({id:row.id,difficulty:row.difficulty,why:e.message.slice(0,80)})}
  }
  assert.equal(new Set(result.map(x=>x.key)).size,result.length);
  const status={build:BUILD,rows:result,skipped};
  fs.writeFileSync(path.join(dest,'index.json'),JSON.stringify(status));
  console.log('items',new Set(result.map(x=>x.id)).size,'variants',result.length,'skips',skipped.length);
  console.log(skipped.reduce((t,s)=>{t[s.why]=(t[s.why]||0)+1;return t},{}));
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
