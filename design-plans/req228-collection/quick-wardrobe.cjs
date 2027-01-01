'use strict';
// Generate only published data. Detail views show the human idle clip. The
// dressing room keeps every action and loads equipment for the selected body.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {gunzipSync,gzipSync}=require('node:zlib');

// Same position + normal key as bindGeometry in wardrobe/motion.js. Keep
// matching skin records byte-for-byte, including duplicate keys in order.
function collectKeys(file,keys){
  const b=Buffer.isBuffer(file)?file:fs.readFileSync(file);
  assert.equal(b.toString('ascii',0,4),'glTF');
  const end=20+b.readUInt32LE(12),start=end+8;
  const model=JSON.parse(b.subarray(20,end)),seen=new Set();
  function read(id){
    const a=model.accessors[id],v=model.bufferViews[a.bufferView];
    assert(a.componentType===5126&&a.type==='VEC3'&&!a.sparse&&v.buffer===0);
    return {at:start+(v.byteOffset||0)+(a.byteOffset||0),step:v.byteStride||12,count:a.count};
  }
  for(const mesh of model.meshes)for(const {attributes:a} of mesh.primitives){
    const pair=a.POSITION+'/'+a.NORMAL;
    if(seen.has(pair))continue;
    seen.add(pair);
    const p=read(a.POSITION),n=read(a.NORMAL);
    assert.equal(p.count,n.count);
    for(let i=0;i<p.count;i++){
      let low=2166136261,high=0;
      for(const part of [p,n])for(let j=0;j<12;j+=4){
        const x=b.readUInt32LE(part.at+i*part.step+j);
        low=Math.imul(low^x,16777619);
        high=Math.imul(high+x,0x9e3779b1); high^=high>>>15;
      }
      keys.add((low>>>0)+(high&65535)*4294967296);
    }
  }
}

function idle(body,resolve){
  const full=gunzipSync(fs.readFileSync(resolve('/wardrobe/motion/1-0.bin')));
  const base=4+full.readUInt32LE(0);
  const data=JSON.parse(full.subarray(4,base));
  assert(data.id===body.id&&data.version===2&&data.clips?.stand&&(full.length-base)%18===0);
  data.clips={stand:data.clips.stand};
  const keys=new Set(),models=new Set([body.mesh]);
  for(const [id,equip] of Object.entries(body.equipment)){
    if(+id>=1000000&&equip.mesh)models.add(equip.mesh);
  }
  for(const model of models)collectKeys(resolve('/wardrobe/assets/'+model),keys);
  const header=Buffer.from(JSON.stringify(data)),out=Buffer.allocUnsafe(full.length);
  out.writeUInt32LE(header.length);header.copy(out,4);
  let pos=header.length+4;
  for(let at=base;at<full.length;at+=18){
    if(!keys.has(full.readUInt32LE(at)+full.readUInt16LE(at+16)*4294967296))continue;
    full.copy(out,pos,at,at+18);pos+=18;
  }
  assert(pos>header.length+4+18*5000&&pos<out.length);
  return gzipSync(out.subarray(0,pos));
}
function create(wardrobe,resolve) {
  const files=new Map(),characters=[];
  for(const c of wardrobe.characters){
    const {id,raceId,name,sex,hiddenSlots,equipment}=c;
    assert(/^\d+-[01]$/.test(id)&&!files.has('wardrobe/quick/'+id+'.json'));
    characters.push({id,raceId,name,sex,hiddenSlots,available:Object.keys(equipment).map(Number)});
    files.set('wardrobe/quick/'+id+'.json',Buffer.from(JSON.stringify(c)));
    if(id==='1-0')files.set('wardrobe/quick/idle.bin',idle(c,resolve));
  }
  assert.equal(files.size,53);
  files.set('wardrobe/quick/index.json',Buffer.from(JSON.stringify({...wardrobe,characters})));
  return files;
}
module.exports={create,collectKeys};
