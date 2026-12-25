'use strict';
// Only runs against an explicit local, out-of-tree CN data pack.
// --browser adds a disposable guide DB and no real user or cloud traffic.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {classes,search,resolve,entry,frost}=require('../lib/terms/index.cjs');
assert.ok(classes,'Set WB_TERMS_ROOT to the extracted class directory');
const {rows,heroes,specs,icons,root}=classes;
const sha=b=>createHash('sha256').update(b).digest('hex');
const query=filters=>search('',{type:'spell',browse:'1',...filters});
function all(filters){
  const result=[];
  for(let offset=0;;offset+=24){
    const page=query({...filters,offset});
    result.push(...page.items.map(x=>x.ref.id));
    if(!page.hasMore){
      assert.equal(result.length,page.total);
      assert.equal(new Set(result).size,page.total);
      return result;
    }
  }
}
function audit(){
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'icons-final-audit.json')));
  assert.equal(manifest.build,classes.version);
  assert.equal(manifest.catalog,sha(fs.readFileSync(path.join(root,'classes.json'))));
  assert.deepEqual(new Set(manifest.files.map(f=>f.path)),new Set([...icons].map(i=>'icons/'+i)));
  for(const file of manifest.files){
    const bytes=fs.readFileSync(path.join(root,file.path));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(bytes.length,file.bytes);
    assert.equal(sha(bytes),file.sha256,file.path);
  }
  const expected=rows.map(r=>r.ref.id);
  assert.deepEqual(all({}),expected);
  const passive=all({mode:'passive'}),active=all({mode:'active'});
  assert.equal(active.length+passive.length,rows.length);
  assert.deepEqual(new Set([...active,...passive]),new Set(expected));
  const grouped=rows.filter(r=>r.summary.includes('\n'));
  const specNames=new Set(specs.map(s=>s.name));
  for(const r of grouped)for(const line of r.summary.split('\n')){
    const [names,body]=line.split(' · ');
    assert.ok(body&&names.split('、').every(n=>specNames.has(n)),r.ref.id);
  }
  for(let i=0;i<rows.length;i+=50){
    const batch=rows.slice(i,i+50);
    for(const r of batch){
      assert.ok(r.name&&r.en&&r.summary&&!/[<>$|]/.test(r.summary),r.ref.id);
      assert.equal(search(r.ref.id,{branch:'live'}).items[0].ref.id,r.ref.id);
    }
    assert.deepEqual(resolve(batch.map(r=>r.ref)).items,batch.map(r=>({status:'ok',entry:entry(r)})));
  }
  assert.equal(resolve([{...rows[0].ref,branch:'ptr'}]).items[0].status,'unavailable');
  assert.equal(search('49184').items.length,2);
  assert.equal(search('凛风冲击',{type:'spell'}).items[0].ref.id,frost.ref.id);
  assert.equal(search("Slayer's Dominance").items[0].ref.id,'444767');
  for(const job of classes.classes)assert.ok(query({classId:String(job.id)}).total);
  let links=0;
  for(const spec of specs){
    const c={classId:String(spec.classId),specId:String(spec.id)};
    assert.equal(query(c).total,spec.count);
    const usable=heroes.filter(h=>h.specIds.includes(spec.id));
    assert.equal(usable.length,2);
    for(const h of usable){
      links++;
      const filtered=all({...c,heroId:String(h.id),kind:'hero'});
      assert.ok(filtered.length);
      assert.deepEqual(filtered,rows.filter(r=>r.sources.some(s=>s.heroId===h.id&&s.specIds.includes(spec.id))).map(r=>r.ref.id));
    }
    const other=heroes.find(h=>!h.specIds.includes(spec.id));
    assert.equal(query({...c,heroId:String(other.id)}).total,0);
  }
  for(const h of heroes)assert.equal(query({heroId:String(h.id)}).total,h.count);
  const counts=[rows.length,active.length,passive.length,grouped.length,icons.size,links,query({kind:'hero'}).total];
  if(classes.version==='12.1.7.71586')assert.deepEqual(counts,[3834,825,3009,rows[0].mechanics?592:407,2365,80,699]);
  console.log('PASS spells, active, passive, multi-spec, WebP, hero selections, hero spells:',counts.join(', '));
}
async function browser(){
  const t=await require('../test/guides/preview.cjs').create();
  let b;
  try{
    b=await require('playwright-core').chromium.launch({channel:'chrome'});
    const p=await b.newPage();
    p.setDefaultTimeout(6000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
    const open=async path=>p.goto(t.origin+'/library/terms/'+path);
    const ready=async()=>p.waitForSelector('.wt-book #wt-results:not([aria-busy])',{state:'attached'});
    const click=async s=>{await p.click(s);await ready();};
    const first=String(classes.classes[0].id);
    const defaults=async()=>{
      await p.waitForSelector('.wt-card');
      const active=p.locator('.wt-jobs [aria-pressed=true]');
      assert.equal(await active.getAttribute('data-class-id'),first);
      assert.match(await p.getAttribute('#wt-query','placeholder'),/跨职业/);
      assert.deepEqual(await p.locator('.wt-card').evaluateAll(cards=>cards.map(a=>a.pathname)),
        search('',{browse:'1',classId:first}).items.map(r=>r.href));
    };
    for(const width of [1366,390]){
      await p.setViewportSize({width,height:845});
      await open('');await ready();
      assert.equal(await p.locator('[data-class-id]').count(),13);
      await defaults();
      assert.equal(await p.evaluate(()=>events.filter(e=>e[0]==='terms_class').length),0);
      await click('[data-class-id="1"]');
      assert.match(await p.getAttribute('#wt-query','placeholder'),/战士/);
      assert.equal(await p.evaluate(()=>events.filter(e=>e[0]==='terms_class').length),1);
      await click('[data-spec-id="71"]');
      assert.equal(await p.locator('[data-hero-id]').count(),0);
      await click('[data-kind="hero"]');
      assert.equal(await p.locator('[data-hero-id]').count(),3);
      await click('[data-hero-id="60"]');
      await click('[data-mode="passive"]');
      await p.click('.wt-card[href$="/386628/"]');
      assert.deepEqual(await p.locator('.wt-mechanic b').allTextContents(),['武器','狂怒']);
      await p.click('main > a[href="/library/terms/"]');await ready();
      await p.waitForSelector('[data-hero-id="60"][aria-pressed=true]');
      assert.equal(await p.locator('[data-mode="passive"]').getAttribute('aria-pressed'),'true');
      await click('[data-class-id="6"]');
      assert.equal(await p.locator('[data-kind=""]').getAttribute('aria-pressed'),'true');
      await click('[data-kind="specTalent"]');await click('[data-subtree="apex"]');
      assert.ok(await p.locator('.wt-card').count()>0);
      await click('[data-kind=""]');await click('.wt-pager button:last-child');
      assert.match(await p.innerText('.wt-pager'),/2 \//);
      await click('#wt-reset');
      await defaults();
      await p.fill('#wt-query','49184');await p.waitForSelector('.wt-ptr');
      assert.equal(await p.locator('.wt-card').count(),2);
      assert.equal(await p.locator('.wt-jobs [aria-pressed=true]').count(),0);
      await p.click('.wt-card[href$="/49184/"]');
      await p.goBack();await ready();
      await p.waitForSelector('.wt-ptr');
      assert.equal(await p.inputValue('#wt-query'),'49184');
      await p.fill('#wt-query','');
      await p.waitForSelector('.wt-ptr',{state:'detached'});await defaults();
      await open('?classId=6&specId=251');await ready();
      assert.equal(await p.getAttribute('[data-spec-id="251"]','aria-pressed'),'true');
      assert.match(await p.getAttribute('#wt-query','placeholder'),/死亡骑士/);
      await p.fill('#wt-query','9999999999');
      await p.click('#wt-results button');await ready();await defaults();
      await open('?classId=999&specId=71&kind=hero');await ready();await defaults();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await open('spell/1230153/');
      await p.click('aside a[href*="set_effect/"]');
      await p.click('aside a[href$="spell/1230153/"]');
      assert.match(await p.innerText('h1'),/血性大发/);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 1366px & 390px default class, deep links, tracking, filters, hero, back, reset, pagination, same-ID search and live/PTR roundtrip');
  }finally{await b?.close();await t.close();}
}
audit();
if(process.argv.includes('--browser'))browser().catch(e=>{console.error(e);process.exitCode=1;});
