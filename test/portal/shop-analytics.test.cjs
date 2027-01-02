'use strict';
// 只载入实际采集和查询分支，认证与 PostgREST 由测试提供，不启动主站或读取 .env。
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {MARKETS:tokenMarkets, HOURS:tokenHours} = require('../../lib/wowToken.cjs');
const trackPolicy = require('../../js/track.js');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const admin = crypto.randomUUID();
const home = 'index:home', shop = 'index:trading-post';
const archive = 'index:blue-news', terms = 'index:terms';
const articlePages = [archive,'index:guides'];
const articleEvents = 'open link copy poster download fallback error receive'.split(' ').map(k=>'article_share_'+k);
const shortcuts = ['home_keystone_view','home_keystone_click','home_tools_keystone_click'];
const layoutActions = ['home_tools_new_view','home_tools_new_add','home_tools_default_preview','home_tools_personal_restore'];
const homeTools = [...shortcuts,'home_tools_open','home_tools_click','home_tools_edit','home_tools_save',
  'home_tools_reset','home_news_expand','home_news_collapse',...layoutActions];
const termActions = ['terms_search','terms_resolve','terms_card','terms_detail','terms_change','terms_source','terms_error'];
const termFilters = ['terms_class','terms_spec','terms_kind','terms_hero','terms_page'];
const termLinks = ['terms_spell_peek','terms_spell_link','terms_talent_link'];
const termPageOnly = [...termFilters,...termLinks];
const newsActions = ['news_home_product','news_home_ptr','news_home_days','news_home_reset','news_home_all',
  'news_home_matches','news_home_article','news_home_empty','news_home_error','news_home_retry',
  'news_archive_product','news_archive_source','news_archive_stage','news_archive_days',
  'news_archive_reset','news_archive_page','news_archive_empty'];
const pagesFor = event => termPageOnly.includes(event) ? [terms] : termActions.includes(event) ? [terms,archive] :
  event.startsWith('news_archive_') ? [archive] : [home];
const eventRows = names => names.flatMap(event => pagesFor(event).map(page => ({event,page,props:{},vid:'reader'})));
const lootdrop = 'index:lootdrop';
const libraryLinks = [
  ['collection','library_collection','index:collection'],
  ['loot','library_drops',lootdrop],
  ['sets','library_sets',lootdrop],
  ['trading-post','library_shop',shop],
  ['terms','library_terms',terms]
];
const seasonLabels = {
  lootdrop_df:'巨龙时代',
  lootdrop_tww:'地心之战',
  lootdrop_mid:'至暗之夜',
  lootdrop_track:'切换升级轨道',
  lootdrop_stage:'切换赛季阶段',
  lootdrop_stat_level:'切换属性装等',
  lootdrop_history_level:'历史钥石层数',
  lootdrop_history_reward:'历史奖励来源',
  lootdrop_history_difficulty:'历史团本难度',
  lootdrop_set_class:'切换套装职业',
  lootdrop_set_spec:'切换套装专精',
  lootdrop_set_piece:'展开套装部件',
  lootdrop_set_origin:'查看兑换物来源',
  lootdrop_set_return:'返回对应套装',
  lootdrop_stat_retry:'重试属性读取'
};
const lootLabels = {
  lootdrop_search:'搜索有结果', lootdrop_empty:'搜索无结果',
  lootdrop_detail:'查看装备详情', lootdrop_copy:'复制物品编号',
  lootdrop_difficulty:'切换团本难度', lootdrop_level:'切换地下城档位',
  lootdrop_reward:'切换奖励档位', lootdrop_sets:'查看套装一览',
  lootdrop_season:'切换赛季', lootdrop_source:'切换来源',
  lootdrop_instance:'选择副本', lootdrop_filter:'筛选装备', lootdrop_appearance:'前往图鉴',
  lootdrop_upgrade_open:'展开升级明细', lootdrop_upgrade_rank:'调整当前等级', lootdrop_upgrade_target:'调整目标等级'
};
const fittingLabels = {
  lootdrop_model:'加载 3D', lootdrop_model_color:'切换配色',
  lootdrop_try_on:'角色试穿', lootdrop_body:'切换种族或体型',
  lootdrop_slot_search:'按部位搜索', lootdrop_slot_empty:'搜索无结果', lootdrop_slot_pick:'更换装备',
  lootdrop_look_save:'保存搭配', lootdrop_look_share:'复制分享', lootdrop_look_receive:'应用分享',
  lootdrop_look_import:'手动导入', lootdrop_model_fail:'模型加载失败', lootdrop_try_fail:'试穿失败'
};
const registered = JSON.parse(read('server.js').match(/const TRACK_EVENTS\s*=\s*(\[[^\]]+\])/)[1]);
const plannerActions = registered.filter(event=>event.startsWith('keystone_'));
const realmActions = ['keystone_realm_open','keystone_realm_letter','keystone_realm_pick'];
const searchActions = ['keystone_search','keystone_search_empty','keystone_search_error','keystone_search_filter',
  'keystone_search_page','keystone_search_source','keystone_pick','keystone_armory_search'];
const noticeActions = [
  ...['fold','unfold','all','a_persist'].map(key=>({event:'update_home_'+key,page:home})),
  ...['window','pin'].map(key=>({event:'update_admin_'+key,page:'index:update-admin'}))
];
const collectionEvents = registered.filter(event=>event.startsWith('collection_'));
const collectionTitles=['幻化图鉴','图鉴试穿与分享','图鉴武器幻象'];
const actions = ['shop_month','shop_detail','shop_model','shop_demo','shop_try','shop_body','shop_save','shop_share','shop_receive','shop_import'];
const calendar = ['calendar_open','calendar_month'];
const seasonEvents = ['calendar_season_banner','calendar_season_panel','calendar_season_source','calendar_season_back','calendar_season_plan'];
const tokenPanelEvents = [
  ['wow_token_open','展开时光徽章行情'],
  ['wow_token_market','切换时光徽章服务器'],
  ['wow_token_period','切换时光徽章时段']
];
const tokenCardEvents = [
  ['wow_token_card_market','首页切换时光徽章服别'],
  ['wow_token_source','点击时光徽章报价来源']
];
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
    {Buffer, crypto, console, URL, trackPolicy, tokenMarkets, tokenHours, process:{env:{}}, readBody:req=>req.body, proxyToSupabase,
      verifyTokenAsync:async token=>({id:admin,app_metadata:{role:token}})});
  return (url, body, token='', headers={}) => new Promise(resolve => {
    const req = {method:'POST',headers:{authorization:token,host:'wow.ddctl.com',...headers},socket:{remoteAddress:'127.0.0.1'},body:JSON.stringify(body)};
    run(req,{writeHead(status){this.status=status;},end(body){resolve({status:this.status,body});}},url,{});
  });
}

