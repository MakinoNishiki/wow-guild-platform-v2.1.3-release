'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createReplayRoutes,parse}=require('../lib/replay/routes.cjs');
const {createReplayScheduler}=require('../lib/replay/scheduler.cjs');
const {analyzer}=require('../lib/replay/engine.cjs');
const {setTimeout:pause}=require('node:timers/promises');
const cases=require('../wow-replay-kit/fixtures/cases.json');
const code='SyntheticOnly123',url='https://cn.warcraftlogs.com/reports/'+code;
const fight={kill:false,id:1,startTime:1000,endTime:41000,encounterID:3492,difficulty:5,friendlyPlayers:[1,2]};
function fixture(){
 const r={code,region:{slug:'KR'},visibility:'public',revision:1,segments:1,startTime:0,endTime:41000,
 masterData:{gameVersion:1,actors:[{id:1,name:'A',server:'S'},{id:2,name:'B',server:'S'}]},
 fights:[fight,{...fight,id:2,keystoneLevel:10},{...fight,id:3,difficulty:10}]};
 let pages=0,calls=0;
 const query=async q=>{
   calls++;
   const report={...r};
   if(q.includes('table(dataType:Deaths')){
     report.masterData={abilities:[{gameID:42,name:'模拟终击'}]};
     report.d={data:{entries:[{fight:Number(q.match(/fightIDs:\[(\d+)/)[1]),id:1,timestamp:2300,killingBlow:{guid:42,name:"模拟终击"},events:[1,2].map(()=>({type:"damage",targetID:1,timestamp:2200,ability:{guid:42,name:"模拟终击"}}))}]}};
   }
   if(q.includes('events(')){
     pages++;
     report.events=q.includes('startTime:1000,')?{data:[],nextPageTimestamp:2000}:
     {data:[1,2,3].map(()=>({type:'damage',targetID:1,timestamp:2200,abilityGameID:42,marker:'never-store'}))
       .concat({type:'death',timestamp:2300,targetID:1}),nextPageTimestamp:null};
   }
   return {reportData:{report}};
 };
 const api=createReplayRoutes({query,auth: async role=>({id:"test",app_metadata:{role}}),readBody:async req=>{let raw='';for await(const chunk of req)raw+=chunk;return raw}});
 return {api,r,query,counts:()=>[calls,pages]};
}
test('20 个独立订阅，单次分页，撤销、过期、撤权、修订与跨浏览器隔离',async()=>{
 const {api,r,counts}=fixture();
 const b={url,fightId:1,revision:'1/1/41000'};
 assert.throws(()=>parse(url.replace('cn.','evil.')));
 assert.equal((await api.route('summary',b)).fights.length,1);
 const ids=await Promise.all(Array.from({length:20},(_,i)=>api.route('submit',b,String(i))));
 await pause(5);
 assert.equal(new Set(ids.map(o=>o.id)).size,20);
 await api.route('cancel',ids[0],'0');
 await assert.rejects(api.route('status',ids[0],'0'),/EXPIRED/);
 await assert.rejects(api.route('status',ids[1],'2'),/EXPIRED/);
 for(let i=1;i<20;i++){
   const s=await api.route('status',ids[i],String(i));
   assert.equal(s.result.firstMs,1300);assert.equal(s.result.findings[0].hits,3);
   assert(!JSON.stringify(s).includes('never-store'));
 }
 await api.route('submit',{...b,url:url.replace('cn.','www.')},'next');
 assert.equal(counts()[1],2);assert.equal(api.scheduler.limits().hits,1);
 r.visibility='private';await assert.rejects(api.route('status',ids[1],'1'),/DENIED/);
 r.visibility='public';r.revision++;await assert.rejects(api.route('status',ids[1],'1'),/UPDATED/);
});
test('单调度器 3+10，队满仍合并，每人一个，超时实际取消',async()=>{
 let stopped=0;
 const s=createReplayScheduler({timeoutMs:20,execute:(_,signal)=>new Promise(resolve=>{
   signal.onabort=()=>{stopped++;resolve({})};
 })});
 const ids=Array.from({length:13},(_,i)=>s.submit(i,i,{}));
 assert.equal(s.limits().active,3);assert.equal(s.limits().waiting,10);
 assert.throws(()=>s.submit(13,13,{}),/FULL/);
 assert.throws(()=>s.submit(1,14,{}),/BUSY/);
 s.submit(13,0,{});
 await pause(150);assert.equal(stopped,13);assert.equal(s.status(0,ids[0].id).status,'timeout');
});
test('D1/D2 输入驱动',()=>{
 for(const {input,expected,id} of cases.slice(0,2)){
   const a=analyzer(fight,input.stopMs);
   for(const t of input.hitsMs||[])a.consume({type:'damage',timestamp:t+1000,targetID:1,abilityGameID:input.spell});
   for(const t of input.deathsMs||[input.deathMs])a.consume({type:'death',timestamp:t+1000,targetID:1});
   const result=a.finish();
   for(const [k,v] of Object.entries(expected))assert.equal((id==='D1'?result.findings[0]:result)[k],v);
 }
});
if(process.env.REPLAY_BROWSER==='1')test('Chrome 离线主流程',async()=>{
 process.env.WOW_BUTLER_SKIP_DOTENV='1';
 const {api,counts,r}=fixture();
 const http=require('node:http'),fs=require('node:fs');
 const app=require('../server.js');
 const server=http.createServer((req,res)=>{
   const path=req.url.split('?')[0];
   if(path.startsWith('/api/replay/'))return api.handle(req,res,path.split('/').pop());
   if(path==='/')return res.end('home');
   if(path==='/js/cloud.js'){
     res.setHeader('Content-Type','text/javascript');
     return res.end('window.CloudSync={init:async()=>{},getAccessToken:async()=>localStorage.testRole}');
   }
   const file=require('node:path').resolve('.'+path);
   if(!app.isPublicStaticFile(file)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
   res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
   fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
   browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
   const p=await browser.newPage();p.setDefaultTimeout(5000);
   const base='http://127.0.0.1:'+server.address().port;
   for(const role of ['', 'owner','editor','viewer']){
     for(const action of ['access','summary','submit','status','cancel','personal']){
       const resp=await p.request.post(base+'/api/replay/'+action,{data:{},headers:role?{Authorization:'Bearer '+role}:{}});
       assert.equal(resp.status(),403);
     }
   }
   assert.deepEqual(counts(),[0,0]);
   await p.goto(base+'/replay.html');await p.waitForURL(base+'/');
   await p.evaluate(()=>{localStorage.wow_raid_supabase='test';localStorage.testRole='owner'});
   await p.goto(base+'/replay.html');await p.waitForURL(base+'/');
   await p.evaluate(()=>localStorage.testRole='superadmin');
   await p.goto(base+'/replay.html');
   await p.fill('#url',url);await p.click('form button');await p.click('#list button');
   await p.click('#evidence > summary');
   await p.click('#evidence details summary');
   assert.match(await p.innerText('details'),/模拟终击 × 2/);
   assert.match(await p.innerText('details strong'),/模拟终击/);
   assert.match(await p.innerText('#result'),/模拟终击 × 3/);
   await p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{value:true,configurable:true});
     document.dispatchEvent(new Event('visibilitychange'));
   });
   assert.equal(await p.locator('#evidence details[open]').count(),1);
   const refreshed=p.waitForResponse(r=>r.url().endsWith('/status'));
   await p.evaluate(()=>{
     delete document.hidden;
     document.dispatchEvent(new Event('visibilitychange'));
   });
   assert.equal(await p.locator('#evidence details[open]').count(),1);
   await refreshed;
   const before=counts();
   await p.selectOption('#lang','0');
   const panel=p.locator('.simulation'),inputs=panel.locator('.sim-fields input');
   const output=panel.locator('h3');
   assert.match(await output.innerText(),/缺口/);
   for(const [i,v] of ['120','10','0','70','12','65,66,67,68,69'].entries())await inputs.nth(i).fill(v);
   await panel.locator('button').first().click();
   assert.match(await output.innerText(),/富余 5/);
   await panel.locator('select').first().selectOption('normal');
   assert.match(await output.innerText(),/补全/);
   await panel.locator('select').first().selectOption('survive');
   assert.match(await output.innerText(),/富余 5/);
   await panel.locator('button').last().click();
   assert.match(await output.innerText(),/仍差 120 ≈ 12 s/);
   await panel.locator('input[type=checkbox]').first().check();
   assert.match(await output.innerText(),/仍差 50/);
   await p.selectOption('#result > select','2');assert.equal(await p.locator('#evidence details summary').count(),0);
   for(const lang of ['0','1','2','3',''])await p.selectOption('#lang',lang);
   await p.selectOption('#result > select','1');await p.waitForSelector('summary');
   assert.equal(await inputs.first().inputValue(),'120');
   assert(await panel.locator('input[type=checkbox]').first().isChecked());
   assert.deepEqual(counts(),before);
   await p.reload();await p.waitForSelector('summary');assert.equal(counts()[1],2);
   r.visibility='private';await p.reload();await p.waitForSelector('#status:text("报告不可访问")');
 }finally{await browser?.close();server.close()}
});

