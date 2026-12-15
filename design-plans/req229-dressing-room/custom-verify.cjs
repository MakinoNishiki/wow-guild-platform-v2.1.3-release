// Validate local customization menus, form dependencies and round trips.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {output,roster}=require('./custom-assets.cjs');
const base=require(path.join(output,'..','index.json'));
const visible=sections=>sections.filter(s=>s.base).map(s=>s.geo+'-'+s.type).sort();

async function run() {
  const {resolveCustom}=await import('./custom.js');
  const characters=roster(), files=new Set(), categories=new Set();
  assert.equal(characters.length,52);
  assert.equal(resolveCustom(null),null);
  let rows=0,trials=0,seed=229;
  const choose=n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed*n/4294967296);
  };
  for(const ch of characters) {
    const id=ch.raceId+'-'+ch.sex;
    const defs=require(path.join(output,id+'.json'));
    const initial=resolveCustom(defs);
    const posture=initial.options.find(o=>o.name==='站姿');
    assert.equal(!!posture,id==='2-0'||id==='36-0',id);
    assert.equal(initial.upright,false);
    if(posture) {
      assert.equal(initial.options[0],posture);
      assert.deepEqual(posture.choices.map(c=>c.name),['驼背','直背']);
      const up=resolveCustom(defs,{[posture.id]:posture.choices[1].id});
      assert.equal(up.upright,true);
      assert.deepEqual(up.layers,initial.layers);
      assert.equal(resolveCustom(defs,up.choices).upright,true);
    }
    const original=base.characters.find(c=>c.id===id);
    const glb=fs.readFileSync(path.join(output,id+'.glb'));
    assert.equal(glb.toString('ascii',0,4),'glTF');
    assert.equal(glb.readUInt32LE(8),glb.length);
    const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    assert.equal(doc.meshes[0].primitives.length,initial.sections.length);
    assert.deepEqual(visible(initial.sections),visible(original.sections),id);
    assert.deepEqual(initial.layers,ch.textures,id);
    assert.deepEqual(resolveCustom(defs,{bad:1,[initial.options[0].id]:-999}).choices,initial.choices);
    assert(initial.options.some(o=>o.name==='肤色'||o.name==='毛皮颜色'));
    const face=defs.slots.find(s=>s.name==='面部');
    for(const layer of defs.layers) files.add(layer.fileId);
    for(const option of initial.options) {
      categories.add(option.name);
      const seen=new Set();
      assert.equal(new Set(option.choices.map(c=>c.name)).size,option.choices.length);
      for(const choice of option.choices) {
        const result=resolveCustom(defs,{...initial.choices,[option.id]:choice.id});
        const label=id+' / '+option.name+' / '+choice.id;
        assert.equal(result.choices[option.id],choice.id,label);
        assert.deepEqual(resolveCustom(defs,result.choices).choices,result.choices,label);
        assert(face.choices.some(c=>c.rules.some(r=>result.layers.includes(defs.layers[r.layer]))),label);
        assert(result.layers.some(l=>l.type===1&&l.layer===1),label);
        const signature=JSON.stringify([visible(result.sections),result.layers,result.upright]);
        assert(!seen.has(signature),'Duplicate '+label);
        seen.add(signature);
        rows++;
      }
    }
    // The share link stores the valid choices after resolving linked options.
    // Verify replay after a sequence of changes, including stale child choices.
    let current=initial;
    for(let i=0;i<100;i++) {
      const next=current.options.map(o=>[o.id,o.choices[choose(o.choices.length)].id]);
      current=resolveCustom(defs,Object.fromEntries(next));
      const replay=resolveCustom(defs,current.choices);
      assert.deepEqual(replay.choices,current.choices,id);
      assert.deepEqual(replay.sections,current.sections,id);
      assert.deepEqual(replay.layers,current.layers,id);
      assert.equal(replay.upright,current.upright,id);
      assert(current.layers.some(t=>t.layer===1&&t.type===1)&&current.layers.some(t=>t.type===19),id);
      trials++;
    }
  }
  const contents=new Set(fs.readdirSync(output));
  for(const id of files) assert(contents.has('t-'+id+'.webp'),'Missing texture '+id);
  console.log(characters.length,'个体型，',categories.size,'类外观，默认条件下',rows,'条单项选择及回读通过，索引引用',files.size,'张贴图。');
  console.log(trials,'次多项联动外观回读通过。');
}
run().catch(error=>{console.error(error);process.exitCode=1});
