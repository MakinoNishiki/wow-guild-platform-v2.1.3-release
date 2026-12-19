'use strict';
// Uses fresh, isolated browser profiles. Never opens a production URL.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {items}=require('./catalog.json');
const looks=items.filter(row=>row.variants.some(v=>v.appearance&&v.source));
const excluded=items.filter(row=>!looks.includes(row));
const port=Number(process.argv[2])||55759;
const full=port!==55758;
const url='http://127.0.0.1:'+port+'/';
const ready='#wardrobe[data-state="ready"]';
const errors=[];
const tab=(name)=>'[data-scope="'+name+'"]';
const tile=(id)=>'#tiles [data-item="'+id+'"]';
const shown=p=>p.locator('#tiles .tile').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.item)));
const dye=(n)=>'[data-source="'+n+'"]';
const slot=name=>'select[data-slot="'+name+'"]';
const value=(p,key)=>p.locator(key).inputValue();
const text=(p,key)=>p.locator(key).innerText();
const waitReady=async p=>{await p.waitForSelector(ready);assert.equal(await p.locator('.wr-model canvas').count(),1)};
const close=async p=>{await p.click('[data-exit]');await p.waitForSelector('#wardrobe',{state:'detached'})};
const fits=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth
  &&[...document.querySelectorAll('.tile,#detail,#stage,.tools,.wardrobe')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)));
