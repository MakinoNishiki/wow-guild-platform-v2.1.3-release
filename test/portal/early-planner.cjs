'use strict';
// REQ-257/259: the real UI and router, with app.js held in flight and no external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:56306';
const hash = '#/rankings/keystone/plan';
const card = '#homeModules a[data-home-module="keystone"]';

async function check(browser, scenario) {
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  page.setDefaultTimeout(7000);
  let resume, allowRows, requests=0;
  const script = new Promise(resolve=>{resume=resolve;});
  const rows = new Promise(resolve=>{allowRows=resolve;});
  const errors=[], events=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('__wbTrackTestSink',e=>events.push(e));
  await page.addInitScript(()=>{
    const get=Storage.prototype.getItem;
    window.historyReads=[];
    Storage.prototype.getItem=function(k) {
      if (String(k).includes('keystone:recent')) window.historyReads.push(k);
      return get.call(this,k);
    };
  });
  await page.route('**/*',async r=>{
    const url = new URL(r.request().url()), p=url.pathname;
    if (url.origin!==origin) return r.abort();
    if (p==='/api/mythic-planner/profile' && r.request().method()==='POST') {
      return r.fulfill({json:{region:'cn',season:'season-mn-2',score:0,runs:[],name:'测试',realm:'测试服',
        updatedAt:new Date().toISOString(),href:'https://raiderio.com/characters/cn/test/Test'}});
    }
    if (r.request().method()!=='GET') return r.abort();
    // Hold the parser at the end of the public section, just as if the rest of the
    // response had stalled. No time thresholds or production calls.
    if (scenario==='stream' && p==='/') {
      const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
      const token='<div class="page" id="page-guild">';
      assert.ok(html.includes(token));
      return r.fulfill({contentType:'text/html; charset=utf-8',
        body:html.replace(token,'<script src="/pause.js"></script>'+token)});
    }
    if (p==='/pause.js') {
      await script;
      return r.fulfill({contentType:'text/javascript',body:''});
    }
    if (p==='/js/app.js' || p==='/css/portal-admin.css') await script;
    if (p==='/api/supabase-config') return r.fulfill({json:{url:origin,anonKey:'isolated-preview'}});
    if (p==='/api/portal/home') return r.fulfill({json:{modules:['keystone','drops'],banners:[]}});
    if (p==='/api/mythic-planner/overview') {
      requests++;
      if (scenario==='inflight') await rows;
      return r.fulfill({json:{
        season:'season-mn-2',revision:'mn2-v1',validUntil:new Date(Date.now()+3600000).toISOString(),
        dungeons:Array.from({length:8},(_,i)=>({id:i+1,name:'副本'+i,timerMs:1800000})),regions:[]
      }});
    }
    if (p.startsWith('/api/')) return r.fulfill({json:{}});
    const file=path.resolve(root,p.slice(1)||'index.html');
    if (file.startsWith(root+path.sep) && /\.(?:js|css|html|png|svg|ico|webp)$/.test(file) && fs.existsSync(file)) {
      return r.fulfill({path:file});
    }
    return r.fulfill({status:404,body:''});
  });
  const count=k=>events.filter(e=>e.event===k).length;
  try {
    await page.goto(origin+'/'+(scenario==='deep'?hash:'#/home'),{waitUntil:'commit'});
    if(scenario!=='deep') {
      await page.waitForSelector(card);
      assert.equal(requests,0);
      await page.click(card);
    }
    await page.waitForSelector('#mpBoot');
    assert.ok(await page.isVisible('#mpProfile') && !await page.isVisible('#mpRecent'));
    if (scenario!=='inflight') {
      await page.waitForSelector('#mpRows tr:nth-child(8)');
      assert.equal(await page.evaluate(()=>typeof window.iaApplyRoute),'undefined');
      if(scenario==='back') {
        await page.goBack({waitUntil:'commit'});
        await page.waitForSelector(card);
        assert.ok(!await page.isVisible('#mpPlan'));
        await page.click(card);
        await page.waitForSelector('#mpBoot');
        await page.click('[data-ia-tab="home"]');
        await page.waitForSelector(card);
        await page.click(card);
        await page.waitForSelector('#mpRows tr:nth-child(8)');
      }
      await page.click('#mpEdit');
      await page.waitForSelector('#mpFields input');
      await page.click('#mpCancel');
      if (scenario==='click') {
        await page.fill('#mpUrl','https://wow.blizzard.cn/worldsoul/armory/#/test/Test');
        await page.click('#mpLoad');
        await page.waitForSelector('#mpActor .mp-actor-name');
      }
      await page.fill('#mpTarget','3291.25');
      await page.click('#mpFast');
    }
    assert.deepEqual(await page.evaluate(()=>window.historyReads),[]);
    assert.equal(await page.textContent('#pageTitle'),'排行榜');
    if (scenario==='stream') assert.equal(await page.locator('#page-guild').count(),0);
    const before=await page.locator('#mpTarget').boundingBox();
    resume();
    await page.waitForSelector('#mpRecent');
    if (scenario==='click') {
      assert.match(await page.textContent('#mpActor'),/测试/);
      assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('keystone:recent')).length),0);
    }
    allowRows();
    await page.waitForSelector('#mpRows tr:nth-child(8)');
    assert.ok(await page.isVisible('#mpRecent'));
    assert.ok(!await page.isVisible('#mpBoot'));
    if (scenario==='stream') assert.equal(await page.locator('#page-guild').count(),1);
    const after=await page.locator('#mpTarget').boundingBox();
    if(before) assert.ok(Math.abs(before.y-after.y)<=1,'Target shifted '+before.y+' -> '+after.y);
    assert.equal(await page.locator('.page.active').count(),1);
    assert.equal(await page.locator('#mpRows tr').count(),8);
    if(scenario!=='inflight') {
      assert.equal(await page.inputValue('#mpTarget'),'3291.25');
      assert.equal(await page.getAttribute('#mpFast','aria-pressed'),'true');
    }
    await page.click('#mpByName');
    await page.waitForSelector('#mpCharacter');
    assert.equal(requests,1);
    assert.equal(count('keystone_open'),scenario==='back'?3:1);
    assert.equal(count('home_keystone_click'),scenario==='deep'?0:scenario==='back'?3:1);
    assert.ok(events.filter(e=>e.event==='keystone_open').every(e=>e.page==='index:rankings'));
    assert.deepEqual(errors,[]);
    console.log('PASS',scenario,'overview',requests,'open',count('keystone_open'));
  } finally { resume();allowRows();await page.close(); }
}
module.exports = async browser=>{
  for(const test of ['click','back','deep','inflight','stream']) await check(browser,test);
};
if(require.main===module)(async()=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {await module.exports(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
