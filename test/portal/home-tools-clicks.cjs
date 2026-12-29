'use strict';
const assert = require('node:assert/strict');

// Use a fresh browser context and the loopback website. Never send test events to the collector.
module.exports = async function homeToolsClicks(browser, root) {
  assert.match(root, /^http:\/\/127\.0\.0\.1:\d+$/);
  const page = await browser.newPage({viewport:{width:1366,height:768}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== root || url.pathname === '/api/track') {
      errors.push('unexpected ' + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    window.__wbTrackTestSink = row => {
      if (!row.event.startsWith('home_tools_')) return;
      const log = JSON.parse(sessionStorage.getItem('test-tools') || '[]');
      log.push(row);
      sessionStorage.setItem('test-tools', JSON.stringify(log));
    };
  });
  const cards = () => page.locator('#homeModules [data-home-module]:visible').evaluateAll(
    els => els.map(el => el.dataset.homeModule));
  const ready = () => page.waitForSelector('#wbArrange:enabled');
  const open = () => page.click('#wbArrange');
  const modal = page.locator('#wbHomeToolsModal');
  const save = modal.locator('[data-save]');
  const count = name => page.evaluate(event => JSON.parse(sessionStorage.getItem('test-tools'))
    .filter(row => row.event === event).length, name);
  async function fits() {
    assert.ok(await modal.evaluate(el => [...el.querySelectorAll('.wb-tools,.wbt-columns,.wbt-directory')].every(
      box => box.scrollWidth <= box.clientWidth + 1 && box.getBoundingClientRect().bottom <= innerHeight + 1)));
    assert.ok(await modal.evaluate(el => [...el.querySelectorAll('.wbt-directory [data-tool]')].every(
      tile => tile.scrollHeight <= tile.clientHeight + 1)), '目录内文字应完整显示，不可压缩到下一行');
  }
  try {
    page.setDefaultTimeout(10000);
    await page.goto(root + '/#/home');
    await ready();
    const defaults = await cards();
    assert.ok(defaults.length >= 2 && defaults.length <= 8 && !defaults.includes('replay'));
    await open();
    await fits();
    const inputs = modal.locator('.wbt-options input');
    assert.equal(await inputs.count(), 11);
    const keys = await inputs.evaluateAll(els => els.map(el => el.value));
    assert.ok(!keys.includes('replay'));
    assert.ok(keys.includes('keystone') && keys.includes('ranks'));
    const expected = [...defaults.filter(k => k !== 'token'), ...keys.filter(k => !defaults.includes(k) && k !== 'token')].slice(0,8);
    if (defaults.includes('token')) await page.uncheck('#wbt-token');
    for (const key of expected) await page.check('#wbt-' + key);
    assert.equal(await modal.locator('input:disabled').count(), keys.length - 8);
    await fits();
    await modal.locator('.wbt-order li:nth-child(2) [data-move="-1"]').click();
    [expected[0],expected[1]] = [expected[1],expected[0]];
    await save.click();
    assert.deepEqual(await cards(), expected);
    assert.equal(page.url(), root + '/#/home');
    await page.reload();
    await ready();
    assert.deepEqual(await cards(), expected);
    await page.click('#wbAll');
    await fits();
    assert.equal(await modal.locator('[data-tool]').count(), keys.length);
    assert.equal(await modal.locator('[data-tool=replay]').count(), 0);
    await modal.locator('[data-tool=token]').click();
    await page.waitForSelector('#tokenMenu[open]');
    await page.evaluate(() => window.PortalHome.syncAccess());
    assert.ok(await page.isVisible('#tokenMenu[open]'));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#tokenMenu', {state:'hidden'});
    assert.deepEqual(await cards(), expected);
    await page.setViewportSize({width:390,height:750});
    await page.click('#wbAll');
    await fits();
    await page.keyboard.press('Escape');
    await open();
    await fits();
    for (const key of expected.slice(1)) await page.uncheck('#wbt-' + key);
    assert.ok(await save.isDisabled());
    page.once('dialog', d => d.dismiss());
    await page.keyboard.press('Escape');
    assert.ok(await modal.isVisible());
    await page.check('#wbt-' + expected[1]);
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'wb:home:tools:v1') throw Error('disabled');
        return write.call(this, key, value);
      };
    });
    await save.click();
    assert.match(await modal.innerText(), /保存失败/);
    assert.deepEqual(await cards(), expected);
    await page.reload();
    await ready();
    await open();
    await modal.locator('[data-default]').click();
    await save.click();
    assert.deepEqual(await cards(), defaults);
    await page.reload();
    await ready();
    assert.deepEqual(await cards(), defaults);
    await open();
    await save.click();
    assert.equal(await count('home_tools_save'), 1);
    assert.equal(await count('home_tools_reset'), 1);
    assert.equal(await count('home_tools_click'), 1);
    assert.equal(await count('home_tools_edit'), 4);
    assert.equal(await count('home_tools_open'), 2);
    assert.deepEqual(errors, []);
    const events = await page.evaluate(() => JSON.parse(sessionStorage.getItem('test-tools')));
    assert.ok(events.every(row => row.page === 'index:home' && !Object.keys(row.props).length));
    return events;
  } finally {
    await page.close();
  }
};
