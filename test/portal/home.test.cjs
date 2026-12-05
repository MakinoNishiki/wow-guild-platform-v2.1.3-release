'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createPortalRoutes,isPortalImageUpload} = require('../../lib/portal/routes.cjs');

const actor = randomUUID();
const draft = {name:'活动', kind:'自营推荐', slot:0, img:'/trial/road.png', target:'/trial/',
  start:Date.now()-86400000, end:Date.now()+86400000, note:'内部排期记录'};

function request(handler, path, token, input) {
  let result;
  const req = {method:input ? 'POST' : 'GET', headers:token ? {authorization:'Bearer '+token} : {}, input};
  const res = {writeHead(status){this.status=status;}, end(text){result={status:this.status,data:JSON.parse(text)};}};
  return handler(req,res,{},'/api/portal/'+path).then(()=>result);
}

test('只开放经验证的首页图片请求，查看图库和私有预览须有网站管理权限', async () => {
  const hash='a'.repeat(64);
  assert.ok(isPortalImageUpload({method:'POST',url:'/api/portal/admin/images/'+hash}));
  for(const url of ['/api/portal/admin/images','/api/resources/admin/uploads','/api/portal/media/'+hash,
    '/api/portal/admin/images/'+hash+'/complete','/api/portal/admin/images/nope']) {
    assert.equal(isPortalImageUpload({method:'POST',url}),false);
  }
  const handler=createPortalRoutes({auth:async token=>({id:actor,app_metadata:{role:token}}),
    get:async rest=>{assert.match(rest,/kind=eq.image/);assert.match(rest,/mime=eq.image%2Fpng/);
      return {status:200,body:[{id:hash,status:'ready',kind:'image',mime:'image/png',bytes:123,metadata:{width:8,height:6},storage_key:'private'}]};}});
  assert.equal((await request(handler,'admin/images')).status,401);
  assert.equal((await request(handler,'admin/images/'+hash,'member')).status,403);
  const list=await request(handler,'admin/images','superadmin');
  assert.equal(list.data.objects[0].id,hash);
  assert.equal('storage_key' in list.data.objects[0],false);
  assert.equal((await request(handler,'admin/jobs','superadmin')).status,405);
});

test('首页路由在读取草稿前验证当前账号，校验跳转、位置、日期与功能卡', async () => {
  let calls=0;
  const handler=createPortalRoutes({auth:async token=>({id:actor,app_metadata:{role:token}}),
    write:async()=>{calls++;return {status:200,body:{revision:1}};}, body:async req=>JSON.stringify(req.input)});
  const post=(input)=>request(handler,'admin/command','superadmin',input);
  const state=await request(handler,'admin/state');assert.equal(state.status,401);
  assert.equal((await request(handler,'admin/state','owner')).status,403);
  const base={action:'save',id:randomUUID(),expectedRevision:0,requestId:randomUUID()};
  for(const value of ['//outside.example','/foo/..//outside.example','https://a:b@example.org','javascript:noop','/\\evil','ftp://invalid']) {
    assert.equal((await post({...base,draft:{...draft,target:value}})).status,400);
  }
  for(const fields of [{slot:4},{end:draft.start},{img:'/api/resources/admin/state'},{name:'  '}]) {
    assert.equal((await post({...base,draft:{...draft,...fields}})).status,400);
  }
  for(const cards of [['fonts','trial'],['trial'],['trial','fonts','fonts'],['trial','unknown']]) {
    assert.equal((await post({...base,action:'modules',modules:cards})).status,400);
  }
  assert.equal(calls,0);
  assert.equal((await post({...base,draft})).status,200);
});

