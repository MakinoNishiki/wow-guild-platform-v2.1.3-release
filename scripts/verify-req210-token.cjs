// Real Chrome on loopback, with an isolated clock, synthetic quotes and local tracking.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');
process.env.WOW_BUTLER_SKIP_DOTENV = '1';
const { preview } = require('./preview-req210.cjs');

const main = 'wow_mainline';
const classic = 'wow_classic';
const trr = 'wow_classictrr';
const ann = 'wow_classicann';
const minute = 60_000;
const initialTime = Date.parse('2026-12-17T12:00:00+08:00');
const formatted = value => value.toLocaleString('zh-CN');
const output = process.env.WB_VERIFY_OUTPUT;

// Ages are relative to the upstream quote, two minutes before our own read.
// Distinct endpoints make the five periods and the four markets distinguishable.
function quote(market, hours, state) {
  const readAt = state.now;
  const sourceAt = readAt - 2 * minute;
  const series = {
    [main]: [[28800,99000],[4320,106000],[480,97000],[300,100000],[180,103000],[120,98000],
      [54,100500],[48,100600],[42,100800],[36,100500],[30,100800],[24,101000],[18,101100],
      [12,101200],[6,101000],[0,state.gold]],
    [classic]: [[12,22500],[6,23500],[0,23000]],
    [trr]: [[6,14000],[0,15000]],
    [ann]: [[0,6400]]
  }[market];
  const samples = series.filter(([age]) => age < hours * 60)
    .map(([age,gold]) => ({ at:sourceAt - age * minute, gold }));
  if (state.fallback && market === main) {
    return { market, readAt, gold:110000, sourceAt:null, source:'wowdata', stale:false, samples:samples.slice(0,-1) };
  }
  return { market, readAt, sourceAt, source:'official', stale:false, gold:samples.at(-1).gold, samples };
}

