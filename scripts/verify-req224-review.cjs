'use strict';
// Uses only synthetic data, no network or real accounts.
const assert = require('node:assert/strict');
const {createReview,inferPause} = require('../lib/raidReview.cjs');
const evidence = require('../js/raidReviewEvidence.js');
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
      {data:drops,nextPageTimestamp:mode==='stuck'?3000:mode==='malformed'?'500000':null};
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
function checkRounds() {
  const ids = [1,2,3,4,5,6,7,8];
  const plan = new Set(ids);
  const pickups = (ids,t) => ids.map((id,i)=>({id,t:t+i*1000,skill:1307612,type:'applydebuff'}));
  const regular = pickups(ids,14000), changed = pickups([1,2,3,4,5,6,9,10],84000);
  const f = {special:true,participants:[...ids,9,10],roles:{},chains:[],deaths:[],
    phases:[{id:1,t:50},{id:2,t:170000},{id:3,t:300000},{id:2,t:400000}],
    events:[...regular,...changed,...pickups(ids,170000)]};
  assert.equal(evidence.phaseAt(f,49),'?');
  assert.equal(evidence.phaseAt(f,50),'1');
  assert.equal(evidence.phaseAt(f,170000),'2');
  assert.equal(evidence.phaseAt(f,410000),'2');
  assert(!evidence.reached(f,'2',169999));
  assert(evidence.reached(f,'2',170000));
  assert(evidence.reached(f,'3',450000));
  assert(evidence.reached({...f,phases:[]},'?',0));
  assert(evidence.present(f,8));
  assert.equal(evidence.firstDeaths(f).length,0);
  assert.deepEqual(evidence.firstDeaths({deaths:[{id:3,t:1},{id:4,t:1},{id:1,t:2}]}).map(d=>d.id),[3,4]);
  assert(!evidence.present({...f,roles:{11:'输出'}},11));
  const all = evidence.eggs(f,Infinity,plan);
  assert.equal(all.length,2);
  assert(all[0].checked && !all[0].absent.length);
  assert.deepEqual(all[1].absent,[7,8]);
  assert.deepEqual(all[1].outside,[9,10]);
  assert.equal(evidence.eggs({...f,events:changed},Infinity,null)[0].number,2);
  assert.equal(evidence.eggs({...f,special:false},Infinity,plan).length,0);
  assert.equal(evidence.eggs({...f,phases:[]},Infinity,plan).length,0);
  assert(!evidence.eggs(f,85000,plan)[1].checked);
  assert.equal(evidence.eggs(f,85000,plan)[1].picks.length,2);
  assert(!evidence.eggs(f,Infinity,null)[1].checked);
  for (const partial of [
    {participants:undefined}, {participants:ids.slice(1)},
    {events:regular.slice(1)}, {events:[...regular,regular.at(-1)]},
    {events:[...regular.slice(1),{...regular[0],t:56000}]},
    {events:[...pickups(ids,52000),...pickups(ids,61000)]}
  ]) for (const w of evidence.eggs({...f,...partial},Infinity,plan)) {
    assert(!w.checked && !w.absent.length && !w.outside.length);
  }
  assert.equal(evidence.roster([f],()=>Infinity).mode,null);
  assert.equal(evidence.roster([f,{...f,events:regular}],()=>Infinity).mode,null);
  assert.deepEqual(evidence.roster([{...f,events:regular},{...f,events:regular}],()=>Infinity).teams[0],plan);
  const group = [190000,201533,201533,201700,201800,202023].map((end,i)=>({id:i+1,t:180000+i,end}));
  const chain = (edits={},until=Infinity,member=0,together=false) =>
    evidence.chains({...f,chains:[{group,spread:490}],...edits},until,'2',member,together);
  assert.equal(chain()[0].ahead,11533);
  assert.equal(chain()[0].span,490);
  assert.equal(chain({},Infinity,2)[0].entries.length,6);
  assert.equal(chain({},Infinity,7).length,0);
  assert.equal(chain({},Infinity,0,true)[0].span,12023);
  assert.equal(chain({},179999).length,0);
  assert.equal(chain({},180001,5).length,0);
  assert.equal(chain({},201533)[0].span,null);
  assert.equal(chain({},201533)[0].entries.filter(e=>e.late).length,3);
  assert.match(chain({deaths:[{id:2,t:201633}]})[0].reason,/阵亡/);
  for (const items of [group.slice(1),[group[1],...group.slice(1)],
    [{...group[0],end:null},...group.slice(1)],[...group.slice(0,5),{...group[5],end:301000}],
    [...group.slice(0,5),{...group[5],end:401000}]]) {
    assert.equal(chain({chains:[{group:items,spread:490}]})[0].span,null);
  }
  const tied = {chains:[{group:[{...group[0],end:201533},...group.slice(1)],spread:490}]};
  assert.equal(chain(tied)[0].ahead,null);
  assert.equal(chain(tied)[0].span,null);
  assert.equal(chain(tied,Infinity,0,true)[0].span,490);
  assert.equal(evidence.median([]),null);
  assert.equal(evidence.median([999,367,1999]),999);
  assert.equal(evidence.median([100,500,200,800]),350);
}

