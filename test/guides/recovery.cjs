'use strict';
// Uses the repo SDK and CloudSync with a synthetic, local-only session.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),{create}=require('./preview.cjs');
async function exercise(){
 const t=await create({realSdk:true,realTrack:true,sharedRoot:__dirname});
 let browser,p;
 try{
  browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:926,height:909}});
  p=await ctx.newPage();p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{
   window.__wbTrackTestSink=row=>{
    if(!['guide_discard','guide_discard_local'].includes(row.event))return;
    const rows=JSON.parse(sessionStorage.discards||'[]');
    rows.push(row);sessionStorage.discards=JSON.stringify(rows);
   };
  });
  const events=()=>p.evaluate(()=>JSON.parse(sessionStorage.discards||'[]'));
  p.on('pageerror',e=>console.error(e.message));
  await p.goto(t.origin);
  await p.evaluate(user=>localStorage.setItem('wow_raid_supabase',JSON.stringify({user,access_token:'author',token_type:'bearer',
   expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'local-only'})),t.accounts.author);
  await p.goto(t.origin+'/guides/#editor');
  await p.waitForSelector('#content');
  assert.equal(await p.evaluate(()=>!!window.WBTerms),false);
  await p.click('#insert');await p.click('[data-kind=gear]');
  await p.waitForFunction(()=>document.querySelector('#matches')?.textContent.includes('暂不可用'));
  await p.click('#insert');await p.fill('#title','原始稿');
  await p.click('#content');await p.keyboard.insertText('先保留本段文字。');
  await p.click('#saveDraft');await p.waitForFunction(()=>document.querySelector('#saved')?.textContent.includes('已同步'));
  const id=p.url().split('/').at(-1);
  const work=async key=>(await t.api('author','work',{id:key},'GET')).data;
  await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
  await ctx.setOffline(true);await p.fill('#title','离线修订');
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForSelector('#title');
  assert.equal(await p.inputValue('#title'),'离线修订');
  assert.ok((await p.locator('#content').innerText()).includes('先保留本段文字'));
  await ctx.setOffline(false);
  await p.waitForFunction(()=>document.querySelector('#saved')?.textContent.includes('已同步'));
  assert.equal((await work(id)).doc.title,'离线修订');
  const row=await work(id);
  const other={...row.doc,title:'云端另一设备',blocks:[{id:'p',tag:'p',children:['新文字']}]};
  assert.equal((await t.api('author','save',{id,revision:row.revision,doc:other})).status,200);
  await p.fill('#title','本机修订');await p.click('#saveDraft');
  await p.waitForFunction(()=>document.querySelector('#saveDraft')?.textContent.includes('另存'));
  assert.equal((await work(id)).doc.title,'云端另一设备');
  await p.click('#saveDraft');await p.waitForFunction(old=>!location.hash.includes(old)&&document.querySelector('#saved')?.textContent.includes('已同步'),id);
  const copy=p.url().split('/').at(-1);assert.notEqual(copy,id);
  assert.equal((await work(copy)).doc.title,'本机修订');
  await p.fill('#title','跳转前最后一次输入');await p.click('nav a[href="#drafts"]');
  await p.waitForSelector('.work');
  await p.waitForFunction(async key=>(await GuideClient.read('work',{id:key})).doc.title==='跳转前最后一次输入',copy);
  // Another device edits a saved draft while this account has a different recovery copy.
  const backup=async(row,title)=>assert.ok(await p.evaluate(({row,title})=>GuideClient.recovery.put({
   id:row.id,revision:row.revision,doc:{...row.doc,title},local:true,updated:Date.now()
  }),{row,title}));
  const base=await work(copy);
  await backup(base,'本机旧标题');
  assert.equal((await t.api('author','save',{id:copy,revision:base.revision,doc:{...other,title:'云端新标题'}})).status,200);
  await p.reload();
  const local=p.locator('[data-record="'+copy+'"]');
  await local.locator('[data-do=discardLocal]').waitFor();
  assert.match(await local.innerText(),/本机旧标题[\s\S]+云端新标题/);
  assert.equal(await local.locator('[data-do=delete]').count(),0);
  let deletions=0;
  p.on('request',r=>{if(r.url().endsWith('/api/guides/delete'))deletions++;});
  p.once('dialog',d=>d.dismiss());
  await local.locator('[data-do=discardLocal]').click();
  assert.equal(await local.locator('[data-do=discardLocal]').count(),1);
  assert.deepEqual(await events(),[]);
  await backup(base,'另一标签刚修改');
  p.once('dialog',d=>d.accept());
  await local.locator('[data-do=discardLocal]').click();
  await p.getByText('本机备份已变化，请刷新草稿箱后再操作。').waitFor();
  assert.equal(await p.evaluate(key=>GuideClient.recovery.get(key).doc.title,copy),'另一标签刚修改');
  assert.deepEqual(await events(),[]);
  await p.reload();
  await local.locator('[data-do=discardLocal]').waitFor();
  p.once('dialog',d=>d.accept());
  await local.locator('[data-do=discardLocal]').click();
  await local.locator('[data-do=delete]').waitFor();
  assert.equal(await local.locator('h2').innerText(),'云端新标题');
  assert.equal(deletions,0);
  assert.deepEqual((await events()).map(r=>r.event),['guide_discard_local']);
  const current=await work(copy);
  assert.equal(current.doc.title,'云端新标题');
  const cloud=p.locator('[data-record="'+id+'"]');
  p.once('dialog',d=>d.dismiss());
  await cloud.locator('[data-do=delete]').click();
  assert.equal(deletions,0);
  p.once('dialog',d=>d.accept());
  await cloud.locator('[data-do=delete]').click();
  await cloud.waitFor({state:'detached'});
  assert.equal(deletions,1);
  assert.equal((await t.api('author','work',{id},'GET')).status,403);
  const logged=await events();
  assert.deepEqual(logged.map(r=>r.event),['guide_discard_local','guide_discard']);
  for(const r of logged){assert.equal(r.page,'index:guides');assert.deepEqual(r.props,{});}
  if(process.env.WB_REQ178_DRAFT_EVENTS)require('node:fs').writeFileSync(
   process.env.WB_REQ178_DRAFT_EVENTS,JSON.stringify(logged),{flag:'wx'});
  // Server-side deletion returns 403 here. A missing record returns 404.
  await backup(current,'找回本机稿');
  assert.equal((await t.api('author','delete',{id:copy,revision:current.revision})).status,200);
  await p.reload();
  await local.getByText('恢复本机稿').click();
  await p.waitForSelector('#saveDraft');
  assert.equal(await p.inputValue('#title'),'找回本机稿');
  assert.equal(await p.innerText('#offline'),'仅保存在本机');
  assert.match(await p.innerText('#saved'),/原稿不可访问/);
  assert.equal(await p.innerText('#saveDraft'),'另存为新稿');
  assert.equal(await p.isDisabled('#submit'),true);
  await p.click('#saveDraft');
  await p.waitForFunction(old=>!location.hash.includes(old)&&document.querySelector('#saved')?.textContent.includes('已同步'),copy);
  const fresh=p.url().split('/').at(-1);
  assert.equal((await work(fresh)).doc.title,'找回本机稿');
  assert.equal((await t.api('author','work',{id:copy},'GET')).status,403);
  const missing=crypto.randomUUID();
  await backup({...current,id:missing},'缺失原稿');
  await p.goto(t.origin+'/guides/#editor/'+missing);
  await p.waitForSelector('#saveDraft');
  assert.equal(await p.innerText('#saveDraft'),'另存为新稿');
  assert.equal(await p.inputValue('#title'),'缺失原稿');
  const otherPage=await ctx.newPage();
  await otherPage.goto(t.origin+'/guides/#drafts');
  await otherPage.waitForSelector('.work');
  assert.equal(await otherPage.evaluate(key=>!!GuideClient.recovery.get(key),missing),true);
  await otherPage.close();
  console.log('OK · stale title → local-only removal, cloud preserved, 403/404 → recovery and new ID');
  await p.setViewportSize({width:390,height:844});
  for(const url of ['#guides','#mine','#editor/'+fresh]){
   await p.goto(t.origin+'/guides/'+url);
   await p.waitForSelector(url.includes('editor')?'#content':url==='#guides'?'#results':'.reading-tabs');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url+' overflow');
  }
  // Same browser, different account. Neither the editor nor list may expose the previous namespace.
  await p.evaluate(user=>localStorage.setItem('wow_raid_supabase',JSON.stringify({user,access_token:'other',token_type:'bearer',
   expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'local-only'})),t.accounts.other);
  await p.goto(t.origin+'/guides/?switch=1#editor/'+missing);
  await p.waitForSelector('#retry');
  assert.equal(await p.locator('#title').count(),0);
  assert.equal(await p.evaluate(()=>GuideClient.actor),t.accounts.other.id);
  await p.click('nav a[href="#drafts"]');
  await p.waitForSelector('.works .blank');
  assert.equal(await p.locator('.work').count(),0);
  console.log('OK · account switch hides previous recovery records');
  console.log('OK · actual CloudSync + local SDK session, terms absent, offline refresh, revision conflict → save as, rapid navigation, 390px');
 }catch(e){
  if(p)console.log(p.url(),await p.evaluate(()=>[document.querySelector('#saved')?.textContent,document.querySelector('#notice')?.textContent,document.body.innerText.slice(0,90)]));
  throw e;
 }finally{await browser?.close();await t.close();}
}
exercise().catch(e=>{console.error(e.stack?.slice(0,450));process.exitCode=1;});
