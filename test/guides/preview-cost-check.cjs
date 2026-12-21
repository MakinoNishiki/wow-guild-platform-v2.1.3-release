'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {classes:pack,resolve}=require('../../lib/terms/index.cjs');
const costs=JSON.parse(fs.readFileSync(require('node:path').join(pack.root,'costs.json')));
const {spellPage}=require('../../lib/terms/directory.cjs');
const render=id=>spellPage(pack.bySpell.get(id),null,pack,(title,content)=>'<section><h2>'+title+'</h2>'+content+'</section>');
const ids=Object.keys(costs);
assert.equal(ids.length,434);
const expected={"CHI":"64ebc5","RAGE":"ff9874","FURY":"d7a2ff","MANA":"7cc9ff","RUNIC_POWER":"7be3ff","RUNES":"97dfff","HOLY_POWER":"ffda76","LUNAR_POWER":"b9b0ff","ENERGY":"ffda63","FOCUS":"ffb378","SOUL_SHARDS":"dda3ff","COMBO_POINTS":"ffb17c","INSANITY":"d7a7ff","ESSENCE":"8fe7de","MAELSTROM":"7fbaff"};
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
  const page=await b.newPage(),root=process.argv[2]||'http://127.0.0.1:55953';
  assert.match(root,/^http:\/\/127\.0\.0\.1:\d+$/);
  const open=id=>page.goto(root+'/library/terms/spell/'+id+'/');
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await open(100784);
  const cssLinks=await page.locator('link[rel=stylesheet]').evaluateAll(links=>links.map(x=>x.href));
  console.log('CSS',cssLinks.map(x=>x.split('/').pop()));
  await page.route('**/api/terms/icons/**',r=>r.abort());
  const markup=ids.map(id=>{
    const {heading,main}=render(id);
    const spell=pack.bySpell.get(id);
    assert(!spell.passive);
    const resolved=resolve([spell.ref]).items[0].entry;
    assert.deepEqual(resolved.costs.map(c=>c.amounts.map(a=>a.text).join('')),costs[id].rows.map(r=>r.value));
    const without=main.replace(/<template[\s\S]*?<\/template>/g,'');
    assert.match(heading+without,/wt-resource|不消耗/);
    return '<div class="sample" id="s'+id+'">'+heading+'<div class="wt-grid"><article>'+without.match(/<section><h2>[^<]*消耗[^<]*<\/h2>[\s\S]*?<\/section>/)?.[0]?.toString().replaceAll('/api/terms/icons/', 'about:blank#')+'</article><aside></aside></div></div>';
  }).join('').replace(/ src="[^"]+"/g,'').replace(/>undefined</g,'><');
  await page.evaluate(data=>document.querySelector('main').innerHTML=data,markup);
  for(const width of [1366,1002,820,390,320]){
    await page.setViewportSize({width,height:860});
    const bad=await page.evaluate(()=>{
      const found=[];
      for(const sample of document.querySelectorAll('.sample'))for(const el of sample.querySelectorAll('.wt-spell-head,.wt-facts,.wt-cost,.wt-cost-line,.wt-resource')){
        const r=el.getBoundingClientRect();
        if(r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)found.push([sample.id,el.className,Math.round(r.right),el.scrollWidth-el.clientWidth]);
      }
      return found;
    });
    console.log(width,'overflow',bad.length,bad.slice(0,4));if(bad.length)process.exitCode=1;
  }
  const result=await page.locator('.wt-resource').evaluateAll(nodes=>{
    const map={};for(const el of nodes){
      const value=getComputedStyle(el).color.match(/\d+/g).map(t=>Number(t).toString(16).padStart(2,'0')).join('');
      const key=el.dataset.power;if(key in map&&map[key]!==value)throw Error(key);map[key]=value;
    }return map;
  });
  console.log(ids.length,'skills',result);
  assert.deepEqual(result,expected);
  await page.unroute('**/api/terms/icons/**');
  await page.setViewportSize({width:1002,height:909});
  for(const [id,tests] of [[100784,['1 真气','17 级前','3 真气','不消耗真气','乾元之巅']],[5308,['20–40 怒气','强化斩杀','产生 20 怒气']],[163201,['20–40 怒气','返还','10%']],[774,['1.89% 基础法力值']],[107428,['2 真气','2.5% 基础法力值']],[185123,['仅在选取']],[85673,['3 神圣能量','20% 基础法力值']]]){
    await open(id);const body=await page.locator('main').innerText();for(const test of tests)assert(body.includes(test),id+' missing '+test);
  }
  await open(100784);await page.evaluate(()=>window.WBGuidePreview.clearEvents());const trigger=page.locator('.wt-cost-line a[data-wt-ref^="100780"]').first();
  await trigger.hover();const tip=page.locator('.wt-tip');await tip.waitFor();
  assert((await tip.innerText()).includes('60 能量'));
  assert.equal(await tip.locator('[data-power=ENERGY]').first().evaluate(e=>getComputedStyle(e).color),'rgb(255, 218, 99)');
  await tip.locator('a').click();await page.waitForURL('**/spell/100780/');await page.goBack();assert(page.url().includes('100784'));
  await open(163201);
  await page.locator('a[data-wt-talent][href$="/316405/"]').first().click();
  await page.waitForURL('**/spell/316405/');
  const clicks=(await page.evaluate(()=>window.WBGuidePreview.events())).filter(r=>['terms_talent_link','terms_spell_link','terms_spell_peek'].includes(r.event));
  assert.deepEqual([...new Set(clicks.map(r=>r.event))].sort(),['terms_spell_link','terms_spell_peek','terms_talent_link']);
  if(process.env.WB_REQ200_LINK_EVENTS)fs.writeFileSync(process.env.WB_REQ200_LINK_EVENTS,JSON.stringify(clicks));
  for(const id of [109132,47528,2096,261916]){await open(id);assert.equal(await page.locator('.wt-cost,.wt-cost-line').count(),0)}
  assert.deepEqual(errors,[]);
  console.log('PASS costs, trigger references, tooltip colors, return, no invented zeros');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
