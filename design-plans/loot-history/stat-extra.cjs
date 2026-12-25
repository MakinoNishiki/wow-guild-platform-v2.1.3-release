// Local data build. No network unless --fetch, no changes to loot-history inputs.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const preview = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview');
const src = path.join(preview, 'loot-history');
const dest = path.join(preview, 'nine-1225');
const output = path.join(dest, 'pack', 'stats');
const digest = {
  df1: 'c070a2522fe70df6b32dc4d6388e37eb15f5b61cf74c587b2c169dd334169e15',
  df2: '314886f9585b8727ea252dd66b5ad270d9bc18113ff47464e42d1c4d32578072',
  df3: '0967fd73dad2875d0407b2db1ea9fd0cd232aac72513782ba60e96d8f0a2dd37',
  df4: '83e7981ef43b7814862de70269b308319fc22b164214afe9884f202f8df8d896',
  tww1: '33d2258396f6be0b1c88f82a81290b9a66aa5ca9674c9190b7abf2692063a192',
  tww2: '07323ffaab1b01d72ce23b3c503ac6e36f319345e0ee43deb831c878e177be5d',
  tww3: '0903c0fe7453bbaf199be26ab8f423817801ba0d30894aa2ebae3a16bb6c89b2',
  mid1: '47e5d124586b52a64710c59d1c0b799a45716ff96b1ae35f7075e7e4ee0b8d5e',
  mid2: 'd5eaf9b4d7b551896477d2d84f5f63cc15a77e0532afeaa3c1e03a9695ec6810'
};
const read = p => fs.readFileSync(p, 'utf8');
function outputFile(s) {
  assert(Object.hasOwn(digest, s));
  return path.join(output, s + '.json');
}
function attach(season, items) {
  const data = JSON.parse(read(outputFile(season)));
  assert.equal(data.season, season);
  for (const [id, levels] of Object.entries(data.rows)) {
    const target = items[id]?.values;
    assert(target && Object.keys(target).length === Object.keys(levels).length, season + '/' + id);
    for (const [level, fields] of Object.entries(levels)) {
      assert(target[level] && Object.keys(fields).every(k => ['armor','weapon','extra','sockets'].includes(k)));
      Object.assign(target[level], fields);
    }
  }
  return items;
}
module.exports = { attach };

async function loadTables(season, build, commit, checksum) {
  const raw = {};
  for (const [mode, names, sha] of [
    ['base', ['item_data', 'rand_prop_points', 'sc_scale_data'], checksum],
    ['extra', ['item_armor', 'item_weapon'], digest[season]]
  ]) {
    const dir = mode === 'base' ? path.join(src, 'stat-refs', build) : path.join(dest, 'src-stat-refs', build);
    const hash = createHash('sha256'), pending = [];
    for (const name of names) {
      const target = path.join(dir, name + '.inc');
      if (fs.existsSync(target)) raw[name] = read(target);
      else {
        assert(mode === 'extra' && process.argv.includes('--fetch'), 'Missing ' + target);
        const url = 'https://raw.githubusercontent.com/simulationcraft/simc/' + commit + '/engine/dbc/generated/' + name + '.inc';
        const res = await fetch(url, { signal: AbortSignal.timeout(60000), redirect:'error' });
        assert.equal(res.status, 200, url);
        raw[name] = await res.text();
        pending.push([target, raw[name]]);
      }
      assert(raw[name].includes('wow build ' + build));
      hash.update(raw[name]);
    }
    assert.equal(hash.digest('hex'), sha, mode + ' digest ' + season);
    if (pending.length) fs.mkdirSync(dir, {recursive:true});
    for (const [target, bytes] of pending) fs.writeFileSync(target, bytes, {flag:'wx'});
  }
  return raw;
}

