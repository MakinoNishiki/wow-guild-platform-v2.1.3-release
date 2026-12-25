'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// 可额外回放一个或多个隔离浏览器的记录。只取本批动作，所有断言都使用真实接收端和看板。
module.exports = async ({t,read,registered,termActions,page,db,query,replay,collect,top}) => {
  const guides='index:guides', home='index:home', terms='index:terms';
  const entries=['home_guides_entry','home_guides_post','home_guides_write'];
  const scope=new Map([
    ...registered.filter(k=>k.startsWith('guide_')).map(k=>[k,guides]),
    ...entries.map(k=>[k,home]), ['terms_guide',terms]
  ]);
  assert.equal(scope.size,52);
  const retiredHome=[
    ['home_guides_tab','首页切换至职业攻略（历史）'],
    ['home_terms_tab','首页切换至技能与套装（历史）'],
    ['home_terms_entry','从首页进入词条（历史）']
  ];
  const retired=[
    ['recommend','guide_recommend','攻略查看推荐（历史）'],
    ['openRec','guide_open_rec','攻略打开推荐（历史）'],
    ['interest','guide_interest','攻略保存兴趣（历史）']
  ];
  const wrong=[...scope].flatMap(([event,owner])=>[home,guides,terms,'index:blue-news']
    .filter(p=>p!==owner).map(page=>({event,page})));
  wrong.push(...retired.map(([,event])=>({page:guides,event})),
    ...retiredHome.map(([event])=>({page:home,event})),
    {page:guides,event:'guide_unknown'},{page:guides,event:'guide_read',props:{preview:true}},
    {page:guides,event:'library_entry'},{page:guides,event:'guide_search',props:{test:'t54'}});
  for(let i=0;i<wrong.length;i+=50)assert.deepEqual(await collect(wrong.slice(i,i+50)),[]);
  const privateProps={query:'关键词',title:'标题',id:88,body:'正文',url:'https://example.org/'};
  const valid=[...scope,...termActions.map(k=>[k,guides])].map(([event,page])=>({page,event,props:privateProps}));
  for(let i=0;i<valid.length;i+=50){
    const batch=valid.slice(i,i+50), received=await collect(batch);
    assert.deepEqual(received.map(r=>[r.page,r.event,r.props]),batch.map(r=>[r.page,r.event,{}]));
  }
  const files=(process.env.WB_REQ178_EVENTS||'').split(';').filter(Boolean);
  const live=files.flatMap(name=>JSON.parse(fs.readFileSync(name,'utf8').replace(/^\uFEFF/,'')))
    .filter(r=>scope.has(r.event)||r.page===guides);
  if(files.length)assert.ok(live.length,'隔离记录中没有攻略动作');
  for(const r of live){
    assert.equal(r.page,scope.get(r.event)||guides,r.event);
    assert.ok(scope.has(r.event)||termActions.includes(r.event)||r.event==='page_view',r.event);
    assert.deepEqual(r.props||{},{},r.event);
  }
  const labels=vm.runInNewContext(read('js/analyticsBreakdown.js')+'\nANX_EVENT_LABEL');
  const cards=page.locator('section:is([aria-label="职业攻略入口统计"],[aria-label="职业攻略统计"],'+
    '[aria-label="攻略互动统计"],[aria-label="攻略创作统计"],[aria-label="投稿与审核统计"],[aria-label="攻略引用统计"])');
  async function check(rows,filters){
    const captured=await replay(rows);
    assert.deepEqual((await db.query('SELECT event,page,uid,props FROM analytics_events ORDER BY id')).rows,
      rows.map(({event,page,uid})=>({event,page,uid:uid||null,props:{}})));
    for(const filter of filters){
      await query(filter);
      const inScope=p=>['index','all',p].includes(filter);
      const filtered=captured.filter(r=>inScope(r.page));
      const count=k=>String(filtered.filter(r=>r.event===k).length);
      const expected=[...new Set(filtered.map(r=>r.event))].map(k=>[k,labels[k],count(k)]);
      const shown=await top.locator('tr:has(span[title])').evaluateAll(rows=>rows.map(row=>[
        row.querySelector('span[title]').title,...Array.from(row.cells,cell=>cell.innerText)]));
      assert.deepEqual(shown.sort(),expected.sort(),filter+' 事件榜');
      const keys=[...scope].filter(([,p])=>inScope(p)).map(([k])=>k);
      if(filter===guides)keys.push(...termActions);
      const details=await cards.locator('dt[title]').evaluateAll(nodes=>nodes.map(n=>[n.title,n.nextElementSibling.innerText]));
      assert.deepEqual(details.sort(),keys.map(k=>[labels[k],count(k)]).sort(),filter+' 专项看板');
      if(inScope(guides)){
        const views=filtered.filter(r=>r.page===guides&&r.event==='page_view');
        const text=await page.getByRole('region',{name:'职业攻略统计',exact:true}).innerText();
        assert.match(text,new RegExp(views.length+' PV.*'+new Set(views.map(r=>r.uid||r.vid).filter(Boolean)).size+' UV'));
      }
    }
  }
  if(live.length)await check(live,['all',guides]);
  const fixtures=[];
  const window={WBTrack:{event:(event,props)=>fixtures.push({page:guides,event,props:{...props},vid:'reader'})}};
  vm.runInNewContext(read('guides/metrics.js'),{window});
  for(const [key] of retired)window.GuideMetrics.count(key);
  window.GuideMetrics.count('unknown');
  assert.equal(fixtures.length,0);
  for(const key of Object.keys(window.GuideMetrics.events))window.GuideMetrics.count(key);
  assert.equal(fixtures.length,48);
  fixtures.push(...valid.filter(r=>!r.event.startsWith('guide_')).map(r=>({...r,props:{},vid:'reader'})));
  fixtures.push(...['reader','reader','author'].map(vid=>({page:guides,event:'page_view',props:{},vid})));
  await check(fixtures,[home,terms,'index:blue-news','index','all',guides]);
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:900});
    const overflowing=await cards.evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1||
      (innerWidth>1000&&el.scrollHeight>el.clientHeight+1)).map(el=>[el.ariaLabel,el.scrollHeight,el.clientHeight]));
    assert.deepEqual(overflowing,[],width+'px 攻略看板');
  }
  await page.setViewportSize({width:1440,height:900});
  // 模拟停采前已入库的记录，不能通过现行采集端写入。
  for(const [,event] of retired)await db.query(
    'INSERT INTO analytics_events(event,page,vid,props) VALUES($1,$2,$3,$4)',[event,guides,'reader','{}']);
  await query(guides);
  for(const [,event,label] of retired){
    const row=top.locator('tr:has(span[title="'+event+'"])');
    assert.deepEqual(await row.locator('td').allTextContents(),[label,'1'],event);
  }
  assert.doesNotMatch((await cards.allTextContents()).join(''),/推荐|兴趣|个人偏好/);
  for(const [event] of retiredHome)await db.query(
    'INSERT INTO analytics_events(event,page,vid,props) VALUES($1,$2,$3,$4)',[event,home,'reader','{}']);
  await query(home);
  for(const [event,label] of retiredHome){
    const row=top.locator('tr:has(span[title="'+event+'"])');
    assert.deepEqual(await row.locator('td').allTextContents(),[label,'1'],event);
  }
  assert.doesNotMatch((await cards.allTextContents()).join(''),/切到职业攻略|技能与套装|进入词条/);
  t.diagnostic('职业攻略独立回放 '+live.length+' 次浏览器记录（'+new Set(live.map(r=>r.event)).size+
    ' 种）。另验 48 类站内动作、3 个首页入口、词条反查和 7 类引用，核对接收、隔离库、中文榜与分页面板。6 项退役动作停采并保留历史中文名称。');
};
