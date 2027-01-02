'use strict';
// REQ-228. Use the actual configured card, or the library when opted out.
// node scripts/verify-collection-journey.cjs http://127.0.0.1:55890/
// No route fixtures: both the application and all assets must come from that site.
const assert = require('node:assert/strict');

async function equipment(page) {
  await page.waitForSelector('#library');
  assert.match(await page.innerText('#overview'), /71 个副本\s*·\s*2393 件装备\s*·\s*5776 条配色记录/);
  const season = page.locator('#gear-season');
  const instance = page.locator('#gear-instance');
  const count = page.locator('.season-picker > span');
  assert.equal(await count.innerText(), '2393 件装备');
  // Shared items count once in the full index and once in each matching season.
  const seasons = [
    ['mid2',310,730,3,'烈毒之渊',126],
    ['mid1',313,736,4,'艾杰斯亚学院',20],
    ['tww3',292,694,1,'法力熔炉：欧米伽',136],
    ['tww2',307,702,1],
    ['tww1',306,699,1],
    ['df4',405,1170,3],
    ['df3',303,702,1],
    ['df2',295,694,1],
    ['df1',304,661,1,'化身巨龙牢窟',120]
  ];
  assert.deepEqual(await season.locator('option').evaluateAll(list=>list.map(o=>o.value)),
    ['',...seasons.map(([key])=>key)]);
  // The narrow list defers 3D until the user opens an item. Avoid downloading
  // the first outfit of every filter on slower deployment runners.
  const desktop=page.viewportSize();
  await page.setViewportSize({width:840,height:desktop.height});
  await page.locator('#detail').waitFor({state:'hidden'});
  await page.selectOption('#gear-size','10');
  for (const [code, total, colours, raids, name, quantity] of [...seasons.slice(2),...seasons.slice(0,2)]) {
    await season.selectOption(code);
    assert.equal(await count.innerText(), total+' 件装备');
    assert.equal((await page.innerText('#overview')).replace(/\s+/g,' '),
      (raids+8)+' 个副本 · '+total+' 件装备 · '+colours+' 条配色记录');
    assert.equal(await instance.locator('optgroup[label="团队副本"] option:not([value="@raid"])').count(), raids);
    assert.equal(await instance.locator('optgroup[label="大秘境地下城"] option:not([value="@dungeon"])').count(), 8);
    await page.waitForURL(url=>url.searchParams.get('era')===code,{waitUntil:'commit',timeout:10000});
    assert.equal(new URL(page.url()).searchParams.get('era'),code);
    console.log('PASS',code,total,'件装备',colours,'条配色记录');
    if (!name) continue;
    await instance.selectOption(name);
    assert.equal(await count.innerText(), quantity+' 件装备');
    const places = await page.locator('#tiles .gear-place').allTextContents();
    const label=await season.locator('option:checked').innerText();
    assert(places.length && places.every(s => s===label+' · '+name), name+' 副本筛选与卡片来源不一致');
  }
  // End with the Academy in Midnight S1, where this returning wrist is found.
  await page.fill('#search', '193714');
  await page.setViewportSize(desktop);
  await page.click('#tiles [data-item="193714"]');
  await page.waitForSelector('#model-actions:not([hidden]), #retry-model:not([hidden])');
  assert(await page.locator('#model-actions').isVisible(),await page.innerText('#model-note'));
  assert.match(await page.innerText('#sources'), /茂林古树/);
  // One equipped item must not wait for either of the full wardrobe indexes.
  const loaded=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname));
  assert(!loaded.includes('/collection/wardrobe/effects/index.json'),'单件预览提前加载完整光效库');
  assert(!loaded.includes('/collection/wardrobe/quick/1-0.json'),'单件预览提前加载完整体型库');
  await page.click('#try');
  await page.waitForSelector('#wardrobe[data-state="ready"] .wr-model canvas');
  assert.equal(await page.inputValue('[data-slot="腕部"]'), '1180829');
  assert(await page.locator('#wr-race option[value="37"]').evaluate(option=>option.disabled));
  console.log('PASS 193714 试穿、腕部映射与受限体型');
  // Dress both additions on one body, keeping the existing wrist. Reopening
  // the room per item would fetch the same motion archive multiple times.
  const ready=page.locator('#wardrobe[data-state="ready"]');
  const preview=ready.locator('.wr-model canvas');
  for(const [slot,id,difficulty,key] of [
    ['主手','237737','史诗','1293150'],['头部','200363','英雄','1182641']
  ]){
    await ready.locator('.wrs-open[aria-label^="'+slot+'"]').click();
    await page.fill('.wrs-bar input',id);
    await page.locator('.wrs-option').filter({hasText:difficulty}).click();
    await preview.waitFor();
    assert.equal(await ready.locator('[data-slot="'+slot+'"]').inputValue(),key);
    assert.equal(await ready.locator('[data-slot="腕部"]').inputValue(),'1180829');
    const toggle=ready.locator('input[data-fx]:visible').first();
    await toggle.uncheck();
    assert.equal(await preview.getAttribute('data-fx'),'false');
    await toggle.check();
    assert.equal(await preview.getAttribute('data-fx'),'true');
    console.log('PASS',id,'试穿配色与光效开关');
  }
  await page.click('[data-exit]');
  await season.selectOption('');
}

