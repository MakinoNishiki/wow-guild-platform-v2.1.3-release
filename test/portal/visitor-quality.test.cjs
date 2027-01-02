'use strict';
// Isolated PostgreSQL, HTTP collector and Chromium. No real visits or database connections.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname,'../..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const loadSQL = name=>read('sql/'+name+'.sql');
const trialSQL=loadSQL('83_req216_visitor_quality');
const week=7*86400000;
const day=86400000;
test('首页早于主程序和配置就绪，独立文章与商栈详情按实际可见页记录，禁止追补窗外操作', {
  skip:process.env.WB_TRACK_ISOLATION_BROWSER!=='1'&&'设置 WB_TRACK_ISOLATION_BROWSER=1 运行隔离 Chrome',timeout:60000
},async t=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const site='http://127.0.0.1:57328',log=[];
  let release;
  const appDelay=new Promise(resolve=>{release=resolve});
  const shell='<html data-wb-ready="wb-app-ready"><body><div id="page-home" class="active"><h1 class="home-hero-title">首页</h1><button>公开工具</button></div><script src="/js/track.js"></script></body></html>';
  const shop='<section id="catalog" hidden><div id="shopProducts"><div id="items"><a class="good">上个月</a></div></div></section>'+
    '<section id="detail"><div class="showcase">当期商品</div></section><script src="/js/track.js"></script><script>WBTrack.pageView("index:trading-post")</script>';
  const article='<main><div class="bn-detail"><div class="bn-text">蓝帖正文<button>分享</button></div></div></main><script src="/js/track.js"></script>';
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==site)return route.abort();
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}});
    const body=url.pathname==='/index.html'?shell:url.pathname==='/library/trading-post/'?shop:
      url.pathname.startsWith('/blue-news/')?article:null;
    if (body) return route.fulfill({contentType:'text/html; charset=utf-8',body});
    const file=path.resolve(root,url.pathname.slice(1)||'index.html');
    if(url.pathname==='/js/app.js')await appDelay;
    if(file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico|woff2)$/.test(file) && fs.existsSync(file))return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  });
  await p.exposeFunction('__wbTrackTestSink',e=>log.push(e));
  await p.addInitScript(()=>{
    window.__wbTrackTestWindow=new Promise(resolve=>{window.configReady=resolve});
    const mode=new URLSearchParams(location.search).get('utm_source');
    if(mode==='hidden')Object.defineProperty(document,'visibilityState',{get:()=> 'hidden'});
    if(mode==='preload')Object.defineProperty(document,'prerendering',{get:()=>true});
  });
  const open=async path=>{
    await p.goto(site+path,{waitUntil:'domcontentloaded'});
    log.length=0;
  };
  const activate=async (offset=-60000)=>{
    await p.evaluate(offset=>{
      const start=Date.now()+offset;
      window.configReady({start,end:start+7*86400000});
    },offset);
    await p.waitForTimeout(140);
  };
  const signals=()=>log.filter(e=>e.event.startsWith('visit_')).map(e=>[e.page,e.event]);
  await open('/#/home');
  await p.locator('.home-hero-title').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>typeof window.iaApplyRoute),'undefined');
  await p.locator('.ia-tab[data-ia-tab="personal"]').first().click();
  release();
  await p.locator('#page-personal.active').waitFor();
  assert.deepEqual(signals(),[],'等待窗口不向接收端发送');
  await activate();
  // The personal panel can be painted after the delayed script completes.
  for(let i=0;i<50 && signals().length<3;i++)await p.waitForTimeout(40);
  assert.deepEqual(signals(),[['index:home','visit_foreground'],['index:home','visit_action'],['index:personal','visit_foreground']]);
  assert.deepEqual(log.filter(e=>e.event==='page_view').map(e=>e.page),['index:personal']);
  assert.equal(log.filter(e=>e.event==='tab_click').length,1);
  for (const path of ['/index.html?auth=login#/home','/index.html?utm_source=hidden','/index.html?utm_source=preload','/index.html#/rankings']) {
    await open(path);
    await activate();
    assert.deepEqual(signals(),[],path);
  }
  await open('/index.html');
  await activate();
  await p.evaluate(()=>WBTrack.pageView('index:home'));
  await p.click('button');
  await p.waitForTimeout(50);
  assert.deepEqual(signals(),[['index:home','visit_foreground'],['index:home','visit_action']],'首个路由接管不重复');
  for(const offset of [60000,-week-1]) {
    await open('/index.html#/home');
    await p.click('button');
    await activate(offset);
    assert.deepEqual(signals(),[],'观察窗口以外不追补');
  }
  await open('/blue-news/post/'+'d'.repeat(32)+'/');
  await p.click('button');
  await activate();
  assert.deepEqual(signals(),[['index:blue-news','visit_foreground'],['index:blue-news','visit_action']]);
  await open('/library/trading-post/');
  await activate();
  assert.deepEqual(signals(),[['index:trading-post','visit_foreground']],'隐藏旧列表，不要求当前详情支持 3D');
});

