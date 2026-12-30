'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {className,lookup,parseSearch}=require('../lib/mythicDirectory.cjs');
const {handleMythicPlanner}=require('../lib/mythicPlanner.cjs');
const {openDatabase,refresh,projectPage,jobList,MAX_AGE,REFRESH,startDirectory}=require('../lib/roleDirectorySync.cjs');
const {createServer}=require('node:http');
const seasons=require('../lib/mythicSeasons.cjs');
const config=seasons.byId(seasons.live);
const jobs=jobList(config).slice(0,3);
const base=Date.parse(config.start)+86400000;
const row=(name,slug='alpha',cls='Warrior')=>({
  character:{name,realm:{slug,altName:slug==='alpha'?'一服':'二服'},class:{name:cls},region:{slug:'cn'},
    id:991,persona_id:771,level:90,stream:'private'}
});
const payload=(j,roster)=>({
  params:{dungeon:j.dungeon,region:'cn',season:j.season,page:j.page},
  rankings:[{score:900,run:{season:j.season,dungeon:{slug:j.dungeon},status:'finished',roster}}]
});
const board=(job,members=[row('小雨')])=>projectPage(payload(job,members),job);
function isolated(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-cn-cache-'));
  const db=openDatabase(dir);
  t.after(()=>{
    if(db.isOpen)db.close();
    for(const f of ['cn-directory.sqlite','cn-directory.sqlite-shm','cn-directory.sqlite-wal']){
      const file=path.join(dir,f);
      if(fs.existsSync(file))fs.unlinkSync(file);
    }
    fs.rmdirSync(dir);
  });
  const update=opts=>refresh(db,{jobs,read:j=>board(j),now:()=>base,pace:0,...opts});
  const find=(name,opts={})=>lookup(db,typeof name==='string'?{name}:name,{now:base,...opts});
  return {db,dir,update,find};
}
test('官方地区、所选副本、赛季和页码必须一致，清除匿名、跨区、删除和非公开记录',()=>{
  const j=jobs[0];
  const body=payload(j,[row('小雨'),row('Anonymous'),row('匿名玩家'),row('隐藏'),row('未知','beta','Other'),
    row('外服'),row('隐身'),{character:null}]);
  const list=body.rankings[0].run.roster;
  list[3].character.flags={isAnonymous:true};
  list[5].character.region.slug='us';
  list[6].character.is_private=true;
  const result=projectPage(body,j);
  assert.deepEqual(result,{rows:[['alpha','小雨','小雨','一服','战士']],rejected:7,teams:1});
  assert(!JSON.stringify(result).includes('private'));
  for(const change of [{region:'us'},{season:'other'},{page:7},{dungeon:'bad'}]){
    assert.throws(()=>projectPage({...body,params:{...body.params,...change}},j),/WRONG_BOARD/);
  }
  body.rankings[0].run.deleted_at='2026-01-01';
  assert.deepEqual(projectPage(body,j).rows,[]);
  body.rankings[0].run.dungeon.slug='bad';
  assert.throws(()=>projectPage(body,j),/WRONG_RUN/);
  assert.equal(className('Death Knight'),'死亡骑士');
  assert.equal(className('unknown'),null);
  assert.equal(jobList(config).length,808);
  assert.equal(new Set(jobList(config).map(x=>x.dungeon+'/'+x.page)).size,808);
});
test('隐私标记兼容角色、队员与 flags 的不同写法，明确关闭标记不丢弃公开角色',()=>{
  const j=jobs[0];
  const blocked=[
    {is_hidden:true},{isHidden:true},{isAnonymous:true},{isPrivate:true},
    {is_anonymized:true},{anonymous:true},{private:true},{flags:{hideName:true}},
    {flags:['isPrivate']},{isPublic:false},{visibility:'hidden'},{flags:{is_player_hidden:true}}
  ].map(flags=>{
    const r=row('隐藏');
    Object.assign(r.character,flags);
    return r;
  });
  blocked.push({...row('隐藏'),is_anonymous:true});
  const visible=row('正常');
  Object.assign(visible.character,{is_private:false,isHidden:0,flags:{isAnonymous:'false',isPrivate:'0'}});
  assert.deepEqual(board(j,[...blocked,visible]),{teams:1,rejected:blocked.length,
    rows:[['alpha','正常','正常','一服','战士']]});
});
test('同名异服保留，同名同服去重，冲突排除，按全名、前缀、包含排序',async t=>{
  const {update,find}=isolated(t);
  await update({read:j=>board(j,[row('春小雨'),row('小雨天'),row('小雨','beta','Paladin'),row('小雨'),
    row('小雨假'),row('小雨假','alpha','Shaman'),row('小雨假')])});
  const result=find('小雨');
  assert.equal(result.complete,true);
  assert.equal(result.players,4);
  assert.equal(result.servers,2);
  assert.deepEqual(result.rows.map(x=>x.name),['小雨','小雨','小雨天','春小雨']);
  assert.deepEqual({...result.rows.find(x=>x.slug==='beta')},{name:'小雨',realm:'二服',slug:'beta',cls:'圣骑士',source:'board'});
  assert.equal(find('云').total,0);
});
test('翻页稳定，上下页无重叠，跨页过滤职业，大小写归一',async t=>{
  const {update,find}=isolated(t);
  const members=Array.from({length:64},(_,i)=>row('Rain'+String.fromCodePoint(0x4e00+i)));
  await update({read:j=>board(j,[...members,row('rain一'),row('Rain龙','beta','Paladin')])});
  const pages=[0,30,60].map(offset=>find({name:'rAiN',offset}));
  assert.deepEqual(pages.map(x=>x.rows.length),[30,30,5]);
  assert.equal(new Set(pages.flatMap(x=>x.rows.map(r=>r.name))).size,65);
  const filtered=find({name:'Rain',cls:'圣骑士'});
  assert.equal(filtered.rows[0].name,'Rain龙');
  assert.deepEqual(filtered.classes,['战士','圣骑士']);
  assert.equal(filtered.total,1);
});
test('限流后停下，同一缓存重启续采，不请求已完成的页，再过 24 小时换新并清理旧角色',async t=>{
  const {db,dir,update,find}=isolated(t);
  const retry=25*60000;
  const calls=[];
  const read=j=>{
    calls.push(j.dungeon);
    if(calls.length===2)throw Object.assign(Error('HTTP_429'),{status:429,retry});
    return board(j);
  };
  await assert.rejects(update({read}),/429/);
  assert.equal(calls.length,2);
  assert.throws(()=>find('小雨'),{code:'DIRECTORY_UNAVAILABLE'});
  const partial=find('小雨',{partial:true});
  assert.equal(partial.pagesDone,1);
  assert.equal(partial.retryAt,base+retry);
  assert.equal(partial.complete,false);
  assert((await update({read,now:()=>base+retry-1})).skipped);
  db.close();
  const restarted=openDatabase(dir);
  try{
    const resumed=await refresh(restarted,{read,jobs,pace:0,now:()=>base+retry});
    assert.equal(resumed.pages,3);
    assert.equal(calls.length,4);
    assert.equal(calls.filter(x=>x===jobs[0].dungeon).length,1);
    const next=base+retry+REFRESH;
    assert((await refresh(restarted,{read,jobs,pace:0,now:()=>next-1})).skipped);
    await refresh(restarted,{read:j=>board(j,[row('新角色')]),jobs,pace:0,now:()=>next});
    assert.equal(lookup(restarted,{name:'小雨'},{now:next}).total,0);
    assert.equal(lookup(restarted,{name:'新角'},{now:next}).total,1);
    assert.equal(restarted.prepare('SELECT count(*) n FROM batches').get().n,1);
  }finally{restarted.close()}
});
test('失败不覆盖完整快照，过期和赛季切换不继续显示旧数据',async t=>{
  const {update,find}=isolated(t);
  await update({});
  const later=base+REFRESH;
  await assert.rejects(update({now:()=>later,read:j=>{
    if(j===jobs[1])throw Error('WRONG_BOARD');
    return board(j,[row('没写完')]);
  }}),/WRONG_BOARD/);
  assert.equal(find('没写完',{now:later,partial:true}).total,0);
  assert.equal(find('小雨',{now:later,partial:true}).total,1);
  assert.throws(()=>find('小雨',{now:base+MAX_AGE,partial:true}),{status:503});
  assert.throws(()=>find('小雨',{now:Date.parse(config.until)}),{status:503});
});
test('拒绝榜首断档和同季覆盖断崖，仍可用健康新轮替换旧快照',async t=>{
  const {db,update,find}=isolated(t);
  const now=base+REFRESH;
  const all=Array.from({length:40},(_,i)=>row('角色'+String.fromCodePoint(0x4e00+i)));
  const empty={teams:0,rows:[],rejected:0};
  const old=await update({read:j=>board(j,all)});
  const check=()=>{
    assert.equal(find('角色',{now}).players,old.players);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM batches').get().n,1);
  };
  await assert.rejects(update({now:()=>now,read:j=>j===jobs[1]?empty:board(j,all)}),/INCOMPLETE/);
  check();
  await assert.rejects(update({now:()=>now+16*60000,read:j=>board(j,[row('缩水')])}),/INCOMPLETE/);
  check();
  assert.throws(()=>find('角色',{now:base+MAX_AGE}),{code:'DIRECTORY_UNAVAILABLE'});
  await update({now:()=>now+32*60000,read:j=>board(j,all.slice(0,30))});
  assert.equal(find('角色',{now:now+32*60000}).players,30);
});
test('新赛季、匿名队伍和空尾页兼容，榜首空而后页有队伍则不通过',async t=>{
  const {update,find}=isolated(t);
  const pages=[jobs[0],{...jobs[0],page:1},jobs[1]];
  const empty={teams:0,rows:[],rejected:0};
  const next=base+16*60000;
  await assert.rejects(update({jobs:pages,read:j=>j===pages[0]?empty:board(j)}),/INCOMPLETE/);
  await update({jobs:pages,now:()=>next,read:j=>j.page?empty:board(j,[row(j===pages[0]?'小雨':'Anonymous')])});
  assert.equal(find('小雨',{now:next}).players,1);
  const other={...config,id:'season-test'};
  const newJobs=pages.map(j=>({...j,season:other.id}));
  await update({jobs:newJobs,config:other,now:()=>next+REFRESH,read:j=>j===newJobs[2]?board(j,[row('新季')]):empty});
  assert.equal(find('新季',{config:other,now:next+REFRESH}).total,1);
});
test('排他租约和任务停机，第二个工作进程不会重复采集',async t=>{
  const {dir,update}=isolated(t);
  let called;
  const gate=new Promise(ok=>{called=ok});
  const first=startDirectory(dir,{jobs,now:()=>base,pace:100,read:j=>{called();return board(j)}});
  await gate;
  assert((await update({})).skipped);
  await first.close();
  assert.equal((await update({})).pages,3);
});
test('无效搜索、附带多余字段、无效页码不会请求数据源',()=>{
  for(const name of ['',' ','昵称#1234','%','*','<a>',true,null,'a'.repeat(25)])
    assert.throws(()=>parseSearch({name}),{code:'BAD_NAME'});
  for(const key of [{cls:'Unknown'},{offset:-1},{offset:1},{offset:'30'},{offset:200100},{realm:'bad'}])
    assert.throws(()=>parseSearch({name:'小雨',...key}),{code:'BAD_NAME'});
});
test('仅显式提供目录才接受查询，只用 JSON POST，错误输入不会调用检索',async t=>{
  let calls=0, enabled=false;
  const {update,find}=isolated(t);
  await update({read:j=>board(j,[row('细雨')])});
  const search=query=>{calls++;return find(query)};
  const api='/api/mythic-planner/search';
  const server=createServer((req,res)=>handleMythicPlanner(req,res,api,enabled?search:undefined));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port+api;
  const request=(body,q='')=>fetch(url+q,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await request({name:'细雨'})).status,404);
  enabled=true;
  assert.equal((await fetch(url)).status,405);
  assert.equal((await request({name:'细雨'},'?name=test')).status,400);
  assert.equal((await request({name:'细雨',realm:'alpha'})).status,400);
  assert.equal((await request({name:'战网#1234'})).status,400);
  assert.equal(calls,0);
  const result=await request({name:'细雨'});
  assert.equal(result.status,200);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal((await result.json()).rows[0].realm,'一服');
  assert.equal(calls,1);
});


test('与站点共用私有挂载，显式覆盖和停用开关优先，不能落到代码目录',()=>{
  const {directoryPath}=require('../lib/roleDirectoryPath.cjs');
  const root=os.tmpdir();
  assert.equal(directoryPath({}),'');
  assert.equal(directoryPath({WB_PORTAL_RESOURCE_ROOT:'relative'}),'');
  assert.equal(directoryPath({WB_PORTAL_RESOURCE_ROOT:root}),path.join(root,'.keystone-cn'));
  assert.equal(directoryPath({WB_CN_DIRECTORY:'off',WB_PORTAL_RESOURCE_ROOT:root}),'');
  assert.equal(directoryPath({WB_CN_DIRECTORY:root}),root);
  assert.throws(()=>openDatabase(path.resolve(__dirname,'..')),/代码仓库/);
});
