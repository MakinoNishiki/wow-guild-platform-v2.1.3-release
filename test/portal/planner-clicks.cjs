'use strict';
// Run on an isolated loopback server. All character traffic is intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out=process.env.WB_PLAN_SHOTS;
module.exports=async (browser, port)=>{
  const origin='http://127.0.0.1:'+Number(port);
  const p=await browser.newPage({viewport:{width:1366,height:920},timezoneId:'America/Los_Angeles'});
  const errors=[], events=[];
  p.setDefaultTimeout(12000);
  const shot=async name=>{if(out)await p.screenshot({path:path.join(out,name+'.png'),fullPage:true})};
  p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('__wbTrackTestSink',e=>{
    if (/^(?:keystone_|home_(?:tools_)?keystone_click|(?:decor|collection)_recent_)/.test(e.event)) events.push(e);
  });
  const api='/api/mythic-planner/';
  let realmsFail=true;
  let profileFails=false,overviewFails=true;
  await p.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if (url.origin!==origin || url.pathname==='/api/track') {
      errors.push(url.pathname); return r.abort();
    }
    if (url.pathname==='/api/cn-leaderboards/realms') {
      if (realmsFail) return r.fulfill({status:503,json:{error:'测试断网'}});
      return r.fulfill({json:{readAt:Date.now(),data:{realms:[{name:'仅供本机验证（测试）',slug:'example-realm'}]}}});
    }
    if (url.pathname===api+'profile') {
      const form=r.request().postDataJSON();
      if (form.url.includes('worldsoul'))
        assert.equal(decodeURIComponent(form.url),'https://wow.blizzard.cn/worldsoul/armory/#/example-realm/隔离测试');
      assert.equal(r.request().method(),'POST');
      if (profileFails) return r.fulfill({status:404,json:{error:'没有匹配的公开角色。'}});
      return r.fulfill({json:{season:'season-mn-2',name:'隔离测试',realm:'仅供本机验证',region:'cn',
        href:'https://raiderio.com/',ranks:{world:19,region:7,realm:1},score:640,
        updatedAt:'2026-12-29T15:15:00Z',runs:[{id:588,level:10,score:320},{id:586,level:10,score:320}]}});
    }
    if (url.pathname===api+'overview' && overviewFails) return r.fulfill({status:503,json:{error:'暂时无法读取赛季。'}});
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
    await p.fill('#mpUrl',sample);await p.click('#mpLoad');
    await p.waitForSelector('#mpActor a');
    assert.match(await p.innerText('#mpActor'),/全球 #19.*国服 #7.*本服 #1/);
    assert.match(await p.innerText('#mpActor'),/12\/29 23:15/);
    assert.match(await p.innerText('#mpSummary'),/1860/);
    await p.click('#mpByName');
    await p.waitForSelector('#mpRealmRetry');
    realmsFail=false;
    await p.click('#mpRealmRetry');
    await p.waitForSelector('#mpRealms option',{state:'attached'});
    await p.fill('#mpRealm','仅供本机验证(测试)');
    await p.fill('#mpCharacter','隔离测试');
    await p.press('#mpCharacter','Enter');
    await p.locator('#mpActor a').filter({hasText:'隔离测试 · 仅供本机验证（测试）'}).waitFor();
    assert.equal(await p.inputValue('#mpCharacter'),'');
    assert.match(await p.innerText('#mpSummary'),/1860/);
    await p.click('#mpByUrl');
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
    await p.click('[data-home-module="keystone"]:visible');
    await p.waitForSelector('#mpRows tr');
    await p.getByText('首页',{exact:true}).first().click();
    await p.getByText('全部工具').first().click();
    await p.click('[data-tool="keystone"]');
    await p.waitForSelector('#mpRows tr');
    for(const key of ['home_keystone_click','home_tools_keystone_click','keystone_armory','keystone_by_name','keystone_by_url','keystone_name_success','keystone_realms_error','keystone_realms_retry'])
      assert.equal(events.filter(e=>e.event===key).length,1,key);
    assert.deepEqual(errors,[]);
    assert.equal(new Set(events.map(e=>e.event)).size,28,JSON.stringify(events.map(e=>e.event)));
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