test('双 HTTP 入口共享调度，阻塞前 3 个，满队继续合并',async()=>{
 const http=require('node:http'),{forward}=require('../lib/replay/coordinator.cjs');
 let release;
 const gate=new Promise(ok=>release=ok);
 const s=createReplayScheduler({execute:()=>gate});
 const listen=async handler=>{
   const server=http.createServer(handler);
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   return server;
 };
 const primary=await listen((req,res)=>{
   const [user,key]=req.url.slice(1).split('/');
   try{s.submit(user,key,{});res.end('ok')}catch(e){res.end(e.code)}
 });
 const second=await listen((req,res)=>forward(req,res,primary.address().port));
 const send=(i,key=i)=>fetch('http://127.0.0.1:'+([primary,second][i%2].address().port)+'/'+i+'/'+key,{method:'POST'}).then(r=>r.text());
 try{
   const out=await Promise.all(Array.from({length:14},(_,i)=>send(i)));
   assert.equal(out.filter(x=>x==='FULL').length,1);
   assert.equal(s.limits().active,3);assert.equal(s.limits().waiting,10);
   assert.equal(await send(15,out.indexOf('ok')),'ok');
 }finally{release({});primary.close();second.close()}
});
const {scenario}=require('../lib/replay/scenarios.cjs');
for(const {id,input,expected} of cases.filter(c=>c.id.startsWith('R')))test(id,()=>{
 const out=scenario(input);
 for(const [k,v] of Object.entries(expected))assert.equal(out[k],v);
 assert.equal(scenario({...input,gap:null}).reason,'unknown_gap');
});
const {partition}=require('../lib/replay/learning.cjs');
test('L1 空闲、让位、撤回、重复施放',()=>{
 const {input,expected}=cases.find(c=>c.id==='L1');
 let idle=true;
 const group=partition('one',()=>idle);
 for(let j=0;j<input.replayCopies;j++)for(let i=0;i<input.casts;i++)group.add(i,input);
 for(const [k,v] of Object.entries(expected))assert.equal(group.profile()[k],v);
 idle=false;assert.equal(group.add(99,input),false);
 for(let i=0;i<3;i++)group.revoke(i);
 assert.equal(group.profile().candidate,null);
});
test('L2 撤回团队与热修隔离',()=>{
 const {input,expected}=cases.find(c=>c.id==='L2');
 const groups=new Map(input.teamIds.map(id=>[id,partition(id,()=>true)]));
 groups.delete(input.withdraw);
 assert.equal(groups.size,expected.remainingTeams);
 const next=partition('newPatch',()=>true).profile();
 assert.equal(next.verified,expected.inheritVerifiedRule);
 assert.equal(next.shared,expected.shared);
});

