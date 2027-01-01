'use strict';
// REQ-259. Use the real page while the last scripts and admin styles are still in flight.
// Browser-only fixtures; no server, telemetry, session or external API is needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:56309';

async function check(browser, entry) {
  const page = await browser.newPage({viewport:{width:1366,height:820}});
  page.setDefaultTimeout(6000);
  const errors=[], shop=[];
  page.on('pageerror',e=>errors.push(e.message));
  let release;
  const app = new Promise(resolve=>{release=resolve;});
  await page.addInitScript(() => {
    window.events=[];
    window.__wbTrackTestSink = event => window.events.push(event);
    window.requests=[];
    const original = window.fetch;
    window.fetch = (url,opts) => {
      if (!String(url).startsWith('/api/blue-news/latest')) return original(url,opts);
      window.requests.push(url);
      if(window.stale) {
        window.stale=false;
        return new Promise(resolve=>{window.finishOld=()=>resolve(Response.json({items:[],total:0}));});
      }
      if(window.fail) {
        window.fail=false;
        return Promise.resolve(new Response(null,{status:503}));
      }
      const product=new URL(url,location.origin).searchParams.get('product') || 'forever';
      const items=window.empty?[]:[{title:product,product,date:'2027-01-01',source:'国服',href:'/blue-news/'}];
      return Promise.resolve(Response.json({total:items.length,items}));
    };
    if (location.hash==='#/home') history.replaceState({homeNews:{product:'retail',ptr:true,days:'7'}},'');
  });
  await page.route('**/*',async r=>{
    const {origin:host,pathname:p}=new URL(r.request().url());
    if (host!==origin || r.request().method()!=='GET') return r.abort();
    if (p==='/css/main.css' || p==='/js/app.js' || p==='/css/portal-admin.css') await app;
    if (p.startsWith('/trading-post/data/')) {
      shop.push(p);
      return r.fulfill({json:{stage:'waiting',month:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,7)}});
    }
    if (p==='/api/portal/home') return r.fulfill({json:{modules:['drops','keystone','token'],banners:[]}});
    if (p.startsWith('/api/')) return r.fulfill({json:{}});
    const file=path.resolve(root,p.slice(1)||'index.html');
    if (file.startsWith(root+path.sep) && /\.(?:html|js|css|svg|png|ico|webp)$/.test(file)&&fs.existsSync(file)) {
      return r.fulfill({path:file});
    }
    return r.fulfill({status:404,body:''});
  });
  const requests=()=>page.evaluate(()=>window.requests);
  try {
    await page.goto(origin+entry,{waitUntil:'commit'});
    await page.waitForFunction(()=>!!window.PortalHome && document.querySelector('link[href*="css/main.css?"]'));
    assert.equal(await page.locator('#wbShellStyle').count(),1);
    if(entry!=='/' && entry!=='/#/home') {
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
      assert.deepEqual(await requests(),[],'leave non-home and login callbacks to the router');
      assert.deepEqual(shop,[],'direct links and login must not load the home shelf');
      console.log('PASS',entry,'no early news or shop');
      return;
    }
    const saved=entry==='/#/home';
    const base='/api/blue-news/latest';
    const expected=saved?base+'?stage=ptr&days=7&product=retail':base;
    assert.deepEqual(await requests(),[expected],'read once before the main application is ready');
    const title=page.locator('#homeHeadlines strong');
    await title.waitFor();
    assert.equal(await title.innerText(),saved?'retail':'forever');
    assert.equal(await page.evaluate(()=>typeof window.iaApplyRoute),'undefined');
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/trading-post/data/')));
    assert.equal(shop.length,1);
    const trend=page.locator('#tokenMenu summary');
    await page.waitForSelector('#homeModules [data-home-module=token]');
    assert.ok(await trend.isHidden(),'no empty price menu while the template is loading');
    const startup=[expected];
    assert.equal(await page.evaluate(()=>window.events.filter(r=>r.event.startsWith('news_')).length),0);
    if (saved) {
      await page.selectOption('#homeNewsDays','30');
      await title.waitFor();
      startup.push(base+'?stage=ptr&days=30&product=retail');
    }
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
    release();
    await page.waitForLoadState('load');
    assert.equal(await page.locator('#wbShellStyle').count(),0);
    assert.equal(await page.evaluate(()=>document.querySelector('link[rel=stylesheet]').getAttribute('href').split('?')[0]),'css/main.css');
    assert.equal(shop.length,1,'no duplicate on application takeover');
    await trend.click();
    await page.waitForSelector('#tokenMenu[open] .token-menu-body .home-token');
    await page.keyboard.press('Escape');
    await page.evaluate(()=>window.PortalHome.pageChanged());
    assert.deepEqual(await requests(),startup,'the first route and pageshow keep the latest selection');
    assert.equal(await page.evaluate(()=>window.events.filter(r=>r.event.startsWith('news_')).length),saved?1:0);
    await page.evaluate(()=>window.PortalHome.refresh());
    assert.equal((await requests()).length,startup.length+1,'explicit reload always reads again');
    if (saved) {
      await page.evaluate(()=>{window.stale=true});
      await page.selectOption('#homeNewsDays','3');
      await page.click('#homeNews [data-product=forever]');
      await title.waitFor();
      await page.evaluate(()=>{window.finishOld();return new Promise(resolve=>requestAnimationFrame(()=>resolve()));});
      assert.equal(await title.innerText(),'forever');
      await page.evaluate(()=>{window.empty=true});
      await page.selectOption('#homeNewsDays','1');
      assert.match(await page.innerText('#homeHeadlines'),/暂无蓝帖/);
      await page.evaluate(()=>{window.empty=false;window.fail=true;});
      await page.click('#homeNewsReset');
      await page.click('#homeHeadlines button');
      await title.waitFor();
      const events=await page.evaluate(()=>window.events.filter(r=>r.event.startsWith('news_')).map(r=>[r.page,r.event]));
      assert.deepEqual(events,['days','days','product','days','empty','reset','error','retry'].map(k=>['index:home','news_home_'+k]));
    }
    const before=(await requests()).length;
    await page.evaluate(()=>{
      const home=document.getElementById('page-home');
      home.classList.remove('active'); PortalHome.pageChanged();
      home.classList.add('active'); PortalHome.pageChanged();
    });
    assert.equal((await requests()).length,before+1,'returning from another page refreshes headlines');
    assert.deepEqual(errors,[]);
    console.log('PASS',entry,'early, coalesced, refresh, return',saved?'filters + retry':'');
  } finally { release(); await page.close(); }
}
module.exports=async browser=>{
  for (const path of ['/','/#/home','/#/rankings/keystone/plan','/?auth=login']) await check(browser,path);
};
if(require.main===module)(async()=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {await module.exports(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
