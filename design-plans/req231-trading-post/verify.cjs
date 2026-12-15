// Run after starting preview.cjs. Isolated Chrome profile, no production APIs.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {models,products}=require('./models.cjs');
const base='http://127.0.0.1:'+(process.argv[2]||55741)+'/';
const counts={'2025-12':31,'2026-02':265,'2026-09':378,'2026-12':37};
const months=Object.keys(counts);
for(const [m,n] of Object.entries(counts)) {
  const d=require('./data/'+m+'.json');
  assert.equal(d.month,m);
  assert.equal(d.items.length,n);
  assert.equal(d.rewards.length,1);
  assert.equal(d.rewards[0].price,undefined);
  const keys=d.items.map(i=>i.id||[i.shop||'常规',i.type,i.name].join('-'));
  assert.equal(new Set(keys).size,n);
  assert(d.items.every(i=>i.name&&i.type&&Number.isInteger(i.price)&&i.price>0));
}
const dec=require('./data/2026-12.json'),last=require('./data/2025-12.json');
assert.deepEqual(dec.items.filter(i=>i.status==='返场').map(i=>i.id).sort(),last.items.filter(i=>i.id).map(i=>i.id).sort());
assert(!dec.items.some(i=>i.id===249745));
assert.equal(dec.items.filter(i=>i.status==='待核').length,2);
assert.equal(dec.items.filter(i=>i.status==='首售').length,28);
assert.equal(dec.items.filter(i=>i.image).length,10);
assert.equal([...dec.rewards,...dec.items].flatMap(i=>i.pieces||[]).length,31);
console.log('4 期 711 件商品，4 份日志奖励，7 项返场编号，5 套 31 个部件核对通过。');

