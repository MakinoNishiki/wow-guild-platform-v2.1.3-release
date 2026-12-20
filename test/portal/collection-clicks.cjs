'use strict';
// WB_COLLECTION_PORT 为本机挂载 /collection/ 的隔离站。首页使用工作树文件，
// 图鉴直接请求公开路由，不修改页面或脚本。所有上报只进测试进程。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
module.exports=async browser=>{
  const origin='http://127.0.0.1:'+Number(process.env.WB_COLLECTION_PORT);
  const live=[],errors=[];
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',serviceWorkers:'block'});
  await page.exposeFunction('__wbTrackTestSink',row=>live.push(row));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{
      if(window.rejectCopy) throw Error('denied');
      window.copied=value;
    }}});
  });
  page.setDefaultTimeout(18000);
  page.on('pageerror',error=>errors.push(error.message));
  let fail=true,failModel=false;
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/track'){
      errors.push('图鉴隔离测试不应向 HTTP 接收器发请求');
      return route.fulfill({status:204});
    }
    if(url.pathname==='/api/portal/home')return route.fulfill({json:{modules:['drops','collection'],banners:[]}});
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}});
    if(url.pathname==='/')return route.fulfill({path:path.join(root,'index.html')});
    if(!page.url().startsWith(origin+'/collection/')&&/^\/(?:js|css|assets)\//.test(url.pathname)){
      const file=path.resolve(root,url.pathname.slice(1));
      if(file.startsWith(root+path.sep)&&/\.(js|css|svg|ico|png)$/.test(file)&&fs.existsSync(file))return route.fulfill({path:file});
    }
    if(fail&&url.pathname.endsWith('/illusion-preview.json')){
      fail=false;
      return route.fulfill({status:503});
    }
    if(failModel&&url.pathname.endsWith('/models/1311707.glb'))return route.abort();
    return route.continue();
  });
  try{
    const ready=()=>page.waitForSelector('#wardrobe[data-state="ready"] .wr-model canvas');
    const search=async term=>{await page.fill('#search',term);await page.locator('#search').blur()};
    await page.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
    await page.click('#homeCollectionLink');
    await page.waitForSelector('#library');
    assert.equal(await page.locator('#events').count(),0);
    await page.click('[data-scope="illusions"]');
    await page.click('#fx-retry');
    await page.waitForSelector('#enchant[data-state="ready"]');
    for(let i=0;i<2;i++)await page.click('#fx-choices [data-spell="6"]');
    await page.click('#fx-pause');
    await page.click('#fx-toggle');
    await page.click('#fx-next');
    await page.locator('.illusion summary:visible').first().click();
    await page.selectOption('#fx-source',{index:1});
    await page.click('[data-scope="looks"]');
    await page.selectOption('#kind','武器');
    await page.click('#tiles [data-item="281056"]');
    await page.waitForSelector('#model-actions');
    await page.click('#light');
    await page.waitForSelector('#sources');
    await page.click('#locate');
    assert(await page.isHidden('#sources'));
    await page.click('#locate');
    await page.waitForSelector('#sources');
    await search('private-query');
    await search('281056');
    failModel=true;
    await page.click('[data-source="311707"]');
    await page.waitForSelector('#retry-model');
    failModel=false;
    await page.click('#retry-model');
    await page.waitForSelector('#model-actions');
    await page.click('#try');
    await ready();
    await page.selectOption('#wr-race','2');
    await ready();
    await page.click('.wrs-open[aria-label^="头部"]');
    await page.fill('.wrs-bar input','private-slot-search');
    await page.fill('.wrs-bar input','281239');
    await page.click('.wrs-option >> nth=0');
    await ready();
    await page.click('.outfit-sources summary');
    await page.click('[data-pane="3"]');
    await page.fill('.wr-save input','测试搭配');
    await page.click('.wr-save button');
    await page.waitForSelector('.wr-collection span');
    await page.evaluate(()=>window.rejectCopy=true);
    await page.click('[data-share="link"]');
    await page.evaluate(()=>window.rejectCopy=false);
    await page.click('[data-share="link"]');
    await page.waitForFunction(()=>window.copied?.includes('?look=WB1.'));
    const href=await page.inputValue('.wr-output textarea');
    assert.equal(await page.evaluate(()=>window.copied),href);
    assert.ok(href.startsWith(origin+'/collection/'));
    await page.fill('[data-input]',href);
    await page.click('[data-inspect]');
    await page.click('[data-apply]');
    await ready();
    await page.click('[data-exit]');
    await page.goto('about:blank');
    await page.goto(href);
    await ready();
    await page.click('[data-exit]');
    await page.evaluate(()=>{window.WBTrack.event=()=>{throw Error('offline')}});
    await page.click('#locate');
    assert(await page.isHidden('#sources'));
    await page.click('#locate');
    await page.waitForSelector('#sources');
    await page.goto('about:blank');
    assert.deepEqual(errors,[]);
    const rows=live.filter(row=>row.page==='index:collection'||row.event==='collection_entry');
    assert.ok(rows.every(row=>row.page===(row.event==='collection_entry'?'index:home':'index:collection')));
    assert.ok(rows.every(row=>!Object.keys(row.props).length));
    assert.doesNotMatch(JSON.stringify(rows),/281056|private-|测试搭配|WB1\./);
    const tally=event=>rows.filter(row=>row.event===event).length;
    assert.equal(tally('page_view'),2);
    assert.equal(tally('collection_try'),2);
    assert.equal(tally('collection_error'),2);
    assert.equal(tally('collection_scope'),2);
    assert.ok(tally('collection_model')>=2);
    for(const suffix of ['entry','filter','illusion','illusion_ready','illusion_switch','illusion_compare','illusion_pause','illusion_page',
      'illusion_filter','item','light','source','search','empty','dye','body','slot_search','slot_empty','slot_pick',
      'outfit','save','share','receive','retry','import'])assert.equal(tally('collection_'+suffix),1,suffix);
    return rows;
  }finally{await page.close()}
};
