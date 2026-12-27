// Local-only, read-only client audit. Uses the historical nine-looks exporter
// and writes a new overlay beside it. Never open production files for writing.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {gunzipSync,gzipSync}=require('node:zlib');
const wb=path.join(process.env.LOCALAPPDATA,'WoWButler');
const root=path.join(wb,'preview/nine-check-191/body'),base=path.join(wb,'releases/req228/4aa20137ccd2/public');
const hist=path.join(wb,'preview/nine-looks/models');
const {req,read,open,SRC}=require(path.join(hist,'base.cjs'));
const {compact,packStaticGroups}=require(path.join(hist,'mesh.cjs'));
const {modelFor}=req('../../scripts/req231-wardrobe-bodies.cjs');
const {readVariants,variantFor}=req('../req229-dressing-room/attach.cjs');
const json=file=>JSON.parse(fs.readFileSync(path.join(base,file)));
const hash=b=>createHash('sha256').update(b).digest('hex');
const out=(f,b)=>{
  const name=path.join(root,f);assert(name.startsWith(root+path.sep));
  fs.mkdirSync(path.dirname(name),{recursive:true});
  fs.writeFileSync(name,Buffer.isBuffer(b)?b:JSON.stringify(b));
};
const data=read('armor.json'),pieces=read('clothes.json').items;
const targets=data.filter(a=>a.models.some(x=>x.modelResourceId===73037));
assert.equal(targets.length,16);
const actorIds=['7-0','37-0'];
const labels={腰部:[1801],胸部:[2201],腿部:[1101],手部:[401,2301]};