async function page(browser,width,height=830,href=url) {
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/THREE\.WebGLProgram|GL_INVALID/.test(m.text()))errors.push(m.text())});
  p.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())});
  await p.route('**/*',route=>{
    if(route.request().url().startsWith(url)) return route.continue();
    errors.push('off-site request');return route.abort();
  });
  p.setDefaultTimeout(16000);
  await p.goto(href);
  await p.waitForSelector('#library');
  return p;
}
function tally(p,name) {
  return p.evaluate(name=>Number([...document.querySelectorAll('#events dt')].find(n=>n.textContent===name).nextElementSibling.textContent),name);
}
async function browse(browser) {
  const p=await page(browser,1366,768);
  assert.equal(looks.length,6);
  assert.equal(excluded.length,7);
  const served=await (await fetch(url+'catalog.json')).json();
  assert.deepEqual(served.items.map(row=>row.id),looks.map(row=>row.id));
  assert.deepEqual(await shown(p),looks.map(row=>row.id));
  assert.deepEqual(await p.locator('[data-scope]').evaluateAll(nodes=>nodes.map(n=>n.dataset.scope)),['looks','illusions']);
  assert.doesNotMatch(await text(p,'#library'),/全部掉落|件掉落/);
  assert.deepEqual(await p.locator('#kind optgroup[label="按部位"] option').allTextContents(),
    ['头部','肩部','背部','胸部','衬衣','战袍','腕部','手部','腰部','腿部','脚部','主手','副手']);
  for(const [label,types] of Object.entries({
    单手武器:['单手斧','单手锤','单手剑','匕首','拳套','战刃'],
    双手武器:['双手斧','双手锤','双手剑','长柄武器','法杖'],
    远程武器:['弓','弩','枪械','魔杖'],副手装备:['盾牌','副手物品']
  }))assert.deepEqual(await p.locator('#kind optgroup[label="'+label+'"] option').allTextContents(),types);
  // An archived boss drop without a wearable appearance must not surface through search either.
  for(const row of excluded){
    assert.equal(await p.locator('[data-item="'+row.id+'"]').count(),0);
    for(const term of [row.name,String(row.id)]){
      await p.fill('#search',term);
      assert.deepEqual(await shown(p),[]);
      assert(await p.isHidden('#detail'));
    }
  }
  await p.fill('#search','');
  await fits(p);
  await p.waitForSelector('#model canvas');
  for(const action of ['in','out','reset']) await p.click('#model-actions [data-view='+action+']');
  await p.locator('#model canvas').press('ArrowLeft');
  const first=p.locator('#tiles .tile').first();
  await first.hover();await p.mouse.down();await p.mouse.up();await first.focus();
  assert(await first.evaluate(n=>n===document.activeElement));
  assert(await p.isVisible('#sources'));
  assert.equal(await tally(p,'展开来源'),0);
  await p.click('#locate');
  assert(await p.isHidden('#sources'));
  assert.equal(await tally(p,'展开来源'),0);
  await p.click('#locate');
  assert.equal(await tally(p,'展开来源'),1);
  let total=0;
  for(const row of looks) {
    await p.click(tile(row.id));
    assert.equal(await text(p,'#chosen'),row.name);
    assert.equal(await text(p,'#item-number'),'物品 ID '+row.id);
    for(const v of row.variants){
      await p.click(dye(v.source));
      assert.equal(await p.locator('.dye[aria-pressed=true]').innerText(),v.difficulty);
      const cloth=full&&['胸部','腿部'].includes(row.slot);
      const file='models/'+(1000000+v.source)+(cloth?'-plain':full?'-lit':'')+'.jpg';
      assert.equal(await p.locator('.tile[aria-pressed=true] img').getAttribute('src'),file);
      assert.equal(await p.locator('#portrait').getAttribute('src'),file);
      const desc=await text(p,'#sources');
      assert(await p.isVisible('#sources'));
      assert(!desc.includes('获取途径待核对'));
      for (const other of v.others.filter(o=>!o.boss)) {
        const route = {271456:'毒铸雕像',271513:'毒咒圣像',271493:'毒锻神像',271563:'毒织遗物'}[other.id];
        assert(route && desc.includes('烈毒之渊') && desc.includes('「'+route+'」兑换'));
      }
      for(const field of [row.id,v.source,v.appearance,v.difficulty+'难度',row.boss,'基希克斯破封',...v.others.map(o=>o.name)]) assert(desc.includes(field));
      assert(p.url().endsWith('/'+row.id+'/'+v.source));
      assert(await p.locator('#try').isEnabled());
      if(full){
        await p.waitForSelector('#model-actions:visible');
        assert.equal(await p.isHidden('#light'),cloth);
        if(!cloth)assert.equal(await p.getAttribute('#light','aria-pressed'),'true');
        assert.equal(await p.locator('#model canvas').count(),1);
        const effect=cloth?'无自发光':row.slot==='手部'?'护手纹路微光':'客户端光效贴图';
        assert((await text(p,'#model-note')).includes(effect));
      }
      else if(row.type.endsWith('剑')) await p.waitForSelector('#model canvas');
      else await p.waitForSelector('#portrait:visible');
      await p.waitForFunction(()=>[...document.querySelectorAll('.tile img,.dye img,#portrait')].every(i=>i.complete&&i.naturalWidth>0));
      total++;
    }
  }
  assert.equal(total,24);
  await p.fill('#search','127597');
  assert.equal(await text(p,'#chosen'),'圣洁骑士的凰刃');
  assert.equal(await text(p,'.dye[aria-pressed=true]'),'史诗');
  await p.fill('#search','陨落之王萨哈达尔');
  assert.equal(await p.locator('#tiles .tile').count(),1);
  const priorEmpty=await tally(p,'搜索无结果');
  await p.fill('#search','<img onerror=alert(1)>');
  assert(await p.isVisible('#empty'));assert(await p.isHidden('#detail'));
  await p.click('#clear');
  assert.equal(await tally(p,'搜索无结果'),priorEmpty+1);
  await p.selectOption('#kind','护甲');
  assert.equal(await tally(p,'切换分类'),1);
  assert.equal(await p.locator('#tiles .tile').count(),4);
  for(const [kind,ids] of Object.entries({
    武器:[280799,281056],主手:[280799,281056],副手:[281056],单手剑:[281056],双手剑:[280799],腿部:[281235]
  })){
    await p.selectOption('#kind',kind);
    assert.deepEqual(await shown(p),ids);
  }
  await p.click('#reset');await p.click(tab('looks'));
  await p.click('#locate');
  await p.click(tile(281238));
  await p.click('#try'); await waitReady(p);
  assert.equal(await p.locator('#wr-race option').count(),26);
  assert(await p.locator('#wr-race option[value="37"]').evaluate(n=>n.disabled&&n.matches(':disabled')));
  assert.match(await text(p,'#wr-fit-note'),/机械侏儒/);
  await close(p);
  assert.equal(await tally(p,'预览失败'),0);
  await p.close();
  console.log('OK 1366x768 | 6 appearances, 7 non-wearables excluded, 24 variant links, 28 shared references, 13 slots, weapon types, camera, blocked gloves');
}
async function variants(browser){
  const p=await page(browser,1280,800);
  let total=0;
  for(const row of items) {
    const variants=row.variants.filter(v=>v.source);
    if(!variants.length)continue;
    await p.click(tile(row.id));
    for(const v of variants) {
      await p.click(dye(v.source));
      await p.click('#try');await waitReady(p);
      const target=slot(['单手','双手'].includes(row.slot)?'主手':row.slot);
      assert.equal(await value(p,target),String(1000000+v.source));
      assert.equal(await text(p,target+' option:checked'),row.name+' · '+v.difficulty);
      await close(p);
      assert.equal(await text(p,'.dye[aria-pressed=true]'),v.difficulty);
      total++;
    }
  }
  assert.equal(total,24);
  assert.equal(await tally(p,'试穿成功'),total);
  assert.equal(await tally(p,'预览失败'),0);
  await p.close();
  console.log('OK 1280x800 | all 24 variants open in wardrobe with the matching slot, source ID and colour');
}
async function mix(browser){
  const p=await page(browser,1920,1080);
  await fits(p);
  await p.fill('#search','凰刃');
  await p.click(dye(311707));
  await p.click('#try'); await waitReady(p);
  assert.equal(await value(p,slot('主手')),'1311707');
  await p.selectOption('#wr-race','2');await waitReady(p);
  await p.click('[data-sex="1"]');await waitReady(p);
  await p.selectOption(slot('头部'),'1311838');await waitReady(p);
  await p.selectOption(slot('胸部'),'1311811');await waitReady(p);
  await p.click('.outfit-sources summary');
  await p.waitForSelector('.outfit-sources p:nth-of-type(3)');
  const info=await text(p,'.outfit-sources');
  for(const part of ['圣洁骑士的凰刃','侵蚀巨怪罩帽','具象恐惧护胸','史诗'])assert(info.includes(part));
  await p.click('[data-pane="3"]');await p.fill('.wr-save input','试穿一');await p.click('.wr-save button');
  await p.waitForSelector('.wr-collection span');
  assert.equal(await tally(p,'保存搭配'),1);
  await p.click('[data-share="link"]');
  await p.waitForFunction(()=>document.querySelector('.wr-output textarea').value.includes('?look=WB1.'));
  const href=await value(p,'.wr-output textarea');
  assert(href.startsWith(url+'#/item/281056/311707?look=WB1.'));
  assert(!href.includes('试穿一'));
  await close(p);
  assert.equal(await value(p,'#search'),'凰刃');
  assert.equal(await text(p,'.dye[aria-pressed=true]'),'史诗');
  assert.equal(await tally(p,'试穿成功'),1);
  assert.equal(await tally(p,'切换体型'),2);
  await p.reload();await p.click('#try');await waitReady(p);
  await p.click('[data-pane="3"]');
  assert.equal(await text(p,'.wr-collection span'),'试穿一');
  await p.getByRole('button',{name:'穿上',exact:true}).click();await waitReady(p);
  assert.equal(await value(p,slot('头部')),'1311838');
  assert.equal(await value(p,slot('胸部')),'1311811');
  assert.equal(await value(p,'#wr-race'),'2');
  await p.click('[data-pane="3"]');
  for(const name of ['更新','确认更新','删除','确认删除'])await p.getByRole('button',{name,exact:true}).click();
  assert.equal(await p.locator('.wr-collection span').count(),0);
  await p.keyboard.press('Escape');await p.waitForSelector('#wardrobe',{state:'detached'});
  await p.close();
  const guest=await page(browser,390,844,href);
  await waitReady(guest);
  await fits(guest);
  assert.equal(await value(guest,slot('主手')),'1311707');
  assert.equal(await value(guest,slot('胸部')),'1311811');
  assert.equal(await value(guest,'#wr-race'),'2');
  assert.equal(await guest.getAttribute('[data-sex="1"]','aria-pressed'),'true');
  assert.equal(await tally(guest,'打开分享'),1);
  assert.equal(await guest.locator('.wr-collection span').count(),0);
  await close(guest);await guest.close();
  console.log('OK 1920x1080 → 390x844 | orc body 2, 3-slot mix, save/reload/apply/update/delete, fresh-profile link');
}
async function small(browser) {
  const p=await page(browser,390,720);
  await fits(p);
  await p.locator(tile(281235)).scrollIntoViewIfNeeded();
  const y=await p.evaluate(()=>scrollY);
  await p.click(tile(281235));await fits(p);
  assert.equal(await text(p,'#chosen'),'虚空编织者护腿');
  assert.equal(await text(p,'#item-number'),'物品 ID 281235');
  await p.click('#back');await p.waitForSelector('#tiles');
  await p.waitForFunction(n=>Math.abs(scrollY-n)<5,y);
  assert.equal(await p.locator('#tiles .tile').count(),6);
  await p.selectOption('#kind','护甲');
  await p.click(tile(281239));await p.click('.dye:last-child');
  await p.click('#try');await waitReady(p);await close(p);await p.goBack();
  await p.waitForSelector('#gallery');
  assert.equal(await value(p,'#kind'),'护甲');
  assert.equal(await p.locator('#tiles .tile').count(),4);
  await p.close();
  console.log('OK mobile | armour try-on and list return, category & scroll retained');
}
async function missing(browser) {
  const p=await page(browser,1366,768);
  await p.waitForSelector('#model canvas');
  await p.route('**/models/*.glb',r=>r.abort());
  await p.route('**/models/1311811.jpg',r=>r.abort());
  await p.route('**/models/1311811-plain.jpg',r=>r.abort());
  await p.route('**/models/1311811-lit.jpg',r=>r.abort());
  await p.route('**/wardrobe/assets/1-0-1311811.glb*',r=>r.abort());
  await p.click(tile(281236));await p.click(dye(311811));
  if(full)await p.waitForFunction(()=>document.querySelector('#model-note').textContent.includes('3D 暂不可用'));
  await p.waitForSelector('#portrait.icon');
  assert.equal(await tally(p,'预览失败'),1);
  await p.click(tile(281056));
  await p.waitForFunction(()=>document.querySelector('#model-note').textContent.includes('暂不可用'));
  assert.equal(await tally(p,'预览失败'),2);
  assert(await p.isVisible('#sources'));
  assert.match(await text(p,'#sources'),/虚影尖塔/);
  await p.route('**/wardrobe/index.json*',r=>r.abort());
  await p.click('#try');await p.waitForSelector('#wardrobe[data-state="error"]');
  await p.unroute('**/wardrobe/index.json*');await p.unroute('**/models/*.glb');
  await p.click('[data-retry-view]');await waitReady(p);await close(p);
  assert.equal(await tally(p,'预览失败'),3);
  await p.close();
  console.log('OK failure fallbacks | missing image, unavailable 3D, failed wardrobe index and retry');
}
async function reconnect(browser){
  if(!full)return;
  const link=url+'#/item/281056/311704';
  const p=await page(browser,646,810,link);
  await p.waitForSelector('#light:enabled');
  assert.equal(await text(p,'#chosen'),'圣洁骑士的凰刃');
  const offline=r=>r.abort('internetdisconnected');
  await p.route('**/*',offline);
  await p.click(dye(311707));
  await p.click(dye(311704));
  await p.waitForFunction(()=>document.querySelector('#model-note').textContent.includes('本机预览已断开'));
  await p.unroute('**/*',offline);
  await p.click('#retry-model');
  await p.waitForSelector('#light:enabled');
  await p.waitForFunction(()=>document.querySelectorAll('.dye img').length===4&&
    [...document.querySelectorAll('.dye img')].every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(p.url(),link);
  assert.equal(await p.locator('#model canvas').count(),1);
  assert.equal(await text(p,'.dye[aria-pressed=true]'),'普通');
  assert(await p.isHidden('#retry-model'));
  assert.equal(await tally(p,'重新加载成功'),1);
  await fits(p);await p.close();
  console.log('OK 646x810 | offline, retry, 281056 normal 311704, four dye images, 3D and event');
}
async function lighting(browser){
  if(!full)return;
  const p=await page(browser,1366,820,url+'#/item/281239/311837');
  const motions=[];
  p.on('request',r=>{if(r.url().endsWith('-motion.webp'))motions.push(r.url())});
  await p.waitForSelector('#light:enabled');
  await p.hover(tile(281056));await p.waitForTimeout(300);
  assert.equal(motions.length,0);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.hover(tile(281239));await p.waitForSelector('.glimpse');
  assert.equal(motions.length,1);
  assert(motions[0].endsWith('1311837-motion.webp'));
  await p.click('#light');
  assert.equal(await p.locator('.glimpse').count(),0);
  assert.equal(await p.getAttribute('#light','aria-pressed'),'false');
  assert.equal(await p.getAttribute('#portrait','src'),'models/1311837-plain.jpg');
  assert.equal(await p.getAttribute('#model canvas','data-fx'),'false');
  await p.click('#try');await waitReady(p);
  const fx='input[data-fx]:visible';
  assert(!await p.isChecked(fx));
  assert.equal(await tally(p,'切换装备光效'),1);
  await p.check(fx);
  await p.waitForSelector('.wr-model canvas[data-fx=true]');
  await p.selectOption(slot('胸部'),'1311814');await waitReady(p);
  await p.click('[data-pane="2"]');
  assert((await text(p,'.wr-fx-note')).includes('护胸、护腿保留原有材质'));
  assert(await p.isChecked(fx));
  assert.equal(await tally(p,'切换装备光效'),2);
  const download=p.waitForEvent('download');
  await p.click('[data-photo]');
  const photo=await download;
  assert.equal(await photo.failure(),null);
  assert(require('node:fs').statSync(await photo.path()).size>8192);
  await close(p);
  await p.click('#light');
  await p.evaluate(()=>{for(let i=0;i<4;i++)document.querySelectorAll('.dye')[i].click()});
  await p.waitForSelector('#light:enabled');
  assert.equal(await p.locator('#model canvas').count(),1);
  assert.equal(await p.getAttribute('#portrait','src'),'models/1311838-lit.jpg');
  assert.equal(await tally(p,'预览失败'),0);
  await p.close();
  console.log('OK lighting | hover, reduced motion, on/off, wardrobe state, stats, photo, fast switches');
}
(async()=>{
  assert.equal((await fetch(url+'api/supabase-config')).status,404);
  assert.equal((await fetch(url+'preview.cjs')).status,404);
  assert.equal((await fetch(url,{method:'POST'})).status,404);
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    for(const test of [reconnect,lighting,browse,mix,small,missing,variants]) {
      if(process.argv[3]&&process.argv[3]!==test.name)continue;
      await test(browser);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
