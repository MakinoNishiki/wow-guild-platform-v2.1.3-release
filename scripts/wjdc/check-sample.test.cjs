'use strict';
// Run with node --test scripts/wjdc/check-sample.test.cjs. Only in-memory fixtures.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {latestExport,validRunId,tierIssues} = require('../validate-export.js');
const {sample, clientBuild, assess, inspect} = require('./check-sample.cjs');
const current = '12.1.7.71586';
const info = [
  'Version!STRING:0|Product!STRING:0|Branch!STRING:0|Active!DEC:1',
  '12.1.7.71535|wow|cn|0',
  '12.1.7.71545|wow|us|1',
  '12.1.7.71555|wowt|cn|1',
  current + '|wow|cn|1'
].join('\r\n');
const body = (id = '20261219-104025') => 'WJDCDump = {' +
  'meta={type="all",run_id="' + id + '",client="12.1.7",build="71586",addon="1.0.29",loot_scan="tier-union-v1",tier_channel="ej-link",dungeon_tier_channel="ej-link"},' +
  'me={name="private-user"},' +
  'raids={{instance="raid",bosses={{boss="boss",loot={{id=11,ilvl=344,' +
  'ilvl_tiers={mythic=344},effect_tiers={mythic=""},socket_tiers={mythic=0}}}}}}},' +
  'dungeons={{instance="dungeon",bosses={{boss="boss",loot={{id=12,ilvl=292,' +
  'ilvl_tiers={mythic=292},effect_tiers={mythic=""},socket_tiers={mythic=2}}}}}}}}';
function status(opts = {}) {
  return assess({client:current,reference:current,addon:'1.0.29',verified:true,
    installedVersion:'1.0.29',latest:sample(body(),1),unreadable:0,...opts});
}

test('only one active CN retail installation can supply the build', () => {
  assert.equal(clientBuild(info), current);
  assert.throws(() => clientBuild(info.replace(current+'|wow|cn|1', current+'|wow|cn|0')));
  assert.throws(() => clientBuild(info + '\n' + current + '|wow|cn|1'));
});

test('empty effects and observed zero sockets are valid, absent keys are not', () => {
  const result = status();
  assert.equal(result.status,'ready-for-review');
  assert.deepEqual([result.latest.levels,result.latest.effects,result.latest.sockets],[2,2,2]);
  const gap = sample(body(),1,[11,12,13]);
  assert.equal(gap.matched,2);
  assert.equal(status({latest:gap}).status,'blocked');
  assert.ok(!JSON.stringify(result).includes('private-user'));
  for (const remove of ['effect_tiers={mythic=""},', ',socket_tiers={mythic=0}']) {
    const partial = sample(body().replace(remove, ''),1);
    assert.equal(status({latest:partial}).status,'blocked');
  }
});

test('only real calendar timestamps are eligible scan identifiers', () => {
  assert.equal(validRunId('20240229-235959'),true);
  for (const bad of ['20260229-000000','20261301-123000','20261218-240000','20261218-226000','20261218-000060',null])
    assert.equal(validRunId(bad),false);
});

test('early 1.0.29 exports without the difficulty union marker require a new scan', () => {
  for (const marker of ['', ',loot_scan="other"']) {
    const result = status({latest:sample(body().replace(',loot_scan="tier-union-v1"',marker),1)});
    assert.equal(result.status,'blocked');
    assert.ok(result.reasons.some(r => r.includes('tier-union-v1')));
    assert.ok(result.actions.some(a => a.includes('/wjdc all')));
  }
});

