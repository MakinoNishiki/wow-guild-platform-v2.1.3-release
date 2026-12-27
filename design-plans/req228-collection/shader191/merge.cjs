'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');

// Keep the authored layers first. Another pass may add particle-only groups
// before or after this merge. Never replace an existing layer or material.
function applyShader(effects,outputDir){
  const {build,additions,materials={}}=JSON.parse(fs.readFileSync(path.join(outputDir,'index.json')));
  assert.equal(build,'12.1.7.71586');
  const append=(before=[],rows=[])=>[...before,...rows.filter(r=>!before.some(x=>x.key===r.key&&x.point===r.point))];
  for(const [key,addition] of Object.entries(additions)){
    const entry=effects.refs.raid[key];
    assert(entry,'Missing equipment '+key);
    const original=entry.layers||{};
    const bodies=new Set([...Object.keys(original),...Object.keys(addition)]);
    if(bodies.size>1)bodies.delete('all');
    entry.layers=Object.fromEntries([...bodies].map(id=>[id,append(original[id]||original.all,addition[id]||addition.all)]));
  }
  for(const [key,material] of Object.entries(materials)){
    const entry=effects.refs.raid[key];
    assert(entry&&!entry.materials,'Unexpected material for '+key);
    if(entry.material)assert.deepEqual(entry.material,material);
    else entry.material=material;
  }
  return effects;
}
module.exports={applyShader};
