// REQ-237 · node scripts/verify-loot-upgrade-stats.cjs [55884 | --snapshot <reviewed-B.json>] [--client <目录>]
// --client 只读仓库外的国服 12.1.7.71586 数据。StatItems.json 是 ItemSparse 的本季物品子集。
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {at} = require('../js/lootUpgradeStats.js');
const season = require('../data/loot-checks-s2.json').scope.current;
const levels = [266,269,272,276,279,282,285,289,292,295,298,302,305,308,311,315,318,321,324,328,331,334,341,344];
const id = row => Number(row.official_item_id);

// 直接从客户端表计算，不读取网页的预算、部位或权重索引。
function clientAt(directory) {
  const read = name => fs.readFileSync(path.join(directory, name), 'utf8');
  const db2 = name => new Map(JSON.parse(read(name + '.json')).map(row => [row.ID, row]));
  const gt = name => new Map(read(name + 'MultByILvl.txt').trim().split(/\r?\n/).slice(1).map(line => {
    const [level, ...factors] = line.split('\t').map(Number);
    assert.equal(factors.length, 4);
    return [level, factors];
  }));
  const points = db2('RandPropPoints'), base = db2('Item'), items = db2('StatItems');
  const ratings = gt('CombatRatings'), stamina = gt('Stamina');
  const names = {3:'敏捷',4:'力量',5:'智力',32:'爆击',36:'急速',40:'全能',49:'精通',
    71:'力量 敏捷 智力',72:'力量 敏捷',73:'敏捷 智力',74:'力量 智力'};
  const buckets = {1:0,5:0,7:0,15:0,17:0,20:0,26:0,3:1,6:1,8:1,10:1,12:1,2:2,9:2,11:2,16:2,
    13:3,14:3,21:3,22:3,23:3};
  return (raw, ilvl) => {
    const item = items.get(id(raw));
    const inv = item.InventoryType, info = base.get(id(raw));
    assert.ok(item.StatPercentageOfSocket.every(p => p === 0));
    assert.equal(inv, info.InventoryType);
    const slot = inv === 26 && info.SubclassID === 19 ? 3 : buckets[inv];
    const category = [2,11].includes(inv) ? 3 : inv === 12 ? 2 : info.ClassID === 2 ? 1 : 0;
    const budget = points.get(ilvl).EpicF[slot];
    assert.ok(budget > 0);
    const result = {ilvl,primary:{},secondary:{},stamina:null};
    item.StatModifier_bonusStat.forEach((type, index) => {
      if (type === -1) return;
      const green = [32,36,40,49].includes(type);
      const multiplier = type === 7 ? stamina.get(ilvl)[category] : green ? ratings.get(ilvl)[category] : 1;
      const value = Math.round(budget * item.StatPercentEditor[index] / 10000 * multiplier);
      if (type === 7) result.stamina = value;
      else {
        const attrs = green ? result.secondary : result.primary;
        for (const key of names[type].split(' ')) attrs[key] = (attrs[key] || 0) + value;
      }
    });
    return result;
  };
}

function check(rows, client) {
  const original = JSON.stringify(rows);
  const gear = rows.filter(x => x.season_id === season && x.slot !== '套装兑换物').sort((a,b) => id(a)-id(b));
  assert.equal(gear.length,309);
  assert.equal(new Set(gear.map(id)).size,309);
  assert.equal(gear.filter(x => x.ilvl_tiers.mythic === 344).length,26);
  const signature = [];
  let active = 0, lower = 0;
  for (const raw of gear) {
    // 全组合只验算术。实际能否升级到该档另由 verify-loot-upgrades.cjs 逐条校验。
    for (const ilvl of levels) {
      const output = at(raw, ilvl);
      assert.ok(output, id(raw) + '/' + ilvl);
      if (client) assert.deepEqual(output, client(raw, ilvl), id(raw) + '/' + ilvl);
      const {primary, secondary, stamina} = output;
      signature.push([id(raw),ilvl,Object.entries(primary).sort(),Object.entries(secondary).sort(),stamina]);
    }
    for (const [key,ilvl] of Object.entries(raw.ilvl_tiers)) {
      const recorded = {ilvl, primary:raw.primary_tiers?.[key] || {}, secondary:raw.secondary_tiers?.[key] || {},
        stamina:raw.stamina_tiers?.[key] ?? null};
      if (client) assert.deepEqual(client(raw,ilvl),recorded,id(raw) + '/' + key);
      if (ilvl < 266) {
        assert.equal(at(raw,ilvl),null);
        lower++;
      } else {
        assert.deepEqual(at(raw,ilvl),recorded,id(raw) + '/' + key);
        active++;
      }
    }
  }
  assert.deepEqual([active,lower],[822,164]);
  // 指纹来自独立客户端路径，禁止从网页结果自行刷新。
  assert.equal(createHash('sha256').update(JSON.stringify(signature)).digest('hex'),
    'ba310d67cd83ceca1ecf60f87a5e6b4cd653629b41108e1591a80011ddba202b');
  for (const row of rows) if (row.season_id !== season || row.slot === '套装兑换物') assert.equal(at(row,321),null);
  const find = n => gear.find(x => id(x) === n);
  const neck = find(268265);
  assert.deepEqual(at(neck,328),{ilvl:328,primary:{},secondary:{全能:98,精通:98,急速:98,爆击:98},stamina:2053});
  assert.deepEqual(at(find(273793),341),{ilvl:341,primary:{敏捷:101,智力:586},secondary:{精通:58,全能:46},stamina:2118});
  assert.deepEqual(at(find(250244),321),{ilvl:321,primary:{},secondary:{},stamina:null});
  assert.equal(at({...neck,season_id:'S2'},321),null);
  assert.equal(at({...neck,official_item_id:'constructor'},321),null);
  assert.equal(at({...neck,slot:'肩部'},321),null);
  assert.equal(at({...neck,stamina_tiers:null},321),null);
  assert.equal(at({...neck,primary_stats:['力量']},321),null);
  assert.equal(at(neck,320),null);
  assert.equal(at(neck,'321'),null);
  const changed = structuredClone(neck);
  changed.secondary_tiers.heroic.全能++;
  assert.equal(at(changed,321),null);
  assert.equal(JSON.stringify(rows),original);
  console.log('PASS 309 件×24 个预算档，822 个当前手册档，26 件固定 344、组合智力、首饰、纯特效及异常数据。' +
    (client ? '客户端另对齐 164 个低档，合计 986 档。' : '未传客户端目录，按客户端指纹校验。'));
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
