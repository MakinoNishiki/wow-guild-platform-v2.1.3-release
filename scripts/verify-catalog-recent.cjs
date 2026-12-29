'use strict';
// Local-only browser exercise. No production writes or analytics.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=new URL(process.argv[2]||'http://127.0.0.1:55997');
assert(['127.0.0.1','localhost'].includes(base.hostname));
const artifacts=process.argv[3];
const entry='.wb-recent';
const cases=[
  {key:'decor',url:'/housing-decor',day:'12/28',size:86,card:'.dh-card',count:'#dhCount',query:'#dhSearch',reset:'#dhResetFilters',empty:'#dhEmptyReset'},
  {key:'collection',url:'/library/collection/',day:'12/27',size:1904,card:'.tile',count:'.season-picker > span',query:'#search',reset:'#reset',empty:'#clear'}
];

async function checkBoundaries(browser) {
  const p=await browser.newPage({timezoneId:'America/Los_Angeles'});
  try{
    await p.clock.install({time:new Date('2027-01-03T23:59:57+08:00')});
    await p.setContent('<h1>家宅图鉴</h1>');
    await p.addScriptTag({path:path.join(__dirname,'../js/catalogRecent.js')});
    await p.evaluate(()=>{
      const id=15254;
      window.batch=WBCatalogRecent.mount({
        key:'decor',heading:document.querySelector('h1'),ids:[id,id,0,80],
        record(){throw Error('test telemetry outage')}, capture(){return {}}, restore(){}
      });
    });
    assert((await p.locator(entry).innerText()).includes('12/28 新收录 1 件'));
    await p.clock.fastForward(4000);
    assert((await p.locator(entry).innerText()).includes('12/28 最近收录 1 件'));
    await p.locator(entry).click();
    assert.deepEqual(await p.evaluate(()=>[batch.size,batch.active,batch.matches(80),batch.matches(15254)]),[1,true,false,true]);
    await p.evaluate(()=>batch.refresh([80]));
    assert(await p.locator(entry).isHidden());
    assert(await p.evaluate(()=>!batch.active && batch.matches(80)));
    console.log('PASS duplicate / rollback / seven-day transition in Beijing / analytics failure');
  }finally{await p.close()}
}

