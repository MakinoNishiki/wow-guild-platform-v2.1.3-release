'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { score, plan, MAX_LEVEL } = require('../js/mythicPlanMath.js');
const empty = () => Array.from({ length: 8 }, (_, id) => ({ id, level: 0, score: 0 }));
const trial = (target, options) => plan({ target, rows: empty(), ...options });

// 去除角色和队友信息的国服 S2 公开成绩。顺序为挑战 ID、层数、用时、限时、来源显示分。
const timed = [
  [587,25,1890516,2040999,562.7], [399,25,1667116,1680999,560.3],
  [586,24,1694086,1920999,549.4], [584,24,1617153,1800999,548.8],
  [249,24,1858902,1980999,547.3], [585,24,1690003,1800999,547.3],
  [588,24,1698349,1800999,547.1], [250,24,1882707,1920999,545.7]
].map(([id,level,durationMs,timerMs,score]) => ({id,level,durationMs,timerMs,score}));

test('试算层数包含额外台阶，限时奖励在剩余 40% 封顶，拒绝把超时当作限时', () => {
  assert.deepEqual(Array.from({length: 12}, (_, i) => score(i + 2)),
    [155,170,185,215,230,260,275,290,320,335,365,380]);
  assert.equal(score(25), 560);
  assert.equal(score(12, 10), 368.75);
  assert.equal(score(15, 40), 425);
  assert.equal(score(15, 50), 425);
  assert.equal(score(0), 0);
  for (const v of [score(1), score(-3), score(2.5), score(10, -1), score(MAX_LEVEL + 1)]) assert.ok(Number.isNaN(v));
  for (const row of timed) {
    const margin = 100 * (1 - row.durationMs / (row.timerMs - 999));
    assert.equal(Number(score(row.level, margin).toFixed(1)), row.score);
  }
});

test('国服不同层数的独立样本，含加分台阶与限时余量封顶', () => {
  const samples = [
    [2,933430,1800000,170], [5,986560,1980000,230], [8,1033501,1800000,290],
    [10,860017,1680000,335], [11,1238069,1920000,348.3], [12,1177806,1920000,379.5],
    [13,1279953,1800000,390.8], [14,1519481,1800000,400.8]
  ];
  for (const [level, time, timer, shown] of samples) {
    assert.equal(Number(score(level, 100 * (1 - time / timer)).toFixed(1)), shown);
  }
});

test('纯目标 2500 两条路线均列八本，稳妥压最高层，效率少一趟', () => {
  const safe = trial(2500);
  const fast = trial(2500, {mode:'fast'});
  assert.equal(safe.status, 'ok');
  assert.equal(safe.total, 2500);
  assert.deepEqual(safe.rows.map(r=>r.nextLevel), [10,10,10,10,10,10,9,9]);
  assert.deepEqual(fast.rows.map(r=>r.nextLevel), [12,12,12,12,12,12,10,0]);
  assert.deepEqual([fast.cap, fast.runs, fast.total, fast.surplus], [12,7,2510,10]);
  assert.deepEqual(trial(2500, {mode:'fast',cap:10}).rows, safe.rows);
  assert.deepEqual(trial(3000, {mode:'fast'}).rows, trial(3000).rows);
});

test('国服总分与逐本四舍五入和不同，保留总分和原数组，两个路线只计算净增', () => {
  const original = structuredClone(timed);
  const options = { season:'season-mn-2', rows:timed, current:4408.7 };
  const safe = trial(4450, options);
  const fast = trial(4450, {...options, mode:'fast'});
  assert.equal(timed.reduce((n,r)=>n+r.score,0).toFixed(1), '4408.6');
  assert.equal(safe.current, 4408.7);
  assert.equal(safe.gap, 41.3);
  assert.deepEqual([safe.runs, safe.maxLevel, safe.total.toFixed(1)], [4,25,'4461.3']);
  assert.deepEqual([fast.runs, fast.maxLevel, fast.total.toFixed(1)], [1,27,'4453.0']);
  assert.equal(fast.rows.find(r=>r.priority===1).id, 250);
  assert.deepEqual(fast.rows.map(r=>r.id), timed.map(r=>r.id));
  assert.deepEqual(timed, original);
  assert.equal(trial(4450, {...options, mode:'fast',cap:26}).runs, 2);
  assert.equal(trial(4450, {...options, mode:'fast',cap:25}).runs, 4);
  const noTime = trial(4450, {...options,rows:timed.map(({id,level,score})=>({id,level,score}))});
  assert.equal(noTime.gap, 41.3);
  assert.equal(noTime.current, 4408.7);
});

test('部分有成绩，保留高分，支持补空白本和同层提速', () => {
  const rows = empty().map(row=>({...row,level:12,score:365}));
  rows[2] = {id:2,level:0,score:0};
  const route = trial(2920, {rows});
  assert.equal(route.runs, 1);
  assert.equal(route.rows[2].nextLevel, 12);
  assert.equal(route.total, 2920);
  const same = trial(2921, {rows:route.rows.map(r=>({id:r.id,level:12,score:365})), margin:10});
  assert.equal(same.runs, 1);
  assert.equal(same.maxLevel, 12);
  assert.equal(same.total, 2923.75);
  assert.equal(same.rows[0].gain, 3.75);
});