// Every triangle must map to one and only one logical section. No rounding,
// proximity, index-range or bone guesses. Classifiers never supply vertices.
async function partition(load){
  async function scan(id){
    const m=await load(id),s=await m.getSkin(0),faces=[];
    for(const p of s.subMeshes) {
      const n=s.triangles.slice(p.triangleStart,p.triangleStart+p.triangleCount).map(i=>s.indices[i]);
      for(let j=0;j<n.length;j+=3){
        const face=Array.from(n.slice(j,j+3));assert.equal(face.length,3);
        const key=face.map(i=>m.uv[2*i]+','+m.uv[2*i+1]).sort().join(';');
        faces.push({key,face,group:p.submeshID});
      }
    }
    assert.equal(faces.length,4930);
    return {m,faces};
  }
  const cls=async id=>{
    const {faces}=await scan(id),map=new Map();
    for(const {key,group} of faces){
      if(!map.has(key))map.set(key,{group,count:0});
      assert.equal(map.get(key).group,group);
      map.get(key).count++;
    }
    return map;
  };
  const a=await cls(5653312),b=await cls(5653315);
  assert.deepEqual(a,b);
  const {m,faces}=await scan(5653311);
  const groups=new Map();
  for(const {key,face,group} of faces){
    assert.equal(group,2201);
    const entry=a.get(key);
    assert(entry&&entry.count>0);
    entry.count--;
    if(!groups.has(entry.group))groups.set(entry.group,[]);
    groups.get(entry.group).push(...face);
  }
  assert([...a.values()].every(t=>t.count===0));
  assert.deepEqual(Object.fromEntries([...groups].map(([g,n])=>[g,n.length/3])),
    {401:1372,501:1228,1101:984,1801:550,2001:204,2201:212,2301:380});
  return {model:m,groups};
}
async function main(){
  const source=await open(),variants=await readVariants(source);
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const load=async id=>{
    const m=new M2(await source.getFile(id,false,true,false));
    await m.load();return m;
  };
  const {model,groups}=await partition(load);
  const skin=await model.getSkin(0);
  assert.equal(skin.fileDataID,5753851);
  assert.equal(model.materials[skin.textureUnits[0].materialIndex].blendingMode,0);
  const index=json('wardrobe/index.json'),catalog=json('catalog.json'),fx=json('wardrobe/effects/index.json').refs.raid;
  const actors=index.characters.filter(c=>actorIds.includes(c.id));
  assert.deepEqual(actors.map(x=>x.id),actorIds);
  const cache=path.join(root,'cache');
  fs.mkdirSync(cache,{recursive:true});
  const changes=[],materials=[],patch=[],meshes=new Map();
  for(const c of actors){
    const old=gunzipSync(fs.readFileSync(path.join(base,'wardrobe/motion',c.id+'.bin')));
    const offset=4+old.readUInt32LE(0),meta=JSON.parse(old.subarray(4,offset));
    assert.equal(meta.id,c.id);
    const fallback=modelFor(c.id).modelFallback;
    if(c.id==='37-0')assert.deepEqual(fallback,{raceId:7,sex:0});
    for(const a of targets){
      const {part,itemId:key}=a,component=a.models[0];
      if(c.hiddenSlots.includes(part)){assert.equal(part,'手部');assert(!c.equipment[key]);continue}
      assert.equal(variantFor(component.modelIds,variants,c.raceId,c.sex,-1,fallback),5653311);
      assert(component.modelIds.includes(5653312)&&component.modelIds.includes(5653315));
      const sections=pieces[key].attachmentGeosets.filter(g=>groups.has(g));
      assert.deepEqual(sections,labels[part]);
      const texture=component.textureIds[0];
      const chest=targets.find(t=>t.part==='胸部'&&t.models[0].textureIds[0]===texture);
      assert(chest&&chest.difficulty===a.difficulty);
      const parts=sections.map(g=>({id:texture,blend:0,indices:groups.get(g)}));
      if(!meshes.has(key)){
        const pack=async parts=>packStaticGroups(source,[compact({
          vertices:model.vertices,normals:model.normals,uv:model.uv,parts
        })],cache);
        // The same actor's unsplit model and texture must reproduce the
        // existing full geometry byte-for-byte before extracting any slots.
        const all=skin.triangles.map(n=>skin.indices[n]);
        const complete=await pack([{id:texture,blend:0,indices:all}]);
        const prior=json('wardrobe/quick/'+c.id+'.json').equipment[chest.itemId].mesh;
        assert.equal('a-'+hash(complete)+'.glb',prior);
        const bytes=await pack(parts),name='a-'+hash(bytes)+'.glb';
        out('public/wardrobe/assets/'+name,bytes);meshes.set(key,name);
      }
      const prev=c.equipment[key],recovered=!prev;
      if(recovered)assert(part==='腰部'&&key!==1224965);
      const next=prev||{layers:[],cape:null,shapes:pieces[key].geosets.filter(g=>c.sections.some(x=>x.geo===g)),hide:[]};
      next.mesh=meshes.get(key);c.equipment[key]=next;
      meta.parts[key]=parts.map(()=>null);
      changes.push({body:c.id,id:a.original,key,part,modelId:5653311,skin:5753851,texture,sections,
        triangles:parts.reduce((s,t)=>s+t.indices.length/3,0),mesh:next.mesh,recovered});
    }
    // All positions, normals and weights were already present in the full
    // 2201 model. Change only the draw-to-attachment metadata.
    const metaBytes=Buffer.from(JSON.stringify(meta)),h=Buffer.alloc(4);
    h.writeUInt32LE(metaBytes.length);
    out('public/wardrobe/motion/'+c.id+'.bin',gzipSync(Buffer.concat([h,metaBytes,old.subarray(offset)]),{level:2}));
    out('public/wardrobe/quick/'+c.id+'.json',c);
  }
  assert.equal(changes.length,28);assert.equal(changes.filter(x=>x.recovered).length,6);
  for(const a of targets){
    const {itemId:key,original:id}=a;
    const bodies=index.characters.filter(c=>c.equipment[key]).map(c=>c.id);
    const m=fx[key].material;
    assert(m&&m.emissive&&m.env);
    const addBodies=actorIds.filter(id=>bodies.includes(id)&&m.bodies&&!m.bodies.includes(id));
    if(addBodies.length)materials.push({key,addBodies});
    if(!changes.some(t=>t.key===key&&t.recovered))continue;
    assert.equal(bodies.length,52);
    index.items[key].bodies=bodies;
    const offer=index.offers.find(x=>x.id===key);assert.deepEqual(offer.items,[key]);offer.bodies=bodies;
    const v=catalog.items.find(i=>i.id===id).variants.find(v=>v.key===key);
    assert.equal(v.bodyCount,50);
    patch.push({id,key,bodyCount:bodies.length,previewNote:null,removeWardrobeBodies:true});
  }
  const characters=index.characters.map(c=>({id:c.id,raceId:c.raceId,name:c.name,sex:c.sex,hiddenSlots:c.hiddenSlots,available:Object.keys(c.equipment).map(Number)}));
  out('public/wardrobe/index.json',index);
  out('public/wardrobe/quick/index.json',{...index,characters});
  out('catalog-patch.json',patch);out('fx-patch.json',materials);out('changes.json',changes);
  console.log({changes:changes.length,materials:materials.length,patch:patch.length,meshes:meshes.size});
}
main().catch(e=>{console.error(e);process.exitCode=1});