// Compare actual browser screenshots, including the WebGL compositor. Do not
// patch the renderer, inject a substitute canvas or write captures into Git.
async function compareFrames(page, frames, inset=0, region=null) {
  return page.evaluate(async ({images,inset,region}) => {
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
      if(region) {
        const [x,y,w,h]=region;
        return ctx.getImageData(x*img.width,y*img.height,w*img.width,h*img.height).data;
      }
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
  }, {images:frames.map(png => png.toString('base64')),inset,region});
}

async function seasonalEquipment(page) {
  // This chest piece uses weights outside the base. A preview of the base
  // alone would leave the most important transfer path untested.
  const part=page.waitForResponse(r=>/\/skin-v1\/skin-[a-f0-9]{64}\.bin$/.test(new URL(r.url()).pathname));
  await page.fill('#search','311811');
  await page.waitForURL(url=>url.hash==='#/item/281236/311811',{waitUntil:'commit'});
  await page.waitForSelector('#model-actions:not([hidden]), #retry-model:visible');
  assert.equal((await part).status(),200);
  assert(await page.isVisible('#model-actions'));
  assert((await page.getAttribute('#model canvas','data-equipment')).split(',').includes('1311811'));
  assert.match(await page.innerText('#model-note'),/材质反射 · 无自发光/);
  console.log('PASS 281236 试穿分片、材质反射');

  // Search by source to select the exact colour without downloading the entire
  // catalogue again. Check the blade tip and the eye area, not just any glow.
  for(const [item,source,region,min] of [
    [273793,308597,null,32],[249313,296089,null,32],
    [237737,293150,[.65,.15,.35,.7],220],[200363,182641,[.44,.48,.16,.1],20]
  ]){
    await page.fill('#search',String(source));
    // History.replaceState updates the document before Playwright necessarily
    // receives the same-document navigation event. Verify both the visible
    // selection and the exact address before inspecting this item's canvas.
    const hash='#/item/'+item+'/'+source;
    await page.waitForURL(url=>url.hash===hash,{waitUntil:'commit',timeout:10000});
    assert.equal(new URL(page.url()).hash,hash);
    assert.equal(await page.locator('#tiles .tile[aria-pressed="true"]').getAttribute('data-item'),String(item));
    const canvas=page.locator('#model canvas');
    await page.waitForSelector('#light:visible,#retry-model:visible');
    assert(await page.isVisible('#light:enabled[aria-pressed="true"]'),item+' '+await page.innerText('#model-note'));
    const icon=page.locator('#detail-icon');
    await icon.evaluate(img=>img.decode());
    assert(await icon.isVisible(),item+' 缺少装备图标');
    const on=await canvas.screenshot();
    await page.click('#light');
    const off=await canvas.screenshot();
    await page.click('#light');
    const restored=await canvas.screenshot();
    const [changed,drift]=await compareFrames(page,[on,off,restored],54,region);
    assert(changed>min&&drift<changed/10,item+' 光效缺失或无法复原 '+changed+'/'+drift);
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
  await page.waitForURL(url=>url.hash==='#/illusions/80',{waitUntil:'commit',timeout:10000});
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

// WB_RELEASE_PACED=1 limits admissions as well as Chrome's total receive rate.
// A route continues before its response arrives. Release each slot only
// when the body finishes, fails, or its document is retired.
async function routeGallery(context,page,origin,flag) {
  const paced=flag==='1';
  const queue=new Map(), active=new Set();
  let next=0, timer, closed=false, navigating=false, overtakes=0;
  function pump(){
    if(closed || timer || active.size>=2 || !queue.size)return;
    const delay=next-performance.now();
    if(delay>0){
      timer=setTimeout(()=>{timer=null;pump()},Math.ceil(delay));
      return;
    }
    // Rapid season changes leave dozens of previous grids' image requests in
    // this synthetic two-slot FIFO. Do not put interactive fetches and modules
    // behind every thumbnail. Preserve order in each class and serve a waiting
    // image at least once per five turns. Never drop or bypass a request.
    let req=queue.keys().next().value;
    if (req.resourceType()==='image' && overtakes<4) {
      for (const candidate of queue.keys()) {
        if (candidate.resourceType()!=='image') {
          req=candidate;
          overtakes++;
          break;
        }
      }
    }
    if (req.resourceType()==='image') overtakes=0;
    const accept=queue.get(req);
    queue.delete(req);
    active.add(req);
    next=performance.now()+60;
    accept(true);
    pump();
  }
  function release(req){
    queue.get(req)?.(false);
    queue.delete(req);
    if(active.delete(req))pump();
  }
  function retireDocument(){
    clearTimeout(timer);
    timer=null;
    for(const accept of queue.values())accept('retire');
    queue.clear();
    active.clear();
    overtakes=0;
  }
  if(paced){
    const session=await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions',{
      offline:false, latency:0, downloadThroughput:128*1024, uploadThroughput:-1
    });
    context.on('requestfinished',release);
    context.on('requestfailed',release);
    context.on('close',()=>{closed=true;retireDocument()});
    // Old requests can arrive after the click and disappear without a final
    // event when Chrome commits the navigation. Same-document hash and filter
    // changes have no navigation request and must keep all current transfers.
    page.on('framenavigated',frame=>{
      if(navigating && frame===page.mainFrame()){
        navigating=false;
        retireDocument();
      }
    });
  }
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/track')return route.fulfill({status:204});
    if(!['GET','HEAD'].includes(req.method()))return route.abort();
    if(!paced)return route.continue();
    // A document request must not wait for resources it will retire.
    if(req.isNavigationRequest() && req.frame()===page.mainFrame()){
      navigating=true;
      return route.continue();
    }
    if(closed)return;
    const admission=await new Promise(resolve=>{queue.set(req,resolve);pump()});
    if(!admission || closed)return; // already canceled by Chrome
    if(admission==='retire')return route.abort('aborted');
    try {await route.continue()} catch(error) {release(req);throw error}
  });
}
// Detaching CDP while routes are paused can briefly release their requests.
// Navigate locally with interception still active before closing Chrome.
async function finishGallery(browser,page,flag,failed) {
  let cleanupError;
  if(flag==='1' && page){
    try {await page.goto('about:blank',{waitUntil:'commit',timeout:10000})}
    catch(error){cleanupError=error}
  }
  try {await browser.close()}
  catch(error){cleanupError??=error}
  if(cleanupError && !failed)throw cleanupError;
}
module.exports={routeGallery,finishGallery};

