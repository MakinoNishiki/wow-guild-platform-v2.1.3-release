'use strict';
// All responses are isolated on loopback. Real route, controls and analytics JS, fixed month.
const assert=require('node:assert/strict');
const {once}=require('node:events');
const sample=require('../../design-plans/req231-trading-post/data/2026-12.json');
module.exports=async function stageClicks(browser){
  const events=[],errors=[];
  const server=require('../../scripts/preview-req231.cjs').preview(()=>errors.push('unexpected telemetry'));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1366,height:835},timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(6500);
  await page.exposeFunction('__wbTrackTestSink',row=>events.push(row));
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2027-01-01T00:40:00+08:00'));
  let stage='preview', health='error';
  const state={month:'2027-01',startsOn:'2027-01-02',estimated:true,checkedAt:'2026-12-31T16:39:00Z',
    rewards:[{id:286635,name:'雷霆原始剑龙',type:'坐骑'}],art:[],previous:'2026-12'};
  const route='/library/trading-post/';
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/trading-post/data/current.json')return r.fulfill({json:{...state,stage}});
    if(url.pathname==='/trading-post/data/monthly.json')return r.fulfill({json:stage==='preview'?[]:[
      {...sample,...state,auto:true,provisional:stage==='provisional'}]});
    if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:
      '<meta charset="utf-8"><div id="portalAdminBody"></div><script src="/js/track.js"></script><script src="/js/portalAdmin.js"></script>'});
    if(url.pathname==='/api/portal/admin/shop') {
      if(health==='offline')return r.fulfill({status:503,json:{}});
      return r.fulfill({json:{...state,stage:'preview',health,items:0,alerts:health==='ok'?[]:[
        {month:state.month,code:'storage',message:'对账失败'}]}});
    }
    return r.continue();
  });
  try{
    await page.goto(origin+route);
    await page.locator('#shopPhase.forecast').waitFor();
    assert.equal(await page.locator('#shopProducts').isVisible(),false);
    await page.click('#shopPhase [data-previous]');
    await page.locator('#items .good').first().waitFor();
    assert.equal(await page.inputValue('#month'),'2026-12');
    await page.selectOption('#month',state.month);
    await page.locator('#shopPhase.forecast').waitFor();
    await page.click('#reward .cover');
    await page.locator('#detail h1').waitFor();
    assert.match(await page.innerText('#detail h1'),/雷霆原始剑龙/);
    assert.equal(await page.locator('#openModel').count(),0);
    for(const [key,sel] of [['provisional','.unconfirmed'],['official','.verified']]){
      stage=key;
      await page.goto(origin+route+'?stage='+key);
      await page.locator('#shopPhase'+sel).waitFor();
      await page.locator('#items .good').first().waitFor();
    }
    await page.goto(origin+'/#/admin/shop');
    await page.evaluate(()=>{
      window.CloudSync={getCachedUser:()=>({id:'operator'}),getAccessToken:async()=>'local'};
      window.MasterData={isSuperadmin:()=>true};
      return window.PortalAdmin.mount('shop');
    });
    await page.locator('.pa-shop-info[data-health=error]').waitFor();
    assert.equal(await page.innerText('.pa-shop-dot'),'异常');
    const refresh=page.getByRole('button',{name:'刷新状态'});
    await refresh.click();
    await page.locator('.pa-notice:has-text("已刷新")').waitFor();
    health='offline';
    await refresh.click();
    await page.locator('.pa-error:has-text("保留上次")').waitFor();
    assert.equal(await page.locator('.pa-shop-info').isVisible(),true);
    health='ok';
    await refresh.click();
    await page.locator('.pa-shop-info[data-health=ok]').waitFor();
    assert.equal(await page.locator('.pa-shop-dot').count(),0);
    assert.deepEqual(errors,[]);
    const counts={shop_preview:2,shop_previous:1,shop_provisional:1,shop_official:1,
      shop_admin_open:1,shop_admin_alert:1,shop_admin_refresh:3,shop_admin_error:1};
    for(const [event,n] of Object.entries(counts))assert.equal(events.filter(x=>x.event===event).length,n,event);
    return events.filter(row=>Object.hasOwn(counts,row.event));
  } finally {
    await page.close();
    server.close();
    server.closeAllConnections();
  }
};
