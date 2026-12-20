'use strict';
// Validate every generated mesh against its actual body and the lookup used
// by motion.js. This does not replace in-browser animation and clipping QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {gunzipSync}=require('node:zlib');
const {read,hash,root,assets,work,motion,wardrobe,released}=require('./appearance.races.cjs');
const {BUILD}=require('./build-sockets.cjs');
const finite=a=>a.every(Number.isFinite);
const join=path.join;
function binary(file){
  const raw=gunzipSync(fs.readFileSync(file));
  const end=4+raw.readUInt32LE(0);
  const meta=JSON.parse(raw.toString('utf8',4,end)),weights=raw.subarray(end);
  assert.equal(weights.length%18,0);
  return {meta,weights};
}
function readSkin(id){
  const old=binary(join(released,'motion',id+'.bin'));
  const {meta,weights}=binary(join(motion,id+'.bin'));
  assert(meta.id===id&&meta.version===2);
  const {parts,...pose}=meta;
  assert.deepEqual(pose,stripParts(old.meta));
  assert(weights.subarray(weights.length-old.weights.length).equals(old.weights));
  for(const [key,source] of Object.entries(old.meta.parts))assert.deepEqual(parts[key],source);
  const offsets=new Set();
  for(let i=0;i<weights.length;i+=18){
    offsets.add(weights.readUInt32LE(i)+weights.readUInt16LE(i+16)*4294967296);
    let total=0;
    for(let j=0;j<4;j++){
      const bone=weights.readUInt16LE(i+4+2*j);
      assert(bone<meta.bones.length);
      total+=weights[i+12+j];
    }
    assert(total>0);
  }
  for(const p of Object.values(meta.points))assert(finite(p)&&p[0]>=0&&p[0]<meta.bones.length);
  if(meta.upright)assert(meta.upright.pivots.length===meta.bones.length&&meta.upright.pivots.every(finite));
  for(const clips of [meta.clips,meta.upright?.clips].filter(Boolean)){
    assert(clips.stand);
    for(const [key,clip] of Object.entries(clips)){
      if(key==='grip')continue;
      assert(clip.duration>0&&clip.tracks.length===meta.bones.length);
      for(const track of clip.tracks)if(track)for(const channel of track)if(channel)assert(finite(channel));
    }
  }
  return {meta,offsets};
}
function stripParts({parts,...rest}){return rest}
function webp(bytes){
  assert(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
}
function geometry(file,points,rig,counts){
  const bytes=fs.readFileSync(join(assets,file));
  assert.equal('a-'+hash(bytes)+'.glb',file);
  assert(bytes.toString('ascii',0,4)==='glTF'&&bytes.readUInt32LE(4)===2&&bytes.readUInt32LE(8)===bytes.length);
  const end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,end));
  const data=bytes.subarray(end+8),draws=doc.meshes[0].primitives;
  assert(data.length===doc.buffers[0].byteLength&&draws.length&&draws.length===points.length);
  function chunk(i){
    const b=doc.bufferViews[i],off=b.byteOffset||0;
    assert(b.buffer===0&&off+b.byteLength<=data.length&&off>=0&&b.byteLength>0);
    return data.subarray(off,off+b.byteLength);
  }
  for(const image of doc.images)webp(chunk(image.bufferView));
  const arrays=doc.accessors.map(a=>{
    const b=chunk(a.bufferView);
    const ctor=a.componentType===5123?Uint16Array:Float32Array;
    const v=new ctor(b.buffer,b.byteOffset,b.byteLength/ctor.BYTES_PER_ELEMENT);
    assert.equal(v.length,a.count*({VEC3:3,VEC2:2,SCALAR:1})[a.type]);
    for(let i=0;i<v.length;i++)assert(Number.isFinite(v[i]));
    return v;
  });
  const checked=new Set(),vec=new Float32Array(6),bits=new Uint32Array(vec.buffer);
  for(const [i,o] of draws.entries()){
    const attrs=o.attributes,p=arrays[attrs.POSITION],n=arrays[attrs.NORMAL];
    const idx=arrays[o.indices];
    assert(p.length===n.length&&arrays[attrs.TEXCOORD_0].length*3===p.length*2&&idx.length%3===0);
    const tex=doc.materials[o.material].pbrMetallicRoughness.baseColorTexture.index;
    assert(doc.images[doc.textures[tex].extensions.EXT_texture_webp.source]);
    for(let j=0;j<idx.length;j++)assert(idx[j]*3<p.length);
    if(points[i]!=null){assert(rig.meta.points[points[i]]);counts.rigid++;continue}
    if(checked.has(p))continue;
    checked.add(p);
    for(let j=0;j<p.length;j+=3){
      for(let k=0;k<3;k++){vec[k]=p[j+k];vec[k+3]=n[j+k]}
      let low=2166136261,high=0;
      for(let k=0;k<6;k++){
        low=Math.imul(low^bits[k],16777619);
        high=Math.imul(high+(bits[k]>>>0),0x9e3779b1);high^=high>>>15;
      }
      if(!rig.offsets.has((low>>>0)+(high&65535)*4294967296))throw Error('missing skin weight');
      counts.skinned++;
    }
  }
}
function verify(partial=false){
  const index=read(join(partial?released:wardrobe,'index.json'));
  const menu=read(partial?join(root,'../armor/index.json'):join(root,'items.json'));
  assert(menu.build===BUILD&&menu.avatar===index.build&&index.characters.length===52);
  assert.equal(new Set(menu.rows.map(x=>x.key)).size,630);
  assert.equal(new Set(menu.rows.map(x=>x.id)).size,333);
  const counts={actors:0,eligible:0,hidden:0,unavailable:0,upright:0,rigid:0,skinned:0};
  const checked=new Set(),images=new Set(),errors=[];
  for(const actor of index.characters){
    const file=join(work,actor.id+'.json');
    if(partial&&!fs.existsSync(file))continue;
    const equipment=partial?read(file).equipment:actor.equipment;
    const rig=readSkin(actor.id),available=new Set(actor.sections.map(x=>x.geo));
    counts.actors++;
    for(const row of menu.rows){
      const {key,slot,src}=row,part=equipment[key];
      if(!partial){
        const item=index.items[key];
        assert(item.id===key&&item.source===src&&item.slot===slot&&item.inventory===row.inventory);
        assert(row.bodies.includes(actor.id)===!!part&&item.bodies.includes(actor.id)===!!part);
      }
      if(actor.hiddenSlots.includes(slot)){
        assert(!part);counts.hidden++;continue;
      }
      if(!part){counts.unavailable++;continue}
      try{
        const {layers,cape,mesh,shapes}=part;
        assert(shapes.every(s=>available.has(s))&&(layers.length||cape||mesh));
        if(cape)assert(shapes.some(g=>Math.floor(g/100)===15));
        for(const {rect:[x,y,w,h]} of layers)assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1);
        for(const name of [cape,...layers.map(x=>x.file)].filter(Boolean)){
          if(images.has(name))continue;
          assert(/^t-\d+\.webp$/.test(name));
          webp(fs.readFileSync(join(assets,name)));images.add(name);
        }
        if(mesh){
          assert(/^a-[0-9a-f]{64}\.glb$/.test(mesh));
          geometry(mesh,rig.meta.parts[key],rig,counts);
          checked.add(mesh);
        }
        if(rig.meta.upright)counts.upright++;
        counts.eligible++;
      }catch(e){errors.push([actor.id,key,e.message.slice(0,100)])}
    }
    if(errors.length>100)break;
  }
  const bytes=names=>[...names].reduce((n,name)=>n+fs.statSync(join(assets,name)).size,0);
  const summary={...counts,images:images.size,meshFiles:checked.size,meshBytes:bytes(checked),imageBytes:bytes(images),errors:errors.length};
  console.log(summary,errors.slice(0,6));
  assert.equal(errors.length,0);
  if(!partial){
    assert.equal(counts.eligible+counts.hidden+counts.unavailable,52*630);
    assert.equal(counts.hidden,438);
    assert.equal(counts.unavailable,0);
    assert.equal(counts.eligible,32322);
    assert.equal(counts.upright,1260);
    const unavailable=read(join(root,'issues.json'));
    assert.deepEqual(unavailable.masks,{'37':896});
    assert(!unavailable.issues.length&&unavailable.hidden.length===438);
    const limitations=new Map();
    for(const row of menu.rows){
      const offer=index.offers.find(x=>x.id===row.key);
      assert.deepEqual(offer.bodies,row.bodies);
      if(row.bodies.length===52)continue;
      const missing=index.characters.filter(x=>!row.bodies.includes(x.id));
      assert.deepEqual(missing.map(x=>x.id).sort(),['37-0','37-1']);
      assert(['腕部','手部','脚部'].includes(row.slot));
      if(!limitations.has(row.id))limitations.set(row.id,[]);
      limitations.get(row.id).push(row);
    }
    assert.equal(limitations.size,117);
    const csv=['物品ID,物品名,部位,配色数,配色,可试体型数,未展示原因'];
    for(const entries of [...limitations.values()].sort((a,b)=>a[0].id-b[0].id)){
      const {id,name,slot,bodies}=entries[0];
      assert(!/^[=+@-]/.test(name));
      csv.push([id,'"'+name.replaceAll('"','""')+'"',slot,entries.length,
        entries.map(x=>x.difficulty).join(' / '),bodies.length,'机械侏儒两种体型按客户端规则隐藏'].join(','));
    }
    fs.writeFileSync(join(work,'mechanical-slots.csv'),'\uFEFF'+csv.join('\r\n')+'\r\n');
    fs.writeFileSync(join(work,'verified.log'),JSON.stringify(summary));
  }
}
if(require.main===module)verify(process.argv.includes('--partial'));
