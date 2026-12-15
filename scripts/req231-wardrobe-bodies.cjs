// Build additional skirt, boot, sleeve and cloak geometry without changing
// the released skins, their customization choices or their original motions.
'use strict';
const {out,prev,read,save}=require('./req231-wardrobe-scan.cjs');
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const {openLocal,BUILD,SRC}=require('../design-plans/req231-trading-post/check-client.cjs');
const room='../design-plans/req229-dressing-room/';
const {exportBody}=require(room+'mesh.cjs');
const {applyFace}=require(room+'face.cjs');
const {bindings}=require(room+'motion-export.cjs');
const cache=path.join(out,'texture'),bundle=path.join(out,'export/wardrobe');
const bodies=path.join(bundle,'assets'),custom=path.join(bodies,'custom');
const inputs=read(path.join(out,'inputs.json'));
const roster=['base','base-extra','base-special'].flatMap(file=>read(path.join(prev,file+'.json')).characters);
const modelFor=(id)=>roster.find(ch=>ch.raceId+'-'+ch.sex===id);
const loadOld=()=>read(path.join(prev,'public/index.json'));
const json=(file,data)=>fs.writeFileSync(file,JSON.stringify(data));
const readMotion=id=>{
  const raw=zlib.gunzipSync(fs.readFileSync(path.join(prev,'public/motion',id+'.bin')));
  const n=raw.readUInt32LE(0);
  return {meta:JSON.parse(raw.toString('utf8',4,n+4)),weights:raw.subarray(n+4)};
};
async function body(source,ch){
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const SKEL=require(path.join(SRC,'3D/loaders/SKELLoader.js'));
  async function load(id,Loader=M2){
    const m=new Loader(await source.getFile(id,false,true,false));await m.load();
    return m;
  }
  const model=await load(ch.modelId);
  const rig=model.skeletonFileID?await load(model.skeletonFileID,SKEL):model;
  const skeleton=rig.parent_skel_file_id?await load(rig.parent_skel_file_id,SKEL):rig;
  return {model,bones:skeleton.bones,load};
}
async function main(){
  const index=loadOld();
  assert(index.build===BUILD&&inputs.build===BUILD);
  for(const folder of [cache,custom,path.join(out,'body'),path.join(bundle,'motion')])fs.mkdirSync(folder,{recursive:true});
  for(const name of fs.readdirSync(path.join(prev,'textures'))){
    const file=path.join(cache,name);
    if(name.endsWith('.webp')&&!fs.existsSync(file))fs.copyFileSync(path.join(prev,'textures',name),file);
  }
  const source=await openLocal();
  const shapes=new Set(Object.values(inputs.clothes.items).flatMap(c=>c.geosets||[]).filter(g=>g>0&&g<10000));
  for(const c of index.characters){
    const {id}=c,ch=modelFor(id);
    const {model,bones}=await body(source,ch);
    const raw=Float32Array.from(model.vertices);
    await applyFace(source,model,ch);
    const skin=await model.getSkin(0);
    const defs=read(path.join(prev,'public/custom',id+'.json'));
    const shapeSet=new Set([...shapes,...c.sections.map(s=>s.geo)]);
    const original=new Set(c.sections.map(s=>s.geo));
    c.sections=await exportBody(source,ch,model,cache,path.join(bodies,id+'.glb'),shapeSet);
    assert([...original].every(g=>c.sections.some(s=>s.geo===g)),id+' lost shape');
    const customGeo=[...new Set(defs.sections.filter(s=>!s.part&&s.base).map(s=>s.geo))];
    const oldSections=defs.sections;
    defs.sections=await exportBody(source,{...ch,parts:defs.parts,geosets:customGeo,customParts:true},model,cache,path.join(custom,id+'.glb'),shapeSet);
    assert(oldSections.every(s=>defs.sections.some(t=>t.geo===s.geo&&t.part===s.part&&t.type===s.type&&t.base===s.base)),id+' lost customization');
    json(path.join(custom,id+'.json'),defs);
    const used=new Set(),visible=new Set(c.sections.map(s=>s.geo));
    for(const sub of skin.subMeshes)if(visible.has(sub.submeshID)&&!original.has(sub.submeshID)){
      for(let i=sub.triangleStart;i<sub.triangleStart+sub.triangleCount;i++)used.add(skin.indices[skin.triangles[i]]);
    }
    const extra=bindings(bones);
    extra.add(model,raw,used);
    fs.writeFileSync(path.join(out,'body',id+'.bin'),extra.pack());
    json(path.join(out,'body',id+'.json'),c.sections);
    console.log(id,'shapes',original.size,'->',visible.size,'extra vertices',used.size);
  }
  save('bodies.json',index);
}
module.exports={body,modelFor,loadOld,readMotion,json,bundle,bodies,cache,inputs};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
