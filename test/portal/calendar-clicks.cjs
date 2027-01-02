'use strict';
// 隔离 Chrome 读取本地仓库的完整首页。包含新标签页在内的请求都由测试接管。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
module.exports = async function calendarClicks(browser) {
  const origin='http://127.0.0.1:56254';
  const context=await browser.newContext({locale:'zh-CN',timezoneId:'America/Los_Angeles',viewport:{width:1366,height:900},serviceWorkers:'block'});
  try {
    const page=await context.newPage(), seen=[], errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    await context.route('**/*',async route=>{
      const {origin:host,pathname}=new URL(route.request().url());
      if(host!==origin)return route.abort();
      if(pathname==='/api/track')errors.push('本机不应向统计接口发请求');
      if(pathname.startsWith('/api/'))return route.fulfill({json:{}});
      const file=path.resolve(root,pathname.slice(1)||'index.html');
      if(file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico)$/.test(file) && fs.existsSync(file))return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    await page.exposeFunction('__wbTrackTestSink',r=>seen.push(r));
    await page.clock.setFixedTime(new Date('2026-12-31T15:00:00Z'));
    await page.goto(origin+'/#/home');
    const modal=page.locator('#calendarSeasonModal'), panel=page.locator('#calendarPanel');
    const banner=page.locator('#calendarSeason');
    // 模拟统计模块不可用，仍可打开弹窗并返回日历。
    await page.evaluate(()=>{
      window.restoreSink=window.WBTrack.event;
      window.WBTrack.event=()=>{throw new Error('test sink failure');};
    });
    await banner.click();
    await modal.waitFor();
    // Use the announced day in the markup, not the tester's local midnight.
    const plan=await modal.locator('.hc-release time').getAttribute('datetime');
    const midnight=Date.parse(plan+'T00:00:00+08:00');
    const tick=async ts=>{
      await page.clock.setFixedTime(new Date(ts));
      await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    };
    await tick(midnight-1);
    assert.match(await banner.innerText(),/预计还有 1 天/);
    await tick(midnight);
    assert.equal(await modal.locator('.hc-release strong').innerText(),'预计今天更新');
    await tick(midnight+86400000);
    assert.equal(await modal.locator('.hc-release strong').innerText(),'日期待确认');
    assert.doesNotMatch(await modal.innerText(),/已进行|NaN|还有 -/);
    // The non-holiday frame used to leave only one pixel below the date.
    for (const date of ['2027-01-02T12:00:00Z','2026-12-29T12:00:00Z']) {
      await tick(date);
      const layout=await banner.evaluate(button=>{
        const hero=button.closest('.home-hero');
        const rect=selector=>hero.querySelector(selector).getBoundingClientRect();
        return {
          edge:parseFloat(getComputedStyle(hero,'::before').bottom),
          gap:hero.getBoundingClientRect().bottom-parseFloat(getComputedStyle(hero,'::after').bottom)-button.getBoundingClientRect().bottom,
          clear:rect('.home-signature').top>=rect('#calendarToggle').bottom
        };
      });
      assert.equal(layout.edge,0);
      assert.ok(layout.gap>=10 && layout.clear,JSON.stringify(layout));
    }
    await tick('2026-12-31T15:59:59Z');
    const before=Number((await banner.locator('b').innerText()).match(/\d+/)[0]);
    await tick('2026-12-31T16:00:00Z');
    assert.equal(await banner.locator('b').innerText(),'预计还有 '+(before-1)+' 天');
    assert.equal(await page.locator('.home-hero').getAttribute('data-feast'),'winter');
    await page.locator('#calendarSeasonBack').click();
    await panel.waitFor();
    assert.equal(await panel.locator('select').inputValue(),'2027');
    await panel.locator('[data-month="03"]').click();
    await page.locator('#calendarSeasonLink').click();
    await page.locator('#calendarSeasonBack').click();
    assert.equal(await panel.locator('[data-month="03"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'calendarSeasonLink');
    await panel.locator('[data-hide]').click();
    await tick('2026-12-31T15:00:00Z');
    await page.evaluate(()=>{window.WBTrack.event=window.restoreSink;});
    await banner.click();
    await modal.waitFor();
    await banner.evaluate(b=>b.click()); // 弹窗已打开时重复请求不能计数。
    const [source]=await Promise.all([context.waitForEvent('page'),modal.locator('.hc-sources a').first().click()]);
    await source.close();
    await page.locator('#calendarSeasonBack').click();
    await panel.waitFor();
    await panel.locator('[data-hide]').click();
    await page.locator('#calendarToggle').click();
    await panel.waitFor();
    const month=panel.locator('[data-month="10"]');
    await month.click();
    await month.click();
    await page.locator('#calendarSeasonLink').click();
    await modal.waitFor();
    await modal.locator('footer a').click();
    await page.waitForURL(origin+'/#/rankings/keystone/plan');
    await modal.waitFor({state:'hidden'});
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    const live=seen.filter(r=>r.event.startsWith('calendar_')||(r.event==='page_view'&&r.page==='index:home'));
    assert.deepEqual(live.map(r=>r.event).sort(),['page_view','calendar_open','calendar_month','calendar_open',
      'calendar_season_banner','calendar_season_source','calendar_season_panel','calendar_season_back','calendar_season_plan'].sort());
    assert.ok(live.every(r=>r.page==='index:home' && r.vid && !Object.keys(r.props).length));
    assert.deepEqual(errors,[]);
    return live;
  } finally { await context.close(); }
};
