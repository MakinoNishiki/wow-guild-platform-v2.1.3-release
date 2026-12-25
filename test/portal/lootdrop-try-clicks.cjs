'use strict';
// scripts/preview-loot-explorer.cjs PORT --d1. Browser events stay in memory.
const assert=require('node:assert/strict');
module.exports=async (browser,port)=>{
  const origin='http://127.0.0.1:'+Number(port);
  const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const rows=[],errors=[];
  page.setDefaultTimeout(18000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.exposeFunction('__wbTrackTestSink',row=>rows.push(row));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{
      if(window.rejectCopy) throw Error('denied');
      window.copied=value;
    }}});
  });
  let failModel=true,failRoom=true;
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/api/track')errors.push('本机试穿不可发出 HTTP 统计请求');
    if(url.origin!==origin)return route.abort();
    if(req.method()!=='GET'&&url.pathname!=='/fixture/rest/v1/rpc/get_public_loot_detail')return route.abort();
    if(failModel&&url.pathname==='/loot-appearance/appearance.json'&&req.frame()!==page.mainFrame()){
      failModel=false;
      return route.fulfill({status:503});
    }
    if(failRoom&&url.pathname==='/loot-appearance/gear.json'){
      failRoom=false;
      return route.fulfill({status:503});
    }
    return route.continue();
  });
  const model=page.frameLocator('.ap-view iframe'),room=page.frameLocator('dialog.ap-closet iframe');
  const dressed=()=>room.locator('#wardrobe[data-state="ready"] .wr-model canvas').waitFor();
  const count=event=>rows.filter(row=>row.event==='lootdrop_'+event).length;
  try{
    await page.goto(origin+'/?item=268245&difficulty=normal#/lootdrop',{waitUntil:'domcontentloaded'});
    await page.click('#appearance [data-preview]');
    await model.locator('#ap-retry').click();
    await model.locator('#ap-tools').waitFor();
    const color=page.locator('#appearance select');
    await color.selectOption({label:'英雄配色'});
    await color.selectOption({label:'英雄配色'});
    await model.locator('#ap-tools').waitFor();
    await page.click('#appearance [data-fit]');
    await room.locator('#ap-retry').click();
    await dressed();
    await room.locator('#wr-race').selectOption('2');
    await room.locator('#wardrobe[data-state="ready"] canvas[data-character="2-0"]').waitFor();
    await room.locator('.wrs-open[aria-label^="头部"]').click();
    const search=room.locator('.wrs-bar input');
    await search.fill('private-no-match');
    await search.fill('281239');
    await room.locator('.wrs-option').first().click();
    await dressed();
    await room.locator('[data-pane="3"]').click();
    await room.locator('.wr-save input').fill('统计隔离测试');
    await room.locator('.wr-save button').click();
    await room.locator('.wr-collection span').waitFor();
    const share=room.locator('[data-share="link"]');
    await share.evaluate(el=>el.ownerDocument.defaultView.rejectCopy=true);
    await share.click();
    await share.evaluate(el=>el.ownerDocument.defaultView.rejectCopy=false);
    await share.click();
    const href=await share.evaluate(el=>el.ownerDocument.defaultView.copied);
    assert.ok(href.startsWith(origin+'/library/loot/?item=268245&difficulty=heroic#/room/')&&href.includes('?look=WB1.'));
    assert(!new URL(href).search.includes('WB1.'));
    await room.locator('[data-input]').fill(href);
    await room.locator('[data-inspect]').click();
    await room.locator('[data-apply]').click();
    await dressed();
    await room.locator('[data-exit]').click();
    await model.locator('#ap-tools').waitFor();
    await page.goto('about:blank');
    await page.goto(href);
    await dressed();
    await room.locator('[data-exit]').click();
    await page.locator('dialog.ap-closet').waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    assert.doesNotMatch(JSON.stringify(rows),/private-no-match|统计隔离测试|WB1\./);
    for(const name of ['model','model_color','body','slot_search','slot_empty','slot_pick',
      'look_save','look_share','look_import','look_receive','model_fail','try_fail']){
      assert.equal(count(name),1,name+' '+rows.map(r=>r.event).join(','));
    }
    assert.equal(count('try_on'),2);
    return rows;
  } finally {await page.close()}
};