function indexItems(source, ids) {
  const [head, rows] = source.split('// Items,');
  const stats = [];
  for (const line of head.split('\n')) {
    const m = line.match(/^\s*\{\s*(-?\d+),\s*(\d+),\s*([\d.]+)f?\s*\}/);
    if (m) stats.push(m.slice(1).map(Number));
  }
  assert.equal(stats.length, +head.match(/__item_stats_data\[(\d+)\]/)[1]);
  const index = {};
  for (const line of rows.split('\n')) {
    const end = line.lastIndexOf('",');
    if (end < 0) continue;
    const data = line.slice(end + 2).trim().split(/,\s*/);
    const id = data.shift();
    if (!ids.has(id)) continue;
    assert(!index[id]);
    const n = +data[16];
    const base = n ? +data[15].match(/\[(\d+)\]/)[1] : 0;
    assert(Number.isInteger(n) && base+n <= stats.length);
    const colors = line.match(/\{\s*(\d+),\s*(\d+),\s*(\d+)\s*\}/);
    assert(colors);
    index[id] = {
      flags2:+data[1], q:+data[7], inv:+data[8], cls:+data[9], sub:+data[10],
      ms:+data[12], spread:parseFloat(data[13]), stats:stats.slice(base,base+n),
      innate:colors.slice(1).map(Number).filter(Boolean).length
    };
  }
  assert.equal(Object.keys(index).length, ids.size);
  return index;
}
function equipmentTables(raw) {
  const tables = {};
  for (const m of (raw.item_armor + '\n' + raw.item_weapon).matchAll(/>\s+__(\w+)_data\s*\{\s*\{([\s\S]*?)\}\s*\};/g)) {
    const rows = tables[m[1]] = {};
    for (const row of m[2].matchAll(/\{\s*(\d+),\s*\{([^}]+)\}/g)) {
      rows[row[1]] = row[2].split(',').map(v=>v.includes('f') ? Math.fround(parseFloat(v)) : Number(v));
    }
    assert.equal(Object.keys(rows).length, m[1] === 'armor_location' ? 23 : 1300);
  }
  assert.equal(Object.keys(tables).length, 8);
  return tables;
}
function equipment(r, level, t, build) {
  const {q, inv, cls, sub, ms, spread, flags2} = r;
  if (cls === 2) {
    let two = inv === 17, caster = !!(flags2 & 0x200);
    if (inv === 15 || inv === 26) {
      assert([2,3,18,19].includes(sub));
      caster = sub === 19;
      two = !caster;
    } else assert([13,17,21,22].includes(inv));
    const table = 'item_damage_' + (two ? 'two' : 'one') + '_hand' + (caster ? '_caster' : '');
    const rate = t[table][level][q];
    const avg = rate * ms / 1000;
    const min = Math.floor(avg * (1 - spread / 2));
    // SimC switched from ceil to floor for the upper endpoint between 11.x and 12.x.
    const upper = build.startsWith('12.') ? Math.floor : Math.ceil;
    const max = upper(avg * (1 + spread / 2) + 0.5);
    assert(ms > 0 && min > 0 && max >= min);
    return {weapon:{min,max,speed:ms/1000,dps:Number(rate.toFixed(1))}};
  }
  assert.equal(cls, 4);
  if (sub === 0) return {};
  const armor = Math.round(sub === 6 ? t.item_armor_shield[level][q] :
    t.item_armor_total[level][sub-1] * t.item_armor_quality[level][q] * t.armor_location[inv === 20 ? 5 : inv][sub-1]);
  assert(armor > 0 && q <= 5);
  return {armor};
}