test('本地、预览域、设计稿及冲突来源不占用正式上报配额，同域无来源与隐私模式可用', async ()=>{
  const rows = [];
  const api = routes((method,url,headers,body,done)=>{
    rows.push(JSON.parse(body));
    done({statusCode:201});
  });
  const send = async (headers, ref_dom='localhost')=>{
    const result=await api('/api/track',{event:'page_view',page:home,ref_dom},'',headers);
    assert.equal(result.status,204);
  };
  const live = trackPolicy.publicOrigin;
  const rejected = [
    {host:'127.0.0.1:5000'},{host:'preview.ddctl.com'},{host:''},{host:'wow.ddctl.com.invalid'},
    {host:'127.0.0.1','x-forwarded-host':'wow.ddctl.com'},
    {'x-forwarded-host':'preview.ddctl.com'},{'x-forwarded-proto':'http'},
    {origin:'http://localhost:5000'},{origin:'https://preview.ddctl.com'},
    {referer:'http://127.0.0.1:5555/'},{referer:live+'/design-plans/req228-collection/'},
    {referer:live+'/preview/'},{referer:'malformed'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'}
  ];
  for(let i=0;i<5;i++)for(const headers of rejected)await send(headers);
  for(const [page,props] of [['index:preview'],['index:loot-preview'],['index:test'],
    [home,{preview:true}],[home,{test:'t54'}],[shop,{test:'t55'}]]){
    assert.equal((await api('/api/track',{event:'page_view',page,props})).status,204);
  }
  await send({});
  await send({host:'wow.ddctl.com:443',origin:live,'x-forwarded-proto':'https'},'192.168.0.1');
  await send({'sec-fetch-site':'same-origin',referer:live+'/library/collection/'},'NGA.BBS.CN');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(rows.map(r=>r.ref_dom),[null,null,'nga.bbs.cn']);
});

async function collect(payloads) {
  const rows = [];
  const api = routes((method, url, headers, raw, done)=>{
    assert.equal(url, '/rest/v1/analytics_events');
    rows.push(JSON.parse(raw));
    done({statusCode:201});
  });
  for (const body of payloads) {
    const result = await api('/api/track',body);
    assert.equal(result.status,204);
  }
  // /api/track 先返回 204，等待稍后的转发操作。
  await new Promise(resolve=>setImmediate(resolve));
  return rows;
}

test('BUG-214 · 导航仅收已登记层级和目标，预览、登录墙及敏感字段不入库',async()=>{
  const body={page:home,event:'tab_click',vid:'visitor'};
  const props={level:1,key:'personal',secret:'discard'};
  assert.deepEqual(await collect([
    {...body,page:'data',props},{...body,page:'index:login',props},
    ...[{}, {...props,preview:true},{level:2,key:'home'},{level:1,key:'analytics'},
      {level:1,key:'resources'},{level:'1',key:'home'},{level:2,key:'__proto__'}].map(props=>({...body,props}))
  ]),[]);
  const rows=await collect([{...body,props}]);
  assert.deepEqual(rows.map(r=>r.props),[{level:1,key:'personal'}]);
  const markup=read('index.html');
  for(const [,fn,key] of markup.matchAll(/(iaSwitchTab|iaGoKey)\('([a-z-]+)'\)/g)){
    const target={level:fn==='iaSwitchTab'?1:2,key};
    assert.deepEqual(trackPolicy.navigationTarget(home,target),target);
  }
});

test('双栏首页、蓝帖、词条限制事件所属页面，不保留关键词、筛选值、工具偏好或文章参数',async()=>{
  const names = [...homeTools,...termActions,...termPageOnly,...newsActions];
  const expected = eventRows(names);
  const props = {query:'discard',slug:'discard',order:['discard'],id:49184,ref:'discard',cls:'private',spec:251,kind:'spell',hero:1,page:2,
    spellId:6544,talentId:202163,name:'不应上传',href:'/library/terms/spell/6544/'};
  const rows = await collect(expected.map(row=>({...row,props})));
  assert.deepEqual(rows.map(({event,page,props,vid})=>({event,page,props,vid})),expected);
  const invalid = names.flatMap(event=>[shop,home,archive,terms]
    .filter(page=>!pagesFor(event).includes(page)).map(page=>({page,event,props})));
  invalid.push({event:'terms_unknown',page:terms},{event:'home_tools_unknown',page:home},
    {event:'news_archive_unknown',page:archive});
  for(const event of layoutActions)invalid.push({event,page:'index:admin'},{event,page:home,props:{preview:true}});
  for(const event of termPageOnly)invalid.push({event,page:'index:guides'},{event,page:terms,props:{preview:true}});
  for(let i=0;i<invalid.length;i+=50)assert.deepEqual(await collect(invalid.slice(i,i+50)),[]);
});

test('分数规划器只接收对应页面的动作，不保留区服、角色、历史、链接或分数',async()=>{
  const rows = [...shortcuts,...plannerActions].map(event=>({
    page:event.startsWith('keystone_')?'index:rankings':home,event,vid:'guest',
    props:{input:'discard',name:'discard',character:'discard',realm:'discard',slug:'discard',history:['discard'],
      url:'discard',letter:'A',pinyin:'discard',score:2450,region:'discard',rows:[{name:'discard'}],total:3,players:120,servers:12}
  }));
  for (const key of ['keystone_tab','keystone_submit','keystone_request_error','keystone_one','keystone_tenth',
      'keystone_recent','keystone_forget','keystone_forget_all',...realmActions,...searchActions]) assert.ok(plannerActions.includes(key),key);
  const saved=await collect(rows);
  assert.deepEqual(saved.map(({page,event,props})=>({page,event,props})),rows.map(({page,event})=>({page,event,props:{}})));
  assert.deepEqual(await collect(rows.map(row=>({...row,page:row.page===home?'index:rankings':home}))),[]);
  assert.deepEqual(await collect(rows.map(row=>({...row,props:{preview:true}}))),[]);
});

test('首页提醒与后台时段操作不互串，不保留公告内容、时段或编号',async()=>{
  const rows=noticeActions.map(item=>({...item,props:{title:'discard',id:8,endsAt:'discard'}}));
  assert.deepEqual(await collect(rows.map(row=>({...row,page:row.page===home?'index:update-admin':home}))),[]);
  const saved=await collect(rows);
  assert.deepEqual(saved.map(({event,page,props})=>({event,page,props})),noticeActions.map(item=>({...item,props:{}})));
});

test('日历和赛季入口仅限首页，拒绝预览、未知操作和超长参数，不存公告、日期或链接',async()=>{
  const allowed = [...calendar,...seasonEvents];
  assert.deepEqual(registered.filter(name=>name.startsWith('calendar_')).sort(),allowed.slice().sort());
  for (const name of allowed) {
    assert.equal(trackPolicy.guideAndTermAction(home,name),true);
    assert.equal(trackPolicy.guideAndTermAction(shop,name),false);
  }
  const valid = allowed.map(event=>({event,page:home,props:{title:'discard',date:'discard',href:'discard'}}));
  const requests = [...valid,...valid.map(r=>({...r,page:archive})),
    ...valid.map(r=>({...r,props:{preview:true}})),...valid.map(r=>({...r,props:{href:'a'.repeat(2048)}})),
    {event:'calendar_season_unknown',page:home}];
  assert.deepEqual((await collect(requests)).map(({event,page,props})=>({event,page,props})),
    allowed.map(event=>({event,page:home,props:{}})));
});

test('资料库五个栏目入口仅接收资料库内的操作，不保留参数',async()=>{
  const rows=pages=>pages.flatMap(page=>libraryLinks.map(([,event])=>({event,page,props:{q:'private',id:268265}})));
  const valid=rows(['index:collection',terms,shop,lootdrop]);
  assert.deepEqual((await collect(valid)).map(r=>[r.event,r.page,r.props]),valid.map(r=>[r.event,r.page,{}]));
  assert.deepEqual(await collect(rows([home,archive,'index:guides','index:decor'])),[]);
  assert.deepEqual(await collect(valid.map(r=>({...r,props:{preview:true}}))),[]);
});

test('分享接收端只保留蓝帖与攻略的 8 个动作，不收正文、地址、错误详情或预览数据',async()=>{
  assert.deepEqual(registered.filter(k=>k.startsWith('article_share_')).sort(),articleEvents.slice().sort());
  const props={title:'private',slug:'private',id:'private',link:'private',text:'private',error:'private'};
  const rowsFor=pages=>pages.flatMap(page=>articleEvents.map(event=>({page,event,props})));
  const valid=rowsFor(articlePages);
  const stored=await collect(valid);
  assert.deepEqual(stored.map(r=>[r.page,r.event,r.props]),valid.map(r=>[r.page,r.event,{}]));
  const invalid=[
    ...rowsFor([home,terms,shop]),
    ...valid.map(r=>({...r,props:{...props,preview:true}})),
    ...valid.map(r=>({...r,props:{...props,test:'t55'}})),
    ...articlePages.map(page=>({page,event:'article_share_unknown'}))
  ];
  for(let i=0;i<invalid.length;i+=50)assert.deepEqual(await collect(invalid.slice(i,i+50)),[]);
});

test('时光徽章只收首页、四服和五个数字时段，丢弃报价、自由文本、错页和非法参数', async ()=>{
  assert.deepEqual(tokenMarkets,['wow_mainline','wow_classic','wow_classictrr','wow_classicann']);
  assert.deepEqual(tokenHours,[1,6,24,168,720]);
  for (const [event] of tokenPanelEvents) {
    const valid = tokenMarkets.flatMap(market => tokenHours.map(hours => ({event,page:home,props:{market,hours}})));
    const {market,hours} = valid[0].props;
    const rows = await collect([
      ...valid.map(row=>({...row,props:{...row.props,price:123,name:'discard-me'}})),
      {...valid[0],page:shop}, {...valid[0],event:'wow_token_unknown'},
      ...[null,[],{market},{hours},{market:'other',hours},{market:[market],hours},
        {market,hours:'1'},{market,hours:0},{market,hours:7},{market,hours,extra:'x'.repeat(2048)}]
        .map(props=>({event,page:home,props}))
    ]);
    assert.deepEqual(rows.map(({event,page,props})=>({event,page,props})),valid);
  }
});

test('首页卡片切服只记服别，报价来源仅记有效服别和来源，备用仅限正式服', async ()=>{
  const card = market => ({event:'wow_token_card_market',page:home,props:{market}});
  const link = (market,source) => ({event:'wow_token_source',page:home,props:{market,source}});
  const valid = [...tokenMarkets.map(card), ...tokenMarkets.map(market=>link(market,'official')),
    link('wow_mainline','wowdata')];
  const rows = await collect([
    ...valid.map(row=>({...row,props:{hours:24,price:123,url:'discard-me',name:'discard-me',source:'official',...row.props}})),
    ...valid.map(row=>({...row,page:shop})),
    ...[undefined,null,[],['wow_mainline'],'unknown'].flatMap(market=>[card(market),link(market,'official')]),
    ...[undefined,null,{},['official'],'other','OFFICIAL'].map(source=>link('wow_mainline',source)),
    ...tokenMarkets.slice(1).map(market=>link(market,'wowdata'))
  ]);
  assert.deepEqual(rows.map(({event,page,props})=>({event,page,props})),valid);
});

async function sample() {
  const requests = [];
  const track = (event,page=shop,props={},vid='reader',uid=null) =>
    requests.push({event,page,props:{...props,code:'discard-me'},vid,uid});
  track('shop_visible',home);
  for (const target of targets) track('shop_entry',home,{target});
  for (const event of actions) track(event,shop,{race:31,body:'31-1'});
  for (const event of calendar) track(event,home,{month:'2026-10',holiday:'test'});
  track('shop_model');
  track('page_view',home);
  track('page_view');
  track('page_view');
  track('shop_detail',shop,{},'operator',admin);
  track('page_view',shop,{},'operator',admin);
  track('shop_visible');
  track('shop_entry',shop,{target:'all'});
  for (const target of ['url',null,{},['all']]) track('shop_entry',home,{target});
  for (const event of actions) track(event,home);
  for (const event of calendar) track(event,shop);
  for (const event of [...calendar,'shop_body']) track(event,event==='shop_body'?shop:home,{extra:'x'.repeat(2048)});
  track('calendar_unknown',home);
  track('shop_unknown');
  const rows = await collect(requests);
  assert.equal(rows.length,25);
  for (const event of [...calendar,'shop_body']) {
    assert.deepEqual(rows.filter(r=>r.event===event).map(r=>r.page),[event==='shop_body'?shop:home]);
  }
  assert.deepEqual(rows.filter(r=>r.event==='shop_entry').map(r=>r.props),targets.map(target=>({target})));
  assert.ok(rows.every(r=>r.event==='shop_entry' || !Object.keys(r.props).length));
  return rows;
}

test('商栈监测和玩家阶段操作不跨页，首页回看往期只存入口',async()=>{
  const staff='index:shop-admin',requests=[{event:'shop_entry',page:home,props:{target:'previous',item:286635}}];
  for(const event of ['shop_preview','shop_provisional','shop_official','shop_previous',
      'shop_admin_open','shop_admin_alert','shop_admin_refresh','shop_admin_error']){
    const allowed=event.startsWith('shop_admin_')?staff:shop;
    for(const page of [home,shop,staff,'index:update-admin'])if(page!==allowed)requests.push({event,page,props:{}});
  }
  const saved=await collect(requests.map(r=>({...r,vid:'reader'})));
  assert.deepEqual(saved.map(r=>[r.page,r.event,r.props]),[[home,'shop_entry',{target:'previous'}]]);
});

test('商栈和日历只接收约定页面和入口，拒绝超限参数，不存角色、搭配和日历选择', sample);

test('幻化图鉴预览不发送事件，公开页单次浏览仅一次，试衣间不混入商栈统计',()=>{
  const seen=[];
  const run=pathname=>{
    const window={WBTrack:{pageView:page=>seen.push(page),event:event=>seen.push(event)}};
    vm.runInNewContext(read('design-plans/req228-collection/analytics.js'),{window,location:{pathname}});
    for(const action of ['open','open','motion','season','instance','page','shop_save','shop_import','unknown'])window.WBCollectionTrack?.(action);
  };
  run('/');
  run('/design-plans/req228-collection/');
  assert.deepEqual(seen,[]);
  run('/library/collection/');
  assert.deepEqual(seen,['index:collection','collection_season','collection_instance','collection_page','collection_save','collection_import']);
});

test('幻化图鉴只收对应页面的登记事件，丢弃搜索词、搭配、装备和非法来源',async()=>{
  const page='index:collection';
  const props={query:'discard-me',item:281056,look:'hidden',entry:'trial_invite',utm_source:'invalid'};
  const events=collectionEvents;
  const valid=events.map(event=>({page:event==='collection_entry'?home:page,event,props:{}}));
  assert.ok(valid.length && events.includes('collection_save'));
  const rows=await collect([...valid.map(row=>({...row,props})),{page,event:'page_view',props},
    {page,event:'shop_save',props},{page,event:'blue_news_interaction',props:{product:'retail',action:'read'}},
    {page,event:'collection_unknown',props}]);
  assert.deepEqual(rows.map(({event,page,props})=>({event,page,props})),[...valid,{page,event:'page_view',props:{}}]);
  assert.deepEqual(await collect(valid.map(row=>({...row,page:row.page===home?page:home}))),[]);
  assert.deepEqual(await collect(valid.map(row=>({...row,props:{...props,preview:true}}))),[]);
  assert.deepEqual(await collect(valid.map(row=>({...row,page:lootdrop}))),[]);
});

test('副本掉落只收主站对应页面的动作，不存搜索词、筛选、装备或角色信息',async()=>{
  const props = {query:'discard-me',item:268265,level:8,character:'discard-me',look:'WB1.private',
    rank:4,target:5,cost:15,balance:50};
  const valid = Object.keys({...lootLabels,...fittingLabels,...seasonLabels}).map(event=>({page:lootdrop,event,props:{}}));
  const rows = await collect(valid.map(v=>({...v,props})));
  assert.deepEqual(rows.map(({event,page,props})=>({event,page,props})),valid);
  for(const page of [home,'data','index:collection',shop]){
    assert.deepEqual(await collect(valid.map(v=>({...v,page}))),[]);
  }
  assert.deepEqual(await collect([
    ...valid.map(v=>({...v,props:{preview:true}})),
    {page:lootdrop,event:'lootdrop_unknown'}, {...valid[0],props:{query:'x'.repeat(2048)}}
  ]),[]);
});

// 用真实的重定向、导航和统计脚本。轻量页面只模拟各模块首次挂载，独立于本机素材和外部站点。
async function checkLibraryNavigation(t,{browser,replay,query,top}){
  const {libraryRoute}=require('../../lib/library-routes.cjs');
  const server=require('node:http').createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const target=libraryRoute(req,res,path);
    if(!target)return;
    if(['/js/track.js','/js/libraryNav.js'].includes(path))
      return res.writeHead(200,{'Content-Type':'text/javascript'}).end(read(path.slice(1)));
    const link=libraryLinks.find(([key])=>path==='/library/'+key+'/');
    if(!link)return res.writeHead(404).end();
    const [key,,owner]=link;
    // 词条页由 track.js 自动记浏览，掉落页由 switchPage，图鉴与商栈由首次展示上报。
    const open=owner===terms?'':owner===lootdrop?"switchPage('lootdrop')":"WBTrack.pageView('"+owner+"')";
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(
      '<nav data-library-current="'+key+'"></nav><script>window.switchPage=()=>{}</script>'+
      '<script src="/js/track.js"></script><script src="/js/libraryNav.js"></script>'+
      '<script>addEventListener("DOMContentLoaded",()=>{'+open+'})</script>');
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage(),seen=[],expected=[];
  try{
    page.setDefaultTimeout(6000);
    await page.exposeFunction('__wbTrackTestSink',r=>seen.push(r));
    await page.goto(origin+'/library/terms/');
    let source=terms;
    expected.push(['page_view',source]);
    for(const [key,event,owner] of libraryLinks){
      await page.click('[data-library-link="'+key+'"]');
      await page.waitForURL(origin+'/library/'+key+'/');
      expected.push([event,source],['page_view',owner]);
      source=owner;
    }
    for(const [old,key] of [['/collection/#/items/','collection'],['/trading-post/#shop/2026-12','trading-post'],
      ['/data.html','loot'],['/data.html?view=sets','sets'],['/library/terms','terms']]){
      const response=await page.goto(origin+old);
      const from=response.request().redirectedFrom();
      assert.ok(from&&!from.redirectedFrom(),old+' 应只重定向一次');
      assert.equal(new URL(page.url()).pathname,'/library/'+key+'/');
      assert.equal(new URL(page.url()).hash,new URL(origin+old).hash);
      expected.push(['page_view',libraryLinks.find(([id])=>id===key)[2]]);
    }
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.deepEqual(seen.map(r=>[r.event,r.page]),expected);
    const saved=await replay(seen);
    assert.deepEqual(saved.map(r=>[r.event,r.page]),expected);
    await query('index');
    for(const [,event] of libraryLinks){
      const row=top.locator('tr:has(span[title="'+event+'"])');
      const [label,count]=await row.locator('td').allTextContents();
      assert.match(label,/资料库/);
      assert.equal(count,'1',event);
    }
    t.diagnostic('资料库五次跨栏目点击各入榜一次，初始页面与五次跳转、五个旧入口共 11 次浏览。');
  }finally{
    await page.close();
    server.close();
    server.closeAllConnections();
  }
}

async function checkLootdrop(t,{browser,page,db,replay,query,top},fitting=false) {
  // 两个预览均只读本机，试穿含一次打开分享的独立页面浏览。
  const {WB_LOOT_PORT,WB_LOOT_D1_PORT}=process.env;
  const port = fitting ? WB_LOOT_D1_PORT : WB_LOOT_PORT;
  const labels = fitting ? fittingLabels : lootLabels;
  const title = fitting ? '掉落试穿' : '副本掉落';
  const other = fitting ? '副本掉落' : '掉落试穿';
  const capture = fitting ? require('./lootdrop-try-clicks.cjs') : require('./lootdrop-clicks.cjs');
  const clicks = port ? await capture(browser,port) :
    ['page_view',...Object.keys(labels),...(fitting?['page_view','lootdrop_try_on']:['lootdrop_detail'])]
      .map(event=>({event,page:lootdrop,vid:'reader',props:{}}));
  const allowed = fitting ? {...lootLabels,...fittingLabels} : lootLabels;
  assert.ok(clicks.every(r=>r.page===lootdrop && (r.event==='page_view'||Object.hasOwn(allowed,r.event))));
  assert.ok(clicks.every(r=>r.vid && !Object.keys(r.props).length));
  const pv = fitting ? 2 : port ? 3 : 1; // 浏览器实测依次打开掉落、套装、掉落。
  assert.equal(clicks.filter(r=>r.event==='page_view').length,pv,'查询、切档、详情及试穿不可重复计浏览');
  await replay(clicks);
  const stored = await db.query('SELECT event,page,props FROM analytics_events ORDER BY id');
  assert.deepEqual(stored.rows,clicks.map(({event,page,props})=>({event,page,props})));
  const info=page.getByRole('region',{name:title+'统计'});
  const companion=page.getByRole('region',{name:other+'统计'});
  for(const filter of ['all','index',lootdrop]){
    await query(filter);
    assert.match(await (fitting?companion:info).innerText(),new RegExp(pv+' PV.*1 UV'));
    assert.doesNotMatch(await (fitting?info:companion).innerText(),/PV|UV/);
    if(!fitting) assert.ok((await companion.locator('dd').allTextContents()).every(n=>n==='0'));
    const values=new Map(await info.locator('dl > div').evaluateAll(nodes=>nodes.map(n=>[n.querySelector('dt').textContent,n.querySelector('dd').textContent])));
    assert.equal(values.size,Object.keys(labels).length);
    for(const [event,label] of Object.entries(labels)){
      const total=clicks.filter(r=>r.event===event).length;
      assert.ok(total>0,'缺少操作 '+event);
      assert.equal(values.get(label),String(total),label);
      const row=top.locator('tr:has(span[title="'+event+'"])');
      assert.equal(await row.locator('td').last().innerText(),String(total),event);
    }
  }
  for(const width of [1366,1920,390]){
    await page.setViewportSize({width,height:900});
    assert.ok(await info.evaluate(el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth && (innerWidth<420||el.scrollHeight<=el.clientHeight)),width+'px');
  }
  await page.setViewportSize({width:1440,height:900});
  const screenshot = fitting ? process.env.WB_LOOT_D1_SCREEN : process.env.WB_LOOT_SCREEN;
  if (screenshot) await info.screenshot({path:screenshot});
  for (const filter of [home,shop,'data','index:collection']){
    await query(filter);
    assert.equal(await info.count(),0);
  }
  const count = clicks.filter(r=>Object.hasOwn(labels,r.event)).length;
  t.diagnostic(title+' '+(port?'浏览器记录':'合成请求')+'，'+Object.keys(labels).length+' 类操作共 '+count+' 次，'+pv+' PV、1 UV，接收、写入、页面筛选、统计面板及事件榜一致');
}

test('首页、职业攻略、蓝帖、商栈、日历、徽章、幻化和掉落经 SQL 33、70、69、74 到网站管理，兼容本人筛选和超管、预览排除',
  {skip:!process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行内存数据库和浏览器验证'},async t=>{
  const {PGlite} = require(process.env.WB_PGLITE_PATH);
  const db = new PGlite();
  t.after(()=>db.close());
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
    CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid primary key,created_at timestamptz,email_confirmed_at timestamptz,
      deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz,raw_app_meta_data jsonb);
    CREATE TABLE portal_campaign_versions(campaign_id uuid,revision integer,slot integer,name text);`);
  for (const sql of ['33_task054_analytics_events','70_req216_trial_invite_traffic','69_req216_registration_counts']) {
    await db.exec(read('sql/'+sql+'.sql'));
  }
  for (const row of await sample()) {
    await db.query(`INSERT INTO analytics_events(event,page,uid,vid,ip_h,ref_dom,props) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [row.event,row.page,row.uid,row.vid,row.ip_h,row.ref_dom,JSON.stringify(row.props)]);
  }
  await db.exec("INSERT INTO analytics_events(ts,event,page,vid) VALUES(now()-interval '8 days','shop_save','index:trading-post','earlier')");
  const localSummary = async (method,url,headers,raw,done)=>{
    assert.equal(url,'/rest/v1/rpc/analytics_overview_registrations');
    const q = JSON.parse(raw);
    const result = await db.query('SELECT public.analytics_overview_registrations($1,$2,$3,$4,$5,$6) AS value',
      [q.p_start,q.p_end,q.p_grain,q.p_page,q.p_exclude_uid,q.p_current_vid]);
    done({statusCode:200,body:JSON.stringify(result.rows[0].value)});
  };
  let api = routes(localSummary);
  const summary = '/api/analytics/summary';
  assert.equal((await api(summary,{})).status,401);
  assert.equal((await api(summary,{},'Bearer member')).status,403);
  const galleryPort=process.env.WB_COLLECTION_SEASONS_PORT||process.env.WB_COLLECTION_PORT;
  const browser = await require('playwright').chromium.launch({channel:'chrome',headless:true,
    args:galleryPort||process.env.WB_LOOT_D1_PORT?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]});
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
    const [reply]=await Promise.all([page.waitForResponse(r=>r.url().endsWith(summary)),page.locator('#anxQueryBtn').click()]);
    assert.equal(reply.status(),200,'analytics query '+filter);
    await page.waitForFunction(()=>!anxState.loading);
  };
  await panel.waitFor();
  assert.equal(await page.getByLabel('排除我的访问').isChecked(),true);
  assert.match(await page.locator('#anxApplied').innerText(),/已排除本人/);
  assert.match(await page.locator('#anxBody > .anx-count-note').first().innerText(),/原始 4 次浏览，已排除本人 1 次，保留 3 次/);
  assert.equal(await rows(),16);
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
  assert.equal(await rows(),14);
  await checkActions(shop,1);
  assert.equal(await count('详情'),'1');
  await page.locator('#anxExcludeSelf').uncheck();
  await query(shop);
  assert.equal(await count('详情'),'2');
  assert.match(await panel.innerText(),/3 PV.*2 UV/);
  assert.equal(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
  await query('index:decor');
  assert.equal(await panel.count(),0);
  async function replay(live) {
    api=routes(localSummary); // independent test visitors with fresh in-memory rate counters
    await db.exec('TRUNCATE analytics_events');
    // 大型回放跨多个独立访客批次，每批沿用生产上限。
    const captured=[];
    for(let i=0;i<live.length;i+=50)captured.push(...await collect(live.slice(i,i+50)));
    assert.equal(captured.length,live.length);
    for (const row of captured) {
      await db.query('INSERT INTO analytics_events(event,page,uid,vid,props) VALUES($1,$2,$3,$4,$5)',
        [row.event,row.page,row.uid,row.vid,JSON.stringify(row.props)]);
    }
    return captured;
  }
  {
    const actions=await require('./shop-stage-clicks.cjs')(browser);
    const saved=await replay(actions.map(r=>({...r,props:{title:'discard',month:'discard',id:1}})));
    assert.ok(saved.every(r=>!Object.keys(r.props).length));
    for(const [filter,title] of [[shop,'商栈'],['index:shop-admin','商栈监测']]){
      await query(filter);
      const section=page.getByRole('region',{name:title+'统计',exact:true});
      await section.waitFor();
      for(const key of new Set(actions.map(r=>r.event))){
        const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
        const n=actions.filter(r=>r.page===filter&&r.event===key).length;
        const value=section.locator('dt[title="'+label+'"] + dd');
        assert.deepEqual(await value.allTextContents(),n?[String(n)]:[],key);
      }
    }
    t.diagnostic('商栈阶段、往期与后台异常恢复 8 项行为，浏览器 → 接收 → 隔离库 → 分页签中文统计。');
  }
  {
    await replay(noticeActions.map(row=>({...row,vid:'reader',props:{title:'discard',id:1}})));
    for (const [filter,title] of [[home,'管家更新'],['index:update-admin','公告管理']]) {
      await query(filter);
      const section=page.getByRole('region',{name:title+'统计',exact:true});
      await section.waitFor();
      for(const row of noticeActions){
        const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],row.event);
        const count=section.locator('dt[title="'+label+'"] + dd');
        assert.deepEqual(await count.allTextContents(),row.page===filter?['1']:[],row.event);
      }
    }
    t.diagnostic('首页提醒与后台展示范围 6 个合成事件分别通过接收、隔离库与中文看板。');
  }
  // 两组隔离浏览器请求仅第一组含首页 PV，第二组单独记录卡片切服与来源点击。
  const file = process.env.WB_REQ210_EVENTS;
  const cardFile = process.env.WB_REQ210_CARD_EVENTS;
  const panelClicks = file ? JSON.parse(fs.readFileSync(file,'utf8')) : [
    {event:'page_view',page:home,vid:'reader',props:{}},
    ...tokenPanelEvents.map(([event],i)=>({event,page:home,vid:'reader',props:{
      market:i?'wow_classic':'wow_mainline',hours:i===2?24:6}}))
  ];
  const cardClicks = cardFile ? JSON.parse(fs.readFileSync(cardFile,'utf8')) : [
    {event:'wow_token_card_market',page:home,vid:'reader',props:{market:'wow_classic'}},
    {event:'wow_token_source',page:home,vid:'reader',props:{market:'wow_classic',source:'official'}},
    {event:'wow_token_source',page:home,vid:'reader',props:{market:'wow_mainline',source:'wowdata'}}
  ];
  assert.equal(cardClicks.length,3);
  assert.ok(cardClicks.every(row=>row.page===home && tokenCardEvents.some(([event])=>row.event===event)));
  const liveToken = [...panelClicks,...cardClicks];
  const tokenEvents = [...tokenPanelEvents,...tokenCardEvents];
  const expected = file ? [1,4,5,1,2] : [1,1,1,1,2];
  assert.equal(liveToken.length,1+expected.reduce((a,b)=>a+b));
  await replay(liveToken);
  const stored = await db.query('SELECT event,page,props FROM analytics_events ORDER BY id');
  assert.deepEqual(stored.rows,liveToken.map(({event,page,props})=>({event,page,props})));
  for (const filter of ['all','index',home]) {
    await query(filter);
    assert.deepEqual((await page.locator('#anxBody .anx-card-num').allTextContents()).slice(0,2),['1','1']);
    for (const [i,[event,label]] of tokenEvents.entries()) {
      const row = top.locator('tr:has(span[title="'+event+'"])');
      assert.deepEqual(await row.locator('td').allTextContents(),[label,String(expected[i])],event);
    }
  }
  await query(shop);
  assert.equal(await top.locator('span[title^=wow_token_]').count(),0);
  const sampleKind = filename => filename ? '浏览器记录' : '合成请求';
  t.diagnostic('时光徽章面板'+sampleKind(file)+'、卡片及来源'+sampleKind(cardFile)+
    '，展开、面板切服、切时段、卡片切服、来源点击 '+expected.join('/')+'，首页 1 PV、1 UV');
  if(process.env.WB_HOME_CARDS_PORT) {
    const root='http://127.0.0.1:'+process.env.WB_HOME_CARDS_PORT;
    const visitor=await browser.newPage();
    await visitor.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==root || url.pathname==='/api/track')return route.abort();
      if(url.pathname==='/api/portal/home')return route.fulfill({json:{modules:['drops','ranks'],banners:[]}});
      if(url.pathname.startsWith('/api/cn-leaderboards/'))return route.fulfill({status:503});
      return route.continue();
    });
    const rows=[];
    await visitor.exposeFunction('__wbTrackTestSink',row=>rows.push(row));
    await visitor.goto(root+'/#/home');
    await visitor.click('[data-home-module=drops]');
    await visitor.waitForSelector('#dpx-sources');
    await visitor.click('[data-ia-tab=home]');
    await visitor.click('[data-home-module=ranks]');
    await visitor.waitForSelector('#page-rankings.active');
    await visitor.route(root+'/library/collection/',route=>route.fulfill({contentType:'text/html',body:'<title>图鉴</title>'}));
    await visitor.click('[data-ia-tab=home]');
    await visitor.click('#iaLibraryLink');
    await visitor.waitForURL(root+'/library/collection/');
    await visitor.close();
    const expectedCards=[['home_drops_click','点击首页副本掉落卡'],['home_rankings_click','点击首页排行榜卡'],['library_entry','从顶栏打开资料库']];
    const cards=rows.filter(r=>expectedCards.some(([event])=>event===r.event));
    assert.deepEqual(cards.map(r=>r.event),expectedCards.map(([event])=>event));
    assert.ok(!rows.some(r=>r.event==='tab_click' && ['rankings','lootdrop'].includes(r.props?.key)));
    assert.deepEqual(await collect(cards.map(row=>({...row,page:'index:collection'}))),[]);
    const captured=await replay(cards.map(row=>({...row,props:{extra:'discard'}})));
    assert.ok(captured.every(row=>row.page===home&&!Object.keys(row.props).length));
    await query('index');
    for(const [event,label] of expectedCards) {
      assert.deepEqual(await top.locator('tr:has(span[title="'+event+'"])').locator('td').allTextContents(),[label,'1']);
    }
    t.diagnostic('首页副本掉落、排行榜和顶栏资料库浏览器点击各 1 次，未混计页签。接收、隔离数据库和中文事件榜回读一致。');
  }
  if (process.env.WB_TRADING_POST_ROOT) {
    const live=await require('./shop-clicks.cjs')(browser);
    const captured=await replay(live);
    assert.ok(captured.filter(r=>calendar.includes(r.event)||r.event==='shop_body').every(r=>!Object.keys(r.props).length));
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
  await db.exec(read('sql/74_req216_analytics_exclusions.sql'));
  {
    const clicks=await require('./navigation-clicks.cjs')(browser);
    await replay(clicks.map(r=>({...r,props:{...r.props,secret:'discard'}})));
    const nav=page.getByRole('region',{name:'导航 TAB 排行'});
    await query(home);
    assert.match(await nav.innerText(),/按点击发生页统计，目标数据暂不可用/);
    await db.exec(read('sql/82_bug214_navigation_targets.sql'));
    await query(home);
    assert.deepEqual(await nav.locator('.anx-bar-label').allTextContents(),['一级·个人生涯','一级·公会大厅']);
    assert.deepEqual(await nav.locator('.anx-bar-num').allTextContents(),['1 次 · 1 人','1 次 · 1 人']);
    await query('all');
    const destinations=['一级·公会大厅','一级·首页','一级·个人生涯','二级·我的角色','二级·档案总览','一级·家宅房屋','二级·方案单'];
    assert.deepEqual((await nav.locator('.anx-bar-label').allTextContents()).sort(),destinations.sort());
    if(process.env.WB_NAV_SCREEN) await nav.screenshot({path:process.env.WB_NAV_SCREEN});
    t.diagnostic('BUG-214 · Chrome 7 次导航实点 → 接收 → 隔离库 → 全部及首页来源筛选，一级、二级同名键分开显示');
  }
  await checkLibraryNavigation(t,{browser,replay,query,top});
  {
    const live=await require('./calendar-clicks.cjs')(browser);
    await replay(live);
    const stored=await db.query('SELECT event,page,props FROM analytics_events ORDER BY id');
    assert.deepEqual(stored.rows,live.map(({event,page,props})=>({event,page,props})));
    const panel=page.getByRole('region',{name:'活动日历统计',exact:true});
    for(const scope of ['all','index',home]){
      await query(scope);
      assert.equal(await panel.locator('dd').count(),calendar.length+seasonEvents.length);
      assert.deepEqual((await page.locator('#anxBody .anx-card-num').allTextContents()).slice(0,2),['1','1']);
      for(const key of [...calendar,...seasonEvents]){
        const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
        const expected=key==='calendar_open'?'2':'1';
        assert.equal(await panel.locator('dt[title="'+label+'"] + dd').innerText(),expected,key);
        assert.deepEqual(await top.locator('tr:has(span[title="'+key+'"]) td').allTextContents(),[label,expected],key);
      }
    }
    for(const width of [1366,390]){
      await page.setViewportSize({width,height:900});
      assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && (innerWidth<420 || el.scrollHeight<=el.clientHeight+1)),width+'px');
    }
    await page.setViewportSize({width:1440,height:900});
    if(process.env.WB_CALENDAR_STATS_SCREEN)await panel.screenshot({path:process.env.WB_CALENDAR_STATS_SCREEN});
    await query(shop);
    assert.equal(await panel.count(),0);
    assert.equal(await top.locator('span[title^=calendar_]').count(),0);
    t.diagnostic('日历实点共 8 次，打开 2 次，切月份、横幅、日历内入口、来源、返回、冲分规划各 1 次。隔离库、全部、主站、首页看板一致，首页 1 PV、1 UV。');
  }
  {
    const searchPanel=page.getByRole('region',{name:'规划器跨服搜角色统计',exact:true});
    const sample=[...searchActions,'keystone_search','keystone_search','keystone_pick','keystone_search_page'];
    const captured=await replay(sample.map(event=>({event,page:'index:rankings',vid:'reader',
      props:{name:'discard',realm:'discard',cls:'战士',offset:30,total:2}})));
    assert.ok(captured.every(row=>Object.keys(row.props).length===0));
    for(const scope of ['index:rankings','index','all']){
      await query(scope);
      await searchPanel.waitFor();
      assert.equal(await searchPanel.locator('dd').count(),searchActions.length);
      for(const key of searchActions){
        const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
        const count=String(sample.filter(e=>e===key).length);
        assert.equal(await searchPanel.locator('dt[title="'+label+'"] + dd').innerText(),count,key);
        assert.deepEqual(await top.locator('tr:has(span[title="'+key+'"]) td').allTextContents(),[label,count],key);
      }
    }
    await query(home);
    assert.equal(await searchPanel.count(),0);
    t.diagnostic('跨服搜索 '+searchActions.length+' 项合成事件经接收与隔离库核对，排行榜、主站、全部和首页筛选正确。');
  }
  if (process.env.WB_PLAN_PORT) {
    const actions=await require('./planner-clicks.cjs')(browser,process.env.WB_PLAN_PORT);
    const wrong=actions.map(e=>({...e,page:e.page===home?'index:rankings':home}));
    for(let i=0;i<wrong.length;i+=50)assert.deepEqual(await collect(wrong.slice(i,i+50)),[]);
    const received=await replay(actions.map(row=>({...row,props:{url:'discard',realm:'discard',letter:'A',score:111}})));
    assert.ok(received.every(row=>Object.keys(row.props).length===0));
    const planPanel=page.getByRole('region',{name:/^(大秘境目标分数规划器|规划器角色查询|规划器跨服搜角色)统计$/});
    for (const [owner,title,prefix] of [
      ['index:rankings','大秘境目标分数规划器','keystone_'],
      ['index:decor','家宅图鉴新收录','decor_recent_'],
      ['index:collection','幻化图鉴新收录','collection_recent_']
    ]) {
      await query(owner);
      const section=prefix==='keystone_'?planPanel:page.getByRole('region',{name:title+'统计',exact:true});
      await section.first().waitFor();
      const keys=[...new Set(actions.filter(e=>e.event.startsWith(prefix)).map(e=>e.event))];
      assert.equal(await section.locator('dd').count(),keys.length);
      for (const key of keys) {
        const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
        assert.equal(await section.locator('dt[title="'+label+'"] + dd').innerText(),
          String(actions.filter(e=>e.event===key).length));
      }
    }
    await query(home);
    assert.equal(await page.locator('section[aria-label$="新收录统计"]').count(),0);
    const homePanel=page.getByRole('region',{name:'首页常用工具统计',exact:true});
    await homePanel.waitFor();
    assert.equal(await planPanel.count(),0);
    for(const key of shortcuts){
      const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
      assert.equal(await homePanel.locator('dt[title="'+label+'"] + dd').innerText(),String(actions.filter(e=>e.event===key).length));
    }
    await query('all');
    await planPanel.first().waitFor();
    assert.equal(await planPanel.count(),3);
    for(const key of [...shortcuts,...plannerActions]){
      const label=await page.evaluate(k=>ANX_EVENT_LABEL[k],key);
      const expected=actions.filter(e=>e.event===key).length;
      assert.ok(expected,key+' 未在浏览器中触发');
      assert.equal(await planPanel.locator('dt[title="'+label+'"] + dd').innerText(),String(expected),key);
    }
    if(process.env.WB_PLANNER_STATS_SCREEN){
      const shot=process.env.WB_PLANNER_STATS_SCREEN;
      await planPanel.first().screenshot({path:shot});
      await planPanel.nth(1).screenshot({path:shot.replace(/\.png$/, '-profile.png')});
      await planPanel.nth(2).screenshot({path:shot.replace(/\.png$/, '-search.png')});
    }
    for(const width of [1366,1920,390]){
      await page.setViewportSize({width,height:900});
      const overflow=await planPanel.evaluateAll(nodes=>nodes.map(el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
      for(const [x,y] of overflow)assert.ok(x<=1&&(width<420||y<=1),width+'px 规划器统计溢出 '+JSON.stringify(overflow));
    }
    await page.setViewportSize({width:1440,height:900});
    t.diagnostic('新收录和目标分数规划器 '+new Set(actions.map(e=>e.event)).size+' 项浏览器操作已通过接收、隔离库与中文看板。');
  }
  {
    const names=['decor_profession_filter','decor_recipe_view','decor_recipe_expand','decor_recipe_failed'];
    const fixture=process.env.WB_DECOR_RECIPE_RESULT;
    const log=fixture ? JSON.parse(fs.readFileSync(fixture,'utf8')).events.filter(row=>names.includes(row.event)) :
      names.concat(names[0]).map(event=>({page:'index:decor',event}));
    assert.ok(names.every(name=>log.some(row=>row.event===name)));
    assert.ok(log.every(row=>row.page==='index:decor'));
    assert.deepEqual(await collect(names.map(event=>({event,page:'index:home'}))),[]);
    const captured=await replay(log.map(({event,page})=>({event,page,vid:'reader',props:{item:123,profession:'discard'}})));
    assert.deepEqual(captured.map(r=>[r.event,r.props]),log.map(r=>[r.event,{}]));
    const panel=page.getByRole('region',{name:'家具制作材料统计',exact:true});
    await query('index:decor');
    assert.deepEqual(await panel.locator('dd').allTextContents(),names.map(name=>String(log.filter(r=>r.event===name).length)));
    await query('index:home');
    assert.equal(await panel.count(),0);
    t.diagnostic((fixture?'浏览器':'合成')+' 家具制作材料接收、数据库和看板核对 '+log.length+' 次。');
  }
  // 回放本机 3D 验收日志，仅传动作和页面。默认用固定计数验证同一接收分支。
  {
    const names=['ready','play','pause','trigger','failed'].map(k=>'decor_fx_'+k);
    const fixture=process.env.WB_DECOR_FX_RESULT;
    const log=fixture ? JSON.parse(fs.readFileSync(fixture,'utf8')).events.filter(row=>names.includes(row.event)) :
      names.concat(names[2]).map(event=>({page:'index:decor',event}));
    assert.ok(names.every(name=>log.some(row=>row.event===name)));
    assert.ok(log.every(row=>row.page==='index:decor'));
    assert.deepEqual(await collect(names.map(event=>({event,page:'index:home'}))),[]);
    const captured=await replay(log.map(({event,page})=>({event,page,vid:'reader',props:{id:31705,q:'discard'}})));
    assert.deepEqual(captured.map(r=>[r.event,r.props]),log.map(r=>[r.event,{}]));
    const fxPanel=page.getByRole('region',{name:'家宅图鉴特效统计',exact:true});
    await query('index:decor');
    assert.deepEqual(await fxPanel.locator('dd').allTextContents(),names.map(name=>String(log.filter(r=>r.event===name).length)));
    await query('index:home');
    assert.equal(await fxPanel.count(),0);
    t.diagnostic('图鉴特效接收、数据库和看板核对 '+log.length+' 次。');
  }
  {
    const signups=await require('../guides/registration-return.cjs')(browser);
    const captured=await replay(signups);
    assert.deepEqual(captured.map(r=>[r.event,r.props]),Array.from({length:4},()=>['user_register',{}]));
    await query('all');
    const row=top.locator('tr:has(span[title="user_register"])');
    assert.deepEqual(await row.locator('td').allTextContents(),['注册账号','4']);
  }
  await require('./guide-analytics.cjs')({t,read,registered,termActions,page,db,query,replay,collect,top});
  await require('./article-share-analytics.cjs')({t,read,articlePages,articleEvents,page,db,query,replay,top});
  {
    const port=process.env.WB_NEWS_FILTER_PORT;
    const news=port ? await require('./news-filter-clicks.cjs')(browser,'http://127.0.0.1:'+port) : eventRows(newsActions);
    const filename=process.env.WB_REQ242_EVENTS;
    const supplied=filename ? JSON.parse(fs.readFileSync(filename,'utf8'))
      .filter(r=>!layoutActions.includes(r.event)&&(homeTools.includes(r.event)||termActions.includes(r.event))) : [];
    // Reproduce these four actions in a browser even when replaying an older analytics fixture.
    const layout=await require('./home-modules-sync.cjs')(browser);
    assert.deepEqual(layout.map(r=>r.event).sort(),layoutActions.slice().sort());
    assert.ok(layout.every(r=>r.page===home&&Object.keys(r.props).length===0));
    supplied.push(...layout);
    const toolsPort=process.env.WB_HOME_TOOLS_PORT;
    if(toolsPort) supplied.push(...await require('./home-tools-clicks.cjs')(browser,'http://127.0.0.1:'+toolsPort));
    const missing=eventRows(filename ? shortcuts : [...homeTools,...termActions])
      .filter(r=>!supplied.some(s=>s.page===r.page&&s.event===r.event));
    for(const [file,keys] of [[process.env.WB_REQ200_EVENTS,termFilters],[process.env.WB_REQ200_LINK_EVENTS,termLinks]]){
      if(!file){missing.push(...eventRows(keys));continue;}
      const clicked=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).filter(r=>keys.includes(r.event));
      assert.deepEqual([...new Set(clicked.map(r=>r.event))].sort(),keys.slice().sort(),file);
      for(const {event,page,props={}} of clicked){
        assert.equal(page,terms,event);
        assert.deepEqual(props,{},event);
        supplied.push({page,event,props,vid:'reader'});
      }
      t.diagnostic('隔离浏览器词条记录 '+keys.map(k=>k+' '+clicked.filter(row=>row.event===k).length).join('，'));
    }
    const actions=[...news,...supplied,...missing];
    assert.deepEqual([...new Set(news.map(row=>row.event))].sort(),newsActions.slice().sort());
    assert.ok(actions.every(r=>pagesFor(r.event).includes(r.page)&&!Object.keys(r.props).length));
    const captured=await replay(actions);
    const stored=await db.query('SELECT event,page,props FROM analytics_events ORDER BY id');
    assert.deepEqual(stored.rows,captured.map(({event,page,props})=>({event,page,props})));
    const labels=vm.runInNewContext(read('js/analyticsBreakdown.js')+'\nANX_EVENT_LABEL');
    const events=[...newsActions,...homeTools,...termActions,...termPageOnly];
    assert.deepEqual([...new Set(actions.map(r=>r.event))].sort(),events.slice().sort());
    for(const event of events)assert.match(labels[event]||'',/[\u4e00-\u9fff]/,event);
    for(const filter of [home,archive,terms,'index','all']){
      await query(filter);
      const shown=await top.locator('tr:has(span[title])').evaluateAll(rows=>rows.map(row=>[
        row.querySelector('span[title]').title,...Array.from(row.cells,cell=>cell.innerText)]));
      const global=['index','all'].includes(filter);
      const expected=events.filter(event=>global||pagesFor(event).includes(filter)).map(event=>[event,labels[event],
        String(actions.filter(r=>r.event===event&&(global||r.page===filter)).length)]);
      assert.deepEqual(shown.sort(),expected.filter(row=>row[2]!=='0').sort(),filter);
      const cards=page.locator('section:is([aria-label="首页常用工具统计"],[aria-label="官方蓝帖筛选统计"],[aria-label="技能与套装词条统计"])');
      const details=await cards.locator('dt[title]').evaluateAll(nodes=>nodes.map(n=>[n.title,n.nextElementSibling.innerText]));
      assert.deepEqual(details.sort(),expected.map(([,label,n])=>[label,n]).sort(),filter+' 专项看板');
      if(filter===terms||global){
        const termsPanel=page.getByRole('region',{name:'技能与套装词条统计',exact:true});
        assert.equal(await termsPanel.locator('dt').count(),termActions.length+termPageOnly.length);
        assert.ok(await termsPanel.evaluate(el=>el.scrollHeight<=el.clientHeight+1),filter+' 桌面词条卡片显示完整');
      }
      if(filter==='all'){
        for(const width of [1366,390]){
          await page.setViewportSize({width,height:900});
          assert.ok(await cards.evaluateAll(list=>list.length===3&&list.every(el=>el.scrollWidth<=el.clientWidth+1)),width+'px');
          if(width===1366){
            const tools=page.getByRole('region',{name:'首页常用工具统计',exact:true});
            assert.ok(await tools.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'桌面工具统计和口径应完整可见');
            if(process.env.WB_HOME_TOOLS_STATS_SCREEN)await tools.screenshot({path:process.env.WB_HOME_TOOLS_STATS_SCREEN});
          }
        }
        await page.setViewportSize({width:1440,height:900});
      }
    }
    t.diagnostic('蓝帖 '+news.length+' 次'+(port?'浏览器操作':'合成请求')+'，首页工具和词条 '+supplied.length+
      ' 次浏览器记录、'+missing.length+' 次合成请求。'+events.length+' 类事件经接收、隔离库、按页筛选与中文事件榜回读。');
  }
  {
    const libraryEvents=[];
    const live=galleryPort ? await require('./collection-clicks.cjs')(browser,libraryEvents)
      : ['page_view',...collectionEvents,'collection_error','collection_try','page_view'].map(event=>({
        event,page:event==='collection_entry'?home:'index:collection',vid:'reader',props:{}}));
    if(galleryPort){
      const actions=['library_drops','library_sets','library_shop','library_entry'];
      assert.deepEqual(libraryEvents.map(row=>row.event),actions);
      assert.deepEqual(await collect(libraryEvents.map(row=>({...row,page:row.event==='library_entry'?'index:collection':home}))),[]);
      const clicks=await replay(libraryEvents);
      assert.ok(clicks.every(r=>r.page===(r.event==='library_entry'?home:'index:collection')&&!Object.keys(r.props).length));
      await query('index');
      for(const action of actions){
        const cells=await top.locator('tr:has(span[title="'+action+'"])').locator('td').allTextContents();
        assert.match(cells[0],/资料库/);
        assert.equal(cells[1],'1');
      }
      t.diagnostic('资料库一级入口与三个栏目互跳经浏览器、接收、隔离数据库、中文事件榜各一次。');
    }
    const captured=await replay(live);
    assert.ok(captured.every(row=>!Object.keys(row.props).length));
    const [info,looks,illusions]=collectionTitles.map(title=>page.getByRole('region',{name:title+'统计'}));
    const value=(label,card=info)=>card.locator('dl > div').filter({hasText:label}).locator('dd').innerText();
    await query('all');
    assert.equal(await value('入口点击'),'1');
    await page.getByText('生成带渠道标记的链接').click();
    await page.locator('[data-share-path]').selectOption('/library/collection/');
    assert.equal(await page.locator('[data-share-url]').inputValue(),'https://wow.ddctl.com/library/collection/?utm_source=qq');
    await query(home);
    assert.equal(await looks.count()+await illusions.count(),0);
    assert.equal(await info.locator('dd').count(),1);
    assert.equal(await value('入口点击'),'1');
    await query('index:collection');
    assert.match(await info.innerText(),/2 PV.*1 UV/);
    assert.equal(await panel.count(),0);
    assert.ok(!await info.getByText('入口点击').count());
    for(const [label,n,card] of [['切换幻象',1,illusions],['实装幻象',1,illusions],['试衣间试穿',2,looks],
      ['保存搭配',1,looks],['复制分享',1,looks],['应用分享',1,looks],['预览失败',2,info],['调整每页数量',1,info],['返回首页',1,info]]){
      assert.equal(await value(label,card),String(n),label);
    }
    for(const width of [1366,1920,390]){
      await page.setViewportSize({width,height:900});
      for(const card of [info,looks,illusions])assert.ok(await card.evaluate(el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth &&
        (innerWidth<420 || el.scrollHeight<=el.clientHeight)),width+'px '+await card.getAttribute('aria-label'));
    }
    await page.setViewportSize({width:1440,height:900});
    for (const event of new Set(live.filter(r=>r.page==='index:collection').map(r=>r.event))){
      const row=top.locator('tr:has(span[title="'+event+'"])');
      const expected=String(live.filter(r=>r.event===event).length);
      assert.equal(await row.locator('td').last().innerText(),expected,event);
      if(event!=='page_view'){
        const label=await row.locator('span').innerText();
        const values=page.locator('dt[title="'+label+'"] + dd');
        assert.deepEqual(await values.allTextContents(),[expected],event);
      }
    }
    if(process.env.WB_COLLECTION_SCREEN) await info.screenshot({path:process.env.WB_COLLECTION_SCREEN});
    await query(shop);
    assert.equal(await info.count()+await looks.count()+await illusions.count(),0);
    t.diagnostic('幻化图鉴'+sampleKind(galleryPort)+' '+captured.length+' 条请求通过接收、数据库、看板回读，2 PV、1 UV');
  }
  await checkLootdrop(t,{browser,page,db,replay,query,top});
  await checkLootdrop(t,{browser,page,db,replay,query,top},true);
  if(process.env.WB_HISTORY_PORT){
    const live=await require('./history-clicks.cjs')(browser,process.env.WB_HISTORY_PORT);
    assert.equal(live.filter(r=>r.event==='page_view').length,4);
    assert(live.every(r=>!Object.keys(r.props).length));
    await replay(live);
    const panel=page.getByRole('region',{name:'赛季与套装统计'});
    for(const scope of ['all','index',lootdrop]){
      await query(scope);
      const snapshot=new Map(await panel.locator('dl > div').evaluateAll(rows=>rows.map(r=>[r.querySelector('dt').textContent,r.querySelector('dd').textContent])));
      for(const [k,label] of Object.entries(seasonLabels)){
        const n=live.filter(r=>r.event===k).length;
        assert.equal(n,1,k);
        assert.equal(snapshot.get(label),String(n),label);
      }
    }
    t.diagnostic('九季现场操作 15 类，4 PV，按接收、隔离数据库与三种看板范围对账');
  }
  await db.exec('TRUNCATE analytics_events');
  const second = crypto.randomUUID();
  await db.query(`INSERT INTO auth.users(id,created_at,email_confirmed_at,raw_app_meta_data)
    SELECT id,'2026-12-18 11:00+08','2026-12-18 11:02+08','{"role":"superadmin"}'
    FROM unnest(ARRAY[$1,$2]::uuid[]) id`,[admin,second]);
  await db.query(`INSERT INTO analytics_events(ts,event,page,uid,vid) VALUES
    ('2026-12-18 20:00+08','page_view','index:collection',$1,'admin1'),
    ('2026-12-18 20:05+08','page_view','index:collection',null,'preview'),
    ('2026-12-19 01:00+08','page_view','index:collection',$1,'admin1'),
    ('2026-12-19 02:00+08','page_view','index:collection',$2,'admin2'),
    ('2026-12-19 03:00+08','page_view','index:collection',null,'admin2'),
    ('2026-12-19 04:00+08','page_view','index:collection',null,'player')`,[admin,second]);
  await page.getByRole('button',{name:'自定义',exact:true}).click();
  await page.locator('#anxStart').fill('2026-12-17');
  await page.locator('#anxEnd').fill('2026-12-19');
  await query('index:collection');
  const toggle=page.getByLabel('排除超管访问');
  const caption=page.locator('#anxApplied');
  const basis=page.locator('#anxBody > .anx-count-note').first();
  const metrics=()=>page.locator('#anxBody .anx-card-num').allTextContents();
  assert.equal(await toggle.isChecked(),false);
  assert.match(await caption.innerText(),/含超管/);
  assert.match(await basis.innerText(),/共 6 次浏览.*预览 2 次.*保留 4 次/);
  assert.deepEqual((await metrics()).slice(0,2),['4','4']);
  const flip=async selected=>{
    await Promise.all([page.waitForResponse(r=>r.url().endsWith(summary)),toggle.setChecked(selected)]);
    await page.waitForFunction(()=>!anxState.loading);
  };
  await flip(true);
  assert.match(await caption.innerText(),/主站·幻化图鉴.*已排除超管/);
  assert.match(await basis.innerText(),/共 6 次浏览.*预览 2 次.*超管 3 次.*保留 1 次/);
  assert.deepEqual((await metrics()).slice(0,2),['1','1']);
  assert.deepEqual((await metrics()).slice(-2),['2','2']);
  const applied=await caption.innerText(), counts=await basis.innerText();
  await page.route('**/api/analytics/summary',r=>r.fulfill({status:503,json:{error:'稍后重试'}}),{times:1});
  await flip(false);
  assert.match(await page.locator('#anxPending').innerText(),/保留上次结果/);
  assert.equal(await caption.innerText(),applied);
  assert.equal(await basis.innerText(),counts);
  let release;
  const wait = new Promise(resolve=>{release=resolve;});
  await page.route('**/api/analytics/summary',async r=>{await wait;await r.fallback();},{times:1});
  await Promise.all([page.waitForRequest(r=>r.url().endsWith(summary)),page.getByRole('button',{name:'重试',exact:true}).click()]);
  assert.equal(await toggle.isDisabled(),true);
  assert.equal(await basis.innerText(),counts);
  assert.match(await page.locator('#anxPending').innerText(),/查询中/);
  release();
  await page.waitForFunction(()=>!anxState.loading);
  assert.match(await basis.innerText(),/保留 4 次/);
  assert.deepEqual((await metrics()).slice(-2),['2','2']);
  await query('index:decor');
  assert.match(await basis.innerText(),/共 0 次浏览.*预览 0 次.*保留 0 次/);
  assert.match(await page.locator('#anxBody').innerText(),/暂无访问数据/);
  const big=await page.evaluate(()=>anxState.data);
  big.excluded_preview_pv=123456789;
  big.excluded_pv=234567890;
  big.exclude_self=big.exclude_admins=true;
  await page.route('**/api/analytics/summary',r=>r.fulfill({json:big}),{times:1});
  await flip(true);
  assert.match(await basis.innerText(),/共 358024679 次浏览/);
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:900});
    for(const el of [basis,page.locator('#anxFilterHint'),caption]){
      assert.ok(await el.evaluate(node=>node.offsetWidth>0 && node.scrollWidth<=node.clientWidth),width+'px');
    }
  }
  t.diagnostic('SQL 74 浏览器回读 6 PV，预览 2、超管 3、保留 1。取消后保留 4，注册 2 不变。');
  assert.deepEqual(errors,[]);
});