async function main() {
  const {chromium} = require('playwright-core');
  const base = new URL(process.argv[2] || 'http://127.0.0.1:55890/');
  assert(base.href===base.origin+'/' && (base.origin==='https://wow.ddctl.com' ||
    (base.protocol==='http:' && base.hostname==='127.0.0.1')), '只允许本机或正式站根地址');
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const flag=process.env.WB_RELEASE_PACED;
  let page, failed=true;
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',serviceWorkers:'block'});
    // Suppress even unload beacons and intercept the keepalive fetch fallback.
    await context.addInitScript(()=>Object.defineProperty(navigator,'sendBeacon',{value:()=>false}));
    page = await context.newPage();
    await routeGallery(context,page,base.origin,flag);
    if(flag==='1')console.log('图鉴浏览器限速已启用，每秒 128 KiB，每页最多同时读取 2 个子资源');
    const errors = [];
    // A stale loader can bind a new outfit to last release's skeleton even
    // when the unversioned URL currently happens to serve the right bytes.
    const assets = new Set();
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.origin !== base.origin || !/^\/collection\/.*\.(?:glb|bin|webp|jpg|png|json)$/.test(url.pathname)) return;
      assets.add(url.pathname);
      if (url.searchParams.get('v') !== '20261227.5') errors.push('旧缓存地址 '+url.pathname);
    });
    page.on('requestfailed', req=>{
      const url=new URL(req.url());
      if(req.failure()?.errorText!=='net::ERR_ABORTED' && url.origin===base.origin && url.pathname.startsWith('/collection/'))
        console.warn('请求中断',url.pathname,req.failure()?.errorText);
    });
    page.setDefaultTimeout(flag==='1'?300000:base.protocol==='https:'?150000:45000);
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
    const bundle='/collection/wardrobe/quick/skin-v1/';
    for(const part of ['index.json','base.bin'])assert(assets.has(bundle+part),part);
    const looks='/collection/wardrobe/quick/look-f47f9731043f/';
    for(const file of ['catalog.json','index.json','1-0.glb'])assert(assets.has(looks+file),file);
    assert([...assets].some(p=>p.startsWith(looks+'part-')),'未使用单件装备索引');
    assert([...assets].some(p=>p.startsWith(bundle)&&/\/skin-[a-f0-9]{64}\.bin$/.test(p)),'未使用装备分片');
    assert(!assets.has('/collection/wardrobe/quick/idle.bin'),'正常预览不应回退旧整包');
    assert(assets.has('/collection/wardrobe/effects/index.json'));
    assert.deepEqual(errors, []);
    console.log('PASS',assets.size,'个图鉴资源请求使用同一版本');
    console.log('PASS',enabled?'首页功能卡':'顶栏资料库','进入图鉴并返回首页',base.origin);
    failed=false;
  } finally {
    await finishGallery(browser,page,flag,failed);
  }
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
