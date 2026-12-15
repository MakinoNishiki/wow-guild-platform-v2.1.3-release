// Requires the loopback REQ-231 preview. Only talks to local fixtures.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {target}=require('./clothes.cjs');
const dir=path.join(path.dirname(target),'public');
const index=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'));
const base='http://127.0.0.1:'+(Number(process.argv[2])||55741)+'/';

function assets() {
  const {items,characters,offers}=index;
  assert.equal(offers.length,20);
  assert.equal(new Set(offers.flatMap(o=>o.items)).size,46);
  assert.equal(new Set(characters.map(c=>c.id)).size,52);
  assert.equal(new Set(characters.map(c=>c.raceId)).size,26);
  const files=new Set();
  let passed=0, hidden=0;
  function check(name) {
    if(files.has(name)) return;
    assert(/^[0-9a-z.-]+$/.test(name)&&!name.includes('..'));
    const b=fs.readFileSync(path.join(dir,name));
    files.add(name);
    if(name.endsWith('.webp')) return assert.equal(b.toString('ascii',8,12),'WEBP');
    assert.equal(b.toString('ascii',0,4),'glTF');
    assert.equal(b.readUInt32LE(8),b.length);
    const doc=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    for(const p of doc.meshes[0].primitives) {
      assert(doc.accessors[p.indices].count>0&&doc.accessors[p.indices].count%3===0);
      assert(doc.images[doc.materials[p.material].pbrMetallicRoughness.baseColorTexture.index]);
    }
    return doc.materials.length;
  }
  for(const c of characters) {
    assert(characters.some(other=>other.raceId===c.raceId&&other.sex===1-c.sex));
    assert.equal(check(c.mesh),c.sections.length);
    assert(c.sections.some(s=>s.geo===c.bodyGeo&&s.type===1&&s.base));
    for(const item of Object.values(items)) {
      const row=c.equipment[item.id];
      if(c.raceId===37&&['脚部','手部'].includes(item.slot)) {
        assert(!row&&c.hiddenSlots.includes(item.slot)); hidden++;continue;
      }
      assert(row&&(row.layers.length||row.mesh||row.cape),c.id+' '+item.name);
      if(row.mesh) check(row.mesh);
      if(row.cape) {
        check(row.cape);
        assert(c.sections.some(s=>s.type===2&&row.shapes.includes(s.geo)));
      }
      for(const {file,rect:[x,y,w,h]} of row.layers) {
        check(file);assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1);
      }
      if(!item.base) passed++;
    }
    assert.notDeepEqual(c.equipment[262856].layers,c.equipment[262861].layers);
  }
  assert.equal(passed+hidden,52*46);
  console.log('26 个种族，52 个体型，'+passed+' 个穿戴组合有资源，'+hidden+' 个按机械四肢限制保留选择，'+files.size+' 个文件校验通过');
}

