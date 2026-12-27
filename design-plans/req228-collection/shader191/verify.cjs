'use strict';
// node verify.cjs NINE_LOOKS RELEASE_PUBLIC PRIVATE_SHADER_DIRECTORY
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {applyShader}=require('./merge.cjs');
const [looks,base,out]=process.argv.slice(2).map(x=>path.resolve(x));
const read=(dir,f)=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const notes=read(looks,'index/fx-notes.json');
const expected=Object.keys(notes).filter(k=>notes[k].checks.some(c=>['untested-shader','environment-uv','missing-emissive-map'].includes(c)));
const original=read(base,'wardrobe/effects/index.json');
const result=read(out,'result.json'),audit=read(out,'audit.json');
const {additions,materials}=read(out,'index.json');
const chars=read(base,'wardrobe/quick/index.json').characters.map(c=>c.id);
assert.equal(chars.length,52);
assert.equal(expected.length,148);
assert.deepEqual(Object.keys(result).sort(),expected.sort());
assert.deepEqual(Object.keys(audit).sort(),expected);
const merged=applyShader(structuredClone(original),out);
assert.deepEqual(applyShader(structuredClone(merged),out),merged,'must be idempotent');
const {raid}=merged.refs;
const groups=new Set(),images=new Set(),shaders=new Set();
let collisions=0,bodyLinks=0,draws=0,billboards=0;
for(const [key,entry] of Object.entries(original.refs.raid)){
  if(!expected.includes(key)){
    assert.deepEqual(raid[key],entry,'unexpected change '+key);
    continue;
  }
  const {item,checks}=notes[key],{status,evidence}=result[key];
  if(checks.includes('embedded-emitters'))collisions++;
  assert.equal(evidence.display,audit[key].display);
  assert.equal(status,[178692,178694].includes(item)?'verified':[195505,250023].includes(item)?'partial':'fixed');
  if(item===250023){
    assert.equal(evidence.replacement.matchingGlb,chars.length);
    assert.equal(evidence.replacement.derived,true);
    assert.deepEqual(raid[key].material,materials[key]);
    continue;
  }
  if(status==='verified'){
    assert.deepEqual(raid[key],entry);
    assert.deepEqual(evidence.colorAlpha,[0]);
    continue;
  }
  const bodies=Object.keys(audit[key].byBody);
  assert.deepEqual(bodies.sort(),bodies.length===1?['all']:[...chars].sort());
  for(const body of bodies){
    const before=entry.layers?.[body]||entry.layers?.all||[],after=raid[key].layers[body]||raid[key].layers.all;
    const added=additions[key][body]||additions[key].all;
    assert(added.length);
    assert.deepEqual(after,[...before,...added]);
    bodyLinks++;
    for(const {key:name,point} of added){
      assert(Number.isInteger(point)&&/^9\d+-\d+$/.test(name)&&name.endsWith('-'+key));
      groups.add(name+'.json');
    }
  }
}
assert.equal(collisions,41);
const dir='wardrobe/assets/effects',source=path.join(base,dir),staged=path.join(out,'public',dir);
for(const filename of groups){
  const layers=read(staged,filename);
  assert(layers.length);
  for(const layer of layers){
    const {indices,vertices,normals,uv2,facing,shader191:d}=layer,count=vertices.length/5;
    assert(Number.isInteger(count)&&count>0&&vertices.every(Number.isFinite));
    assert(indices.length%3===0&&indices.length&&indices.every(i=>Number.isInteger(i)&&i>=0&&i<count));
    if(normals)assert.equal(normals.length,count*3);
    if(uv2)assert.equal(uv2.length,count*2);
    if(facing){
      assert.equal(facing.length,count*4);
      if(facing.some((v,i)=>i%4===3&&v>0))billboards++;
    }
    if(d.frameBlade)assert.equal(layer.shader,32803);
    if(d.still)assert.equal(d.still,333);
    assert.notEqual(layer.shader,32787);
    for(const img of layer.images)images.add(img.file);
    draws++;shaders.add(layer.shader);
  }
}
const additional=new Set();
for(const name of images){
  assert(/^t-\d+\.webp$/.test(name));
  if(fs.existsSync(path.join(source,name)))continue;
  const bytes=fs.readFileSync(path.join(staged,name));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  additional.add(name);
}
assert.deepEqual(new Set(fs.readdirSync(staged)),new Set([...groups,...additional]));
assert.equal(groups.size,1416);
assert.equal(draws,3019);
assert.equal(images.size,114);
assert.equal(shaders.size,14);
assert.equal(billboards,1712);
assert.equal(additional.size,53);
console.log({keys:expected.length,collisions,bodyLinks,groups:groups.size,draws,billboards,shaders:shaders.size,
  textures:images.size,added:additional.size,replacements:Object.keys(materials).length});