function checkTeamPatterns() {
  const A = [1,2,3,4,5,6,7,8], B = [1,2,3,4,5,6,7,9];
  const pull = (id,a,b) => ({
    id, special:true, participants:[...A,9], phases:[{id:1,t:0},{id:2,t:170000}],
    events:[a,b].flatMap((ids,i)=>(ids || []).map((actor,j)=>({
      id:actor,skill:1307612,type:'applydebuff',t:15000+i*70000+j*1000
    }))), deaths:[],chains:[]
  });
  const all = ()=>Infinity;
  const analyse = rows=>evidence.roster(rows,all);
  assert.equal(analyse([pull(9,A,A)]).mode,null);
  const fixed = analyse([pull(9,A,A),pull(11,A,B),pull(15,A,A)]);
  assert.equal(fixed.mode,'fixed');
  assert.equal(fixed.coverage,5);
  assert.deepEqual([...fixed.others],[[9,1]]);
  const byWave = analyse([pull(1,A,B),pull(2,A,B),pull(3,A,B),pull(4,B,A)]);
  assert.equal(byWave.mode,'wave');
  const mixed = evidence.eggs(pull(4,B,A),Infinity,n=>evidence.assignment(byWave,3,n));
  assert.deepEqual(mixed[0].absent,[8]);
  assert.deepEqual(mixed[1].outside,[8]);
  // No cross-observation to distinguish alternating attempts from alternating waves.
  assert.equal(analyse([pull(1,A),pull(2,null,B),pull(3,A),pull(4,null,B)]).mode,null);
  assert.equal(analyse([pull(1,A,A),pull(2,A,A),pull(3,B,B),pull(4,B,B)]).mode,null);
  const alternate = [pull(2,A,A),pull(4,B,B),{special:false},pull(5),pull(7,B,B),pull(9,A),pull(11,B,B)];
  const result = analyse(alternate);
  assert.equal(result.mode,'alternate');
  assert.equal(result.attempts[3].id,7);
  const plan = {...result,swaps:new Set([3])};
  assert.equal(evidence.assignment(plan,3,1).has(8),true);
  assert.equal(evidence.assignment(plan,5,2).has(9),true);
  assert.equal(evidence.roster(alternate,f=>f.id===2?1000:Infinity).mode,null);

  const close = [0,0,300,500,700,850], split = [0,8000,8300,8500,8600,8700];
  const sequence = [0,800,2500,4900,7000,9500];
  function withChain(id,times) {
    const f = pull(id);
    f.chains = [{group:times.map((t,i)=>({id:i+1,t:180000,end:190000+t})),spread:times[5]-times[1]}];
    return f;
  }
  const pattern = times=>evidence.chainPattern(times.map((t,i)=>withChain(i+1,t)),all);
  assert.equal(pattern([close,close]).mode,null);
  assert.equal(pattern([close,close,close]).mode,'all');
  assert.equal(pattern([split,split,split,sequence]).mode,'split');
  assert.equal(pattern([split,split,close,close]).mode,null);
  assert.equal(pattern([sequence,sequence,sequence]).mode,null);
  const one = withChain(1,split);
  one.chains.push(one.chains[0],one.chains[0]);
  assert.equal(evidence.chainPattern([one],all).mode,null);
  const lost = withChain(4,split);
  lost.deaths.push({id:1,t:190050});
  assert.equal(evidence.chainPattern([lost],all).total,0);
  assert.equal(evidence.chainPattern([one],()=>195000).total,0);
}
(async()=>{
  checkRounds();
  checkTeamPatterns();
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
  assert.deepEqual(f.participants,head.fights[0].friendlyPlayers);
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
  mode='malformed';
  assert.equal((await run(service())).status,502);
  mode='public';
  for(let i=0;i<7;i++) assert.equal((await run(handle)).status,200);
  assert.equal((await run(handle)).status,429);
  console.log('REQ-224 PASS · 登录与公开性、合并读取、跨把职责、参战与阶段、固定与两种轮换、分工修订、断链习惯与不确定性、同刻与死亡排除、截止、分页和限流');
})().catch(e=>{console.error(e);process.exitCode=1;});
