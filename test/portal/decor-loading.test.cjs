'use strict';
// REQ-259 · Public catalog reads must work without an account, network or DOM mount.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = name => path.resolve(__dirname,'../../js',name+'.js');
const legacy = {managed:false};
const furniture = id => ({record_id:id, entry_type:1, name:'家具'+id, placement_cost:2});
const release = (id, generation=0) => ({
  managed:true,id,generation,objects:[],bindings:[],
  entries:[1,15254].map(key=>({kind:'decor',key,data:{...furniture(key),name:id+'-'+generation},deleted:key===15254}))
});
const pageOf = (start,n) => Array.from({length:n},(_,i)=>furniture(start+i+1));
function fixture() {
  const cfg={url:'https://read.invalid/',anonKey:'fixture'};
  const data={view:legacy,now:10000,checks:0,configs:0,offsets:[],
    page:offset=>pageOf(offset,Math.min(1000,2421-offset))};
  const ctx=vm.createContext({
    dispatchEvent(){},addEventListener(){},CustomEvent:class{},Date:{now:()=>data.now},
    document:{body:{classList:{contains:()=>false}}},
    fetch:async (url,options)=>{
      if (url==='/api/resources/catalog') { data.checks++; return Response.json(data.view); }
      if (url==='/api/supabase-config') { data.configs++; return Response.json(cfg); }
      const {pathname,origin,searchParams:q}=new URL(url);
      assert.equal(origin,'https://read.invalid');
      assert.equal(pathname,'/rest/v1/decor_catalog');
      assert.equal(q.get('limit'),'1000');
      assert.equal(q.get('order'),'record_id.asc');
      assert.equal(options.headers.apikey,cfg.anonKey);
      const offset=Number(q.get('offset'));
      data.offsets.push(offset);
      return Response.json(await data.page(offset));
    }
  });
  ctx.window=ctx;
  for (const script of ['decorDict','resourceCatalog','decorData']) vm.runInContext(fs.readFileSync(file(script),'utf8'),ctx);
  return Object.assign(data,{ctx,read:ctx.DecorCatalog.readRows});
}

test('preload, gallery and supplies share one read through the last page, then refresh on expiry',async()=>{
  const p=fixture();
  let unblock,started;
  const gate=new Promise(resolve=>{unblock=resolve;});
  const halfway=new Promise(resolve=>{started=resolve;});
  const original=p.page;
  p.page=async offset=>{if (offset===1000) {started();await gate;} return original(offset);};
  const first=p.read();
  await halfway;
  const next=p.read();
  unblock();
  const rows=await first;
  assert.equal(await next,rows);
  assert.equal(rows.length,2421);
  assert.equal(rows.at(-1).record_id,2421);
  assert.equal(p.checks,1);
  p.now+=299999;
  p.view={managed:false,id:null};
  assert.equal(await p.read(),rows);
  assert.deepEqual(p.offsets,[0,1000,2000]);
  p.now++;
  const [a,b]=await Promise.all([p.read(),p.read()]);
  assert.notEqual(a,rows);
  assert.equal(a,b);
  assert.equal(p.configs,2);
  assert.deepEqual(p.offsets,[0,1000,2000,0,1000,2000]);
});

test('shared configuration, partial failure, retry from zero and exact page boundary',async()=>{
  const p=fixture();
  let calls=0;
  p.ctx.WBPublicConfig=async()=>++calls===1?new Response(null,{status:503}):
    Response.json({supabaseUrl:'https://read.invalid',supabaseAnonKey:'fixture'});
  await assert.rejects(p.read(),/配置/);
  p.page=offset=>offset===0?pageOf(0,1000):{};
  await assert.rejects(p.read(),/格式/);
  p.page=offset=>offset===0?pageOf(0,1000):[];
  const rows=await p.read();
  assert.equal(rows.length,1000);
  assert.equal(p.configs,0);
  assert.equal(calls,3);
  assert.deepEqual(p.offsets,[0,1000,0,1000]);
});

test('managed catalog follows id and generation, retains archived plan references and handles rollback',async()=>{
  const p=fixture();
  p.view=release('A');
  const rows=await p.read();
  assert.equal(rows[1].resource_archived,true);
  assert.match(rows[1].name,/已移除/);
  p.now+=999999;
  assert.equal(await p.read(),rows);
  p.view=release('A',1);
  assert.equal((await p.read())[0].name,'A-1');
  p.view=release('B',1);
  assert.equal((await p.read())[0].name,'B-1');
  assert.equal(p.configs,0);
  p.view=legacy;
  assert.equal((await p.read()).length,2421);
  p.view=release('A');
  assert.equal((await p.read())[0].name,'A-0');
  assert.equal(p.configs,1);
});

