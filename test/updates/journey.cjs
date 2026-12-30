'use strict';
// 只连接专用隔离测试库。不复用 55986 或 55995 运营体验端口。
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {artwork}=require('../../js/updates.js');
const port=Number(process.argv[2]||55987);
assert([55987,55996,55999,56224].includes(port),'请使用专用的本机公告测试库');
const root='http://127.0.0.1:'+port+'/';
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const ctx=await b.newContext({viewport:{width:1366,height:900}});
 await ctx.route(/^https?:/,r=>r.request().url().startsWith(root)?r.continue():r.abort());
 const page=await ctx.newPage();
 const $=s=>page.locator(s),wait=t=>page.waitForTimeout(t);
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',async r=>{if(r.status()>=400)console.log('response',r.status(),r.url().slice(0,111))});
 try{

 const api=async()=> (await (await ctx.request.get(root+'api/updates')).json()).rows;
 const events=async()=>await(await ctx.request.get(root+'__local/events')).json();
 const start=(await events()).length;
 const title='查看幻灭踢的常态消耗 '+Date.now().toString().slice(-6);
 const admin='?role=admin#/admin/updates';
 const ready=async s=>$(s).first().waitFor({state:'visible'});
 const act=async (cmd,needle)=>{
  await $('[data-do='+cmd+']').click();
  if(needle)await page.locator('.ua-result').filter({hasText:needle}).waitFor({state:'visible'});
 };
 page.on('dialog',d=>d.accept());
 await page.goto(root+admin);await ready('#up-title');
 await act('new');
 const artClass=$('[name=artClass]');
 const selected=async()=>Number(await $('[name=art]:checked').getAttribute('value'));
 const showsArt=async (card,id)=>assert.equal(await card.evaluate(el=>el.style.getPropertyValue('--wu-art')),
   'url(/guides/art/'+id+'.webp)');
 assert.equal(await $('select[name=artClass] option').count(),13);
 assert.equal(await selected(),71);
 let art=71,artChanges=0;
 for(const group of artwork){
  await artClass.selectOption(group.key);
  assert.equal(await $('.ua-art-option').count(),group.ids.length);
  assert.equal(await $('.ua-art-option:has(small) input').getAttribute('value'),String(group.defaultId));
  await showsArt($('.ua-mini .wu-card'),art);
  for(const id of group.ids){
   const label=$('.ua-art-option:has([value="'+id+'"])');
   assert.deepEqual(await label.locator('img').evaluate(async img=>{
    await img.decode(); return [img.naturalWidth,img.naturalHeight];
   }),[1056,416]);
   await label.click();
   if(id!==art)artChanges++;
   art=id;
   assert.equal(await selected(),id);
   await showsArt($('.ua-mini .wu-card'),id);
  }
 }
 await $('[name=art]:checked').click();
 await artClass.selectOption('DRUID');
 for(const width of [390,810,1050,1366]){
  await page.setViewportSize({width,height:900});
  assert(await $('.ua-art').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert(await $('.ua-art-picture').first().evaluate(el=>el.clientHeight>25&&el.clientWidth>55));
 }
 await showsArt($('.ua-mini .wu-card'),art);
 assert.equal(await $('[name=art]:checked').count(),0);
 console.log('artwork classes, selections, effective changes',artwork.length,40,artChanges);
 await $('#up-title').click();await page.keyboard.insertText(title);await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'up-body');
 await page.keyboard.insertText('选踏风查看消耗。\n说明含 1234 <b>按原文显示</b>');
 await $('.up-pick summary').click();
 const plan='/#/rankings/keystone/plan';
 for(const [version,id] of [['v3.21.1','req257-by-name'],['v3.21.0','bug202-armory']]){
  await $('[name=version]').selectOption(version);
  const log=$('[name=pick][value="'+id+'"]');
  await log.check();
  await page.waitForFunction(()=>document.querySelector('#up-target')?.value==='keystone');
  assert.equal(await $('.ua-path [data-do=try]').getAttribute('href'),plan);
  assert.equal(await $('.ua-mini .wu-action').getAttribute('href'),plan);
  await log.uncheck();
  await page.waitForFunction(()=>document.querySelector('#up-target')?.value==='');
 }
 await $('[name=version]').selectOption('v3.17.1');
 await $('[name=pick][value=req200-cost-scope]').check();
 await page.waitForFunction(()=>document.querySelector('#up-target')?.value==='spell-100784');
 await $('[name=version]').selectOption('v3.17.0');
 await $('[name=pick][value=req200-spell-range]').check();
 await page.waitForFunction(()=>document.querySelector('#up-target')?.value==='');
 await $('[data-choice=spell-100784]').click();
 await $('.up-pick summary').click();
 for(const [level,selector] of [['B','#wbUpdateLink'],['A','#wbFeature a'],['S','#wbUrgent a']]){
  await $('[name=level]').selectOption(level);
  const popup=page.waitForEvent('popup');
  await act('home');
  const copy=await popup;
  await copy.locator(selector).waitFor({state:'visible',timeout:8000});
  await copy.locator('#wbUpdateBadge').waitFor({state:'visible',timeout:8000});
  if(level==='B'){
   assert(await copy.locator('#wbUrgent').isHidden());
   assert(await copy.locator('#wbFeature').isHidden());
  }
  assert.equal(await copy.locator('#wbUpdateBadge').innerText(),level==='S'?'重要':'新');
  await copy.locator(selector).click();
  const feature=copy.locator('#wbUpdates .wu-card');
  await feature.waitFor({timeout:8000});
  assert.equal(await feature.locator('h2').innerText(),title);
  await showsArt(feature,art);
  assert.equal(await feature.locator('a').getAttribute('href'),'/library/terms/spell/100784/');
  await copy.close();
 }
 assert(!(await api()).some(r=>r.title===title));
 assert.equal(await $('#up-title').inputValue(),title);
 await act('save','已保存');
 assert(!(await api()).some(r=>r.title===title));
 await page.reload();await ready('.up-row');
 await $('.up-row').filter({hasText:title}).click();
 assert.equal(await $('#up-title').inputValue(),title);
 assert.equal(await selected(),art);
 await act('plan');await act('schedule','已预约');
 assert(await artClass.isDisabled());
 assert(!(await api()).some(r=>r.title===title));
 await act('cancel','已取消');await act('now');await act('publish','已发布');
 const published=(await api())[0];
 assert.equal(published.title,title);
 assert.equal(published.art,art);
 assert(await $('[name=art]:checked').isDisabled());
 console.log('saved/scheduled/cancelled/published',published.refs,published.page.href);
 const player=await ctx.newPage();
 await player.goto(root+'?role=guest#/home');await player.locator('#wbUrgent a').waitFor({timeout:6000});

 await player.locator('#wbUrgent button').click();await player.reload();await player.waitForTimeout(400);
 assert(await player.locator('#wbUrgent').isHidden());
 await player.locator('#wbUpdateLink').click();
 await player.locator('#wbUpdates .wu-card').filter({hasText:title}).waitFor({timeout:5000});
 await showsArt(player.locator('#wbUpdates .wu-card'),art);
 assert.equal(await player.locator('#wbUpdates .wu-card a').getAttribute('href'),published.page.href);
 assert.equal(await player.locator('#wbUpdates .wu-copy p b').count(),0);
 await player.locator('.wu-related summary').first().click();
 await player.locator('#wbUpdateTabs a').last().click();
 const latest=await player.locator('#wbLogVersion option').evaluateAll(options=>options.find(o=>/^v\d+\.\d+\.\d+$/.test(o.value)).value);
 assert.equal(await player.locator('#appVersion').innerText(),latest);
 await player.locator('#wbLogVersion').selectOption('v3.20.0');
 assert.equal(await player.locator('#appVersion').innerText(),latest);
 await player.locator('#wbUpdateLogs button[data-type=feature]').click();
 assert.equal(await player.locator('.changelog-item').count(),1);
 assert.equal(await player.locator('.changelog-card[role=button]').count(),0);
 await player.locator('#wbLogVersion').selectOption('');
 const expandable=player.locator('.changelog-card[role=button]').first();
 await expandable.press('Enter');assert.equal(await expandable.getAttribute('aria-expanded'),'true');

 await player.locator('#wbUpdateTabs a').first().click();await player.locator('#wbUpdates .wu-card').filter({hasText:title}).waitFor();
 await act('withdraw','已撤回');
 assert(!(await api()).some(r=>r.title===title));
 await player.locator('#wbUpdates .wu-card').filter({hasText:title}).waitFor({state:'hidden',timeout:5000});
 await act('delete','已删除');await wait(320);

 const hits=(await events()).slice(start);
 for(const name of ['save','schedule','cancel','publish','withdraw','delete']){
  assert.equal(hits.filter(x=>x.event==='update_admin_'+name&&x.page==='index:update-admin').length,1);
 }
 assert.equal(hits.filter(x=>x.event==='update_admin_preview').length,3);
 assert.equal(hits.filter(x=>x.event==='update_admin_art'&&x.page==='index:update-admin').length,artChanges);
 assert.equal(hits.filter(x=>x.event==='update_home_s').length,1);
 assert.equal(hits.filter(x=>x.event==='update_home_a').length,0);
 await page.goto(root+'?role=admin#/admin/analytics');await ready('#anxPage');
 await $('#anxPage').selectOption('index:update-admin');
 if(await $('#anxExcludeSelf').isChecked())await $('#anxExcludeSelf').uncheck();
 await $('#anxQueryBtn').click();
 const report=$('[aria-label=公告管理统计]');
 await report.waitFor({state:'visible'});
 await wait(400);await report.scrollIntoViewIfNeeded();

 assert.match(await report.innerText(),/保存草稿\s+[1-9]/);
 assert.match(await report.innerText(),/更换背景插画\s+[1-9]/);
 await $('#anxPage').selectOption('index:changelog');await $('#anxQueryBtn').click();
 await ready('[aria-label=管家更新统计]');
 assert.match(await $('[aria-label=管家更新统计]').innerText(),/按版本筛选日志\s+[1-9]/);

 assert.deepEqual(errors,[]);
 console.log("REQ-245 三档预览、管理发布、游客回看与统计核对通过");
 }catch(e){console.error(e.stack);process.exitCode=1}finally{await b.close()}
})();
