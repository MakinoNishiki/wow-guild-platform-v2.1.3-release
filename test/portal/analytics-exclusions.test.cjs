'use strict';
// WB_PGLITE_PATH points to a separate @electric-sql/pglite install.
// Never use a configured database. Run with node --test test/portal/analytics-exclusions.test.cjs.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const sql = name => fs.readFileSync(path.resolve(__dirname,'../../sql',name+'.sql'),'utf8');
const release = {
  collection: '2026-12-19T00:20:46+08:00',
  'trading-post': '2026-12-15T20:13:59+08:00'
};
const from = '2026-12-20T00:00:00+08:00', until = '2026-12-21T00:00:00+08:00';
const [me,admin,player,deleted,banned,anon,expired,other,campaign] = Array.from({length:9},()=>randomUUID());
const count = (data,event) => data.events.find(v=>v.event===event)?.cnt || 0;

test('SQL 74 · 统计过滤和兼容性', {
  skip:!process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行内存 PostgreSQL'
}, async t => {
  const {PGlite} = require(process.env.WB_PGLITE_PATH);
  const db = new PGlite();
  t.after(()=>db.close());
  const rows = async (q,args=[]) => (await db.query(q,args)).rows;
  const insert = ({page='index:home',event='page_view',ts=from,uid=null,vid=null,ref=null,props={}}) =>
    db.query('insert into analytics_events(ts,page,event,uid,vid,ref_dom,props) values ($1,$2,$3,$4,$5,$6,$7)',
      [ts,page,event,uid,vid,ref,JSON.stringify(props)]);
  const read = async ({rpc='analytics_overview_registrations',start=from,end=until,page='all',grain='day',
                       user=null,vid=null}={}) => {
    const args = [start,end,grain,page];
    if (rpc !== 'analytics_overview') args.push(user,vid);
    return (await rows('select public.'+rpc+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as d',args))[0].d;
  };
  const reset = () => db.exec('truncate table public.analytics_events');
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, created_at timestamptz, email_confirmed_at timestamptz,
        is_anonymous boolean default false, deleted_at timestamptz, banned_until timestamptz,
        raw_app_meta_data jsonb, raw_user_meta_data jsonb);
    create table portal_campaign_versions(campaign_id uuid,revision integer,slot integer,name text);`);
  for (const m of ['33_task054_analytics_events','36_task060_analytics_page_re','48_bug115_analytics_counts',
                   '61_req216_analytics_sources','62_req216_traffic_channels','68_req226_banner_analytics',
                   '69_req216_registration_counts','70_req216_trial_invite_traffic']) await db.exec(sql(m));
  await db.query(`insert into auth.users(id,created_at,email_confirmed_at,is_anonymous,deleted_at,
      banned_until,raw_app_meta_data,raw_user_meta_data)
    select id,case when id=$1 then $9::timestamptz - interval '1 day' else $9::timestamptz end,
      $9::timestamptz,id=$6,case when id=$4 then now() end,
      case when id=$5 then now() + interval '1 day' when id=$7 then now() - interval '1 day' end,
      case when id<>$3 then '{"role":"superadmin"}'::jsonb end,'{"role":"superadmin"}'::jsonb
    from unnest(array[$1,$2,$3,$4,$5,$6,$7]::uuid[]) id where id<>$8`,
    [me,admin,player,deleted,banned,anon,expired,other,from]);
  await db.query("insert into portal_campaign_versions values ($1,1,0,'public event')",[campaign]);
  await insert({uid:player,vid:'normal',ref:'localhost'});
  const prior = await read();
  const raw = () => rows('select * from analytics_events order by id');
  const userRows = () => rows('select * from auth.users order by id');
  const eventsBefore = await raw(), usersBefore = await userRows();
  const migration = sql('74_req216_analytics_exclusions');
  await db.exec(migration);
  await db.exec(migration);

  await t.test('reapplying leaves data untouched, preserves old counts and limits execution to service role',async()=>{
    assert.deepEqual(await raw(),eventsBefore);
    assert.deepEqual(await userRows(),usersBefore);
    const {exclude_admins,excluded_preview_pv,...kept} = await read();
    assert.equal(exclude_admins,false);
    assert.equal(excluded_preview_pv,0);
    assert.deepEqual(kept,prior);
    for (const fn of ['analytics_overview','analytics_overview_channels','analytics_overview_registrations']) {
      const acl=await rows(`select has_function_privilege('anon',oid,'execute') as anon,
        has_function_privilege('authenticated',oid,'execute') as member,
        has_function_privilege('service_role',oid,'execute') as server
        from pg_proc where proname=$1 and pronamespace='public'::regnamespace`,[fn]);
      assert.deepEqual(acl,[{anon:false,member:false,server:true}]);
    }
    await db.exec('set role service_role');
    assert.deepEqual((await read({user:me})).cards,{pv:1,uv:1,dau_avg:1});
    await db.exec('reset role');
    await assert.rejects(read({grain:'year'}),/粒度/);
    await assert.rejects(read({start:until,end:from}),/结束时间/);
    await assert.rejects(read({page:'invalid'}),/页面/);
  });

  await t.test('exclude active admins plus requester, keep other accounts and independent registrations',async()=>{
    await reset();
    for(const uid of [me,admin,player,deleted,banned,anon,expired,other]) await insert({uid});
    const off = await read();
    assert.equal(off.cards.pv,8);
    assert.deepEqual(off.registrations,{total:5,new:4});
    for (const [user,excluded] of [[me,3],[admin,3],[other,4]]) {
      const on=await read({user});
      assert.equal(on.exclude_admins,true);
      assert.equal(on.exclude_self,true);
      assert.equal(on.excluded_pv,excluded);
      assert.equal(on.cards.pv,8-excluded);
      assert.deepEqual(on.registrations,off.registrations);
      assert.ok(!JSON.stringify(on).includes(admin));
    }
  });

  await t.test('only single-admin browsers are attributable across retained pages and dates',async()=>{
    await reset();
    for (const [vid,uid] of [['single',admin],['single',admin],['shared',admin],['shared',player],
      ['admins',me],['admins',admin],['member',player],['',me]]) {
      await insert({ts:until,page:'index:guild',vid,uid,event:'tab_click'});
    }
    for (const vid of ['single','shared','admins','member','new',null,'']) await insert({vid});
    const run = vid=>read({user:me,vid,page:'index:home'});
    assert.equal((await read({vid:'new'})).cards.pv,7);
    assert.equal((await run('new')).excluded_pv,2);
    for (const vid of [null,'shared','admins','member']) assert.equal((await run(vid)).excluded_pv,1);
    assert.equal((await run('single')).excluded_pv,0); // current operator is a second account
  });

  await t.test('before launch omit feature page and home entry, from launch retain both',async()=>{
    await reset();
    for (const [key,when] of Object.entries(release)) {
      const page='index:'+key;
      const prefix=key==='collection'?'collection':'shop';
      const start=new Date(Date.parse(when)-1).toISOString();
      const end=new Date(Date.parse(when)+1).toISOString();
      for (const ts of [start,when]) {
        await insert({page,ts,vid:'reader'});
        await insert({page,ts,vid:'reader',event:prefix==='shop'?'shop_demo':'collection_model'});
        await insert({ts,vid:'reader',event:prefix+'_entry'});
      }
      const result=await read({start,end});
      assert.equal(result.excluded_preview_pv,1);
      assert.equal(result.cards.pv,1);
      assert.equal(count(result,prefix+'_entry'),1);
      assert.equal(count(result,prefix==='shop'?'shop_demo':'collection_model'),1);
      assert.equal((await read({start,end,page})).cards.pv,1);
      assert.equal((await read({start,end,page:'index:home'})).excluded_preview_pv,0);
      const legacy=await read({start,end,rpc:'analytics_overview'});
      assert.deepEqual(legacy,Object.fromEntries(['series','cards','nav','pages','refs','events'].map(k=>[k,result[k]])));
    }
  });

  await t.test('all breakdowns start from the same public traffic, exclusions never double count',async()=>{
    await reset();
    for (const [uid,preview,ref] of [[admin,false,'admin.example'],[player,false,'127.0.0.1'],[me,true,'preview.example']]) {
      const props={preview};
      const payload={uid,props,ref};
      await insert({...payload,page:'index:trial',props:{...props,entry:'trial_invite'}});
      await insert({...payload,page:'index:collection',event:'tab_click'});
      await insert({...payload,page:'index:collection',event:'collection_item'});
      await insert({...payload,event:'shop_entry'});
      for (const event of ['home_banner_visible','home_banner_click']) {
        await insert({...payload,event,props:{...props,campaign,revision:1,slot:0,position:1,destination:'internal'}});
      }
    }
    await insert({page:'index:preview',vid:'preview'});
    await insert({page:'index:collection-preview',vid:'preview'});
    await insert({uid:me,props:{test:'t55'}});
    await insert({event:'preview_open',vid:'preview'});
    const original=await raw();
    for(const user of [null,me]) {
      const result=await read({user});
      const n=user?1:2;
      assert.deepEqual(result.cards,{pv:n,uv:n,dau_avg:n});
      assert.equal(result.excluded_preview_pv,4);
      assert.equal(result.excluded_pv,user?1:0);
      assert.deepEqual(result.trial_invites,{pv:n,uv:n});
      assert.deepEqual(result.pages,[{page:'index:trial',pv:n,uv:n}]);
      assert.deepEqual(result.nav,[{page:'index:collection',clicks:n,people:n}]);
      assert.equal(result.series[0].pv,n);
      assert.equal(result.series[0].uv,n);
      assert.equal(result.refs.length,n);
      assert.ok(result.refs.every(r=>r.periods.length===1 && r.periods[0].pv===1));
      assert.equal(result.channels.find(c=>c.channel==='local').pv,1);
      assert.equal(result.channels.length,n);
      assert.ok(result.events.length===6 && result.events.every(r=>r.cnt===n));
      assert.equal(result.banners[0].impressions,n);
      assert.equal(result.banners[0].clicks,n);
    }
    assert.deepEqual(await raw(),original);
  });

  await t.test('SQL 82 · 历史点击按真实目标及层级去重，未知合并；其余口径、权限和原始行不变',async()=>{
    await reset();
    await insert({uid:player,vid:'visitor'});
    const click=(level,key,fields={})=>insert({event:'tab_click',vid:'visitor',props:{level,key},...fields});
    await click(1,'team');
    await click(1,'team',{page:'index:personal'});
    await click(1,'team',{vid:'visitor2'});
    await click(1,'personal',{uid:player});
    await click(2,'personal',{page:'index:characters'});
    await click(2,'characters',{page:'index:personal'});
    await click(1,'home',{uid:admin});
    await click(1,'home',{page:'index:login'});
    await click(1,'home',{page:'index:preview'});
    await click(1,'home',{ts:until});
    await click(2,'home');
    await click(1,'private-string');
    await click(1,'analytics');
    await click(null,'team',{vid:'someone'});
    await click(1,'team',{props:{}});
    const events=await raw(), users=await userRows();
    const before=await read({user:me});
    const upgrade=sql('82_bug214_navigation_targets');
    await db.exec(upgrade);
    await db.exec(upgrade);
    const {nav,nav_basis,...rest}=await read({user:me});
    const {nav:previous,...remaining}=before;
    assert.notDeepEqual(nav,previous);
    assert.deepEqual(rest,remaining);
    assert.equal(nav_basis,'target-v1');
    assert.deepEqual(nav,[
      {page:'index:unknown',level:0,clicks:5,people:2},
      {page:'index:team',level:1,clicks:3,people:2},
      {page:'index:personal',level:1,clicks:1,people:1},
      {page:'index:characters',level:2,clicks:1,people:1},
      {page:'index:personal',level:2,clicks:1,people:1}
    ]);
    assert.equal(nav.reduce((sum,r)=>sum+r.clicks,0),11);
    assert.deepEqual((await read({page:'index:personal'})).nav,[
      {page:'index:team',level:1,clicks:1,people:1},
      {page:'index:characters',level:2,clicks:1,people:1}
    ]);
    assert.equal((await read()).nav.find(r=>r.page==='index:home').clicks,1);
    assert.deepEqual((await read({rpc:'analytics_overview'})).nav,(await read()).nav);
    assert.deepEqual(await raw(),events);
    assert.deepEqual(await userRows(),users);
    assert.deepEqual(await rows("select has_function_privilege(r, 'analytics_overview_channels(timestamptz,timestamptz,text,text,uuid,text)', 'execute') as ok from unnest(array['anon','authenticated','service_role']) r"),
      [{ok:false},{ok:false},{ok:true}]);
    await db.exec('set role service_role');
    assert.deepEqual((await read({user:me})).nav,nav);
    await db.exec('reset role');
    await db.exec(migration);
    assert.deepEqual(await read({user:me}),before);
  });
});
