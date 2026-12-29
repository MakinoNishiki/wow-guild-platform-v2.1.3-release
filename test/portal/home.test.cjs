'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createPortalRoutes,isPortalImageUpload} = require('../../lib/portal/routes.cjs');

const actor = randomUUID();
const originalCards = ['review','drops','fonts','token'];
const collectionFirst = ['collection',...originalCards,'news','wishlist','ranks'];
const plannerThird = ['review','drops','keystone','collection','token','ranks'];
const invalidPlans = [['keystone'], ['keystone','keystone'], ['keystone','unknown'], [...collectionFirst,'keystone']];
const invalidCollections = [['collection'],['collection','collection'],['collection','unknown'],
  ['collection',null],[...collectionFirst,'trial']];
const draft = {name:'活动', kind:'自营推荐', slot:0, img:'/trial/road.png', target:'/trial/',
  start:Date.now()-86400000, end:Date.now()+86400000, note:'内部排期记录'};

test('首页移除锁定预告，保留公会大厅、可配置心愿单和蓝帖入口', () => {
  const read = file => readFileSync(join(__dirname,'../..',file),'utf8');
  const home = read('index.html');
  assert.doesNotMatch(home,/data-ia-tab="(?:lootdrop|rankings)"/);
  for(const [key,path] of [['drops','/library/loot/'],['ranks','/rankings'],['collection','/library/collection/'],['keystone','/#/rankings/keystone/plan']]){
    const entries=home.split('data-home-module="'+key+'"');
    assert.equal(entries.length,2);
    assert.ok(entries[1].split('>')[0].includes('href="'+path+'"'));
  }
  assert.match(home,/data-ia-tab="team"[^>]*>公会大厅/);
  assert.match(home,/data-home-module="wishlist"[^>]*href="\/#\/team\/wishlist"/);
  assert.match(home,/id="homeNews"[^>]*>[\s\S]*?href="\/blue-news\/"/);
  for (const file of [home,read('design-plans/req226-portal/index.html'),read('css/main.css')]) {
    assert.doesNotMatch(file,/home-locked-|登录并加入公会后可用/);
  }
});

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
  for(const cards of [[],['review'],['fonts','fonts'],['trial','unknown'],['trial','fonts','planner','review','drops','token','news','wishlist','ranks'],...invalidCollections,...invalidPlans]) {
    assert.equal((await post({...base,action:'modules',modules:cards})).status,400);
  }
  assert.equal(calls,0);
  for(const cards of [['review','fonts'],['fonts','trial'],['trial','review'],collectionFirst,['trial','collection'],plannerThird,['ranks','keystone']]) {
    assert.equal((await post({...base,action:'modules',modules:cards})).status,200);
  }
  assert.equal((await post({...base,draft})).status,200);
});

