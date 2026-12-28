'use strict';
// No website or database access. Even requests to the nominal public domain
// are answered from fixtures by the isolated browser context.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const script=fs.readFileSync(require.resolve('../../js/track.js'),'utf8');
const {publicOrigin,publicPage}=require('../../js/track.js');
const routes=require('../../js/publicSearchPages.js');

function visit(url,{sink,beacon=true,prerendering=false,referrer='',activePage}={}){
  const log={beacons:[],requests:[],storage:0};
  const listeners={};
  const location=new URL(url);
  const document={readyState:'complete',referrer,prerendering,addEventListener(key,cb){listeners[key]=cb;},
    getElementById:id=>activePage&&id==='mainContent'?{dataset:{page:activePage}}:null};
  const window={switchPage:name=>'switched '+name,__wbTrackTestSink:sink};
  vm.runInNewContext(script,{
    window,location,document,Blob,URL,URLSearchParams,
    navigator:{sendBeacon(target,blob){log.beacons.push({target,blob});return beacon;}},
    fetch:async(target,options)=>{log.requests.push({target,options});},
    localStorage:{getItem:()=>{log.storage++;return 'test-browser';}}
  });
  return {window,location,log,activate(){document.prerendering=false;listeners.prerenderingchange?.();}};
}

test('图鉴列表与详情直达只统计已进入的页面，特效事件不携带物品参数',()=>{
  for(const route of ['#/house/decor','#/house/decor/item/31705','housing-decor']){
    for(const activePage of [undefined,'decor']){
      const events=[];
      const {window,log}=visit('http://127.0.0.1:55000/'+route,{activePage,sink:event=>events.push(event)});
      if (!activePage) {
        assert.equal(events.length,0);
        window.switchPage('decor');
      }
      const names=['ready','play','pause','trigger','failed'].map(k=>'decor_fx_'+k);
      names.forEach(name=>window.WBTrack.event(name,{id:31705,q:'test'}));
      assert.deepEqual(events.map(e=>[e.page,e.event]),['page_view',...names].map(key=>['index:decor',key]));
      for(const e of events.slice(1)) assert.equal(JSON.stringify(e.props),'{}');
      window.switchPage('home');
      window.WBTrack.event('decor_fx_failed');
      assert.equal(events.at(-1).page,'index:home');
      assert.equal(events.at(-1).event,'page_view');
      assert.equal(log.requests.length+log.beacons.length,0);
    }
  }
});

test('副本掉落直达时，无论路由和采集谁先完成都只记一次正确页面的浏览',()=>{
  for(const hash of ['#/lootdrop','#/team/lootdrop','library/loot/','library/sets/']){
    for(const activePage of [undefined,'lootdrop']){
      const events=[];
      const {window,log}=visit('http://127.0.0.1:55000/'+hash,{activePage,sink:event=>events.push(event)});
      if (!activePage) {
        assert.equal(events.length,0,'未切入不能仅按地址记浏览');
        window.switchPage('lootdrop');
      }
      window.WBTrack.event('lootdrop_search');
      assert.deepEqual(events.map(e=>[e.event,e.page]),[['page_view','index:lootdrop'],['lootdrop_search','index:lootdrop']]);
      assert.equal(log.requests.length+log.beacons.length,0);
    }
  }
});

test('资料库五栏目切换仅记录来源页和动作，其他页面和预览操作不采集',async()=>{
  const actions=['library_collection','library_drops','library_sets','library_terms','library_shop'];
  for(const [path,page] of [['/library/collection/','index:collection'],['/library/trading-post/','index:trading-post'],
    ['/library/loot/','index:lootdrop'],['/library/sets/','index:lootdrop'],['/library/terms/','index:terms'],
    ['/library/terms/spell/49184/','index:terms'],['/#/home'],['/guides/'],['/blue-news/']]){
    const {window,log}=visit(publicOrigin+path);
    for(const event of actions){
      window.WBTrack.event(event,{item:268265,keyword:'private'});
      window.WBTrack.event(event,{preview:true});
    }
    const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
    assert.deepEqual(sent.filter(r=>r.event!=='page_view').map(r=>[r.page,r.event,r.props]),
      page?actions.map(event=>[page,event,{}]):[],path);
  }
});

