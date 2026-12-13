'use strict';
// Uses only synthetic data, no network or real accounts.
const assert = require('node:assert/strict');
const {createReview,inferPause} = require('../lib/raidReview.cjs');
const code = 'Demo222222222222';
const head = { startTime:10, endTime:60000, fights:[
  {id:8,name:'演示',kill:false,encounterID:3492,difficulty:5,startTime:1000,endTime:9600,friendlyPlayers:[1,2,3,4,5,6],phaseTransitions:[{id:2,startTime:1200}]},
  {id:9,name:'其他首领',kill:false,encounterID:22,difficulty:4,startTime:10000,endTime:26000,friendlyPlayers:[1]},
  {id:11,kill:true,encounterID:3492}
]};
const actors = Array.from({length:6},(_,i)=>({id:i+1,name:'队员'+i,subType:'Mage',server:'must-not-return'}));
const debuffs = actors.map(p=>({fight:8,abilityGameID:1311611,targetID:p.id,type:'applydebuff',timestamp:1250}));
const drops = debuffs.map((d,i)=>({...d,type:'removedebuff',timestamp:[3100,4500,4500,4600,4800,4990][i]}));
const hit = {fight:8,abilityGameID:1307635,targetID:1,type:'damage',timestamp:1800,amount:0};
let mode='public', checks=0, fetches=0, death=5500;
const auth = async token=>token==='valid'?{id:'guildless'}:null;
const body = async req=>JSON.stringify({code:req.value});
async function query(q) {
  const data={visibility:mode==='unlisted'?'unlisted':'public'};
  if (q.includes('fights(killType:Wipes)')) {checks++; Object.assign(data,head);}
  else if (q.includes('masterData')) {
    fetches++;
    data.masterData={actors,abilities:[]};
  } else if (q.includes('playerDetails')) {
    data.f8={data:{playerDetails:{dps:actors}}};
    data.f9={data:{playerDetails:{healers:[actors[0]]}}};
  } else if (q.includes('graph(dataType:Casts')) {
    data.f9={data:{series:[]}};
  } else if (q.includes('d:table')) {
    data.d={data:{entries:[{id:4,fight:8,timestamp:death,killingBlow:{guid:1,name:'近战'}}]}};
  } else {
    assert(q.includes('fightIDs:[8]'));
    data.e = q.includes('startTime:1000,') ? {data:[...debuffs,hit,{...hit,targetID:3},{...hit,tick:true}],nextPageTimestamp:3000} :
      {data:drops,nextPageTimestamp:mode==='stuck'?3000:null};
  }
  return {reportData:{report:data}};
}
const service = () => createReview({auth,body,query});
async function run(handle,token='valid',value=code) {
  const result={};
  await handle({headers:{authorization:token?'Bearer '+token:''},value},{
    writeHead(status,h){result.status=status;assert.match(h['Cache-Control'],/no-store/);},
    end(s){result.data=JSON.parse(s);}
  },{});
  return result;
}
(async()=>{
  const collapse = [7,8,9,10].map(id=>({id,t:11000}));
  const casts = actors.map(p=>[p.id,[6200,7900,9950]]);
  assert.equal(inferPause(21000,collapse,casts).t,10000);
  assert.equal(inferPause(21000,[],casts),null);
  assert.equal(inferPause(21000,collapse,null),null);
  assert.equal(inferPause(21000,[...collapse,{id:1,t:10020}],casts),null);
  assert.equal(inferPause(21000,collapse,casts.map(([id,t])=>[id,[...t,15000]])),null);
  const handle=service();
  assert.equal((await run(handle,'')).status,401);
  assert.equal((await run(handle,'invalid')).status,401);
  assert.equal((await run(handle,'valid','https://example.org/reports/'+code)).status,400);
  assert.equal(checks,0);
  const [a,b]=await Promise.all([run(handle),run(handle)]);
  assert.equal(a.status,200);
  assert.equal(fetches,1);
  assert.deepEqual(a,b);
  assert.equal(a.data.fights.length,2);
  assert(!JSON.stringify(a.data).includes('must-not-return'));
  const [f,other]=a.data.fights;
  assert.equal(f.chains[0].spread,490);
  assert.equal(f.events.length,2);
  assert.equal(f.roles[1],'输出');
  assert.equal(other.roles[1],'治疗');
  assert.equal(other.special,false);
  assert.equal(f.deaths[0].t,4500);
  assert.equal(f.phases[0].t,200);
  mode='unlisted';
  assert.equal((await run(handle)).status,422);
  assert.equal(checks,3);
  mode='public';death=4600;
  assert.equal((await run(service())).data.fights[0].chains[0].spread,null);
  mode='stuck';
  assert.equal((await run(service())).status,502);
  mode='public';
  for(let i=0;i<7;i++) assert.equal((await run(handle)).status,200);
  assert.equal((await run(handle)).status,429);
  console.log('REQ-224 PASS · 登录与公开性、同报告合并读取、跨把职责、阶段时钟、直接命中、同刻多人、死亡排除、分页和限流');
})().catch(e=>{console.error(e);process.exitCode=1;});
