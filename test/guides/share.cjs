'use strict';
// Disposable SQL 76 + HTTP + Chrome. The actual tracker is redirected to its loopback test sink.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {create}=require('./preview.cjs');
const intro='隔离验证正文，不能出现在分享摘要中。';
const ending='最后一段 <em>转火</em> & "$&"。';

async function start({port=0,origin=port?'http://127.0.0.1:'+port:undefined,title='如何把爆发留给下一次转火？',deck='先在战斗记录里确认下一批目标的出现时间。'}={}){
 const t=await create({port,origin,realTrack:true});
 try{
  const id=randomUUID(),pathname='/guides/post/'+id+'/';
  const doc={title,deck,cls:'战士',spec:'武器',specId:71,tags:['团本','转火'],origin:'original',
   blocks:[{id:'intro',tag:'p',children:[intro]},
    {id:'home',tag:'p',children:[{tag:'a',mode:'card',href:'https://wow.ddctl.com/#/home'}]},
    {id:'end',tag:'p',children:[ending]}]};
  let revision=0;
  for(const [role,op,input] of [['author','save',{doc}],['author','submit'],['staff','approve',{checks:[true,true,true]}],['staff','publish']]){
   const {status,data}=await t.api(role,op,{id,revision,...input});
   assert.equal(status,200,op);revision=data.revision;
  }
  return {...t,id,revision,pathname,url:t.origin+pathname+'?from=share'};
 }catch(e){await t.close();throw e;}
}
module.exports={start};

async function checkArticle(p,t,title){
 assert.equal(p.url(),t.url);
 assert.equal(await p.locator('meta[name="guide-id"]').getAttribute('content'),t.id);
 assert.ok(await p.locator('.post h1').isVisible(),'The landing page must show the article title');
 assert.equal(await p.locator('.post h1').textContent(),title);
 const body=p.locator('.post .bodytext');
 assert.ok(await body.isVisible(),'The article must be readable on the landing page');
 const text=await body.innerText();
 assert.ok(text.includes(intro)&&text.includes(ending),'Keep both the opening and the escaped final paragraph');
 assert.equal(await p.locator('.post em').count(),0);
 assert.equal(await p.locator('#results, #continue, #retry').count(),0);
}

async function directLink(browser,t,title,{role,stall}={}){
 const p=await browser.newPage({javaScriptEnabled:!!role,serviceWorkers:'block'});
 p.setDefaultTimeout(6500);
 const errors=[],intercepted=new Set();
 // Inspect the first render while the interactive article is still in flight.
 let resume;
 const gate=new Promise(resolve=>{resume=resolve;});
 p.on('pageerror',e=>errors.push(e.message));
 try{
  if(role)await p.addInitScript(value=>{
   localStorage.testRole=value;
   window.events=[];
   window.__wbTrackTestSink=event=>window.events.push(event.event);
  },role);
  await p.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==t.origin)return route.abort();
   if(url.pathname==='/api/guides/post')await gate;
   if(['/api/guides/catalog','/api/guides/mine'].includes(url.pathname)){
    intercepted.add(url.pathname);
    if(stall)return; // Keep the request pending until this isolated page closes.
    return route.fulfill({status:503,json:{message:'附加信息暂不可用'}});
   }
   return route.continue();
  });
  const [request,response]=await Promise.all([
   role&&p.waitForRequest(req=>new URL(req.url()).pathname==='/api/guides/post'),
   p.goto(t.url)
  ]);
  assert.equal(response.status(),200);
  assert.equal(response.request().redirectedFrom(),null);
  assert.doesNotMatch(await p.locator('head').innerHTML(),/隔离验证正文|最后一段/);
  await checkArticle(p,t,title);
  if(!role)return;
  assert.equal(new URL(request.url()).searchParams.get('id'),t.id);
  resume();
  const reader=t.accounts[role];
  const button=p.locator(reader?'#actions [data-article-share]':'[data-article-share]').first();
  await button.waitFor();
  assert.equal(await p.evaluate(()=>GuideClient.actor),reader?.id||'');
  await checkArticle(p,t,title);
  await button.click();
  const dialog=p.locator('dialog.wb-article-share');
  await dialog.waitFor();
  assert.equal(await dialog.locator('strong').textContent(),title);
  assert.equal(p.url(),t.url);
  assert.ok(intercepted.has('/api/guides/catalog'));
  assert.equal(intercepted.has('/api/guides/mine'),!!reader);
  assert.deepEqual(await p.evaluate(()=>events.filter(e=>e.startsWith('article_share_'))),['article_share_receive','article_share_open']);
  assert.deepEqual(errors,[]);
 }catch(e){
  throw new Error(role?role+' with '+(stall?'stalled':'failed')+' secondary requests':'JavaScript disabled',{cause:e});
 }finally{resume();await p.close();}
}

async function unavailable(p,url){
 const res=await p.goto(url);
 assert.equal(res.status(),404);
 assert.equal(res.request().redirectedFrom(),null);
 assert.equal(await p.locator('.post, meta[name="guide-id"], meta[property="og:title"], [data-article-share]').count(),0);
 assert.doesNotMatch(await res.text(),/攻略(?:&lt;|<)测试|隔离验证正文|最后一段|摘要|暮钟/);
}

