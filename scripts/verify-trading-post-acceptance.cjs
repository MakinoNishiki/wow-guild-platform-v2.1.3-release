'use strict';
// BUG-150. Run against server.js with WB_TRADING_POST_ROOT configured.
// Only a loopback port is accepted. No account, production URLs or analytics writes.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const port = process.argv[2] ?? '55756';
assert(/^\d{1,5}$/.test(port) && +port > 0 && +port <= 65535, '仅可指定本机端口');
const origin = new URL('http://127.0.0.1:' + port).origin;
const url = origin + '/trading-post/#shop/2026-12';
const base = path.resolve(__dirname, '../design-plans/req231-trading-post/data');
const catalog = new Map();
for (const key of ['2026-12','2026-09','2026-02','2025-12','archive-2024','archive-2025','archive-2026']) {
  for (const row of [require(path.join(base, key + '.json'))].flat()) {
    assert(!catalog.has(row.month), row.month);
    catalog.set(row.month, row);
  }
}
const months = Array.from({length:29}, (_, i) => new Date(Date.UTC(2026,11-i,1)).toISOString().slice(0,7));
// Use the checked article corrections independently of the browser's response.
const names = new Map();
for (const [m,i,,original,client] of require('./req231-matches.cjs').resolve(catalog)) {
  if (original !== client) names.set(m+'/'+i,client);
}
for (const [m,i,id,client] of [
  ['2024-09',37,212227,'裘谊之狐的缰绳'],
  ['2024-10',31,190710,'观察者的笼中之眼'],
  ['2024-10',34,212630,'威严碧蓝孔雀的缰绳'],
  ['2026-01',1,212631,'夺目日冕孔雀的缰绳']
]) {
  assert.equal(catalog.get(m).items[i].id,id);
  names.set(m+'/'+i,client);
}
assert.equal(names.size,22);
const label = (month,row,index) => (names.get(month+'/'+index)||row.name).replace(/^(套装|军械)：/, '');
const dagger = '#items a[href="#shop/2026-12/248733"]';
const reward = '#reward a[href="#shop/2026-12/249745"]';
const notice = '#shopNotice';

async function month(page, key) {
  const data = catalog.get(key);
  const title = key.slice(0,4) + ' 年 ' + Number(key.slice(5)) + ' 月商栈';
  if (await page.inputValue('#month') !== key) await page.selectOption('#month', key);
  await page.waitForFunction(t => document.querySelector('#heading').innerText === t, title);
  assert.equal(await page.title(), title + ' · 魔兽管家');
  assert.equal(await page.innerText('#matches'), '共 ' + data.items.length + ' 件', key);
  assert.deepEqual(await page.locator('#reward .cover h2').allInnerTexts(), data.rewards.map((r,i)=>label(key,r,-1-i)), key);
  for (let n = 48; n < data.items.length; n += 48) await page.click('#more');
  assert.equal(await page.locator('#more').count(), 0);
  const shown = await page.locator('#items .good').evaluateAll(rows => rows.map(el =>
    el.querySelector('.name strong').innerText + '=' + el.querySelector('.price').innerText));
  assert.deepEqual(shown.sort(), data.items.map((r,i) => label(key,r,i) + '=' + r.price).sort(), key);
  const hrefs = await page.locator('#reward a,#items .good').evaluateAll(rows=>rows.map(el=>el.hash));
  assert.equal(new Set(hrefs).size,data.items.length+data.rewards.length,key+' 有重复商品链接');
  if(key==='2025-07') {
    const tiers=await page.locator('#reward p').allTextContents();
    assert.deepEqual(tiers.map(t=>parseInt(t,10)),[600,1000,1400]);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key + ' 横向溢出');
  assert(await page.isHidden(notice), key + ' 资源提示异常');
}

async function preview(page) {
  await page.click(reward);
  await page.click('#openModel');
  await page.waitForSelector('#openModel[aria-pressed="true"]');
  const drawn = selector => page.waitForFunction(sel => {
    const canvas = document.querySelector(sel);
    return canvas?.offsetWidth && canvas.offsetHeight && canvas.drawCount > 0;
  }, selector);
  await drawn('#model canvas');
  await page.click('#tryOn');
  await drawn('#wardrobe[open][data-state="ready"] canvas');
  await page.click('#wardrobe [data-exit]');
  await page.click('#back');
  await page.locator(dagger).hover();
  const video = dagger + ' video[data-clip="248733"]';
  await page.waitForFunction(sel => {
    const v = document.querySelector(sel);
    return v?.classList.contains('playing') && !v.paused && v.videoWidth > 0 &&
      getComputedStyle(v).opacity === '1' && v.getBoundingClientRect().bottom > 0 &&
      v.getBoundingClientRect().top < innerHeight;
  }, video);
  await page.waitForFunction(sel => {
    const v = document.querySelector(sel);
    return v.duration > .2 && v.currentTime < v.duration - .2;
  }, video);
  const t = await page.locator(video).evaluate(v => v.currentTime);
  await page.waitForFunction(([sel, t]) => {
    const v = document.querySelector(sel);
    return !v.paused && (v.currentTime - t + v.duration) % v.duration > .15;
  }, [video,t]);
  console.log('249745 详情和角色试穿绘制成功，248733 列表视频可见且播放时间推进');
}

