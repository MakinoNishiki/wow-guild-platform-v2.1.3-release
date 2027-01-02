'use strict';
// REQ-260. Local preview only. No telemetry, engagement or account writes.
const assert=require('node:assert/strict');
const url=new URL(process.argv[2]||'http://127.0.0.1:56303/');assert(url.hostname==='127.0.0.1');
const {chromium}=require('playwright-core');
const artwork=require('../../js/decorRecipeIcons.json');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  for(const width of [1366,1920]){
   const context=await browser.newContext({viewport:{width,height:width===1366?768:1080},serviceWorkers:'block',reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(9000);
   const err=[],hits=[],events=[],lookups=[];
   await page.exposeFunction('captureDecorMetric',data=>events.push({event:data.event,page:data.page}));
   await page.addInitScript(()=>{window.__wbTrackTestSink=data=>window.captureDecorMetric(data)});
   let bad=0;
   page.on('pageerror',e=>{err.push(e.message);console.log('error',e.message)});

   await page.route('**/*',async route=>{
     let u=new URL(route.request().url());
     if(u.origin!==url.origin)return route.abort();
     if(u.pathname==='/api/track'){err.push('unexpected metric POST');return route.abort()}
     if(u.pathname==='/js/decorRecipeIcons.json')lookups.push(u.pathname);
     if(/decorRecipes/.test(u.pathname)){hits.push(u.pathname);if(bad===2){bad--;return route.fulfill({status:503})}if(bad===1){bad--;return route.fulfill({status:200,body:'{}'})}}
     if(route.request().method()!=='GET')return route.abort();
     return route.continue();
   });
   await page.goto(url.origin+'/#/house/decor',{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#dhSearch');
   await page.waitForFunction(()=>window.WBTrack&&window.DecorCatalog);
   await page.waitForSelector('.dh-card');
   const summary=page.locator('.dh-advanced summary');
   if(!await page.locator('.dh-advanced[open]').count())await summary.click();
   await page.locator('#dhProfessionChips').waitFor();
   const chip=name=>page.locator('#dhProfessionChips .dh-chip').filter({hasText:name});
   const text=s=>page.locator(s).innerText();
   assert.deepEqual(events.filter(e=>/recipe|profession/.test(e.event)),[]);
   assert.equal(hits.length,0);
   assert.match(await text('#dhSrcChips'),/制造\s*353/);
   assert.match(await text('#dhProfessionChips'),/裁缝\s*39/);
   await chip('裁缝').click();
   assert.match(await text('#dhCount'),/39 件/);
   await chip('附魔').click();
   assert.match(await text('#dhCount'),/78 件/);
   await chip('附魔').click();
   await page.locator('#dhProfessionChips').scrollIntoViewIfNeeded();
   if(process.argv[3])await page.screenshot({path:process.argv[3]+'/filters-'+width+'.png'});
   await summary.click();
   assert.match(await text('.dh-advanced summary'),/裁缝/);
   await page.fill('#dhSearch','银月城窗帘');
   assert.equal(lookups.length,0);
   await page.click('.dh-card[data-rid="14624"]');
   await page.waitForSelector('.dh-recipe-base');
   const direct=await text('.dh-recipe > ul');
   for(const [name,qty] of [['银叶丝',3],['萨拉斯木料',6],['注能光明亚麻布卷',4]])assert(direct.replace(/\s/g,'').includes(name+'×'+qty));
   await page.click('.dh-recipe-base summary');
   const base=await text('.dh-recipe-base');

   for(const [name,qty] of [['银叶丝',51],['萨拉斯木料',6],['光明亚麻布',8]])assert(base.replace(/\s/g,'').includes(name+'×'+qty));
   await page.locator('.dh-recipe').evaluate(el=>el.scrollIntoView({block:'center'}));
   await page.waitForTimeout(260);
   assert(await page.locator('.dh-recipe').evaluate(el=>el.scrollWidth<=el.clientWidth));
   const imageSelector='.dh-recipe img[data-material]';
   await page.waitForFunction(sel=>document.querySelectorAll(sel).length===8 &&
     [...document.querySelectorAll(sel)].every(img=>img.complete&&img.naturalWidth===64),imageSelector);
   const icons=await page.locator(imageSelector).evaluateAll(imgs=>imgs.map(img=>[
     img.dataset.material,img.getAttribute('src'),img.alt,img.offsetWidth,img.offsetHeight]));
   assert.deepEqual(icons,[251665,256963,239702,251665,256963,236963,239702,239700].map(id=>
     [String(id),'/decor-materials/ee336bd8add9/'+artwork[id][0]+'.png','',20,20]));
   const checkQuality=async expected=>{
     const fields=await page.locator(imageSelector).evaluateAll(imgs=>imgs.map(img=>{
       const name=img.nextElementSibling.querySelector('.dh-material-name');
       const q=img.dataset.itemQuality;
       const color=getComputedStyle(img).getPropertyValue('--item-quality-'+q).trim();
       const rgb=color.slice(1).match(/../g)?.map(hex=>parseInt(hex,16));
       return [q,name.classList.contains('dh-q'+q),
         getComputedStyle(img).borderTopColor==='rgb('+rgb?.join(', ')+')',
         img.title===name.title && img.title===name.textContent+' · '+window.DecorDict.QUALITY_NAMES[q]];
     }));
     assert.deepEqual(fields,expected.map(q=>[String(q),true,true,true]));
   };
   await checkQuality([1,2,3,1,2,2,3,2]);
   assert.equal(lookups.length,1);
   if(process.argv[3])await page.screenshot({path:process.argv[3]+'/silver-'+width+'.png'});
   await page.keyboard.press('Escape');await page.waitForSelector('.dh-modal',{state:'detached'});
   assert.equal(hits.length,1);
   await page.click('#dhResetFilters');assert.equal(await page.inputValue('#dhSearch'),'');
   await page.fill('#dhSearch','自然的优雅无尽法典');
   assert.match(await text('.dh-card[data-rid="19231"]'),/附魔/);
   await page.click('.dh-card[data-rid="19231"]');await page.waitForSelector('.dh-recipe-base');
   await page.click('.dh-recipe-base summary');
   assert.match(await text('.dh-recipe-base'),/转换或升品/);
   await page.keyboard.press('Escape');await page.waitForSelector('.dh-modal',{state:'detached'});
   await page.fill('#dhSearch','方形房间（小型）');
   await page.click('.dh-card[data-rid="1"]');
   assert.equal(await page.locator('.dh-recipe').count(),0);
   await page.keyboard.press('Escape');
   await page.waitForTimeout(450);
   assert.equal(hits.length,1);

   assert.equal(lookups.length,1);
   const count=k=>events.filter(e=>e.event===k).length;
   assert.deepEqual([count('decor_profession_filter'),count('decor_recipe_view'),count('decor_recipe_expand')],[3,2,2]);
   assert(events.filter(e=>/recipe|profession/.test(e.event)).every(e=>e.page==='index:decor'));
   if(width===1366){
    bad=2;
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('#dhSearch');await page.waitForSelector('.dh-card');
    await page.fill('#dhSearch','银月城窗帘');await page.click('.dh-card[data-rid="14624"]');
    await page.click('.dh-recipe button');await page.click('.dh-recipe button');await page.waitForSelector('.dh-recipe-base');
    assert.equal(hits.length,4);await page.waitForTimeout(350);
    assert.deepEqual([count('decor_recipe_view'),count('decor_recipe_failed')],[3,1]);
   }
   await page.goto(url.origin+'/#/house/decor/item/2460');
   await page.waitForFunction(()=>document.querySelectorAll('.dh-recipe img[data-item-quality]').length===8);
   await page.click('.dh-recipe-base summary');
   await checkQuality([2,3,4,1,2,3,4,1]);
   await page.locator('.dh-recipe-list .dh-material-name').first().hover();
   assert.equal(await page.locator('.dh-recipe-list .dh-material-name').first().getAttribute('title'),'萨拉斯木料 · 优秀');
   await page.keyboard.press('Escape');await page.waitForSelector('.dh-modal',{state:'detached'});
   assert.deepEqual(err,[]);
   await context.close();console.log('OK',width,'px');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