async function exercise(){
 const {chromium}=require('playwright');
 const title='攻略<测试> "$&</title><em> & '+'战'.repeat(32),deck='摘要 "$&" <meta> & '+'副'.repeat(66);
 const t=await start({title,deck});
 let browser;
 try{
  browser=await chromium.launch();
  await directLink(browser,t,title);
  for(const role of ['guest','other']){
   for(const stall of [true,false])await directLink(browser,t,title,{role,stall});
  }
  const context=await browser.newContext({viewport:{width:1366,height:900},acceptDownloads:true});
  const p=await context.newPage(),errors=[];
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   localStorage.testRole='guest';
   window.events=[];
   window.__wbTrackTestSink=value=>window.events.push(value);
  });
  const triggers=p.locator('[data-article-share]');
  const dialog=p.locator('dialog.wb-article-share');
  const click=action=>dialog.locator('[data-share-action="'+action+'"]').click();
  const checkWidth=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const counts=async()=>p.evaluate(()=>events.filter(e=>e.event.startsWith('article_share_')).map(e=>[e.event,e.page,e.props]));
  const entry=action=>['article_share_'+action,'index:guides',{}];
  const expected='https://wow.ddctl.com'+t.pathname;
  await p.goto(t.url);
  await triggers.first().waitFor();
  assert.equal(await triggers.count(),2);
  assert.equal(await p.locator('.post h1').textContent(),title);
  assert.equal(await p.locator('link[rel="canonical"]').getAttribute('href'),expected);
  assert.equal(await p.locator('meta[name="description"]').getAttribute('content'),deck);
  assert.equal(await p.locator('meta[property="og:title"]').getAttribute('content'),title);
  assert.equal(await p.locator('meta[property="article:section"]').getAttribute('content'),'武器战士 · 团本');
  assert.equal(await p.locator('meta[name="author"]').getAttribute('content'),'暮钟');
  const symbol=p.locator('.bodytext .brand-symbol');
  assert.equal(await symbol.getAttribute('src'),'/assets/brand/logo_B_64.png');
  await symbol.evaluate(img=>img.decode());
  assert.deepEqual(await counts(),[entry('receive')]);
  await checkWidth();
  await triggers.first().focus();await p.keyboard.press('Enter');await dialog.waitFor();
  assert.equal(await dialog.locator('strong').textContent(),title);
  assert.equal(await dialog.locator('canvas').count(),1);
  await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  assert.ok(await triggers.first().evaluate(e=>document.activeElement===e));
  await p.setViewportSize({width:390,height:844});
  await checkWidth();
  await triggers.last().click();await dialog.waitFor();
  await checkWidth();
  await click('poster');
  const poster=dialog.locator('.wb-share-preview img');await poster.waitFor();
  assert.deepEqual(await poster.evaluate(e=>[e.naturalWidth,e.naturalHeight]),[1080,1350]);
  const [download]=await Promise.all([p.waitForEvent('download'),click('download')]);
  assert.equal(await download.failure(),null);await download.delete();
  await click('back');await click('close');
  assert.deepEqual(await counts(),['receive','open','open','poster','download'].map(entry));
  await p.evaluate(()=>{location.hash='bookmark';});
  await p.waitForFunction(()=>events.filter(e=>e.event==='guide_post').length===2);
  assert.equal((await counts()).filter(([e])=>e==='article_share_receive').length,1);
  await p.reload();await triggers.first().waitFor();assert.equal(await p.locator('.post h1').textContent(),title);
  await p.locator('#like').click();
  assert.equal(new URL(p.url()).searchParams.get('returnTo'),'/guides/#post/'+t.id);
  await p.goto(t.origin+t.pathname);
  await triggers.first().waitFor();assert.deepEqual(await counts(),[]);
  await p.locator('.crumb a').click();await p.waitForSelector('#results .entry');
  assert.equal(p.url(),t.origin+'/guides/#guides');
  await p.locator('#results .entry').click();await triggers.first().waitFor();
  assert.equal(p.url(),t.origin+'/guides/#post/'+t.id);
  await triggers.first().click();await dialog.waitFor();await click('close');
  assert.deepEqual(await counts(),[entry('open')]);
  await t.db.query("update public.guide_posts set expires_at=now()-interval '1 hour' where id=$1",[t.id]);
  await triggers.first().click();await p.waitForSelector('#retry');
  assert.equal(await triggers.count(),0);assert.equal(await dialog.count(),0);
  assert.deepEqual(await counts(),[entry('open'),entry('error')]);
  await unavailable(p,t.url);
  await t.db.query('update public.guide_posts set expires_at=null where id=$1',[t.id]);
  assert.equal((await p.goto(t.url)).status(),200);
  await triggers.first().waitFor();
  assert.equal((await t.api('staff','withdraw',{id:t.id,revision:t.revision})).status,200);
  await unavailable(p,t.url);
  assert.deepEqual(errors,[]);
  console.log('OK · guide deep link without JS, guest and signed-in sharing despite stalled/failed catalog and mine, escaped head and body, 1366/390, keyboard, PNG, analytics, reload, login, navigation, old hash, expiry and withdrawal');
 }finally{await browser?.close();await t.close();}
}
if(require.main===module)exercise().catch(e=>{console.error(e);process.exitCode=1;});