async function run(browser,scenario,width) {
  const {key,url,day,size,card,count,query,reset,empty}=scenario;
  const decor=key==='decor';
  const p=await browser.newPage({viewport:{width,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  p.setDefaultTimeout(20000);
  await p.clock.setFixedTime(new Date('2026-12-30T00:00:00+08:00'));
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{
    if(r.status()>=400 && /catalogRecent|collection\.(css|js)|decorData|\/collection\/catalog/.test(r.url())) errors.push(r.url()+' '+r.status());
  });
  // Keep all test telemetry in memory and inspect the real UI dispatchers.
  await p.route('**/js/track.js*',r=>r.fulfill({contentType:'text/javascript',body:
    "window.events=[];window.WBTrack={event:k=>window.events.push(k),pageView:()=>{},boot:()=>{}};"}));
  const screenshot=async name=>{
    if(artifacts)await p.screenshot({path:path.resolve(artifacts,key+'-'+width+'-'+name+'.png')});
  };
  const get=sel=>p.locator(sel);
  const first=()=>get(card).first().getAttribute(decor?'data-rid':'data-item');
  const check=async expected=>p.waitForFunction(([sel,expected])=>document.querySelector(sel)?.textContent.includes(expected),[count,expected]);
  try {
    await p.goto(new URL(url,base).href,{waitUntil:'domcontentloaded'});
    await get(entry).waitFor({state:'visible'});
    await get(card).first().waitFor();
    const label=await get(entry).innerText();
    assert(label.includes(day+' 新收录 '+size+' 件'),label);
    await p.waitForFunction(()=>window.events?.some(x=>x.endsWith('_recent_view')));
    await screenshot('start');
    if(decor) {
      await get('#dhSort').selectOption('name-desc');
      await get('#dhPager [data-pg="2"]').first().click();
    } else {
      await get('#gear-season').selectOption('df1');
      await get('#gear-page').selectOption('2');
    }
    const before=await first();
    await get(entry).scrollIntoViewIfNeeded();
    await get(entry).hover();
    await get(entry).focus();
    await p.keyboard.press('Enter');
    await check('本批 '+size+' / '+size);
    assert.equal(await get(entry).getAttribute('aria-pressed'),'true');
    await screenshot('active');
    await get(query).fill('不应有结果'.repeat(20));
    await check('本批 0 / '+size);
    await get(empty).click();
    await check('本批 '+size+' / '+size);
    await get(query).fill(decor?'冬幕节':'悟拳凝视');
    if(decor) await check('本批 24 / 86');
    await get(card).first().waitFor();
    const chosen=await first();
    await get(card).first().click();
    if(decor){
      await get('.dh-modal-close').first().waitFor();
      await p.goBack();
      await get('.dh-modal-overlay.show').waitFor({state:'hidden'});
    }else if(width<900){
      await get('#back').click();
      await get('#gallery').waitFor();
    }
    assert.equal(await first(),chosen);
    assert.equal(await get(entry).getAttribute('aria-pressed'),'true');
    await get(reset).click();
    await check('本批 '+size+' / '+size);
    await get(entry).click();
    await p.waitForFunction(()=>document.querySelector('.wb-recent').getAttribute('aria-pressed')==='false');
    assert.equal(await first(),before,'return first row');
    if(decor)assert.equal(await get('#dhSort').inputValue(),'name-desc');
    else {
      assert.equal(await get('#gear-season').inputValue(),'df1');
      assert.equal(await get('#gear-page').inputValue(),'2');
    }
    await get(entry).click();
    await check('本批 '+size+' / '+size);
    await p.goBack();
    await p.waitForFunction(()=>document.querySelector('.wb-recent').getAttribute('aria-pressed')==='false');
    assert.equal(await first(),before,'history back row');
    const events=await p.evaluate(()=>window.events.filter(e=>e.includes('_recent_')));
    assert.deepEqual(events,['view','open','item','back','open','back'].map(name=>key+'_recent_'+name));
    await p.goForward();
    await check('本批 '+size+' / '+size);
    if(decor){
      // All page IDs are unique, and cross-tab navigation must not strand a
      // user in a batch without its return entry.
      const ids=[];
      while(true){
        ids.push(...await get(card).evaluateAll(rows=>rows.map(r=>r.dataset.rid)));
        const next=get('#dhPager [data-pg]').last();
        if(await next.isDisabled())break;
        await next.click();
        assert(ids.length<=size);
      }
      assert.equal(ids.length,size);
      assert.equal(new Set(ids).size,size);
      await get('[data-ia-key="decor-plan"]').click();
      await get('[data-ia-key="decor"]').click();
      await get(entry).waitFor({state:'visible'});
      await p.waitForFunction(()=>document.querySelector('.wb-recent').getAttribute('aria-pressed')==='false');
      await get(entry).click();
      await check('本批 '+size+' / '+size);
      await get(card).first().click();
      await get('.dh-modal-overlay.show .dh-modal-close').click();
      await p.waitForFunction(()=>!history.state?.recentDecorItem);
      await check('本批 '+size+' / '+size);
    }else{
      await get('[data-scope="illusions"]').click();
      await get(entry).waitFor({state:'hidden'});
      await get('[data-scope="looks"]').click();
      await get(entry).waitFor({state:'visible'});
      assert.equal(await get(entry).getAttribute('aria-pressed'),'false');
      await get(entry).click();
      await check('本批 '+size+' / '+size);
      await get('#gear-size').selectOption('100');
      await get('#gear-page').selectOption('20');
      assert.equal(await get(card).count(),4);
      await get(entry).click();
      await p.waitForFunction(()=>document.querySelector('.wb-recent').getAttribute('aria-pressed')==='false');
      assert.equal(await get('#gear-size').inputValue(),'20');
      assert.equal(await p.evaluate(()=>localStorage.getItem('wb.collection.pageSize.v1')),null);
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no page overflow');
    if(decor){
      await get(entry).click();
      await p.waitForFunction(()=>document.querySelector('.wb-recent').getAttribute('aria-pressed')==='false');
      await get(entry).click();
      await get('.search-decor-intro a').first().click();
      await get('.dh-modal-overlay.show').waitFor();
      assert.equal(await get(entry).getAttribute('aria-pressed'),'false');
      assert.equal(await first(),'80','a link to a previous record must bypass the batch');
    }
    assert.deepEqual(errors,[]);
    console.log(key,width,'PASS',events.join(' '));
  } catch(e) {
    console.warn(key,width,p.url(),errors, (await p.locator('body').innerText()).slice(0,390));
    await screenshot('error');
    throw e;
  } finally { await p.close(); }
}
(async()=>{
  if(artifacts)fs.mkdirSync(artifacts,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    await checkBoundaries(browser);
    for(const width of [1366,390]){
      for(const scenario of cases)await run(browser,scenario,width);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
