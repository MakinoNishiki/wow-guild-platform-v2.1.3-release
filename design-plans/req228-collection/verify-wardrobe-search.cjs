'use strict';
// Isolated profiles. Never touch the user's clipboard, account or saved outfits.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:'+Number(process.argv[2]||55759)+'/';
const initial=origin+'#/item/281235/311819';
const field=slot=>'select[data-slot="'+slot+'"]';
const trigger=slot=>field(slot)+' + .wrs-open';
const ready=page=>page.waitForSelector('#wardrobe[data-state="ready"] .wr-model canvas');
const errors=[];
async function inspect(browser,href,width=809,height=909){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<500});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(16000);
  await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}});
  });
  await page.goto(href);
  if(!href.includes('?look='))await page.click('#try');
  await ready(page);
  await page.waitForSelector(trigger('肩部'));
  return page;
}
async function verify(browser){
  const page=await inspect(browser,initial);
  const search=page.locator('.wrs-bar input');
  const tally=name=>page.locator('#events dt').evaluateAll((rows,name)=>
    +rows.find(row=>row.textContent===name).nextElementSibling.textContent,name);
  const current=slot=>page.inputValue(field(slot));
  const open=slot=>page.click(trigger(slot));
  const list=page.locator('#wrs-list');
  assert.match(await page.innerText(trigger('腿部')),/ID 281235/);
  // Check every visible option against the original values without mutating them.
  const catalog=await (await page.request.get(origin+'catalog.json')).json();
  const ids=new Map(catalog.wardrobeItems.map(row=>[row.key,row.id])),checked=new Set();
  const slots=await page.locator('.wr-slots select').evaluateAll(all=>all.map(x=>x.dataset.slot));
  for(const slot of slots){
    await open(slot);
    const entries=await list.evaluate((node,slot)=>{
      const select=document.querySelector('select[data-slot="'+slot+'"]');
      return [...node.querySelectorAll('[role=option]')].map(row=>[+select.options[row.dataset.index].value,row.querySelector('.wrs-id')?.textContent]);
    },slot);
    assert.equal(entries.length,await page.locator(field(slot)+' option').count());
    for(const [key,label] of entries)if(key){
      const id=ids.get(key);
      assert(id>0&&id<1e6);
      assert.equal(label,'ID '+id);
      checked.add(key);
    }
    await search.press('Escape');
    assert(await page.locator(trigger(slot)).evaluate(button=>button===document.activeElement));
  }
  assert.equal(checked.size,ids.size);
  assert.equal(await tally('试衣间搜索'),0);
  await open('肩部');
  await search.fill('1311819');
  assert(await page.locator('.wrs-popup p').isVisible());
  await search.press('Enter');
  assert.equal(await current('肩部'),'');
  await search.fill('航海家');
  await search.fill('ID 249738');
  assert.equal(await list.locator('li').count(),1);
  await search.press('Enter');
  await ready(page);
  assert.equal(await current('肩部'),'249738');
  assert.match(await page.innerText(trigger('肩部')),/航海家的冬日护肩/);
  assert.equal(await tally('试衣间搜索'),1);
  assert.equal(await tally('试衣间搜索无结果'),1);
  assert.equal(await tally('选中装备并试穿'),1);
  await open('腿部');
  await search.fill('281235');
  assert.equal(await list.locator('li').count(),4);
  await search.press('ArrowDown');
  await search.press('Enter');
  await ready(page);
  assert.match(await page.innerText(trigger('腿部')),/普通/);
  await open('主手');
  await search.fill('圣光之裁');
  await list.getByRole('option').first().click();
  await ready(page);
  assert(await page.isDisabled(trigger('副手')));
  await open('主手');
  await list.locator('li').first().click();
  await ready(page);
  assert.equal(await current('主手'),'');
  assert(await page.isEnabled(trigger('副手')));
  await page.selectOption('#wr-race','37');
  await ready(page);
  await open('手部');
  await search.fill('畸变指挥官');
  assert.equal(await list.locator('[aria-disabled=true]').count(),4);
  const disabled=await list.locator('li').first().boundingBox();
  await page.mouse.click(disabled.x+10,disabled.y+10);
  await search.press('Enter');
  assert.equal(await current('手部'),'');
  await search.press('Escape');
  await page.selectOption('#wr-race','2');
  await ready(page);
  await open('手部');
  await search.fill('护手 史诗');
  await list.locator('li').filter({hasText:'畸变指挥官'}).click();
  await ready(page);
  assert.equal(await current('手部'),'1311830');
  assert.equal(await tally('选中装备并试穿'),4);
  await page.click('[data-pane="3"]');
  await page.fill('.wr-save input','本机检索测试');
  await page.click('.wr-save button');
  await page.waitForSelector('.wr-collection span');
  await page.click('[data-share="link"]');
  await page.waitForFunction(()=>document.querySelector('.wr-output textarea').value.includes('?look=WB1.'));
  const href=await page.inputValue('.wr-output textarea');
  assert(href.startsWith(initial+'?look=WB1.'));
  await page.reload();
  await page.click('#try');
  await ready(page);
  await page.click('[data-pane="3"]');
  await page.getByRole('button',{name:'穿上',exact:true}).click();
  await ready(page);
  assert.equal(await current('手部'),'1311830');
  assert.match(await page.innerText(trigger('肩部')),/249738/);
  await page.close();
  const guest=await inspect(browser,href,390,844);
  assert.equal(await guest.inputValue(field('手部')),'1311830');
  await guest.tap(trigger('肩部'));
  await guest.fill('.wrs-bar input','249862');
  const box=await guest.locator('.wrs-popup').boundingBox();
  assert(box.x>=0&&box.x+box.width<=390&&box.y>0&&box.y+box.height<=844);
  await guest.tap('#wrs-list li');
  await ready(guest);
  assert.equal(await guest.inputValue(field('肩部')),'249862');
  await guest.close();
  assert.deepEqual(errors,[]);
  console.log('PASS',slots.length,'slots,',checked.size,'options,',new Set(ids.values()).size,
    'client IDs, keyboard, disabled bodies, offhand, search counters, save/reload, 390px guest');
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await verify(browser)}finally{await browser.close()}})()
  .catch(e=>{console.error(e);process.exitCode=1});
