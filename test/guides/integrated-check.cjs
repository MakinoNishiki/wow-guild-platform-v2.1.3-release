'use strict';
// From the project root with Playwright and PGlite available: node test/guides/integrated-check.cjs
// This starts a private disposable fixture, never touching a running author's demo or its event log.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {create}=require('./integrated.cjs');
const {sources}=require('../../lib/terms/index.cjs');

async function exercise(){
  const app=await create({port:0,homePort:0});
  let browser;
  try{
    const base=app.origin;
    const send=(data,origin=base)=>fetch(base+'/__preview/events',{
      method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)
    });
    const sample={event:'guide_post',page:'index:guides',role:'other'};
    assert.equal((await send(sample,'http://localhost:1')).status,403);
    for(const invalid of [{event:'unknown'},{page:'index:home'},{role:'admin'},{role:['other']}]){
      assert.equal((await send({...sample,...invalid})).status,400);
    }
    assert.equal((await send({...sample,props:{foo:'excluded'},vid:'excluded',uid:'excluded'})).status,200);
    const events=async()=>await (await fetch(base+'/__preview/events')).json();
    const [first]=await events();
    assert.deepEqual(Object.keys(first).sort(),['at','event','page','role']);
    assert.equal((await fetch(base+'/api/guides/queue',{headers:{authorization:'Bearer other'}})).status,403);
    assert.equal((await fetch(base+'/api/guides/queue')).status,401);

    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:980}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{
      if(r.url()===base+'/api/track'||(/^https?:/.test(r.url())&&!r.url().startsWith(base+'/')))errors.push(r.url());
    });
    page.setDefaultTimeout(7500);
    const role=async name=>{
      await page.locator('#wbg-preview button[data-role='+name+']').click();
      await page.waitForSelector('#wbg-preview [data-role='+name+'][aria-pressed=true]');
    };
    const stats=async()=>{
      await page.locator('#wbgStats').click();
      await page.locator('#wbgRows').getByText('职业攻略入口统计').waitFor();
      await page.locator('#wbgReport .p-head button').click();
    };
    // Previously selected terms must never hide the guide section after a reload.
    await page.addInitScript(()=>sessionStorage.setItem('wb:home:reading','homeTermsTab'));
    const home=page.getByRole('region',{name:'职业攻略',exact:true});
    const catalog=base+'/api/guides/catalog?offset=0';
    await page.route(catalog,route=>route.fulfill({json:{rows:[]}}),{times:1});
    await page.goto(base+'/#/home');
    await page.evaluate(()=>window.WBGuidePreview.clearEvents());
    await home.getByRole('heading',{name:'职业攻略'}).waitFor();
    assert.equal(await home.locator('[role="tab"],[role="tabpanel"],a[href^="/library/terms/"]').count(),0);
    await home.getByText(/还没有公开攻略/).waitFor();
    await home.locator('[data-guide-entry=write]').waitFor();
    await home.locator('#homeGuideLinks [data-guide-entry=all]').click();
    await page.waitForURL(/\/guides\/#guides$/);
    await page.waitForSelector('#query');
    await page.route(catalog,route=>route.fulfill({status:503}),{times:1});
    await page.goto(base+'/#/home');
    await home.getByText(/暂时无法读取最新攻略/).waitFor();
    await home.locator('#homeGuideLinks [data-guide-entry=all]').waitFor();
    await home.locator('[data-guide-entry=write]').click();
    await page.waitForURL(/\/guides\/#editor$/);
    await page.waitForSelector('main [contenteditable=true]');
    await page.goto(base+'/#/home');
    await page.locator('#wbHomeGuides a[href^="/guides/#post/"]').first().click();
    await page.waitForSelector('#like');
    const target=page.url();
    await role('guest');
    await page.locator('#like').click();
    await page.waitForSelector('#wbg-preview [data-role=other][aria-pressed=true]');
    await page.waitForSelector('#like[aria-pressed=false]');
    assert.equal(page.url(),target);
    await page.locator('#like').click();
    await page.waitForSelector('#like[aria-pressed=true]');
    await page.reload();
    await page.waitForSelector('#like[aria-pressed=true]');
    await page.locator('#like').click();
    await page.waitForSelector('#like[aria-pressed=false]');
    await role('staff');
    await page.locator('a.admin').click();
    await page.getByText('待审阅',{exact:true}).first().waitFor();
    await role('author');
    assert.match(page.url(),/#drafts$/);
    await stats();
    await page.goto(base+'/library/terms/spell/49184/');
    await page.waitForSelector('.wt-guides a');
    await page.locator('.wt-guides a').first().click();
    await page.waitForURL(/\/ref\/howling-blast\//);
    await page.waitForSelector('#like');
    for(const {slug} of sources){
      await page.goto(base+'/blue-news/post/'+slug+'/');
      await page.waitForFunction(()=>document.querySelectorAll('[id^="wb-effect-"]').length===3);
    }
    await stats();
    const seen=await events();
    const names=new Set(seen.map(e=>e.event));
    for(const event of ['home_terms_tab','home_guides_tab','home_terms_entry'])assert.ok(!names.has(event),event);
    for(const event of ['home_guides_post','home_guides_write','home_guides_entry','terms_guide']){
      const matches=seen.filter(row=>row.event===event);
      assert.equal(matches.length,1,event);
      assert.equal(matches[0].page,event==='terms_guide'?'index:terms':'index:home');
    }
    for(const event of ['guide_post','guide_like','guide_unlike','guide_review','guide_drafts','terms_resolve'])assert.ok(names.has(event),event);
    assert.deepEqual(new Set(seen.map(e=>e.role)),new Set(['author','staff','guest','other']));
    assert.ok(seen.every(e=>Object.keys(e).length===4));
    assert.deepEqual(errors,[]);
    await page.evaluate(()=>window.WBGuidePreview.clearEvents());
    assert.deepEqual(await events(),[]);
    console.log('PASS: guide preview navigation, permissions, login return, persistence, terms, news and local statistics');
  }finally{
    await browser?.close();
    await app.close();
  }
}
exercise().catch(e=>{console.error(e);process.exitCode=1;});
