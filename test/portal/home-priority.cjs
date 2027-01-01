'use strict';
// REQ-259. Exercise the public shell and application takeover with real scripts,
// two deliberately stalled responses and no live account, server or telemetry.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const origin = 'http://127.0.0.1:56312';

async function check(browser,earlyTab) {
  const context = await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  let releaseShell, releaseApp;
  const shell = new Promise(resolve=>{releaseShell=resolve;});
  const app = new Promise(resolve=>{releaseApp=resolve;});
  const requests=[], errors=[];
  const count = file => requests.filter(p=>p===file).length;
  const views = () => page.evaluate(()=>window.events.filter(e=>e.event==='page_view').map(e=>e.page));
  const cards = () => page.locator('#homeModules [data-home-module]:visible')
    .evaluateAll(links=>links.map(link=>link.dataset.homeModule));
  try {
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.events=[];
      window.__wbTrackTestSink = event=>window.events.push(event);
      window.readyCount=0;
      document.addEventListener('wb-app-ready',()=>window.readyCount++);
    });
    // Wait for the scanner to reach the end, rather than trusting a fixed
    // delay to expose speculative requests on a slow CI machine.
    const html = fs.readFileSync(path.join(root,'index.html'),'utf8')
      .replace('</body>','<img hidden loading="eager" src="/scanner-end.svg"></body>');
    await context.route('**/*',async route=>{
      const req=route.request(), {origin:host,pathname:p}=new URL(req.url());
      if(host!==origin || req.method()!=='GET' || p==='/api/track'){
        errors.push('unexpected request '+p);
        return route.abort();
      }
      requests.push(p);
      if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(p==='/scanner-end.svg')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
      if(p==='/css/home-shell.css')await shell;
      if(p==='/js/app.js')await app;
      if(p==='/api/portal/home')return route.fulfill({json:{modules:['keystone','drops'],banners:[]}});
      if(p==='/api/supabase-config')return route.fulfill({json:{url:origin,anonKey:'isolated-test'}});
      if(p==='/api/auth-email-config')return route.fulfill({json:{enabled:true}});
      if(p.startsWith('/api/'))return route.fulfill({json:{}});
      const file=path.resolve(root,p.slice(1).replace(/^loot-appearance\//,'design-plans/loot-refresh/'));
      if(file.startsWith(root+path.sep) && /\.(js|css|svg|png|ico|webp)$/.test(file) && fs.existsSync(file)){
        return route.fulfill({path:file});
      }
      if(['script','stylesheet'].includes(req.resourceType()))errors.push('missing '+p);
      return route.fulfill({status:404,body:''});
    });

    await Promise.all([
      page.waitForResponse(origin+'/scanner-end.svg'),
      page.goto(origin+'/#/home',{waitUntil:'commit'})
    ]);
    assert.equal(count('/css/home-shell.css'),1,'the shell must be the pending stylesheet');
    for(const file of ['/css/data-public.css','/js/cloud.js','/js/app.js']){
      assert.equal(count(file),0,'non-home work started before the shell loaded: '+file);
    }

    const applicationRequest=page.waitForRequest(req=>new URL(req.url()).pathname==='/js/app.js');
    releaseShell();
    await Promise.all([
      applicationRequest,
      page.waitForSelector('#homeModules a[data-home-module="keystone"]'),
      page.waitForLoadState('domcontentloaded')
    ]);
    assert.deepEqual(await cards(),['keystone','drops']);
    assert.ok(await page.locator('#wbArrange').isDisabled(),'do not expose a dead dialog button');
    assert.deepEqual(await views(),[],'no premature page view from DOMContentLoaded');
    assert.equal(await page.evaluate(()=>window.readyCount),0);

    if (earlyTab) {
      const house = page.locator('[data-ia-tab="house"]');
      assert.equal(await house.getAttribute('href'),'/housing-decor');
      if (earlyTab==='house') {
        for (const [type,options] of [['click',{modifiers:['Control']}],['auxclick',{button:'middle'}]]) {
          // Observe after the inline handler, then keep the native action inside the test.
          await page.evaluate(type=>document.addEventListener(type,event=>{
            window.nativeAction={type:event.type,href:event.target.closest('a').href,prevented:event.defaultPrevented};
            event.preventDefault();
          },{once:true}),type);
          await house.click(options);
          assert.deepEqual(await page.evaluate(()=>window.nativeAction),{type,href:origin+'/housing-decor',prevented:false});
          assert.equal(page.url(),origin+'/#/home');
        }
      }
      await page.click('[data-ia-tab="'+earlyTab+'"]');
      assert.equal(page.url(),origin+'/#/'+(earlyTab==='house'?'house/decor':earlyTab));
      assert.equal(count('/housing-decor'),0,'ordinary click must not reload the document');
      assert.deepEqual(await views(),[]);
      if (earlyTab==='house') {
        await page.locator('#page-decor.active').waitFor();
        assert.deepEqual(await views(),[],'the public preview must not send a second PV');
      }
      releaseApp();
      if (earlyTab==='house') await page.waitForURL(origin+'/housing-decor');
      const dest={team:'team-guide',personal:'personal',house:'decor'}[earlyTab];
      await page.locator('#page-'+dest+'.active').waitFor();
      assert.equal(page.url(),origin+(earlyTab==='house'?'/housing-decor':'/#/'+earlyTab));
      assert.deepEqual(await views(),['index:'+dest]);
      assert.deepEqual(await page.evaluate(()=>window.events.filter(e=>e.event==='tab_click').map(e=>e.props.key)),[earlyTab]);
      assert.equal(count('/'),1);
      assert.equal(count('/js/app.js'),1);
      assert.deepEqual(errors,[]);
      return;
    }
    await page.evaluate(()=>{window.earlyRouter=window.iaSwitchTab;});
    await page.click('[data-ia-tab="team"]');
    await page.click('.ia-brand');
    assert.equal(page.url(),origin+'/#/home');
    await page.click('[data-ia-tab="personal"]');
    await page.click('[data-ia-tab="home"]');
    assert.equal(page.url(),origin+'/#/home');
    releaseApp();
    await page.waitForSelector('#iaLoginBtn');
    await page.waitForSelector('#wbArrange:enabled');
    assert.ok(await page.evaluate(()=>window.earlyRouter!==window.iaSwitchTab),'real router must take over');
    assert.deepEqual(await views(),['index:home']);
    const modal=page.locator('#wbHomeToolsModal');
    await page.click('#wbArrange');
    await modal.locator('.wbt-order li:nth-child(2) [data-move="-1"]').click();
    await modal.locator('[data-save]').click();
    await modal.waitFor({state:'hidden'});
    assert.deepEqual(await cards(),['drops','keystone']);
    await page.click('[data-ia-tab="team"]');
    await page.locator('#page-team-guide.active').waitFor();
    await page.click('[data-ia-tab="home"]');
    await page.locator('#page-home.active').waitFor();
    assert.deepEqual(await cards(),['drops','keystone']);
    assert.deepEqual(await views(),['index:home','index:team-guide','index:home']);
    assert.deepEqual(await page.evaluate(()=>window.events.filter(e=>['home_tools_edit','home_tools_save']
      .includes(e.event)).map(e=>e.event)),['home_tools_edit','home_tools_save']);

    // The recovery form needs the email initializer. No submission or email.
    await page.click('#iaLoginBtn');
    await page.click('#authForgotPassword');
    await page.locator('#authRecoveryEmail').waitFor();
    await page.click('#authEmailBack');
    await page.locator('#authLoginForm').waitFor();
    assert.equal(await page.evaluate(()=>window.readyCount),1);
    for(const file of ['/css/data-public.css','/js/cloud.js','/js/app.js','/api/auth-email-config']){
      assert.equal(count(file),1,'expected one request for '+file);
    }
    assert.deepEqual(errors,[]);
  } finally {
    releaseShell();
    releaseApp();
    await context.close();
  }
}
module.exports = async function homePriority(browser) {
  for (const tab of [null,'team','personal','house']) await check(browser,tab);
  console.log('PASS homepage priority, single PV, tool order, early and ready tab navigation, native links and login recovery');
};
if(require.main===module)(async()=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {await module.exports(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
