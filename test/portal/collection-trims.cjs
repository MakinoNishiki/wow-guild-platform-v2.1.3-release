'use strict';
// BUG-190. node test/portal/collection-trims.cjs <local port>
// Verify the artifacts served to the gallery, including the old and quick indexes.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const port=Number(process.argv[2]);
assert(Number.isInteger(port)&&port>1024&&port<65536);
const root='http://127.0.0.1:'+port+'/collection/';
const heads=new Map([[250015,82048],[237610,78883],[271519,82836],
  [200345,64398],[237536,79857],[237637,79857],[212011,73739]]);
const weapons=new Set([281056,280799,273778,275070,249278,249293,249302,249294,249281,
  249277,260423,249286,249296,195484,195518,195481,202559,202569,202558,204324,
  202565,205973,207794,207800,207795,159669,212397,228893]);
const selected=id=>heads.has(id)||weapons.has(id)||[200363,217188,271517].includes(id);
async function read(rel){
  assert.match(rel,/^[\w./-]+$/);assert(!rel.includes('..'));
  const res=await fetch(root+rel,{redirect:'error',signal:AbortSignal.timeout(30000)});
  assert.equal(res.status,200,rel);
  return Buffer.from(await res.arrayBuffer());
}
const json=async rel=>JSON.parse((await read(rel)).toString());
const hashes=new Map();
async function model(path){
  if(hashes.has(path))return hashes.get(path);
  const b=await read(path);
  assert.equal(b.toString('ascii',0,4),'glTF',path);
  assert.equal(b.readUInt32LE(8),b.length);
  if(path.startsWith('wardrobe/assets/a-')){
    const sum=createHash('sha256').update(b).digest('hex');
    assert(path.endsWith(sum+'.glb'),path);
  }
  const g=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const data=g.scenes[0].extras?.wbTies||{};
  hashes.set(path,data);
  return data;
}
async function run(){
  const {items}=await json('catalog.json');
  const entries=items.filter(r=>selected(r.id)).flatMap(r=>r.variants.map(v=>({id:r.id,...v})));
  assert.equal(new Set(entries.map(v=>v.id)).size,38);
  assert.equal(new Set(entries.map(v=>v.key)).size,140);
  const {characters}=await json('wardrobe/index.json');
  assert.equal(characters.length,52);
  const refs=(await json('wardrobe/effects/index.json')).refs.raid;
  for(const v of entries){
    const path='models/'+v.key;
    assert.equal((await read(path+'.jpg')).readUInt16BE(0),0xffd8);
    if(!weapons.has(v.id))continue;
    const data=await model(path+'.glb');
    assert.equal(data.id,v.key);assert(data.c?.length);
    if(v.id===281056||v.id===280799){
      for(const ext of ['-lit.jpg','-plain.jpg','-motion.webp'])assert((await read(path+ext)).length>300);
    }
  }
  const fxFiles=new Set();
  let seen=0;
  for(const c of characters){
    const quick=await json('wardrobe/quick/'+c.id+'.json');
    for(const {key,id} of entries){
      if(weapons.has(id))continue;
      const f=c.equipment[key]?.mesh;
      assert(f&&quick.equipment[key]?.mesh===f,c.id+'/'+key);
      const meta=await model('wardrobe/assets/'+f);
      seen++;
      if(id===271517){assert.equal(meta.type,'tassels');assert.equal(meta.parts.length,2)}
      if(!heads.has(id))continue;
      assert.equal(meta.type,'crest');assert.equal(meta.resource,heads.get(id));
      assert(meta.layers?.length&&meta.bones?.length);
      const flow=meta.layers.filter(l=>l[0]<0);
      if(!flow.length)continue;
      const name=refs[key].layers[c.id][0].key;
      const fx=await json('wardrobe/assets/effects/'+name+'.json');
      fxFiles.add(name);
      for(const [part,n,index] of flow){
        const layer=fx[-1-part];
        assert(layer&&layer.vertices.length===n*5&&layer.indices.length===index,c.id+'/'+key+'/'+part);
      }
    }
  }
  assert.equal(seen,2080);
  console.log('38 items, 140 dyes, 52 bodies, '+seen+' armor mounts, '+hashes.size+' GLBs and '+fxFiles.size+' flow files OK');
}
run().catch(e=>{console.error(e);process.exitCode=1});
