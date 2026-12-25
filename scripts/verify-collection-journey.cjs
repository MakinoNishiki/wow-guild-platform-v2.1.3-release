'use strict';
// REQ-228. Use the actual configured card, or the library when opted out.
// node scripts/verify-collection-journey.cjs http://127.0.0.1:55890/
// No route fixtures: both the application and all assets must come from that site.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');

async function equipment(page) {
  await page.waitForSelector('#library');
  assert.match(await page.innerText('#overview'), /23 个副本\s*·\s*489 件装备\s*·\s*939 种外观配色/);
  const season = page.locator('#gear-season');
  const instance = page.locator('#gear-instance');
  const count = page.locator('.season-picker > span');
  assert.equal(await count.innerText(), '489 件装备');
  for (const [code, total, raids, name, quantity] of [
    ['S2', 243, 3, '烈毒之渊', 61],
    ['S1', 246, 4, '艾杰斯亚学院', 20]
  ]) {
    await season.selectOption(code);
    assert.equal(await count.innerText(), total+' 件装备');
    assert.equal(await instance.locator('optgroup[label="团队副本"] option').count(), raids);
    assert.equal(await instance.locator('optgroup[label="地下城"] option').count(), 8);
    await instance.selectOption(name);
    assert.equal(await count.innerText(), quantity+' 件装备');
    const places = await page.locator('#tiles .gear-place').allTextContents();
    assert(places.length && places.every(s => s===code+' · '+name), '副本筛选与卡片来源不一致');
    console.log('PASS', code, total, name, quantity);
  }
  await page.fill('#search', '193714');
  await page.click('#tiles [data-item="193714"]');
  await page.waitForSelector('#model-actions:not([hidden]), #retry-model:not([hidden])');
  assert(await page.locator('#model-actions').isVisible(),await page.innerText('#model-note'));
  assert.match(await page.innerText('#sources'), /茂林古树/);
  await page.click('#try');
  await page.waitForSelector('#wardrobe[data-state="ready"] .wr-model canvas');
  assert.equal(await page.inputValue('[data-slot="腕部"]'), '1180829');
  assert(await page.locator('#wr-race option[value="37"]').evaluate(option=>option.disabled));
  await page.click('[data-exit]');
  console.log('PASS 193714 试穿、腕部映射与受限体型');
}

// Compare actual browser screenshots, including the WebGL compositor. Do not
// patch the renderer, inject a substitute canvas or write captures into Git.
async function compareFrames(page, frames, inset=0) {
  return page.evaluate(async ({images,inset}) => {
    const pixels = await Promise.all(images.map(async data => {
      const img = new Image();
      img.src = 'data:image/png;base64,'+data;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      // Equipment controls and changing subtitles overlap the canvas.
      return ctx.getImageData(0, inset, img.width, img.height-2*inset).data;
    }));
    return pixels.slice(1).map(other => {
      if (other.length!==pixels[0].length) throw Error('附魔开关改变了画布尺寸');
      let n = 0;
      for (let i=0; i<other.length; i+=4) {
        for (let j=i; j<i+3; j++) {
          if (Math.abs(other[j]-pixels[0][j]) >= 24) { n++; break; }
        }
      }
      return n;
    });
  }, {images:frames.map(png => png.toString('base64')),inset});
}

async function seasonalEquipment(page) {
  // Both seasons must reach the actual drawing surface, even if an old
  // sample catalogue or a proxy still serves HTTP 200 with a valid image.
  for(const [item,source] of [[273793,308597],[249313,296089]]){
    const url = new URL(page.url());
    url.hash='/item/'+item+'/'+source;
    await page.goto(url.href);
    await page.waitForFunction(id=>document.querySelector('#item-number')?.textContent==='物品 ID '+id,item);
    const canvas=page.locator('#model canvas');
    await page.waitForSelector('#light:visible,#retry-model:visible');
    assert(await page.isVisible('#light'),item+' '+await page.innerText('#model-note'));
    const on=await canvas.screenshot();
    await page.click('#light');
    const off=await canvas.screenshot();
    await page.click('#light');
    const restored=await canvas.screenshot();
    const [changed,drift]=await compareFrames(page,[on,off,restored],54);
    assert(changed>32&&drift<changed/10,item+' 光效缺失或无法复原 '+changed+'/'+drift);
    console.log('PASS',item,'装备光效开关和复原',changed,drift);
  }
}

