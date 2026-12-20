'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),{create}=require('./preview.cjs'),path=require('node:path');
async function exercise(){
 const t=await create();
 let browser,p;
 const events=[],errors=[];
 const shot=async name=>{if(process.env.GUIDE_SHOTS)await p.screenshot({path:path.join(process.env.GUIDE_SHOTS,'guides-'+name+'.png')});};
 try{
  browser=await chromium.launch({headless:true});
  async function screen(role,hash,width=1190){
   const context=await browser.newContext({viewport:{width,height:909},hasTouch:width<=740});
   const page=await context.newPage();page.setDefaultTimeout(5500);
   page.on('pageerror',error=>{console.error('page',error.stack?.slice(0,400));errors.push(error.message);});
   page.on('response',res=>{if(res.status()>=400&&res.url().includes('/api/guides/'))console.log('response',res.status(),res.url().split('/').at(-1));});
   page.on('dialog',dialog=>dialog.accept());
   await page.addInitScript(r=>{localStorage.testRole=r;},role);
   await page.goto(t.origin+'/guides/#'+hash);
   return page;
  }
  const click=s=>p.locator(s).first().click(),fill=(s,v)=>p.locator(s).fill(v),wait=s=>p.waitForSelector(s),select=(s,v)=>p.selectOption(s,v);
  p=await screen('guest','guides',390);
  await wait('#results a[href="#editor"]');
  assert.equal(await p.locator('.columns [data-class]').count(),13);
  assert.equal(await p.locator('.chooser button').count(),13);
  await p.tap('[data-class="德鲁伊"]');
  assert.equal(await p.locator('.column.expanded [data-spec]').count(),4);
  await p.tap('.column [data-spec="102"]');await wait('#showAll');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(await p.evaluate(()=>events.map(([e])=>e).filter(e=>e.startsWith('guide_'))),['guide_job','guide_spec']);
  await p.context().close();
  const author=p=await screen('author','editor');
  await wait('#title');
  await fill('#title','冰霜死亡骑士的转火时机');
  await p.waitForURL('**/guides/#editor/*');
  const id=p.url().split('/').at(-1);
  await select('#job','死亡骑士');await select('#talent','冰霜');
  await click('[data-label="团本"]');await click('[data-label="大秘境"]');
  await fill('#summary','先看目标出现的时点，再决定是否留技能。');
  await click('#content');await p.keyboard.insertText('按时间轴准备转火');
  await click('[data-op=heading]');await wait('#content h2');await click('[data-op=heading]');await wait('#content p');
  await click('[data-op=quote]');await wait('#content blockquote');await p.keyboard.press('End');await p.keyboard.press('Enter');
  await p.keyboard.insertText('比较正式服技能与测试服效果。');
  assert.ok((await p.locator('#content p').last().textContent()).includes('正式服'));
  const terms=await p.evaluate(()=>!!window.WBTerms);
  if(terms){
   for(const label of ['正式服','PTR']){
    await click('#insert');await click('[data-kind=gear]');await fill('#termQuery','凛风冲击');
    await p.locator('#matches button').filter({hasText:label}).first().click();
   }
   await wait('#reading .wt-mark:nth-of-type(2)');
  }
  await click('#insert');await click('[data-kind=link]');await fill('#url','https://www.bilibili.com/video/BV1234567890');await select('#linkMode','card');await click('#putLink');
  await wait('#reading .inline-player');
  await select('#origin','reprint');await fill('#credit','示例原作者');await fill('#source','https://example.org/article');
  await p.setInputFiles('#cover','assets/brand/logo_B_256.png');
  await wait('#cropFrame');await p.locator('#cropFrame').press('ArrowDown');
  await click('#insert');await click('[data-kind=photo]');await p.setInputFiles('#photo','assets/brand/favicon-32.png');
  await wait('#content img[data-photo]');await click('#saveDraft');
  await p.waitForFunction(()=>document.querySelector('#saved')?.textContent.includes('已同步'));
  const work=async()=> (await t.api('author','work',{id},'GET')).data;
  let snapshot=await work();assert.equal(snapshot.doc.media.length,2);
  if(terms)assert.deepEqual(snapshot.doc.references.map(r=>r.ref.type),['spell','set_effect']);
  await p.reload();await wait('#content img[data-photo]');
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await p.context().setOffline(true);
  await fill('#title','冰霜死亡骑士的转火时机与技能');
  await p.reload({waitUntil:'domcontentloaded'});await wait('#title');
  assert.ok((await p.inputValue('#title')).endsWith('与技能'));
  await wait('#content img[src^=blob]');
  await p.context().setOffline(false);
  await p.waitForFunction(()=>document.querySelector('#saved')?.textContent.includes('已同步'));
  assert.ok((await work()).doc.title.endsWith('与技能'));
  await p.reload();await wait('#content img');await shot('editor');
  console.log('OK · author, toolbar, images, link, recovery after offline reload, sync, terms='+terms);
  await click('#submit');await wait('.work');
  assert.equal((await work()).state,'pending');
  const staff=p=await screen('staff','review');
  await click('.work a[href^="#inspect"]');await fill('#note','请核对版本');await click('#return');await wait('.work');
  p=author;await p.reload();await click('.work a[href^="#editor"]');await wait('#content img');
  assert.ok((await p.inputValue('#title')).endsWith('与技能'));
  await click('#submit');await wait('.work');
  p=staff;await p.reload();await click('.work a[href^="#inspect"]');await wait('#proof');await shot('review');
  for(const field of await p.locator('aside input[type=checkbox]').all())await field.check();
  await click('.credit-ledger summary');await fill('[data-credit=biliId]','00001234567890123456');await fill('[data-credit=ngaId]','test-nga');
  await fill('#proof','TEST-001');await click('#approve');await wait('#publish');
  assert.equal((await t.api('','catalog',{},'GET')).data.rows.length,0);
  assert.ok((await p.locator('.inspection .side').textContent()).includes('test-nga'));
  await click('#publish');await wait('.work a[href^="#post"]');
  console.log('OK · return, resubmit, inspect, approve hidden → publish');
  const reader=p=await screen('other','guides');
  await wait('#results .entry');await shot('feed');
  await p.hover('[data-class="死亡骑士"]');await wait('.column [data-spec="251"]');
  await click('[data-class="死亡骑士"]');await click('.column [data-spec="251"]');
  await p.waitForFunction(()=>document.querySelector('#spec')?.value==='冰霜');await fill('#query','UID 10081');await wait('#suggestions a');await p.keyboard.press('Escape');
  await click('#interests');await click('[data-interest=团本]');await wait('#recommend[aria-pressed=true]');
  await click('#results .entry');await wait('#like');
  assert.ok(!(await p.locator('body').textContent()).includes('test-nga'));
  if(terms){
   await wait('.bodytext .wt-mark');await p.locator('.bodytext .wt-mark').first().hover();await wait('.wt-tip');await shot('tooltip');
   await p.keyboard.press('Escape');
   await p.locator('.bodytext .wt-mark').first().focus();await p.keyboard.press('Enter');
   await p.keyboard.press('Enter');await p.waitForURL('**/library/terms/spell/49184/**');await p.goBack();await wait('#like');
  }
  await click('#like');await wait('#like[aria-pressed=true]');await click('#save');
  assert.equal(await p.locator('#add option').count(),1);
  await fill('#add input','副本');await click('#add button');await wait('#save[aria-pressed=true]');
  await fill('#say textarea','一起讨论');await click('#say button');await wait('[data-del]');
  await click('[data-del]');await p.waitForSelector('[data-del]',{state:'detached'});
  await click('#actions a');await wait('.record');await select('#folders','副本');await click('#deleteFolder');
  await p.waitForFunction(()=>document.querySelector('#folders')?.options.length===2&&document.querySelector('.folder-tag')?.textContent==='默认收藏夹');
  await click('[data-drop]');await wait('#undo');await click('#undo');await wait('.record');
  await click('[data-tab=likes]');await wait('.record');await click('[data-tab=history]');await click('#forget');await wait('.blank');
  await p.goto(t.origin);await wait('#wbHomeGuides .entry');await shot('home');
  await click('#wbHomeGuides .entry');await wait('#like[aria-pressed=true]');
  console.log('OK · filters, search, interests, tooltip, like, folders, comments, history, shadow home');
  const guest=p=await screen('guest','post/'+id);
  await wait('#like');assert.equal(await p.isVisible('a.admin'),false);
  await click('nav a[href="#editor"]');await wait('#continue');
  p=author;await p.reload();await click('[data-do=revise]');await wait('#title');await fill('#title','修订版');await click('#saveDraft');
  await p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('已同步'));
  assert.notEqual((await t.api('','post',{id},'GET')).data.article.title,'修订版');
  await click('nav a[href="#drafts"]');await click('[data-do=withdraw]');await wait('[data-do=delete]');
  await click('[data-do=delete]');await wait('.blank');
  assert.equal((await t.api('','references',{},'GET')).data.rows.length,0);
  for(const page of [author,staff,reader,guest])events.push(...await page.evaluate(()=>window.events));
  assert.ok(events.filter(([k])=>k.startsWith('guide_')).length);
  assert.ok(!JSON.stringify(events).includes('暮钟'));assert.deepEqual(errors,[]);
  console.log('OK · guest gates, revise, withdraw, delete, tracking '+new Set(events.map(v=>v[0])).size+' distinct event keys');
 }catch(e){
  if(p){console.error(p.url(),(await p.locator('body').innerText()).slice(-450));await shot('error');}
  throw e;
 }finally{await browser?.close();await t.close();}
}
exercise().catch(e=>{console.error(e.stack?.slice(0,700));process.exitCode=1;});