// The full database run uses a temporary PostgreSQL (PGlite) without touching a configured Supabase project.
test('SQL 64：两次迁移、草稿隔离、真实发布、时窗与覆盖回退、幂等、审计和角色检查',
  {skip: !process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行隔离数据库验证'}, async()=>{
  const {PGlite}=require(process.env.WB_PGLITE_PATH);
  const db=new PGlite();
  try {
    await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,raw_app_meta_data jsonb);
      CREATE TABLE public.resource_objects(id text PRIMARY KEY,kind text,mime text,status text,storage_key text);
      INSERT INTO auth.users VALUES ('${actor}','{"role":"superadmin"}');`);
    const sql=readFileSync(join(__dirname,'../../sql/64_req226_home_placements.sql'),'utf8');
    await db.exec(sql);await db.exec(sql);
    const run=async(query,params=[]) => (await db.query(query,params)).rows[0].value;
    const pub=()=>run('SELECT public.portal_home() AS value');
    const call=(action,input={},user=actor)=>run('SELECT public.portal_command($1,$2,$3) AS value',[user,action,JSON.stringify(input)]);
    let state=await call('state');
    assert.equal(state.banners.length,1);assert.equal(state.items.length,1);
    const trial=state.items[0].id;
    const change=async(action,fields)=>state=await call(action,{expectedRevision:state.revision,requestId:randomUUID(),...fields});
    await assert.rejects(call('state',{},randomUUID()),/PORTAL_FORBIDDEN/);
    await db.exec('SET ROLE anon');
    await assert.rejects(pub(),/permission denied/);
    await assert.rejects(db.query('select * from portal_campaign_versions'),/permission denied/);
    await db.exec('RESET ROLE');
    const ad=randomUUID(),other=randomUUID();
    await change('save',{id:ad,draft});
    assert.equal((await pub()).banners[0].id,trial);
    const publish={id:ad,expectedRevision:state.revision,requestId:randomUUID()};
    state=await call('publish',publish);
    assert.equal((await call('publish',publish)).revision,state.revision);
    assert.equal(state.banners[0].id,ad);
    assert.equal(JSON.stringify(await pub()).includes(draft.note),false);
    await assert.rejects(call('withdraw',{...publish,requestId:randomUUID()}),/PORTAL_CONFLICT/);
    await change('save',{id:ad,draft:{...draft,name:'移位',slot:1}});
    assert.equal(state.banners[0].slot,0);assert.equal(state.items.find(x=>x.id===ad).draft.slot,1);
    await change('publish',{id:ad});assert.deepEqual(state.banners.map(x=>x.id),[trial,ad]);
    await change('order',{order:[1,2,0]});assert.deepEqual(state.banners.map(x=>x.id),[ad,trial]);
    await change('modules',{modules:['trial','token']});assert.deepEqual((await pub()).modules,['trial','token']);
    await change('save',{id:other,draft:{...draft,start:Date.now()+30000,slot:1}});
    await change('publish',{id:other});assert.ok(!(await pub()).banners.some(x=>x.id===other));assert.ok(state.nextChange);
    const image='a'.repeat(64), imageUrl='/api/portal/media/'+image;
    const media=()=>run('SELECT public.portal_media($1) AS value',[image]);
    await assert.rejects(change('save',{id:ad,draft:{...draft,img:imageUrl}}),/PORTAL_IMAGE/);
    await db.query("INSERT INTO resource_objects VALUES($1,'image','image/png','ready',$2)",[image,'objects/'+image+'.png']);
    await change('save',{id:ad,draft:{...draft,img:imageUrl}});assert.equal(await media(),null);
    await assert.rejects(db.query("UPDATE resource_objects SET status='deleting' WHERE id=$1",[image]),/RESOURCE_REFERENCED/);
    await change('publish',{id:ad});assert.equal((await media()).mime,'image/png');
    await change('withdraw',{id:ad});assert.equal(await media(),null);
    await change('delete',{id:ad});assert.ok(state.items.every(x=>x.id!==ad));assert.deepEqual(state.banners.map(x=>x.id),[trial]);
    // Use the database clock so a slow host or a different timezone cannot move the sample outside the window.
    const nowMs = Number(await run('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS value'));
    const start=nowMs+550,end=start+850;
    await change('save',{id:other,draft:{...draft,start,end}});
    await change('publish',{id:other});
    assert.equal(Date.parse(state.nextChange),start);
    await new Promise(resolve => setTimeout(resolve,Math.max(0,start-Date.now()+60)));
    assert.deepEqual((await pub()).banners.map(x=>x.id),[other]);
    await new Promise(resolve => setTimeout(resolve,Math.max(0,end-Date.now()+60)));
    assert.deepEqual((await pub()).banners.map(x=>x.id),[trial]);
    state=await call('state');
    await db.exec(sql);assert.deepEqual(await pub(),{banners:state.banners,modules:state.modules,nextChange:state.nextChange});
    assert.equal(await run('SELECT count(*)::int AS value FROM public.portal_home_audit'),state.revision);
  } finally {await db.close();}
});
