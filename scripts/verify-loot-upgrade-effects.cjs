// REQ-237 · node scripts/verify-loot-upgrade-effects.cjs [55884 | --snapshot <reviewed-B.json>] [--client <目录>]
// 客户端目录含 RandPropPoints.json、CombatRatingsMultByILvl.txt、SpellEffect.json。
// SpellEffect 可用对象数组或 [ID, SpellID, EffectIndex, Coefficient, ScalingClass, ...] 行。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {at, parts} = require('../js/lootUpgradeEffects.js');
const season = require('../data/loot-checks-s2.json').scope.current;
const levels = [266,269,272,276,279,282,285,289,292,295,298,302,305,308,311,315,318,321,324,328,331,334,341,344];
const id = row => Number(row.official_item_id);
const variables = text => text.filter(x => x.index != null);
const values = text => variables(text).map(x => x.value);

// 根据 71586 客户端 SpellEffect 记录 ID 独立核对系数、预算及运算。顺序对应各句中的可变数值。
const effects = {
  158367:[714061], 158368:[1316324,1316325], 158374:[713702], 159288:[740694],
  159617:[721097], 159618:[710561], 159644:[740611,740613], 193748:[1017394,1021469],
  193762:[1016134,1026130], 250214:[1275854,1275873], 250215:[1254628], 250224:[1254646,1254647],
  250225:[1273962,1254665,1254665], 250228:[1254677,1279134], 250229:[1254686], 250238:[1268421,1268422],
  250243:[1297645], 250244:[1254725,1269745], 250245:[1254726,1275293], 250248:[1254732,1254733],
  250254:[1274441,1302330], 250255:[1260710,1279509], 250259:[1254757,1254758], 268202:[1336206,1336207],
  268207:[1336169,1336170], 268209:[1311281,1311297], 268213:[1311281,1311297], 268215:[1336195,1336196],
  268265:[1350716,1350717], 270160:[1317305,1317344], 270161:[1317123], 270162:[1311588],
  270165:[1311865], 270166:[1317645,1317645], 270167:[1316858], 270168:[1321360,1321379],
  270169:[1318226,1318228], 270170:[1318153], 270171:[1318047], 270173:[1311306],
  270174:[1317836,1317851], 270175:[1321124,1321156,1332565], 271092:[1321595], 271093:[1321527],
  271874:[1336195,1336196], 271875:[1336206,1336207], 271876:[1336195,1336196], 271878:[1336169,1336170],
  273649:[1316318], 273778:[1319655], 273794:[1313864,1317825], 273795:[1317564],
  273796:[1317056,1317057], 273797:[1317949], 275070:[1319460], 280617:[1338424],
  280799:[1338834,1338835], 280835:[1338993], 281029:[1339314], 281056:[1339621,1339620],
  281215:[1339900], 281235:[1339535], 281236:[1339535], 281238:[1339535],
  281239:[1339535],
};
function clientAt(directory) {
  const read = name => fs.readFileSync(path.join(directory, name), 'utf8');
  const points = new Map(JSON.parse(read('RandPropPoints.json')).map(row => [row.ID, row]));
  const tables = new Map(read('CombatRatingsMultByILvl.txt').trim().split(/\r?\n/).slice(1).map(line => {
    const [level, ...factors] = line.split('\t').map(Number);
    assert.equal(factors.length, 4);
    return [level, factors];
  }));
  const spells = new Map(JSON.parse(read('SpellEffect.json')).map(row => Array.isArray(row)
    ? [row[0],[row[3],row[4]]] : [row.ID,[row.Coefficient,row.ScalingClass]]));
  const ratios = {1274441:8,1254757:10,1317564:3,1311281:6,1318153:5,1311588:0.66};
  const adjusted = [714061,713702,710561,740611,1260710];
  return (raw, level) => (effects[id(raw)] || []).map((key, i) => {
    const [coefficient,group] = spells.get(key);
    const p = points.get(level), scale = tables.get(level);
    const category = raw.slot === '颈部' ? 3 : raw.slot === '饰品' ? 2 :
      ['双手','单手','远程','副手'].includes(raw.slot) ? 1 : 0;
    const budget = {'-8':p.DamageReplaceStatF, '-9':p.DamageSecondaryF,
      '-7':p.EpicF[0] * scale[category], '-1':p.EpicF[0]}[group];
    assert.ok(Number.isFinite(budget), String(key));
    let factor = ratios[key] || 1;
    if (adjusted.includes(key)) factor = 1.020184874534607 * (key === 740611 ? 4 : 1);
    if (key === 1317645 && i === 1) factor = 0.25;
    if (key === 1254665 && i === 2) factor = 15;
    const projected = Math.fround(Math.fround(Math.fround(budget) * Math.abs(coefficient)) * factor);
    const integer = key === 1317123 || factor === 15 ? Math.round(projected) : Math.floor(projected);
    return integer >= 1e6 ? Math.floor(integer / 1e4) * 1e4 : integer;
  });
}