async function illusions(page) {
  const bundle = page.waitForResponse(r =>
    new URL(r.url()).pathname==='/collection/illusions/fx-80.json', {timeout:page.url().startsWith('https:')?180000:90000});
  // The picker may preload thumbnails. Register the listener before opening it.
  const select = async () => {
    await page.click('[data-scope="illusions"]');
    await page.waitForSelector('#enchant[data-state="ready"] #fx-scene canvas');
    const selectors = await page.locator('#fx-choices button[data-spell]').evaluateAll(
      list => list.map(button => button.dataset.spell));
    assert.equal(selectors.length, 83);
    assert.equal(new Set(selectors).size, 83);
    const links = await page.locator('#illusions [data-preview]').evaluateAll(
      list => list.map(button => button.dataset.preview));
    assert.deepEqual(links.sort(), selectors.sort());
    await page.click('#fx-choices [data-spell="80"]');
  };
  const [response] = await Promise.all([bundle, select()]);
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).id, 80);
  const scene = page.locator('#fx-scene canvas[data-illusion="80"][data-paused="true"]');
  await scene.waitFor();
  assert.equal(await page.innerText('#fx-name'), '原始火焰');
  assert.equal(new URL(page.url()).hash, '#/illusions/80');
  const on = await scene.screenshot();
  await page.click('#fx-toggle');
  assert.equal(await scene.getAttribute('data-fx'), 'false');
  const off = await scene.screenshot();
  await page.click('#fx-toggle');
  assert.equal(await scene.getAttribute('data-fx'), 'true');
  const restored = await scene.screenshot();
  const [changed, drift] = await compareFrames(page, [on, off, restored]);
  assert(changed>64 && drift<changed/10, '原始火焰开关或复原失败，变化像素 '+changed+'，复原偏差 '+drift);
  console.log('PASS 83 款实装、原始火焰按需加载和开关对照', {changed, drift});
}

async function main() {
  const base = new URL(process.argv[2] || 'http://127.0.0.1:55890/');
  assert(base.href===base.origin+'/' && (base.origin==='https://wow.ddctl.com' ||
    (base.protocol==='http:' && base.hostname==='127.0.0.1')), '只允许本机或正式站根地址');
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',serviceWorkers:'block'});
    // Suppress even unload beacons and intercept the keepalive fetch fallback.
    await context.addInitScript(()=>Object.defineProperty(navigator,'sendBeacon',{value:()=>false}));
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin!==base.origin) return route.abort();
      if (url.pathname==='/api/track') return route.fulfill({status:204});
      if (!['GET','HEAD'].includes(req.method())) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('requestfailed', req=>{
      const url=new URL(req.url());
      if(req.failure()?.errorText!=='net::ERR_ABORTED' && url.origin===base.origin && url.pathname.startsWith('/collection/'))
        console.warn('请求中断',url.pathname,req.failure()?.errorText);
    });
    page.setDefaultTimeout(base.protocol==='https:'?150000:45000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/collection/') && response.status()>=400) {
        errors.push(response.status()+' '+path);
        console.error('资源读取失败',response.status(),path);
      }
    });
    const home = base.origin+'/#/home';
    const settings=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/portal/home');
    await page.goto(home, {waitUntil:'domcontentloaded'});
    const config=await settings;
    assert.equal(config.status(),200,'首页配置读取失败');
    const {modules}=await config.json();
    assert(Array.isArray(modules));
    const enabled=modules.includes('collection');
    const entry=page.locator(enabled?'#homeModules a[data-home-module="collection"]':'#iaLibraryLink');
    await entry.waitFor();
    assert.equal(await entry.getAttribute('href'), '/library/collection/');
    await entry.click();
    await page.waitForURL(url=>url.origin===base.origin && url.pathname==='/library/collection/');
    await page.waitForSelector('[data-library-link="collection"][aria-current="page"]');
    await equipment(page);
    await seasonalEquipment(page);
    await illusions(page);
    await page.click('#collection-home');
    await page.waitForURL(home);
    await entry.waitFor();
    const shared='?from=share#/item/281056/311706';
    await page.goto(base.origin+'/collection/'+shared,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#library');
    assert.equal(page.url(),base.origin+'/library/collection/'+shared);
    assert.deepEqual(errors, []);
    console.log('PASS',enabled?'首页功能卡':'顶栏资料库','进入图鉴并返回首页',base.origin);
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