// Recompute from the raw rows for all selectable levels, including pieces in tier sets.
function auditTables(raw) {
  const points = {};
  for (const line of raw.rand_prop_points.split('\n')) {
    const level = line.match(/^\s*\{\s*(\d+),/);
    if (level) points[level[1]] = [...line.matchAll(/\{([^{}]*)\}/g)].map(m=>m[1].split(',').map(parseFloat));
  }
  assert.equal(Object.keys(points).length, 1300);
  const coeff = {};
  for (const name of ['combat_ratings','stamina']) {
    const block = raw.sc_scale_data.split('__'+name+'_mult_by_ilvl')[1].split('};')[0];
    coeff[name] = {};
    for (const m of block.matchAll(/\/\/ (\w+) Multiplier\s*\{([^}]+)}/g)) {
      const values = m[2].replace(/\/\/.*/g, '').split(',').filter(v=>v.trim()).map(parseFloat);
      assert.equal(values.length, 1300);
      coeff[name][m[1]] = values;
    }
    assert.equal(Object.keys(coeff[name]).length,4);
  }
  return {points,coeff};
}
const statNames = {3:'敏捷',4:'力量',5:'智力',71:'力量 敏捷 智力',72:'力量 敏捷',73:'敏捷 智力',74:'力量 智力',32:'爆击',36:'急速',40:'全能',49:'精通',62:'吸血'};
const slotBudget = {1:0,2:2,3:1,5:0,6:1,7:0,8:1,9:2,10:1,11:2,12:1,13:3,14:3,15:0,16:2,17:0,20:0,21:3,22:3,23:3};
function auditValue(r, level, value, {points, coeff}, label) {
  const {inv,q,sub,cls,stats} = r;
  const bucket = inv === 26 ? (sub === 19 ? 3 : 0) : slotBudget[inv];
  const group = cls === 2 ? 'Weapon' : inv === 12 ? 'Trinket' : [2,11].includes(inv) ? 'Jewelry' : 'Armor';
  const base = points[level][q >= 4 ? 0 : q === 3 ? 1 : 2][bucket];
  const expected = {primary:{},stamina:null,secondary:{}};
  let extra;
  for (const [type,weight,penalty] of stats) {
    assert.equal(penalty, 0);
    if ([24,25,64].includes(type) || !weight) continue;
    const rating = [32,36,40,49,62].includes(type);
    const field = type === 7 ? 'stamina' : rating ? 'combat_ratings' : null;
    const amount = Math.round(weight * base / 10000 * (field ? coeff[field][group][level-1] : 1));
    assert(amount > 0, label);
    if (type === 7) expected.stamina = amount;
    else if (type === 62) extra = {吸血:amount};
    else {
      const dest = rating ? expected.secondary : expected.primary;
      for (const key of statNames[type].split(' ')) dest[key] = (dest[key] || 0) + amount;
    }
  }
  assert.deepEqual(expected, value, label);
  return extra;
}
// ItemSparse socket_color is only a lower bound. Confirm guarantees against
// both the per-item reward record and the reviewed seasonal journal instead.
function snapshotAudit(data) {
  const loadSnapshot = name=>JSON.parse(read(path.join(preview,'loot-refresh',name+'.json')));
  const verified = loadSnapshot('sockets');
  const stats = require('../../js/lootUpgradeStats.js');
  const sockets = {mid1:{},mid2:{}};
  const verifiedIds = new Set();
  const levels = Object.keys(Object.values(data.seasons.mid2).find(t=>!t.reason).values).map(Number);
  const seasons = {
    '370c4590-5fa0-47ba-a97a-d8a4436cbeea':'mid2',
    'f4d458b5-b4fb-4fdc-bdc8-721265b4a485':'mid1'
  };
  let compared = 0;
  for (const r of loadSnapshot('reviewed-B')) {
    if (r.slot === '套装兑换物') continue;
    const season = seasons[r.season_id], id = r.official_item_id;
    const item = data.seasons[season][id];
    assert(item);
    const count = verified.items[id]?.sockets;
    if (count || r.fixed_sockets) {
      assert(['颈部','手指'].includes(r.slot) && [1,2].includes(count));
      assert.equal(r.fixed_sockets,count);
      assert(!verifiedIds.has(String(id)));
      verifiedIds.add(String(id));
      sockets[season][id] = count;
    }
    if (season !== 'mid2') continue;
    const tested = [];
    for (let level=260;level<=350;level++) {
      const value = stats.at(r,level);
      if (!value) continue;
      const {primary,secondary,stamina} = value;
      const expected = item.reason ? {primary:{},secondary:{},stamina:null} : item.values[level];
      assert.deepEqual({primary,secondary,stamina},expected,id+'/'+level);
      tested.push(level);
      compared++;
    }
    assert.deepEqual(tested,levels);
  }
  assert.equal(compared,7416);
  assert.deepEqual(verifiedIds,new Set(Object.keys(verified.items)));
  assert.equal(verifiedIds.size,38);
  return {sockets,sourceBuild:verified.build,compared,levels};
}

