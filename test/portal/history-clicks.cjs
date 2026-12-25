'use strict';
// Only the nine-season loopback harness. A failed first request must recover without changing the selection.
const assert=require('node:assert/strict');
module.exports=async(browser,port)=>{
  const origin='http://127.0.0.1:'+Number(port);
  const page=await browser.newPage({viewport:{width:1350,height:990},serviceWorkers:'block'});
  const events=[],errors=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('__recordVisit',r=>events.push(r));
  await page.addInitScript(()=>{window.__wbTrackTestSink=r=>window.__recordVisit(r);});
  let fail=true;
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.pathname==='/api/track')errors.push('collector called');
    if(u.origin!==origin)return r.abort();
    if(fail && u.pathname==='/hist/values/df2.json'){fail=false;return r.abort();}
    return r.continue();
  });
  const wait=()=>page.waitForFunction(()=>!document.querySelector('#dpx-history [role=status]')&&
      document.querySelector('.loot .up-level')!==null);
  const select=(key,val)=>page.selectOption('[data-history="'+key+'"]:visible',val);
  const season=value=>page.selectOption('#dpx-season',value);
  try{
    await page.goto(origin+'/library/loot/');
    await season('df2');
    await page.click('[data-retry-history]');await wait();
    await select('difficulty','normal');
    await select('track','英雄');
    await select('early','1');
    await select('ilvl',{index:1});
    await page.click('[data-source=dungeon]');
    await select('level',{index:1});
    await select('reward','vault');
    await season('tww3');await wait();
    await season({label:'至暗之夜 S2 · 当前'});
    await page.click('[data-library-link=sets]:visible');
    await page.click('.hx-classes [data-class=paladin]');
    await page.locator('.hx-specs button').last().click();
    await page.waitForSelector('.hx-line .attr');
    const chosen=new URL(page.url()).searchParams.get('spec');
    const piece=page.locator('.hx-piece').first(),id=await piece.getAttribute('data-id');
    await piece.locator('summary').click();
    await page.waitForFunction(()=>!!document.querySelector('.hx-piece[open]'));
    await piece.locator('.hx-token').first().click();
    const link=page.locator('#dpx-info a.hx-target[href*="piece='+id+'"]');
    await link.click();
    await page.waitForSelector('.hx-piece[open][data-id="'+id+'"]');
    assert.equal(new URL(page.url()).searchParams.get('spec'),chosen);
    assert.deepEqual(errors,[]);
    return events.filter(e=>e.page==='index:lootdrop'&&(e.event==='page_view'||e.event.startsWith('lootdrop_')));
  }finally{await page.close();}
};
