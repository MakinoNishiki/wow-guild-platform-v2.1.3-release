'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const data = require('./tracks.js');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('./tracks.js'),'utf8'), context);
assert.deepEqual(JSON.parse(JSON.stringify(context.window.WBHistoryTracks)), data);

// Independent sentinels for each season. Check every drop, vault value and rank against the full ladder.
const expected = {
  df1:  [20,376,382,405,421,415],
  df2:  [20,402,415,431,447,447],
  df3:  [20,441,454,470,483,489],
  df4:  [10,496,509,509,522,528],
  tww1: [10,597,606,613,623,639],
  tww2: [10,639,649,655,662,684],
  tww3: [10,684,694,701,707,730],
  mid1: [10,250,259,266,272,289]
};
assert.deepEqual(Object.keys(data),Object.keys(expected));
let total = 0;
for(const [season,[cap,low,lowVault,high,highVault,max]] of Object.entries(expected)) {
  const s=data[season], keys=s.keystones;
  assert.deepEqual([keys.length,keys[0].drop,keys[0].vault,keys.at(-1).drop,keys.at(-1).vault,s.tracks.at(-1).levels.at(-1)],
    [cap-1,low,lowVault,high,highVault,max],season);
  assert.equal(new Set(s.tracks.map(t=>t.name)).size,s.tracks.length);
  assert.ok(s.sources.length>=2 && s.sources.every(r=>r.title && new URL(r.url).protocol==='https:'));
  assert.deepEqual(Object.keys(s.raidLevels),['lfr','normal','heroic','mythic']);
  for(const range of Object.values(s.raidLevels)) assert.match(range,/^\d{3}–\d{3}$/);
  for(const t of s.tracks) assert.ok(t.levels.every((level,i)=>Number.isInteger(level) && (!i || [3,4].includes(level-t.levels[i-1]))));
  for(const [i,row] of keys.entries()) {
    total++;
    assert.equal(row.level,i+2);
    assert.ok(row.drop<=row.vault);
    for(const kind of ['drop','vault']) {
      const track=s.tracks.find(t=>t.name===row[kind+'Track']);
      if (!track) {
        assert.ok(season==='df1' && kind==='vault' && row.vault>415 && row.vaultRank===null);
      } else {
        assert.equal(track.levels[row[kind+'Rank']-1],row[kind]);
      }
      if(i) assert.ok(row[kind]>=keys[i-1][kind]);
    }
  }
}
assert.deepEqual(data.df1.tracks[0].ratings.slice(6),[600,1000,1000,1400,1700,2000,2400]);
assert.equal(data.df2.earlyTracks.length,5);
assert.deepEqual(data.df2.tracks[5].levels,[441,444,447]);
assert.equal(data.df2.tracks[4].levels.at(-1),441);
assert.equal(data.df3.keystones.find(k=>k.level===16).vault,476);
assert.equal(data.df4.keystones.find(k=>k.level===8).vault,519);
for(const key of ['tww2','tww3']) {
  const s=data[key];
  for(const idx of [4,5]) {
    assert.equal(s.tracks[idx].levels.length,8);
    assert.deepEqual(s.tracks[idx].levels.slice(0,6),s.earlyTracks[idx].levels);
  }
}
assert.equal(data.tww2.tracks[4].levels.at(-1),671);
assert.equal(data.tww3.tracks[4].levels.at(-1),717);
assert.equal(data.mid1.tracks.length,5);
assert.ok(data.mid1.tracks.every(t=>t.levels.length===6));
assert.equal(total,102);
console.log('PASS 8 seasons, 102 keystone levels, 204 drop/vault rewards, 32 raid brackets and 3 early ladders.');