async function run(page, base, events) {
  let trackOffline=false;
  await page.exposeFunction('__wbTrackTestSink',row=>{
    if(trackOffline)throw Error('模拟统计失败');
    events.push(row);
  });
  const calls = [], errors = [];
  const state = { now:initialTime, gold:101500 };
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7000);
  await page.clock.install({time:new Date(initialTime)});
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin !== base) return route.abort();
    return route.continue();
  });
  await page.route(base + '/api/wow-token/cn*', async route => {
    const params = new URL(route.request().url()).searchParams;
    const market = params.get('market') || main;
    const hours = Number(params.get('hours') || 24);
    calls.push({market,hours});
    if (state.fail === market || state.fail === 'all') return route.fulfill({status:503,json:{}});
    const json = quote(market, hours, state);
    if (hours === state.slow?.hours && market === state.slow.market) await state.slow.gate;
    return route.fulfill({json});
  });

  const home = page.locator('#homeTokenPrice');
  const menu = page.locator('#tokenMenu');
  const summary = menu.locator(':scope > summary');
  const card = menu.locator('.home-token');
  const price = menu.locator('#topTokenPrice');
  const chart = menu.locator('#topTokenChart');
  const source = menu.locator('.home-token-meta a');
  const field = key => menu.locator('[data-value="' + key + '"]');
  const marketButton = key => menu.locator('[data-market="' + key + '"]');
  const period = hours => menu.locator('[data-hours="' + hours + '"]');
  const waitPrice = (el, value) => el.filter({hasText:new RegExp('^' + formatted(value) + '$')}).waitFor();
  const goHome = async () => {
    if (page.url() === base + '/#/home') await page.reload({waitUntil:'domcontentloaded'});
    else await page.goto(base + '/#/home', {waitUntil:'domcontentloaded'});
    await summary.waitFor();
  };
  const tokenEvents = () => events.filter(e => e.event.startsWith('wow_token_'));
  const expected = [];
  async function expectEvent(type, market = main, hours = 6) {
    expected.push({event:'wow_token_' + type, page:'index:home', props:{market,hours}});
    for (let i = 0; i < 100 && tokenEvents().length < expected.length; i++) await delay(20);
    assert.deepEqual(tokenEvents().map(({event,page,props}) => ({event,page,props})), expected);
  }
  async function advance(minutes) {
    state.now += minutes * minute;
    await page.clock.fastForward(minutes * minute);
  }
  async function delayedQuote(market, action, whileLoading, hours = 720) {
    const matches = r => {
      const params = new URL(r.url()).searchParams;
      return params.get('market') === market && params.get('hours') === String(hours);
    };
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    state.slow = {market,gate,hours};
    try {
      await Promise.all([page.waitForRequest(matches),action()]);
      await whileLoading();
    } finally {
      state.slow = null;
      const finished = page.waitForResponse(matches);
      release();
      await finished;
    }
  }
  async function metrics(count, low, high, mean, change, percent) {
    assert.equal(await chart.getAttribute('aria-valuemax'), String(count));
    for (const [key, value] of Object.entries({low,high,mean})) {
      assert.equal(await field(key).innerText(), formatted(value), key);
    }
    assert.equal(await field('change').innerText(), change);
    assert.equal(await field('percent').innerText(), percent);
    assert.ok((await field('coverage').innerText()).includes('官方报价 ' + count + ' 次'));
  }

  await goHome();
  await waitPrice(home,state.gold);
  assert.equal(await menu.evaluate(el => el.parentElement.dataset.homeModule), 'token');
  assert.match(await page.locator('#homeTokenTitle').innerText(), /正式服/);
  assert.match(await page.locator('#homeTokenStatus').innerText(), /11:58/);
  assert.deepEqual(tokenEvents(), []);
  assert.deepEqual(calls, [{market:main,hours:1}]);
  await summary.press('Enter');
  await waitPrice(price,state.gold);
  await expectEvent('open');
  assert.equal(await marketButton(main).getAttribute('aria-pressed'), 'true');
  assert.equal(await period(6).getAttribute('aria-pressed'), 'true');
  assert.equal(await menu.locator('button[data-market]').count(), 4);
  assert.equal(await menu.locator('button[data-hours]').count(), 5);
  assert.equal(await menu.locator('.token-trend details').count(), 0);
  for (const key of ['change','low','high','mean','coverage']) assert.ok(await field(key).isVisible(), key);
  const icon = card.locator('.wb-art-token');
  assert.equal(await icon.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(await icon.evaluate(el => [el.clientWidth,el.clientHeight]), [20,20]);
  const iconUrl = base + '/assets/icons/nav/wow-token.svg';
  assert.equal(await icon.evaluate(el => getComputedStyle(el).backgroundImage), 'url("' + iconUrl + '")');
  assert.ok((await page.request.get(iconUrl)).ok());
  assert.equal(await source.getAttribute('href'), 'https://wow.blizzard.cn/status/#/');
  assert.equal(await source.getAttribute('target'), '_blank');
  assert.match(await card.locator('.home-token-meta').innerText(), /官方/);
  assert.match(await card.locator('[role=status]').innerText(), /11:58/);
  assert.ok(calls.some(c => c.market === main && c.hours === 720));
  await metrics(13,98000,103000,100769,'+1,500 金','+1.50%');
  assert.match(await field('rangeLabel').innerText(), /自 .+ 起/);
  assert.equal(await field('rangeLow').innerText(), '低 97,000');
  assert.equal(await field('rangeHigh').innerText(), '高 106,000');
  assert.equal(await field('position').innerText(), '区间 50%');
  assert.match(await field('coverage').innerText(), /缺记录/);
  assert.ok(await chart.locator('.token-line').evaluate(path => path.getAttribute('d').split('M').length > 2));
  await chart.focus();
  await chart.press('Home');
  assert.match(await field('reading').innerText(), /100,000 金币/);
  await chart.press('ArrowRight');
  assert.match(await field('reading').innerText(), /103,000 金币/);
  await chart.press('End');
  await chart.press('ArrowLeft');
  assert.match(await field('reading').innerText(), /101,000 金币/);
  const box = await chart.boundingBox();
  await page.mouse.move(box.x + box.width * 0.44, box.y + box.height / 2);
  assert.match(await field('reading').innerText(), /未采到报价/);
  console.log('PASS 首页正式服、官方时间与来源、逐点键盘读价、悬停缺口');

  const beforePeriods = calls.length;
  for (const [hours, ...values] of [
    [1,10,100500,101500,100900,'+1,000 金','+1.00%'],
    [24,14,97000,103000,100500,'+4,500 金','+4.64%'],
    [168,15,97000,106000,100867,'-4,500 金','-4.25%'],
    [720,16,97000,106000,100750,'+2,500 金','+2.53%'],
    [6,13,98000,103000,100769,'+1,500 金','+1.50%']
  ]) {
    await period(hours).click();
    await expectEvent('period',main,hours);
    await period(hours).click();
    assert.equal(await period(hours).getAttribute('aria-pressed'), 'true');
    await metrics(...values);
  }
  assert.equal(calls.length, beforePeriods, '已有 30 天行情时切时段不重复取价');
  for (const [market,label,gold,values] of [
    [classic,'怀旧服',23000,[3,22500,23500,23000,'+500 金','+2.22%']],
    [trr,'时光服',15000,[2,14000,15000,14500,'+1,000 金','+7.14%']],
    [ann,'周年服',6400,[1,6400,6400,6400,'—','']],
    [main,'正式服',101500,[13,98000,103000,100769,'+1,500 金','+1.50%']]
  ]) {
    const button = marketButton(market);
    assert.equal(await button.innerText(), label);
    await button.press('Enter');
    await waitPrice(price,gold);
    await expectEvent('market',market);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.equal(await home.innerText(), formatted(state.gold));
    assert.ok(calls.some(c => c.market === market && c.hours === 720));
    await metrics(...values);
    if (market === trr) {
      assert.match(await field('coverage').innerText(), /仅有/);
      assert.ok(await chart.locator('.token-line').evaluate(path => path.getBBox().width >= 320),
        '开始采样时按实际时间展开两个报价，不能挤在图表最右侧');
    }
    if (market === ann) {
      assert.match(await field('hint').innerText(), /首个报价/);
      assert.equal(await field('position').isVisible(), false);
    }
  }
  assert.equal(page.url(), base + '/#/home');
  assert.equal(await page.locator('#homeTokenChart').count(), 0);
  await source.focus();
  assert.ok(await source.evaluate(el => el === document.activeElement));
  await page.keyboard.press('Escape');
  await card.waitFor({state:'hidden'});
  assert.ok(await summary.evaluate(el => el === document.activeElement));
  assert.equal(tokenEvents().length, expected.length);
  const session = events.filter(e => e.page === 'index:home' && (e.event === 'page_view' || e.event.startsWith('wow_token_')));
  assert.equal(session.filter(e => e.event === 'page_view').length, 1);
  if (output) fs.writeFileSync(path.join(output, 'req210-events.json'), JSON.stringify(session, null, 2) + '\n');
  console.log('PASS 五时段、四服、单点、均价、涨跌、极值、去重和事件参数，Esc 返回焦点');

  // Hover opens briefly. A click on the same summary pins it without a second event.
  await page.locator('.home-hero-title').click(); // Clear keyboard focus restored by Escape.
  await summary.hover();
  await card.waitFor();
  await expectEvent('open');
  await page.mouse.move(1,1);
  await card.waitFor({state:'hidden'});
  await summary.hover();
  await expectEvent('open');
  await summary.click();
  await page.mouse.move(1,1);
  await advance(1);
  await card.waitFor();
  assert.equal(tokenEvents().length, expected.length);
  for (const [width,height] of [[1366,768],[1920,1080],[390,844],[1366,850]]) {
    await page.setViewportSize({width,height});
    await summary.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const card = document.querySelector('#tokenMenu .home-token');
      const r = card.getBoundingClientRect();
      return r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 &&
        card.scrollWidth <= card.clientWidth + 1;
    });
    for (const control of [source, marketButton(ann), period(720), chart, field('mean'), field('coverage')]) {
      await control.scrollIntoViewIfNeeded();
      assert.ok(await control.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width/2,r.y + r.height/2));
      }), '控件可见且未被遮挡 ' + width + 'px ' + control);
    }
    if (output) await page.screenshot({path:path.join(output,'token-' + width + 'x' + height + '.png')});
  }
  await page.mouse.click(10,120);
  await card.waitFor({state:'hidden'});
  assert.equal(tokenEvents().length, expected.length);
  console.log('PASS 悬停移出、点击固定、自动刷新、外部关闭与两档桌面及窄窗口布局');

  // Start from a clean page to force new requests rather than cached markets.
  await goHome();
  await waitPrice(home,state.gold);
  // Open just before the next 60 s poll and finish well inside the network timeout.
  await page.clock.fastForward(55_000);
  state.now += 55_000;
  const beforeOpen = calls.length;
  await delayedQuote(main, () => summary.press('Enter'), async () => {
    await field('hint').filter({hasText:'正在加载'}).waitFor();
    await page.clock.fastForward(6_000);
    state.now += 6_000;
    assert.equal(tokenEvents().length, expected.length);
  });
  await expectEvent('open');
  assert.equal(calls.length,beforeOpen + 1,'自动刷新不重复请求、不吞掉打开成功事件');
  await delayedQuote(classic, () => marketButton(classic).click(), async () => {
    assert.equal(await price.innerText(),'—', '切服加载时不能继续标示上一个服务器的价格');
    await marketButton(trr).click();
    await waitPrice(price,15000);
    await expectEvent('market',trr);
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await price.innerText(),'15,000');
  assert.equal(await home.innerText(),formatted(state.gold));
  state.fail = ann;
  await marketButton(ann).click();
  await card.locator('[data-stale=true]').waitFor();
  assert.equal(await price.innerText(), '—');
  assert.equal(await field('low').innerText(), '—');
  assert.equal(await home.innerText(),formatted(state.gold));
  await period(24).click();
  await page.keyboard.press('Escape');
  assert.equal(tokenEvents().length,expected.length);
  console.log('PASS 加载中自动刷新、乱序返回、加载清空、单服失败隔离与失败事件排除');

  state.fail = 'all';
  await goHome();
  await page.locator('#homeTokenStatus[data-stale=true]').waitFor();
  assert.equal(await home.innerText(), '—');
  assert.equal(await page.locator('#homeTokenUnit').isVisible(),false);
  await summary.press('Enter');
  await card.locator('[data-stale=true]').waitFor();
  assert.match(await field('reading').innerText(), /暂无/);
  assert.equal(await chart.getAttribute('role'), 'img');
  for (const key of ['change','low','high','mean']) assert.equal(await field(key).innerText(),'—');
  await page.keyboard.press('Escape');
  state.fail = null;
  state.fallback = true;
  await advance(1);
  await waitPrice(home,110000);
  assert.equal(tokenEvents().length,expected.length);
  await summary.press('Enter');
  await expectEvent('open');
  assert.equal(await source.getAttribute('href'), 'https://wowdata.top/wowtoken_retail');
  assert.match(await card.locator('.home-token-meta').innerText(), /本站读取/);
  assert.equal(await price.innerText(),'110,000');
  assert.equal(await field('high').innerText(),'103,000','备用源只展示现价，不写入官方走势');
  await chart.press('End');
  assert.match(await field('reading').innerText(), /101,000 金币/);

  state.fallback = false;
  state.gold++;
  const beforePoll = calls.length;
  await advance(1);
  await waitPrice(home,state.gold);
  await waitPrice(price,state.gold);
  assert.equal(await source.getAttribute('href'), 'https://wow.blizzard.cn/status/#/');
  assert.equal(calls.length,beforePoll + 1,'展开同服仅轮询一次');
  state.fail = 'all';
  await advance(1);
  await page.locator('#homeTokenStatus[data-stale=true]').waitFor();
  assert.equal(await home.innerText(),formatted(state.gold));
  assert.equal(await price.innerText(),formatted(state.gold));
  await advance(30);
  await waitPrice(home,'—');
  await waitPrice(price,'—');
  assert.equal(await source.isVisible(),false);
  assert.equal(await field('low').innerText(),'98,000','现价过期后，已采行情仍可核对');
  assert.equal(tokenEvents().length,expected.length);
  console.log('PASS 首次无数据、自动恢复、备用不混入历史、同服共享刷新、短时断网留价及过期隐藏');

  state.fail = null;
  const beforeHidden = calls.length;
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await advance(2);
  assert.equal(calls.length,beforeHidden);
  state.gold++;
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await waitPrice(home,state.gold);
  assert.equal(calls.length,beforeHidden + 1);
  await page.locator('[data-ia-tab=house]').click();
  await summary.waitFor({state:'hidden'});
  const outside = calls.length;
  await advance(2);
  assert.equal(calls.length,outside);
  await page.locator('[data-ia-tab=home]').click();
  await summary.waitFor();
  assert.equal(await card.isVisible(),false);
  assert.equal(tokenEvents().length,expected.length);
  trackOffline=true;
  await summary.press('Enter');
  await waitPrice(price,state.gold);
  await period(1).click();
  assert.equal(await period(1).getAttribute('aria-pressed'),'true');
  assert.equal(await field('low').innerText(),'100,500');
  await page.setViewportSize({width:390,height:844});
  const close = menu.locator('.token-sheet-close');
  await close.waitFor();
  assert.ok(await card.evaluate(el => el.scrollHeight <= el.clientHeight + 1), '常用窄屏应能完整读到图表与统计');
  await close.click();
  await card.waitFor({state:'hidden'});
  assert.ok(await summary.evaluate(el => el === document.activeElement));
  console.log('PASS 后台与离开首页暂停、返回恢复、统计不可用时仍可切换');

  trackOffline=false;
  await page.setViewportSize({width:1366,height:850});
  await goHome();
  await waitPrice(home,state.gold);
  const picker = page.getByRole('combobox',{name:'首页时光徽章默认服'});
  const cardSource = page.locator('#homeTokenStatus a');
  const start = events.length;
  const actions = () => events.slice(start).filter(e => ['wow_token_card_market','wow_token_source'].includes(e.event));
  async function expectActions(count) {
    for (let i=0;i<100 && actions().length<count;i++) await delay(20);
    assert.equal(actions().length,count);
  }
  // New tabs are intercepted separately so this suite has no live dependencies.
  await page.context().route(/^https:\/\/(wow\.blizzard\.cn|wowdata\.top)\//, route => route.fulfill({body:'source'}));
  async function openSource(link, url) {
    assert.equal(await link.getAttribute('href'), url);
    const [popup] = await Promise.all([page.waitForEvent('popup'),link.click()]);
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(popup.url(), url);
    assert.equal(await popup.evaluate(() => window.opener), null);
    await popup.close();
  }
  const official = 'https://wow.blizzard.cn/status/#/';
  assert.equal(await picker.inputValue(),main);
  assert.equal(await picker.locator('option').count(),4);
  assert.equal(await cardSource.innerText(),'官方更新');
  await picker.focus();
  await picker.press('ArrowDown');
  await waitPrice(home,23000);
  await expectActions(1);
  await openSource(cardSource,official);
  await expectActions(2);
  await summary.press('Enter');
  await waitPrice(price,23000);
  assert.equal(await marketButton(classic).getAttribute('aria-pressed'),'true');
  assert.equal(await source.innerText(),'官方更新');
  await marketButton(trr).click();
  await waitPrice(price,15000);
  await openSource(source,official);
  await expectActions(3);
  assert.deepEqual(actions().map(e=>[e.page,e.event,e.props]),[
    ['index:home','wow_token_card_market',{market:classic}],
    ['index:home','wow_token_source',{market:classic,source:'official'}],
    ['index:home','wow_token_source',{market:trr,source:'official'}]
  ]);
  if (output) fs.writeFileSync(path.join(output,'req210-card-events.json'), JSON.stringify(actions(),null,2)+'\n');
  assert.equal(await picker.inputValue(),classic);
  await page.keyboard.press('Escape');
  await card.waitFor({state:'hidden'});
  await summary.press('Enter');
  await waitPrice(price,23000);
  await page.keyboard.press('Escape');
  await goHome();
  await waitPrice(home,23000);
  assert.equal(await picker.inputValue(),classic);
  assert.equal(calls.at(-1).market,classic);
  await advance(1);
  await expectActions(3);
  console.log('PASS 首页键盘换服、刷新恢复、详情临时切服再打开、两处官方更新在新标签页打开及点击统计');

  await delayedQuote(trr, () => picker.selectOption(trr), async () => {
    assert.equal(await home.innerText(),'—');
    assert.equal(await cardSource.isVisible(),false);
    await picker.selectOption(ann);
    await waitPrice(home,6400);
  }, 1);
  await expectActions(4);
  assert.equal(actions().at(-1).props.market,ann);
  assert.equal(await home.innerText(),'6,400');
  state.fail = classic;
  await picker.selectOption(classic);
  await page.locator('#homeTokenStatus[data-stale=true]').waitFor();
  assert.equal(await home.innerText(),'—');
  assert.equal(await cardSource.isVisible(),false);
  state.fail = null;
  await advance(1);
  await waitPrice(home,23000);
  await expectActions(4);
  state.fallback = true;
  await picker.selectOption(main);
  await waitPrice(home,110000);
  await expectActions(5);
  assert.equal(await cardSource.innerText(),'备用 · 魔兽大数据');
  await openSource(cardSource,'https://wowdata.top/wowtoken_retail');
  await expectActions(6);
  assert.deepEqual(actions().at(-1).props,{market:main,source:'wowdata'});
  state.fallback = false;
  await page.evaluate(()=>localStorage.setItem('wb:token:homeMarket','bad-market'));
  await goHome();
  await waitPrice(home,state.gold);
  assert.equal(await picker.inputValue(),main);
  await page.addInitScript(() => {
    const fail = () => { throw new Error('blocked'); };
    Object.defineProperty(window,'localStorage',{get:fail});
  });
  await goHome();
  await waitPrice(home,state.gold);
  await picker.selectOption(trr);
  await waitPrice(home,15000);
  await page.getByText('浏览器未允许保存',{exact:false}).waitFor();
  await goHome();
  await waitPrice(home,state.gold);
  assert.equal(await picker.inputValue(),main);
  assert.deepEqual(errors,[]);
  console.log('PASS 卡片乱序、失败不串价、备用链接、无效与禁用偏好存储均可继续查看');
}

async function verify() {
  if (output) {
    const relative = path.relative(path.resolve(__dirname,'..'),path.resolve(output));
    assert.ok(relative.startsWith('..' + path.sep) || path.isAbsolute(relative), 'WB_VERIFY_OUTPUT 必须位于仓库外');
    fs.mkdirSync(output,{recursive:true});
  }
  const events = [];
  const server = preview().listen(0,'127.0.0.1');
  let browser;
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({channel:'chrome',headless:true});
    const page = await browser.newPage({viewport:{width:1366,height:850},timezoneId:'Asia/Shanghai'});
    await run(page,base,events);
    console.log('REQ-210 Chrome',browser.version(),'本机模拟行情回归通过');
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
