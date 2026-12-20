'use strict';
// Local Chrome only. Sample the actual rendered blade in memory, never write models or frames.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:'+Number(process.argv[2]||55759)+'/';
const samples=new Map([[4,'灼热武器'],[5,'冰寒'],[6,'猫鼬'],[13,'十字军']]);
const ready='#enchant[data-state=ready]';

async function check(browser){
  const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request();
    if(req.url().startsWith(url)&&req.method()==='GET')return route.continue();
    errors.push('Unexpected network request');return route.abort();
  });
  // Keep WebGL readable between UI events in this page only, as in verify-light.cjs.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,options){
      return get.call(this,type,type==='webgl2'?{...options,preserveDrawingBuffer:true}:options);
    };
  });
  const canvas=page.locator('#fx-scene canvas');
  const pressed=selector=>page.getAttribute(selector,'aria-pressed');
  const tally=label=>page.evaluate(label=>Number([...document.querySelectorAll('#events dt')]
    .find(t=>t.textContent===label).nextElementSibling.textContent),label);
  const cards=page.locator('#illusions .illusion:visible');
  const click=selector=>page.click(selector);
  const choose=id=>click('#fx-choices [data-spell="'+id+'"]');
  const angle=()=>canvas.getAttribute('data-angle');

  let fail;
  const hold=new Promise(resolve=>{fail=resolve});
  await page.route('**/illusion-preview.json',async route=>{
    await hold;await route.fulfill({status:503,body:'{}'});
  },{times:1});
  await page.goto(url+'#/illusions');
  await page.waitForSelector('#enchant[data-state=loading]');
  assert(await page.isDisabled('#fx-toggle'));
  assert.equal(await cards.count(),20);
  fail();
  await page.waitForSelector('#enchant[data-state=error]');
  assert(await page.isDisabled('#fx-pause'));
  assert.equal(await tally('预览失败'),1);
  assert.equal(await tally('幻象实装加载成功'),0);
  assert.equal(await page.locator('#fx-choices button, [data-preview]').count(),0);
  assert.equal(await tally('切换武器幻象'),0);
  await page.fill('#search','莫罗斯');
  assert.equal(await cards.locator('strong').innerText(),'猫鼬');
  await click('#reset');
  await click('#fx-retry');
  await page.waitForSelector(ready,{timeout:70000});
  assert.equal(await tally('幻象实装加载成功'),1);
  assert.match(await page.innerText('.fx-weapon'),/汉娜之刃[\s\S]*2801/);
  assert.equal(await pressed('#fx-pause'),'true');
  assert.equal(await pressed('#fx-choices [data-spell="4"]'),'true');
  const thumbs=page.locator('#fx-choices canvas:visible');
  const total=await page.locator('#fx-choices button').count();
  assert.equal(total,83);
  await page.waitForSelector('#fx-choices [data-spell="4"] canvas:visible');
  assert(await thumbs.count()>=1 && await thumbs.count()<total);
  assert(await thumbs.evaluateAll(list=>list.every(c=>c.getContext('2d')
    .getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>128))));
  console.log('OK pending, failed data, searchable catalogue, retry, default blade and on-demand thumbnails');

  // Read only the 3D canvas. A changed button, caption or CSS glow must not pass.
  const sample=(save,reference)=>canvas.evaluate((source,[save,reference])=>{
    const copy=document.createElement('canvas');
    copy.width=source.width;copy.height=source.height;
    const ctx=copy.getContext('2d');
    ctx.drawImage(source,0,0);
    const pixels=ctx.getImageData(0,0,copy.width,copy.height).data;
    const frames=source.frames??={};
    if(save)frames[save]=pixels;
    if(reference===undefined)return pixels.filter((v,i)=>i%4===3&&v>128).length;
    const ref=frames[reference];
    if(!ref||ref.length!==pixels.length)throw Error('Missing reference frame or changed canvas size');
    let changed=0;
    for(let i=0;i<pixels.length;i+=4){
      if(Math.abs(pixels[i]-ref[i])>=24||Math.abs(pixels[i+1]-ref[i+1])>=24||
        Math.abs(pixels[i+2]-ref[i+2])>=24||Math.abs(pixels[i+3]-ref[i+3])>=24)changed++;
    }
    return changed;
  },[save,reference]);
  const changed={};
  for(const [id,name] of samples){
    await choose(id);
    assert.equal(await page.innerText('#fx-name'),name);
    assert.equal(await canvas.getAttribute('data-illusion'),String(id));
    assert.equal(await pressed('#fx-toggle'),'true');
    assert(Number(await canvas.getAttribute('data-particles'))>0,name);
    await sample(id);
    for(const previous of Object.keys(changed))assert(await sample(null,previous)>64,'Duplicate effect '+name);
    await click('#fx-toggle');
    assert(await page.isDisabled('#fx-pause'));
    assert.equal(await canvas.getAttribute('data-particles'),'0');
    if(id===4)assert(await sample('plain')>1000,'No visible blade beneath the effect');
    assert.equal(await sample(null,'plain'),0,'Blade or camera changed for '+name);
    changed[id]=await sample(null,id);
    assert(changed[id]>64,'No visible effect for '+name);
    await click('#fx-toggle');
    assert.equal(await sample(null,id),0,'Frozen frame changed for '+name);
  }
  assert.equal(await tally('切换武器幻象'),3);
  assert.equal(await tally('对照附魔原貌'),8);
  console.log('OK paused on/off/on, distinct effects. Changed pixels by illusion ID',changed);

  await click('#fx-pause');
  await page.waitForFunction(()=>document.querySelector('#fx-scene canvas').dataset.paused==='false');
  const miniature='#fx-choices [data-spell="4"] canvas';
  assert.equal(await tally('播放幻象缩略图'),0);
  await page.locator(miniature).evaluate(c=>{c.snapshot=c.toDataURL()});
  await page.hover('#fx-choices [data-spell="4"]');
  await page.waitForFunction(selector=>{
    const c=document.querySelector(selector);return c.toDataURL()!==c.snapshot;
  },miniature);
  assert.equal(await tally('播放幻象缩略图'),1);
  assert.equal(await canvas.getAttribute('data-illusion'),'13');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await click('#fx-pause');
  assert(await sample(null,13)>64,'Playing did not change the rendered effect');
  assert.equal(await tally('切换幻象播放'),2);
  const initial=await angle();
  await click('#fx-in');
  assert(Number(await canvas.getAttribute('data-zoom'))>1);
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+35,box.y+box.height/2-16,{steps:4});
  await page.mouse.up();
  const rotated=await angle();
  assert.notEqual(rotated.split(',')[0],initial.split(',')[0]);
  await choose(5);
  assert.equal(await angle(),rotated);
  await click('#fx-out');
  assert.equal(Number(await canvas.getAttribute('data-zoom')),1);
  await click('#fx-reset');
  assert.equal(await angle(),initial);
  assert.equal(await tally('调整幻象视角'),3);
  console.log('OK play/pause, zoom, drag, preserve view across selection, reset');

  assert(await page.isDisabled('#fx-prev'));
  const names=[];
  for(let n=1;n<=5;n++){
    if(n>1)await click('#fx-next');
    assert.equal(await cards.count(),n===5?3:20);
    names.push(...await cards.locator('strong').allTextContents());
  }
  assert.equal(new Set(names).size,83);
  assert(await page.isDisabled('#fx-next'));
  await click('#fx-prev');
  assert.equal(await tally('幻象翻页'),5);
  await page.selectOption('#fx-source','preview');
  assert.equal(await page.locator('#illusions .illusion').count(),total);
  assert.equal(await cards.count(),20);
  assert(await page.isVisible('#fx-pages'));
  await page.fill('#search','莫罗斯');
  assert.equal(await cards.count(),1);
  await page.selectOption('#fx-source','专业技能');
  assert(await page.isVisible('#empty'));
  await page.selectOption('#fx-source','战利品');
  assert.equal(await cards.locator('strong').innerText(),'猫鼬');
  assert.equal(await tally('筛选幻象来源'),3);
  assert.match(await page.innerText('.illusion .fx-origins'),/卡拉赞的莫罗斯/);
  assert.equal(await tally('查看幻象来源'),0);
  await click('.illusion summary');
  await click('.illusion [data-preview="6"]');
  assert.equal(await tally('查看幻象来源'),1);
  assert.equal(await canvas.getAttribute('data-illusion'),'6');
  assert.equal(page.url(),url+'#/illusions/6');
  await click('#reset');
  assert.equal(await cards.count(),20);
  assert.equal(await tally('预览失败'),1);
  console.log('OK 5 pages, 83 distinct names, source + search, empty, catalogue to preview and counts');

  await page.reload();
  await page.waitForSelector(ready);
  assert.equal(await canvas.getAttribute('data-illusion'),'6');
  for(const reducedMotion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion});
    const paused=String(reducedMotion==='reduce');
    await page.waitForSelector('#fx-scene canvas[data-paused="'+paused+'"]');
    assert.equal(await pressed('#fx-pause'),paused);
  }
  assert.equal(await tally('切换幻象播放'),0);
  for(const width of [1366,809,390,320]){
    await page.setViewportSize({width,height:780});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px overflow');
    const view=await canvas.boundingBox();
    assert(view.width>=250&&view.height>=200,width+'px blade too small');
  }
  await click('[data-scope="looks"]');
  assert.equal(await canvas.count(),0);
  assert(await page.isHidden('#enchant'));
  assert.equal(await page.locator('.tile').count(),process.argv.includes('--seasons')?20:6);
  await click('[data-scope="illusions"]');
  await page.waitForSelector(ready);
  assert.equal(await canvas.count(),1);
  assert.equal(await tally('幻象实装加载成功'),2);
  assert.deepEqual(errors,[]);
  console.log('OK deep link, reduced motion, 1366/809/390/320px, teardown, remount, loopback only');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
