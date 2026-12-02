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
    await context.addInitScript(()=>{
      window.fontPermissionChecks=0;
      const query=navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query=details=>details.name==='local-fonts'
        ? (++window.fontPermissionChecks, Promise.resolve({state:'granted'})) : query(details);
      window.queryLocalFonts=async()=>{window.fontPermissionChecks++;return [];};
    });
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
    const catalogSize=await page.evaluate(()=>FONT_REVIEW.length);
    assert.ok(catalogSize>248,'expanded catalogue should be available before individual packs load');
    assert.ok((await page.locator('#count').innerText()).includes(String(catalogSize)));
    const requested=await page.evaluate(()=>performance.getEntriesByType('resource').filter(row=>row.name.includes('/samples/')).length);
    assert.equal(requested,1,'opening the page should fetch only the chosen font pack');

    await page.getByRole('button',{name:'Noto Sans SC',exact:true}).click();
    const name=page.locator('#name'), check=page.locator('#check');
    assert.equal(await name.inputValue(),'');
    assert.match(await page.locator('#missingTotal').innerText(),/常用字表缺字 0 \/ 8,836/);
    await name.fill('雲梦𠮷𠮷');
    assert.match(await check.innerText(),/缺 1 个字：𠮷（U\+20BB7，常用字表外）/);
    await name.fill('雲梦吉');
    assert.match(await check.innerText(),/每个字都有字形/);
    await page.getByRole('button',{name:'放大任务正文'}).click();
    assert.match(await page.locator('#dialogLegend').innerText(),/文件默认字重 100/);
    await page.locator('#dialogModes').getByRole('button',{name:'实拍原图'}).click();
    assert.match(await page.locator('#dialogLegend').innerText(),/历史实拍/);
    await page.locator('#light .close').click();
    await name.fill('吉𠮷');
    await page.getByRole('button',{name:'Carlito',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('check').textContent.includes('常用字表内'));
    assert.match(await check.innerText(),/缺 2 个字：吉（U\+5409，常用字表内）、𠮷（U\+20BB7，常用字表外）/);
    await name.fill('');
    assert.equal(await check.innerText(),'');

    // The mixed-script shortlist crosses the Simplified/Traditional source tabs.
    await page.goto(address+'?coverage=both');
    await page.waitForSelector('#scenes .scene-ink');
    const listed=()=>page.locator('#fonts button').evaluateAll(buttons=>buttons.map(button=>button.fontEntry.n));
    const expected=await page.evaluate(()=>FONT_REVIEW.filter(f=>f.s===6763 && f.b===5401)
      .sort((a,b)=>b.hanCount-a.hanCount).map(f=>f.n));
    assert.deepEqual(await listed(),expected);
    assert.equal(await page.locator('#fonts .font-coverage-label').count(),expected.length);
    assert.match(await page.locator('#fonts button').first().innerText(),/仙人掌明體/);
    await page.locator('#find').fill('霞鶩文楷');
    assert.ok((await listed()).includes('霞鹜文楷'));
    await page.getByRole('button',{name:'霞鹜文楷',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#family').textContent==='霞鹜文楷' &&
      document.querySelector('#missingTotal').textContent.includes('0 / 8,836'));
    await page.locator('#find').fill('');
    await page.locator('#coverFilter').selectOption('tc');
    assert.ok((await listed()).includes('Noto Sans TC'));
    await page.locator('#coverFilter').selectOption('both');
    assert.ok(!(await listed()).includes('Noto Sans TC'));
    await page.locator('#coverFilter').selectOption('all');
    await page.locator('#styleFilter').selectOption('圆体');
    await page.locator('#find').fill('源泉圆体');
    assert.deepEqual(await listed(),['源泉圓體']);
    await page.waitForSelector('#scenes .scene-ink');
    // Old review links open the full catalog. Each public family belongs to one language.
    await page.goto(address+'?category=other');
    await page.waitForSelector('#scenes .scene-ink');
    assert.deepEqual(await page.locator('.filters button:visible').allTextContents(),['全部','简中','繁中','外文']);
    const allFamilies=await listed();
    assert.equal(allFamilies.length,catalogSize);
    const byLanguage=[];
    for(const [language,alias,family] of [
      ['简中','微软雅黑','Noto Sans SC'],['繁中','新細明體','Noto Serif TC'],['外文','Calibri','Carlito'],
    ]){
      await page.locator('#find').fill('');
      await page.getByRole('button',{name:language,exact:true}).click();
      const names=await listed();
      byLanguage.push(...names);
      const expectedNames=await page.evaluate(lang=>FONT_REVIEW.filter(f=>f.t.startsWith(lang)).map(f=>f.n),language);
      assert.deepEqual(names.sort(),expectedNames.sort());
      await page.locator('#find').fill(alias);
      assert.equal((await listed())[0],family);
      assert.match(await page.locator('#officeReference').innerText(),new RegExp(alias));
      await page.waitForSelector('#scenes .scene-ink');
    }
    assert.deepEqual(byLanguage.sort(),allFamilies.sort());
    assert.equal(await page.locator('#systemFontButton').count(),0);
    assert.equal(await page.evaluate(()=>fontPermissionChecks),0);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/office/')).length),0);
    await page.goto(address);
    await page.waitForSelector('#scenes .scene-ink');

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
    console.log('PASS: language categories cover every family once, Office aliases, legacy link, coverage ranking, style filters, lazy loading, retries, originals, directory denial.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
