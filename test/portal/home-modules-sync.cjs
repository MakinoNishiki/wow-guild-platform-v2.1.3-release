'use strict';
// BUG-204. No server required. Every request, including admin writes, stays in this fixture.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname,'../..');
const origin = 'http://127.0.0.1:56304';
const storage = 'wb:home:tools:v1';
const old = ['collection','review','drops','fonts','token'];

async function exercise(browser) {
  const page = await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(6000);
  const errors=[], events=[], writes=[];
  const shot = (name,selector='#homeModules')=>process.env.WB_PLAN_SHOTS && page.locator(selector).screenshot({
    path:path.join(process.env.WB_PLAN_SHOTS,name+'.png')
  });
  page.on('pageerror', e=>errors.push(e.message));
  await page.exposeFunction('__wbTrackTestSink', e=>{
    if (/^home_(keystone|tools)_/.test(e.event)) events.push(e);
  });
  let state = {revision:1, items:[], order:[], modules:old};
  let delayNext=false, held, reads=0, rejectWrite=false;
  await page.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==origin) return route.abort();
    if(url.pathname==='/api/updates') {
      const now=Date.now();
      return route.fulfill({json:{now,rows:[{id:'00000000-0000-4000-8000-000000000204',revision:1,
        level:'A',title:'大秘境目标分数规划器已上线，支持角色查询与两种路线',at:now-10000,
        displayUntil:now+3600000,persist:true,state:'live'}]}});
    }
    if(url.pathname==='/api/portal/home') {
      reads++;
      const json={modules:state.modules,banners:[]};
      if(delayNext) {
        delayNext=false;
        held=()=>route.fulfill({json});
        return;
      }
      return route.fulfill({json});
    }
    if(url.pathname==='/api/portal/admin/state') return route.fulfill({json:state});
    if(url.pathname==='/api/portal/admin/command') {
      const fields=req.postDataJSON();
      if(rejectWrite||fields.action!=='modules'||fields.expectedRevision!==state.revision)
        return route.fulfill({status:409,json:{message:'revision mismatch'}});
      writes.push(fields.modules);
      state={...state,revision:state.revision+1,modules:fields.modules};
      return route.fulfill({json:state});
    }
    if(url.pathname==='/api/track') errors.push('unexpected tracking request');
    if(url.pathname.startsWith('/api/')) return route.fulfill({json:{}});
    const file=path.resolve(root,url.pathname.slice(1)||'index.html');
    if(file.startsWith(root+path.sep)&&/\.(?:html|js|css|svg|png|ico)$/.test(file)&&fs.existsSync(file))
      return route.fulfill({path:file});
    return route.fulfill({status:404,body:''});
  });
  const cards=()=>page.locator('#homeModules [data-home-module]:not([hidden])').evaluateAll(
    els=>els.map(el=>el.dataset.homeModule));
  const admin=async()=>{
    await page.click('#portalAdminEntry');
    await page.click('.pa-nav a[href="#/admin/modules"]');
    await page.waitForSelector('.pa-modules');
  };
  const save=async()=>{
    await page.click('.pa-modules button[type=submit]');
    await page.waitForSelector('.pa-notice:text("首页功能卡已保存")');
  };
  const home=async()=>{
    await page.click('[data-ia-tab=home]');
    await page.waitForSelector('#page-home.active');
  };
  try {
    await page.goto(origin+'/#/home');
    await page.evaluate(()=>{
      window.confirmedOrders=[];
      window.addEventListener('portal-config-updated', e=>window.confirmedOrders.push(e.detail));
      CloudSync.getAccessToken=async()=>'loopback';
      CloudSync.getCachedUser=()=>({id:'test-operator',app_metadata:{role:'superadmin'}});
      CloudSync.getCurrentGuild=CloudSync.getCurrentMembership=()=>null;
      iaEnterShell();iaSyncTopRight();iaSetHash('#/home');iaApplyRoute();
      return PortalHome.refresh();
    });
    assert.deepEqual(await cards(),[...old,'replay']);
    // Hold a home response until after the admin readback. It must never overwrite the saved order.
    delayNext=true;
    const loading=page.waitForRequest(origin+'/api/portal/home');
    await page.evaluate(()=>{window.pendingHome=PortalHome.refresh();});
    await loading;
    await admin();
    await page.check('.pa-modules input[value=keystone]');
    await page.selectOption('.pa-modules select','keystone');
    await save();
    const latest=['keystone',...old];
    assert.deepEqual(writes,[latest]);
    assert.equal(await page.inputValue('.pa-modules select'),'keystone');
    await shot('modules-admin-confirmed','.pa-main');
    assert.deepEqual(await cards(),[...latest,'replay'],'首页隐藏时也应应用后台回读的新顺序');
    assert.deepEqual(await page.evaluate(()=>window.confirmedOrders),[{modules:latest}],'只告知公开顺序');
    rejectWrite=true;
    await page.uncheck('.pa-modules input[value=keystone]');
    await page.click('.pa-modules button[type=submit]');
    await page.waitForSelector('.pa-notice.pa-error');
    assert.deepEqual(await cards(),[...latest,'replay'],'未保存的顺序不能生效');
    assert.equal(await page.evaluate(()=>window.confirmedOrders.length),1);
    rejectWrite=false;
    page.once('dialog',dialog=>dialog.accept());
    const before=reads;
    await home();
    await page.evaluate(()=>PortalHome.refresh());
    assert(reads>before,'回到首页应重新读取公开配置');
    await held();
    await page.evaluate(()=>window.pendingHome);
    assert.deepEqual(await cards(),[...latest,'replay'],'旧请求晚到不能覆盖新顺序');
    await page.waitForTimeout(1150);
    assert.equal(events.filter(e=>e.event==='home_keystone_view').length,1);
    await shot('modules-admin-home');
    // A personal layout still takes precedence. “恢复默认” must resolve to the latest operator order.
    assert.equal(await page.isVisible('.wbt-mode'),false);
    assert.equal(await page.isVisible('#wbArrange .wbt-new'),false);
    const mine=['review','drops','collection','fonts','token','ranks'];
    await page.evaluate(([k,list])=>{localStorage.setItem(k,JSON.stringify(list));PortalHome.syncAccess();},[storage,mine]);
    await page.waitForSelector('#wbArrange .wbt-new');
    await page.evaluate(()=>PortalHome.syncAccess());
    await page.waitForTimeout(200);
    assert.equal(events.filter(e=>e.event==='home_tools_new_view').length,1);
    await page.waitForSelector('#wbFeature:not([hidden])');
    for (const width of [1366,768,390]) {
      await page.setViewportSize({width,height:900});
      await shot('personal-notice-'+width,'#stackHead');
      assert(await page.locator('#stackHead').evaluate(box=>box.scrollWidth<=box.clientWidth+1 &&
        box.getBoundingClientRect().bottom<=document.getElementById('homeModules').getBoundingClientRect().top),
        '工具栏与公告不应互相遮挡 '+width);
    }
    await page.setViewportSize({width:1366,height:900});
    await admin();
    await page.selectOption('.pa-modules select','drops');
    await save();
    await shot('admin-shortcut','.pa-main');
    await page.click('.pa-notice button');
    await page.waitForSelector('#page-home.active');
    assert.deepEqual(await cards(),[...state.modules,'replay']);
    assert.equal(await page.isVisible('#wbArrange'),false);
    assert.equal(await page.textContent('#wbToolsSwitch'),'返回个人');
    await shot('preview-default','#stackHead');
    await page.click('#wbToolsSwitch');
    assert.deepEqual(await cards(),[...mine,'replay']);
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storage),mine);
    await page.click('#wbArrange');
    assert.equal(await page.locator('.wbt-options .wbt-new').count(),1);
    assert(await page.locator('label:has(#wbt-keystone) .wbt-new').isVisible());
    assert(!await page.isChecked('#wbt-keystone'));
    await shot('new-planner','.wb-tools');
    await page.check('#wbt-keystone');
    await page.evaluate(k=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key===k){ Storage.prototype.setItem=write; throw Error('disabled'); }
        write.call(this,key,value);
      };
    },storage);
    await page.click('.wb-tools [data-save]');
    await page.waitForSelector('.wb-tools [role=status]:text("保存失败")');
    assert.equal(events.filter(e=>e.event==='home_tools_new_add').length,0);
    assert.deepEqual(await cards(),[...mine,'replay']);
    await page.click('.wb-tools [data-save]');
    await page.waitForSelector('#wbHomeToolsModal',{state:'detached'});
    assert.deepEqual(await cards(),[...mine,'keystone','replay']);
    assert.equal(events.filter(e=>e.event==='home_tools_save').length,1);
    await page.click('#wbArrange');
    assert.equal(await page.locator('.wbt-options .wbt-new').count(),0);
    await page.uncheck('#wbt-keystone');
    await page.click('.wb-tools [data-save]');
    await page.waitForSelector('#wbHomeToolsModal',{state:'detached'});
    await page.evaluate(()=>PortalHome.refresh());
    assert.equal(await page.isVisible('#wbArrange .wbt-new'),false);
    assert.deepEqual(await cards(),[...mine,'replay']);
    await page.click('#wbArrange');
    await page.click('.wb-tools [data-default]');
    await page.click('.wb-tools [data-save]');
    assert.deepEqual(await cards(),['drops','keystone','collection','review','fonts','token','replay']);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),storage),null);
    assert.equal(events.filter(e=>e.event==='home_tools_reset').length,1);
    // Standard players must never inherit replay or lose their explicit choices.
    await page.evaluate(()=>{
      CloudSync.getCachedUser=()=>({id:'test-player',app_metadata:{role:'member'}});
      iaSyncTopRight();
    });
    assert.equal(await page.isVisible('#portalAdminEntry'),false);
    assert.deepEqual(await cards(),state.modules);
    assert.equal(await page.isVisible('#wbToolsSwitch'),false);
    const playerPick=['ranks','drops','review','token','fonts','news','collection','trial'];
    await page.evaluate(([k,list])=>{localStorage.setItem(k,JSON.stringify(list));PortalHome.syncAccess();},[storage,playerPick]);
    state.modules=['fonts','keystone','ranks'];
    await page.evaluate(()=>PortalHome.refresh());
    assert.deepEqual(await cards(),playerPick);
    await shot('modules-member-home');
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storage),playerPick);
    await page.waitForTimeout(1150);
    assert.equal(events.filter(e=>e.event==='home_keystone_view').length,1,'隐藏或后台保存不产生曝光');
    assert.equal(await page.isVisible('#wbToolsSwitch'),false);
    assert.equal(await page.isVisible('.wbt-mode'),true);
    const actions=['home_tools_new_view','home_tools_new_add','home_tools_default_preview','home_tools_personal_restore'];
    const collected=events.filter(e=>actions.includes(e.event));
    for (const action of actions) assert.equal(collected.filter(e=>e.event===action).length,1,action);
    assert(events.every(e=>e.page==='index:home'&&Object.keys(e.props).length===0));
    assert.deepEqual(errors,[]);
    console.log('PASS confirmed order, stale request, rejected write, personal choices, preview, reset, admin vs member, exposure', actions);
    // Full personal set + a newly enabled module. Reading, cancelling and reordering do not count as opting in.
    state.modules=['ranks','fonts','keystone','planner'];
    await page.evaluate(()=>PortalHome.refresh());
    await page.waitForSelector('#wbArrange .wbt-new');
    assert.deepEqual(await cards(),playerPick);
    await page.click('#wbArrange');
    assert(await page.isDisabled('#wbt-planner'));
    assert(await page.isVisible('label:has(#wbt-planner) .wbt-new'));
    await page.click('.wb-tools footer [data-dismiss]');
    await page.waitForSelector('#wbHomeToolsModal',{state:'detached'});
    assert.equal(await page.isVisible('#wbArrange .wbt-new'),false);
    await page.reload();
    await page.evaluate(()=>{
      CloudSync.getCachedUser=()=>({id:'test-player',app_metadata:{role:'member'}});
      CloudSync.getCurrentGuild=CloudSync.getCurrentMembership=()=>null;
      iaEnterShell();iaSyncTopRight();iaSetHash('#/home');iaApplyRoute();
      return PortalHome.refresh();
    });
    for(const modules of [['ranks','fonts'],['fonts','ranks','keystone','planner']]){
      state.modules=modules;
      await page.evaluate(()=>PortalHome.refresh());
      assert.equal(await page.isVisible('#wbArrange .wbt-new'),false);
      assert.deepEqual(await cards(),playerPick);
    }
    state.modules=['ranks','fonts','keystone','wishlist'];
    await page.evaluate(()=>PortalHome.refresh());
    await page.waitForSelector('#wbArrange .wbt-new');
    await page.click('#wbArrange');
    assert(await page.isVisible('label:has(#wbt-wishlist) .wbt-new'));
    await page.click('.wb-tools [data-default]');
    await page.locator('.wbt-order [data-move="1"]:enabled').first().click();
    await page.click('.wb-tools [data-save]');
    await page.waitForSelector('#wbHomeToolsModal',{state:'detached'});
    assert.deepEqual(await cards(),['fonts','ranks','keystone','wishlist']);
    assert.equal(events.filter(e=>e.event==='home_tools_new_add').length,1);
    assert.deepEqual(errors,[]);
    console.log('PASS: eight-card limit, read then cancel, reload, re-enable, reset and reorder');
    return collected;
  } finally {await page.close();}
}

module.exports=exercise;
if(require.main===module)(async()=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try {await exercise(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
