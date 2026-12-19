// Chrome on a loopback preview. --fixtures-only exercises blocking even if
// every current model is eventually fixed. It never alters the resource pack.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]||55756);
assert(Number.isInteger(port)&&port>0&&port<65536);
const origin='http://127.0.0.1:'+port;
const shop=origin+'/trading-post/';
const winter=shop+'#shop/2026-12/249745';
const ready='#wardrobe[data-state=ready] .wr-model canvas';
const items=[
  ['2024-08',210865],['2024-08',210869],['2024-09',210867],['2024-12',190095],
  ['2025-06',238950],['2025-06',238947],['2025-06',238418],['2025-06',238438],
  ['2025-11',241644],['2026-02',258793],['2026-02',221832],
  ['2026-08',271594],['2026-08',271450],['2026-08',271603]
];
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:1366,height:860},reducedMotion:'reduce'});
    const errors=[],events=[],wardrobePaths=new Set();
    await p.exposeFunction('__wbTrackTestSink',row=>events.push(row));
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>errors.push(e.message));
    const media='?v=47d177ff23f6';
    p.on('request',r=>{
      const {origin:host,pathname,search}=new URL(r.url());
      if(host!==origin||!pathname.startsWith('/trading-post/'))return;
      if(/\.(js|css)$/.test(pathname)){
        if(search!=='?v=20261216.240')errors.push('Unversioned script or style '+pathname+search);
      }else if(pathname.startsWith('/trading-post/wardrobe/')){
        if(search!==media)errors.push('Incorrect wardrobe version '+pathname+search);
        wardrobePaths.add(pathname.slice('/trading-post/wardrobe/'.length));
      }
    });
    const indexUrl=shop+'wardrobe/index.json'+media;
    const index=await (await p.request.get(indexUrl)).json();
    assert.equal(index.characters.length,52);
    let fixture=null;
    await p.route('**/*',async r=>{
      const u=r.request().url();
      if(new URL(u).origin!==origin)return r.abort();
      if(u===origin+'/api/track') {
        errors.push('预览不应联网报数');
        return r.fulfill({status:204});
      }
      if(fixture&&u===indexUrl) return r.fulfill({json:fixture});
      return r.continue();
    });
    await p.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}});
    });
    const open=async link=>{
      await p.goto(link,{waitUntil:'domcontentloaded'});
      if(!link.includes('?look=')) await p.click('#tryOn');
      await p.waitForSelector(ready);
    };
    const wait=async body=>{
      await p.waitForSelector(ready);
      if(body)assert.equal(await p.getAttribute(ready,'data-character'),body);
    };
    const close=async()=>{await p.click('[data-exit]');await p.waitForSelector('#wardrobe',{state:'detached'})};
    const race=async(id,body)=>{await p.selectOption('#wr-race',String(id));await wait(body)};
    const count=name=>events.filter(e=>e.event===name).length;
    const bounds=async()=>assert(await p.evaluate(()=>['#wardrobe','.wr-side','.wr-panel','.wr-person'].every(s=>{
      const el=document.querySelector(s);return el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1;
    })));
    if(!process.argv.includes('--fixtures-only')){
      for(const [month,id] of items) {
        const o=index.offers.find(o=>o.id===id);
        assert(o,'Missing trial '+id);
        await open(shop+'#shop/'+month+'/'+id);
        const actual=await p.evaluate(()=>({
          body:document.querySelector('.wr-model canvas').dataset.character,
          worn:document.querySelector('.wr-model canvas').dataset.equipment.split(',').map(Number),
          races:[...document.querySelector('#wr-race').options].map(o=>[+o.value,o.disabled]),
          disabled:[...document.querySelectorAll('[data-sex]')].map(b=>b.disabled)
        }));
        const slots=[...new Set(o.items.map(i=>index.items[i].slot))];
        const allowed=index.characters.filter(c=>(!o.bodies||o.bodies.includes(c.id))&&!(slots.length===1&&c.hiddenSlots.includes(slots[0])));
        const body=allowed.find(b=>b.id===actual.body);
        assert(body,id+' default body');
        for(const [raceId,disabled] of actual.races) assert.equal(disabled,!allowed.some(c=>c.raceId===raceId),id+' race '+raceId);
        for(const sex of [0,1])assert.equal(actual.disabled[sex],!allowed.some(c=>c.raceId===body.raceId&&c.sex===sex));
        const equipped=(c,worn)=>{
          for(const slot of slots)if(!c.hiddenSlots?.includes(slot))assert(worn.includes(o.items.find(i=>index.items[i].slot===slot)),id+' '+c.id+' '+slot);
        };
        equipped(body,actual.worn);
        const target=id===190095?'31-1':body.id==='10-1'?'1-0':'10-1';
        const next=allowed.find(c=>c.id===target);
        if(next) {
          await race(next.raceId);
          await p.click('[data-sex="'+next.sex+'"]');await wait(next.id);
          equipped(next,(await p.getAttribute(ready,'data-equipment')).split(',').map(Number));
          if(id===190095){
            assert(await p.isDisabled('[data-sex="0"]'));
            assert.match(await p.innerText('#wr-fit-note'),/脚部/);
          }
        }
        console.log(id,o.name,allowed.length,'bodies, rendered on',body.id,next?.id||'');
        await close();
      }
      await p.goto('about:blank');
      events.length=0;
    }
    // Independently cover explicit body limits, missing meshes, offer-only
    // limits, a previous character falling outside the set and no usable body.
    fixture=structuredClone(index);
    const all=index.characters.map(c=>c.id);
    const offer=fixture.offers.find(o=>o.id===249745);
    fixture.items[249737].bodies=all.filter(id=>!['31-0','35-0','35-1'].includes(id));
    delete fixture.characters.find(c=>c.id==='10-1').equipment[249742];
    offer.bodies=all.filter(id=>id!=='2-0');
    await open(winter);
    await wait('1-0');
    await bounds();
    assert.equal(count('shop_body'),0);
    assert(await p.locator('#wr-race option[value="35"]').evaluate(o=>o.disabled));
    assert.match(await p.textContent('#wr-race option[value="35"]'),/暂不可/);
    assert.match(await p.textContent('#wr-race option[value="31"]'),/仅体型 2/);
    await race(31,'31-1');
    assert(await p.isDisabled('[data-sex="0"]'));
    assert.match(await p.innerText('#wr-fit-note'),/体型 1.*头部/);
    await p.hover('[data-sex="0"]');
    assert(await p.locator('[data-sex="0"]').evaluate(el=>getComputedStyle(el).cursor==='not-allowed'));
    await p.click('[data-sex="1"]');
    await p.locator('#wr-race').evaluate(el=>{el.value='35';el.dispatchEvent(new Event('change'))});
    assert.equal(await p.inputValue('#wr-race'),'31');
    await wait('31-1');
    await race(10,'10-0');
    assert(await p.isDisabled('[data-sex="1"]'));
    await race(2,'2-1');
    assert(await p.isDisabled('[data-sex="0"]'));
    await race(37,'37-1');
    assert.match(await p.innerText('.wr-rule'),/机械四肢/);
    assert.equal(count('shop_body'),4);
    await p.setViewportSize({width:390,height:844});
    await race(31,'31-1');
    await bounds();
    await p.click('[data-pane="3"]');
    await p.fill('.wr-save input','单体型试穿');
    await p.click('.wr-save button');
    await p.click('[data-share=game]');
    const game=await p.evaluate(()=>window.copied);
    await p.click('[data-share=link]');
    const link=await p.evaluate(()=>window.copied);
    const code=link.split('?look=')[1];
    const parts=JSON.parse(Buffer.from(code.slice(4),'base64url'));
    parts[0]='35-0';
    const invalid='WB1.'+Buffer.from(JSON.stringify(parts)).toString('base64url');
    await p.fill('[data-input]',invalid);
    await p.click('[data-inspect]');
    assert.match(await p.innerText('.wr-import-note'),/狐人/);
    assert(await p.isHidden('[data-apply]'));
    await p.fill('[data-input]',game);await p.click('[data-inspect]');
    await p.click('[data-pane="0"]');
    await p.selectOption('[data-slot=头部]','');await wait('31-1');
    assert(!await p.locator('#wr-race option[value="35"]').evaluate(o=>o.disabled));
    await race(35,'35-1');
    await p.selectOption('[data-slot=头部]','249737');await wait('35-1');
    assert.equal(await p.inputValue('[data-slot=头部]'),'');
    await p.click('[data-pane="3"]');
    await p.click('[data-apply]');
    assert.match(await p.innerText('.wr-import-note'),/狐人/);
    await p.click('[data-inspect]');
    assert(await p.isHidden('[data-apply]'));
    assert.equal(count('shop_import'),0);
    await p.click('.wr-collection button:text-is("穿上")');await wait('31-1');
    await p.click('[data-clear-look]');await wait('31-1');
    await race(35,'35-1');
    await p.click('[data-restore-look]');await wait('1-1');
    await bounds();
    await close();
    await open(link);await wait('31-1');await close();
    assert.equal(count('shop_receive'),1);
    await open(winter+'?look='+invalid);
    assert.match(await p.innerText('.wr-message'),/狐人/);
    await close();
    assert.equal(count('shop_receive'),1);
    assert.equal(count('shop_body'),7);
    for(const e of events.filter(e=>e.event==='shop_body'))assert.deepEqual(e.props,{});
    offer.bodies=[];
    await p.click('#tryOn');
    await p.waitForSelector('#wardrobe[data-state=error]');
    assert.match(await p.innerText('.wr-error p'),/暂无可试穿/);
    offer.bodies=all;
    await p.click('[data-retry-view]');await wait();
    await race(37,'37-1');
    await close();
    await open(shop+'#shop/2026-12/274051');
    assert.equal(await p.inputValue('#wr-race'),'1');
    assert(await p.locator('#wr-race option[value="37"]').evaluate(o=>o.disabled));
    assert.match(await p.innerText('#wr-fit-note'),/机械侏儒/);
    await p.selectOption('[data-slot=头部]','249737');await wait();
    await race(37,'37-1');
    assert.match(await p.innerText('.wr-rule'),/机械四肢/);
    assert.equal(await p.inputValue('[data-slot=脚部]'),'274051');
    const changes=count('shop_body');
    await p.locator('#wr-race').evaluate(el=>{
      for(const id of [10,3,31]) {el.value=id;el.dispatchEvent(new Event('change'))}
    });
    await wait('31-1');
    await p.route(url=>url.pathname==='/trading-post/wardrobe/assets/custom/6-1.glb',r=>r.fulfill({status:503}),{times:1});
    await p.selectOption('#wr-race','6');
    await p.waitForSelector('#wardrobe[data-state=error]');
    assert.equal(count('shop_body'),changes+1,'only the last successful switch counts');
    await p.click('[data-retry-view]');await wait('6-1');
    for(const path of ['index.json','effects/index.json','assets/custom/6-1.json','assets/custom/6-1.glb','motion/6-1.bin']){
      assert(wardrobePaths.has(path),'Missing versioned request '+path);
    }
    assert.deepEqual(errors,[]);
    console.log('Versioned wardrobe files',wardrobePaths.size);
    console.log('Body limits, missing gear, switching, saves, imports, shared links, analytics, retry and layout OK');
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
