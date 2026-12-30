'use strict';
// Run on an isolated loopback server. All character traffic is intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out=process.env.WB_PLAN_SHOTS;
module.exports=async (browser, port)=>{
  const origin='http://127.0.0.1:'+Number(port);
  const p=await browser.newPage({viewport:{width:1366,height:920},timezoneId:'America/Los_Angeles'});
  const errors=[], events=[], profileURLs=[];
  p.setDefaultTimeout(12000);
  const shot=async name=>{if(out)await p.screenshot({path:path.join(out,name+'.png'),fullPage:true})};
  p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('__wbTrackTestSink',e=>{
    if (/^(?:keystone_|home_(?:tools_)?keystone_(?:view|click)|(?:decor|collection)_recent_)/.test(e.event)) events.push(e);
  });
  const api='/api/mythic-planner/';
  let realmsFail=true;
  let profileFails=false,overviewFails=true;
  await p.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if (url.origin!==origin || url.pathname==='/api/track') {
      errors.push(url.pathname); return r.abort();
    }
    // 预览服务有自己的统计转发器。只加载仓库原版客户端，让上报进入本测试的内存接收器。
    if (url.pathname==='/js/track.js') return r.fulfill({path:path.resolve(__dirname,'../../js/track.js')});
    if (url.pathname==='/api/resources/catalog'&&new URL(p.url()).pathname==='/housing-decor') {
      // 规划器的隔离服务不挂载完整家具库。用已登记批次中的一条记录验证新收录事件。
      return r.fulfill({json:{managed:true,id:'local-test',objects:[],bindings:[],
        entries:[{kind:'decor',key:'15254',data:{name:'隔离统计样本',record_id:15254,entry_type:1}}]}});
    }
    if (url.pathname==='/api/cn-leaderboards/realms') {
      if (realmsFail) return r.fulfill({status:503,json:{error:'测试断网'}});
      return r.fulfill({json:{readAt:Date.now(),data:{realms:[
        {name:'艾萨拉',slug:'azshara'},{name:'仅供本机验证（测试）',slug:'example-realm'}
      ]}}});
    }
    if (url.pathname===api+'search') {
      const {name,cls,offset=0}=r.request().postDataJSON();
      assert.equal(r.request().method(),'POST');
      assert.equal(url.search,'');
      if(name==='搜索失败')return r.fulfill({status:503,json:{error:'跨服搜索测试断网'}});
      const people=name==='隔离测试'?Array.from({length:31},(_,i)=>({
        name,slug:i?'test-'+i:'example-realm',realm:i?'回放服'+i:'仅供本机验证（测试）',
        source:'board',cls:i?'法师':'战士'
      })):[];
      const matches=people.filter(row=>!cls||row.cls===cls);
      return r.fulfill({json:{rows:matches.slice(offset,offset+30),total:matches.length,
        classes:[...new Set(people.map(row=>row.cls))],offset,limit:30,players:100,servers:31,
        boardsDone:8,boardsTotal:8,complete:true,asOf:Date.now()}});
    }
    if (url.pathname===api+'profile') {
      const form=r.request().postDataJSON();
      profileURLs.push(decodeURIComponent(form.url));
      if (form.url.includes('worldsoul'))
        assert.equal(decodeURIComponent(form.url),'https://wow.blizzard.cn/worldsoul/armory/#/example-realm/隔离测试');
      assert.equal(r.request().method(),'POST');
      if (profileFails) return r.fulfill({status:404,json:{error:'没有匹配的公开角色。'}});
      return r.fulfill({json:{season:'season-mn-2',name:'隔离测试',realm:'仅供本机验证',region:'cn',
        href:'https://raiderio.com/characters/cn/'+(form.url.includes('worldsoul')?'example-realm':'test')+'/隔离测试',ranks:{world:19,region:7,realm:1},score:640,
        updatedAt:'2026-12-29T15:15:00Z',runs:[{id:588,level:10,score:320},{id:586,level:10,score:320}]}});
    }
    if (url.pathname===api+'overview' && overviewFails) return r.fulfill({status:503,json:{error:'暂时无法读取赛季。'}});
    if (url.pathname===api+'overview') {
      // 仅在回环页面提供两个确定的分位样本，不要求上游当日数据可用。
      const response=await r.fetch();
      const json=await response.json();
      Object.assign(json.regions.find(row=>row.region==='cn'),{one:{score:3500.25},tenth:{score:4000.5},cutoff:4000.49});
      return r.fulfill({json});
    }
    return r.continue();
  });
  try {
    await p.goto(origin+'/#/rankings/keystone',{waitUntil:'domcontentloaded'});
    await p.click('#rbKeys a[href$="/plan"]');
    await p.waitForSelector('#mpRetry');
    assert(await p.locator('#mpWorkspace').isHidden());
    overviewFails=false;
    await p.click('#mpRetry');
    await p.waitForSelector('#mpRows tr');
    await p.click('#rbKeys a[href$="/plan"]'); // 已激活不再记一次
    assert.equal(await p.locator('#mpRows tr').count(),8);
    assert.equal(await p.locator('#mpRegions .mp-region').count(),6);
    assert(await p.locator('#mpRegions .mp-cut').last().isDisabled());
    assert.match(await p.innerText('#mpSteady'),/8 趟 · 最高 \+10/);
    assert.match(await p.innerText('#mpFast'),/7 趟 · 最高 \+12/);
    assert.equal(await p.locator('#mpRows img').count(),8);
    await p.waitForFunction(()=>[...document.querySelectorAll('#mpRows img')].every(img=>img.naturalWidth>0));
    await shot('manual-plan');
    assert.match(await p.getAttribute('#mpArmory','href'),/wow\.blizzard\.cn\/worldsoul\/armory/);
    await p.evaluate(()=>document.querySelector('#mpArmory').addEventListener('click',e=>e.preventDefault(),{once:true}));
    await p.click('#mpArmory');
    await p.selectOption('#mpSeason','season-mn-1');
    await p.waitForSelector('#mpRows tr:has-text("艾杰斯亚学院")');
    assert.match(await p.innerText('#mpHeading'),/历史/);
    assert.match(await p.innerText('#mpRegions'),/快照/);
    await p.fill('#mpTarget','3800');
    await p.selectOption('#mpSeason','season-mn-2');
    await p.waitForSelector('#mpRows tr:has-text("毒牙祭坛")');
    assert.equal(await p.inputValue('#mpTarget'),'2500');
    await p.click('#mpFast');
    assert.match(await p.innerText('#mpRows'),/暂缓/);
    await p.selectOption('#mpMargin','10');
    assert.match(await p.innerText('#mpRows'),/27:00/);
    await p.selectOption('#mpMargin','0');
    await p.selectOption('#mpCap','5');
    assert.match(await p.innerText('#mpNote'),/无法达标/);
    await p.selectOption('#mpCap','');
    await p.fill('#mpTarget','-1');
    assert(await p.locator('#mpPlan').isHidden());
    await p.click('#mpRegions .mp-cut:enabled');
    assert.equal(+await p.inputValue('#mpTarget'),+await p.locator('#mpRegions .mp-cut:enabled').first().innerText());
    for (const [pct,score] of [['one',3500.25],['tenth',4000.5]]) {
      await p.click('#mpRegions [data-region="cn"] [data-pct="'+pct+'"]');
      assert.equal(+await p.inputValue('#mpTarget'),score);
    }
    await p.fill('#mpTarget','2500');
    await p.click('#mpEdit');
    const fields=p.locator('#mpFields input');
    await fields.nth(0).fill('10');
    assert.equal(await fields.nth(1).inputValue(),'320');
    await fields.nth(1).fill('450');
    await p.click('#mpManual .mp-go');
    assert.match(await p.innerText('#mpInvalid'),/不匹配/);
    await fields.nth(1).fill('323.5');
    await p.click('#mpManual .mp-go');
    assert.match(await p.innerText('#mpSummary'),/323.5/);
    await p.click('#mpSteady');
    const sample='https://wow.blizzard.cn/character/#/test/隔离测试';
    await p.click('#mpLoad');
    await p.waitForSelector('#mpNotice:not(:empty)');
    assert(!events.some(e=>['keystone_submit','keystone_request_error'].includes(e.event)));
    await p.fill('#mpUrl',sample);await p.click('#mpLoad');
    await p.waitForSelector('#mpActor a');
    assert.match(await p.innerText('#mpActor'),/全球 #19.*国服 #7.*本服 #1/);
    assert.match(await p.innerText('#mpActor'),/12\/29 23:15/);
    assert.match(await p.innerText('#mpSummary'),/1860/);
    await p.click('#mpByName');
    await p.waitForSelector('#mpRealmRetry');
    realmsFail=false;
    await p.click('#mpRealmRetry');
    await p.waitForSelector('#mpRealmRetry',{state:'hidden'});
    const realm=p.locator('#mpRealm[role="combobox"][data-ready="true"]');
    const lookups=profileURLs.length;
    await realm.click();
    await p.waitForSelector('#mpRealmPicker');
    await p.click('#mpRealmPicker [data-mp-letter="J"]');
    await p.click('#mpRealmPicker [data-mp-realm="example-realm"]');
    assert.equal(await realm.inputValue(),'仅供本机验证（测试）');
    assert(await p.locator('#mpRealmPicker').isHidden());
    assert.equal(profileURLs.length,lookups,'选服本身不发起角色查询');
    await p.fill('#mpCharacter','隔离测试');
    await p.press('#mpCharacter','Enter');
    await p.locator('#mpActor a').filter({hasText:/隔离测试.*仅供本机验证（测试）/}).waitFor();
    assert.equal(await p.inputValue('#mpCharacter'),'');
    assert.match(await p.innerText('#mpSummary'),/1860/);
    await p.click('#mpByUrl');
    await p.click('#mpRecent > summary');
    assert.equal(await p.locator('#mpRecentList .mp-recall').count(),2);
    await p.locator('#mpRecentList .mp-recall').first().click();
    await p.waitForSelector('#mpLoad:enabled');
    await p.click('#mpRecent > summary');
    await p.locator('#mpRecentList .mp-forget').first().click();
    assert.equal(await p.locator('#mpRecentList .mp-recall').count(),1);
    await p.click('#mpClearRecent');
    assert.equal(events.filter(e=>e.event==='keystone_forget_all').length,0);
    await p.click('#mpClearConfirm');
    assert.equal(await p.locator('#mpRecentList .mp-recall').count(),0);
    await p.click('#mpRecent > summary');
    const previous=await p.innerText('#mpRows');
    profileFails=true;
    await p.fill('#mpUrl',sample);await p.click('#mpLoad');
    await p.getByText(/没有匹配的公开角色/).waitFor();
    assert.equal(await p.innerText('#mpRows'),previous);
    await p.fill('#mpTarget','540');await p.click('#mpOptions .mp-go');
    assert.match(await p.innerText('#mpNote'),/无需重打/);
    await p.click('#mpActor button');
    await p.click('#rbKeys a[href$="/keystone"]');
    assert(await p.locator('#rbPlanner').isHidden());
    await p.goBack();
    await p.waitForSelector('#mpRows tr');
    assert.equal(await p.inputValue('#mpTarget'),'540');
    await p.setViewportSize({width:390,height:844});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.setViewportSize({width:1366,height:920});
    for(const [key,url,card] of [['decor','/housing-decor','.dh-card'],['collection','/library/collection/','.tile']]){
      await p.goto(origin+url,{waitUntil:'domcontentloaded'});
      const button=p.locator('.wb-recent');
      await button.waitFor();
      await p.waitForTimeout(300);
      await p.screenshot({path:out?path.join(out,key+'-entry.png'):undefined});
      await button.click();
      await p.locator(card).first().click();
      if(key==='decor') await p.click('.dh-modal-overlay.show .dh-modal-close');
      else await p.locator('.tile').first().waitFor(); // 桌面详情和列表同屏。
      await button.click();
      await p.waitForSelector('.wb-recent[aria-pressed=false]');
      await p.waitForTimeout(250);
      for(const suffix of ['view','open','item','back'])
        assert.equal(events.filter(e=>e.event===key+'_recent_'+suffix).length,1,key+' '+suffix);
    }
    await p.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('[data-home-module="keystone"]:visible');
    await p.waitForTimeout(1350);
    assert.equal(events.filter(e=>e.event==='home_keystone_view').length,1);
    await p.click('[data-home-module="keystone"]:visible');
    await p.waitForSelector('#mpRows tr');
    await p.getByText('首页',{exact:true}).first().click();
    await p.getByText('全部工具').first().click();
    await p.click('[data-tool="keystone"]');
    await p.waitForSelector('#mpRows tr');
    for(const key of ['home_keystone_click','home_tools_keystone_click','keystone_armory','keystone_by_name','keystone_by_url','keystone_name_success','keystone_realms_error','keystone_realms_retry',
      'keystone_tab','keystone_request_error','keystone_one','keystone_tenth','keystone_recent','keystone_forget','keystone_forget_all',
      'keystone_realm_open','keystone_realm_letter','keystone_realm_pick'])
      assert.equal(events.filter(e=>e.event===key).length,1,key);
    for(const [key,count] of [['keystone_submit',4],['keystone_profile',3],['keystone_error',2],['keystone_target',3]])
      assert.equal(events.filter(e=>e.event===key).length,count,key);
    // 先等防抖搜索的空结果，再查失败与有候选两条路径。读取失败也应保留选中次数。
    const beforeSearch=events.length;
    const seen=key=>events.slice(beforeSearch).filter(e=>e.event==='keystone_'+key).length;
    const waitForEvent=async key=>{
      for(let i=0;i<80&&!seen(key);i++)await p.waitForTimeout(50);
      assert.equal(seen(key),1,key);
    };
    await p.click('#mpByName');
    await p.fill('#mpCharacter','空白测试');
    await waitForEvent('search_empty');
    assert.equal(seen('search'),1);
    const source=p.locator('#mpCoverage a');
    assert.equal(await source.evaluate(el=>new URL(el.href).origin),'https://raider.io');
    await source.evaluate(el=>el.addEventListener('click',e=>e.preventDefault(),{once:true}));
    await source.click();
    await waitForEvent('search_source');
    await p.locator('#mpOfficialSearch').evaluate(el=>el.addEventListener('click',e=>e.preventDefault(),{once:true}));
    await p.click('#mpOfficialSearch');
    await p.fill('#mpCharacter','搜索失败');
    await p.click('#mpLoad');
    await waitForEvent('search_error');
    assert.equal(seen('submit'),0);
    await p.fill('#mpCharacter','隔离测试');
    await p.click('#mpLoad');
    await p.waitForSelector('#mpNextPeople:enabled');
    assert(await p.locator('#mpPrevPeople').isDisabled());
    assert.equal(await p.locator('[data-mp-pick]').count(),30);
    await p.locator('#mpPrevPeople').evaluate(button=>button.click());
    await p.click('#mpNextPeople');
    await p.waitForSelector('[data-mp-pick="test-30"]');
    assert(await p.locator('#mpNextPeople').isDisabled());
    assert.equal(await p.locator('[data-mp-pick]').count(),1);
    await waitForEvent('search_page');
    await p.selectOption('#mpClassFilter','战士');
    await p.waitForSelector('[data-mp-pick="example-realm"]');
    await waitForEvent('search_filter');
    assert(await p.locator('#mpNextPeople').isHidden());
    assert.equal(await p.locator('[data-mp-pick]').count(),1);
    await p.locator('[data-mp-pick]').first().click();
    await waitForEvent('request_error');
    assert.equal(profileURLs.at(-1),'https://wow.blizzard.cn/worldsoul/armory/#/example-realm/隔离测试');
    for(const [key,n] of Object.entries({search:2,search_empty:1,search_error:1,search_filter:1,search_page:1,search_source:1,pick:1,armory_search:1,submit:1,profile:0}))
      assert.equal(seen(key),n,key);
    assert.deepEqual(errors,[]);
    assert.equal(new Set(events.map(e=>e.event)).size,48,JSON.stringify(events.map(e=>e.event)));
    for (const e of events) {
      assert.deepEqual(e.props,{});
      assert.equal(e.page,e.event.startsWith('keystone_')?'index:rankings':'index:'+e.event.split('_')[0]);
    }
    return events.map(({page,event})=>({page,event,vid:'reader',props:{}}));
  } finally {await p.close();}
};
if(require.main===module)(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await require('playwright').chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try { const events=await module.exports(browser,process.env.WB_PLAN_PORT||55998);
    console.log('PASS',events.length,'events across',new Set(events.map(e=>e.event)).size,'actions');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