function check(rows, client) {
  const original = JSON.stringify(rows);
  const items = rows.filter(r => r.season_id === season && r.slot !== '套装兑换物' &&
    Object.values(r.effect_tiers || {}).some(Boolean)).sort((a,b) => id(a)-id(b));
  assert.equal(items.length, 72);
  const signature = [];
  let observed = 0, empty = 0, numeric = 0, variable = 0, clientMatched = 0;
  for (const raw of items) {
    const tiers = raw.source === 'dungeon' ? ['heroic','mythic'] : ['lfr','normal','heroic','mythic'];
    for (const tier of tiers) {
      const level = raw.ilvl_tiers[tier], text = raw.effect_tiers[tier], label = id(raw) + '/' + tier;
      if (!text || text === '装备：') {
        assert.equal(at(raw,level,tier), null, label);
        assert.equal(parts(raw,295,tier), null, label);
        empty++;
        continue;
      }
      assert.equal(at(raw,level,tier), text, label);
      assert.equal(at(raw,level), text, label);
      assert.equal(at(raw,level,level), text, label);
      observed++;
      const initial = parts(raw,level,tier);
      const fixedText = parts => parts.map(p => p.index == null ? p.text : '#' + p.index).join('');
      for (const target of levels) {
        const result = parts(raw,target,tier);
        assert.ok(result, label + '→' + target);
        assert.equal(fixedText(result),fixedText(initial),label);
        for (const p of variables(result)) {
          assert.equal(p.value, Number(p.text.replaceAll(',','').replace(' 万','')) * (p.text.endsWith(' 万') ? 10000 : 1));
        }
      }
    }
    const mythic = parts(raw,raw.ilvl_tiers.mythic,'mythic');
    numeric += values(mythic).length;
    if (values(mythic).length) variable++;
    // 全组合验算数值，不代表每件都能升到所有装等。单独记录唯一的手册边界修正。
    for (const level of levels) {
      const result = values(parts(raw,level,'mythic'));
      assert.equal(result.length, effects[id(raw)]?.length || 0);
      const reference = client ? client(raw,level) : result;
      if (client) {
        if (id(raw) === 281056 && level === 324) {
          assert.deepEqual(reference, [5381,11302]);
          assert.deepEqual(result, [5382,11302]);
          reference[0] = 5382;
        }
        assert.deepEqual(result, reference, id(raw) + '/' + level);
        clientMatched += result.length;
      }
      signature.push([id(raw),level,reference]);
    }
  }
  assert.deepEqual([observed,empty,numeric,variable],[214,12,102,65]);
  const digest = createHash('sha256').update(JSON.stringify(signature)).digest('hex');
  // 基于客户端表独立计算的预算档指纹，含 324 档原文修正。
  assert.equal(digest, '67acb85be14694c280e5121970c2f08b163538a9631841a5f4eeb01582433a34');
  for (const row of rows) if (!items.includes(row)) assert.equal(at(row,321), null);
  const get = key => items.find(row => id(row) === key);
  // 20261219-205844 手册中的独立时空漫游档。仅用于校准，不作大秘境奖励。
  for (const [item, observed] of [[158367,4601],[158374,18749],[159618,99135],[159644,25541]]) {
    assert.equal(values(parts(get(item),266,'mythic'))[0],observed,item + '/timewalking');
  }
  // 214 不在升级界面内，仅用作未参与倍率校准的低装等留出样本。
  if (client) {
    const crystal = get(250255);
    assert.equal(crystal.ilvl_tiers.normal,214);
    const [cost, absorb] = client(crystal,214);
    assert.equal(cost,6219);
    assert.equal(absorb,211625);
    assert.match(crystal.effect_tiers.normal,/6,219点.*211,625点/);
  }
  const neck = get(268265);
  assert.deepEqual(values(parts(neck,328,'heroic')), [397,66]);
  assert.equal(at(neck,295,'lfr'), neck.effect_tiers.lfr);
  assert.equal(at(get(268215),295,'lfr'), null);
  assert.deepEqual(values(parts(get(268215),328,'heroic')), [354,59]);
  assert.deepEqual(variables(parts(get(270166),295,'lfr')).map(p => p.index),[1,3]);
  assert.deepEqual(variables(parts(get(270166),318,'heroic')).map(p => p.index),[1,5]);
  assert.doesNotMatch(at(get(270166),295,'lfr'), /150%/);
  assert.match(at(get(280617),341,'mythic'),/167 万点伤害.*\|cnRED_FONT_COLOR:\n\n仅适用于坦克专精。\|r/);
  assert.match(at(get(158367),341,'mythic'), /2\.4秒内每0\.8秒造成13,961点/);
  assert.deepEqual(values(parts(get(250225),341,'mythic')), [354,25,379]);
  assert.equal(at({...neck,season_id:'other'},321),null);
  assert.equal(at({...neck,source:'dungeon'},321),null);
  assert.equal(at({...neck,slot:'套装兑换物'},321),null);
  assert.equal(at({...neck,official_item_id:'constructor'},321),null);
  assert.equal(at(neck,'321'),null);
  assert.equal(at(neck,320),null);
  assert.equal(at(neck,321,'unknown'),null);
  for (const text of ['', '装备：', neck.effect_tiers.heroic.replace('367','368'),
    neck.effect_tiers.heroic.replace('7%','8%'), neck.effect_tiers.heroic.replace('367','367%')]) {
    const changed = structuredClone(neck);
    changed.effect_tiers.heroic = text;
    assert.equal(at(changed,328,'heroic'),null);
  }
  assert.equal(JSON.stringify(rows),original);
  console.log('PASS 72 件，214 档原文回读、12 档无特效，65 件 102 个变量 × 24 个预算档。' +
    (client ? '客户端核对 ' + clientMatched + ' 个数值，含凰刃 324 手册优先 1 处。' : '按客户端指纹校验。'));
}

async function main(args) {
  let rows;
  if (args[0] === '--snapshot') {
    args.shift();
    rows = JSON.parse(fs.readFileSync(args.shift(), 'utf8'));
  } else {
    const port = !args.length || args[0] === '--client' ? 55884 : Number(args.shift());
    const request = await fetch('http://127.0.0.1:' + port + '/fixture/rest/v1/rpc/get_public_loot_detail',
      {method:'POST',redirect:'error'});
    assert.ok(request.ok);
    rows = await request.json();
  }
  if (args.length && (args.length !== 2 || args[0] !== '--client')) throw Error('Expected --client <directory>');
  check(rows,args.length ? clientAt(args[1]) : null);
}
main(process.argv.slice(2)).catch(e => {console.error(e); process.exitCode = 1;});
