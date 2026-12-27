'use strict';
// Always start with the approved pack. A second run cannot append the same layer twice.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {applyShader}=require('../shader191/merge.cjs');
function merge(dir,base){
  const read=(...parts)=>JSON.parse(fs.readFileSync(path.join(...parts),'utf8'));
  const catalog=read(base,'public/catalog.json'),effects=read(base,'public/wardrobe/effects/index.json');
  const variant=new Map(catalog.items.flatMap(i=>i.variants.map(v=>[v.key,v])));
  const raid=effects.refs.raid;
  assert.equal(catalog.gearBuild,'12.1.7.71586');
  assert.equal(variant.size,5776);assert.equal(Object.keys(raid).length,variant.size);
  for(const row of read(dir,'body/catalog-patch.json')){
    const v=variant.get(row.key),w=catalog.wardrobeItems.find(o=>o.key===row.key);
    assert(v && w.id===row.id);
    v.bodyCount=row.bodyCount;
    if(row.previewNote)v.previewNote=row.previewNote;
    else delete v.previewNote;
    if(row.removeWardrobeBodies){assert.equal(v.bodyCount,52);delete w.bodies}
  }
  for(const {key,addBodies} of read(dir,'body/fx-patch.json')){
    const mat=raid[key].material;
    assert(Array.isArray(mat.bodies),key);
    mat.bodies=[...new Set([...mat.bodies,...addBodies])];
  }
  applyShader(effects,path.join(dir,'shader'));
  for(const name of ['skin','particles']){
    const file=path.join(dir,name,'patch.json');
    if(fs.existsSync(file))for(const [key,entry] of Object.entries(read(file))){
      assert(raid[key] && entry && !raid[key][name]);
      raid[key][name]=entry;
    }
  }
  return {effects,catalog,variant};
}
module.exports={merge};