function checkPanels(seasons) {
  const totals = {armor:0,weapon:0,extra:0,sockets:0};
  for (const items of Object.values(seasons)) {
    for (const {values} of Object.values(items)) {
      let previous;
      for (const value of Object.values(values)) {
        for (const k of Object.keys(totals)) if (value[k]) totals[k]++;
        if (previous?.weapon) {
          assert.equal(value.weapon.speed,previous.weapon.speed);
          for (const k of ['min','max','dps']) assert(value.weapon[k]>=previous.weapon[k]);
        }
        if (previous?.armor) assert(value.armor>=previous.armor);
        if (previous?.sockets) assert.equal(value.sockets,previous.sockets);
        previous = value;
      }
    }
  }
  assert.deepEqual(totals,{armor:53797,weapon:13280,extra:24,sockets:893});
  assert.equal(seasons.df3[207820].values[489].extra.吸血,443);
  assert.equal(seasons.mid2[268265].values[344].sockets,2);
  assert.deepEqual(seasons.mid2[281056].values[324].weapon,{min:95,max:159,speed:2.6,dps:48.8});
  console.log('Panel levels',totals);
}

async function main() {
  const buildMode = process.argv.includes('--build');
  assert(buildMode !== process.argv.includes('--check'), 'Select --build or --check');
  const file = read(path.join(__dirname,'build-attribute-values.cjs'));
  const refs = [...file.matchAll(/^  (\w+): \['([.\d]+)', '([0-9a-f]{40})', '([0-9a-f]{64})'/gm)];
  assert.equal(refs.length,9);
  const data = JSON.parse(read(path.join(src,'attribute-values.json')));
  const snapshot = snapshotAudit(data);
  const audit = {seasons:{}, noBase:[], special:[],snapshot}, all = [];
  for (const [,season,build,commit,checksum] of refs) {
    assert.equal(data.versions[season], build);
    const items = data.seasons[season];
    const ids = new Set(Object.entries(items).map(([id,row])=>String(row.sourceId || id)));
    assert.equal(ids.size,Object.keys(items).length);
    const raw = await loadTables(season,build,commit,checksum);
    const index = indexItems(raw.item_data,ids), tables = equipmentTables(raw), check = auditTables(raw);
    const rows = {}, ct = audit.seasons[season] = {items:ids.size,levels:0,armor:0,weapon:0,extra:0,empty:0,sockets:0};
    for (const [id,item] of Object.entries(items)) {
      const r = index[item.sourceId || id];
      const sockets = snapshot.sockets[season]?.[id];
      assert((sockets || 0) >= r.innate, 'Check socket evidence '+season+'/'+id);
      const levels = Object.keys(item.values);
      if (!r.stats.length) {
        assert(item.reason === 'no_base' && levels.length === 0);
        assert(r.inv === 12 || r.sub === 5);
        audit.noBase.push([season,+id,r.inv === 12 ? '饰品' : '外观']);
        ct.empty++;
        continue;
      }
      assert(levels.length && !item.reason);
      if (item.omitted) audit.special.push([season,+id,item.omitted]);
      for (const level of levels) {
        const extra = auditValue(r,level,item.values[level],check,[season,id,level].join('/'));
        const fields = equipment(r,level,tables,build);
        if (sockets) fields.sockets = sockets;
        if (extra) fields.extra = extra;
        if (Object.keys(fields).length) (rows[id] ||= {})[level] = fields;
        ct.levels++;
      }
      for (const field of Object.keys(rows[id]?.[levels[0]] || {})) ct[field]++;
    }
    console.log(season,ct);
    all.push([outputFile(season),{season,build,commit,rows}]);
  }
  assert.equal(audit.noBase.length,13);
  all.push([path.join(dest,'stats-audit.json'),audit]);
  if (buildMode) fs.mkdirSync(output,{recursive:true});
  for (const [file,data] of all) {
    if (buildMode) fs.writeFileSync(file,JSON.stringify(data));
    assert.deepEqual(JSON.parse(read(file)),data);
  }
  for (const [,s] of refs) {
    const loaded = attach(s,data.seasons[s]);
    for (const [id, row] of Object.entries(JSON.parse(read(outputFile(s))).rows)) {
      for (const [level,panel] of Object.entries(row)) {
        for (const [field,val] of Object.entries(panel)) assert.deepEqual(loaded[id].values[level][field],val);
      }
    }
  }
  checkPanels(data.seasons);
  console.log(audit.noBase, audit.special);
}
if (require.main === module) main().catch(err=>{console.error(err);process.exitCode=1;});
