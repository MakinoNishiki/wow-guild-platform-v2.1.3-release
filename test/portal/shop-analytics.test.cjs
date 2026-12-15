'use strict';
// 只载入实际采集和查询分支，认证与 PostgREST 由测试提供，不启动主站或读取 .env。
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const admin = crypto.randomUUID();
const home = 'index:home', shop = 'index:trading-post';
const actions = ['shop_month','shop_detail','shop_model','shop_demo','shop_try','shop_body','shop_save','shop_share','shop_receive','shop_import'];
const calendar = ['calendar_open','calendar_month'];
const targets = ['all','reward','pick','return','3d','try'];

function routes(proxyToSupabase) {
  const server = read('server.js');
  const part = (from, to) => {
    const start = server.indexOf(from), end = server.indexOf(to, start);
    assert.ok(start > 0 && end > start);
    return server.slice(start, end);
  };
  const run = vm.runInNewContext(part('const TRACK_EVENTS =', 'const ANALYTICS_PURGE_FIRST_DELAY_MS') +
    '(function(req,res,urlPath,corsHeaders){' + part('if (urlPath === "/api/track"', '// API: DB Proxy') + '})',
    {Buffer, crypto, console, process:{env:{}}, readBody:req=>req.body, proxyToSupabase,
      verifyTokenAsync:async token=>({id:admin,app_metadata:{role:token}})});
  return (url, body, token='') => new Promise(resolve => {
    const req = {method:'POST',headers:{authorization:token},socket:{remoteAddress:'127.0.0.1'},body:JSON.stringify(body)};
    run(req,{writeHead(status){this.status=status;},end(body){resolve({status:this.status,body});}},url,{});
  });
}

async function sample() {
  const rows = [];
  const api = routes((method, url, headers, raw, done)=>{
    assert.equal(url, '/rest/v1/analytics_events');
    rows.push(JSON.parse(raw));
    done({statusCode:201});
  });
  const track = async (event,page=shop,props={},vid='reader',uid=null) => {
    const result = await api('/api/track',{event,page,props:{...props,code:'discard-me'},vid,uid});
    assert.equal(result.status,204);
  };
  await track('shop_visible',home);
  for (const target of targets) await track('shop_entry',home,{target});
  for (const event of actions) await track(event,shop,{race:31,body:'31-1'});
  for (const event of calendar) await track(event,home,{month:'2026-10',holiday:'test'});
  await track('shop_model');
  await track('page_view',home);
  await track('page_view');
  await track('page_view');
  await track('shop_detail',shop,{},'operator',admin);
  await track('page_view',shop,{},'operator',admin);
  await track('shop_visible');
  await track('shop_entry',shop,{target:'all'});
  for (const target of ['url',null,{},['all']]) await track('shop_entry',home,{target});
  for (const event of actions) await track(event,home);
  for (const event of calendar) await track(event,shop);
  for (const event of [...calendar,'shop_body']) await track(event,event==='shop_body'?shop:home,{extra:'x'.repeat(2048)});
  await track('calendar_unknown',home);
  await track('shop_unknown');
  // /api/track 先返回 204，等待稍后的转发操作。
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(rows.length,25);
  for (const event of [...calendar,'shop_body']) {
    assert.deepEqual(rows.filter(r=>r.event===event).map(r=>r.page),[event==='shop_body'?shop:home]);
  }
  assert.deepEqual(rows.filter(r=>r.event==='shop_entry').map(r=>r.props),targets.map(target=>({target})));
  assert.ok(rows.every(r=>r.event==='shop_entry' || !Object.keys(r.props).length));
  return rows;
}

test('商栈和日历只接收约定页面和入口，拒绝超限参数，不存角色、搭配和日历选择', sample);

