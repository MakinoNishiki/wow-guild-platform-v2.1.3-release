'use strict';
// REQ-259. Serve the real homepage in an isolated browser. Never send telemetry or touch the clipboard.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:56305';
const thumb = '/assets/brand/home-trial-road.webp';
const original = '/trial/road.png';
const qr = '/assets/qq-group-qr.png';
const other = '/trial/scene-1.webp';

async function exercise(browser, failFirst) {
  const page = await browser.newPage({viewport:{width:1366,height:768}, hasTouch:failFirst});
  page.setDefaultTimeout(6500);
  const errors = [], requests = [];
  let releaseApp, releaseConfig;
  const appGate = new Promise(resolve => { releaseApp = resolve; });
  const configGate = new Promise(resolve => { releaseConfig = resolve; });
  if (failFirst) await page.addInitScript(() => {
    localStorage.setItem('wb:home:tools:v1',JSON.stringify(['fonts','drops']));
  });
  // A manual refresh returns the same campaign unless the editor actually changed it.
  const campaignEnd = Date.now() + 60000;
  const count = resource => requests.filter(item => item === resource).length;
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.__wbTrackTestSink = () => {};
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text => {window.copied = text;}}});
  });
  await page.route('**/*', async route => {
    const {origin:host, pathname:url} = new URL(route.request().url());
    if (host !== origin) return route.abort();
    requests.push(url);
    if (url === '/js/app.js') await appGate;
    if (url === '/api/portal/home') await configGate;
    if (url === '/api/portal/home') return route.fulfill({json:{
      modules:['drops','fonts'], banners:[original,other].map((img,id) => ({
        id:id + 1, name:'活动' + id, img, target:'/trial/', revision:1, end:campaignEnd
      }))
    }});
    if (url.startsWith('/api/')) return route.fulfill({json:{}});
    if (failFirst && (url === thumb || url === qr) && count(url) === 1) return route.abort();
    const file = path.resolve(root, url.startsWith('/trial/') ? 'design-plans/req175-trial/'+url.slice(7) :
      url.slice(1) || 'index.html');
    if (file.startsWith(root+path.sep) && /\.(?:html|js|css|svg|png|ico|webp)$/.test(file) && fs.existsSync(file))
      return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  });
  try {
    const fetching = page.waitForRequest(origin+'/api/portal/home');
    await page.goto(origin+'/#/home',{waitUntil:'commit'});
    await fetching;
    assert.equal(await page.locator('#homeModules').isVisible(), false);
    assert.equal(await page.locator('#wbToolsLoading').isVisible(), true);
    releaseConfig();
    await page.waitForSelector('#homeModules');
    assert.deepEqual(await page.locator('#homeModules > [data-home-module]:not([hidden])')
      .evaluateAll(links=>links.map(el=>el.dataset.homeModule)),failFirst?['fonts','drops']:['drops','fonts']);
    assert.equal(await page.locator('#mainContent > .topbar').isVisible(), false);
    assert.equal(await page.locator('#wbArrange').isDisabled(), true);
    assert.equal(await page.locator('#wbAll').isDisabled(), true);
    assert.equal(count('/api/portal/home'),1);
    releaseApp();
    await page.waitForLoadState('load');
    assert.equal(await page.locator('#wbArrange').isEnabled(), true);
    assert.equal(await page.locator('#wbAll').isEnabled(), true);
    await page.evaluate(() => {
      iaEnterShell(); iaSyncTopRight(); iaSetHash('#/home'); iaApplyRoute();
      return PortalHome.refresh();
    });
    const banner = page.locator('#homeCampaigns img');
    await page.waitForFunction(width => document.querySelector('#homeCampaigns img')?.naturalWidth === width,
      failFirst ? 1536 : 960);
    assert.equal(await banner.getAttribute('src'), failFirst ? original : thumb);
    const serviceHeight=await page.locator('#homeCampaigns').evaluate(node=>node.getBoundingClientRect().height);
    assert.equal(await page.locator('.home-hero').evaluate(node=>node.getBoundingClientRect().height),serviceHeight);
    assert.equal(await page.locator('#homeCampaigns a').getAttribute('href'), origin+'/trial/');
    assert.equal(count(original), failFirst ? 1 : 0);
    assert.equal(count(thumb), 1);
    assert.equal(count(qr), 0);
    const button = page.locator('#feedbackBtn');
    const code = page.locator('.fb-qr-wrap img');
    assert.equal(await code.getAttribute('src'), null);
    if (failFirst) {
      await button.tap();
      await page.waitForFunction(() => document.querySelector('.fb-qr-wrap').hidden);
      await page.tap('#feedbackQqCopy');
      assert.equal(await page.evaluate(() => window.copied), '1104273954');
      await page.keyboard.press('Escape');
      await button.tap();
    } else await button.hover();
    await code.evaluate(img => img.decode());
    assert.equal(await code.isVisible(), true);
    assert.equal(await code.evaluate(img => img.naturalWidth), 1284);
    assert.ok(await page.locator('#feedbackCard').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await page.keyboard.press('Escape');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    await button.press('Enter');
    await page.click('#feedbackQqCopy');
    assert.equal(await page.evaluate(() => window.copied), '1104273954');
    assert.equal(count(qr), failFirst ? 2 : 1);
    await page.keyboard.press('Escape');
    await page.click('#homeCampaigns button:last-child');
    assert.equal(await banner.getAttribute('src'), other);
    assert.deepEqual(errors, []);
  } finally { releaseConfig(); releaseApp(); await page.close(); }
}

module.exports = async browser => {
  await exercise(browser, false);
  await exercise(browser, true);
  console.log('PASS: homepage thumbnail, fallback, other banner, deferred QR, hover, touch, keyboard, copy and retry');
};
if (require.main === module) (async () => {
  const browser = await require('playwright').chromium.launch({channel:'chrome'});
  try { await module.exports(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
