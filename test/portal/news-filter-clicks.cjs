'use strict';
// Run against the combined loopback preview. The only injected data are
// the zero-result and error cases, independent of whether a post appeared today.
const assert = require('node:assert/strict');
module.exports = async function newsClicks(browser, root) {
  assert.match(root,/^http:\/\/127\.0\.0\.1:\d+$/);
  const p=await browser.newPage();
  const errors=[];
  p.on('pageerror',error=>errors.push(error.message));
  let fail=false, forceEmpty=false, slow=false, release;
  const held=new Promise(resolve=>{release=resolve});
  let signal;
  const sent=new Promise(resolve=>{signal=resolve});
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==root || url.pathname==='/api/track'){
      errors.push('unexpected '+url.pathname);
      return route.abort();
    }
    if(url.pathname==='/api/blue-news/latest'){
      if(fail){fail=false;return route.fulfill({status:503})}
      if(forceEmpty){forceEmpty=false;return route.fulfill({json:{items:[],total:0}})}
      if(slow){
        slow=false;
        signal();
        await held;
        return route.fulfill({status:502});
      }
    }
    return route.continue();
  });
  await p.addInitScript(()=>{
    window.__wbTrackTestSink=row=>{
      if(!row.event.startsWith('news_'))return;
      const log=JSON.parse(sessionStorage.getItem('test-news')||'[]');
      log.push(row);
      sessionStorage.setItem('test-news',JSON.stringify(log));
    };
  });
  try {
    p.setDefaultTimeout(14000);
    const wait=()=>p.waitForSelector('#homeHeadlines:not([aria-busy])', {state:'attached'});
    const go=async selector=>Promise.all([p.waitForEvent('domcontentloaded'),p.locator(selector).first().click()]);
    const days=p.locator('#homeNewsDays');
    const rows=p.locator('#homeHeadlines .headline');
    const log=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('test-news')||'[]'));
    await p.goto(root+'/#/home');
    await rows.first().waitFor();
    assert.equal(await rows.count(),15);
    slow=true;
    await days.selectOption('3');
    await sent;
    await p.locator('#homeNews [data-product=retail]').click();
    await wait();
    const current=await p.innerText('#homeHeadlines');
    release();
    await p.waitForTimeout(120);
    assert.equal(await p.innerText('#homeHeadlines'),current,'晚到的旧失败不能覆盖新结果');
    await p.locator('#homeNews [data-product=retail]').click();
    await p.locator('#homeNewsPtr').focus();
    await p.keyboard.press('Space');
    await wait();
    assert.equal(await p.locator('#homeNewsPtr').isChecked(),true);
    forceEmpty=true;
    await days.selectOption('1');
    await wait();
    assert.equal(await rows.count(),0);
    assert.match(await p.innerText('#homeHeadlines'),/暂无蓝帖/);
    assert.equal(await p.locator('#homeNewsMatches').isVisible(),false);
    fail=true;
    await p.click('#homeNewsReset');
    await wait();
    assert.match(await p.innerText('#homeHeadlines'),/重新读取/);
    await p.click('#homeHeadlines button');
    await wait();
    assert.equal(await rows.count(),15);
    const before=await log();
    await p.evaluate(()=>window.PortalHome.refresh());
    assert.deepEqual(await log(),before,'定时刷新不重复上报');
    await go('#homeHeadlines .headline');
    assert.match(p.url(),/\/blue-news\/post\//);
    await p.goBack();
    await rows.first().waitFor();
    await p.click('#homeNews [data-product=retail]');
    await wait();
    await go('#homeNewsMatches');
    assert.equal(p.url(),root+'/blue-news/retail/');
    await p.goBack();
    await p.waitForSelector('#homeNews [data-product=retail][aria-pressed=true]');
    await go('#homeNewsAll');
    assert.equal(p.url(),root+'/blue-news/');
    await go('.bn-pager a');
    assert.match(p.url(),/page=2/);
    const second=p.url();
    await go('article h2 a');
    const detail=p.url();
    await go('.bn-back');
    assert.equal(p.url(),second,'正文返回到所选列表页，即使浏览器未发送 referrer');
    await p.goto(detail);
    assert.ok(!(await p.locator('.bn-back').getAttribute('href')).includes('page=2'),'直达正文不复用旧的翻页条件');
    await p.goBack();
    await go('[data-bn-filter=days][href*="days=30"]');
    assert.ok(!p.url().includes('page='));
    await go('[data-bn-filter=product][href*="/retail/"]');
    await go('[data-bn-filter=stage][href*="stage=ptr"]');
    await go('[data-bn-filter=source][href*="source=cn"]');
    await p.waitForSelector('body[data-bn-empty="1"]');
    await go('[data-bn-filter=reset]');
    assert.equal(p.url(),root+'/blue-news/');
    const events=await log();
    assert.deepEqual(errors,[]);
    for(const action of ['news_home_product','news_home_ptr','news_home_error','news_home_retry','news_archive_page']){
      assert.equal(events.filter(r=>r.event===action).length,action==='news_home_product'?2:1,action);
    }
    return events;
  } finally {release(); await p.close()}
};
