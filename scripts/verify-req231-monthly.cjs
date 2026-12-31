// REQ-231. Synthetic January stock and a fixed clock in real Chrome on loopback.
// Exercise the writer, GET routes and UI together. No real January data or uploads.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {collect} = require('./trading-post-monthly.cjs');
const {news,fromDirectory} = require('../lib/trading-post/monthly-source.cjs');
const {saveMonth} = require('../lib/trading-post/monthly.cjs');
const {items,rewards} = require('../design-plans/req231-trading-post/data/2026-12.json');

const next='2027-01', published='2026-12-29';
// The browser and the server must agree on the simulated Beijing month, even on a later CI run.
const status=require('../lib/trading-post/monthly-status.cjs');
const realStatus=status.publicStatus;
let serverClock;
status.publicStatus=dir=>realStatus(dir,serverClock);
const sample=items.filter(i=>[248733,248994].includes(i.id));
const client={
  build:'12.1.7.71423', aliases:{'测试别名':248994}, rewards:{[next]:[249745]},
  items:[...sample,...rewards].map(({id,name,type})=>({id,name,type}))
};
function fixture(url) {
  const source=news+'12345678/index.html';
  if (url===news||url===news+'index_2.html') {
    return '<a href="'+source+'"><div class="list-title">一月商栈</div><div data-time="'+published+'"></div></a>';
  }
  if (url!==source) return '';
  const table=({name,id,type,price})=>'<table><tr><th>物品名称</th><th>物品类型</th><th>价格</th></tr>'+
    '<tr><td>'+(id===248994?'测试别名':name)+'</td><td>'+type+'</td><td>'+price+'枚商贩标币</td></tr></table>';
  return '<title>一月商栈</title><time>2026/12/29</time>1月3日上架'+
    sample.map(table).join('')+table({name:'测试待核物品',type:'玩具',price:321})+
    '获得本月额外奖励：'+rewards[0].name+'。';
}
async function check(origin,page,events,dir) {
  const shop=origin+'/trading-post/';
  const get=file=>page.request.get(shop+'data/'+file+'.json');
  const day=async date=>{
    serverClock=new Date(date+'T00:05:00+08:00');
    await page.clock.setFixedTime(serverClock);
  };
  const month=async m=>page.waitForFunction(m=>document.querySelector('#items .good')?.hash.startsWith('#shop/'+m+'/'),m);
  const home=async m=>{
    await page.goto(origin+'/?visit='+m+'#/home',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#homeTradingPost .tp-month[datetime="'+m+'"]');
  };
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(12000);
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if (u.origin!==origin) return r.abort();
    if (u.pathname==='/api/portal/home') return r.fulfill({json:{modules:['trial','fonts','drops','news'],banners:[]}});
    if (u.pathname==='/api/blue-news/latest') return r.fulfill({json:{items:[]}});
    if (u.pathname==='/api/wow-token/cn'||u.pathname==='/trial/road.png') return r.fulfill({status:503});
    return r.continue();
  });
  assert.deepEqual(await (await get('monthly')).json(),[]);
  assert.equal((await get(next)).status(),404);
  assert.equal((await page.request.get(shop+'models.json')).status(),200,'set WB_TRADING_POST_ROOT to the validated release');
  await day(published);
  await page.goto(shop);
  await month('2026-12');
  assert.equal(await page.locator('#month option').count(),29);

  // Directory-only entries remain unverified after the expected start day.
  saveMonth(dir,fromDirectory(next,published,[...sample,...rewards],client));
  await day('2027-01-03');
  await page.reload();
  await month(next);
  assert.match(await page.innerText('#dates'),/待核/);
  assert.equal(await page.locator('#items .flag.unknown').count(),2);
  await home(next);
  assert.match(await page.innerText('#homeTradingPost'),/待核/);

  // A matching article can upgrade the existing month without restarting the server.
  const run=()=>collect({dir,today:published,write:true,client,fetchText:fixture});
  const result=await run();
  assert.deepEqual(result.problems,[]);
  assert.deepEqual(result.summary.map(s=>s.state),['archived','updated']);
  assert.equal((await run()).summary[1].state,'unchanged');
  const row=await (await get(next)).json();
  assert.deepEqual(await (await get('monthly')).json(),[row]);
  assert.equal(row.startsOn,'2027-01-03');
  for (const key of ['client','previous']) {
    assert(fs.existsSync(path.join(dir,key+'.json')));
    assert.equal((await get(key)).status(),404);
  }
  await day(published);
  await home('2026-12');
  await page.click('#homeTradingPost .tp-all');
  await month('2026-12');
  assert.equal(await page.locator('#month option').count(),30);
  assert.match(await page.textContent('#month option[value="'+next+'"]'),/预告/);
  await page.selectOption('#month',next);
  await month(next);
  assert.match(await page.innerText('#reward'),/预告/);
  assert.match(await page.innerText('#dates'),/1 月 3 日/);
  await page.fill('#search','测试别名');
  assert.equal(await page.locator('#items .good').count(),1);
  await page.click('#items .good');
  await page.waitForSelector('#detail:not([hidden]) h1');
  assert.match(await page.innerText('#detail h1'),/卡鲁亚克冠角鹿/);
  assert.match(await page.innerText('#detail .facts'),/预告/);
  assert.equal(await page.locator('#openModel').count(),1);
  await page.click('#back');
  await month(next);
  assert.equal(await page.inputValue('#search'),'测试别名');

  await day('2027-01-02');
  await home(next);
  assert.match(await page.innerText('#homeTradingPost h2'),/预告/);
  await day('2027-01-03');
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(()=>document.querySelector('#homeTradingPost h2')?.textContent==='本月商栈');
  await page.click('#homeTradingPost .tp-all');
  await month(next);
  assert.match(await page.innerText('#reward'),/本月奖励/);
  assert.equal(await page.locator('#items .good').count(),3);
  await page.click('#items .good:has-text("测试待核物品")');
  await page.waitForSelector('#detail:not([hidden]) h1');
  assert.match(await page.innerText('#detail .facts'),/待核/);
  assert.equal(await page.locator('#openModel,#tryOn').count(),0);
  await page.click('#back');
  await month(next);
  await page.click('#reward .cover');
  await page.waitForSelector('#detail:not([hidden]) #tryOn');
  assert.doesNotMatch(await page.innerText('#detail .facts'),/预告/);
  for (const name of ['shop_entry','shop_month','shop_detail']) assert(events.some(e=>e.event===name),name);
  assert(!JSON.stringify(events).includes('测试别名'));
  assert.deepEqual(errors,[]);
  console.log('Chrome: 29 → 30, provisional → announced → active, home, alias, details, tracking, private files OK');
}
async function main() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-monthly-browser-'));
  process.env.WB_TRADING_POST_MONTHLY_DIR=dir;
  let server,browser;
  try {
    // Put the synthetic dictionary in the same folder to challenge the route allowlist.
    fs.writeFileSync(path.join(dir,'client.json'),JSON.stringify(client));
    const events=[];
    server=require('./preview-req231.cjs').preview().listen(0,'127.0.0.1');
    await once(server,'listening');
    browser=await chromium.launch({channel:'chrome'});
    const page=await browser.newPage({viewport:{width:1366,height:850},timezoneId:'UTC',reducedMotion:'reduce'});
    await page.exposeFunction('__wbTrackTestSink',row=>events.push(row));
    await check('http://127.0.0.1:'+server.address().port,page,events,dir);
  } finally {
    status.publicStatus=realStatus;
    await browser?.close();
    server?.close();
    server?.closeAllConnections();
    for (const file of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,file));
    fs.rmdirSync(dir);
  }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
