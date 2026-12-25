'use strict';
// Isolated article pages -> real track.js -> optional anonymous replay, no production calls.
// Set WB_REQ244_EVENTS to a new file outside this checkout for the dashboard replay test.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {start}=require('../guides/share.cjs');
const pages=require('../../lib/blue-news/pages.cjs');
const root=path.resolve(__dirname,'../..');
async function exercise(){
 const t=await start(), events=[];
 const slug='b'.repeat(32),href='/blue-news/post/'+slug+'/';
 const news=pages.detail({slug,href,title:'职业调整与套装更新',stage:'ptr',summary:'测试服的调整。',product:'retail',source:'美服蓝帖',date:'2026-12-23',payload:{author:'魔兽管家',bodyHtml:'<p>团队副本职业改动。</p>'}},'https://wow.ddctl.com');
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome'});
  for(const [section,url,route] of [['blue-news',t.origin+href+'?from=share',href],['guides',t.url,t.pathname]]){
   const p=await browser.newPage({viewport:{width:1366,height:850},acceptDownloads:true});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(7000);
   await p.addInitScript(()=>{
    localStorage.testRole='guest';
    window.events=[];
    window.__wbTrackTestSink=r=>window.events.push(r);
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
     if(window.denied)throw Error('denied');window.copied=text;
    }}});
   });
   await p.route('**/*',async r=>{
    const {origin,pathname}=new URL(r.request().url());
    if(origin!==t.origin)return r.abort();
    if(pathname===href)return r.fulfill({contentType:'text/html; charset=utf-8',body:news});
    if(['/css/blue-news.css','/js/blueNews.js'].includes(pathname))return r.fulfill({path:path.join(root,pathname)});
    if(pathname.startsWith('/api/blue-news/'))return r.fulfill({json:{replies:[],views:5,comments:0,likes:0}});
    return r.continue();
   });
   await p.goto(url);
   const buttons=p.locator('[data-article-share]'),dialog=p.locator('dialog.wb-article-share');
   await buttons.last().waitFor();assert.equal(await buttons.count(),2);
   const click=k=>dialog.locator('[data-share-action="'+k+'"]').click();
   await buttons.first().click();await click('link');
   const expected='https://wow.ddctl.com'+route+'?from=share';
   assert.equal(await p.evaluate(()=>window.copied),expected);
   await click('copy');const text=await p.evaluate(()=>window.copied);
   assert.ok(text.includes(await p.locator('h1').first().innerText())&&text.endsWith(expected));
   await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   assert.ok(await buttons.first().evaluate(el=>document.activeElement===el));
   await p.setViewportSize({width:390,height:844});
   await buttons.last().click();
   await p.evaluate(()=>{window.denied=true});
   await click('link');assert.equal(await dialog.locator('textarea').inputValue(),expected);
   await click('poster');await dialog.locator('.wb-share-preview img').waitFor();
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth));
   const [download]=await Promise.all([p.waitForEvent('download'),click('download')]);
   assert.equal(await download.failure(),null);await download.delete();
   await click('close');
   await p.evaluate(()=>{window.qrcode=null;});
   await buttons.last().click();await dialog.waitFor();
   assert.ok(await dialog.locator('[data-share-action="poster"]').isDisabled());
   await click('close');
   const rows=await p.evaluate(()=>window.events.filter(r=>r.event.startsWith('article_share_')).map(({page,event,props})=>({page,event,props})));
   assert.deepEqual(rows,'receive open link copy open fallback poster download open error'.split(' ').map(k=>({page:'index:'+section,event:'article_share_'+k,props:{}})));
   assert.deepEqual(errors,[]);events.push(...rows);
   console.log(section,rows.length,'share actions verified');
   await p.close();
  }
  if(process.env.WB_REQ244_EVENTS)fs.writeFileSync(process.env.WB_REQ244_EVENTS,JSON.stringify(events),{flag:'wx'});
 }finally{await browser?.close();await t.close()}
}
exercise().catch(e=>{console.error(e);process.exitCode=1;});
