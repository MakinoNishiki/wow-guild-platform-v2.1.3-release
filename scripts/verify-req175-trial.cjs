'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:54886/design-plans/req175-trial/index.html';

async function run() {
  const browser = await chromium.launch({channel:process.env.TRIAL_BROWSER || 'msedge'});
  try {
    const ctx = await browser.newContext({permissions:['clipboard-read','clipboard-write']});
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button',{name,exact:true});
    const choose = name => page.locator('.answers button').filter({hasText:name}).click();
    await page.goto(base);
    await choose('停车，卸下一箱药');
    await choose('我迎上最前面那只');
    await choose('把它带离车轴');
    await choose('等它扑空');
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    await page.getByLabel('分享卡趣味标签').selectOption('aries');
    const link = page.getByLabel('这张手记的分享链接');
    const url = await link.inputValue();
    assert.match(url, /#s=warrior_arms&t=aries$/);
    assert.ok(!/localhost|127\.0\.0\.1/.test(url));
    await page.waitForFunction(() => document.querySelector('.png-preview')?.naturalWidth === 960);
    assert.ok(await page.locator('.seal img').evaluate(img => img.complete && img.naturalWidth > 0));
    const downloading = page.waitForEvent('download');
    await button('保存 PNG').click();
    const file = await downloading;
    const png = await fs.readFile(await file.path());
    assert.equal(png.readUInt32BE(16),960);
    assert.equal(png.readUInt32BE(20),620);
    await button('复制图片').click();
    await page.getByRole('status').filter({hasText:'图片已复制'}).waitFor();
    const copied = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const img = await createImageBitmap(await item.getType('image/png'));
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = img.width; ctx.canvas.height = img.height;
      ctx.drawImage(img,0,0);
      const bytes = ctx.getImageData(0,0,img.width,img.height).data;
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      return Array.from(digest).join(',');
    });
    const expected = await page.locator('.png-preview').evaluate(async img => {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = img.naturalWidth; ctx.canvas.height = img.naturalHeight;
      ctx.drawImage(img,0,0);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
        ctx.getImageData(0,0,img.naturalWidth,img.naturalHeight).data))).join(',');
    });
    assert.equal(copied,expected);
    if (process.env.TRIAL_PNG_CHECK) await fs.writeFile(process.env.TRIAL_PNG_CHECK,png);
    await button('复制链接').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()),url);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'write', {configurable:true, value: async () => {
        throw new DOMException('Test denied clipboard','NotAllowedError');
      }});
    });
    await button('复制图片').click();
    await page.getByRole('status').filter({hasText:'右键上方卡图'}).waitFor();
    assert.equal(await button('保存 PNG').isEnabled(),true);
    await page.route('**/icons/specs/warrior_arms.png', route => route.fulfill({status:404,body:''}));
    await page.getByLabel('分享卡趣味标签').selectOption('fire');
    await page.getByText('手记图未生成，请刷新后重试。',{exact:true}).waitFor();
    assert.equal(await button('复制图片').isDisabled(),true);
    await page.unroute('**/icons/specs/warrior_arms.png');
    await page.getByLabel('分享卡趣味标签').selectOption('aries');
    await page.waitForFunction(() => document.querySelector('.png-preview')?.naturalWidth === 960);

    await button('存入我的档案').click();
    await button('模拟登录后继续').click();
    await button('确认保存本次结果').click();
    assert.equal(await page.locator('.visitor-preview .profile-card').count(),0);
    await page.getByLabel('公开我的模拟档案').check();
    await page.getByLabel('在档案展示这张试炼卡').check();
    assert.match(await page.locator('.visitor-preview').innerText(),/战士 · 武器/);
    await button('以访客身份查看').click();
    assert.match(await page.locator('.profile-card').innerText(),/白羊座/);
    await button('返回我的设置').click();
    await page.getByLabel('在档案展示这张试炼卡').uncheck();
    await button('以访客身份查看').click();
    assert.equal(await page.locator('.profile-card').count(),0);
    await button('♫ 音乐关').click();
    await page.waitForFunction(() => !document.querySelector('audio').paused && document.querySelector('audio').currentTime > 0.1);
    await button('♫ 音乐开').click();
    assert.ok(await page.locator('audio').evaluate(audio => audio.paused));

    const mobile = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto(url);
    assert.match(await mobile.locator('.profile-card').innerText(),/战士 · 武器[\s\S]*白羊座/);
    assert.equal(await mobile.locator('.diary, .switch, .identity:visible').count(),0);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    await mobile.getByRole('heading',{name:'最后一个位置留给谁'}).waitFor();

    // Walk every branch using actual controls. Both first-act decisions must survive
    // into the ending. The expected roster comes from the site's current icon set.
    const specFiles = (await fs.readdir(require('node:path').join(__dirname,'../assets/icons/specs')))
      .filter(f => /^[a-z]+_[a-z]+\.png$/.test(f)).map(f => f.slice(0,-4)).sort();
    const cases = await page.evaluate(() => Object.entries(pathsByPosition).flatMap(([key, groups]) =>
      groups.flatMap(group => group[2].split(' ').map(id =>
        ({stance:routes[key].action,approach:group[0],move:endings.get(id).action,id})))));
    assert.deepEqual(cases.map(c => c.id).sort(),specFiles);
    const queue = ['停车，卸下一箱药','把药先送走'].flatMap(fork => cases.map(c => ({...c,fork})));
    await Promise.all(Array.from({length:3},async () => {
      const test = await ctx.newPage();
      test.on('pageerror', error => errors.push(error.message));
      while (queue.length) {
        const c = queue.shift();
        await test.goto(base);
        for (const label of [c.fork,c.stance,c.approach,c.move]) {
          await test.locator('.answers button').filter({hasText:label}).click();
        }
        assert.equal(await test.locator('.diary li').count(),4);
        assert.match(await test.locator('.diary li').first().innerText(),new RegExp(c.fork));
        await test.waitForFunction(() => document.querySelector('.seal img')?.naturalWidth > 0);
        assert.ok((await test.locator('.seal img').getAttribute('src')).endsWith('/'+c.id+'.png'));
      }
      await test.close();
    }));
    assert.deepEqual(errors,[]);
    console.log('PASS: ' + cases.length * 2 + ' story paths, PNG and clipboard pixels, share link, mobile landing, archive visibility, audio play/pause.');
  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
