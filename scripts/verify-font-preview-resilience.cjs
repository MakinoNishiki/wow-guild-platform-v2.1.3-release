// Exercise the public font page in Chrome without touching a player's files.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname,'../font-manager');
const address = 'http://127.0.0.1:57984/font-manager/index.html';
async function run() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const context = await browser.newContext();
    await context.route('http://127.0.0.1:57984/**', route => {
      const pathname = new URL(route.request().url()).pathname;
      if (!pathname.startsWith('/font-manager/')) return route.fulfill({status:404,body:''});
      return route.fulfill({path:path.join(root,pathname.slice('/font-manager/'.length))});
    });
    const page = await context.newPage();
    const uncaught=[];
    page.on('pageerror',e=>uncaught.push(e.message));
    let releaseIndex;
    const indexGate=new Promise(resolve=>{releaseIndex=resolve;});
    await page.route('**/font-review-data.js*',async route=>{await indexGate;await route.fallback();});
    const navigation=page.goto(address);
    const raw=page.locator('#originalScenes');
    await raw.getByRole('link',{name:/打开任务正文原图/}).waitFor();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#originalScenes img')).every(img=>img.naturalWidth===640));
    assert.equal(await page.locator('.layout').isVisible(),false);
    const newTab=page.waitForEvent('popup');
    await raw.getByRole('link',{name:/打开任务正文原图/}).click();
    const picture=await newTab;
    await picture.waitForURL('**/game-quest.png');
    await picture.close();
    releaseIndex();
    await navigation;
    await page.waitForSelector('#scenes .scene-ink');
    assert.equal(await page.evaluate(()=>FONT_REVIEW.length),248);
    const requested=await page.evaluate(()=>performance.getEntriesByType('resource').filter(row=>row.name.includes('/samples/')).length);
    assert.equal(requested,1,'opening the page should fetch only the chosen font pack');

    // Catalog script absent, including reload after the network is restored.
    await page.unroute('**/font-review-data.js*');
    await page.route('**/font-review-data.js*',r=>r.abort());
    await page.reload();
    assert.equal(await raw.locator('img').first().isVisible(),true);
    assert.match(await page.locator('#fontBoot').innerText(),/未能加载/);
    await page.unroute('**/font-review-data.js*');
    await page.locator('#fontBoot a').click();
    await page.waitForSelector('#scenes .scene-ink');

    await page.route('**/scene-samples.js*',r=>r.abort());
    await page.reload();
    assert.match(await page.locator('#fontBoot').innerText(),/未能加载/);
    assert.equal(await raw.locator('img').last().isVisible(),true);
    await page.unroute('**/scene-samples.js*');
    await page.locator('#fontBoot a').click();
    await page.waitForSelector('#scenes .scene-ink');

    // Corrupt or blocked sample packs keep the originals and support in-place retry.
    await page.route('**/samples/*.js',r=>r.abort());
    await page.reload();
    await page.locator('#retrySample').waitFor();
    const first=page.locator('#scenes .framed').first();
    await first.click();
    assert.match(await page.locator('#dialogPicture img').getAttribute('src'),/game-quest\.png$/);
    await page.locator('#light .close').click();
    assert.equal(await page.locator('#applyFont').isDisabled(),true);
    await page.unroute('**/samples/*.js');
    await page.locator('#retrySample').click();
    await page.waitForSelector('#scenes .scene-ink');
    assert.equal(await page.locator('#retrySample').isVisible(),false);

    // Directory selection is a separate capability.
    await page.evaluate(()=>{window.showDirectoryPicker=async()=>{throw new DOMException('denied','NotAllowedError');};});
    await page.locator('#pickGame').click();
    assert.match(await page.locator('#dirStatus').innerText(),/未开放目录访问/);
    await page.locator('#imageModes').getByRole('button',{name:'实拍原图'}).click();
    await first.click();
    assert.match(await page.locator('#dialogPicture img').getAttribute('src'),/game-quest\.png$/);
    await page.locator('#light .close').click();

    const noJS=await browser.newContext({javaScriptEnabled:false});
    const staticPage=await noJS.newPage();
    await staticPage.goto(require('node:url').pathToFileURL(path.join(root,'index.html')).href);
    assert.equal(await staticPage.locator('#originalScenes a').count(),3);
    await staticPage.locator('#originalScenes a').last().waitFor();
    assert.equal(await staticPage.locator('.layout').isVisible(),false);
    await noJS.close();
    assert.deepEqual(uncaught,[]);
    console.log('PASS: slow index, full-size originals without scripts or permission, missing catalog and retry, sample failure and in-place recovery, single on-demand pack.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