test('both journal channels must be active and timewalking cannot replace a reviewed difficulty', () => {
  for (const channel of ['tier_channel', 'dungeon_tier_channel']) {
    const latest = sample(body().replace(',' + channel + '="ej-link"', ''), 1);
    assert.equal(status({latest}).status, 'blocked');
  }
  const latest = sample(body().replace('ilvl_tiers={mythic=292}', 'ilvl_tiers={mythic=292,timewalking=266}')
    .replace('socket_tiers={mythic=2}', 'socket_tiers={mythic=2,timewalking=1}')
    .replaceAll('effect_tiers={mythic=""},socket_tiers={mythic=2', 'effect_tiers={mythic="",timewalking=""},socket_tiers={mythic=2'),
    1, [11,12]);
  assert.deepEqual([latest.levels, latest.matchedLevels, latest.timewalking, latest.issues], [3,2,1,0]);
  const all = {...latest, matched:330, required:330, matchedLevels:1070};
  assert.equal(status({latest:all}).status, 'ready-for-review');
  assert.equal(status({latest:{...all,matchedLevels:1069}}).status, 'blocked');
});

test('71586 allows one measured LFR effect only for the verified necklace and source', () => {
  const meta = {client:'12.1.7', build:'71586', addon:'1.0.29', run_id:'20261219-205844',
    type:'all', loot_scan:'tier-union-v1', tier_channel:'ej-link', dungeon_tier_channel:'ej-link'};
  const item = {id:268265, name:'亚基克星藏骨匣', slot:'颈部', venomcurse:'毒咒', ilvl:344,
    ilvl_tiers:{lfr:289,normal:302,heroic:315,mythic:344}, socket_tiers:{lfr:2,normal:2,heroic:2,mythic:2},
    stamina_tiers:{lfr:1309,normal:1518,heroic:1768,mythic:2466}, secondary_tiers:{}, effect_tiers:{}};
  const reduction = '装备： 在盘卷蛇岛与烈毒之渊中，受到致命剧毒的伤害降低7%。';
  for (const [key,value,up,down] of [['lfr',76],['normal',83,337,56],['heroic',91,367,61],['mythic',107,433,73]]) {
    item.secondary_tiers[key] = {精通:value,急速:value,爆击:value,全能:value};
    item.effect_tiers[key] = reduction + (up ?
      '\n装备： 你的法术和技能有几率使你的一项随机次要属性提高'+up+'，但会使你的其他次要属性降低'+down+'，持续12秒。' : '');
  }
  item.effect = item.effect_tiers.mythic;
  item.secondary_values = item.secondary_tiers.mythic;
  const row = {seg:'团本',instance:'烈毒之渊',boss:'乌拉特克',item};
  assert.deepEqual(tierIssues([row], meta), []);
  for (const changes of [{client:'12.2.0'},{build:'71535'},{type:'smoke'},{abnormal:true},
    {tier_channel:'unavailable'},{loot_scan:''},{addon:'1.0.28'},{partial:true}])
    assert.ok(tierIssues([row], {...meta,...changes}).length);
  for (const change of [r => r.boss='其他首领', r => r.item.name='重名', r => r.item.socket_tiers.lfr=1,
    r => r.item.ilvl_tiers.lfr=302, r => r.item.stamina_tiers.lfr=1500, r => r.item.effect_tiers.lfr='',
    r => r.item.effect_tiers.lfr=reduction.replace('7%','17%'), r => r.item.effect_tiers.lfr=item.effect_tiers.normal,
    r => r.item.effect_tiers.normal=reduction, r => r.item.effect_tiers.heroic=item.effect_tiers.normal,
    r => r.item.effect_tiers.mythic=r.item.effect=item.effect.replace('433','434')]) {
    const bad = structuredClone(row);
    change(bad);
    assert.ok(tierIssues([bad], meta).length);
  }
});

test('unreviewed client build blocks even when freshly sampled', () => {
  const result = status({reference:'12.1.7.71535'});
  assert.equal(result.status,'blocked');
  assert.equal(result.reasons.length,1);
  assert.ok(result.actions.every(a=>!a.includes('/wjdc all')));
});

