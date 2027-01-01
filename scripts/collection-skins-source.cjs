'use strict';
// Offline only. Take the idle clip, matching meshes and menu from the same
// approved release. The old full idle and six-action bundles stay untouched.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
const {collectKeys}=require('../design-plans/req228-collection/quick-wardrobe.cjs');

const COLLECTION='37a6575e9c3ca573ce8a8bd48aca9daead3bcf8425ca77fd51b17512c9c9ab73';
const MODEL=/^(?:1-0-\d+|a-[a-f0-9]{64})\.glb$/;
function source(collection,shop,sha){
  const inventory=fs.readFileSync(path.join(collection,'release-inventory.json'));
  assert.equal(sha(inventory),COLLECTION,'Unexpected gallery release');
  const manifest=JSON.parse(inventory);
  assert.equal(sha(fs.readFileSync(path.join(shop,'release-inventory.json'))),manifest.shopSHA256,'Unexpected store release');
  const files=new Map(manifest.files.map(row=>[row.url,row]));
  return name=>{
    const row=files.get(name==='catalog.json'?name:'wardrobe/'+name);
    assert(row&&['shop','collection'].includes(row.source),'Missing source: '+name);
    const root=row.source==='shop'?shop:path.join(collection,'public');
    const bytes=fs.readFileSync(path.join(root,row.url));
    assert.equal(bytes.length,row.bytes,name);
    assert.equal(sha(bytes),row.sha256,name);
    return bytes;
  };
}

// The renderer uses Map.set in input order, with the last matching record
// winning. Keep *all* matching records in that order, even for duplicate keys.
// A key shared with the body always comes from the base, never from a shard.
function skinRows(bin){
  const start=4+bin.readUInt32LE(0);
  assert(start<=bin.length&&(bin.length-start)%18===0,'Invalid skin table');
  const offsets=new Map();
  for(let pos=start;pos<bin.length;pos+=18){
    const key=bin.readUInt32LE(pos)+bin.readUInt16LE(pos+16)*4294967296;
    if(!offsets.has(key))offsets.set(key,[]);
    offsets.get(key).push(pos);
  }
  const header=bin.subarray(0,start);
  const covered=new Set();
  function select(keys,omit){
    const found=[];
    for(const key of keys){
      if(omit?.has(key)||!offsets.has(key))continue;
      covered.add(key);
      for(const pos of offsets.get(key))found.push(pos);
    }
    found.sort((a,b)=>a-b);
    const out=Buffer.alloc(found.length*18);
    found.forEach((pos,i)=>bin.copy(out,i*18,pos,pos+18));
    return out;
  }
  function complete(){assert.equal(covered.size,offsets.size,'Unassigned skin keys');}
  return {header,select,complete};
}
function motionParts(collection,shop,sha,idleHash){
  const read=source(collection,shop,sha);
  const idle=read('quick/idle.bin');
  assert.equal(sha(idle),idleHash);
  const table=skinRows(gunzipSync(idle));
  const actor=JSON.parse(read('quick/1-0.json'));
  const index=JSON.parse(read('quick/index.json'));
  const catalog=JSON.parse(read('catalog.json'));
  const looks=catalog.items.flatMap(row=>row.variants
    .filter(v=>v.tryOn&&!v.glb).map(v=>String(v.key)));
  const selected=new Set(looks);
  assert(looks.length===4751&&selected.size===looks.length,'Unexpected preview inventory');
  const summary=index.characters.find(c=>c.id==='1-0');
  const meta=JSON.parse(table.header.subarray(4));
  assert(actor.id===summary.id&&meta.id===actor.id&&meta.version===2&&meta.clips?.stand);
  const ids=Object.keys(actor.equipment);
  assert.deepEqual(summary.available,ids.map(Number));
  const items={},shared=new Set(),meshes=new Map();
  collectKeys(read('assets/'+actor.mesh),shared);
  for(const id of ids){
    const {slot,layer}=index.items[id];
    assert(slot&&Number.isSafeInteger(layer));
    items[id]={slot,layer};
    const {mesh}=actor.equipment[id];
    if(selected.delete(id)){
      if(mesh)assert(MODEL.test(mesh),mesh);
      if(!meshes.has(mesh))meshes.set(mesh,[]);
      meshes.get(mesh).push(id);
    }else if(mesh&&(+id===index.defaults.shirt||+id===index.defaults.pants)){
      collectKeys(read('assets/'+mesh),shared);
    }
  }
  assert(!selected.size,'Unavailable human preview equipment');
  const menu={build:index.build,defaults:index.defaults,characters:[summary],items};
  const base=Buffer.concat([table.header,table.select(shared)]);
  function *parts(){
    for(const [mesh,modelIds] of meshes){
      const keys=new Set();
      if(mesh)collectKeys(read('assets/'+mesh),keys);
      const data=table.select(keys,shared);
      for(const id of modelIds)yield [id,data];
    }
    table.complete();
  }
  return {menu,base,parts};
}
module.exports={motionParts,skinRows};