// BUG-218. Use the actual response headers and HTML. No preview or production writes.
test('弱网短访在观察接口返回前关页，首页只记一次前台展示', {
  skip:process.env.WB_TRACK_ISOLATION_BROWSER!=='1'&&'设置 WB_TRACK_ISOLATION_BROWSER=1 运行隔离 Chrome',timeout:35000
},async t=>{
  const start=Date.now()-60000;
  const previous=process.env.WB_VISIT_TRIAL_START;
  process.env.WOW_BUTLER_SKIP_DOTENV='1';
  process.env.WB_VISIT_TRIAL_START=new Date(start).toISOString();
  const {server}=require('../../server.js');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    if(previous===undefined)delete process.env.WB_VISIT_TRIAL_START;
    else process.env.WB_VISIT_TRIAL_START=previous;
    await new Promise(resolve=>server.close(resolve));
  });
  const site='http://127.0.0.1:'+server.address().port;
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const log=[];
  await p.exposeFunction('__wbTrackTestSink',e=>log.push(e));
  await p.addInitScript(()=>{window.__wbTrackTestWindow=new Promise(()=>{});});
  await p.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==site||req.method()!=='GET')return route.abort();
    if(url.pathname==='/api/blue-news/latest')return route.fulfill({json:{total:1,items:[
      {title:'隔离测试蓝帖',href:'/blue-news/',product:'retail',source:'测试',date:'2027-01-03',views:0,likes:0,comments:0}
    ]}});
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}});
    if(url.pathname==='/'||/\.(css|js|svg|woff2|png|ico)$/.test(url.pathname))return route.continue();
    return route.abort();
  });
  const doc=await p.goto(site+'/#/home',{waitUntil:'commit'});
  const link=p.locator('#homeHeadlines .headline').first();
  await link.waitFor({timeout:10000});
  assert.ok(await link.evaluate(el=>el.getBoundingClientRect().top>=0 && el.getBoundingClientRect().bottom<=innerHeight));
  await p.waitForTimeout(400);
  await p.close();
  assert.deepEqual(log.filter(e=>e.event.startsWith('visit_')).map(e=>[e.page,e.event]),
    [['index:home','visit_foreground']]);
  assert.equal(doc.headers()['server-timing'],'wbvisit;desc="'+start+':'+(start+week)+'"');
  for(const path of ['/index.html?utm_source=qq','/rankings','/housing-decor']){
    const res=await fetch(site+path);
    assert.equal(res.headers.get('server-timing'),doc.headers()['server-timing']);
    await res.body.cancel();
  }
  for(const path of ['/js/track.js','/api/track/window']){
    const res=await fetch(site+path);
    assert.equal(res.headers.has('server-timing'),false);
    await res.body.cancel();
  }
});

