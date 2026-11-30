'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const createRoute = require('../lib/wclPlannerRoster.cjs');
const dict = require('../js/wbRaidSpecs.js');
const code = 'YNn3RvaJHy2Fz9fC';

async function fixture() {
  const f4 = { id: 4, name: '乌拉特克', encounterID: 3492, friendlyPlayers: [2,1], friendlySpecs: ['Frost','Holy'] };
  const f5 = { ...f4, id: 5, friendlyPlayers: [3,1], friendlySpecs: ['Frost','Discipline'] };
  const report = { visibility: 'public', fights: [{id: 1, encounterID: 0},f4,f5], masterData: {actors: [
    {id: 1, name: '同名', server: '甲服', subType: 'Priest'},
    {id: 2, name: '同名', server: '乙服', subType: 'Mage'},
    {id: 3, name: '替补', server: null, subType: 'DeathKnight'},
    {id: 4, name: '整场未上', server: '甲服', subType: 'Warrior'},
  ]} };
  let upstreamCalls = 0, hold, reject;
  const api = createRoute(async (_query, variables, localized) => {
    assert.equal(variables.code,code);
    assert.equal(localized,true);
    upstreamCalls++;
    if (hold) await hold;
    if (reject) throw Object.assign(Error('WCL 速率限制'), {wclStatus:429});
    return {reportData:{report}};
  });
  // Use a new address for unrelated test cases to exercise the public limits separately.
  let client = 0;
  async function call(params, addr = String(++client)) {
    const res = {writeHead(status, headers){this.status=status; this.headers=headers;},end(body){this.body=JSON.parse(body);}};
    await api({socket:{remoteAddress:addr}},res,{},new URLSearchParams(params));
    return res;
  }
  const ok = async fight => {
    const res = await call({code, ...(fight?{fight}:{})});
    assert.equal(res.status,200); assert.equal(res.headers['Cache-Control'],'no-store');
    return res.body;
  };
  assert.deepEqual((await ok()).fights.map(f=>f.id),[4,5]);
  assert.deepEqual((await ok(4)).roster,[
    {name:'同名',realm:'乙服',classFile:'MAGE',specId:64}, {name:'同名',realm:'甲服',classFile:'PRIEST',specId:257},
  ]);
  assert.deepEqual((await ok(5)).roster,[
    {name:'替补',realm:null,classFile:'DEATHKNIGHT',specId:251}, {name:'同名',realm:'甲服',classFile:'PRIEST',specId:256},
  ]);
  f5.friendlySpecs = ['Frost'];
  assert.ok((await ok(5)).roster.every(p=>p.specId===null));
  f5.friendlySpecs = ['Unrecognized','Discipline'];
  assert.equal((await ok(5)).roster[0].specId,null);
  assert.equal((await call({code,fight:99})).status,422);
  for(const visibility of ['unlisted','private',null]){
    report.visibility=visibility;
    const res=await call({code,fight:5});
    assert.equal(res.status,422);assert.equal(res.body.roster,undefined);
  }
  report.visibility='public'; report.masterData.actors[0].name='Player 12';
  assert.equal((await call({code,fight:5})).status,422);
  report.masterData.actors[0].name='同名';
  const before=upstreamCalls;
  for(const malformed of [{code:'a:'+code}, {code:'https://example.com'}, {code,fight:'5.2'}, {code,fight:'-1'}, {code,fight:'last'}])
    assert.equal((await call(malformed)).status,400);
  assert.equal(upstreamCalls,before);
  let release;
  hold=new Promise(resolve=>{release=resolve;});
  const pair=Promise.all([call({code,fight:5}), call({code,fight:5})]);
  release();assert.ok((await pair).every(r=>r.status===200));
  assert.equal(upstreamCalls,before+1);
  hold=null;reject=true;
  assert.equal((await call({code})).status,429);
  reject=false;
  for(let i=0;i<12;i++) assert.equal((await call({code},'192.0.2.14')).status,200);
  const limited=await call({code},'192.0.2.14');
  assert.equal(limited.status,429); assert.equal(limited.headers['Retry-After'],'60');
  assert.equal(dict.byId(1480).name,'恶魔猎手·噬灭');
  assert.equal(dict.wclSpecId('DEMONHUNTER','Devourer'),1480);
  assert.equal(dict.wclSpecId('Paladin','Frost'),null);
  console.log('通过：同场专精、换人、同名跨服、缺字段、未知专精、私有/匿名、无效入参、并发合并与上游限流。');
}

async function live() {
  // Start the actual HTTP handler with the project's server-side credentials.
  process.env.DEPLOY_RUN_PORT='0';
  process.env.DEPLOY_RUN_HOST='127.0.0.1';
  const server = require('../server.js').startServer();
  try {
    if (!server.listening) await once(server,'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api/wcl/planner-roster?code=' + code;
    const get = async suffix => {
      const res=await fetch(base + suffix,{signal:AbortSignal.timeout(20000)});
      const body=await res.json();assert.equal(res.status,200,body.message);
      return body;
    };
    const list=await get('');
    for(const id of [4,5]){
      assert.ok(list.fights.some(f=>f.id===id));
      const {fight,roster}=await get('&fight='+id);
      assert.equal(fight.id,id);assert.equal(roster.length,20);
      assert.ok(roster.every(p=>p.name && p.realm && dict.byId(p.specId)?.classFile===p.classFile));
      console.log('本地 HTTP 已核实公开报告第 '+id+' 把：'+fight.name+'，20 名角色的姓名、服务器、职业与专精完整。');
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
}

(async()=>{await fixture(); if(process.argv.includes('--live')) await live();})()
  .catch(error=>{console.error(error.message); process.exitCode=1;});
