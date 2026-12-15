'use strict';
// Only run against a loopback preview with the expanded resource set.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=process.argv[2]||'55756';
assert(/^\d+$/.test(port)&&+port>0&&+port<=65535);
const origin='http://127.0.0.1:'+port;
const shop=origin+'/trading-post/#shop/';
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1366,height:890},timezoneId:'Asia/Shanghai'});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))errors.push(r.url())});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{}});
      for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
        const proto=WebGL2RenderingContext.prototype,draw=proto[name];
        proto[name]=function(...args){this.canvas.frames=(this.canvas.frames||0)+1;return draw.apply(this,args)};
      }
    });
    const waitDraw=async(sel)=>page.waitForFunction(s=>{
      const c=document.querySelector(s);return c?.frames>0&&c.offsetWidth&&c.offsetHeight;
    },sel);
    const ready='#wardrobe[open][data-state="ready"] .wr-model canvas';
    await page.goto(shop+'2025-03',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#items .good');
    const months=await page.locator('#month option').evaluateAll(opts=>opts.map(o=>o.value));
    assert.equal(months.length,29);
    const index=await (await page.request.get(origin+'/trading-post/models.json')).json();
    const partial=new Set(index.restricted);
    assert.equal(partial.size,76);
    const counts={items:0,art:0,models:0,tryOn:0,partial:0,clips:0,mounts:0};
    for(const month of months){
      await page.selectOption('#month',month);
      await page.waitForFunction(m=>document.querySelector('#items .good')?.hash.startsWith('#shop/'+m+'/'),month);
      while(await page.locator('#more').count())await page.click('#more');
      const rows=await page.locator('#items .good').evaluateAll(cards=>cards.map(card=>({
        // Check local catalog coverage. Official images can be offline.
        art:!!card.querySelector('.photo,.no-photo'),
        models:!!card.querySelector('.tag3d:not(.try-tag)'),
        id:Number(card.hash.split('/').pop()),
        tryOn:!!card.querySelector('.try-tag'),
        partial:card.querySelector('.try-tag')?.innerText==='部分体型可试穿',
        clips:!!card.querySelector('video'),
        mounts:card.querySelector('small').innerText.includes('坐骑')
      })));
      assert(rows.every(r=>!r.mounts||r.models),month+' 有坐骑缺失模型');
      for(const row of rows)assert.equal(row.partial,partial.has(row.id),month+' 部分体型标记 '+row.id);
      counts.items+=rows.length;
      for(const k of ['art','models','tryOn','partial','clips','mounts'])counts[k]+=rows.filter(r=>r[k]).length;
    }
    assert.deepEqual(counts,{items:1713,art:1713,models:1699,tryOn:1446,partial:96,clips:669,mounts:151});
    console.log(counts);
    async function open(month,id){
      await page.goto(shop+month,{waitUntil:'domcontentloaded'});
      const sel='#items .good[href="#shop/'+month+'/'+id+'"]';
      await page.waitForSelector(sel);
      await page.click(sel);
      await page.waitForSelector('#detail:not([hidden]) h1');
      console.log(await page.innerText('#detail h1'));
    }
    for(const [month,id] of [['2025-04',235556],['2025-03',235650],['2025-03',235646]]){
      await open(month,id);
      await page.click('#openModel');
      await waitDraw('#model canvas');
      await page.click('#modelTools [data-restore]');
      assert.equal(await page.locator('#tryOn').count(),0);
      await page.click('#back');
    }
    for (const [month,id,gear] of [['2025-04',213084,[212702,212703,212986,212704]],['2025-04',212940,[212716,212712]],['2025-03',234602,[234602]],['2025-03',235401,[235401]]]){
      await open(month,id);
      await page.click('#tryOn');
      await waitDraw(ready);
      for(const [race,sex] of [[1,0],[10,1]]){
        await page.selectOption('#wr-race',String(race));
        await waitDraw(ready);
        await page.click('#wardrobe [data-sex="'+sex+'"]');
        await page.waitForFunction(([sel,body])=>document.querySelector(sel)?.dataset.character===body,[ready,race+'-'+sex]);
        const worn=await page.locator(ready).evaluate(c=>c.dataset.equipment.split(',').map(Number));
        assert(gear.every(i=>worn.includes(i)),id+' '+worn);
      }
      if(id===234602)await page.click('#wardrobe [data-view="back"]');
      await page.click('#wardrobe [data-exit]');
      await page.click('#back');
    }
    const card='#items .good[href="#shop/2025-03/235401"]';
    await page.locator(card).hover();
    await page.waitForFunction(s=>{const v=document.querySelector(s+' video');return v?.videoWidth>0&&!v.paused&&v.currentTime>.18},card);
    await page.waitForFunction(()=>document.querySelector('#items a[href="#shop/2025-03/212523"] img.photo')?.naturalWidth>0);
    assert.equal(await page.locator('#items .good .photo').count(),36);
    assert.equal(await page.locator('#items .good .try-tag').count(),29);
    await page.click('#items .good[href="#shop/2025-03/234602"]');
    await page.click('#tryOn');
    await waitDraw(ready);
    const pieces=['234602'];
    for(const slot of ['腕部','战袍','衬衣']){
      const select=page.locator('.wr-slots select[data-slot="'+slot+'"]');
      const id=await select.evaluate(el=>el.options[1].value);
      await select.selectOption(id);
      await waitDraw(ready);
      pieces.push(id);
    }
    await page.click('[data-pane="3"]');
    await page.fill('.wr-save input','蝶翼新款');
    await page.click('form.wr-save button');
    await page.click('[data-share=link]');
    const link=await page.locator('.wr-output textarea').inputValue();
    assert(link.startsWith(shop+'2025-03/234602?look='));
    await page.goto('about:blank');
    await page.goto(link,{waitUntil:'domcontentloaded'});
    await waitDraw(ready);
    const worn=await page.locator(ready).getAttribute('data-equipment');
    assert(pieces.every(id=>worn.split(',').includes(id)));
    await page.click('[data-pane="3"]');
    assert.match(await page.innerText('.wr-collection'),/蝶翼新款/);
    await page.click('[data-share=game]');
    await page.fill('[data-input]',await page.locator('.wr-output textarea').inputValue());
    await page.click('[data-inspect]');
    await page.click('[data-apply]');
    await waitDraw(ready);
    assert.equal(await page.locator(ready).getAttribute('data-equipment'),worn);
    assert.deepEqual(errors,[]);
    console.log('3 mounts, 4 fittings across 2 races/bodies, clip playback and toy preview OK');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