test('同报告同首领历史隔离，另一战斗重新分析',async()=>{
 const {api,r}=fixture();
 r.fights.push({...fight,id:4});
 const read=async(owner,fightId)=>{
   const sub=await api.route('submit',{url,revision:'1/1/41000',fightId},owner);
   await pause(3);
   return api.route('status',sub,owner);
 };
 assert.equal((await read('one',1)).prior.length,0);
 assert.equal((await read('one',4)).prior[0].id,1);
 assert.equal((await read('two',4)).prior.length,0);
});
test('CN 已验证角色三场仅参加两场，重复报告、同名异服、名单缺失',async()=>{
 const {r}=fixture();
 r.region.slug='CN';r.masterData.actors.push({id:3,name:'A',server:'T'});
 r.fights=[fight,{...fight,id:2,kill:false},{...fight,id:3,friendlyPlayers:[3]},{...fight,id:4,friendlyPlayers:null}];
 let calls=0;
 const api=createReplayRoutes({get:async()=>({body:[{wcl_character_id:99,character_name:'A',server_name:'S'}]}),
 query:async q=>{calls++;assert(!q.includes('events('));return {characterData:{character:{id:99,name:'A',server:{name:'S',region:r.region},recentReports:{data:[r,r]}}}}}});
 const out=await api.route('personal',{character:99},'owner','uid');
 assert.deepEqual(out.fights.map(f=>f.id),[1,2]);assert.equal(calls,1);assert.equal(api.scheduler.limits().runs,0);
});

test('BUG-153 死亡表 14 行，事件流无死亡，战复重复和时间排序',async()=>{
 const {query}=fixture();
 let rows=Array.from({length:14},(_,i)=>({id:i%2+1,fight:7,timestamp:102000+i*1000})).reverse();
 const api=createReplayRoutes({query:async q=>{
   const out=await query(q);
   const report=out.reportData.report;
   report.fights=[{...fight,id:7,endTime:198846}];
   if(report.events)report.events={data:[],nextPageTimestamp:null};
   if(report.d)report.d.data.entries=rows;
   return out;
 }});
 const sub=await api.route('submit',{url,fightId:7,revision:'1/1/41000'},'one');
 await pause(5);
 const s=await api.route('status',sub,'one');
 assert.equal(s.result.deaths.length,14);assert.equal(s.result.firstMs,101000);
 for(const invalid of [undefined,Array(200).fill(rows[0]),[{...rows[0],fight:8}],[{...rows[0],id:99}]]){
   assert.equal(analyzer({...fight,id:7,endTime:198846}).loadDeaths(invalid),false);
 }
});