test('超时成绩按已有值计入，低一层限时也能提高，不按超时层数虚增总分', () => {
  const rows = timed.map(row=>({...row, inTime:false, level:25, score:319, durationMs:2032976,timerMs:1980999}));
  const r = trial(2553, {rows});
  assert.equal(r.current, 2552);
  assert.equal(r.runs, 1);
  assert.equal(r.maxLevel, 10);
  assert.equal(r.gain, 1);
});

test('刚好达标与已超过均不重打。自选上限和工具上限分别给出可达值', () => {
  for (const target of [4408.7, 4350]) {
    const r = trial(target, {rows:timed,current:4408.7});
    assert.equal(r.status, 'met');
    assert.equal(r.runs,0);
    assert.equal(r.total,4408.7);
    assert.equal(r.maxLevel,0);
    assert.ok(r.rows.every(row=>!row.priority && !row.gain && row.nextScore===row.score));
  }
  const low = trial(2500, {cap:9});
  assert.deepEqual([low.status,low.total,low.requiredCap,low.surplus], ['unreachable',2320,10,-180]);
  const hard = trial(9999, {mode:'fast'});
  assert.equal(hard.status, 'unreachable');
  assert.equal(hard.requiredCap, null);
  assert.equal(hard.total, 8 * score(MAX_LEVEL));
  const blocked = trial(4450, {rows:timed,current:4408.7,cap:24});
  assert.deepEqual([blocked.status,blocked.runs,blocked.gain,blocked.total],['unreachable',0,0,4408.7]);
});

test('角色总分取整后，微量提升不得反向显示为损失', () => {
  const rows = empty().map(r=>({...r,level:10,score:320}));
  rows[0] = {id:0,level:3,score:173.7,durationMs:1620216,timerMs:1800999};
  rows[1] = {id:1,level:10,score:320.1,durationMs:1797000,timerMs:1800999};
  rows[2] = {...rows[1],id:2};
  const r = trial(2999, {rows,current:2413.9,cap:3,margin:10});
  assert.equal(r.status,'unreachable');
  assert.ok(r.total>=r.current && r.gain>=0);
});

test('错误赛季、缺本、重复、漏成绩、非数、零目标等输入有明确错误', () => {
  const dup = empty(); dup[1].id='0';
  for (const bad of [{target:0},{target:-1},{target:'100'},{target:NaN},{target:1e308},{season:'season-mn-3'},
    {rows:[]},{rows:empty().slice(0,-1)},{rows:dup},{rows:Array(8)},{mode:'unknown'},{current:2500},
    {current:-1},{margin:41},{margin:-0.1},{cap:1},{cap:21.5},{cap:31}]) {
    const r = trial(2500, bad);
    assert.equal(r.status,'invalid');
    assert.ok(r.error);
  }
});

test('独立枚举八本可选层数，核对两种排序目标以及优先级、净增与保留项', () => {
  const rows = [0,0,0,155,160,173,198,210].map((s,id)=>({id,score:s,level:!s?0:s>=198?4:s>=170?3:2}));
  const all = [];
  function visit(i, highest, count, sum) {
    if (i === 8) return all.push({highest,count,sum});
    visit(i+1, highest, count, sum+rows[i].score);
    for (let level=2;level<=5;level++) {
      const val = score(level,10);
      if (val>rows[i].score) visit(i+1, Math.max(level,highest), count+1, sum+val);
    }
  }
  visit(0,0,0,0);
  for (const mode of ['steady','fast']) {
    all.sort(mode==='steady' ? (a,b)=>a.highest-b.highest||a.count-b.count : (a,b)=>a.count-b.count||a.highest-b.highest);
    for (let target=897;target<=1760;target+=7) {
      const optimum = all.find(o=>o.sum>=target);
      const r = trial(target, {mode,rows,cap:5,margin:10});
      if (!optimum) {
        assert.equal(r.status, 'unreachable');
      } else {
        assert.equal(r.status,'ok');
        assert.deepEqual([r.runs,r.maxLevel],[optimum.count,optimum.highest]);
        assert.ok(r.total>=target);
      }
      assert.equal(r.total,r.rows.reduce((s,row)=>s+row.nextScore,0));
      assert.ok(r.rows.every(row=>row.nextScore>=row.score && row.gain===row.nextScore-row.score));
      const todo = r.rows.filter(row=>row.nextLevel).sort((a,b)=>a.priority-b.priority);
      assert.ok(todo.every((row,i)=>row.priority===i+1 && (i===0 || todo[i-1].gain>=row.gain)));
    }
  }
});

test('浏览器与 Node 共用同一接口', () => {
  const ctx={window:{}};
  vm.runInNewContext(readFileSync(require.resolve('../js/mythicPlanMath.js'),'utf8'),ctx);
  assert.equal(ctx.window.WBMythicPlanMath.plan({target:2500,rows:empty()}).total,2500);
});
