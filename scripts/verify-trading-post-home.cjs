'use strict';
// REQ-231. Run locally with Playwright and Chrome. Intercept every request, including analytics.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');
const index = fs.readFileSync(path.join(root,'index.html'),'utf8');
const home = index.slice(index.indexOf('<div class="page active" id="page-home">'),index.indexOf('<div class="page" id="page-guild">'));
const styles = index.match(/<link rel="stylesheet" href="css\/(?:main|workspaces|portal-home|trading-post-home)\.css[^>]*>/g);
const scripts = index.match(/<script src="js\/(?:portalHome|tradingPostPicks|tradingPostHome|track)\.js[^>]*><\/script>/g);
const html = '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+styles.join('')+
  '<main class="main-content full" data-page="home" id="mainContent"><div class="content-area">'+home+
  '</div></main>'+scripts.join('')+'</html>';
const current = require('../design-plans/req231-trading-post/data/2026-12.json');
const models = {ids:[249737,284009,248733,248994],posters:[249737,284009,248733,248994],clips:[248733],tryOn:[248733]};
const news = Array.from({length:15},(_,i)=>({href:'/blue-news/'+i,product:'retail',title:'公告 '+i,
  source:'国服',date:'2026-12-15',views:1,comments:2,likes:3}));
const origin = 'http://127.0.0.1:12345';
const center = root=>root.scrollIntoView({block:'center'});

async function run(browser) {
  assert.equal(styles.length,4);
  assert.equal(scripts.length,4);
  const page = await browser.newPage({viewport:{width:1366,height:768}});
  page.setDefaultTimeout(4500);
  const errors=[], events=[];
  await page.exposeFunction('__wbTrackTestSink',row=>events.push(row));
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-15T13:00:00+08:00'));
  let modelError=false;
  await page.route('**/*',route=>{
    const req = route.request(), url = new URL(req.url()), file = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (file === '/') return route.fulfill({contentType:'text/html',body:html});
    if (/^\/(css|js)\/[\w-]+\.(css|js)$/.test(file)) return route.fulfill({path:path.join(root,file)});
    if (file === '/api/track') {
      errors.push('预览不应联网报数');
      return route.fulfill({status:204});
    }
    if (file === '/api/portal/home') return route.fulfill({json:{modules:['trial','fonts','drops','news'],banners:[]}});
    if (file === '/api/blue-news/latest') return route.fulfill({json:{items:news}});
    if (file === '/trading-post/data/2026-12.json') return route.fulfill({json:current});
    if (file === '/trading-post/models.json' && !modelError) return route.fulfill({json:models});
    if (/^\/trading-post\/(?:reward-art\/)?models\/\d+(-lit)?\.jpg$/.test(file)) {
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"/>'});
    }
    return route.fulfill({status:404});
  });
  const shelf = page.locator('#homeReading + #homeTradingPost');
  const visible = () => events.filter(e=>e.event==='shop_visible');
  const headlines = page.locator('#homeModules + #homeNews .headline');
  await page.goto(origin+'/#/home');
  await shelf.locator('.tp-pick').last().waitFor();
  await headlines.nth(14).waitFor();
  assert.equal(await page.locator('#homeModules > :not([hidden])').count(),4);
  assert.equal(await headlines.count(),15);
  assert.equal(await shelf.locator('.tp-pick').count(),3);
  assert.equal(await shelf.locator('.tp-pick strong').nth(1).innerText(),'冰霜女王的寒冰短刀');
  await shelf.evaluate(center);
  await shelf.locator('.tp-piece').first().waitFor();
  assert.equal(await shelf.locator('img[src$="248733-lit.jpg"]').count(),1);
  const setHidden = hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{value,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await setHidden(true);
  await page.waitForTimeout(1100);
  assert.equal(visible().length,0);
  await setHidden(false);
  await page.waitForTimeout(1150);
  assert.equal(visible().length,1);
  assert.deepEqual(visible()[0].props,{});
  const hint = shelf.locator('.tp-hint');
  assert.equal(await hint.textContent(),'部分商品支持 3D 预览和多种族试穿');
  assert.equal(await shelf.locator('a,button').count(),5);
  const links = {all:'',reward:'/249745',pick:'/284016'};
  await page.evaluate(()=>document.addEventListener('click',e=>e.preventDefault()));
  await hint.click();
  assert.ok(!events.some(e=>e.event==='shop_entry'));
  for (const [target,suffix] of Object.entries(links)) {
    const a = shelf.locator('[data-shop-entry="'+target+'"]').first();
    assert.equal(await a.getAttribute('href'),'/library/trading-post/#shop/2026-12'+suffix);
    await a.click();
  }
  for (const width of [390,320,660,1366]) {
    await page.setViewportSize({width,height:768});
    assert.ok(await shelf.evaluate(el => el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth));
    assert.equal(await hint.isVisible(),await shelf.evaluate(el=>el.clientWidth>565));
    assert.ok(await shelf.locator('.tp-all').isVisible());
  }
  await shelf.evaluate(center);
  await page.waitForTimeout(1150);
  assert.equal(visible().length,1);
  assert.deepEqual(events.filter(e=>e.event==='shop_entry').map(e=>e.props),Object.keys(links).map(target=>({target})));
  assert.ok(events.every(e=>e.page==='index:home'));
  const active = on=>page.locator('#page-home').evaluate((el,value)=>el.classList.toggle('active',value),on);
  await active(false);
  await active(true);
  await shelf.evaluate(center);
  await page.waitForTimeout(1150);
  assert.equal(visible().length,2);
  await page.evaluate(()=>{window.WBTrack.event=()=>{throw Error('tracker failed');};});
  await shelf.locator('.tp-reward').click();
  for (const [ids,tryOn,label] of [
    [[248733],[],'部分商品支持 3D 预览'],
    [[],[248733],'部分商品支持多种族试穿'],
    [[],[],null]
  ]) {
    Object.assign(models,{ids,tryOn});
    await page.reload();
    await shelf.locator('.tp-all').waitFor();
    assert.equal(await hint.count(),label ? 1 : 0);
    if (label) assert.equal(await hint.textContent(),label);
  }
  for(let m=1;m<=12;m++){
    const key='2026-'+String(m).padStart(2,'0');
    await page.route(origin+'/trading-post/data/'+key+'.json',r=>r.fulfill({json:{...current,month:key}}));
    await page.clock.setFixedTime(new Date(key+'-15T12:00:00+08:00'));
    await page.reload();
    const time=shelf.locator('time[datetime="'+key+'"]');
    await time.waitFor();
    const season=m<3||m===12?'winter':m<6?'spring':m<9?'summer':'autumn';
    assert((await time.getAttribute('class')).includes('tp-script '+season));
    for(const width of [1366,390,320]){
      await page.setViewportSize({width,height:768});
      const values=await time.evaluate(date=>{
        const title=date.parentElement.querySelector('h2');
        const cy=x=>x.getBoundingClientRect().top+x.offsetHeight/2;
        return [getComputedStyle(date).fontSize,getComputedStyle(title).fontSize,
          Math.abs(cy(title)-cy(date)),date.getBoundingClientRect().right<=innerWidth];
      });
      assert.equal(values[0],values[1]);
      assert(values[2]<1 && values[3],key+' '+width+' '+values);
    }
    await page.setViewportSize({width:1366,height:768});
  }
  modelError=true;
  await page.reload();
  await shelf.locator('.tp-missing').first().waitFor();
  assert.equal(await hint.count(),0);
  assert.ok(await shelf.locator('.tp-all').isVisible());
  await headlines.nth(14).waitFor();
  await page.clock.setFixedTime(new Date('2026-12-31T16:00:01Z'));
  await setHidden(true);
  await setHidden(false);
  await shelf.getByText('查看往期').waitFor();
  assert.equal(await shelf.locator('.tp-pick').count(),0);
  assert.equal(await headlines.count(),15);
  // A slow status request must not block headlines or start duplicate reads after tab changes.
  const status='/trading-post/data/current.json';
  await shelf.getByRole('button',{name:'重试'}).waitFor();
  let calls=0,release;
  const pending=new Promise(resolve=>{release=resolve;});
  const requested=[];
  page.on('request',r=>{if(r.url().startsWith(origin+'/trading-post/'))requested.push(new URL(r.url()).pathname);});
  await page.route(origin+status,async r=>{
    calls++;
    await pending;
    return r.fulfill({json:{stage:'preview',month:'2027-01',startsOn:'2027-01-02',estimated:true,
      previous:'2026-12',art:[286635],rewards:[{id:286635,type:'坐骑',name:'雷霆原始剑龙'}]}});
  });
  const retry=shelf.getByRole('button',{name:'重试'});
  await Promise.all([page.waitForRequest(origin+status),retry.click()]);
  assert.equal(await retry.isDisabled(),true);
  await setHidden(true);
  await setHidden(false);
  assert.equal(await headlines.count(),15);
  release();
  await shelf.locator('.tp-teaser').waitFor();
  await shelf.evaluate(center);
  // Simulated WebP failure falls back to the existing JPEG route.
  await shelf.locator('.tp-teaser .tp-art img[src$="286635.jpg"]').waitFor();
  await setHidden(true);
  await setHidden(false);
  assert.equal(calls,1);
  assert(!requested.some(x=>/2027-01\.json|models\.json|\.glb$/.test(x)));
  assert.equal(await shelf.locator('.tp-previous').getAttribute('href'),'/library/trading-post/#shop/2026-12');
  assert.equal(await shelf.locator('.tp-teaser').getAttribute('href'),'/library/trading-post/#shop/2027-01/286635');
  for(const width of [1366,390,320]){
    await page.setViewportSize({width,height:768});
    assert.ok(await shelf.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: retry, slow status coalesced, image fallback, reward and previous month links, no premature catalog or model download');
  console.log('PASS: 12 seasonal headings, 4 modules, 15 headlines, 3 entry targets, non-clickable capability hint, foreground timing and re-entry, 320/390/660/1366px, tracker failure, missing images/models and Beijing month rollover');
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome'});
  try { await run(browser); } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
