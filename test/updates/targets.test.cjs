'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createUpdateTargets}=require('../../lib/updates/targets.cjs');
const policy=require('../../js/track.js');

test('稳定编号验证，公开技能与站内入口可用，不接受外链、管理地址、内部日志',async()=>{
  const {resolveTarget,validRef}=createUpdateTargets({});
  for(const key of ['collection','loot','sets','terms','trading','blue-list','guide-list','home','logs']){
    const row=await resolveTarget(key);
    assert.equal(row.id,key);
    assert.match(row.href,/^\/[^/]/);
  }
  assert.equal((await resolveTarget('spell-49184')).href,'/library/terms/spell/49184/');
  assert.equal(await resolveTarget('spell-9999999999999'),null);
  for(const key of ['//external','javascript:void(0)','/#/admin/updates','__proto__','/guides/#drafts'])
    assert.equal(await resolveTarget(key),null);
  for(const key of ['req245-home','req200-cost-scope','bug192-look-glow'])assert.ok(validRef(key));
  for(const key of ['req224-replay','unknown',0])assert.equal(validRef(key),false);
});

test('同一请求批查公开文章，跨请求重新核对撤下及过期',async()=>{
  const a='1'.repeat(32),b='2'.repeat(32),id=randomUUID();
  let online=true,reads=0,refs=0;
  const {resolveTarget}=createUpdateTargets({
    get:async uri=>{
      assert.match(uri,/^\/rest\/v1\/blue_news_feed\?select=slug,title&/);
      assert.ok(uri.includes(a+','+b));
      reads++;
      return {status:200,body:online?[{slug:a,title:'A'},{slug:b,title:'B'}]:[]};
    },
    write:async(method,endpoint,args)=>{
      assert.equal(args.p_actor,null);
      assert.equal(args.p_action,'references');
      refs++;
      return {status:200,body:{rows:online?[{guideId:id,title:'攻略'}]:[]}};
    }
  });
  const keys=['blue-'+a,'blue-'+b,'guide-'+id,'guide-'+id];
  const [page,,guide]=await Promise.all(keys.map(resolveTarget.scoped()));
  assert.equal(page.href,'/blue-news/post/'+a+'/');
  assert.equal(guide.href,'/guides/post/'+id+'/');
  assert.deepEqual([reads,refs],[1,1]);
  online=false;
  assert.ok((await Promise.all(keys.map(resolveTarget.scoped()))).every(p=>!p));
  assert.deepEqual([reads,refs],[2,2]);
});

test('管理端页面选择器重新核对超管，只读取站内页面并支持多目标回显',async()=>{
  const {handleTargets}=createUpdateTargets({
    auth:async token=>({id:'test',app_metadata:{role:token}}),
    get:async()=>({status:200,body:[]}),write:async()=>({status:200,body:{rows:[]}})
  });
  async function request(role,params,expected){
    let result;
    const path='/api/portal/admin/update-targets';
    await handleTargets({method:'GET',url:path+'?'+params,headers:{authorization:role?'Bearer '+role:''}},
      {writeHead(code){assert.equal(code,expected)},end(raw){result=JSON.parse(raw)}},{},path);
    return result.rows;
  }
  await request('','',401);
  await request('reader','',403);
  const rows=await request('superadmin','ids=terms,spell-49184,terms,missing',200);
  assert.deepEqual(rows.map(p=>p.id),['terms','spell-49184']);
  const [score,rank,tactics]=await request('superadmin','ids=keystone,ranks,planner',200);
  assert.deepEqual(score,{id:'keystone',name:'目标分数规划器',tag:'工具',label:'规划冲分',href:'/#/rankings/keystone/plan'});
  assert.equal(rank.href,'/#/rankings');
  assert.equal(tactics.href,'/raid-planner/');
  for(const word of ['','目标分数','规划器']){
    const found=await request('superadmin','q='+encodeURIComponent(word),200);
    assert.deepEqual(found.filter(p=>p.id==='keystone'),[score]);
  }
  assert.equal((await request('superadmin','q=49184',200))[0].id,'spell-49184');
  await request('superadmin','ids='+Array.from({length:21},(_,i)=>i).join(','),400);
});

test('运营操作与玩家操作分开计数，拒绝后台 PV、跨页面混记',()=>{
  for(const [page,action] of [['index:home','update_home_open'],['index:changelog','update_read'],
    ['index:update-admin','update_admin_select'],['index:update-admin','update_admin_art'],
    ['index:update-admin','update_admin_persist'],['index:home','update_home_persist']]){
    assert.equal(policy.guideAndTermAction(page,action),true);
    for(const other of ['index:home','index:changelog','index:update-admin','index:guides'])
      if(other!==page)assert.equal(policy.guideAndTermAction(other,action),false);
  }
  assert.equal(policy.guideAndTermAction('index:update-admin','page_view'),false);
});