async function test(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  async function page(width,height){
    const p=await browser.newPage({viewport:{width,height},timezoneId:'Asia/Shanghai'});
    p.setDefaultTimeout(5600);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('popup',()=>errors.push('不应打开新标签页'));
    p.on('request',r=>{ if(r.method()!=='GET'||(!r.url().startsWith(base)&&!['image','other'].includes(r.resourceType())&&!r.url().startsWith('blob:'))) errors.push(r.url()); });
    await p.clock.setFixedTime(new Date('2026-12-15T12:00:00+08:00'));
    return p;
  }
  const size=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url()+' 有横向溢出');
  const count=async(p,n)=>{await p.waitForFunction(x=>document.querySelectorAll('#items .good').length===x,n)};
  async function checkHistoryIcons(entries=[],archive=[]) {
    const keys=new Set();
    const fox='翔天之狐的缰绳';
    const index=last.items.findIndex(item=>item.name===fox);
    assert(index>=0);
    for(const [month,i,iconId] of entries) {
      assert(months.includes(month)&&month!==dec.month);
      assert(Number.isInteger(i)&&i>=0&&i<counts[month]);
      const item=require('./data/'+month+'.json').items[i];
      assert(!item.id&&!item.image,'历史图标不应覆盖已核实的商品或外观图');
      assert(Number.isSafeInteger(iconId)&&iconId>0);
      assert(!keys.has(month+':'+i),'历史商品图标重复');
      keys.add(month+':'+i);
    }
    const entry=entries.find(([month,i])=>month===last.month&&i===index);
    if(entry) assert.equal(entry[2],5482799);
    const q=await page(390,844);
    try {
      await q.goto(base+'#shop/'+last.month);
      await count(q,31);
      await q.selectOption('#category','坐骑');await count(q,2);
      const row=q.locator('#items .good').filter({hasText:fox});
      const checkIcon=async container=>{
        const icon=container.locator('img.icon');
        assert.equal(await icon.count(),entry?1:0);
        if(!entry) return;
        await icon.scrollIntoViewIfNeeded();
        await icon.evaluate(img=>img.decode());
        assert(await icon.isVisible()&&await icon.evaluate(img=>img.naturalWidth>0));
        assert.equal(await icon.evaluate(img=>img.currentSrc),base+'icons/history-5482799.webp');
      };
      if(archive.some(([m,i,id])=>m===last.month&&i===index&&id===212228)){
        await row.locator('.photo').evaluate(img=>img.decode());
        assert.equal(await row.locator('.price').innerText(),'750');
        await q.check('#photos');await count(q,2);
        await row.click();await q.click('#openModel');
        await q.waitForSelector('#model canvas:visible');
        await size(q);
        console.log('新模型替代图标，翔天之狐封面、筛选和 3D 通过');
        return;
      }
      await checkIcon(row);
      assert.equal(await row.locator('.price').innerText(),'750');
      assert.equal(await row.locator('.photo,.tag3d').count(),0);
      await q.check('#photos');await count(q,1);
      assert.equal(await row.count(),0,'只有图标的商品不能计为已有外观图');
      assert.match(await q.innerText('#items'),/卡鲁亚克冠角鹿/);
      await q.uncheck('#photos');await count(q,2);
      await row.click();
      await q.waitForSelector('#detail:not([hidden]) .unavailable');
      await checkIcon(q.locator('#flat'));
      assert.equal(await q.locator('#flat .full,#openModel,#tryOn').count(),0);
      await size(q);
      console.log('往期图标映射',keys.size,'条，翔天之狐列表与详情'+(entry?'图标加载':'无图标降级')+'、仅看外观图筛选通过');
    } finally { await q.close() }
  }
  try{
    for(const [w,h] of [[1366,768],[1920,1080],[390,844]]){
      const p=await page(w,h);
      const goods=p.locator('#items .good');
      await p.goto(base+'#home');
      await p.waitForSelector('.shelf-main');
      assert.equal(await p.locator('nav #shopLink').count(),0);
      assert.equal(await p.innerText('.homepage-shop .bar a'),'查看全部');
      await p.click('.homepage-shop .bar a');
      await count(p,37);
      await p.click('#homeLink');
      await size(p);
      await p.click('.shelf-main');
      await p.waitForSelector('#detail:not([hidden]) .bonus');
      assert.equal(await p.locator('#detail .price').count(),0);
      assert.equal(await p.locator('#detail li').count(),9);
      assert.equal(await p.locator('#detail a[target="_blank"]:visible').count(),0);
      await p.waitForFunction(()=>document.querySelector('#flat img')?.naturalWidth>0||!!document.querySelector('#flat .no-photo'));
      if(await p.locator('#flat .full').count()) {
        await p.click('#flat .full');
        await p.waitForSelector('#photoViewer[open]');
        await size(p);
        await p.keyboard.press('Escape');
        assert(await p.locator('.full').evaluate(el=>el===document.activeElement));
      }
      await size(p);
      await p.click('#back');
      await p.click('.homepage-shop a[href$="?return"]');
      await count(p,7);
      assert(await p.isDisabled('#reset')===false);
      await p.locator('#items a[href$="/249736"]').click();
      await p.waitForSelector('#detail:not([hidden]) .other');
      assert.match(await p.innerText('.other'),/2025 年 12 月/);
      assert.match(await p.innerText('.other'),/600/);
      await p.click('#back');
      await p.waitForSelector('#catalog:not([hidden])');
      await count(p,7);
      await p.click('#reset');
      await count(p,37);
      assert(await p.isDisabled('#reset'));
      await p.fill('#search',String(dec.items.find(i=>i.pieces).pieces[0].itemId));
      await count(p,1);
      await p.fill('#search','御鲨');
      await count(p,1);
      assert.match(await goods.innerText(),/御鲸/);
      await p.fill('#search','无结果'.repeat(22));
      await p.waitForSelector('#clear');await size(p);
      await p.click('#clear');
      await p.selectOption('#category','套装');
      await count(p,4);
      await p.selectOption('#sort','asc');
      assert.deepEqual(await p.locator('#items .price').allTextContents(),['100','100','600','700']);
      await p.locator('#sort').selectOption('desc');
      assert.deepEqual(await p.locator('#items .price').allTextContents(),['700','600','100','100']);
      await goods.nth(1).click();
      await p.reload();
      await p.waitForSelector('#detail:not([hidden]) .other');
      await p.click('.other');
      await p.waitForFunction(()=>document.title.includes('2025 年 12 月'));
      assert.equal(await p.locator('#detail li').count(),9);
      await p.click('#back');
      await count(p,31);
      await p.selectOption('#month','2026-09');
      await count(p,48);
      assert.equal(await p.innerText('#matches'),'共 378 件');
      await p.click('#more');await count(p,96);
      await p.click('[data-scope="分销"]');
      assert.equal(await p.innerText('#matches'),'共 330 件');
      await p.fill('#search','琥珀掠蜓');await count(p,1);
      await goods.click();await p.waitForSelector('#detail:not([hidden]) .other');
      const known=p.url().endsWith('/192766')&&(await p.getAttribute('.other','href')).endsWith('/192766');
      assert.equal((await p.innerText('.other')).includes('同名参考'),!known);
      await p.goBack();await p.waitForSelector('#catalog:not([hidden])');
      assert.equal(await p.inputValue('#search'),'琥珀掠蜓');
      await p.selectOption('#month','2026-02');await p.waitForFunction(()=>document.title.includes('2026 年 2 月'));
      assert.equal(await p.innerText('#matches'),'共 265 件');
      await size(p);
      await p.selectOption('#month','2026-12');await count(p,37);
      const button=p.locator('[data-scope="待核"]');await button.hover();
      await p.keyboard.press('Tab');await button.focus();
      assert(await button.evaluate(e=>e.matches(':focus-visible')));
      await p.keyboard.press('Enter');await count(p,2);
      await p.click('#reset');
      await size(p);
      await p.close();
      console.log(w+'×'+h,'首页、日志奖励、跨期价格、筛选与重置、刷新、键盘、分页和无结果通过');
    }
    const p=await page(1366,768);
    let modelRequests=0;
    p.on('request',r=>{if(r.url().endsWith('.glb'))modelRequests++});
    await p.goto(base);
    await count(p,37);
    const assets=await (await p.request.get(base+'models.json')).json();
    await checkHistoryIcons(assets.pastIcons,assets.archive);
    const available=models.filter(([item])=>assets.ids.includes(item));
    assert.deepEqual(new Set(assets.ids),new Set([...available.map(([id])=>id),...(assets.archive||[]).flatMap(a=>a[6]?.map(p=>p.itemId)||[a[2]])]));
    const offers=(ids,i)=>ids.includes(i.id)||i.pieces?.some(piece=>ids.includes(piece.itemId));
    const rotatable=dec.items.filter(i=>offers(assets.ids,i));
    await p.check('#photos');
    await count(p,dec.items.filter(i=>i.image||offers(assets.posters,i)).length);
    await p.uncheck('#photos');
    await count(p,37);
    await p.locator('#items .good').last().scrollIntoViewIfNeeded();
    const scrolled=await p.evaluate(()=>window.scrollY);
    assert(scrolled>0);
    await p.locator('#items .good').last().click();
    await p.waitForSelector('#detail:not([hidden])');
    await p.click('#back');
    await p.waitForSelector('#catalog:not([hidden])');
    assert(Math.abs(await p.evaluate(()=>window.scrollY)-scrolled)<3,'未回到清单浏览位置');
    if(rotatable.length) {
      await p.click('#homeLink');
      await p.click('.homepage-shop a[href$="?3d"]');
      await count(p,rotatable.length);
      assert.equal(modelRequests,0);
      if(available.length===models.length){
        assert.equal(rotatable.length,33);
        assert.equal(await p.locator('.tag3d').filter({hasText:'部件'}).count(),10);
        await p.selectOption('#category','武器与副手');
        await count(p,13);
        await p.selectOption('#category','');
        await count(p,33);
      }
      for(const [item] of available){
        const owner=products.find(i=>i.id===item||i.pieces?.some(piece=>piece.itemId===item));
        await p.locator('#catalog a[href$="/'+owner.id+'"]').click();
        await p.waitForSelector('#openModel');
        const picker=p.locator('#piecePicker');
        const request=p.waitForRequest(base+'models/'+item+'.glb');
        if(await picker.count()&&await picker.inputValue()!==String(item)) await picker.selectOption(String(item));
        else await p.click('#openModel');
        await request;
        await p.waitForSelector('canvas');
        const box=p.locator('#model');
        await p.waitForFunction(()=>document.activeElement.tagName==='CANVAS');
        const start=await box.screenshot();
        await p.keyboard.press('ArrowRight');
        assert(!start.equals(await box.screenshot()),'rotation');
        await p.click('[data-scale=".85"]');
        await p.click('[data-restore]');
        await p.click('#openModel');
        assert.equal(await p.locator('canvas').count(),0);
        await p.click('#back');
        await p.waitForSelector('#catalog:not([hidden])');
      }
      console.log('静态 3D 按需加载、旋转、缩放、复位、关闭通过',modelRequests);
      await p.route('**/*.glb',r=>r.abort());
      await p.locator('#items a[href$="/'+rotatable[0].id+'"]').click();
      await p.click('#openModel');
      await p.waitForFunction(()=>document.querySelector('#modelNote')?.textContent.includes('不可用'));
      assert(await p.isVisible('#flat'));
      await p.unroute('**/*.glb');
      await p.click('#openModel');await p.waitForSelector('canvas');
      await p.click('#back');
      await p.waitForSelector('#catalog:not([hidden])');
      assert.equal(await p.locator('canvas').count(),0);
    } else console.log('本机无模型，跳过三维测试');
    await p.route('**/models.json',r=>r.abort());
    await p.reload(); await count(p,37);
    assert.equal(await p.locator('[data-scope="3d"]').count(),0);
    await p.unroute('**/models.json');
    await p.route('**/2026-12.json',r=>r.abort());
    await p.reload();await p.waitForSelector('#load [data-retry]');
    await p.unroute('**/2026-12.json');
    await p.route('https://i.17173cdn.com/**',r=>r.abort());
    await p.click('[data-retry]');
    if(assets.posters.includes(249737)) {
      await p.waitForSelector('#reward .photo[src="/models/249737.jpg"]');
      await p.waitForSelector('#reward .piece-only');
      await p.route('**/models/249737.jpg',r=>r.abort());
      await p.reload();
    }
    await p.waitForSelector('#reward .no-photo');
    await count(p,37);
    await p.click('.cover');
    await p.waitForSelector('#flat .no-photo');
    assert.equal(await p.locator('#flat a[target="_blank"]').count(),0);
    assert.equal(await p.locator('#flat .full').count(),0);
    await p.goto(base+'#shop/2024-07');await p.waitForSelector('#load .empty');
    assert.match(await p.innerText('#load'),/暂未收录/);
    await p.clock.setFixedTime(new Date('2027-01-01T00:01:00+08:00'));
    await p.goto(base+'#home');await p.waitForSelector('#page-home .empty');
    assert.match(await p.innerText('#page-home'),/待更新/);
    assert.equal(await p.locator('.shelf').count(),0);
    assert.deepEqual(errors,[]);
    console.log('模型清单缺失、数据重试、图片失败、缺期与跨年无错标，无 JS 异常或业务写请求');
  } finally { await browser.close() }
}
test().catch(err=>{console.error(err);process.exitCode=1});