test('升级测算只发副本掉落动作，不传物品和等级，过滤参数前先排除预览',async()=>{
  const names=['lootdrop_upgrade_open','lootdrop_upgrade_rank','lootdrop_upgrade_target'];
  const props={item:268265,rank:4,target:5,cost:15,balance:50};
  for(const path of ['/#/lootdrop','/#/team/lootdrop']){
    const {window,log}=visit(publicOrigin+path);
    for(const name of names){
      window.WBTrack.event(name,{...props,preview:true});
      window.WBTrack.event(name,{...props,test:'t55'});
      window.WBTrack.event(name,props);
    }
    const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
    assert.deepEqual(sent.map(r=>[r.page,r.event,r.props]),names.map(name=>['index:lootdrop',name,{}]));
    window.switchPage('home');
    const before=log.beacons.length;
    for(const name of names)window.WBTrack.event(name,props);
    assert.equal(log.beacons.length,before);
  }
  const local=visit('http://127.0.0.1:55884/#/lootdrop');
  for(const name of names)local.window.WBTrack.event(name,props);
  assert.deepEqual(local.log,{beacons:[],requests:[],storage:0});
});

test('本机、设计稿、预览域、未发布路径不写访客牌、不产生 PV 或操作请求',()=>{
  for(const origin of ['http://localhost:5000','http://127.0.0.1:55791','http://[::1]:5000',
    'https://trial.localhost','http://192.168.0.5:5000','https://preview.ddctl.com',
    'https://wow.ddctl.com.test','https://wow.ddctl.com:5000','http://wow.ddctl.com','file://']){
    for(const path of ['/','/blue-news/','/guides/','/collection/','/trial/','/trading-post/','/data.html','/font-manager/',
      '/library/collection/','/library/trading-post/','/library/loot/','/library/sets/','/library/terms/']){
      const {window,log}=visit(origin+path+'?utm_source=qq#/home');
      assert.equal(window.switchPage('home'),'switched home');
      window.WBTrack.pageView('index:trial',{entry:'trial_invite'});
      window.WBTrack.event('collection_entry');
      assert.deepEqual(log,{beacons:[],requests:[],storage:0},origin+path);
    }
  }
  for(const path of ['/design-plans/req175-trial/','/review/','/collection/test.html','/guides/preview/','/guides/offline.js','/preview/','/new-feature/']){
    const {window,log}=visit(publicOrigin+path);
    window.WBTrack.pageView('index:collection');
    assert.equal(log.storage,0,path);
  }
});

test('目录筛选、翻页、关联技能悬浮卡和技能或天赋跳转只在词条页计次，蓝帖和攻略只接收通用动作',async()=>{
  const pageOnly=['terms_class','terms_spec','terms_kind','terms_hero','terms_page',
    'terms_spell_peek','terms_spell_link','terms_talent_link'];
  const common=['terms_search','terms_resolve','terms_card','terms_detail','terms_change','terms_source','terms_error'];
  const params={cls:'死亡骑士',spec:251,kind:'spell',hero:1,page:3,q:'private',spellId:6544,talentId:1,href:'private'};
  for(const [path,key] of [['/library/terms/','index:terms'],['/library/terms/spell/6544/','index:terms'],
    ['/guides/','index:guides'],['/blue-news/','index:blue-news'],['/#/home','index:home']]){
    const {window,log}=visit(publicOrigin+path);
    for(const event of [...common,...pageOnly])window.WBTrack.event(event,params);
    for(const event of pageOnly)window.WBTrack.event(event,{...params,preview:true});
    const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
    const expected=key==='index:home'?[]:key==='index:terms'?[...common,...pageOnly]:common;
    assert.deepEqual(sent.filter(r=>r.event!=='page_view').map(r=>[r.page,r.event,r.props]),
      expected.map(event=>[key,event,{}]),path);
  }
});

