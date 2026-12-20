'use strict';
// Usage: node build-rewards.cjs <preview root>. Private game tables live in evidence/.
// Same build as ItemSparse. Never scale a proc, a gem or a socket from item level.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.argv[2] || path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/loot-refresh');
const read = name => fs.readFileSync(path.join(root, name),'utf8');
const journal = JSON.parse(read('journal.json'));
const weights = JSON.parse(read('item-weights.json'));
const {rows} = JSON.parse(read('catalog.json'));
const points = read('evidence/rand_prop_points.inc');
const factors = read('evidence/sc_scale_data.inc');
const build = '12.1.7.71535';
for (const table of [points, factors]) assert.ok(table.split('\n')[0].includes(build));
const numbers = s => s.match(/\d+(?:\.\d+)?/g).map(Number);
const budgets = new Map();
for (const line of points.split('\n')) {
  if (!/^\s*\{\s*\d+,/.test(line)) continue;
  const [level,,, ...values] = numbers(line);
  budgets.set(level, values.slice(0,5));
}
const rates = factors.split('__combat_ratings_mult_by_ilvl')[1].split('};')[0]
  .split(/\/\/ (?:Armor|Weapon|Trinket|Jewelry) Multiplier/).slice(1,5)
  .map(group => numbers(group.replace(/\/\/.*/g,'')));
assert.equal(budgets.size,1300);
assert.deepEqual(rates.map(a=>a.length), [1300,1300,1300,1300]);
const statTypes = {3:'敏捷',4:'力量',5:'智力',71:'力量 敏捷 智力',72:'力量 敏捷',73:'敏捷 智力',74:'力量 智力',
  32:'爆击',36:'急速',40:'全能',49:'精通'};
// Shields, held-in-offhand objects and wands take the one-hand budget.
const slotBuckets = [[1,5,7,15,17,20,26],[3,6,8,10,12],[2,9,11,16],[13,14,21,22,23]];
function estimate(w,ilvl) {
  const bucket = w.inv===26 && w.subclass===19 ? 3 : slotBuckets.findIndex(slots=>slots.includes(w.inv));
  assert.ok(bucket>=0 && w.socketPct.every(n=>!n));
  const budget = budgets.get(ilvl)[bucket];
  const category = [2,11].includes(w.inv) ? 3 : w.inv === 12 ? 2 : w.class === 2 ? 1 : 0;
  const primary = {}, secondary = {};
  w.types.forEach((type,i) => {
    if (type === -1 || type === 7) return;
    const extra = [32,36,40,49].includes(type);
    const to = extra ? secondary : primary;
    const qty = Math.round(budget * w.weights[i] / 10000 * (extra ? rates[category][ilvl-1] : 1));
    for (const name of statTypes[type].split(' ')) to[name] = (to[name] || 0) + qty;
  });
  return {ilvl,primary,secondary};
}
const levels = [...new Set(journal.keystones.flatMap(k=>[k.drop,k.vault]))];
const scaled = {};
let count = 0, checked = 0;
for (const row of rows.filter(r=>r.season==='S2')) {
  const id = journal.aliases[row.id] || row.id;
  const entries = journal.items[id];
  const base = entries.find(v=>v.key==='mythic');
  assert.ok(base);
  if (row.source==='raid') { assert.equal(entries.length,4); continue; }
  count++;
  const w = weights[id];
  assert.equal(base.ilvl,292);
  // Validate every observed stat for the current expansion, including lower
  // difficulties when the journal has them. Never extrapolate old level 63/73.
  for (const sample of entries.filter(t=>t.ilvl>=214)) {
    const calc = estimate(w,sample.ilvl);
    for (const kind of ['primary','secondary']) {
      assert.deepEqual(calc[kind],sample[kind],id+' '+sample.ilvl+' '+kind);
      checked+=Object.keys(sample[kind]).length;
    }
  }
  scaled[id] = Object.fromEntries(levels.map(ilvl=>[ilvl,estimate(w,ilvl)]));
}
console.log({count,checked});
assert.equal(count,206);
assert.ok(checked>=1658);
assert.deepEqual(scaled[273793][311].secondary,{'精通':51,'全能':40});
assert.deepEqual(scaled[273781][311].secondary,{'爆击':201,'急速':152});
fs.writeFileSync(path.join(root,'levels.json'),JSON.stringify({...journal,build,scaled}));
