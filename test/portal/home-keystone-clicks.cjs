'use strict';
// Chrome on loopback only. The operator endpoint is always replaced with an in-memory transport.
// WB_PLAN_CHECK_HOME=1 additionally checks the actual preview default before any operator edit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = process.env.WB_PLAN_SHOTS;
const storage = 'wb:home:tools:v1';

module.exports = async (browser, port) => {
  const origin = 'http://127.0.0.1:' + Number(port);
  const p = await browser.newPage({viewport:{width:1366,height:920}});
  p.setDefaultTimeout(8000);
  const errors=[], clicks=[], writes=[], views=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('__wbTrackTestSink',e=>{
    if (e.event==='home_keystone_view') views.push(e);
    if (/^home_(keystone_click|rankings_click|tools_(?:keystone_)?click)$/.test(e.event)) clicks.push(e);
  });
  let state={revision:1,items:[],modules:['review','drops','keystone','collection','fonts','token','ranks']};
  await p.route('**/*', r=>{
    const u=new URL(r.request().url());
    if (u.origin!==origin || u.pathname==='/api/track') {
      errors.push(u.pathname);
      return r.abort();
    }
    if (u.pathname==='/api/portal/home' && (writes.length || !process.env.WB_PLAN_CHECK_HOME))
      return r.fulfill({json:{modules:state.modules,banners:[]}});
    if (u.pathname==='/api/portal/admin/state') return r.fulfill({json:state});
    if (u.pathname==='/api/portal/admin/command') {
      const fields=r.request().postDataJSON();
      writes.push(fields);
      if(fields.action!=='modules'||fields.expectedRevision!==state.revision)
        return r.fulfill({status:409,json:{error:'revision mismatch'}});
      state={...state,revision:state.revision+1,modules:fields.modules};
      return r.fulfill({json:state});
    }
    if (r.request().method()!=='GET') return r.abort();
    return r.continue();
  });
  const home=async()=>{
    await p.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#page-home.active #homeModules:not([hidden])');
  };
  const cards=()=>p.locator('#homeModules [data-home-module]:not([hidden])').evaluateAll(nodes=>nodes.map(n=>n.dataset.homeModule));
  const plan='#homeModules [data-home-module="keystone"]';
  const save='.wb-tools [data-save]';
  const shot=async name=>{if(out)await p.screenshot({path:path.join(out,name+'.png')});};
  try{
    // Start below half visibility, then interrupt the timer and re-enter the viewport.
    await p.setViewportSize({width:1366,height:150});
    await home();
    assert.deepEqual(await cards(),state.modules);
    assert.equal(await p.locator(plan).getAttribute('href'),'/#/rankings/keystone/plan');
    await p.waitForTimeout(1150);
    assert.equal(views.length,0,'滚动区外的卡片不能曝光');
    await p.setViewportSize({width:1366,height:920});
    await p.waitForTimeout(500);
    await p.setViewportSize({width:1366,height:150});
    await p.waitForTimeout(750);
    assert.equal(views.length,0,'未连续展示满一秒');
    await p.setViewportSize({width:1366,height:920});
    await p.waitForTimeout(1250);
    assert.equal(views.length,1,'首次有效曝光');
    await p.evaluate(()=>{
      window.PortalHome.syncAccess();
      window.PortalHome.pageChanged();
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(new Event('pageshow'));
    });
    await p.waitForTimeout(1150);
    assert.equal(views.length,1,'同页重排或标签恢复不能重复');
    assert.equal(await p.locator(plan+' img').evaluate(img=>img.complete && img.naturalWidth>0),true);
    for (const width of [1366,1220,1050,1024]) {
      await p.setViewportSize({width,height:920});
      assert(await p.locator(plan).evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().bottom<innerHeight));
      assert(await p.locator(plan+' .home-entry-title').evaluate(el=>el.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))+2));
      assert(await p.locator(plan+' .home-entry-desc').evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().bottom<=el.parentElement.getBoundingClientRect().bottom));
      await shot('plan-home-'+width);
    }
    await p.click(plan+' .home-entry-title');
    await p.waitForSelector('#mpWorkspace');
    assert.equal(new URL(p.url()).hash,'#/rankings/keystone/plan');
    await p.getByText('首页',{exact:true}).first().click();
    await p.waitForSelector(plan);
    await p.waitForTimeout(1250);
    assert.equal(views.length,2,'重新进入首页可再次曝光');
    await p.click('#homeModules [data-home-module="ranks"]');
    await p.waitForSelector('#page-rankings.active');
    assert.equal(new URL(p.url()).pathname,'/rankings');
    await home();
    const mine=['ranks','drops'];
    await p.evaluate(([key,tools])=>localStorage.setItem(key,JSON.stringify(tools)),[storage,mine]);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForSelector('#homeModules:not([hidden])');
    assert.deepEqual(await cards(),mine);
    const before=views.length;
    await p.waitForTimeout(1150);
    assert.equal(views.length,before,'隐藏卡片不得曝光');
    for(const e of views){assert.equal(e.page,'index:home');assert.deepEqual(e.props,{});}
    await p.click('#wbAll');
    await p.click('.wb-tools [data-tool="keystone"]');
    await p.waitForSelector('#mpWorkspace');
    assert.equal(new URL(p.url()).hash,'#/rankings/keystone/plan');
    await home();
    await p.click('#wbArrange');
    await p.check('#wbt-keystone');
    await p.click('.wb-tools [aria-label="上移目标分数规划器"]');
    await p.click(save);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForSelector('#homeModules:not([hidden])');
    assert.deepEqual(await cards(),['ranks','keystone','drops']);
    await p.click('#wbArrange');
    await p.click('.wb-tools [data-default]');
    await p.click(save);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),storage),null);
    assert.deepEqual(await cards(),state.modules);
    assert.deepEqual(clicks.map(e=>e.event),['home_keystone_click','home_rankings_click','home_tools_click','home_tools_keystone_click']);
    for(const click of clicks) {assert.equal(click.page,'index:home');assert.deepEqual(click.props,{});}
    // Make a local-only admin fixture; run the real UI, cloudCrud, API writer and readback.
    await p.evaluate(async()=>{
      window.CloudSync.getCachedUser=()=>({id:'test-actor'});
      window.CloudSync.getAccessToken=async()=>'loopback';
      window.MasterData.isSuperadmin=()=>true;
      document.querySelector('#page-home').classList.remove('active');
      document.querySelector('#page-site-admin').classList.add('active');
      await window.PortalAdmin.mount('modules');
    });
    const choice='.pa-modules input[value="keystone"]';
    await p.waitForSelector(choice);
    assert(await p.isChecked(choice));
    await p.uncheck(choice);
    await p.click('.pa-modules button[type="submit"]');
    await p.waitForSelector('.pa-notice:text("首页功能卡已保存")');
    assert(!await p.isChecked(choice));
    await p.check(choice);
    await p.selectOption('.pa-modules select','keystone');
    await p.click('.pa-modules button[type="submit"]');
    await p.waitForSelector('.pa-notice:text("首页功能卡已保存")');
    assert.equal(writes.length,2);
    assert.deepEqual(writes[0].modules,['review','drops','collection','fonts','token','ranks']);
    assert.deepEqual(writes[1].modules,['keystone',...writes[0].modules]);
    assert.equal(await p.inputValue('.pa-modules select'),'keystone');
    await shot('plan-admin');
    await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForSelector('#homeModules:not([hidden])');
    assert.deepEqual(await cards(),writes[1].modules);
    assert.deepEqual(errors,[]);
    return clicks;
  } finally {await p.close();}
};
if(require.main===module)(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {
    const clicks=await module.exports(browser,process.env.WB_PLAN_PORT||55997);
    console.log('PASS',clicks.map(e=>e.event).join(', '));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
