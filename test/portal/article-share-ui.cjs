'use strict';
// Run with the REQ-175 browser test dependencies (playwright + jsqr). No backend or OS clipboard.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:55555';
const logo = '/assets/brand/logo_B_256.png';
const fixture = {
  blue: {
    kind: 'blue', label: 'PTR 测试中 · 美服蓝帖',
    title: 'PTR 测试中：《至暗之夜》12月22日更新，异闻装备、职业套装与专业知识调整',
    description: '八种异闻装备属性开放测试，多个职业套装与家宅装饰操作有调整。',
    author: '示例作者', date: '2026-12-23', image: origin + logo, art: '/guides/art/251.webp',
    url: origin + '/blue-news/post/' + 'a'.repeat(32) + '/?from=share'
  },
  guide: {
    kind: 'guide', label: '武器战士 · 团队副本', title: '斩杀阶段，武器战该留多少怒气？',
    author: '黑铁酒馆（授权转载）', date: '2026-12-22', art: '/guides/art/71.webp',
    url: origin + '/preview-ab12/guides/post/00112233-4455-4677-8899-aabbccddeeff/?from=share'
  }
};

async function verify({ decoder, snapshot = () => {} } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = [], external = [];
  try {
    for (const kind of ['blue', 'guide']) {
      const blue = kind === 'blue';
      const styles = blue ? ['/css/main.css', '/css/blue-news.css', '/css/wb-terms.css'] :
        ['/guides/guide.css', '/guides/browse.css', '/guides/studio.css'];
      styles.push('/css/article-share.css');
      const files = new Set([...styles, '/css/main.css', logo, '/js/vendor/qrcode.js', '/js/articleShare.js']);
      const item = fixture[kind];
      const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      p.setDefaultTimeout(5000);
      p.on('pageerror', err => errors.push(err.message));
      await p.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) {
          external.push(url.origin);
          return route.abort();
        }
        if (url.pathname === '/') {
          const head = styles.map(s => '<link rel="stylesheet" href="' + s + '">').join('');
          const body = '<button type="button" id="trigger">分享</button>' +
            '<script src="/js/vendor/qrcode.js"></script><script src="/js/articleShare.js"></script>';
          return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="zh-CN"><head>' +
            head + '</head><body class="' + (blue ? 'wb-news' : '') + '">' + body + '</body></html>' });
        }
        if (files.has(url.pathname)) return route.fulfill({ path: path.join(root, url.pathname) });
        if (url.pathname === item.art && process.env.WB_GUIDE_ART_ROOT) {
          return route.fulfill({ path: path.join(process.env.WB_GUIDE_ART_ROOT, path.basename(item.art)) });
        }
        return route.fulfill({ status: 404 });
      });
      await p.goto(origin);
      await p.addScriptTag({ content: decoder || fs.readFileSync(require.resolve('jsqr'), 'utf8') });
      await p.evaluate(item => {
        window.item = item;
        window.events = [];
        Object.defineProperty(navigator, 'clipboard', { value: { async writeText(t) {
          if (window.deny) throw new Error('拒绝');
          if (window.delay) await new Promise(resolve => { window.release = resolve; });
          window.copied = t;
        } } });
        document.querySelector('#trigger').onclick = () => window.WBArticleShare.open({
          ...window.item, body: 'SHOULD_NOT_APPEAR', track: (...args) => window.events.push(args)
        });
      }, item);

      const dialog = p.locator('dialog.wb-article-share[open]');
      const action = name => dialog.locator('[data-share-action="' + name + '"]');
      const open = () => p.locator('#trigger').click();
      async function bounds() {
        assert.ok(await dialog.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
            el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
        }), kind + ' bounds');
      }
      async function decode(el) {
        return el.evaluate(img => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
          return [canvas.width, canvas.height, window.jsQR(data, canvas.width, canvas.height)?.data];
        });
      }
      await open();
      await bounds();
      assert.equal(await action('copy').evaluate(el => el === document.activeElement), true);
      await p.keyboard.press('Tab');
      assert.ok(await action('link').evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'));
      await action('poster').hover();
      await p.mouse.down();
      assert.ok(await action('poster').evaluate(el => el.matches(':hover:active')));
      await p.mouse.move(0, 0);
      await p.mouse.up();
      assert.equal((await decode(dialog.locator('canvas')))[2], item.url);
      await snapshot(p, kind + '-desktop');
      await action('copy').click();
      const text = ['【' + item.label + '】', item.title.replace('PTR 测试中：',''), item.author + ' · ' + item.date, item.url].join('\n');
      assert.equal(await p.evaluate(() => window.copied), text);
      await action('link').click();
      assert.equal(await p.evaluate(() => window.copied), item.url);
      await p.evaluate(() => { window.deny = true; });
      for (const op of ['link', 'copy']) {
        await action(op).click();
        const value = await dialog.locator('textarea').evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd));
        assert.equal(value, op === 'copy' ? text : item.url);
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await bounds();
      await snapshot(p, kind + '-manual');
      await action('poster').click();
      await action('download').waitFor();
      await bounds();
      await snapshot(p, kind + '-poster');
      const [download] = await Promise.all([p.waitForEvent('download'), action('download').click()]);
      assert.match(download.suggestedFilename(), /\.png$/);
      const png = fs.readFileSync(await download.path());
      const pngImage = await p.evaluateHandle(async src => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      }, 'data:image/png;base64,' + png.toString('base64'));
      assert.deepEqual(await decode(pngImage), [1080, 1350, item.url]);
      await action('back').click();
      await bounds();
      await snapshot(p, kind + '-mobile');
      await p.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await p.evaluate(() => document.activeElement.id), 'trigger');
      assert.deepEqual(await p.evaluate(() => window.events),
        ['open', 'copy', 'link', 'fallback', 'fallback', 'poster', 'download'].map(x => [x]));

      await p.evaluate(() => { window.deny = false; window.delay = true; });
      await open();
      await action('link').click();
      assert.ok(await action('link').isDisabled() && await action('poster').isDisabled());
      await action('close').click();
      await p.evaluate(() => { window.release(); window.delay = false; });
      assert.deepEqual(await p.evaluate(() => window.events.at(-1)), ['open']);
      await p.setViewportSize({ width: 320, height: 600 });
      await p.evaluate(() => {
        window.item.title = '<img src=x onerror=alert()>测试'.repeat(8);
        window.item.description = 'A'.repeat(300);
        window.item.author = '很长的署名'.repeat(12) + '（授权转载）';
        window.item.image = 'https://invalid.example/cover.png';
        window.item.art = '/guides/art/999999.webp';
      });
      await open();
      await bounds();
      assert.equal(await dialog.locator('strong img').count(), 0);
      await action('poster').click();
      await action('download').waitFor();
      await bounds();
      assert.deepEqual(await decode(dialog.locator('.wb-share-preview img')), [1080, 1350, item.url]);
      await snapshot(p, kind + '-long');
      await action('close').click();
      await p.evaluate(() => { window.item.url += '&private=do-not-share'; });
      await open();
      assert.equal(await action('copy').count(), 0);
      assert.equal(await dialog.locator('canvas').count(), 0);
      await action('close').click();
      await p.evaluate(item => {
        window.item = item;
        HTMLCanvasElement.prototype.toDataURL = () => { throw new Error('导出失败'); };
      }, item);
      await open();
      await action('poster').click();
      await dialog.locator('[data-state="error"]').waitFor();
      assert.ok(await action('copy').isEnabled());
      assert.deepEqual(await p.evaluate(() => window.events.slice(-2)), [['open'], ['error']]);
      await action('close').click();
      await p.evaluate(item => { window.item = item; window.qrcode = undefined; }, item);
      await open();
      assert.ok(await action('poster').isDisabled());
      assert.ok(await action('copy').isEnabled());
      assert.deepEqual(await p.evaluate(() => window.events.slice(-3)), [['error'], ['open'], ['error']]);
      await p.close();
      console.log(kind + ' 1366 / 390, clipboard, manual selection, QR, PNG, escaped text, missing art & failure states passed');
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  } finally { await browser.close(); }
}

module.exports = verify;
if (require.main === module) verify().catch(err => { console.error(err); process.exitCode = 1; });
