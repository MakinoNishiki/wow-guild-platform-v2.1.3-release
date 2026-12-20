'use strict';
// Run against --seasons. No analytics, game data or model files are written.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:'+Number(process.argv[2]||55812)+'/';
const home='http://127.0.0.1:55814/#/home';
const dir=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-refresh','checks','gallery');
async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(20000);
    await p.route('**/*',r=>{
      const request=r.request().url();
      return request.startsWith(url)||request.startsWith('http://127.0.0.1:55814/')?r.continue():r.abort();
    });
    const options=selector=>p.locator(selector+' option').evaluateAll(list=>list.map(el=>+el.value));
    const tally=label=>p.evaluate(text=>+[...document.querySelectorAll('#events dt')].find(n=>n.textContent===text).nextElementSibling.textContent,label);
    const choose=(id,n)=>p.selectOption('#'+id,String(n));
    const fits=async selector=>{
      for(const width of [1366,1001,951,900,809,621,390,320]){
        await p.setViewportSize({width,height:860});
        assert(await p.evaluate(selector=>{
          const nodes=[document.querySelector('.mast .wrap'),document.querySelector(selector)];
          return document.documentElement.scrollWidth<=innerWidth&&nodes.every(n=>n.clientWidth&&n.clientWidth>=n.scrollWidth);
        },selector),'overflow '+selector+' '+width);
      }
      await p.setViewportSize({width:1366,height:900});
    };
    await p.goto(url);
    await p.waitForSelector('#gear-page');
    assert.equal(await p.getAttribute('#collection-home','href'),home);
    assert.equal(await p.inputValue('#gear-size'),'20');
    assert.deepEqual(await options('#gear-size'),[10,20,50,100]);
    assert.equal((await options('#gear-page')).length,25);
    assert(await p.isDisabled('#gear-prev'));
    await fits('.gear-pages');
    for(const n of [10,20,25]){
      await choose('gear-page',n);
      assert.equal(await p.inputValue('#gear-page'),String(n));
      assert.equal(await p.locator('.tile').count(),n===25?9:20);
    }
    assert(await p.isDisabled('#gear-next'));
    await p.dispatchEvent('#gear-page','change');
    assert.equal(await tally('装备翻页'),3);
    const selected=await p.getAttribute('.tile[aria-pressed=true]','data-item');
    await choose('gear-size',100);
    assert.equal(await p.getAttribute('.tile[aria-pressed=true]','data-item'),selected);
    assert.equal(await p.inputValue('#gear-page'),'5');
    assert.equal(await p.locator('.tile').count(),89);
    await p.dispatchEvent('#gear-size','change');
    for(const [name,sizes] of [['烈毒之渊',[10,20,50,100]],['虚影尖塔',[10,20,50]],['艾杰斯亚学院',[10,20]],['潮缚石窟',[10]]]){
      await choose('gear-instance',name);
      assert.deepEqual(await options('#gear-size'),sizes);
      assert.equal(await p.inputValue('#gear-size'),String(sizes.at(-1)));
      assert.equal(await p.inputValue('#gear-page'),'1');
      assert.equal(await p.isVisible('.gear-pages'),sizes.length>1);
      assert(await p.isDisabled('#gear-next'));
    }
    await p.fill('#search','无匹配'.repeat(20));
    assert(await p.isVisible('#empty'));
    assert(await p.isHidden('.gear-pages'));
    await p.click('#clear');
    assert.equal(await p.inputValue('#gear-size'),'100');
    assert.equal(await tally('更改每页条数'),1);
    await choose('gear-size',50);
    await p.reload();
    await p.waitForSelector('#gear-page');
    assert.equal(await p.inputValue('#gear-size'),'50');
    assert.equal(await tally('更改每页条数'),0);
    await choose('gear-size',10);
    await choose('gear-page',20);
    await p.hover('#gear-next');
    await p.mouse.down();
    await p.mouse.up();
    assert.equal(await p.inputValue('#gear-page'),'21');
    await p.focus('#gear-prev');
    await p.keyboard.press('Tab');
    assert(await p.locator('#gear-page').evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle!=='none'));
    fs.mkdirSync(dir,{recursive:true});
    await p.locator('.gear-pages').screenshot({path:path.join(dir,'pager.png')});
    await p.locator('.mast').screenshot({path:path.join(dir,'home.png')});
    await p.click('[data-scope=illusions]');
    await p.waitForSelector('#fx-page');
    assert.equal(await p.inputValue('#fx-size'),'10');
    await choose('fx-page',9);
    assert.equal(await p.locator('.illusion:visible').count(),3);
    await choose('fx-size',50);
    assert.equal(await p.inputValue('#fx-page'),'2');
    assert.equal(await p.locator('.illusion:visible').count(),33);
    await p.click('#fx-prev');
    await p.click('#fx-next');
    assert.equal(await tally('幻象翻页'),3);
    assert.equal(await tally('更改每页条数'),2);
    await fits('#fx-pages');
    await p.waitForSelector('#enchant[data-state="ready"]',{timeout:70000});
    assert.deepEqual(errors,[]);
    await p.click('#collection-home');
    await p.waitForURL(home,{waitUntil:'domcontentloaded'});
    console.log('PASS jump, limits, persistence, filters, 8 widths, keyboard, gear, illusions, preview home');
    const q=await browser.newPage();
    await q.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('No storage')}}));
    await q.goto(url);
    await q.selectOption('#gear-size','50');
    assert.equal(await q.locator('.tile').count(),50);
    await q.route('**/catalog.json',r=>r.fulfill({status:503}));
    await q.reload();
    await q.waitForSelector('#notice');
    assert(await q.isVisible('#collection-home'));
    assert(await q.isHidden('.gear-pages'));
    console.log('PASS storage disabled and failure exit');
  }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