async function main() {
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
  const errors = [];
  async function visit(width, failure) {
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:width<500,
      timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:width<500?'reduce':'no-preference'});
    page.setDefaultTimeout(15000);
    page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{value:{}});
      const gl = WebGL2RenderingContext.prototype;
      for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const draw = gl[name];
        gl[name] = function(...args) {
          this.canvas.drawCount = (this.canvas.drawCount || 0) + 1;
          return draw.apply(this, args);
        };
      }
    });
    let injected = false;
    await page.route('**/*', route => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== origin || req.method() !== 'GET') return route.abort();
      const target = failure === 'archive' ? '/trading-post/data/archive-2024.json' : '/trading-post/models.json';
      if (failure && !injected && u.pathname === target) {
        injected = true;
        if (failure === 'offline' || failure === 'archive') return route.abort('failed');
        if (failure === '503') return route.fulfill({status:503,json:{}});
        return route.fulfill({status:200,json:{ids:[],posters:[],icons:[],tryOn:[],clips:[],pastIcons:[],archive:[]}});
      }
      return route.continue();
    });
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.waitForSelector('#catalog:not([hidden]) .good');
    assert.equal(injected, Boolean(failure));
    return page;
  }
  try {
    const page = await visit(1366);
    assert.deepEqual(await page.locator('#month option').evaluateAll(opts=>opts.map(o=>o.value)),months);
    for (const key of [...months].reverse()) await month(page,key);
    console.log('已逐月切换 29 期，核对标题、奖励、数量和全部商品价格', months.reduce((n,k)=>n+catalog.get(k).items.length,0), '件');
    await preview(page);
    await page.close();
    const narrow = await visit(390);
    for (const key of ['2024-08','2026-09','2026-12']) await month(narrow,key);
    await narrow.tap(reward);
    await narrow.waitForSelector('#tryOn');
    assert(await narrow.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await narrow.close();
    console.log('390×844 首期、长月单、本期和奖励详情无横向溢出');
    for (const failure of ['empty','offline','503']) {
      const fallback = await visit(1366, failure);
      assert.match(await fallback.innerText(notice), /外观资源/);
      assert.equal(await fallback.locator('#items video').count(),0);
      assert.equal(await fallback.locator('#items .price').count(),catalog.get('2026-12').items.length);
      await fallback.fill('#search','寒冰短刀');
      await fallback.evaluate(()=>{window.retries=[]; window.WBTrack={
        event:event=>window.retries.push(event),pageView:page=>window.retries.push(page)
      };});
      await fallback.click(notice+' [data-retry]');
      await fallback.waitForSelector(dagger + ' video');
      assert.equal(await fallback.inputValue('#search'),'寒冰短刀');
      assert.deepEqual(await fallback.evaluate(()=>window.retries),[],'原页面重试不重复统计访问');
      assert(await fallback.isHidden(notice));
      await fallback.click(reward);
      await fallback.waitForSelector('#openModel');
      assert(await fallback.isVisible('#tryOn'));
      await fallback.close();
      console.log('模拟资源清单', failure, '提示可见，价格保留，点击重新加载恢复动态、3D 与角色试穿入口');
    }
    const archive = await visit(390, 'archive');
    assert.match(await archive.innerText(notice), /部分月份/);
    assert.equal(await archive.locator('#month option').count(), 24);
    await archive.tap(notice + ' [data-retry]');
    await archive.waitForFunction(() => document.querySelectorAll('#month option').length === 29);
    await month(archive, '2024-08');
    await archive.tap('#items a[href$="/54811"]');
    await archive.tap('#openModel');
    await archive.waitForSelector('#model canvas:visible');
    assert.match(await archive.innerText('#detail h1'),/星骓/);
    await archive.close();
    console.log('往期清单请求失败后其余 24 期可见，重试恢复 29 期并查看首期');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
main().catch(err=>{console.error(err);process.exitCode=1});
