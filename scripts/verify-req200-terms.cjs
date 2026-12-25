'use strict';
// Offline regression. Use --browser for local Chromium, --guides for the
// isolated REQ-178 PostgreSQL fixture (WB_PGLITE_PATH). No production traffic.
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
    assert.equal(await p.locator('.wt-tip-origin a').getAttribute('href'),sources[0].original);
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
    assert.equal(await p.locator('article [data-wt-source][target="_blank"]').first().getAttribute('href'),sources[1].original);
    await p.locator('article [data-wt-source][href^="/blue-news/"]').first().click();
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
async function checkProjection(){
  const {publicGuides}=require('../lib/terms/guides.cjs');
  const guideId='00000000-0000-4000-8000-000000000001',href='/guides/#post/'+guideId;
  const make=(...refs)=>({guideId,href,title:'A',versionId:'4',
    references:refs.map((ref,i)=>({ref,key:'r'+i,blockId:'p1'}))});
  const bad=make(...['edition','branch','version','id','type','revision','variant'].map(k=>({...current.ref,[k]:'x'})));
  const calls=[];
  const write=async(method,url,args)=>{
    calls.push(args.p_input.offset);
    assert.equal(method,'POST');assert.equal(url,'/rest/v1/rpc/guide_command');
    assert.equal(args.p_actor,null);assert.equal(args.p_action,'references');
    const rows=args.p_input.offset?[make(current.ref,old.ref),make(current.ref,old.ref)]:Array(100).fill(bad);
    return {status:200,body:{rows}};
  };
  const expected={title:'A',href:href+'/ref/r1/4',change:resolve([old.ref]).items[0].change};
  assert.deepEqual(await publicGuides(write,current.ref),{items:[expected]});assert.deepEqual(calls,[0,100]);
  assert.deepEqual(await publicGuides(write,skill.ref),{items:[]});
  const invalid=make(old.ref);invalid.references[0].key='../test';
  assert.deepEqual(await publicGuides(async()=>({status:200,body:{rows:[invalid,bad,make(current.ref),
    {...make(old.ref),href:'https://example.org'}]}}),old.ref),{items:[]});
  await assert.rejects(publicGuides(async()=>({status:503}),current.ref));
  console.log('PASS public projection paging, duplicates, identity, revision direction, failure');
}
async function guideJourney(){
  const {create}=require('../test/guides/preview.cjs');
  const t=await create({sharedRoot:root});
  const id=require('node:crypto').randomUUID();
  const url=term=>t.origin+term.href.replace('/library/terms/','/api/terms/guides/');
  async function lookup(term){
    const r=await fetch(url(term));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return (await r.json()).items;
  }
  let revision=0,chrome;
  async function commit(op,fields={}){
    const role=['approve','publish','withdraw'].includes(op)?'staff':'author';
    const {data,status}=await t.api(role,op,{id,revision,...fields});
    assert.equal(status,200,op+' '+JSON.stringify(data));revision=data.revision;
  }
  const doc=(title,ref)=>({title,cls:'死亡骑士',spec:'冰霜',specId:251,origin:'original',blocks:[
    ...Array.from({length:40},(_,i)=>({id:'p'+i,tag:'p',children:['仅隔离测试正文 '+i]})),
    {id:'b1',tag:'p',children:[{tag:'ref',key:'r_1',text:'凛风冲击',ref},' 和 ',{tag:'ref',key:'r-2',text:'凛风冲击',ref}]},
    ...Array.from({length:20},(_,i)=>({id:'s'+i,tag:'p',children:['下文 '+i]}))
  ]});
  const approve=()=>commit('approve',{checks:[true,true,true],evidence:'private-evidence'});
  try{
    await commit('save',{doc:doc('测试 <标题>',old.ref)});
    assert.deepEqual(await lookup(old),[]);
    await commit('submit');await approve();assert.deepEqual(await lookup(current),[]);
    await commit('publish');
    const href='/guides/#post/'+id+'/ref/r_1/'+revision;
    const hit={title:'测试 <标题>',href,change:resolve([old.ref]).items[0].change};
    assert.deepEqual(await lookup(current),[hit]);assert.deepEqual(await lookup(old),[hit]);assert.deepEqual(await lookup(skill),[]);
    if(process.argv.includes('--browser')){
      chrome=await require('playwright-core').chromium.launch({channel:'chrome'});
      const p=await chrome.newPage({viewport:{width:1240,height:720}});
      p.setDefaultTimeout(6000);
      const errors=[],events=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>r.request().url().startsWith(t.origin+'/')?r.continue():r.abort());
      await p.exposeFunction('takeEvent',(...args)=>events.push(args));
      await p.addInitScript(()=>{localStorage.testRole='guest';document.addEventListener('DOMContentLoaded',()=>{
        window.WBTrack.event=window.takeEvent;
      })});
      await p.route('**/api/terms/guides/**',r=>r.fulfill({status:503}),{times:1});
      await p.goto(t.origin+current.href);
      await p.getByText('重新查找').click();
      const link=p.locator('.wt-guides li > a');
      await link.waitFor();assert.equal(await link.innerText(),hit.title);
      assert.match(await p.innerText('.wt-guides'),/50% → 30%/);
      await link.click();await p.waitForURL(t.origin+href);
      const mark=p.locator('.wt-cited.wt-updated');await mark.waitFor();
      assert.equal(await mark.getAttribute('data-ref'),'r_1');
      const box=await mark.boundingBox();assert.ok(box.y>0&&box.y<720);
      await mark.focus();await p.keyboard.press('Enter');await p.keyboard.press('Enter');
      await p.waitForURL(t.origin+old.href);await link.waitFor();
      await p.goBack();await p.locator('.post .wt-mark').first().waitFor();
      await p.waitForFunction(()=>window.scrollY>600);
      await p.evaluate(()=>scrollTo(0,0));await p.goForward();await link.waitFor();
      await p.goBack();await p.locator('.post .wt-mark').first().waitFor();
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.equal(await p.evaluate(()=>scrollY),0);
      await p.goto(t.origin+href.split('/ref/')[0]);await p.locator('.post').waitFor();
      assert.equal(await p.locator('.wt-cited').count(),0);
      assert.deepEqual(events.filter(a=>a[0]==='terms_guide'),[['terms_guide']]);
      assert.deepEqual(errors,[]);
      console.log('PASS public reference link, exact anchor, retry, guest reading, back/forward including y=0, terms_guide once');
    }
    await commit('revise');await commit('save',{doc:doc('修订稿',skill.ref)});
    await commit('submit');assert.deepEqual(await lookup(old),[hit]);assert.deepEqual(await lookup(skill),[]);
    await approve();assert.deepEqual(await lookup(current),[hit]);await commit('publish');
    assert.deepEqual(await lookup(current),[]);assert.deepEqual(await lookup(old),[]);
    const latest=await lookup(skill);assert.equal(latest.length,1);assert.ok(!latest[0].change);
    if(chrome){
      const p=chrome.contexts()[0].pages()[0];
      await p.goto(t.origin+href);await p.getByText('攻略已更新，已打开最新公开版。').waitFor();
      assert.equal(await p.locator('.wt-cited').count(),0);
    }
    await t.db.query("update guide_posts set expires_at=now()-interval '1 hour'");
    assert.deepEqual(await lookup(skill),[]);
    await t.db.query("update guide_posts set expires_at=null");
    assert.deepEqual(await lookup(skill),latest);
    await commit('withdraw');assert.deepEqual(await lookup(skill),[]);
    console.log('PASS real isolated SQL draft, approval, publish, revision, expiry, withdrawal and affected-only old citations');
  }finally{await chrome?.close();await t.close()}
}
async function run(){
  const origin='http://127.0.0.1:'+server.address().port;
  for(const [i,url] of urls.entries()){
    const lines=translations[url].translation.bodyHtml.split('\n');
    for (const row of notes(sources[i].slug))assert.equal(lines.filter(s=>s==='<li>'+row.line+'</li>').length,1);
  }
  assert.equal(search('凛风冲击').items.length,2);
  const compactSkill=entry(frost,1,{compact:true});
  assert.ok(!('costs' in compactSkill)&&!('stats' in compactSkill));
  assert.deepEqual(search('49184',{branch:'live',specId:'251'}).items,[compactSkill]);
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
  assert.deepEqual(await (await api('search?q=49184&branch=live')).json(),{items:[compactSkill],hasMore:false});
  assert.deepEqual(parsed.items[0].entry,skill);
  assert.equal((await post(Array(51).fill(null))).status,400);
  assert.equal((await api('resolve')).status,405);
  assert.equal((await api('resolve',{method:'POST',body:'{}'})).status,415);
  assert.equal((await api('search?q='+'x'.repeat(101))).status,400);
  assert.equal((await fetch(origin+skill.href+'?revision=missing')).status,404);
  for(const item of [skill,...effects.flatMap(t=>[entry(t,0),entry(t,1)])]){
    const row=await fetch(origin+item.href);assert.equal(row.status,200);
    const html=await row.text();
    // Spell numbers, school coefficients and inline skill names have semantic markup.
    if(item.ref.type==='set_effect'){
      const i=sources.findIndex(s=>s.revision===item.ref.revision);
      assert.equal(item.original.replace(/\/t\/[a-z0-9-]+\//,'/t/'),urls[i]);
      assert.equal(html.match(/href="(https:\/\/us\.forums\.blizzard\.com[^"]+)"/)?.[1],item.original);
      for(const s of sources)assert.ok(html.includes('href="'+s.original+'" target="_blank" rel="noopener noreferrer"'));
      assert.ok(!html.includes('国服客户端'));
    }
    const text=html.split('<template data-wt-peeks>')[0].replace(/<[^>]+>/g,'');
    assert.ok(text.includes(item.summary));
  }
  console.log('PASS 4 entries, 7 revisions, both source translations and API checks');
  await checkProjection();
  if(process.argv.includes('--browser'))await browser(origin);
  if(process.argv.includes('--guides'))await guideJourney();
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();server.closeAllConnections()}));
