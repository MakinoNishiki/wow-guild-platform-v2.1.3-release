// WB_PG_BIN and NODE_PATH point to the local PostgreSQL tools and pg, respectively.
// Runs against a newly created database. --samples regenerates the offline review data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { Client } = require('pg');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const review = path.join(root, 'design-plans/req216-analytics');
const first = '2026-11-17T00:00:00+08:00';
const last = '2026-11-28T00:00:00+08:00';
const operator = randomUUID();

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-analytics216-'));
  const dataDir = path.join(dir, 'data');
  const pwFile = path.join(dir, 'pw');
  const password = randomUUID();
  const bin = process.env.WB_PG_BIN;
  const pgTool = (name, args) => execFileSync(path.join(bin, name + (process.platform === 'win32' ? '.exe' : '')), args, {windowsHide:true, stdio:'ignore'});
  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  let started = false, db, browser;
  try {
    fs.writeFileSync(pwFile, password);
    pgTool('initdb', ['-D', dataDir, '-U', 'postgres', '-A', 'scram-sha-256', '--pwfile', pwFile, '--no-locale', '--encoding=UTF8']);
    fs.unlinkSync(pwFile);
    pgTool('pg_ctl', ['-D',dataDir,'-l',path.join(dir,'server.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start']);
    started = true;
    db = new Client({host:'127.0.0.1',port,user:'postgres',database:'postgres',password});
    await db.connect();
    await db.query('create role anon; create role authenticated; create role service_role;');
    const migration = read('sql/61_req216_analytics_sources.sql');
    for (const file of ['33_task054_analytics_events.sql','36_task060_analytics_page_re.sql','48_bug115_analytics_counts.sql']) await db.query(read('sql/'+file));
    let rpc = 'analytics_overview';
    const summary = async (start, end, grain, page='all', exclude=null, browserId=null) => {
      const args = [start,end,grain,page];
      if (rpc !== 'analytics_overview') args.push(exclude,browserId);
      const placeholders = args.map((_,i)=>'$'+(i+1)).join(',');
      return (await db.query('select public.'+rpc+'('+placeholders+') as data',args)).rows[0].data;
    };
    await db.query("insert into analytics_events(ts,event,page,vid,ref_dom) values "+
      "('2026-11-25 23:59+08','page_view','index:decor','a','ngabbs.com'),"+
      "('2026-11-26 00:00+08','page_view','index:decor','a','ngabbs.com'),"+
      "('2026-11-26 00:03+08','page_view','index:decor','a','ngabbs.com'),"+
      "('2026-11-26 13:20+08','page_view','index:home','b','ngabbs.com'),"+
      "('2026-11-27 12:00+08','page_view','index:home','b',null),"+
      "('2026-11-27 12:30+08','tab_click','index:decor','a','ngabbs.com'),"+
      "('2026-11-27 12:31+08','decor_plan_add','index:decor','a','ngabbs.com'),"+
      "('2026-11-27 12:32+08','decor_plan_create','index:decor-plan','a',null),"+
      "('2026-11-27 12:33+08','decor_plan_save','index:decor-plan','a',null),"+
      "('2026-11-27 12:34+08','user_register','index:login','a',null),"+
      "('2026-11-28 00:00+08','page_view','index:home','c','excluded.example')");
    const previous = await summary(first,last,'day');
    await db.query(migration);
    await db.query(migration);
    rpc = 'analytics_overview_channels';
    const channels = read('sql/62_req216_traffic_channels.sql');
    await db.query(channels);
    await db.query(channels);
    const samples = {};
    const reviewOwner = randomUUID();
    await db.query("insert into analytics_events(ts,event,page,uid,vid) values ($1,'tab_click','index:home',$2,'a')",[last,reviewOwner]);
    for (const grain of ['hour','day','week','month']) {
      const start = grain === 'hour' ? '2026-11-26 00:00+08' : first;
      const end = grain === 'hour' ? '2026-11-27 00:00+08' : last;
      const pick = s => ({buckets:s.series.map(x=>x.bucket),refs:s.refs,events:s.events,channels:s.channels,cards:s.cards,excluded_pv:s.excluded_pv});
      samples[grain] = pick(await summary(start,end,grain));
      samples[grain].filtered = pick(await summary(start,end,grain,'all',reviewOwner));
    }
    const daily = await summary(first,last,'day');
    const {channels:byChannel, exclude_self, excluded_pv, ...unchanged} = daily;
    assert.equal(exclude_self,false);
    assert.equal(excluded_pv,0);
    assert.deepEqual({...unchanged,refs:daily.refs.map(({periods,...rest})=>rest)},previous);
    assert.deepEqual(byChannel,[{channel:'nga',pv:4,uv:2},{channel:'unknown',pv:1,uv:1}]);
    assert.equal(daily.refs[0].uv,2);
    assert.deepEqual(daily.refs[0].periods.map(p=>[p.bucket,p.pv,p.uv]),[
      ['2026-11-25T00:00:00+08:00',1,1],['2026-11-26T00:00:00+08:00',3,2]]);
    assert.equal(daily.refs[1].ref_dom,'直接访问');
    assert.equal(samples.hour.refs[0].periods[0].pv,2);
    assert.equal(samples.hour.refs[0].periods[0].uv,1);
    assert.equal(samples.week.refs[0].periods[0].bucket,'2026-11-23T00:00:00+08:00');
    assert.equal(samples.month.refs[0].periods[0].bucket,'2026-11-01T00:00:00+08:00');
    assert.equal((await summary(first,last,'day','index:decor')).refs[0].pv,3);
    assert.deepEqual((await summary(first,last,'day','index:loot')).refs,[]);
    const acl = await db.query("select has_function_privilege('authenticated','analytics_overview(timestamptz,timestamptz,text,text)','execute') as member,has_function_privilege('anon','analytics_overview(timestamptz,timestamptz,text,text)','execute') as guest");
    assert.deepEqual(acl.rows[0],{member:false,guest:false});
    const access = await db.query("select has_function_privilege(r, 'analytics_overview_channels(timestamptz,timestamptz,text,text,uuid,text)', 'execute') as allowed from unnest(array['anon','authenticated','service_role']) r");
    assert.deepEqual(access.rows.map(x=>x.allowed),[false,false,true]);
    await db.query('begin');
    await db.query("insert into analytics_events(ts,event,page,uid,vid,ref_dom) select $1,'page_view','index:home',$2::uuid,n::text,'repeat.example' from generate_series(1,3) n",[first,randomUUID()]);
    await db.query("insert into analytics_events(ts,event,page,vid,ref_dom) select $1,'page_view','index:home',n::text,'sample-'||n||'.example' from generate_series(1,12) n",[first]);
    const ranked = (await summary(first,last,'day')).refs;
    assert.equal(ranked.length,10);
    assert.equal(ranked.find(r=>r.ref_dom==='repeat.example').periods[0].uv,1);
    assert.ok(ranked.every(ref=>ref.pv===ref.periods.reduce((n,p)=>n+p.pv,0)));
    await db.query("insert into analytics_events(ts,event,page,vid,ref_dom,props) values ($1,'page_view','index:test','x','www.baidu.com','{}'),($1,'page_view','index:test','x','www.google.com.hk','{}'),($1,'page_view','index:test','x','www.baidu.com','{\"utm_source\":\"qq\"}'),($1,'page_view','index:test','y','127.0.0.1','{}'),($1,'page_view','index:test','z','wow.ddctl.com','{}'),($1,'page_view','index:test','x','notgoogle.com','{}')",[first]);
    const tagged = await summary(first,last,'day','index:test');
    assert.deepEqual(tagged.channels.map(v=>[v.channel,v.pv,v.uv]),[['search',2,1],['external',1,1],['internal',1,1],['local',1,1],['tag_qq',1,1]]);
    const allChannels = await summary(first,last,'day');
    assert.equal(allChannels.channels.reduce((n,r)=>n+r.pv,0),allChannels.cards.pv);
    await db.query(`insert into analytics_events(ts,event,page,uid,vid) values
      ($2,'page_view','index:home',$1,'personal-browser'),($2,'page_view','index:home',$1,'shared'),
      ($2,'page_view','index:home',$3,'shared'),($4,'page_view','index:operator',$1,null),
      ($4,'page_view','index:operator',null,'personal-browser'),($4,'page_view','index:operator',null,'shared'),
      ($4,'page_view','index:operator',null,'never-seen'),($4,'page_view','index:operator',null,null),
      ($4,'font_apply_success','index:operator',null,'personal-browser')`,[operator,last,randomUUID(),first]);
    const filtered = await summary(first,last,'day','index:operator',operator,'never-seen');
    assert.equal(filtered.excluded_pv,3);
    assert.equal(filtered.exclude_self,true);
    assert.deepEqual(filtered.cards,{pv:2,uv:1,dau_avg:0});
    assert.deepEqual(filtered.events,[{event:'page_view',cnt:2}]);
    assert.equal(filtered.refs[0].pv,2);
    assert.equal(filtered.channels[0].pv,2);
    assert.equal((await summary(first,last,'day','index:operator',operator,'shared')).excluded_pv,2);
    assert.equal((await summary(first,last,'day','index:operator')).cards.pv,5);
    await db.query('rollback');
    console.log('PostgreSQL: upgrade, repeat, original totals, deduplication, Beijing buckets, page filter and ACL passed');
    await db.query(`create schema auth;
      create table auth.users(created_at timestamptz, email_confirmed_at timestamptz, deleted_at timestamptz, is_anonymous boolean);
      insert into auth.users values
        ('2026-11-16 23:59+08',now(),null,null),
        ('2026-11-17 00:00+08',now(),null,false),
        ('2026-11-26 12:00+08',now(),null,false),
        ('2026-11-28 00:00+08',now(),null,false),
        ('2026-11-26 12:00+08',null,null,false),
        ('2026-11-26 12:00+08',now(),now(),false),
        ('2026-11-26 12:00+08',now(),null,true);`);
    // This isolated fixture supplies the four campaign fields read by migration 68.
    await db.query('create table portal_campaign_versions(campaign_id uuid, revision integer, slot integer, name text)');
    await db.query(read('sql/68_req226_banner_analytics.sql'));
    const beforeRegistration = await summary(first,last,'day');
    rpc = 'analytics_overview_registrations';
    const registrationsSql = read('sql/69_req216_registration_counts.sql');
    await db.query(registrationsSql);
    await db.query(registrationsSql);
    for (const filter of [[],['index:unused',reviewOwner,'a']]) {
      const data = await summary(first,last,'day',...filter);
      assert.deepEqual(data.registrations,{total:4,new:2});
    }
    assert.equal((await summary('2026-11-20 00:00+08','2026-11-21 00:00+08','day')).registrations.new,0);
    const {registrations, ...existingOverview} = await summary(first,last,'day');
    assert.deepEqual(existingOverview,beforeRegistration);
    const nextDay = await summary(last,'2026-11-29 00:00+08','day');
    assert.deepEqual(nextDay.registrations,{total:4,new:1});
    const registrationAcl = await db.query("select has_function_privilege(r,'analytics_overview_registrations(timestamptz,timestamptz,text,text,uuid,text)','execute') as allowed from unnest(array['anon','authenticated','service_role']) r");
    assert.deepEqual(registrationAcl.rows.map(r=>r.allowed),[false,false,true]);
    const inviteSql = read('sql/70_req216_trial_invite_traffic.sql');
    await db.query(inviteSql);
    await db.query(inviteSql);
    assert.deepEqual((await summary(first,last,'day')).trial_invites,{pv:0,uv:0});
    assert.equal((await summary(first,last,'day','index:home')).trial_invites,null);
    browser = await chromium.launch({channel:'chrome',headless:true});
    await checkBrowser(browser, summary);
    await db.query('BEGIN');
    try {
      await db.query(`insert into analytics_events(ts,event,page,vid,ref_dom) values
        ('2026-11-25 10:00+08','page_view','index:blue-news','reader','www.baidu.com'),
        ('2026-11-26 20:00+08','page_view','index:blue-news','reader','www.google.com')`);
      const news = await summary(first,last,'day','index:blue-news',operator);
      assert.equal(news.cards.pv,2);
      assert.equal(news.cards.uv,1);
      assert.equal(news.channels.find(row=>row.channel==='search').pv,2);
      const overall = await summary(first,last,'day','all',operator);
      assert.equal(overall.pages.find(row=>row.page==='index:blue-news').pv,news.cards.pv);
      console.log('PASS 所选时段蓝帖 2 PV / 1 UV 与分页面、搜索流量一致');
    } finally { await db.query('ROLLBACK'); }
    // Simulate two opens by one friend, one by the reviewer and one ordinary trial visit.
    await db.query(`insert into analytics_events(ts,event,page,vid,props)
      select '2026-11-26 09:00+08','page_view','index:trial',vid,
        case when invited then '{"entry":"trial_invite"}'::jsonb else '{}'::jsonb end
      from (values ('b',true),('b',true),('a',true),('c',false)) v(vid,invited)`);
    assert.deepEqual((await summary(first,last,'day','index:trial')).trial_invites,{pv:3,uv:2});
    const invited = await summary(first,last,'day','index:trial',reviewOwner);
    assert.deepEqual(invited.trial_invites,{pv:2,uv:1});
    assert.equal(invited.cards.pv,3);
    // Populate a long ranking in the review database so keyboard and scroll access can be tested.
    await db.query(`insert into analytics_events(ts,event,page,vid)
      select '2026-11-26 10:00+08','page_view','index:'||p,'b' from unnest(
        array['dashboard','members','attendance','loot','wishlist','reports','personal','characters',
        'guild','guild-settings','guild-permissions','lootdrop','font-manager','rankings','blue-news','community']) p`);
    const reviewData = {};
    for (const range of ['custom','3d']) {
      reviewData[range] = {};
      for (const grain of ['hour','day','week','month']) {
        const start = range === '3d' ? '2026-11-25 00:00+08' : grain === 'hour' ? '2026-11-26 00:00+08' : first;
        const end = range === 'custom' && grain === 'hour' ? '2026-11-27 00:00+08' : last;
        const collect = async owner => {
          const {series,refs,events,channels,cards,pages,registrations,trial_invites,excluded_pv} = await summary(start,end,grain,'all',owner);
          return {buckets:series.map(s=>s.bucket),refs,events,channels,cards,pages,registrations,trial_invites,excluded_pv};
        };
        reviewData[range][grain] = {raw:await collect(null), filtered:await collect(reviewOwner)};
      }
    }
    const sampleJS = 'const analyticsSamples = '+JSON.stringify(reviewData)+';\n';
    if (process.argv.includes('--samples')) fs.writeFileSync(path.join(review,'sample.js'),sampleJS);
    else assert.equal(read('design-plans/req216-analytics/sample.js').replace(/\r\n/g,'\n'),sampleJS);
    const preview = await browser.newPage({viewport:{width:1440,height:900}});
    await preview.goto(pathToFileURL(path.join(review,'index.html')).href);
    await preview.getByLabel('排除我的访问').uncheck();
    await preview.getByText('按时间查看',{exact:true}).click();
    await preview.getByLabel('访问来源',{exact:true}).selectOption({label:'ngabbs.com'});
    assert.equal(await preview.locator('.anx-source-rows tbody tr').count(),8);
    await preview.getByRole('button',{name:'近3天',exact:true}).click();
    assert.equal(await preview.getByText('近3天新增注册',{exact:true}).count(),1);
    const sizes = await preview.locator('.anx-panel').evaluateAll(els=>els.map(el=>[el.offsetWidth,el.offsetHeight]));
    assert.ok(sizes.every(([w,h])=>w===sizes[0][0] && h===sizes[0][1]));
    assert.ok(await preview.locator('#reviewPages').evaluate(el=>el.scrollHeight>el.clientHeight));
    await preview.close();
  } finally {
    if (browser) await browser.close();
    if (db) await db.end();
    if (started) pgTool('pg_ctl',['-D',dataDir,'-m','fast','-w','stop']);
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

async function checkBrowser(browser, summary) {
  const page = await browser.newPage({locale:'zh-CN',timezoneId:'America/New_York',viewport:{width:1440,height:900}});
  const requests = [];
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://analytics.test') return route.abort();
    if (url.pathname === '/api/analytics/summary') {
      const q = route.request().postDataJSON();
      requests.push(q);
      return route.fulfill({json:await summary(q.start,q.end,q.grain,q.page,q.excludeSelf ? operator : null,q.currentVid)});
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({json:{}});
    const resource = url.pathname.slice(1) || 'index.html';
    const file = path.resolve(root, resource);
    if (file.startsWith(root+path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  });
  await page.goto('http://analytics.test/');
  // A guild owner cannot see site statistics. A guildless site administrator can.
  await page.evaluate(() => {
    window.CloudSync.getCachedUser = ()=>({id:'owner',user_metadata:{role:'superadmin'}});
    window.CloudSync.getCurrentGuild = ()=>({id:'g'});
    window.CloudSync.getCurrentMembership = ()=>({user_id:'owner',guild_id:'g',role:'owner'});
    iaSyncTopRight();
    iaSetHash('#/analytics');
    iaApplyRoute();
  });
  assert.equal(await page.locator('#portalAdminEntry').isVisible(),false);
  assert.equal(requests.length,0);
  await page.evaluate(() => {
    window.CloudSync.getAccessToken = async ()=>'isolated-test-session';
    window.CloudSync.getCachedUser = ()=>({id:'reviewer',app_metadata:{role:'superadmin'}});
    window.CloudSync.getCurrentGuild = ()=>null;
    window.CloudSync.getCurrentMembership = ()=>null;
    iaEnterShell();
    iaSyncTopRight();
    iaSetHash('#/home');
    iaApplyRoute();
  });
  await page.locator('#portalAdminEntry').click({timeout:5000});
  await page.locator('.pa-nav a[href="#/admin/analytics"]').click();
  for (const width of [1366,1920]) {
    await page.setViewportSize({width,height:900});
    const tab = await page.locator('#portalAdminEntry').boundingBox();
    const actions = await page.locator('.ia-top-right').boundingBox();
    assert.ok(tab.x >= actions.x - 1 && tab.x + tab.width <= actions.x + actions.width + 1 && tab.x + tab.width <= width);
  }
  await page.waitForFunction(()=>!anxState.loading && anxState.inited);
  await page.getByRole('button',{name:'近3天',exact:true}).click();
  assert.match(await page.locator('#anxPending').innerText(),/待查询/);
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/analytics/summary')),page.locator('#anxQueryBtn').click()]);
  await page.waitForFunction(()=>!anxState.loading);
  assert.equal(await page.getByText('近3天新增注册',{exact:true}).count(),1);
  const threeDays = requests.at(-1);
  const endDay = new Date(Date.parse(threeDays.end)+8*3600000).toISOString().slice(0,10);
  assert.equal(Date.parse(threeDays.start),Date.parse(endDay+'T00:00:00+08:00')-2*86400000);
  for (const width of [1366, 820, 390]) {
    await page.setViewportSize({width,height:900});
    const heights = await page.locator('#analyticsPanel .anx-controls :is(button,select,input[type=date])').evaluateAll(items=>items.map(el=>el.offsetHeight));
    assert.ok(heights.length>6 && heights.every(h=>h===(width<=600?44:36)),'toolbar control heights: '+width+' / '+heights);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'自定义',exact:true}).click();
  await page.locator('#anxStart').fill('2026-11-17');
  await page.locator('#anxEnd').fill('2026-11-27');
  const query = async () => {
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/analytics/summary')),page.locator('#anxQueryBtn').click()]);
    await page.waitForFunction(()=>!anxState.loading);
  };
  await query();
  assert.equal(requests.at(-1).start,'2026-11-16T16:00:00.000Z');
  assert.equal(requests.at(-1).end,'2026-11-27T16:00:00.000Z');
  assert.equal(requests.at(-1).excludeSelf,true);
  const applied = page.locator('#anxApplied'), pendingLabel = page.locator('#anxPending');
  const caption = await applied.innerText();
  assert.match(caption,/2026-11-17 至 2026-11-27.*全部页面.*按天.*已排除本人/);
  await page.locator('#anxPage').selectOption('index:blue-news');
  assert.match(await pendingLabel.innerText(),/待查询/);
  assert.equal(await applied.innerText(),caption);
  const metrics = await page.locator('.anx-card-num').allTextContents();
  await page.route('**/api/analytics/summary', route=>route.fulfill({status:503,json:{error:'暂时不可用'}}),{times:1});
  await query();
  assert.match(await pendingLabel.innerText(),/保留上次结果/);
  assert.equal(await applied.innerText(),caption);
  assert.deepEqual(await page.locator('.anx-card-num').allTextContents(),metrics);
  let complete;
  const gate = new Promise(resolve=>{complete=resolve;});
  await page.route('**/api/analytics/summary',async route=>{await gate; await route.fallback();},{times:1});
  await Promise.all([page.waitForRequest(r=>r.url().endsWith('/api/analytics/summary')),page.getByRole('button',{name:'重试',exact:true}).click()]);
  await page.locator('#anxGrain').selectOption('hour');
  complete();
  await page.waitForFunction(()=>!anxState.loading);
  assert.equal(requests.at(-1).page,'index:blue-news');
  assert.match(await applied.innerText(),/主站·官方蓝帖.*按天/);
  assert.match(await pendingLabel.innerText(),/待查询/);
  await page.locator('#anxGrain').selectOption('day');
  assert.equal(await pendingLabel.textContent(),'');
  if (process.env.WB_VERIFY_OUTPUT) await page.screenshot({path:path.join(process.env.WB_VERIFY_OUTPUT,'analytics-blue-news.png')});
  console.log('PASS 蓝帖筛选、北京时间、临时失败保留上次结果、重试期间改条件不串用');
  assert.equal(await page.locator('.anx-card').filter({hasText:'总注册用户'}).locator('.anx-card-num').innerText(),'4');
  assert.equal(await page.locator('.anx-card').filter({hasText:'所选时段新增注册'}).locator('.anx-card-num').innerText(),'2');
  await page.locator('#anxPage').selectOption('index:rankings');
  await query();
  assert.match(await page.locator('#anxBody').innerText(),/暂无访问数据/);
  assert.equal(await page.locator('.anx-card').filter({hasText:'所选时段新增注册'}).locator('.anx-card-num').innerText(),'2');
  await page.locator('#anxPage').selectOption('all');
  await query();
  assert.match(await page.locator('#anxBody').innerText(),/已排除本人/);
  assert.equal(await page.locator('#anxBody [title="page_view"]').textContent(),'浏览页面');
  assert.equal(await page.locator('#anxBody [title="tab_click"]').textContent(),'点击导航页签');
  await page.getByText('按时间查看',{exact:true}).click();
  const rows = page.locator('.anx-source-rows tbody tr');
  await rows.first().waitFor({state:'visible'});
  assert.deepEqual(await rows.nth(0).locator('td').allTextContents(),['2026-11-27','0','0']);
  assert.deepEqual(await rows.nth(1).locator('td').allTextContents(),['2026-11-26','3','2']);
  const count = requests.length;
  await page.getByRole('button',{name:'较早'}).click();
  assert.equal(await rows.count(),3);
  await page.getByLabel('访问来源',{exact:true}).selectOption({label:'直接打开或来源未知'});
  assert.deepEqual(await rows.nth(0).locator('td').allTextContents(),['2026-11-27','1','1']);
  assert.equal(requests.length,count);
  for (const grain of ['week','month','hour']) {
    await page.locator('#anxGrain').selectOption(grain);
    await query();
    assert.equal(await page.getByLabel('访问来源',{exact:true}).inputValue(),'1');
    assert.equal(await rows.nth(0).locator('td').first().textContent(),{week:'2026-11-23',month:'2026-11',hour:'2026-11-27 23:00'}[grain]);
  }
  const whitelist = read('server.js').match(/const TRACK_EVENTS = (\[[\s\S]*?\]);/)[1];
  const labels = await page.evaluate(()=>ANX_EVENT_LABEL);
  assert.deepEqual(Object.keys(labels).sort(),JSON.parse(whitelist).sort());
  assert.ok(Object.values(labels).every(l=>/[\u4e00-\u9fff]/.test(l)));
  await page.locator('#anxPage').selectOption('index:decor-plan');
  await query();
  assert.equal(await page.locator('#anxBody [title="decor_plan_save"]').textContent(),'保存方案单');
  assert.equal(await page.locator('[data-ref-history]').count(),0);
  const oldResponse = await summary(first,last,'day');
  oldResponse.refs.forEach(ref=>delete ref.periods);
  delete oldResponse.exclude_self;
  delete oldResponse.registrations;
  await page.route('**/api/analytics/summary',route=>route.fulfill({json:oldResponse}));
  await query();
  await page.getByText(/当前服务尚未支持排除本人访问/).waitFor();
  await page.getByLabel('排除我的访问').uncheck();
  await page.waitForFunction(()=>!anxState.loading);
  assert.equal(await page.getByText('来源分时明细暂未就绪。').count(),1);
  assert.equal(await page.locator('.anx-card-num').filter({hasText:'暂不可用'}).count(),2);
  await page.getByText('生成带渠道标记的链接',{exact:true}).click();
  await page.getByLabel('推广页面').selectOption('/raid-planner/');
  await page.getByLabel('推广渠道').selectOption('nga');
  assert.equal(await page.getByLabel('推广链接',{exact:true}).inputValue(),'https://wow.ddctl.com/raid-planner/?utm_source=nga');
  let releaseQuery;
  const pending = new Promise(resolve => { releaseQuery = resolve; });
  await page.route('**/api/analytics/summary',async route=>{
    await pending;
    await route.fulfill({json:oldResponse});
  });
  await Promise.all([page.waitForRequest(r=>r.url().endsWith('/api/analytics/summary')),page.locator('#anxQueryBtn').click()]);
  await page.evaluate(()=>{ CloudSync.getCachedUser=()=>null; iaOnSignedOut(); iaSetHash('#/analytics'); iaApplyRoute(); });
  const staleResponse = page.waitForResponse(r=>r.url().endsWith('/api/analytics/summary'));
  releaseQuery();
  await (await staleResponse).finished();
  assert.equal(await page.locator('#portalAdminEntry').isVisible(),false);
  assert.equal(await page.locator('#analyticsPanel').innerHTML(),'');
  assert.equal(await page.evaluate(()=>location.hash),'#/home');
  assert.equal(await page.evaluate(()=>anxState.data),null);
  await page.route('**/api/analytics/summary',route=>route.fulfill({status:403,json:{error:'仅管理员可见'}}));
  await page.evaluate(()=>{
    CloudSync.getCachedUser=()=>({id:'outdated',app_metadata:{role:'superadmin'}});
    iaSyncTopRight();
    iaSetHash('#/admin/analytics');
    iaApplyRoute();
  });
  await page.waitForFunction(()=>location.hash==='#/home' && !anxCanView());
  assert.equal(await page.locator('#analyticsPanel').innerHTML(),'');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Chrome: site management analytics, member and guest guard, logout, channel link, Beijing dates, source history, paging and four grains passed');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
