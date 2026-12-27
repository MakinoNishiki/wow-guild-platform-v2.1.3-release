'use strict';
// WB_COLLECTION_PORT 为本机挂载 /library/collection/ 与 /collection/ 资源的隔离站。首页使用工作树文件，
// 也可设置 WB_COLLECTION_SEASONS_PORT 指向 --seasons 预览，使用公开路由和预览的两季资源。
// 所有上报只进测试进程。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
module.exports=async (browser,libraryEvents)=>{
  const seasons=process.env.WB_COLLECTION_SEASONS_PORT;
  const origin='http://127.0.0.1:'+Number(seasons||process.env.WB_COLLECTION_PORT);
  const publicRoute=seasons&&require('../../lib/collection/routes.cjs').createCollectionRoutes(root);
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
    if(url.pathname==='/api/portal/home')return route.fulfill({json:{modules:['review','drops','collection','fonts','token'],banners:[]}});
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}});
    if(url.pathname==='/')return route.fulfill({path:path.join(root,'index.html')});
    if(!page.url().startsWith(origin+'/library/collection/')&&/^\/(?:js|css|assets)\//.test(url.pathname)){
      const file=path.resolve(root,url.pathname.slice(1));
      if(file.startsWith(root+path.sep)&&/\.(js|css|svg|ico|png)$/.test(file)&&fs.existsSync(file))return route.fulfill({path:file});
    }
    if(fail&&(url.pathname.endsWith('/illusion-preview.json')||url.pathname.endsWith('/illusions/first.json'))){
      fail=false;
      return route.fulfill({status:503});
    }
    if(failModel&&url.pathname.endsWith('/models/1311707.glb'))return route.abort();
    if(seasons && /^\/(?:js\/(?:track|libraryNav)\.js|css\/(?:wb-home-link|library-nav)\.css)$/.test(url.pathname))
      return route.fulfill({path:path.join(root,url.pathname)});
    if(seasons && (url.pathname==='/library/collection/'||url.pathname.startsWith('/collection/'))){
      if(url.pathname==='/library/collection/'||/\.(?:js|css)$/.test(url.pathname)){
        // 公开模板去掉本机计数器，加载同版本的 analytics.js。避免将测试钩子写入网页。
        const headers={};
        return new Promise((resolve,reject)=>publicRoute({method:'GET'},{
          setHeader:(key,value)=>{headers[key]=value;},
          writeHead(status,extra){this.status=status;Object.assign(headers,extra);return this;},
          end(body){route.fulfill({status:this.status,headers,body}).then(resolve,reject);}
        },url.pathname==='/library/collection/'?'/collection/':url.pathname));
      }
      // 只将图鉴的模型、图片和索引重定向到同源的两季资源，保留版本参数。
      return route.continue({url:origin+url.pathname.slice('/collection'.length)+url.search});
    }
    return route.continue();
  });
  try{
    const ready=()=>page.waitForSelector('#wardrobe[data-state="ready"] .wr-model canvas');
    const search=async term=>{await page.fill('#search',term);await page.locator('#search').blur()};
    await page.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
    const card=page.locator('#homeModules > a[data-home-module="collection"]');
    await card.waitFor({state:'visible'});
    assert.equal(await page.locator('#page-home a[href="/library/collection/"]').count(),1);
    assert.equal(await card.getAttribute('href'),'/library/collection/');
    assert.match(await card.innerText(),/幻化图鉴/);
    await card.locator('.home-entry-desc').click();
    await page.waitForSelector('#library');
    assert.equal(await page.locator('#events').count(),0);
    const expanded=!!await page.locator('#gear-season').count();
    if(seasons)assert.ok(expanded,'两季预览必须显示赛季选择');
    if(expanded){
      const midnight=await page.locator('#gear-season option[value="mid2"]').count()?'mid2':'S2';
      await page.selectOption('#gear-season',midnight);
      await page.selectOption('#gear-size','10');
      await page.selectOption('#gear-page','20');
      assert.equal(await page.locator('#tiles .tile').count(),10);
      await page.selectOption('#gear-instance','基希克斯破封');
      assert(await page.isHidden('.gear-pages'));
      assert.equal(await page.locator('#tiles [data-item="281056"]').count(),1);
    }
    await page.click('[data-scope="illusions"]');
    await page.click('#fx-retry');
    await page.waitForSelector('#enchant[data-state="ready"]');
    // Exercise a new effect on expanded releases and the original pack on rollback.
    const total=await page.locator('#fx-choices button').count();
    assert.ok([4,33,83].includes(total));
    const spell=total===83?'80':total===33?'14':'6';
    for(let i=0;i<2;i++)await page.click('#fx-choices [data-spell="'+spell+'"]');
    await page.waitForSelector('#fx-scene canvas[data-illusion="'+spell+'"]');
    await page.click('#fx-pause');
    await page.click('#fx-toggle');
    if(!expanded)await page.selectOption('#fx-size','10');
    await page.click('#fx-next');
    await page.locator('.illusion summary:visible').first().click();
    await page.selectOption('#fx-source',{index:1});
    await page.click('[data-scope="looks"]');
    await page.selectOption('#kind','武器');
    // The nine-season index puts 281056 first. Selecting the already active
    // tile correctly emits no event, so exercise a real switch in both orders.
    const firstActive=await page.getAttribute('#tiles [aria-pressed="true"]','data-item');
    const nextWeapon=firstActive==='281056'?'280799':'281056';
    await page.click('#tiles [data-item="'+nextWeapon+'"]');
    assert.equal(await page.getAttribute('#tiles [aria-pressed="true"]','data-item'),nextWeapon);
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
    assert.ok(href.startsWith(origin+'/library/collection/'));
    await page.fill('[data-input]',href);
    await page.click('[data-inspect]');
    await page.click('[data-apply]');
    await ready();
    await page.click('[data-exit]');
    await page.goto('about:blank');
    await page.goto(href);
    await ready();
    await page.click('[data-exit]');
    await page.evaluate(()=>{window.previousTrack=window.WBTrack.event;window.WBTrack.event=()=>{throw Error('offline')}});
    await page.click('#locate');
    assert(await page.isHidden('#sources'));
    await page.click('#locate');
    await page.waitForSelector('#sources');
    await page.evaluate(()=>{window.WBTrack.event=window.previousTrack});
    assert.equal(await page.getAttribute('#collection-home','href'),'/#/home');
    if(libraryEvents){
      // Keep this isolated capture on the gallery. The route smoke test follows all three links.
      await page.evaluate(()=>document.addEventListener('click',e=>{
        if(e.target.closest('[data-library-link], #iaLibraryLink'))e.preventDefault();
      }));
      assert.equal(await page.locator('[data-library-link][aria-current="page"]').getAttribute('data-library-link'),'collection');
      assert.equal(await page.getAttribute('[data-library-link="terms"]','href'),'/library/terms/');
      for(const key of ['loot','sets','trading-post']){
        const link=page.locator('[data-library-link="'+key+'"]');
        assert.equal(await link.getAttribute('href'),'/library/'+key+'/');
        await link.click();
      }
    }
    await page.click('#collection-home');
    await page.waitForURL(origin+'/#/home');
    if(libraryEvents){
      assert.equal(await page.getAttribute('#iaLibraryLink','href'),'/library/collection/');
      await page.evaluate(()=>document.addEventListener('click',e=>{if(e.target.closest('#iaLibraryLink'))e.preventDefault()}));
      await page.click('#iaLibraryLink');
    }
    await page.goto('about:blank');
    if(libraryEvents)libraryEvents.push(...live.filter(row=>row.event.startsWith('library_')));
    assert.deepEqual(errors,[]);
    const rows=live.filter(row=>row.page==='index:collection'&&!row.event.startsWith('library_')||row.event==='collection_entry');
    assert.equal(rows.filter(row=>row.event==='collection_entry').length,1,'一次整卡点击只上报一次');
    assert.ok(rows.every(row=>row.page===(row.event==='collection_entry'?'index:home':'index:collection')));
    assert.ok(rows.every(row=>!Object.keys(row.props).length));
    assert.doesNotMatch(JSON.stringify(rows),/281056|private-|测试搭配|WB1\./);
    const tally=event=>rows.filter(row=>row.event===event).length;
    assert.equal(tally('page_view'),2);
    assert.equal(tally('collection_try'),2);
    assert.equal(tally('collection_error'),2);
    assert.equal(tally('collection_scope'),2);
    for(const suffix of ['season','instance','page'])assert.equal(tally('collection_'+suffix),expanded?1:0,suffix);
    assert.ok(tally('collection_model')>=2);
    for(const suffix of ['entry','home','page_size','filter','illusion','illusion_ready','illusion_switch','illusion_compare','illusion_pause','illusion_page',
      'illusion_filter','item','light','source','search','empty','dye','body','slot_search','slot_empty','slot_pick',
      'outfit','save','share','receive','retry','import'])assert.equal(tally('collection_'+suffix),1,suffix);
    return rows;
  }finally{await page.close()}
};
