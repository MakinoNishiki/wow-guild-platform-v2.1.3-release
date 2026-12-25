// Verify the on-disk payload independently of the generator's grouping.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-history');
const read = f=>JSON.parse(fs.readFileSync(path.join(root,f+'.json'),'utf8'));
const {seasons,versions,build} = read('attribute-values');
const sets = read('sets'), archive = read('archive');
const reviewed = read('../loot-refresh/reviewed-B');
const counts = {df1:360,df2:353,df3:360,df4:495,tww1:365,tww2:367,tww3:346,mid1:372,mid2:374};
assert.equal(build,archive.build);
assert.deepEqual(Object.keys(seasons),Object.keys(counts));
const all = new Set();
let records=0, empty=0, levels=0, setLevels=0, pieces=0;
for (const [k,rows] of Object.entries(seasons)) {
  assert.equal(Number(versions[k].split('.')[0]),k.startsWith('df')?10:k.startsWith('tww')?11:12);
  const ids = new Set();
  if (k.startsWith('mid')) {
    for (const item of reviewed) {
      if (item.slot==='套装兑换物') continue;
      if ((k==='mid1')===(item.ilvl===null)) ids.add(Number(item.official_item_id));
    }
  } else {
    for (const zone of archive.instances) {
      for (const boss of zone.bosses) for (const item of boss.items) {
        if (item.seasonKeys.includes(k) && item.slot!=='套装兑换物') ids.add(item.id);
      }
    }
  }
  for (const set of sets.filter(s=>s.season===k)) {
    assert.equal(set.pieces.length,5);
    for (const item of set.pieces) {
      assert(!ids.has(item.id));
      ids.add(item.id);
      const row = rows[item.id];
      assert(row.values[row.level].stamina);
      assert(Object.keys(row.values[row.level].secondary).length);
      setLevels += Object.keys(row.values).length;
      pieces++;
    }
  }
  assert.equal(ids.size,counts[k]);
  assert.deepEqual(new Set(Object.keys(rows).map(Number)),ids);
  const reference = Object.values(rows).find(r=>!r.reason);
  for (const [id,r] of Object.entries(rows)) {
    records++;
    all.add(Number(id));
    if (r.reason) {
      assert.equal(r.reason,'no_base');
      assert.deepEqual(r.values,{});
      empty++;
      continue;
    }
    assert(r.values[r.level]);
    assert.deepEqual(Object.keys(r.values),Object.keys(reference.values));
    let prev;
    for (const [ilvl,a] of Object.entries(r.values)) {
      assert(k.startsWith('mid') ? +ilvl<=344 : +ilvl>=376);
      assert(a.stamina===null || Number.isSafeInteger(a.stamina) && a.stamina>0);
      assert(a.stamina || Object.keys(a.primary).length || Object.keys(a.secondary).length);
      if (prev) assert(a.stamina>=prev.stamina);
      for (const key of ['primary','secondary']) {
        const allowed = key==='primary' ? ['敏捷','智力','力量'] : ['全能','爆击','急速','精通'];
        if (prev) assert.deepEqual(Object.keys(a[key]),Object.keys(prev[key]));
        for (const [name,value] of Object.entries(a[key])) {
          assert(allowed.includes(name));
          assert(Number.isSafeInteger(value) && value>0);
          if (prev) assert(value >= prev[key][name]);
        }
      }
      prev = a;
      levels++;
    }
  }
}
// Check season boundaries and a few high-risk regressions against explicit fixtures.
const priory=archive.instances.find(i=>i.id===1267);
assert.deepEqual(priory.bosses.map(b=>b.items.filter(x=>x.seasonKeys.includes('tww2')).length),[7,6,8]);
assert.deepEqual(priory.bosses.map(b=>b.items.filter(x=>x.seasonKeys.includes('tww3')).length),[7,7,8]);
assert(!seasons.tww2[252009] && seasons.tww3[252009]);
assert.equal(seasons.df2[212756].sourceId,193805);
assert.deepEqual(seasons.df2[212756].values[402],{primary:{},stamina:1300,secondary:{}});
assert.deepEqual(seasons.df4[212756].values[496].primary,{力量:952,敏捷:952});
assert.deepEqual(seasons.df1[193763].values[389].secondary,{急速:231,精通:136});
assert.deepEqual(seasons.tww2[228843].omitted,[24,25]);
assert.deepEqual(seasons.tww2[228843].values[636].secondary,{});
assert.deepEqual(seasons.mid2[268265].values[344],
  {primary:{},stamina:2466,secondary:{爆击:107,急速:107,全能:107,精通:107}});
const summary = {records,unique:all.size,empty,levels,pieces,setLevels};
assert.deepEqual(summary,{records:3392,unique:2837,empty:13,levels:81392,pieces:585,setLevels:14105});
console.log(summary);
