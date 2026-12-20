'use strict';
// Uses the repo SDK and CloudSync with a synthetic, local-only session.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),{create}=require('./preview.cjs');
async function exercise(){
 const t=await create({realSdk:true,sharedRoot:__dirname});
 let browser,p;
 try{
  browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:926,height:909}});
  p=await ctx.newPage();p.setDefaultTimeout(8000);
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
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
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
  await p.setViewportSize({width:390,height:844});
  for(const url of ['#guides','#mine','#editor/'+copy]){
   await p.goto(t.origin+'/guides/'+url);
   await p.waitForSelector(url.includes('editor')?'#content':url==='#guides'?'#results':'.reading-tabs');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url+' overflow');
  }
  console.log('OK · actual CloudSync + local SDK session, terms absent, offline refresh, revision conflict → save as, rapid navigation, 390px');
 }catch(e){
  if(p)console.log(p.url(),await p.evaluate(()=>[document.querySelector('#saved')?.textContent,document.querySelector('#notice')?.textContent,document.body.innerText.slice(0,90)]));
  throw e;
 }finally{await browser?.close();await t.close();}
}
exercise().catch(e=>{console.error(e.stack?.slice(0,450));process.exitCode=1;});
