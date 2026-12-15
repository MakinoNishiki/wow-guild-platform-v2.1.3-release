// Exact historical coverage and old links. Isolated Chrome, no account or production writes.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {archive,files}=require('./archive.cjs')({strict:true});
const base='http://127.0.0.1:'+(+process.argv[2]||55741)+'/';
const hands=[251966,251971,251972,251964,229816,229815,230853,229817,229962,229961,229963,229960,210843];
const counts=['2026-12','2026-09','2026-02','2025-12'];
async function main(){
  const assets=await (await fetch(base+'models.json')).json();
  assert.deepEqual(assets.archive,archive,'请重启预览服务载入最新映射');
  assert.equal(new Set(assets.clips).size,196);
  for(const id of files.keys()){
    assert(assets.ids.includes(id)&&assets.posters.includes(id),'封面或模型缺失 '+id);
    if(assets.tryOn.includes(id))assert(assets.clips.includes(id));
  }
  for(const month of counts){
    const entries=archive.filter(a=>a[0]===month);
    const data=require('./data/'+month+'.json');
    const keys=data.items.map((item,index)=>entries.find(a=>a[1]===index)?.[2]||item.id||[item.shop,item.type,item.name].join('-'));
    assert.equal(new Set(keys).size,keys.length,month+' 重复链接');
  }
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try {
    const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+08:00'));
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.status()+' '+r.url())});
    let models=0;
    page.on('request',r=>{if(r.method()!=='GET')errors.push(r.method());if(/\.(glb|mp4)$/.test(r.url()))models++});
    await page.goto(base+'#home',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.picks a');
    assert.equal(await page.locator('.picks a').count(),3);
    assert.equal(await page.locator('#homeModules a[href*="#shop"],nav a[href*="#shop"]').count(),0);
    await page.click('.homepage-shop .bar a');
    const tally={};
    for(const month of counts){
      if(month!==counts[0])await page.selectOption('#month',month);
      await page.waitForSelector('#items .good');
      while(await page.locator('#more').count())await page.click('#more');
      const table=await page.locator('#items .good').evaluateAll(cards=>cards.map(a=>({
        url:a.hash,art:!!a.querySelector('.photo'),model:!!a.querySelector('.tag3d:not(.try-tag)'),
        tryOn:!!a.querySelector('.try-tag'),parts:a.innerText.includes('部件 3D'),sample:a.innerText.includes('穿着示例 3D'),
        clip:!!a.querySelector('video')
      })));
      assert.equal(table.length,require('./data/'+month+'.json').items.length);
      assert.equal(new Set(table.map(t=>t.url)).size,table.length);
      assert(!table.some(t=>!t.art&&(t.tryOn||t.model)));
      tally[month]=Object.fromEntries(['art','model','tryOn','parts','sample','clip'].map(k=>[k,table.filter(t=>t[k]).length]));
      console.log(month,table.length,tally[month]);
      const failed=await page.locator('#items img.photo').evaluateAll(async images=>{
        const failed=[];
        for(let i=0;i<images.length;i+=15)await Promise.all(images.slice(i,i+15).map(async img=>{
          img.loading='eager';
          try {await img.decode()}catch{if(img.src.startsWith(location.origin))failed.push(img.src)}
        }));
        return failed;
      });
      assert.deepEqual(failed,[]);
      assert.equal(await page.locator('#items .no-photo').count(),0,'有图片未能显示 '+month);
      await page.check('#photos');
      assert.equal(await page.innerText('#matches'),'共 '+tally[month].art+' 件');
      await page.uncheck('#photos');
    }
    assert.equal(models,0,'首页和减少动态模式的列表不得提前加载模型或视频');
    assert.equal(tally['2025-12'].art,31);assert.equal(tally['2025-12'].model,31);
    await page.selectOption('#category','武器与副手');
    assert.equal(await page.locator('#items .good').count(),17);
    assert.equal(await page.locator('#items .try-tag').count(),17);
    for(const id of hands){
      const a=page.locator('#items .good[href$="/'+id+'"]');
      await a.click();
      await page.click('#openModel');
      await page.waitForSelector('#model canvas:visible');
      assert(await page.isVisible('#tryOn'));
      await page.click('[data-restore]');
      await page.click('#back');
      await page.waitForSelector('#items .good');
      assert.equal(await page.locator('#items .good').count(),17);
    }
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'#shop/2025-12/'+encodeURIComponent('常规-副手物品-碧蓝圣光圣契'));
    await page.waitForSelector('#detail:not([hidden]) #tryOn');
    assert.match(await page.innerText('#detail h1'),/碧蓝圣光圣契/);
    await page.goto(base+'#shop/2025-12/230174');
    await page.waitForSelector('#detail:not([hidden]) #openModel');
    assert.match(await page.innerText('#detail'),/另可选/);
    assert.equal(await page.locator('#tryOn').count(),0);
    await page.click('#openModel');await page.waitForSelector('#model canvas:visible');
    assert.match(await page.innerText('#modelNote'),/人类体型/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.goto(base+'#shop/2026-09/208943');
    await page.waitForSelector('#piecePicker');
    assert.equal(await page.locator('#piecePicker option').count(),5);
    for(const id of [208941,208959,208939,208962,208940]){
      await page.selectOption('#piecePicker',String(id));
      await page.waitForSelector('#model canvas:visible');
      assert((await page.innerText('#modelNote')).includes(await page.locator('#piecePicker option:checked').innerText()));
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click('#tryOn');
    await page.waitForSelector('#wardrobe[data-state=ready]');
    assert.equal(await page.inputValue('[data-slot=主手]'),'208940');
    await page.keyboard.press('Escape');
    await page.goto(base+'#shop/2026-02');
    await page.fill('#search','假人护符');
    await page.click('#items .good');
    await page.waitForSelector('.unavailable');
    assert.match(await page.innerText('.unavailable'),/使用效果/);
    assert.equal(await page.locator('#openModel,#tryOn').count(),0);
    assert.deepEqual(errors,[]);
    console.log('13 件详情逐个打开 3D 和复位，旧链接、手机端五件组合切换与试穿、套装与玩具降级通过');
  }finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