test('partial runs, invalid installation, unreadable or missing saves remain blocked', () => {
  for (const field of ['partial=true','smoke=true','abnormal=true','type="me"']) {
    const save = sample(body().replace('type="all"',field),10);
    assert.equal(status({latest:save}).status,'blocked');
  }
  const failed = sample(body().replace('loot={{id=11','failed={987},loot={{id=11'),10);
  assert.equal(status({latest:failed}).status,'blocked');
  for (const opts of [{verified:false},{unreadable:1},{latest:null}]) {
    assert.equal(status(opts).status,'blocked');
  }
});

function mockAccounts(t, files) {
  const dir = path.resolve('mock-game','_retail_');
  const accounts = files.map((_,i) => 'account-' + i);
  const index = filename => accounts.findIndex(k => filename.includes(k));
  const seen = [];
  t.mock.method(fs, 'readdirSync', () => accounts.map(name=>({name,isDirectory:()=>true})));
  t.mock.method(fs, 'statSync', filename => ({mtimeMs:files[index(filename)].time || 100}));
  t.mock.method(fs, 'readFileSync', filename => {
    seen.push(filename);
    if (filename.endsWith('.build.info')) return info;
    if (filename.endsWith('.json')) return JSON.stringify({build:current,entries:{11:{item:'x'},12:{item:'y'},13:{public:'z'}}});
    if (filename.endsWith('.toc')) return '## Version: 1.0.29';
    if (index(filename) >= 0) return files[index(filename)].text;
    return 'identical plugin';
  });
  return {dir,seen};
}

test('precheck reads only active exports and sanitizes broken private data', t => {
  const {dir,seen} = mockAccounts(t,[{text:body()},{text:'"private-account-parser-error"'},{text:body('20261301-120000')}]);
  const result = inspect(dir);
  assert.equal(result.status,'blocked');
  assert.equal(result.latest.run,'20261219-104025');
  assert.equal(latestExport(dir).unreadable,2);
  assert.ok(!/private|account|mock-game/.test(JSON.stringify(result)));
  assert.ok(seen.every(name=>!name.endsWith('.bak')));
});

test('validator and precheck choose actual latest run over recent writes and earlier ties', t => {
  const old = body('20261017-160750').replace('1.0.29','1.0.28');
  const files = [{time:5000,text:old},{time:4000,text:old},{time:1,text:'\uFEFF'+body()}];
  const {dir} = mockAccounts(t,files);
  for (let i=0;i<2;i++) {
    const result = inspect(dir);
    assert.equal(result.status,'ready-for-review');
    assert.equal(result.latest.run,'20261219-104025');
    assert.equal(latestExport(dir).latest.env.WJDCDump.meta.run_id,result.latest.run);
    files.reverse();
  }
  files[2].text = body('20261219-104026').replace('type="all"','partial=true');
  assert.equal(inspect(dir).status,'blocked');
  assert.equal(inspect(dir).latest.run,'20261219-104026');
});

test('ties across accounts never return an arbitrary latest sample', t => {
  const {dir} = mockAccounts(t,[{time:5,text:body()},{time:300,text:body()},{text:body('20261017-160750')}]);
  assert.deepEqual(latestExport(dir),{latest:null,ambiguous:true,unreadable:0});
  const result = inspect(dir);
  assert.equal(result.status,'blocked');
  assert.equal(result.latest,null);
  assert.ok(result.reasons.some(r=>r.includes('最新扫描编号相同')));
  assert.ok(result.actions.every(a=>!a.includes('/wjdc all')));
  assert.ok(!/private|account|mock-game/.test(JSON.stringify(result)));
});

test('validator hides private paths on read errors', () => {
  const secret = path.join('mock-game','private-account','no-save.lua');
  for (const args of [[secret],['--wow-dir',secret]]) {
    const result = spawnSync(process.execPath,[require.resolve('../validate-export.js'),...args],{encoding:'utf8'});
    assert.equal(result.status,2);
    assert.doesNotMatch(result.stderr+result.stdout,/private-account|mock-game/);
  }
});