test('商栈采集经 SQL 33、70、69 到网站管理，页面、日期及本人筛选生效',
  {skip:!process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行内存数据库和浏览器验证'},async t=>{
  const {PGlite} = require(process.env.WB_PGLITE_PATH);
  const db = new PGlite();
  t.after(()=>db.close());
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
    CREATE SCHEMA auth;CREATE TABLE auth.users(created_at timestamptz,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean);
    CREATE TABLE portal_campaign_versions(campaign_id uuid,revision integer,slot integer,name text);`);
  for (const sql of ['33_task054_analytics_events','70_req216_trial_invite_traffic','69_req216_registration_counts']) {
    await db.exec(read('sql/'+sql+'.sql'));
  }
  for (const row of await sample()) {
    await db.query(`INSERT INTO analytics_events(event,page,uid,vid,ip_h,ref_dom,props) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [row.event,row.page,row.uid,row.vid,row.ip_h,row.ref_dom,JSON.stringify(row.props)]);
  }
  await db.exec("INSERT INTO analytics_events(ts,event,page,vid) VALUES(now()-interval '8 days','shop_save','index:trading-post','earlier')");
  const api = routes(async (method,url,headers,raw,done)=>{
    assert.equal(url,'/rest/v1/rpc/analytics_overview_registrations');
    const q = JSON.parse(raw);
    const result = await db.query('SELECT public.analytics_overview_registrations($1,$2,$3,$4,$5,$6) AS value',
      [q.p_start,q.p_end,q.p_grain,q.p_page,q.p_exclude_uid,q.p_current_vid]);
    done({statusCode:200,body:JSON.stringify(result.rows[0].value)});
  });
  const summary = '/api/analytics/summary';
  assert.equal((await api(summary,{})).status,401);
  assert.equal((await api(summary,{},'Bearer member')).status,403);
  const browser = await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const page = await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}});
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req = route.request(), url = new URL(req.url());
    if (url.origin!=='http://analytics.test') return route.abort();
    if (url.pathname===summary) {
      const result = await api(summary,req.postDataJSON(),req.headers().authorization);
      return route.fulfill({...result,contentType:'application/json'});
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({json:{}});
    const file = path.resolve(root,url.pathname.slice(1)||'index.html');
    if (file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico)$/.test(file) && fs.existsSync(file)) return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  });
  await page.goto('http://analytics.test/');
  await page.evaluate(()=>{
    CloudSync.getAccessToken = async ()=>'superadmin';
    CloudSync.getCachedUser = ()=>({id:'operator',app_metadata:{role:'superadmin'}});
    CloudSync.getCurrentGuild = CloudSync.getCurrentMembership = ()=>null;
    iaEnterShell(); iaSyncTopRight(); iaSetHash('#/home'); iaApplyRoute();
  });
  await page.locator('#portalAdminEntry').click();
  await page.locator('.pa-nav a[href="#/admin/analytics"]').click();
  const panel = page.getByRole('region',{name:'商栈统计'});
  const rows = () => panel.locator('dl > div').count();
  const count = name => panel.locator('dl > div').filter({hasText:name}).locator('dd').innerText();
  const top = page.getByRole('region',{name:'事件 TOP'});
  const checkActions = async (profile,bodyCount) => {
    for (const [event,label,n] of [
      ['calendar_open','打开活动日历',profile===shop?0:1],
      ['calendar_month','切换日历月份',profile===shop?0:1],
      ['shop_body','切换试穿种族或体型',profile===home?0:bodyCount]
    ]) {
      const row=top.locator('tr:has(span[title="'+event+'"])');
      assert.deepEqual(await row.locator('td').allTextContents(),n?[label,String(n)]:[],event);
    }
  };
  const query = async filter=>{
    await page.locator('#anxPage').selectOption(filter);
    await Promise.all([page.waitForResponse(r=>r.url().endsWith(summary)),page.locator('#anxQueryBtn').click()]);
    await page.waitForFunction(()=>!anxState.loading);
  };
  await panel.waitFor();
  assert.equal(await rows(),12);
  await checkActions('index',1);
  assert.equal(await count('切换种族或体型'),'1');
  assert.match(await panel.innerText(),/2 PV.*1 UV/);
  assert.equal(await count('入口'),'6');
  assert.equal(await count('3D'),'2');
  assert.equal(await count('播放展示视频'),'1');
  assert.equal(await count('保存'),'2');
  await page.getByRole('button',{name:'近3天',exact:true}).click();
  await query('index');
  assert.equal(await count('保存'),'1');
  await query(home);
  assert.equal(await rows(),2);
  await checkActions(home,1);
  await query(shop);
  assert.equal(await rows(),10);
  await checkActions(shop,1);
  assert.equal(await count('详情'),'1');
  await page.locator('#anxExcludeSelf').uncheck();
  await query(shop);
  assert.equal(await count('详情'),'2');
  assert.match(await panel.innerText(),/3 PV.*2 UV/);
  assert.equal(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
  await query('index:decor');
  assert.equal(await panel.count(),0);
  if (process.env.WB_TRADING_POST_ROOT) {
    const live=await require('./shop-clicks.cjs')(browser);
    await db.exec('TRUNCATE analytics_events');
    const captured=[];
    const ingest=routes((method,url,headers,raw,done)=>{
      captured.push(JSON.parse(raw));
      done({statusCode:201});
    });
    for(const row of live) await ingest('/api/track',row);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(captured.length,live.length);
    assert.ok(captured.filter(r=>calendar.includes(r.event)||r.event==='shop_body').every(r=>!Object.keys(r.props).length));
    for (const row of captured) {
      await db.query('INSERT INTO analytics_events(event,page,vid,props) VALUES($1,$2,$3,$4)',
        [row.event,row.page,row.vid,JSON.stringify(row.props)]);
    }
    await query('index');
    await checkActions('index',2);
    assert.equal(await count('切换种族或体型'),'2');
    const demos=Number(live.some(row=>row.event==='shop_demo'));
    assert.match(await panel.innerText(),demos?/7 PV.*1 UV/:/6 PV.*1 UV/);
    for(const [name,n] of [['曝光',1],['入口',1],['月单',3],['详情',3+demos],['3D',1],['播放展示视频',demos],['试衣间',3],['保存',2],['复制',1],['应用搭配',1],['手动',1]]) {
      assert.equal(await count(name),String(n),name);
    }
    assert.ok(await panel.evaluate(el=>el.scrollHeight<=el.clientHeight));
    if(process.env.WB_SHOP_SCREEN) await panel.screenshot({path:process.env.WB_SHOP_SCREEN});
  }
  assert.deepEqual(errors,[]);
});