test('分享仅在蓝帖和攻略上报 8 类操作，直达正文不重复计浏览，不带文章内容',async()=>{
  const id='abc35f74-918a-4169-98cc-4123bf577704';
  const news='/blue-news/post/'+'a'.repeat(32)+'/', guide='/guides/post/'+id+'/';
  const names='open link copy poster download fallback error receive'.split(' ').map(k=>'article_share_'+k);
  for(const [path,page] of [[news+'?from=share','index:blue-news'],[guide+'?from=share','index:guides'],['/guides/#post/'+id,'index:guides']]){
    const {window,log}=visit(publicOrigin+path);
    if(page==='index:guides')window.WBTrack.pageView(page);
    const props={title:'private',url:path,id,author:'private',text:'private',error:'private'};
    for(const event of names){
      window.WBTrack.event(event,{...props,preview:true});
      window.WBTrack.event(event,{...props,test:'t55'});
      window.WBTrack.event(event,props);
    }
    window.WBTrack.event('article_share_unknown',props);
    const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
    assert.deepEqual(sent.map(r=>[r.page,r.event,r.props]),['page_view',...names].map(event=>[page,event,{}]));
    assert.doesNotMatch(JSON.stringify(sent),/private|abc35f74|\/post\//);
  }
  for(const path of ['/#/home','/library/terms/','/library/collection/']){
    const {window,log}=visit(publicOrigin+path);
    const before=log.beacons.length;
    for(const event of names)window.WBTrack.event(event);
    assert.equal(log.beacons.length,before,path);
  }
  for(const url of ['http://127.0.0.1:55000'+guide,'https://preview.ddctl.com'+news,
    publicOrigin+'/guides/post/private/',publicOrigin+guide+'preview/',publicOrigin+guide.slice(0,-1)]){
    const {window,log}=visit(url);
    window.WBTrack.pageView('index:guides');
    for(const event of names)window.WBTrack.event(event);
    assert.deepEqual(log,{beacons:[],requests:[],storage:0},url);
  }
});

test('职业攻略页面只由路由记浏览，专区、首页、词条双向入口按页面隔离，均无附加参数',async()=>{
  for(const path of ['/guides/','/guides/index.html']){
    const {window,log}=visit(publicOrigin+path+'#post/private');
    assert.equal(log.beacons.length,0);
    window.WBTrack.pageView('index:guides',{draft:'private'});
    window.WBTrack.event('guide_search',{query:'private'});
    window.WBTrack.event('terms_card',{text:'private'});
    window.WBTrack.event('guide_read',{preview:true});
    window.WBTrack.event('terms_guide');
    window.WBTrack.event('home_guides_entry');
    const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
    assert.deepEqual(sent.map(r=>[r.page,r.event,r.props]),
      ['page_view','guide_search','terms_card'].map(event=>['index:guides',event,{}]));
  }
  const {window,log}=visit(publicOrigin+'/#/home');
  window.WBTrack.event('guide_read');
  for(const event of ['home_terms_tab','home_guides_tab','home_terms_entry'])window.WBTrack.event(event,{keyword:'private'});
  window.WBTrack.event('home_guides_entry');
  window.WBTrack.event('home_guides_write');
  window.WBTrack.event('home_guides_post',{article:'private'});
  const sent=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text())));
  assert.deepEqual(sent.map(r=>[r.page,r.event,r.props]),
    ['home_guides_entry','home_guides_write','home_guides_post'].map(event=>['index:home',event,{}]));
});

test('公开页面渠道、试炼邀请、SPA 切换与发送失败降级保持原口径',async()=>{
  for(const route of Object.values(routes))assert(publicPage(new URL(route.path,publicOrigin)),route.path);
  const {window,log}=visit(publicOrigin+'/trial/?utm_source=wechat&preview=1#s=warrior_arms&n=private',
    {referrer:'https://bbs.nga.cn/thread.php?private=1'});
  window.WBTrack.pageView('index:trial',{entry:'trial_invite'});
  assert.equal(log.beacons.length,1);
  assert.equal(log.beacons[0].target,'/api/track');
  const message=JSON.parse(await log.beacons[0].blob.text());
  assert.deepEqual(message,{event:'page_view',page:'index:trial',vid:'test-browser',uid:null,
    ref_dom:'bbs.nga.cn',props:{utm_source:'wechat',entry:'trial_invite'}});
  const home=visit(publicOrigin+'/?from=qq#/home',{referrer:'http://localhost:5000/',beacon:false});
  for(const name of ['home','analytics','resources','site-admin'])home.window.switchPage(name);
  home.window.WBTrack.event('collection_entry');
  assert.deepEqual(home.log.requests.map(req=>JSON.parse(req.options.body).event),['page_view','collection_entry']);
  assert.equal(JSON.parse(home.log.requests[0].options.body).ref_dom,null);
  assert(home.log.requests.every(req=>req.target==='/api/track'&&req.options.keepalive));
  for(const path of ['/blue-news/','/blue-news/retail/','/blue-news/forever/','/blue-news/post/'+'a'.repeat(32)+'/',
    '/data.html','/decor.html'])assert.equal(visit(publicOrigin+path).log.beacons.length,1,path);
});