// The full database run uses a temporary PostgreSQL (PGlite) without touching a configured Supabase project.
test('SQL 64、71、72、75、80：迁移、首页卡片顺序、草稿隔离、发布、时窗回退、幂等、审计和角色检查',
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
    await db.exec(readFileSync(join(__dirname,'../../sql/71_req224_raid_review.sql'),'utf8'));
    const unlock=readFileSync(join(__dirname,'../../sql/72_req226_home_module_order.sql'),'utf8');
    const collection=readFileSync(join(__dirname,'../../sql/75_req228_collection_card.sql'),'utf8');
    await assert.rejects(change('modules',{modules:['review','fonts']}),/PORTAL_INVALID/);
    await assert.rejects(db.exec(collection),/Check SQL 71 and 72/);
    await db.exec('ROLLBACK');
    await db.exec(unlock);
    assert.deepEqual(await call('state'),state);
    const all=['review','fonts','planner','drops','token','news','wishlist','ranks','trial'];
    for(const modules of [all.slice(0,8),['news','trial','review'],['review','fonts']]){
      await change('modules',{modules});
      assert.deepEqual((await pub()).modules,modules);
      assert.deepEqual((await call('state')).modules,modules);
      assert.deepEqual((await pub()).banners,state.banners);
    }
    await db.exec(unlock);
    // 模拟既有四卡顺序。安装及重跑 75 不自动选择图鉴，不改修订、活动或审计。
    await change('modules',{modules:originalCards});
    await assert.rejects(change('modules',{modules:collectionFirst}),/PORTAL_INVALID/);
    const definition=()=>run("SELECT pg_get_functiondef('public.portal_command(uuid,text,jsonb)'::regprocedure) AS value");
    const before=await definition(), publicBefore=await pub();
    await db.exec(collection);
    await db.exec(collection);
    assert.equal(await definition(),before.replace("'wishlist','ranks']","'wishlist','ranks','collection']"));
    assert.deepEqual(await call('state'),state);
    assert.deepEqual(await pub(),publicBefore);
    for(const modules of invalidCollections)await assert.rejects(change('modules',{modules}),/PORTAL_INVALID/);
    // 真实首页路由和真实函数串联，只替换账号认证和 PostgREST 网络边界。
    const handler=createPortalRoutes({
      auth:async token=>({id:actor,app_metadata:{role:token}}),
      body:async req=>JSON.stringify(req.input),
      write:async(method,path,params)=>{
        assert.equal(method,'POST');
        if(path==='/rest/v1/rpc/portal_home')return {status:200,body:await pub()};
        assert.equal(path,'/rest/v1/rpc/portal_command');
        try{return {status:200,body:await call(params.p_action,params.p_input,params.p_actor)};}
        catch(error){return {status:400,body:{message:error.message}};}
      }
    });
    const post=(input,role='superadmin')=>request(handler,'admin/command',role,input);
    const save={action:'modules',requestId:randomUUID(),expectedRevision:state.revision,modules:collectionFirst};
    assert.equal((await post(save,null)).status,401);
    assert.equal((await post(save,'owner')).status,403);
    await assert.rejects(call('modules',save,randomUUID()),/PORTAL_FORBIDDEN/);
    assert.deepEqual(await call('state'),state);
    await db.exec('SET ROLE service_role');
    const saved=await post(save);
    assert.equal(saved.status,200);
    assert.deepEqual(saved.data,{...state,revision:state.revision+1,modules:collectionFirst});
    assert.deepEqual(await post(save),saved);
    assert.equal((await post({...save,modules:originalCards})).status,409);
    assert.equal((await post({...save,requestId:randomUUID()})).status,409);
    assert.deepEqual(await request(handler,'admin/state','superadmin'),saved);
    assert.deepEqual(await request(handler,'home'),{status:200,data:{...publicBefore,modules:collectionFirst}});
    await db.exec('RESET ROLE');
    await db.exec(collection);
    assert.deepEqual(await call('state'),saved.data);
    state=saved.data;
    const planner=readFileSync(join(__dirname,'../../sql/80_req257_keystone_card.sql'),'utf8');
    await assert.rejects(change('modules',{modules:plannerThird}),/PORTAL_INVALID/);
    const beforePlan=await definition();
    await db.exec(planner);
    await db.exec(planner);
    assert.equal(await definition(),beforePlan.replace("'ranks','collection']","'ranks','collection','keystone']"));
    assert.deepEqual(await call('state'),saved.data);
    for(const modules of invalidPlans) await assert.rejects(change('modules',{modules}),/PORTAL_INVALID/);
    const choosePlan={...save,requestId:randomUUID(),expectedRevision:state.revision,modules:plannerThird};
    await assert.rejects(call('modules',choosePlan,randomUUID()),/PORTAL_FORBIDDEN/);
    await db.exec('SET ROLE service_role');
    const selection=await post(choosePlan);
    assert.equal(selection.status,200);
    assert.deepEqual(selection.data,{...state,revision:state.revision+1,modules:plannerThird});
    assert.deepEqual(await post(choosePlan),selection);
    assert.deepEqual(await request(handler,'admin/state','superadmin'),selection);
    assert.deepEqual(await request(handler,'home'),{status:200,data:{...publicBefore,modules:plannerThird}});
    await db.exec('RESET ROLE');
    await db.exec(planner);
    state=selection.data;
    assert.deepEqual(await call('state'),state);
    for(const modules of [['ranks','keystone'],['review','collection'],originalCards]){
      await change('modules',{modules});
      assert.deepEqual((await pub()).modules,modules);
    }
    assert.deepEqual(await pub(),publicBefore);
    for(const modules of [[],['review'],all,['news','news'],['trial',null],['fonts','unknown']]){
      await assert.rejects(change('modules',{modules}),/PORTAL_INVALID/);
    }
    const input={requestId:randomUUID(),expectedRevision:state.revision-1,modules:['news','review']};
    await assert.rejects(call('modules',input),/PORTAL_CONFLICT/);
    await assert.rejects(call('modules',input,randomUUID()),/PORTAL_FORBIDDEN/);
    assert.deepEqual(await call('state'),state);
    for (const role of ['anon','authenticated','service_role']) {
      assert.equal(await run("SELECT has_function_privilege($1,'public.portal_command(uuid,text,jsonb)','EXECUTE') AS value",[role]),role==='service_role');
    }
    assert.equal(await run('SELECT count(*)::int AS value FROM public.portal_home_audit'),state.revision);
  } finally {await db.close();}
});

