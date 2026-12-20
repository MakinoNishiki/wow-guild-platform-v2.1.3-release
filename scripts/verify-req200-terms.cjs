'use strict';
// Offline regression. Use --browser for local Chromium. No production traffic.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const handle=require('../lib/terms/routes.cjs').createTermRoutes(root);
const {entry,frost,effects,sources,resolve,search,notes}=require('../lib/terms/index.cjs');
const translations=require('./blue-news/translations.zh-CN.json');
const pages=require('../lib/blue-news/pages.cjs');
const urls=['https://us.forums.blizzard.com/en/wow/t/2437755/1','https://us.forums.blizzard.com/en/wow/t/2437748/9'];
const paths=sources.map(s=>'/blue-news/post/'+s.slug+'/');
const old=entry(effects[1],0),current=entry(effects[1]),skill=entry(frost);
const server=http.createServer(async(req,res)=>{
  const url=req.url.split('?')[0];
  if(await handle(req,res,url))return;
  const index=paths.indexOf(url);
  if(index>=0) {
    const s=sources[index],translation=translations[urls[index]].translation;
    const markup=pages.detail({slug:s.slug,url:urls[index],product:'retail',stage:'ptr',source:'美服蓝帖',
      href:url,date:s.date,title:translation.title,summary:'',payload:{author:'Blizzard',date:s.date,translation,bodyHtml:''}},'http://127.0.0.1');
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(markup);return;
  }
  if(['/js/wbTerms.js','/css/wb-terms.css','/css/main.css','/css/blue-news.css'].includes(url)){
    res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':'text/css');
    res.end(fs.readFileSync(path.join(root,url)));return;
  }
  res.writeHead(204).end();
});
async function browser(origin) {
  const {chromium}=require('playwright-core');
  const b=await chromium.launch({channel:'chrome'});
  try{
    const p=await b.newPage({viewport:{width:1366,height:768}});
    p.setDefaultTimeout(4500);
    const errors=[],events=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    await p.exposeFunction('collectEvent',(...args)=>events.push(args));
    await p.addInitScript(()=>{window.WBTrack={event:window.collectEvent}});
    await p.goto(origin+paths[0]);
    const echo=p.locator('.wt-mark',{hasText:'凛风冲击'});
    await echo.waitFor();
    assert.equal(await p.locator('.wt-updated').count(),3);
    assert.equal(await p.locator('.wt-mark',{hasText:'虚空之火'}).count(),1);
    await echo.hover();
    assert.match(await p.innerText('.wt-tip'),/50% → 30%/);
    await p.keyboard.press('Escape');await p.locator('.wt-tip').waitFor({state:'hidden'});
    await echo.focus();
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),old.href);
    await p.keyboard.press('Enter');
    await p.waitForURL(origin+old.href);
    assert.match(await p.innerText('article'),/2026-12-04 · 初稿/);
    await p.locator('aside a[href*="spell/49184"]').click();
    assert.doesNotMatch(await p.innerText('article'),/50%|30%/);
    await p.locator('aside a[href*="set_effect"]').click();
    await p.locator('article [data-wt-source]').first().click();
    await p.waitForURL(origin+paths[1]+'#wb-effect-'+effects[1].id);
    await echo.waitFor();
    assert.equal(await p.locator('.wt-mark').count(),3);
    assert.equal(await p.locator('.wt-updated').count(),0);
    await p.goto(origin+'/library/terms/');
    await p.fill('#wt-query','howling blast');
    await p.waitForFunction(()=>document.querySelectorAll('#wt-results .wt-row').length===2);
    assert.equal(await p.locator('#wt-results a').first().getAttribute('href'),skill.href);
    const [result,closed]=await p.evaluate(async ref=>{
      const {items}=await WBTerms.resolve(Array(51).fill(ref));
      const el=document.createElement('span');el.textContent='原文';
      document.body.append(el);
      const unbind=WBTerms.mount(el,items[0],{surface:'guide_reader'});
      el.click();unbind();
      return [items.length,el.outerHTML];
    },old.ref);
    assert.equal(result,51);assert.equal(closed,'<span>原文</span>');
    await p.setViewportSize({width:390,height:844});
    await p.goto(origin+paths[0]);
    await echo.click();
    await p.locator('.wt-tip').waitFor();
    assert.ok(await p.evaluate(()=>document.querySelector('.wt-tip').getBoundingClientRect().right<=innerWidth));
    await p.locator('.wt-tip a').last().click();
    await p.waitForURL(origin+paths[1]+'#wb-effect-'+effects[1].id);
    await p.goto(origin+'/library/terms/');
    await p.route('**/api/terms/search?*',route=>route.fulfill({status:503}),{times:1});
    await p.fill('#wt-query','49184');await p.getByText('重新查询').click();
    await p.waitForFunction(()=>document.querySelectorAll('#wt-results .wt-row').length===2);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    assert.ok(events.every(a=>a.length===1));
    assert.deepEqual([...new Set(events.flat())].sort(),['card','change','detail','error','resolve','search','source'].map(s=>'terms_'+s));
    console.log('PASS two source pages, keyboard, hover, mobile, 51 refs, cleanup, failure retry, 7 event types');
  }finally{await b.close()}
}
async function run(){
  const origin='http://127.0.0.1:'+server.address().port;
  for(const [i,url] of urls.entries()){
    const lines=translations[url].translation.bodyHtml.split('\n');
    for (const row of notes(sources[i].slug))assert.equal(lines.filter(s=>s==='<li>'+row.line+'</li>').length,1);
  }
  assert.equal(search('凛风冲击').items.length,2);
  assert.deepEqual(search('49184',{branch:'live',specId:'251'}).items,[skill]);
  assert.deepEqual(search('Howling Blast',{type:'set_effect',seasonId:'3'}).items,[current]);
  assert.equal(search('49184',{specId:'102'}).items.length,0);
  const refs=[skill.ref,old.ref,current.ref,old.ref,{...current.ref,branch:'live'},{...skill.ref,variant:'x'},null,{...skill.ref,id:49184}];
  const parsed=resolve(refs);
  assert.deepEqual(parsed.items.map(r=>r.status),[...Array(4).fill('ok'),...Array(4).fill('unavailable')]);
  assert.deepEqual(parsed.items[1],parsed.items[3]);assert.equal(parsed.items[1].change.delta,effects[1].delta);
  assert.ok(!parsed.items[0].change&&!parsed.items[2].change);
  const api=(suffix,opt)=>fetch(origin+'/api/terms/'+suffix,opt);
  const post=refs=>api('resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refs})});
  assert.deepEqual(await (await post(refs)).json(),parsed);
  assert.deepEqual(await (await api('search?q=49184&branch=live')).json(),{items:[skill],hasMore:false});
  assert.equal((await post(Array(51).fill(null))).status,400);
  assert.equal((await api('resolve')).status,405);
  assert.equal((await api('resolve',{method:'POST',body:'{}'})).status,415);
  assert.equal((await api('search?q='+'x'.repeat(101))).status,400);
  assert.equal((await fetch(origin+skill.href+'?revision=missing')).status,404);
  for(const item of [skill,...effects.flatMap(t=>[entry(t,0),entry(t,1)])]){
    const row=await fetch(origin+item.href);assert.equal(row.status,200);
    assert.ok((await row.text()).includes(item.summary));
  }
  console.log('PASS 4 entries, 7 revisions, both source translations and API checks');
  if(process.argv.includes('--browser'))await browser(origin);
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();server.closeAllConnections()}));