test('a release published during pagination wins over an obsolete legacy response',async()=>{
  const p=fixture();
  p.page=async offset=>{
    if (offset===0) return pageOf(0,1000);
    p.view=release('published');
    await p.ctx.ResourceCatalog.load(true);
    return pageOf(offset,1000);
  };
  assert.equal((await p.read())[0].name,'published-0');
  assert.deepEqual(p.offsets,[0,1000]);
});

test('gallery, recent batch, search, refresh and private plan use the same catalog in Chrome',{
  skip:process.env.WB_DECOR_LOADING_BROWSER!=='1'&&'设置 WB_DECOR_LOADING_BROWSER=1 运行隔离 Chrome'
},async t=>{
  const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true,
    args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  t.after(()=>browser.close());
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  const origin='http://127.0.0.1:56316', offsets=[], errors=[];
  let fail=true, view=legacy, catalogRequests=0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if (u.origin===origin && req.method()==='GET') {
      if (u.pathname==='/housing-decor') return route.fulfill({contentType:'text/html; charset=utf-8',
        body:'<section class="active" id="page-decor"><h1 data-page-heading="decor">图鉴</h1><div id="dhFilterBar"></div>'+
          '<main id="dhMain"></main></section><section id="page-decor-plan"></section>'});
      if (u.pathname==='/api/resources/catalog') {catalogRequests++;return route.fulfill({json:view});}
      if (u.pathname==='/rest/v1/decor_catalog') {
        const offset=Number(u.searchParams.get('offset'));
        offsets.push(offset);
        if (fail&&offset===1000) return route.fulfill({status:503,body:''});
        return route.fulfill({json:offset===2000?[furniture(15254)]:pageOf(offset,1000)});
      }
      if (req.resourceType()==='image') return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
    }
    errors.push('unexpected request '+u.pathname);
    return route.abort();
  });
  await page.goto(origin+'/housing-decor');
  await page.evaluate(()=>{
    window.WBPublicConfig=async()=>Response.json({url:location.origin,anonKey:'fixture'});
    window.details=[];
    window.DecorEngagement={load:async()=>true, mount:(el,id)=>details.push(id)};
    window.clock=Date.parse('2027-01-01T00:00:00+08:00');
    Date.now=()=>clock;
  });
  for (const name of ['decorDict','resourceCatalog','catalogRecent','decorData']) await page.addScriptTag({path:file(name)});
  await page.evaluate(async()=>{
    const api=window.DecorCatalog;
    const pending=api.readRows().catch(e=>e.message);
    const mounted=api.mount(document.querySelector('#page-decor'));
    api.mountPlanPage(document.querySelector('#page-decor-plan'));
    await Promise.all([pending,mounted,api.activate(),api.activatePlanPage()]);
  });
  assert.deepEqual(offsets,[0,1000]);
  assert.equal(catalogRequests,1);
  assert.ok(await page.isVisible('#dhRetry'));
  assert.equal(await page.locator('.dh-card').count(),0);
  fail=false;
  await page.click('#dhPpRetry');
  await page.waitForSelector('#dhSearch');
  assert.match(await page.textContent('#dhCount'),/2001/);
  await page.fill('#dhSearch','家具15254');
  assert.equal(await page.locator('.dh-card').count(),1);
  assert.ok(await page.isDisabled('.dh-card [data-add]'));
  await page.click('.dh-name');
  assert.ok(await page.isDisabled('.dh-modal [data-add]'));
  assert.deepEqual(await page.evaluate(()=>details),[]);
  const checks=catalogRequests;
  await page.evaluate(async()=>{
    DecorCatalog.planBridge={isLoggedIn:()=>false};
    await DecorCatalog.mount(document.getElementById('page-decor'));
  });
  assert.equal(catalogRequests,checks,'handoff should not re-request a fresh catalog');
  assert.deepEqual(await page.evaluate(()=>details),[15254]);
  assert.ok(await page.isEnabled('.dh-modal [data-add]'));
  await page.click('.dh-modal-close');
  await page.click('.dh-card [data-add="15254"]');
  await page.click('.wb-recent');
  assert.equal(await page.locator('.dh-card').getAttribute('data-rid'),'15254');
  await page.click('.wb-recent');
  await page.waitForFunction(()=>document.getElementById('dhSearch').value==='家具15254');
  await page.selectOption('#dhSort','name-desc');
  const activate=()=>page.evaluate(async()=>{
    const api=window.DecorCatalog;
    await Promise.all([api.activate(),api.activatePlanPage()]);
  });
  await activate();
  assert.deepEqual(offsets,[0,1000,0,1000,2000]);
  assert.match(await page.textContent('#page-decor-plan table'),/家具15254/);
  await page.evaluate(()=>{clock+=300000;});
  fail=true;
  await activate();
  assert.deepEqual(offsets.slice(-2),[0,1000]);
  assert.equal(await page.getAttribute('.dh-card','data-rid'),'15254');
  assert.match(await page.textContent('#dhPlanToast'),/更新失败/);
  fail=false;
  await activate();
  assert.deepEqual(offsets.slice(-3),[0,1000,2000]);
  assert.equal(await page.inputValue('#dhSearch'),'家具15254');
  assert.equal(await page.inputValue('#dhSort'),'name-desc');
  await page.click('#dhSearchClear');
  view=release('managed');
  await page.evaluate(async()=>{await DecorCatalog.readRows();});
  await activate();
  assert.equal(await page.locator('.dh-card').count(),1);
  assert.equal(await page.textContent('.dh-name'),'managed-0');
  view=release('managed',1);
  await activate();
  assert.equal(await page.textContent('.dh-name'),'managed-1');
  assert.equal(await page.locator('.wb-recent').count(),1);
  assert.ok(await page.isHidden('.wb-recent'));
  await page.evaluate(async()=>{
    window.actor='alice';
    window.CloudSync={getCachedUser:()=>({id:actor})};
    window.calls=[];
    DecorCatalog.planBridge={
      isLoggedIn:()=>true,
      listPlans:async()=>{
        calls.push(actor);
        return [{id:actor,name:actor,items:[{record_id:1,qty:3}]}];
      }
    };
    await Promise.all([DecorCatalog.mount(document.getElementById('page-decor')),DecorCatalog.activatePlanPage()]);
  });
  // The guest draft belongs to the first account that adopted it, even if the item was removed.
  assert.equal(await page.getAttribute('#page-decor-plan tbody tr','data-rid'),'15254');
  assert.match(await page.textContent('#page-decor-plan table'),/已移除/);
  await page.evaluate(()=>{actor='bob';DecorCatalog.syncPersonalContext();});
  await page.waitForSelector('#page-decor-plan tbody tr[data-rid="1"]');
  assert.equal(await page.textContent('#dhPpTotal'),'3');
  assert.equal(await page.locator('#page-decor-plan tbody tr').count(),1);
  assert.deepEqual(await page.evaluate(()=>calls),['alice','bob']);
  await page.evaluate(async()=>{
    window.pending=[];
    DecorCatalog.planBridge.listPlans=()=>new Promise((resolve,reject)=>pending.push({resolve,reject}));
    await Promise.all([DecorCatalog.activate(),DecorCatalog.activatePlanPage()]);
    actor='carol';
    DecorCatalog.syncPersonalContext();
    pending[1].resolve([{id:actor,name:actor,items:[{record_id:1,qty:7}]}]);
  });
  await page.waitForFunction(()=>document.querySelector('#dhPpTotal').textContent==='7');
  await page.evaluate(async()=>{
    pending[0].reject(new Error('obsolete timeout'));
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await page.textContent('#dhPpTotal'),'7');
  assert.equal(await page.locator('#dhPpRetryPersonal').count(),0);
  await page.evaluate(async()=>{
    await DecorCatalog.activatePlanPage();
    actor=null;
    DecorCatalog.planBridge.isLoggedIn=()=>false;
    DecorCatalog.syncPersonalContext();
    pending[2].resolve([{id:'carol',name:'carol',items:[{record_id:1,qty:9}]}]);
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await page.textContent('#dhPpTotal'),'0');
  assert.equal(await page.locator('#page-decor-plan tbody tr').count(),0);
  assert.deepEqual(await page.evaluate(()=>details),[15254]);
  assert.deepEqual(errors,[]);
});
