'use strict';
// Exercise the site with an isolated profile. The preview accepts no business writes.
// Freeze calendar selection only. Never change real browser data or its clipboard.
const assert = require('node:assert/strict');
const {once} = require('node:events');
module.exports = async function clicks(browser) {
  const events=[], errors=[];
  const server = require('../../scripts/preview-req231.cjs').preview(()=>errors.push('预览不应联网报数'));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1366,height:880}});
  await page.exposeFunction('__wbTrackTestSink',row=>events.push(row));
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-15T07:00:00Z'));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{
      if(window.rejectCopy) throw Error('denied');
      window.copied=s;
    }}});
  });
  const count=event=>events.filter(e=>e.event===event).length;
  const ready=()=>page.locator('#wardrobe[data-state=ready]').waitFor();
  const click=selector=>page.locator(selector).click();
  try {
    await page.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#homeTradingPost a[data-shop-entry=pick]');
    await page.waitForSelector('#homeHeadlines .headline');
    // Wait for the campaign, tool layout and fonts before placing the mouse.
    // A late banner resize can otherwise move the calendar out from under hover.
    await page.waitForLoadState('load');
    await page.locator('#homeModules').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const rows=await page.locator('#homeHeadlines .headline').count();
    assert.ok(rows>0&&rows<=15);
    const [tools,news,guides,shop]=await page.evaluate(()=>['homeModules','homeNews','homeReading','homeTradingPost']
      .map(id=>document.getElementById(id).getBoundingClientRect().toJSON()));
    assert.ok(tools.bottom<=news.top && tools.bottom<=guides.top && news.right<=guides.left);
    assert.ok(guides.bottom<=shop.top && guides.left===shop.left && guides.width===shop.width);
    const calendar=page.locator('#calendarPanel');
    assert.equal(await calendar.isVisible(),false);
    await page.locator('#calendarToggle').hover();
    await calendar.waitFor();
    assert.equal(await calendar.locator('[data-month="12"]').getAttribute('aria-pressed'),'true');
    const october=calendar.locator('[data-month="10"]');
    await october.click();
    assert.equal(await october.getAttribute('aria-pressed'),'true');
    await october.click(); // Re-selecting the current month must not generate another change.
    await page.keyboard.press('Escape');
    await calendar.waitFor({state:'hidden'});
    await page.locator('#homeTradingPost').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);
    assert.equal(count('shop_visible'),1);
    await click('#homeTradingPost a[data-shop-entry=all]');
    await page.locator('#catalog .good').first().waitFor();
    assert.equal(new URL(page.url()).pathname,'/library/trading-post/');
    assert.equal(await page.getAttribute('[data-library-link][aria-current="page"]','data-library-link'),'trading-post');
    assert.equal(await page.getAttribute('#homeLink','href'),'/#/home');
    await page.fill('#search','寒冰短刀');
    const card=page.locator('#catalog .good').filter({hasText:'冰霜女王的寒冰短刀'}).first();
    await card.click();
    await click('#openModel');
    await page.locator('#model canvas').waitFor();
    await click('#openModel');
    await click('#tryOn');
    await ready();
    assert.equal(count('shop_body'),0);
    await click('[data-sex="1"]');
    await ready();
    assert.equal(await page.locator('[data-sex="1"]').getAttribute('aria-pressed'),'true');
    await click('[data-sex="1"]'); // An unchanged body is not another trial.
    await page.selectOption('#wr-race','2');
    await ready();
    assert.equal(await page.inputValue('#wr-race'),'2');
    assert.equal(await page.locator('[data-sex="1"]').getAttribute('aria-pressed'),'true');
    await click('[data-pane="3"]');
    await page.fill('.wr-save input','私密搭配');
    await click('.wr-save button');
    await page.locator('.wr-collection').getByText('私密搭配',{exact:true}).waitFor();
    await page.fill('.wr-save input','私密搭配');
    await click('.wr-save button');
    await click('.wr-collection button:text-is("更新")');
    await click('.wr-collection button:text-is("确认更新")');
    await page.evaluate(()=>{window.rejectCopy=true});
    await click('[data-share="code"]');
    await page.evaluate(()=>{window.rejectCopy=false});
    await click('[data-share="link"]');
    const url=await page.evaluate(()=>window.copied);
    assert.ok(url.startsWith(origin+'/library/trading-post/#shop/') && url.includes('?look=WB1.'));
    await page.fill('[data-input]','bad-code');
    await click('[data-inspect]');
    assert.equal(await page.locator('[data-apply]').isVisible(),false);
    await page.fill('[data-input]',url);
    await click('[data-inspect]');
    await click('[data-apply]');
    await ready();
    await click('[data-pane="3"]');
    await click('.wr-collection button:text-is("删除")');
    await click('.wr-collection button:text-is("确认删除")');
    assert.equal(await page.locator('.wr-collection button').count(),0);
    await click('[data-exit]');
    await click('#back');
    await page.waitForSelector('#catalog .good');
    assert.equal(await page.inputValue('#search'),'寒冰短刀');
    await page.selectOption('#month','2025-12');
    await page.waitForFunction(()=>location.hash.includes('2025-12') && document.querySelector('#heading').textContent.includes('2025'));
    // Existing shared outfits keep the full hash, including WB1, when the route moves.
    await page.goto(url.replace('/library/trading-post/','/trading-post/'));
    await ready();
    assert.equal(page.url(),url);
    await click('[data-exit]');
    await page.goto(url.split('look=')[0]+'look=bad');
    await ready();
    await page.waitForTimeout(200);
    const media=await (await page.request.get(origin+'/trading-post/models.json')).json();
    const demos=Number(media.clips.includes(206268));
    if(demos){
      await click('[data-exit]');
      await page.goto(origin+'/trading-post/#shop/2026-09/206268');
      assert.equal(page.url(),origin+'/library/trading-post/#shop/2026-09/206268');
      await click('.toy-demo summary');
      assert.equal(count('shop_demo'),0);
      await page.locator('.toy-demo video').evaluate(async v=>{await v.play();v.pause();await v.play()});
      await page.waitForTimeout(300);
    }
    const expected={calendar_open:1,calendar_month:1,shop_visible:1,shop_entry:1,shop_month:3,shop_detail:3+demos,shop_demo:demos,shop_model:1,shop_try:3,shop_body:2,shop_save:2,shop_share:1,shop_receive:1,shop_import:1};
    const got=Object.fromEntries(Object.keys(expected).map(key=>[key,count(key)]));
    assert.deepEqual(got,expected);
    const keep=events.filter(r=>r.event.startsWith('calendar_')||r.event.startsWith('shop_')||(r.event==='page_view'&&r.page==='index:trading-post'));
    for (const row of keep.filter(r=>r.event.startsWith('calendar_')||r.event==='shop_body')) {
      assert.equal(row.page,row.event==='shop_body'?'index:trading-post':'index:home');
      assert.deepEqual(row.props,{});
    }
    assert.equal(keep.filter(r=>r.event==='page_view').length,6+demos);
    assert.ok(!/私密搭配|WB1\.|look=|寒冰短刀|bad-code/.test(JSON.stringify(keep)));
    assert.deepEqual(errors,[]);
    console.log('homepage headlines',rows,'shop counts',got);
    return keep;
  } finally {await page.close();server.close();server.closeAllConnections()}
};
