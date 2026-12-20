'use strict';
// Exercise both catalogue scopes, including old links and data available only via the local resource pack.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:'+Number(process.argv[2]||55759)+'/';
const bySlot=slot=>'select[data-slot="'+slot+'"]';
const ready='#wardrobe[data-state="ready"] .wr-model canvas';
async function checkLayouts(p){
  for(const width of [1366,1001,900,809,661,390,320]){
    await p.setViewportSize({width,height:780});
    for(let page=1;page<=5;page++){
      if(page>1)await p.click('#fx-next');
      const result=await p.evaluate(()=>{
        const cards=[...document.querySelectorAll('.illusion:not([hidden])')];
        const measure=()=>cards.map(card=>{
          const box=card.getBoundingClientRect();
          const bottom=card.querySelector('.fx-numbers').getBoundingClientRect();
          return [box.width,box.height,box.left,box.top,bottom.top-box.top].map(Math.round);
        });
        const base=measure();
        const press=i=>cards[i].querySelector('summary').click();
        const same=()=>JSON.stringify(base)===JSON.stringify(measure());
        press(0);
        const single=same();
        for(let i=1;i<cards.length;i++)press(i);
        const all=same();
        const widths=cards.every(card=>card.scrollWidth<=card.clientWidth&&
          [...card.querySelectorAll('td,th,.fx-origins')].every(el=>el.scrollWidth<=el.clientWidth));
        const count=cards.filter(c=>c.querySelector('table').offsetHeight>0).length;
        cards.forEach((_,i)=>press(i));
        return {count,single,all,widths,restored:same(),uniform:new Set(base.map(row=>[row[0],row[1],row[4]].join())).size,
          fits:document.documentElement.scrollWidth<=innerWidth};
      });
      assert.deepEqual(result,{count:page===5?3:20,single:true,all:true,widths:true,restored:true,uniform:1,fits:true},width+'px page '+page);
    }
    await p.fill('#search','猫鼬');
    await p.fill('#search','');
  }
}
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
  assert.equal(await p.locator('.illusion').count(),83);
  assert.equal(await p.locator('.fx-origins p').count(),84);
  assert.equal(await p.locator('.fx-numbers tbody tr').count(),84);
  for(const [channel,ids] of [['节日',[19,30,36,103]],['阵营声望',[21,28,65,68,69,72]],['盟约',[66,67,70,71]]]){
    await p.selectOption('#fx-source',channel);
    assert.deepEqual(await p.locator('.illusion').evaluateAll(nodes=>nodes.map(n=>+n.dataset.illusion)),ids);
  }
  await p.selectOption('#fx-source','');
  for(const name of ['毒液','冰锋符文','大地生命','火舌','冰封','石化','风怒']){
    await search(name);
    assert.equal(await p.locator('.illusion strong').count(),0,name);
  }
  for(const [q,n] of [['冬幕节',2],['仲夏火焰节',2],['名望达到 36',4],['时空畸体',1],['荣耀印记',2],['被窃的礼物',2],['烈毒',1]]){
    await search(q);
    assert.equal(await p.locator('.illusion').count(),n,q);
  }
  await search('');
  assert.equal(await tally('查看幻象来源'),0);
  assert(await p.isHidden('#kind'));
  const icons=await p.locator('.illusion img').evaluateAll(async imgs=>{
    for(const i of imgs)i.loading='eager';
    await Promise.all(imgs.map(i=>i.decode()));
    return imgs.map(i=>i.naturalWidth&&i.src);
  });
  assert(icons.every(Boolean));
  assert.equal(new Set(icons).size,72);
  for(const q of ['煞能腐蚀','220765','250776','附魔 ID 8246']){
    await search(q);
    assert.equal(await p.locator('.illusion').count(),1);
    assert.equal(await p.innerText('.illusion strong'),'煞能腐蚀');
  }
  assert.equal(await p.locator('.fx-origins p:visible').count(),2);
  assert.equal(await p.locator('.fx-numbers table:visible').count(),0);
  await p.locator('.illusion summary').press('Enter');
  assert.equal(await p.locator('.fx-numbers tbody tr:visible').count(),2);
  for(const id of ['220765','250776'])assert((await p.innerText('.illusion')).includes(id));
  // The details content becomes visible before the browser dispatches 'toggle'.
  await p.waitForFunction(()=>Number([...document.querySelectorAll('#events dt')]
    .find(t=>t.textContent==='查看幻象来源').nextElementSibling.textContent)>0);
  assert.equal(await tally('查看幻象来源'),1);
  await p.locator('.illusion summary').press('Space');
  assert(await p.isHidden('.fx-numbers table'));
  assert.equal(await tally('查看幻象来源'),1);
  await search('莫罗斯');
  assert.equal(await p.innerText('.illusion strong'),'猫鼬');
  await search('没有这个幻象');
  await p.click('#clear');
  assert.equal(await p.locator('.illusion').count(),83);
  assert.equal(p.url(),url+'#/illusions');
  await p.reload();
  await p.waitForSelector('.illusion');
  await checkLayouts(p);
  await p.click('[data-scope="looks"]');
  assert.equal(await p.locator('.tile').count(),6);
  await p.close();
  assert.deepEqual(errors,[]);
  console.log('OK retry, 83 illusions, 84 records, 72 icons, groups, search, dual sources, deep link, 320–1366px');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