const id = '12345678-0000-4444-bbbb-cccccccccccc';
const trackPolicy = require('../../js/track.js');
const skip=!process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行内存 PostgreSQL';
async function database(t){
  const {PGlite}=require(process.env.WB_PGLITE_PATH);
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, created_at timestamptz, email_confirmed_at timestamptz,
      deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb);
    create table portal_campaign_versions(campaign_id uuid, revision integer,slot integer,name text);`);
  for (const name of ['33_task054_analytics_events','70_req216_trial_invite_traffic',
                      '69_req216_registration_counts','74_req216_analytics_exclusions','82_bug214_navigation_targets'])
    await db.exec(loadSQL(name));
  await db.exec(trialSQL);
  await db.exec(trialSQL);
  return db;
}

test('七天前台访问按浏览器区间与北京日分别去重，跨页只看首页、管理员、预览、无标识与截止时间', {skip}, async t=>{
  const db=await database(t);
  const starts=Date.parse('2026-12-01T23:59:55+08:00');
  const instant=offset=>new Date(starts+offset).toISOString();
  const query=async(page='all',admin=null,start=-10000,end=week+1)=>(await db.query(
    'select public.analytics_visitor_quality($1,$2,$3,$4,$5,$6) as d',
    [instant(start),instant(end),instant(0),page,admin,null])).rows[0].d;
  const insert=(offset,vid,event='visit_foreground',page='index:home',uid=null,props={})=>db.query(
   'insert into analytics_events(ts,vid,event,page,uid,props) values ($1,$2,$3,$4,$5,$6)',
   [instant(offset),vid,event,page,uid,JSON.stringify(props)]);
  await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[id,'{"role":"superadmin"}']);
  await insert(-1,'before');
  await insert(week,'after');
  await insert(0,'shared','visit_foreground');
  await insert(200,'shared','visit_read');
  await insert(220,'shared','visit_read');
  await insert(6000,'shared','visit_action','index:blue-news');
  await insert(7000,'shared','visit_action','index:blue-news');
  await insert(7000,'shared','visit_foreground');
  await insert(week-1,'last');
  await insert(7000,'read','visit_read');
  await insert(0,'ignore','page_view');
  await insert(0,'test','visit_foreground','index:home',null,{test:true});
  await insert(0,'missing','visit_action','index:preview');
  await insert(0,null,'visit_action');
  await insert(100,'admin','visit_foreground','index:home',id);
  await insert(200,'admin','visit_action');
  const current=await query('all',id);
  assert.deepEqual(current.total,{visitors:3,acted:1,lingered:1,opened:1,home_only:2});
  assert.equal(current.days.length,8,'7 × 24 hours clipped to Beijing dates');
  assert.deepEqual(current.days[0],{day:'2026-12-01',visitors:1,acted:0,lingered:1,opened:0,home_only:1});
  assert.equal(current.days[1].acted,1);
  assert.equal(current.days[2].visitors,0);
  assert.equal(current.days[7].opened,1);
  assert.equal((await query()).total.visitors,4);
  assert.deepEqual((await query('index:home',id)).total,{visitors:3,acted:0,lingered:2,opened:1,home_only:2});
  assert.deepEqual((await query('index:blue-news',id)).total,{visitors:1,acted:1,lingered:0,opened:0,home_only:0});
  assert.equal(await query('all',id,-100,-1),null);
  assert.equal(await query('all',id,week,week+1),null);
  await assert.rejects(query('test'));
  await assert.rejects(query('index',id,0,93*day));
  for (const role of ['anon','authenticated','service_role']) {
    const [row]=(await db.query(`select has_function_privilege($1,
      'public.analytics_visitor_quality(timestamptz,timestamptz,timestamptz,text,uuid,text)','execute') as allowed`,[role])).rows;
    assert.equal(row.allowed,role==='service_role');
  }
});

// Run only the production tracking and authenticated summary branches.
function receive(start, proxyToSupabase, fallback='') {
  const server=read('server.js');
  const snippet=(from,to)=>server.slice(server.indexOf(from),server.indexOf(to,server.indexOf(from)));
  const run=vm.runInNewContext(snippet('const TRACK_EVENTS =','const ANALYTICS_PURGE_FIRST_DELAY_MS')+
    '(function(req,res,urlPath,corsHeaders){'+snippet('if (urlPath === "/api/track/window"','// API: DB Proxy')+'})',
    {Buffer,crypto,console,URL,trackPolicy,process:{env:{WB_VISIT_TRIAL_START:start}},readBody:req=>req.body,proxyToSupabase,
      fs:{readFileSync:()=>fallback},verifyTokenAsync:async token=>({id,app_metadata:{role:token}})});
  return (url, body, token='', headers={}) => new Promise(resolve => {
    const req={url:body?.event?.startsWith('visit_')?'/api/track?quality=1':url,method:body?'POST':'GET',
      headers:{authorization:token,host:'wow.ddctl.com',...headers},
      socket:{remoteAddress:'127.0.0.1'},body:JSON.stringify(body)};
    run(req,{writeHead(status){this.status=status;},end(body){resolve({status:this.status,body})}},url.split('?')[0],{});
  });
}

const endpoint='/api/track', summary='/api/analytics/summary';
test('试验窗口显式启用、关闭、过期，已知自动化、预览、管理、隐私和无标识过滤',async()=>{
  const rows=[];
  const proxy=(m,url,h,q,done)=>{ rows.push(JSON.parse(q));done({statusCode:201}); };
  const at=new Date(Date.now()-60000).toISOString();
  const body={event:'visit_action',page:'index:home',vid:'reader',ref_dom:'sensitive.testsite.cn',props:{q:'discard',raw:123}};
  for(const start of ['','bad','2026-01-01',new Date(Date.now()-week-1).toISOString(),new Date(Date.now()+60000).toISOString()]){
    const disabled=receive(start,proxy);
    await disabled(endpoint,body);
  }
  const api=receive('',proxy,JSON.stringify({start:at}));
  const config=JSON.parse((await api('/api/track/window')).body);
  assert.equal(config.end-config.start,week);
  for(const change of [{vid:''},{page:'index:site-admin'},{page:'index:preview'},{props:{preview:true}},{page:'data'},{page:'index:analytics'}]){
    await api(endpoint,{...body,...change});
  }
  await api(endpoint,body,'',{'user-agent':'Googlebot/2.1'});
  await api(endpoint,body,'',{'user-agent':'Mozilla/5.0 Chrome HeadlessChrome/132 Safari'});
  await api(endpoint,body);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(rows.length,1);
  assert.equal(rows[0].ref_dom,null);
  assert.deepEqual(rows[0].props,{});
  const pageView={event:'page_view',page:'index:home',vid:'reader'};
  await api(endpoint+'?quality=1',pageView);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(rows.length,1,'cannot use trial quota for a PV');
  for(let i=0;i<61;i++)await api(endpoint,body);
  await api(endpoint,pageView);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(rows.at(-1).event,'page_view','normal quota remains available');
});

test('主页、蓝帖与静读从浏览器真实事件到 PostgreSQL 和超管看板', {skip,timeout:95000}, async t=>{
  const db=await database(t);
  const start=new Date(Date.now()-60000).toISOString();
  const queries=[];
  let fail=false;
  const api=receive(start,(method,url,h,q,done)=>{
    const row=JSON.parse(q);
    if (url==='/rest/v1/analytics_events') {
      queries.push(db.query('insert into analytics_events(event,page,uid,vid,ip_h,ref_dom,props) values($1,$2,$3,$4,$5,$6,$7)',
        [row.event,row.page,row.uid,row.vid,row.ip_h,row.ref_dom,JSON.stringify(row.props)]));
      return done({statusCode:201});
    }
    const rpc=url.split('/').pop();
    const quality=rpc==='analytics_visitor_quality';
    assert.ok(quality || rpc==='analytics_overview_registrations');
    if (quality && fail) return done({statusCode:404});
    db.query('select public.'+rpc+'($1,$2,$3,$4,$5,$6) as d',
      [row.p_start,row.p_end,quality?row.p_trial_start:row.p_grain,row.p_page,row.p_exclude_uid,row.p_current_vid])
      .then(res=>done({statusCode:200,body:JSON.stringify(res.rows[0].d)}));
  });
  assert.equal((await api(summary,{})).status,401);
  assert.equal((await api(summary,{},'Bearer member')).status,403);
  const config=JSON.parse((await api('/api/track/window')).body);
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const site='http://127.0.0.1:57328';
  const news=require('../../lib/blue-news/pages.cjs');
  const pageOpts={product:'',source:'',stage:'',days:'',num:1,more:false};
  const listing=news.list([{product:'retail',slug:'b'.repeat(32),href:'/blue-news/post/'+'b'.repeat(32)+'/',
    title:'蓝帖',summary:'正文',date:'2027-01-02',source:'国服公告',author:'',views:0,likes:0,comments:0}],pageOpts,site);
  const fixture='<main><div id="page-home" class="active" style="min-height:300vh"><h1 class="home-hero-title">魔兽管家</h1><button id="control">日历</button></div></main>'+
    '<script src="/js/track.js"></script><script>WBTrack.pageView("index:home")</script>';
  async function local(route) {
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==site)return route.abort();
    if(url.pathname===summary){
      const result=await api(summary,req.postDataJSON(),req.headers().authorization);
      return route.fulfill({...result,contentType:'application/json'});
    }
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}});
    if(url.pathname.startsWith('/blue-news/')){
      const error=Number(url.searchParams.get('status'));
      return route.fulfill({status:error||200,contentType:'text/html; charset=utf-8',
        body:error?news.error(error,'临时错误'):url.searchParams.has('empty')?news.list([],pageOpts,site):listing});
    }
    if(url.pathname==='/fixture'){
      const timing=url.searchParams.get('window');
      const headers=timing?{'server-timing':'app;dur=1, wbvisit;desc="'+timing+'"'}:{};
      return route.fulfill({contentType:'text/html; charset=utf-8',headers,body:fixture});
    }
    const file=path.resolve(root,url.pathname.slice(1)||'index.html');
    if(file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico)$/.test(file) && fs.existsSync(file))return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  }
  const events=[];
  const p=await browser.newPage({viewport:{width:1366,height:820}});
  p.setDefaultTimeout(12000);
  await p.route('**/*',local);
  await p.exposeFunction('__wbTrackTestSink',e=>events.push(e));
  await p.addInitScript(config=>{
    window.__wbTrackTestWindow=location.hash==='#short'?new Promise(()=>{}):config;
    if(location.hash) localStorage.setItem('wb_vid',location.hash.slice(1));
    Object.defineProperty(document,'visibilityState',{get(){return window.hiddenTest?'hidden':'visible'}});
    window.hiddenTest=location.hash==='#hidden';
  },config);
  const signals=vid=>events.filter(r=>r.vid===vid&&r.event.startsWith('visit_')).map(r=>r.event);
  const seen=async(vid,n)=>{for(let i=0;i<100&&signals(vid).length<n;i++)await p.waitForTimeout(40);assert.equal(signals(vid).length,n,vid)};
  for (const route of ['/blue-news/?status=404','/blue-news/?status=503','/blue-news/?empty=1','/fixture?noticePreview=1','/fixture']){
    await p.goto(site+route+'#hidden');
    await p.waitForTimeout(80);
  }
  assert.deepEqual(signals('hidden'),[]);
  await p.goto(site+'/blue-news/?status=404#bad');
  await p.waitForTimeout(80);
  await p.goto(site+'/blue-news/?empty=1#bad');
  await p.waitForTimeout(80);
  assert.deepEqual(signals('bad'),[]);
  await p.goto(site+'/blue-news/#news');
  await seen('news',1);
  await p.locator('[data-bn-filter="product"]:not([aria-current])').first().click();
  assert.equal(signals('news').filter(x=>x==='visit_action').length,1);
  for(const timing of ['off',(config.start-week)+':'+config.start,config.end+':'+(config.end+week)]){
    await p.goto(site+'/fixture?window='+timing+'#bad');
    await p.click('#control');
    await p.waitForTimeout(80);
    assert.deepEqual(signals('bad'),[],'关闭或窗外的配置不得回退到已开启的接口');
  }
  await p.goto(site+'/fixture?window='+config.start+':'+(config.end-1)+'#active'); // Malformed duration must fall back.
  await seen('active',1);
  await p.evaluate(()=>{document.getElementById('control').click();window.scrollTo(0,80)});
  await p.waitForTimeout(100);
  assert.deepEqual(signals('active'),['visit_foreground']);
  await p.mouse.wheel(0,250);
  await seen('active',2);
  await p.click('#control');
  await p.click('#control');
  assert.deepEqual(signals('active'),['visit_foreground','visit_action']);
  const timing=config.start+':'+config.end;
  // A valid response header must work even if the fallback never resolves.
  await p.goto(site+'/fixture?window='+timing+'#short');
  await seen('short',1);
  await p.goto(site+'/fixture?reading#silent');
  await seen('silent',1);
  const change=hidden=>p.evaluate(value=>{
    window.hiddenTest=value;document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await p.waitForTimeout(1500);await change(true);await p.waitForTimeout(1800);await change(false);
  await p.waitForTimeout(7100);
  assert.deepEqual(signals('silent'),['visit_foreground']);
  await seen('silent',2);
  assert.deepEqual(signals('silent'),['visit_foreground','visit_read']);
  assert.deepEqual(signals('short'),['visit_foreground']);
  await p.close();
  const log=events.filter(e=>!['hidden','bad'].includes(e.vid));
  for(const row of log)await api(endpoint,row);
  await new Promise(resolve=>setImmediate(resolve));
  await Promise.all(queries);
  const page=await browser.newPage({viewport:{width:1366,height:850}});
  page.setDefaultTimeout(15000);
  await page.route('**/*',local);
  await page.goto(site+'/');
  await page.evaluate(()=>{
    CloudSync.getAccessToken=async()=>'superadmin';
    CloudSync.getCachedUser=()=>({id:'operator',app_metadata:{role:'superadmin'}});
    CloudSync.getCurrentGuild=CloudSync.getCurrentMembership=()=>null;
    iaEnterShell();iaSyncTopRight();iaSetHash('#/home');iaApplyRoute();
  });
  await page.locator('#portalAdminEntry').click();
  await page.locator('.pa-nav a[href="#/admin/analytics"]').click();
  const panel=page.getByRole('region',{name:'七天访问观察'});
  await panel.waitFor();
  const result=()=>panel.locator('tbody tr').first().locator('td').allTextContents();
  assert.deepEqual(await result(),['4','2','1','1','3']);
  assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  if(process.env.WB_QUALITY_SHOT)await panel.screenshot({path:process.env.WB_QUALITY_SHOT});
  const filters=async value=>{
    await page.locator('#anxPage').selectOption(value);
    await Promise.all([page.waitForResponse(r=>r.url().endsWith(summary)),page.locator('#anxQueryBtn').click()]);
    await page.waitForFunction(()=>!anxState.loading);
  };
  await filters('index:home');assert.deepEqual(await result(),['3','1','1','1','3']);
  await filters('index:blue-news');assert.deepEqual(await result(),['1','1','0','0','0']);
  fail=true;
  await filters('all');assert.match(await panel.innerText(),/无法读取/);
  assert.equal((await page.locator('#anxBody .anx-card-num').allTextContents())[1],'4');
  t.diagnostic('隔离采集、入库和真实管理筛选均通过。4 个标识合计，2 操作、1 静读、1 仅打开，其中 3 个只看首页。');
});