test('SQL 68：按历史活动修订和当时的展示顺序对账，沿用首页、时间和本人过滤',
  {skip: !process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行隔离数据库验证'}, async()=>{
  const {PGlite}=require(process.env.WB_PGLITE_PATH);
  const db=new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,raw_app_meta_data jsonb);
      CREATE TABLE public.resource_objects(id text PRIMARY KEY,kind text,mime text,status text,storage_key text);`);
    const migrate=file=>db.exec(readFileSync(join(__dirname,'../../sql',file),'utf8'));
    await migrate('33_task054_analytics_events.sql');
    await migrate('64_req226_home_placements.sql');
    await migrate('62_req216_traffic_channels.sql');
    const id='00000000-0000-4000-8000-000000000226';
    const props={campaign:id,revision:1,slot:0,destination:'internal'};
    const event=(type,meta,user=null,page='index:home',when='2026-12-06T00:00:00Z')=>
      db.query('INSERT INTO analytics_events(ts,event,page,uid,props) VALUES ($1,$2,$3,$4,$5)',[when,type,page,user,JSON.stringify(meta)]);
    await event('home_banner_visible',props); // 老客户端只记录稳定资源组。
    await event('home_banner_click',{...props,position:2},actor);
    await db.query(`INSERT INTO portal_campaign_versions(campaign_id,revision,slot,name,target,kind,image,start_at,end_at)
       SELECT campaign_id,2,1,'新版活动',target,kind,image,start_at,end_at FROM portal_campaign_versions WHERE campaign_id=$1`,[id]);
    await event('home_banner_click',{...props,revision:2,slot:1,position:1});
    await event('home_banner_click',props,null,'index:home','2026-12-07T00:00:00Z'); // 右边界
    await db.query('UPDATE portal_campaigns SET deleted=true WHERE id=$1',[id]);
    const summary=async(page='all',exclude=null)=>(await db.query(
      "SELECT analytics_overview_channels('2026-12-06Z','2026-12-07Z','day',$1,$2,null) AS summary",
      [page,exclude])).rows[0].summary;
    const previous=await summary();
    await migrate('68_req226_banner_analytics.sql');
    await migrate('68_req226_banner_analytics.sql');
    const {banners,...unchanged}=await summary();
    assert.deepEqual(unchanged,previous);
    const rowsByPosition=[...banners].sort((a,b)=>(a.position ?? 0)-(b.position ?? 0));
    assert.deepEqual(rowsByPosition.map(row=>[row.name,row.position,row.impressions,row.clicks]),[
      ['雾中的车辙',null,1,0],['新版活动',1,0,1],['雾中的车辙',2,0,1]
    ]);
    assert.deepEqual((await summary('index:home')).banners,banners);
    assert.equal((await summary('index:attendance')).banners,null);
    const filtered=(await summary('index',actor)).banners;
    assert.equal(filtered.length,2);
    assert.equal(filtered.reduce((sum,row)=>sum+row.clicks,0),1);
    for(const role of ['anon','authenticated']){
      await db.exec('SET ROLE '+role);
      await assert.rejects(summary(),/permission denied/);
      await db.exec('RESET ROLE');
    }
  } finally {await db.close();}
});
