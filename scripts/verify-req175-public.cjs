'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

async function verify() {
  const origin = new URL(process.argv[2] || 'http://trial.localhost:54887').origin;
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const context = await browser.newContext({viewport:{width:1366,height:915}});
    await context.route('**/api/track', route => route.fulfill({status:204}));
    const page = await context.newPage();
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    const first = page.locator('#homeModules > :first-child');
    assert.equal(await first.getAttribute('data-home-module'),'trial');
    await first.click();
    await page.getByRole('heading',{name:'来，火边还有个座。'}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/trial/');
    await page.getByRole('link',{name:'返回魔兽管家首页'}).click();
    await page.locator('#page-home .home-entry-card').filter({hasText:'职业与专精测试'}).click();
    await page.getByRole('button',{name:'跟上车队'}).waitFor();
    await page.locator('.scene-camera img').evaluate(img => img.decode());
    await page.screenshot({path:path.join(os.tmpdir(),'req175-public-intro.png')});
    await page.getByRole('button',{name:'跟上车队'}).click();
    for (const [index,choice] of [0,0,0,1,0,0,3,2,1,1].entries()) {
      const options = page.locator('.answers button');
      assert.equal(await options.count(),4);
      await options.nth(choice).click();
      if (index === 1) {
        await page.getByRole('heading',{name:'被扯断的哨绳'}).waitFor();
        await page.getByRole('button',{name:'跟着守桥人去岔路'}).click();
      }
    }
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    assert.equal(await page.locator('#identity').isVisible(),false);
    assert.equal(await page.getByRole('button',{name:'存入我的档案'}).count(),0);
    await page.getByLabel('昵称（选填）').fill('雾路来客');
    const link = page.getByRole('textbox',{name:'这张手记的分享链接'});
    const url = await link.inputValue();
    const shared = new URL(url);
    assert.equal(shared.origin + shared.pathname,origin+'/trial/');
    assert.deepEqual([...new URLSearchParams(shared.hash.slice(1))],[['s','warrior_arms'],['n','雾路来客']]);
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'保存 PNG'}).click();
    const file = await download;
    const png = await fs.readFile(await file.path());
    assert.equal(png.readUInt32BE(16),960);
    await file.saveAs(path.join(os.tmpdir(),'req175-public-card.png'));
    const visitor = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await visitor.route('**/api/track', route => route.fulfill({status:204}));
    const mobile = await visitor.newPage();
    await mobile.goto(url,{waitUntil:'domcontentloaded'});
    await mobile.getByText('署名　雾路来客',{exact:true}).waitFor();
    await mobile.getByRole('button',{name:/^回复，/}).click();
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    await mobile.getByRole('button',{name:'跟上车队'}).click();
    await mobile.getByRole('heading',{name:'起雾前的装车'}).waitFor();
    console.log('PASS 首页固定首卡、返回首页、序章、十次选择、武器结局、署名 PNG、手机收件人独立开局',url);
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
