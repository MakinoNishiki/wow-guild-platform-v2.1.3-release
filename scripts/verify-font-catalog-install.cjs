// Run against a running font-manager page. Chrome writes only to its temporary origin-private storage.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run() {
  const url = new URL(process.argv[2] || 'http://127.0.0.1:5000/font-manager/');
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const address = new URL(route.request().url());
      if (address.pathname === '/js/track.js') return route.fulfill({body:''});
      if (address.origin === url.origin || !/^https?:$/.test(address.protocol)) return route.continue();
      errors.push('Unexpected external request: ' + address.origin);
      return route.abort();
    });
    await page.addInitScript(() => {window.showDirectoryPicker = () => navigator.storage.getDirectory();});
    await page.goto(url.href);
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const game = await root.getDirectoryHandle('_retail_', {create:true});
      const fonts = await game.getDirectoryHandle('Fonts', {create:true});
      const slot = await fonts.getFileHandle('ARKai_T.TTF', {create:true});
      const writer = await slot.createWritable();
      await writer.write('original-marker');
      await writer.close();
    });
    await page.locator('#pickGame').click();
    await page.locator('#rescanGame:enabled').waitFor();
    await page.locator('[data-type="全部"]').click();
    const families = await page.locator('#fonts button').evaluateAll(buttons => buttons.map(b => b.fontEntry.n));
    assert.equal(families.length, await page.evaluate(() => FONT_REVIEW.length));
    assert.ok(families.length > 0);
    const status = page.locator('#installStatus');
    for (const [i,family] of families.entries()) {
      await page.locator('#fonts button').nth(i).click();
      await page.locator('#applyFont').click();
      await page.locator('#confirmInstall').click();
      await status.filter({hasText:'已应用「' + family + '」'}).waitFor();
      await page.evaluate(async name => {
        const root = await navigator.storage.getDirectory();
        const dir = await (await root.getDirectoryHandle('_retail_')).getDirectoryHandle('Fonts');
        const file = await (await dir.getFileHandle('ARKai_T.TTF')).getFile();
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
        const hex = Array.from(hash, b => b.toString(16).padStart(2,'0')).join('');
        if (hex !== WBFontSources[name][0]) throw new Error('Installed file mismatch: ' + name);
      },family);
      await page.locator('#deleteFont').click();
      await page.locator('#confirmInstall').click();
      await status.filter({hasText:'已删除已应用字体'}).waitFor();
      const restored = await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const dir = await (await root.getDirectoryHandle('_retail_')).getDirectoryHandle('Fonts');
        return (await (await dir.getFileHandle('ARKai_T.TTF')).getFile()).text();
      });
      assert.equal(restored, 'original-marker', family + ' original restored');
    }
    assert.deepEqual(errors, []);
    console.log('PASS', families.length, 'catalogue buttons applied, SHA-256 verified and original restored without external requests');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