test('正式主壳内的预览和测试事件不留访客牌，返回首页继续正常收集',async()=>{
  const {window,log}=visit(publicOrigin+'/#/home');
  for(const [page,props] of [['index:test'],['index:preview'],['index:loot-preview'],
    ['index:preview-tools'],['index:home',{test:'t54'}],['index:collection',{preview:true}]]){
    window.WBTrack.pageView(page,props);
    window.WBTrack.event('collection_item');
  }
  assert.equal(log.storage,0);
  window.switchPage('home');
  window.WBTrack.event('preview_open');
  window.WBTrack.event('shop_visible',{test:'t55'});
  window.WBTrack.event('shop_visible',{preview:'true'});
  window.WBTrack.event('shop_visible');
  window.WBTrack.pageView('index:trading-post');
  window.WBTrack.event('shop_demo');
  const events=await Promise.all(log.beacons.map(async b=>JSON.parse(await b.blob.text()).event));
  assert.deepEqual(events,['page_view','shop_visible','page_view','shop_demo']);
});

test('浏览器预渲染等实际打开才记浏览，不把测试回调变成生产开关',()=>{
  const events=[];
  const {window,log,activate}=visit(publicOrigin+'/library/collection/',{sink:e=>events.push(e),prerendering:true});
  window.WBTrack.pageView('index:collection');
  window.WBTrack.event('collection_item');
  assert.equal(log.storage,0);
  activate();
  assert.equal(log.beacons.length,1);
  assert.equal(events.length,0);
  for(const sink of [e=>events.push(e),()=>{throw Error('offline');},async()=>{throw Error('offline');}]){
    const local=visit('http://127.0.0.1:55000/',{sink});
    local.window.switchPage('home');
    assert.equal(local.log.requests.length+local.log.beacons.length,0);
  }
  assert.equal(events.length,1);
});

test('Chrome 验证默认禁报、显式隔离和同域请求头', {
  skip:process.env.WB_TRACK_ISOLATION_BROWSER!=='1'&&'设置 WB_TRACK_ISOLATION_BROWSER=1 运行隔离 Chrome'
},async t=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:'block'});
  const network=[],data=[];
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/api/track'){
      network.push({origin:url.origin,headers:await req.allHeaders()});
      return route.fulfill({status:204});
    }
    if(url.pathname==='/js/track.js')return route.fulfill({contentType:'text/javascript',body:script});
    if(!req.isNavigationRequest())return route.abort();
    const policy=url.searchParams.has('private')?'no-referrer':'strict-origin-when-cross-origin';
    return route.fulfill({contentType:'text/html',headers:{'Referrer-Policy':policy},
      body:'<!doctype html><script src="/js/track.js"></script><button onclick="WBTrack.pageView(\'index:collection\')">打开图鉴</button>'});
  });
  const p=await context.newPage();
  for(const origin of ['http://127.0.0.1:55000','https://preview.ddctl.com',publicOrigin+'/design-plans']){
    await p.goto(origin+'/library/collection/');
    await p.click('button');
    assert.equal(await p.evaluate(()=>localStorage.getItem('wb_vid')),null);
  }
  await p.exposeFunction('__wbTrackTestSink',e=>data.push(e));
  await p.goto('http://127.0.0.1:55000/library/collection/');
  await p.click('button');
  assert.equal(data.length,1);
  assert.equal(network.length,0);
  for(const suffix of ['?preview=1','?private=1']){
    await p.goto(publicOrigin+'/library/collection/'+suffix);
    await Promise.all([p.waitForResponse(publicOrigin+'/api/track'),p.click('button')]);
  }
  assert.equal(data.length,1);
  assert.equal(network.length,2);
  for(const row of network){
    assert.equal(row.origin,publicOrigin);
    // Routing can intercept the request before Chromium attaches transport headers.
    if(row.headers['sec-fetch-site'])assert.equal(row.headers['sec-fetch-site'],'same-origin');
    if(row.headers.origin)assert.equal(row.headers.origin,publicOrigin);
  }
  assert.equal(network[0].headers.referer,publicOrigin+'/library/collection/?preview=1');
  assert.equal(network[1].headers.referer,undefined);
  t.diagnostic('Chrome '+browser.version()+'，默认预览请求 0，隔离回调 1，同域采集 2，所有请求已拦截');
});
