'use strict';
// Run against the integrated local preview. This explicitly exercises test-only comparisons.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);

async function check(page, width) {
  await page.setViewportSize({width, height:909});
  const spell = (id, review='') => page.goto(origin+'/library/terms/spell/'+id+'/'+review);
  const positions = () => page.locator('.wt-facts dd').evaluateAll(nodes => nodes.map(n => {
    const r=n.getBoundingClientRect();
    return [r.x,r.y];
  }));
  const fits = async () => {
    const bad = await page.evaluate(() => [...document.querySelectorAll(
      'html,.wt-spell-head,.wt-facts,.wt-identity,.wt-tip,.wt-reference-group'
    )].filter(n => n.scrollWidth>n.clientWidth+1).map(n => n.className||n.tagName));
    assert.deepEqual(bad,[],width+' '+page.url()+' overflow '+bad);
  };
  for (const id of [6544,109132]) {
    await spell(id,'?review=stats');
    const head=page.locator('.wt-spell-head'), icons=page.locator('.wt-facts dt [aria-hidden=true]');
    const initial=await positions();
    assert.equal(await icons.count(),2);
    assert.ok(await icons.first().isVisible());
    if(width>=1000)assert.ok((await head.boundingBox()).height<=110);
    assert.match(await head.innerText(),id===6544?/45 秒[\s\S]*8–40 码/:/2 次[\s\S]*20 秒/);
    await fits();
    await page.getByRole('button',{name:'隐藏属性图标'}).click();
    assert.ok(!await icons.first().isVisible());
    assert.deepEqual(await positions(),initial);
    await page.getByRole('button',{name:'显示属性图标'}).click();
    assert.ok(await icons.first().isVisible());
  }
  await page.getByRole('link',{name:'英勇飞跃 →'}).click();
  await page.waitForURL('**/6544/?review=stats');
  await spell(109132);
  assert.match(await page.innerText('.wt-spell-meta'),/3 级习得/);
  await page.locator('a[href$="/1272844/"]').first().hover();
  assert.match(await page.innerText('.wt-tip'),/影踪派英雄天赋/);
  assert.doesNotMatch(await page.innerText('.wt-tip'),/级习得/);
  await page.keyboard.press('Escape');
  await spell(34428);
  assert.match(await page.innerText('.wt-spell-meta'),/5 级习得/);
  await page.locator('.wt-progression a[href$="/319158/"]').focus();
  assert.match(await page.innerText('.wt-tip-title'),/技能等级 2[\s\S]*11 级习得/);
  await page.click('.wt-tip a');
  await page.waitForURL('**/319158/');
  assert.match(await page.innerText('.wt-spell-head'),/技能等级 2[\s\S]*11 级习得/);
  await fits();
  await spell(163201);
  await page.locator('.wt-progression a[href$="/5308/"]').first().focus();
  assert.match(await page.innerText('.wt-tip'),/10 级习得[\s\S]*狂怒专精下替换通用版/);
  await page.click('.wt-tip a');
  await page.waitForURL('**/5308/');
  assert.equal(await page.locator('.wt-rank').count(),0);
  await page.locator('.wt-progression a[href$="/163201/"]').click();
  await page.waitForURL('**/163201/');
  await spell(100);
  assert.match(await page.innerText('.wt-facts'),/8–25 码/);
  await page.locator('a[href$="/444776/"]').first().hover();
  const tag=await page.locator('.wt-tip-title span').boundingBox();
  const title=await page.locator('.wt-tip-title strong').boundingBox();
  const meta=await page.locator('.wt-tip-caption small').boundingBox();
  assert.ok(tag.y+tag.height<=title.y+title.height+2 && Math.abs(meta.x-title.x)<1);
  await fits();
  const tipStyle=el=>{
    const {borderColor,backgroundColor,borderRadius,boxShadow}=getComputedStyle(el);
    return {borderColor,backgroundColor,borderRadius,boxShadow};
  };
  const theme=await page.locator('.wt-tip').evaluate(tipStyle);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.wt-tip').count(),0);
  await spell(6544,'?review=damage');
  await page.locator('.wb-term').first().focus();
  await page.waitForSelector('.wb-term-tip');
  assert.deepEqual(await page.locator('.wb-term-tip').evaluate(tipStyle),theme);
  await spell(12294);
  assert.equal(await page.locator('.wt-mentions a').count(),18);
  assert.deepEqual(await page.locator('.wt-mentions').evaluateAll(es=>es.map(e=>e.children.length).sort()),[1,2,3,5,7]);
  await page.locator('.wt-mentions a[href$="/386628/"]').focus();
  await page.click('.wt-tip a');
  await page.waitForURL('**/386628/');
  for(const id of [1229376,366155,32267,5487,391528,100784,217200,23920]){
    await spell(id);
    await fits();
  }
  console.log('PASS',width,'px, header, comparison, tooltip, source groups, long labels');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
    for(const width of [1071,820,390,320])await check(page,width);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
