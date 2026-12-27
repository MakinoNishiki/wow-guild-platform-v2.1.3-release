// 单元夹具只有数字与占位文案，不是采集数据，不读写游戏或本机报告。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {check} = require('./check-upgrade-effects.cjs');
const {scope,build} = require('../../data/loot-checks-s2.json');
const season = scope.current;
function fixture() {
  const snapshot = [], timewalking = [];
  for (const [id,heroic,mythic,tw] of [
    [158367,'2.4 与 0.8 为 5,393','2.4 与 0.8 为 6,896','2.4 与 0.8 为 4601'],
    [158374,'12 为 21,975','12 为 28,099','12 为 18,749'],
    [159618,'6 为 116,193','6 为 148,573','6 为 99,135'],
    [159644,'12 为 29,935 与 11,003','12 为 38,278 与 14,069','12 为 25,541 与 9,388'],
    [250255,'10,603 及 10 为 360,808','13,558 及 10 为 461,359']
  ]) {
    snapshot.push({source:'dungeon',season_id:season,official_item_id:id,boss_id:id,instance_id:'test',
      ilvl_tiers:{heroic:276,mythic:292},effect_tiers:{heroic,mythic}});
    if (tw) timewalking.push({id,boss:id,instance:'test',observed:{ilvl_tiers:266,effect_tiers:tw}});
  }
  const rows = structuredClone(snapshot).map(r=>({...r,boss:r.boss_id,instance:'test',dungeon_id:'test'}));
  const meta = {client:'12.1.7',build:'71586',type:'all',dungeon_tier_channel:'ej-link'};
  const samples = {build,season,source:'item-tooltip',rows:[{id:159618,ilvl:305,effect:'6 为 180271'}]};
  return {snapshot,evidence:{rows,timewalking,meta,unmatched:0},samples};
}

test('手册及漫游校准不计入实物，缺档、文本和取整差异单独提示', () => {
  const {snapshot,evidence} = fixture();
  const {physical,...base} = check(snapshot,evidence);
  assert.deepEqual(base,{anchors:10,timewalking:4,items:[],issues:[]});
  assert.equal(physical.status,'missing');
  assert.equal(physical.missing.length,70);
  evidence.timewalking[2].observed.effect_tiers = '6 为 99134';
  evidence.timewalking.pop();
  evidence.rows[4].effect_tiers.heroic = '10,603 及 11 为 360,808';
  const result = check(snapshot,evidence);
  assert.equal(result.anchors,9);
  assert.equal(result.timewalking,2);
  assert.equal(result.issues.length,3);
  assert.deepEqual(result.items,[]);
});

const automatic = (row,overrides = {}) => ({
  schema:1,addon:'1.0.31',build,status:'done',rows:{'159618/305':row}, ...overrides
});

test('跨账号、背包和穿戴及手工材料只计一个有效档，另一次升级单独计数', () => {
  const {snapshot,evidence,samples} = fixture();
  const row = samples.rows[0];
  const first = automatic(row);
  const second = automatic({...row,effect:'6 为 180,271'},{status:'interrupted',addon:'1.0.33'});
  second.rows['159618/308'] = {...row,ilvl:308,effect:'6 为 188,363'};
  const result = check(snapshot,evidence,samples,[first,second]);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.items,['159618/305','159618/308']);
  assert.equal(result.physical.automatic,2);
  assert.equal(result.physical.manual,1);
  assert.equal(result.physical.status,'partial');
  assert.deepEqual(result.physical.states,{done:1,interrupted:1});
  assert.equal(result.physical.missing.length,68);
});

test('实物标记冲突、跨账号不同或手工与实物不符时，同档无论先后均阻断', () => {
  const {snapshot,evidence,samples} = fixture();
  const row = samples.rows[0];
  const valid = automatic(row);
  const conflict = automatic({...row,effect:'private-content'});
  for (const [manual,batches] of [
    [undefined,[automatic({...row,conflict:true})]],
    [undefined,[valid,conflict]], [undefined,[conflict,valid]], [samples,[conflict]],
    [undefined,[automatic({...row,effect:'6 为 180,270'})]],
    [undefined,[automatic({...row,effect:'5 为 180,271'})]]
  ]) {
    const result = check(snapshot,evidence,manual,batches);
    assert.deepEqual(result.items,[]);
    assert.equal(result.issues.length,1);
    assert.match(result.issues[0],/159618\/305/);
    assert.deepEqual(result.physical.disputed,['159618/305']);
    assert.equal(result.physical.missing.length,69);
    assert.equal(result.physical.status,'blocked');
    assert.doesNotMatch(JSON.stringify(result),/private-content|180,270/);
  }
});

test('不接纳未知版本、键值不一致、非法状态、非目标编号及 292 手册档', () => {
  const {snapshot,evidence,samples} = fixture();
  const row = samples.rows[0];
  for (const alien of [{schema:2},{addon:'1.0.30'},{build:'old'},{status:'private-user'},
      {pending:-1},{rows:null},{rows:[row]},{rows:{'private-key':row}},{status:'unsupported'},
      {rows:{'158371/305':{...row,id:158371}}},{rows:{'159618/292':{...row,ilvl:292}}}]) {
    const result = check(snapshot,evidence,undefined,[automatic(row,alien)]);
    assert.deepEqual(result.items,[]);
    assert.equal(result.issues.length,1);
    assert.equal(result.physical.status,'blocked');
    assert.doesNotMatch(JSON.stringify(result),/private-/);
  }
});

test('空表、等候、部分和已关闭状态不代表实物验证通过', () => {
  const {snapshot,evidence} = fixture();
  const saved = ['waiting','partial','disabled','done'].map((status,i) =>
    automatic(null,{status,rows:i%2 ? {} : [], pending:status==='partial' ? 2 : 0}));
  const result = check(snapshot,evidence,undefined,saved);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.items,[]);
  assert.equal(result.physical.pending,2);
  assert.equal(result.physical.status,'missing');
  assert.equal(result.physical.missing.length,70);
});

test('不同版本、缺失来源和重复手册不放行', () => {
  const {snapshot,evidence} = fixture();
  evidence.rows[0].boss_id = 0;
  evidence.rows.push(evidence.rows[1]);
  assert.equal(check(snapshot,evidence).issues.length,2);
  evidence.meta.build = 'old';
  assert.equal(check(snapshot,evidence).anchors,0);
});

test('只核对独立提示中明确列出的装等，重号与不一致不视为通过', () => {
  const {snapshot,evidence,samples} = fixture();
  const run = () => check(snapshot,evidence,samples);
  assert.deepEqual(run().items,['159618/305']);
  samples.rows.push({...samples.rows[0]});
  assert.deepEqual(run().items,[]);
  assert.equal(run().issues.length,1);
  samples.rows.pop();
  samples.rows[0].effect = 'private-account';
  assert.deepEqual(run().items,[]);
  assert.equal(run().issues.length,1);
  assert.doesNotMatch(JSON.stringify(run()),/private/);
});

test('不把来源、赛季、版本不明或手册装等的材料当作高装等', () => {
  const {snapshot,evidence,samples} = fixture();
  for (const alien of [{source:'ej-link'},{season:'old'},{build:'old'},
      {rows:[{...samples.rows[0],ilvl:292}]},{rows:[{...samples.rows[0],id:0}]}]) {
    const result = check(snapshot,evidence,{...samples,...alien});
    assert.deepEqual(result.items,[]);
    assert.equal(result.issues.length,1);
  }
});