async function main() {
  assets();
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  const p=await browser.newPage({viewport:{width:1366,height:768},timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));
  let loads=0;
  await p.route('**/*',r=>{
    const url=r.request().url();
    if(r.request().method()!=='GET') errors.push(r.request().method());
    if(new URL(url).pathname.endsWith('.glb')) loads++;
    if(url.startsWith('https:')) return r.abort();
    return r.continue();
  });
  const ready=()=>p.waitForSelector('#wardrobe[data-state=ready] .wr-model canvas');
  const canvas=p.locator('.wr-model canvas');
  const equipped=async()=>{await ready();return (await canvas.getAttribute('data-equipment')).split(',').map(Number)};
  async function noOverflow() {
    assert(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#wardrobe,.wr-panel,.wr-stage')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  }
  const change=async (sl,id)=>{await p.selectOption('[data-slot="'+sl+'"]',String(id));await ready()};
  const exit=async()=>{await p.keyboard.press('Escape');await p.waitForSelector('#wardrobe',{state:'detached'});assert.equal(await p.locator('canvas').count(),0)};
  try {
    await p.goto(base+'#shop/2026-12');
    await p.click('[data-scope=try]');
    assert.equal(await p.locator('#items .good').count(),32);
    await p.locator('#items a[href$="/262856"]').click();
    await p.waitForSelector('#tryOn');
    assert.equal(loads,0);
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    const isIndex=url=>url.pathname==='/wardrobe/index.json';
    await p.route(isIndex,async r=>{await gate;await r.continue()},{times:1});
    await p.click('#tryOn');await p.waitForSelector('.wr-busy:visible');release();
    assert((await equipped()).includes(262856));
    await noOverflow();
    const back=p.locator('[data-view=back]');
    await back.hover();
    assert(await back.evaluate(el=>el.matches(':hover')));
    await p.mouse.down();
    assert(await back.evaluate(el=>el.matches(':active')&&getComputedStyle(el).transform!=='none'));
    await p.mouse.up();await p.click('[data-view=reset]');
    await p.keyboard.press('Tab');
    assert(await p.evaluate(()=>document.activeElement.matches(':focus-visible')));
    const before=await canvas.screenshot();
    await change('胸部',262861);
    assert.notDeepEqual(await canvas.screenshot(),before);
    await change('腿部',262825);await change('腰部',262843);await change('脚部',274056);
    await change('头部',279434);
    const outfit=await equipped();
    assert.deepEqual(outfit.slice().sort(),[262825,262843,262861,274056,279434]);
    for(const op of ['back','front','in','out','closeup','reset']) {
      const prev=await canvas.screenshot();
      await p.click('[data-view="'+op+'"]');assert.notDeepEqual(await canvas.screenshot(),prev);
    }
    await canvas.focus();
    const prev=await canvas.screenshot();
    await p.keyboard.press('ArrowLeft');assert.notDeepEqual(await canvas.screenshot(),prev);
    await p.keyboard.press('Home');
    await p.selectOption('#wr-race','37');await ready();
    assert(!(await equipped()).includes(274056));
    assert.match(await p.innerText('.wr-rule'),/保留/);
    await p.selectOption('#wr-race','10');await ready();
    assert.deepEqual(await equipped(),outfit);
    await p.click('[data-clear-look]');
    assert.deepEqual((await equipped()).sort(),Object.values(index.defaults).sort());
    assert(await p.isDisabled('[data-clear-look]'));
    await p.click('[data-restore-look]');assert((await equipped()).includes(262856));
    await exit();
    assert.equal(await p.evaluate(()=>document.activeElement.id),'tryOn');
    await p.click('#back');
    await p.waitForSelector('#catalog:not([hidden])');
    assert.equal(await p.locator('#items .good').count(),32);
    console.log('独立筛选、延迟加载、换色、五件混搭、旋转缩放、键盘、机械四肢、还原、清空、退出、焦点与筛选保持通过');
    await p.click('.cover');await p.click('#tryOn');
    assert.equal((await equipped()).length,8);
    await change('肩部',249862);
    assert((await equipped()).includes(249862)&&!(await equipped()).includes(249738));
    for(const c of index.characters) {
      await p.selectOption('#wr-race',String(c.raceId));
      await p.click('[data-sex="'+c.sex+'"]');
      await ready();
      assert.equal(await canvas.getAttribute('data-character'),c.id);
      assert((await equipped()).includes(249862));
      assert.equal((await equipped()).length,8-c.hiddenSlots.length);
    }
    console.log('本月奖励两款肩饰互换、52 个角色依次加载并保留搭配通过');
    await p.selectOption('#wr-race','1');
    for(const o of index.offers.filter(x=>x.items.length>1)) {
      await p.selectOption('#wr-set',String(o.id));
      const ids=new Set(o.items.map(id=>index.items[id].slot));
      assert.equal((await equipped()).filter(x=>o.items.includes(x)).length,ids.size);
    }
    for(const {slot,id,base:basic} of Object.values(index.items)) {
      if(basic) continue;
      await change(slot,id);
      assert((await equipped()).includes(id));
    }
    await p.evaluate(()=>{
      const el=document.querySelector('#wr-race');
      for(const id of [10,6,4,27,75,36,2]) {el.value=id;el.dispatchEvent(new Event('change'))}
    });
    await ready();assert.equal(await canvas.getAttribute('data-character'),'2-1');
    await exit();
    console.log('5 套与 46 件逐项试穿、快速连切通过');
    await p.setViewportSize({width:390,height:844});
    await p.goto(base+'#shop/2026-12/279429?try');
    await ready();await noOverflow();
    await p.click('[data-sex="0"]');await change('脚部',274051);
    await p.click('[data-exit]');await p.waitForSelector('#wardrobe',{state:'detached'});
    await p.route(isIndex,r=>r.fulfill({json:{characters:[]}}),{times:1});
    await p.click('#tryOn');await p.waitForSelector('.wr-error:visible');
    await p.click('[data-retry-view]');await ready();
    await p.selectOption('#wr-race','75');await ready();
    await p.locator('.wr-head span').evaluate(el=>{el.textContent='超长商品名'.repeat(35)});
    await noOverflow();await exit();
    const isMesh=url=>url.pathname.startsWith('/wardrobe/assets/')&&url.pathname.endsWith('.glb');
    await p.route(isMesh,r=>r.abort());
    await p.click('#tryOn');await p.waitForSelector('.wr-error:visible');
    await p.unroute(isMesh);await p.click('[data-retry-view]');
    await ready();await noOverflow();
    await p.goto(base+'#home');await p.waitForSelector('#wardrobe',{state:'detached'});
    assert.equal(await p.locator('canvas').count(),0);
    assert.deepEqual(errors,[]);
    console.log('按下与焦点、窄屏、深链、长文本、空清单、加载中、资源失败重试与路由切换释放通过，无业务写请求及未捕获错误');
  } finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
