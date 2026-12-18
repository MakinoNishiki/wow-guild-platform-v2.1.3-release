'use strict';
// Exercise both catalogue scopes, including old links and data available only via the local resource pack.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:'+Number(process.argv[2]||55759)+'/';
const bySlot=slot=>'select[data-slot="'+slot+'"]';
const ready='#wardrobe[data-state="ready"] .wr-model canvas';
async function check(browser){
  const errors=[];
  const p=await browser.newPage({viewport:{width:809,height:909},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}}));
  const search=q=>p.fill('#search',q);
  const tally=label=>p.evaluate(label=>+[...document.querySelectorAll('#events dt')]
    .find(t=>t.textContent===label).nextElementSibling.textContent,label);
  const absent=require('./catalog.json').items.filter(row=>!row.variants.some(v=>v.appearance&&v.source));
  assert.equal(absent.length,7);
  for(const row of absent){
    await p.goto(url+'#/item/'+row.id);
    await p.waitForSelector('#catalog-notice');
    assert.equal(await p.locator('.tile').count(),6);
    assert.equal(await p.locator('[data-scope="all"]').count(),0);
    assert.equal(await p.url(),url);
  }
  await p.click('[data-item="281238"]');
  assert((await p.locator('#back').boundingBox()).height>=40);
  await p.click('#back');
  await p.waitForSelector('#gallery');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.item),'281238');
  assert.equal(await tally('返回清单'),1);
  const pack=await (await p.request.get(url+'catalog.json')).json();
  const types=await p.locator('#kind optgroup option').allTextContents();
  for(const type of types){
    await p.selectOption('#kind',type);
    assert(await p.isHidden('#empty'),type);
  }
  await p.selectOption('#kind','肩部');
  const shoulders=pack.wardrobeItems.filter(entry=>entry.slot==='肩部');
  assert(shoulders.length>10);
  while(await p.isVisible('#more-gear'))await p.click('#more-gear');
  assert.equal(await p.locator('.closet-piece').count(),shoulders.length);
  await search('物品 ID 249738');
  assert.equal(await p.locator('.closet-piece').count(),1);
  await p.click('[data-gear="249738"]');
  await p.waitForSelector(ready);
  assert.equal(await p.inputValue(bySlot('肩部')),'249738');
  await p.click('[data-pane="3"]');
  await p.click('[data-share="link"]');
  await p.waitForFunction(()=>document.querySelector('.wr-output textarea').value.includes('?look=WB1.'));
  const copied=await p.inputValue('.wr-output textarea');
  assert(copied.startsWith(url+'#/try/249738?look=WB1.'));
  await p.click('[data-exit]');
  await p.waitForSelector('#wardrobe',{state:'detached'});
  assert.equal(p.url(),url);
  assert.equal(await p.inputValue('#kind'),'肩部');
  await p.goto(copied);
  await p.waitForSelector(ready);
  assert.equal(await p.inputValue(bySlot('肩部')),'249738');
  assert.equal(await tally('打开分享'),1);
  await p.click('[data-exit]');
  await p.waitForSelector('#wardrobe',{state:'detached'});
  await search('观察者的笼中之眼');
  await p.click('[data-gear="190710"]');
  await p.waitForSelector(ready);
  assert.equal(await p.inputValue(bySlot('副手')),'190710');
  await p.click('[data-exit]');
  await p.waitForSelector('#wardrobe',{state:'detached'});
  console.log('OK old links, 809px back, 30 filters, pagination, 249738 wear/share/reopen, 190710 offhand');

  await p.route('**/illusions.json',r=>r.fulfill({status:503}),{times:1});
  await p.click('[data-scope="illusions"]');
  await p.click('#illusions button');
  await p.waitForSelector('.illusion');
  assert.equal(await tally('预览失败'),1);
  assert.equal(await p.locator('.illusion').count(),90);
  assert.equal(await p.locator('.illusion>div').count(),91);
  assert(await p.isHidden('#kind'));
  const icons=await p.locator('.illusion img').evaluateAll(async imgs=>{
    for(const i of imgs)i.loading='eager';
    await Promise.all(imgs.map(i=>i.decode()));
    return imgs.map(i=>i.naturalWidth&&i.src);
  });
  assert(icons.every(Boolean));
  assert.equal(new Set(icons).size,79);
  for(const q of ['煞能腐蚀','220765','250776','附魔 ID 8246']){
    await search(q);
    assert.equal(await p.locator('.illusion').count(),1);
    assert.equal(await p.innerText('.illusion strong'),'煞能腐蚀');
  }
  await p.click('.illusion summary');
  assert.equal(await p.locator('.illusion>div:visible').count(),2);
  for(const id of ['220765','250776'])assert((await p.innerText('.illusion')).includes(id));
  // The details content becomes visible before the browser dispatches 'toggle'.
  await p.waitForFunction(()=>Number([...document.querySelectorAll('#events dt')]
    .find(t=>t.textContent==='查看幻象来源').nextElementSibling.textContent)>0);
  assert.equal(await tally('查看幻象来源'),1);
  await search('莫罗斯');
  assert.equal(await p.innerText('.illusion strong'),'猫鼬');
  await search('没有这个幻象');
  await p.click('#clear');
  assert.equal(await p.locator('.illusion').count(),90);
  assert.equal(p.url(),url+'#/illusions');
  await p.reload();
  await p.waitForSelector('.illusion');
  for(const width of [1366,900,809,390,320]){
    await p.setViewportSize({width,height:780});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px overflow');
  }
  await p.click('[data-scope="looks"]');
  assert.equal(await p.locator('.tile').count(),6);
  await p.close();
  assert.deepEqual(errors,[]);
  console.log('OK retry, 90 illusions, 91 records, 79 icons, search, dual sources, deep link, 320–1366px');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
