'use strict';
// Run against the local preview with the exported race pack. No user session,
// native clipboard, production traffic or real character changes.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const base='http://127.0.0.1:'+Number(process.argv[2]||55787);
const d1=process.argv.includes('--d1');
const folder=d1?'/loot-appearance/':'/collection/';
const report=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-refresh/checks',d1?'d1':'try');
fs.mkdirSync(report,{recursive:true});
const get=async url=>{
  const r=await fetch(base+url);
  assert(r.ok,url);
  return r.json();
};
const slot=s=>'select[data-slot="'+s+'"]';
const ready='#wardrobe[data-state="ready"] .wr-model canvas';
async function inspect(){
  const [menu,wardrobe,hands,gear]=await Promise.all([d1?folder+'appearance.json':'/appearance.json',folder+'wardrobe/index.json',
    folder+'wardrobe/effects/index.json',folder+'gear.json'].map(get));
  const mapped=new Map(gear.map(x=>[x.key,x]));
  assert.equal(wardrobe.characters.length,52);
  assert.equal(new Set(menu.map(x=>x.key)).size,menu.length);
  assert.equal(menu.filter(x=>x.id===268209&&x.inv===21&&x.tryOn).length,4);
  const races=menu.filter(x=>x.sample);
  if(d1){
    assert.deepEqual([new Set(menu.map(x=>x.id)).size,menu.length,races.length],[77,302,184]);
    assert.equal(menu.reduce((n,x)=>n+x.bodyCount,0),15568);
    const expected=new Map(menu.map(x=>[x.key,x.id]));
    for(const g of gear.filter(x=>x.key>1000000))assert.equal(expected.get(g.key),g.id);
    for(const item of [...Object.values(wardrobe.items),...hands.hands])
      if(item.id>1000000)assert(expected.has(item.id));
    for(const c of wardrobe.characters)for(const k of Object.keys(c.equipment))
      if(Number(k)>1000000)assert(expected.has(Number(k)));
  }else{
    assert(races.length>=630);
    assert(new Set(races.map(x=>x.id)).size>=333);
  }
  let supported=0,hidden=0,unverified=0;
  const assets=new Set();
  for(const row of menu){
    assert(row.tryOn&&!row.fixed,row.key);
    assert.equal(mapped.get(row.key)?.id,row.id);
    if(row.glb){
      const hand=hands.hands.find(h=>h.id===row.key);
      assert.equal(hand?.source,row.source);
      assets.add('models/'+row.key+'.glb');
      continue;
    }
    const item=wardrobe.items[row.key];
    assert.equal(item.source,row.source);
    const associated=wardrobe.offers.find(o=>o.id===row.key);
    assert.deepEqual(associated.bodies,item.bodies);
    for(const body of wardrobe.characters){
      const available=item.bodies.includes(body.id),part=body.equipment[row.key];
      assert.equal(available,mapped.get(row.key).bodies?.includes(body.id)??true);
      if(body.hiddenSlots.includes(row.slot)){
        assert(!available);
        if(row.sample)hidden++;
        continue;
      }
      if(!available){if(row.sample)unverified++;continue}
      if(row.sample)supported++;
      assert(part&&(part.mesh||part.cape||part.layers.length),row.key+' '+body.id);
      for(const shape of part.shapes)assert(body.sections.some(s=>s.geo===shape));
      for(const f of [part.mesh,part.cape,...part.layers.map(l=>l.file)].filter(Boolean))assets.add('wardrobe/assets/'+f);
      assets.add('wardrobe/motion/'+body.id+'.bin');
    }
  }
  const queue=Array.from(assets);
  await Promise.all(Array.from({length:8},async()=>{
    while(queue.length){
      const resource=queue.pop();
      const r=await fetch(base+folder+resource,{method:'HEAD'});
      assert(r.ok&&Number(r.headers.get('content-length'))>0,resource);
    }
  }));
  for(const file of ['work/1-0.json','wardrobe/assets/test.glb','items.json','wardrobe/motion/999-0.bin']){
    assert.equal((await fetch(base+folder+file)).status,404);
  }
  console.log({items:new Set(menu.map(x=>x.id)).size,looks:menu.length,supported,hidden,unverified,assets:assets.size});
  assert.deepEqual([supported,hidden,unverified],d1?[9440,128,0]:[32322,438,0]);
  return {menu,wardrobe};
}
async function createPage(browser,width=1366){
  const p=await browser.newPage({viewport:{width,height:width>900?900:844},reducedMotion:'reduce'});
  p.setDefaultTimeout(20000);
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}}));
  p.on('pageerror',e=>{throw e});
  const fr=p.frameLocator('.ap-closet iframe');
  const screenshot=name=>p.screenshot({path:path.join(report,name+'.png')});
  const item=async id=>{await p.goto(base+'/?item='+id+(d1?'#/lootdrop':''));await p.waitForSelector('[data-fit]')};
  const fit=async()=>{await p.click('[data-fit]');await fr.locator(ready).waitFor()};
  const close=async()=>{await fr.locator('[data-exit]').click();await p.waitForSelector('.ap-closet',{state:'detached'})};
  return {p,fr,screenshot,item,fit,close};
}
async function coverage(browser){
  const {p,item,screenshot}=await createPage(browser);
  await p.goto(base+'/#/lootdrop');
  await p.waitForSelector('#dpx-rows button.loot');
  const rows=await p.evaluate(async()=>{
    const menu=await fetch('/loot-appearance/appearance.json').then(r=>r.json());
    const results=[];
    for(const [key,label] of Object.entries({lfr:'随机',normal:'普通',heroic:'英雄',mythic:'史诗'})){
      const choice=document.querySelector('#dpx-rewards [data-choice=difficulty]');
      choice.value=key;
      choice.dispatchEvent(new Event('change',{bubbles:true}));
      let available=0,other=0;
      for(const el of document.querySelectorAll('#dpx-rows button.loot')){
        el.click();
        await new Promise(resolve=>setTimeout(resolve,0));
        const id=Number(el.dataset.id);
        const pick=menu.find(x=>x.id===id&&(x.difficulty===label||x.difficulty==='基础'));
        const select=document.querySelector('#appearance select');
        const fit=document.querySelector('#appearance [data-fit]');
        if((pick&&(+select?.value!==pick.key||!fit||fit.hidden))||(!pick&&(select||fit)))throw Error(id+' '+key);
        if(pick)available++;else other++;
      }
      results.push([available,other]);
    }
    return results;
  });
  assert.deepEqual(rows,Array.from({length:4},()=>[77,46]));
  for(const id of [271092,271093,281235,281056]){
    await item(id);
    await p.click('[data-preview]');
    await p.frameLocator('.ap-view iframe').locator('#ap-reset').waitFor();
    if([271092,271093].includes(id)){
      assert.equal(await p.innerText('.ap-tone span'),'基础外观 · 单一配色');
      assert(await p.isHidden('.ap-tone select'));
    }else await p.locator('#dpx-appearance').waitFor();
    await screenshot('detail-'+id);
  }
  await p.goto(base+'/?item=271681#/lootdrop');
  await p.waitForSelector('#dpx-copy');
  assert.equal(await p.locator('#appearance [data-preview]').count(),0);
  await p.close();
  console.log('OK 123 x 4 detail gates, 2 single-colour and 2 gallery items, D2 hidden');
}
async function renderSamples(browser,menu){
  const {p}=await createPage(browser,430);
  await p.setViewportSize({width:430,height:304});
  const samples=menu.filter(x=>x.difficulty==='普通'||x.difficulty==='基础');
  assert.equal(new Set(samples.map(x=>x.id)).size,77);
  for(const x of samples){
    // Change the document, not just its fragment. Each viewer owns a WebGL context.
    await p.goto(base+folder+'appearance.html?check='+x.key+'#/model/'+x.key,{waitUntil:'domcontentloaded'});
    await p.locator('#ap-reset').waitFor();
    const size=await p.locator('canvas').first().evaluate(c=>[c.width,c.height]);
    assert(size.every(n=>n>0),'Missing WebGL canvas '+x.id);
  }
  await p.close();
  console.log('OK 77 equipment samples initialized in Chrome');
}
async function legacy(browser){
  // Gallery fixture and integrated preview intentionally use separate ports.
  // Copy only these synthetic examples between two isolated browser contexts.
  const gallery='http://127.0.0.1:55878/';
  const old=await browser.newPage();
  await old.route('**/*',r=>r.request().url().startsWith(gallery)?r.continue():r.abort());
  await old.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}}));
  const store='wb.trial.wardrobe.v1';
  const links=[];
  for(const [route,name] of [['#/try/249738','商栈护肩'],['#/item/281056/311707','图鉴凰刃']]){
    await old.goto(gallery+route);
    if(route.startsWith('#/item'))await old.click('#try');
    await old.waitForSelector(ready);
    await old.click('[data-pane="3"]');
    await old.fill('.wr-save input',name);
    await old.click('.wr-save button');
    await old.click('[data-share=link]');
    links.push(await old.inputValue('.wr-output textarea'));
    await old.click('[data-exit]');
    await old.waitForSelector('#wardrobe',{state:'detached'});
  }
  const originals=await old.evaluate(k=>localStorage.getItem(k),store);
  assert.equal(JSON.parse(originals).length,2);
  const {p,fr,item,fit,close}=await createPage(browser);
  await item(268245);
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[store,originals]);
  await fit();
  const at=s=>fr.locator(s);
  for(const [idx,name,part,value] of [[0,'商栈护肩','肩部','249738'],[1,'图鉴凰刃','主手','1311707']]){
    await at('[data-pane="3"]').click();
    const details=at('.ap-legacy');
    if(!await details.evaluate(e=>e.open))await details.locator('summary').click();
    await details.locator('.wr-collection > div').filter({hasText:name}).getByRole('button').click();
    await at('[data-apply]').click();
    await at(ready).waitFor();
    assert.equal(await at(slot(part)).inputValue(),value);
    await at('[data-pane="3"]').click();
    await at('[data-input]').fill(links[idx]);
    await at('[data-inspect]').click();
    assert(await at('[data-apply]').isVisible());
    await at('.wr-save input').fill(name);
    await at('.wr-save button').click();
    await at('.wr-collection:not(.ap-legacy *)').getByText(name,{exact:true}).waitFor();
  }
  await close();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),store),originals);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('wb.loot.wardrobe.v1')).length),2);
  await p.close();
  await old.close();
  console.log('OK shop shoulders and gallery blade, WB1 copies and links, originals unchanged');
}
async function bodies(browser,wardrobe){
  const {p,fr,screenshot,item,fit}=await createPage(browser);
  await item(268209);await fit();
  const axes=fr.locator(slot('主手')+' option').filter({hasText:'阿曼穆索'});
  assert.equal(await axes.count(),4);
  assert.equal(await fr.locator(slot('副手')+' option').filter({hasText:'阿曼穆索'}).count(),0);
  if(d1)assert.equal(await fr.locator(slot('副手')+' option').filter({hasText:'强血者的仪式切肉斧'}).count(),4);
  assert.equal(await fr.locator('#wr-race option').count(),26);
  for(const c of wardrobe.characters){
    if(await fr.locator('#wr-race').inputValue()!==String(c.raceId)){
      await fr.locator('#wr-race').selectOption(String(c.raceId));
      await fr.locator(ready).waitFor();
    }
    if(!await fr.locator('[data-sex="'+c.sex+'"][aria-pressed=true]').count())await fr.locator('[data-sex="'+c.sex+'"]').click();
    const canvas=fr.locator(ready+'[data-character="'+c.id+'"]');
    await canvas.waitFor();
    assert.equal(await canvas.getAttribute('data-hand-points'),'1');
    assert((await canvas.getAttribute('data-equipment')).includes('1306597'));
    if(['1-0','2-1','37-0'].includes(c.id))await screenshot('axe-'+c.id);
  }
  await fr.locator('[data-stow]').check();
  await fr.locator(ready+'[data-hand-points="32"]').waitFor();
  if(!d1)assert.match(await p.textContent('#stats'),/角色试穿 1/);
  await p.close();
  console.log('OK 268209 main-hand only, anchor 1 on 52 bodies, stowed 32');
}
async function quick(browser){
  const {p,fr,screenshot,item,fit,close}=await createPage(browser);
  const at=s=>fr.locator(s),click=s=>at(s).click();
  const action=text=>fr.getByText(text,{exact:true}).click();
  const preview=p.frameLocator('.ap-view iframe');
  const equipped=async frame=>frame.locator('.wr-slots select').evaluateAll(nodes=>
    Object.fromEntries(nodes.filter(n=>n.value).map(n=>[n.dataset.slot,n.value])));
  const loaded=[];
  p.on('request',r=>loaded.push(new URL(r.url()).pathname));
  await item(268209);
  assert(!loaded.some(u=>/\.glb$|\.bin$|wardrobe\//.test(u)));
  await p.click('[data-preview]');
  await preview.locator('#ap-reset').click();
  await p.selectOption('.ap-tone select','1304342');
  await preview.locator('#ap-reset').click();
  await fit();
  assert.equal(await at(slot('主手')).inputValue(),'1304342');
  await at('#wr-race').selectOption('2');
  await at(ready+'[data-character="2-0"]').waitFor();
  await click('[data-sex="1"]');
  await at(ready+'[data-character="2-1"]').waitFor();
  const gear=d1?{头部:271875,肩部:268226,背部:268253,胸部:268221,腕部:268217,手部:268238,腰部:268244,腿部:271878,脚部:268245}:
    {头部:268219,肩部:268246,背部:193712,胸部:193720,腕部:193714,手部:193713,腰部:193722,腿部:193706,脚部:193715};
  const search=async s=>{
    await click(slot(s)+' + .wrs-open');
    await at('.wrs-bar input').fill(String(gear[s]));
    await at('.wrs-option').first().waitFor();
  };
  for(const s of Object.keys(gear)){
    await search(s);
    await at('.wrs-option').first().click();
    await at(ready).waitFor();
  }
  const outfit=await equipped(fr);
  assert.equal(Object.keys(outfit).length,10);
  assert(await at('#wr-race option[value="37"]').evaluate(e=>e.disabled));
  assert.match(await at('#wr-fit-note').textContent(),/机械侏儒|已标灰/);
  await screenshot('mixed');
  console.log('OK lazy-loaded weapon, normal colour, 9 armour slots, race restrictions');
  await click('[data-pane="3"]');
  await at('.wr-save input').fill('本机测试');
  await click('.wr-save button');
  assert.match(await at('.wr-collection').textContent(),/本机测试/);
  await click('[data-share=game]');
  const game=await at('.wr-output textarea').inputValue();
  assert.equal(game.split(',')[12],'304342');
  await click('[data-share=link]');
  const url=await at('.wr-output textarea').inputValue();
  assert(url.startsWith(base+folder+'appearance.html#/room/1304342?look=WB1.'));
  await at('[data-input]').fill(game);
  await click('[data-inspect]');
  await click('[data-apply]');
  await at(ready).waitFor();
  assert.deepEqual(await equipped(fr),outfit);
  if(!d1){
    await p.waitForFunction(()=>document.querySelector('#stats').textContent.includes('导入搭配 1'));
    const stats=await p.textContent('#stats');
    for(const s of ['3D 外观 1','切换外观配色 1','角色试穿 1','保存搭配 1','复制搭配 2','试衣间搜索 9','更换装备 9'])assert(stats.includes(s),s+' '+stats);
    assert(!stats.includes('本机测试')&&!stats.includes('WB1.'));
  }
  console.log('OK import game code, export local link');
  await close();
  await p.reload();await fit();
  await click('[data-pane="3"]');
  await action('穿上');
  await at(ready+'[data-character="2-1"]').waitFor();
  assert.deepEqual(await equipped(fr),outfit);
  await click('[data-pane="3"]');
  for(const text of ['更新','确认更新','删除','确认删除'])await action(text);
  assert(!/本机测试/.test(await at('.wr-collection').textContent()));
  await click('[data-pane="0"]');
  await click('[data-clear-look]');
  await at(ready).waitFor();
  await at('#wr-race').selectOption('37');
  await at(ready+'[data-character="37-1"]').waitFor();
  for(const s of ['手部','脚部','腕部']){
    await search(s);
    assert.equal(await at('.wrs-option[aria-disabled=true]').count(),d1?4:1,s);
    if(s==='腕部')await screenshot('disabled');
    await at('.wrs-bar input').press('Escape');
  }
  await close();
  console.log('OK read persisted look, update/delete, 3 hidden slots');
  const mobile=await createPage(browser,390);
  const requests=[];
  mobile.p.on('request',req=>requests.push(req.url()));
  await mobile.p.goto(url);
  await mobile.fr.locator(ready+'[data-character="2-1"]').waitFor();
  assert.deepEqual(await equipped(mobile.fr),outfit);
  if(d1){
    assert.equal(mobile.p.url(),base+'/?item=268209&difficulty=normal#/lootdrop');
    assert(!requests.some(u=>u.includes('WB1.')||u.includes('/api/track')));
  }else await mobile.p.waitForFunction(()=>document.querySelector('#stats').textContent.includes('打开分享 1'));
  await mobile.screenshot('mobile-share');
  await mobile.close();
  await mobile.p.waitForSelector(d1?'#dpx-sheet.show':'#sheet[open]');
  if(d1)assert.equal(await mobile.p.inputValue('#appearance select'),'1304342');
  await mobile.p.close();
  console.log('OK link reopened in fresh 390px context');
  await item(d1?268217:193714);
  await p.click('[data-preview]');
  await preview.locator('#ap-reset').click();
  assert(/50 种体型/.test(await p.textContent('.ap-tone span')));
  await p.route('**'+folder+'wardrobe/index.json*',r=>r.abort(),{times:1});
  await p.click('[data-fit]');
  await at('#wardrobe[data-state=error]').waitFor();
  await click('[data-retry-view]');
  await at(ready).waitFor();
  if(!d1)assert.match(await p.textContent('#stats'),/试穿失败 1/);
  await close();
  await p.close();
  console.log('OK armour viewer, failed request and retry');
}
(async()=>{
  const quickOnly=process.argv[3]==='quick';
  const pack=!quickOnly&&await inspect();
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    if(d1){await coverage(browser);await legacy(browser)}
    if(d1&&pack&&process.argv.includes('--render'))await renderSamples(browser,pack.menu);
    if(!quickOnly)await bodies(browser,pack.wardrobe);
    await quick(browser);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
