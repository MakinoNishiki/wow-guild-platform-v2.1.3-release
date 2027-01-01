'use strict';
// REQ-259. Keep only app.js pending while the real homepage and CSS load locally.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const origin='http://127.0.0.1:56310';

module.exports=async function earlyCalendar(browser){
  const context=await browser.newContext({viewport:{width:1366,height:820},serviceWorkers:'block'});
  let release;
  const app=new Promise(resolve=>{release=resolve;});
  try {
    const page=await context.newPage(), errors=[];
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.events=[];
      window.__wbTrackTestSink=e=>window.events.push(e);
    });
    await context.route('**/*',async route=>{
      const req=route.request(), {origin:host,pathname:p}=new URL(req.url());
      if(p==='/api/track')errors.push('telemetry escaped the test sink');
      if(host!==origin || req.method()!=='GET')return route.abort();
      if(p==='/js/app.js')await app;
      if(p==='/api/portal/home')return route.fulfill({json:{modules:['drops','keystone'],banners:[]}});
      if(p.startsWith('/api/'))return route.fulfill({json:{}});
      const file=path.resolve(root,p.slice(1)||'index.html');
      if(file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico|webp)$/.test(file) && fs.existsSync(file))return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    await page.goto(origin+'/#/home',{waitUntil:'commit'});
    const banner=page.locator('#calendarSeason'), modal=page.locator('#calendarSeasonModal');
    const close=modal.locator('.modal-close'), panel=page.locator('#calendarPanel');
    const events=()=>page.evaluate(()=>window.events.filter(e=>e.event.startsWith('calendar_')).map(e=>[e.page,e.event]));
    const focused=locator=>locator.evaluate(e=>document.activeElement===e);
    const open=async trigger=>{
      await trigger.click();
      await modal.locator('[role="dialog"]').waitFor();
      assert.ok(await focused(close),'close button must receive focus');
      assert.ok(await modal.locator('.hc-release strong').innerText(),'version information is rendered');
    };
    const closed=async trigger=>{
      await modal.waitFor({state:'hidden'});
      assert.ok(await focused(trigger),'restore focus after dismissal');
    };
    await page.waitForFunction(()=>Array.from(document.styleSheets).some(s=>s.href && new URL(s.href).pathname==='/css/main.css' && !s.disabled && matchMedia(s.media.mediaText||'all').matches));
    assert.equal(await page.evaluate(()=>typeof window.openModal),'undefined');
    await open(banner);
    await page.keyboard.press('Escape');
    await closed(banner);
    await open(banner);
    await close.click();
    await closed(banner);
    await open(banner);
    await page.locator('#calendarSeasonBack').click();
    await panel.waitFor();
    const link=page.locator('#calendarSeasonLink');
    await closed(link);
    await open(link);
    assert.ok(await panel.isHidden());
    const expected=['season_banner','season_banner','season_banner','open','season_back','season_panel']
      .map(event=>['index:home','calendar_'+event]);
    assert.deepEqual(await events(),expected);
    assert.equal(await page.evaluate(()=>typeof window.openModal),'undefined');

    // Carry the same dialog and its current focus into the application modal stack.
    const original=await modal.elementHandle();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await focused(page.locator('#calendarSeasonBack')));
    release();
    await page.waitForLoadState('load');
    assert.ok(await original.evaluate(e=>e===document.getElementById('calendarSeasonModal') && e.classList.contains('show')));
    assert.ok(await focused(page.locator('#calendarSeasonBack')));
    assert.deepEqual(await page.evaluate(()=>modalStack),['calendarSeasonModal']);
    assert.deepEqual(await events(),expected,'takeover must not replay events');
    await page.keyboard.press('Escape');
    await closed(page.locator('#calendarToggle'));
    assert.deepEqual(await page.evaluate(()=>modalStack),[]);
    await open(banner);
    await close.click();
    await closed(banner);
    assert.deepEqual(await events(),[...expected,['index:home','calendar_season_banner']]);
    assert.deepEqual(errors,[]);
    console.log('PASS early calendar: banner, Escape, close, return to panel, reopen, adoption, focus and event counts');
  } finally {release();await context.close();}
};
if(require.main===module)(async()=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {await module.exports(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
