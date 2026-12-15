// Chrome, isolated browser profiles, no live account or clipboard access.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const base='http://127.0.0.1:'+(Number(process.argv[2])||55741)+'/';
const url=base+'#shop/2026-12/249745?try';
const wait=p=>p.waitForSelector('#wardrobe[data-state=ready]');
async function main() {
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  async function page(width=1366,height=768) {
    const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      if(r.request().method()!=='GET') errors.push(r.request().method());
      return r.request().url().startsWith('https:')?r.abort():r.continue();
    });
    await p.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>window.copied=v}});
      // Observe actual WebGL draws separately from the browser's screenshot queue.
      const gl=WebGL2RenderingContext.prototype;
      for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const draw=gl[name];
        gl[name]=function(...args){
          this.canvas.testDraws=(this.canvas.testDraws||0)+1;
          return draw.apply(this,args);
        };
      }
    });
    return p;
  }
  const p=await page(), ready=()=>wait(p);
  const click=async s=>{await p.click(s);await ready()};
  const open=i=>click('[data-pane="'+i+'"]');
  const pick=async (s,v)=>{await p.selectOption(s,String(v));await ready()};
  const hand=(slot,id)=>pick('[data-slot='+slot+']',id);
  const snap=async()=>require('node:crypto').createHash('sha256').update(await p.locator('.wr-model canvas').screenshot()).digest('hex');
  const copy=async(t,pg=p)=>{
    await pg.click('[data-share='+t+']');
    return pg.evaluate(()=>window.copied);
  };
  const signature=pg=>pg.locator('.wr-model canvas').evaluate(c=>({...c.dataset,light:c.closest('.wr-stage').dataset.light}));
  try {
    await p.goto(url);await ready();
    assert.equal(await p.innerText('[data-play]'),'播放');
    const ext=await (await p.request.get(base+'wardrobe/effects/index.json')).json();
    const archive=ext.hands.filter(h=>h.archive);
    assert.equal(ext.hands.length-archive.length,13);
    assert.equal(archive.length,183);
    assert.equal(new Set(ext.hands.map(h=>h.id)).size,ext.hands.length);
    const wearable=await p.evaluate(()=>Object.fromEntries(['主手','副手'].map(slot=>[slot,
      Array.from(document.querySelector('[data-slot="'+slot+'"]').options,o=>Number(o.value))])));
    for(const h of ext.hands) {
      const slot=[14,23].includes(h.inv)?'副手':'主手';
      assert.equal(wearable.主手.includes(h.id),slot==='主手');
      assert.equal(wearable.副手.includes(h.id),slot==='副手'||h.inv===13);
      if(slot==='副手'&&await p.inputValue('[data-slot=主手]')) await hand('主手','');
      await hand(slot,h.id);
      const current=await signature(p);
      assert(current.equipment.split(',').includes(String(h.id)),h.name);
      const pos=slot==='主手'?0:current.handPoints.split(',').length-1;
      assert.equal(+current.handPoints.split(',')[pos],h.inv===14?0:[15,23].includes(h.inv)?2:1,h.name);
      assert.equal(await p.isDisabled('[data-slot=副手]'),[15,17].includes(h.inv)||['枪械','弩'].includes(h.type));
    }
    await hand('主手',229816);await hand('副手','');
    const unshielded=await snap();
    await hand('副手',251972);
    assert.equal((await signature(p)).handPoints,'1,0');
    assert.notEqual(await snap(),unshielded);
    await click('[data-stow]');assert.equal((await signature(p)).handPoints,'32,28');
    await click('[data-stow]');
    await hand('主手',251964);
    assert.equal(await p.inputValue('[data-slot=副手]'),'');
    assert(await p.isDisabled('[data-slot=副手]'));
    await hand('主手',248733);await hand('副手',282273);
    const drawn=await snap();
    await click('[data-stow]');assert.notDeepEqual(await snap(),drawn);await click('[data-stow]');
    await hand('主手',248830);assert.equal(await p.inputValue('[data-slot=副手]'),'');
    await hand('主手',248733);await hand('副手',282273);
    console.log('本期 13 件与往期 183 件逐件试穿，主副手、盾牌手持与收背、枪械与魔杖互斥差异通过');
    await pick('#wr-race',10);await click('[data-sex="1"]');
    const outfit=(await signature(p)).equipment;
    await open(1);
    const initial=await signature(p),before=await snap();
    await click('[data-field]:has(label:text-is("发型")) [data-dir="1"]');
    assert.notDeepEqual(await snap(),before);
    await click('.wr-swatches button:nth-child(3)');
    assert.notEqual((await signature(p)).custom,initial.custom);
    await open(0);
    assert.equal((await signature(p)).equipment,outfit);
    const fxImage=await snap();
    await click('.wr-end [data-fx]');assert.notDeepEqual(await snap(),fxImage);
    await click('.wr-end [data-fx]');
    await open(2);
    assert.equal(await p.locator('[data-action]').count(),6);
    for(const action of ['walk','run','wave','cheer','dance','stand']){
      await click('[data-action='+action+']');
      const a=await snap();
      await p.waitForTimeout(160);assert.notDeepEqual(await snap(),a);
      await click('[data-freeze]');
      assert.equal((await signature(p)).pose,action);
      assert.equal(await p.innerText('[data-play]'),'播放');
      // Drain queued SwiftShader frames before comparing the paused canvas.
      await p.locator('.wr-model canvas').evaluate(canvas=>{
        canvas.getContext('webgl2').finish();
        return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      });
      const t=await p.inputValue('.wr-time input');
      const pixels=async()=>require('playwright-core/lib/utilsBundle').PNG.sync.read(await p.locator('.wr-model canvas').screenshot()).data;
      const draws=()=>p.locator('.wr-model canvas').evaluate(canvas=>canvas.testDraws);
      const drawCount=await draws();
      assert(drawCount>0);
      const difference=(a,b)=>{
        assert.equal(a.length,b.length);
        let changed=0;
        for(let i=0;i<a.length;i+=4) if(a.readUInt32LE(i)!==b.readUInt32LE(i))changed++;
        return changed;
      };
      // Wait for two consecutive compositor frames to settle before the timed assertion.
      let b=await pixels();
      for(let i=0;i<5;i++){
        const next=await pixels(),stable=difference(next,b)<b.length/4*0.0002;
        b=next;
        if(stable) break;
      }
      await p.waitForTimeout(180);
      assert.equal(await p.inputValue('.wr-time input'),t);
      const frozen=await pixels();
      assert.equal(b.length,frozen.length);
      // Ignore isolated compositor rounding differences on the translucent backdrop.
      assert.equal(await draws(),drawCount,action+' still rendering while paused');
      const changed=difference(b,frozen);
      assert(changed<b.length/4*0.0002,action+' paused, pixels changed: '+changed);
    }
    await click('[data-light=night]');
    await p.locator('.wr-time input').fill('0.35');
    const download=p.waitForEvent('download');
    await p.click('[data-photo]');
    const file=fs.readFileSync(await (await download).path());
    assert.equal(file.toString('ascii',1,4),'PNG');assert(file.length>10000);
    console.log('外貌和色板切换、临时藏帽和恢复十件穿搭、光效开关、六动作播放/暂停、定格和照片下载通过');
    await open(3);
    await open(0);await hand('主手',229816);await hand('副手',251972);await open(3);
    const original=await signature(p),code=await copy('code'),link=await copy('link');
    assert.equal(original.handPoints,'1,0');
    assert(code.startsWith('WB1.'));assert(link.includes('?look='+code));
    await p.fill('.wr-save input','冬日 · 搭配测试');await p.click('.wr-save button');
    assert.match(await p.innerText('.wr-collection'),/冬日/);
    await p.reload();await ready();await open(3);
    await p.getByRole('button',{name:'穿上',exact:true}).click();await ready();
    assert.deepEqual(await signature(p),original);
    await open(3);assert.equal(await copy('code'),code);
    await open(0);await click('[data-clear-look]');await open(3);
    await p.click('.wr-collection button:text-is("更新")');await p.click('.wr-collection button:text-is("确认更新")');
    await p.reload();await ready();await open(3);
    await p.click('.wr-collection button:text-is("穿上")');await ready();
    assert.equal((await signature(p)).equipment.split(',').length,2);
    await open(3);
    await p.click('.wr-collection button:text-is("删除")');await p.click('.wr-collection button:text-is("取消")');
    await p.click('.wr-collection button:text-is("删除")');await p.click('.wr-collection button:text-is("确认删除")');
    assert.equal(await p.locator('.wr-collection button').count(),0);
    await p.fill('[data-input]',code);await click('[data-inspect]');await click('[data-apply]');
    assert.deepEqual(await signature(p),original);
    const q=await page(390,844);
    await q.goto(link);await wait(q);assert.deepEqual(await signature(q),original);
    await q.click('[data-pane="3"]');assert.equal(await copy('code',q),code);
    assert.equal(await q.locator('.wr-collection button').count(),0);
    assert(await q.evaluate(()=>[...document.querySelectorAll('#wardrobe,.wr-panel,.wr-side')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    await q.fill('[data-input]','WB1.invalid');await q.click('[data-inspect]');
    assert(!await q.isVisible('[data-apply]'));assert.deepEqual(await signature(q),original);
    await q.goto(url.split('?')[0]+'?look=WB1.invalid');await wait(q);
    assert.match(await q.innerText('.wr-message'),/原商品/);
    await q.keyboard.press('Escape');await q.waitForSelector('#wardrobe',{state:'detached'});
    // An old month can be the origin of the link, not just a choice in a new look.
    const old=base+'#shop/2025-12/251972';
    await q.goto(old+'?try');await wait(q);
    assert.equal(await q.inputValue('[data-slot=主手]'),'');
    assert.equal(await q.inputValue('[data-slot=副手]'),'251972');
    assert.equal((await signature(q)).handPoints,'0');
    await q.click('[data-pane="3"]');
    const shieldLink=await copy('link',q);
    assert(shieldLink.startsWith(old+'?look=WB1.'));
    await q.goto(shieldLink);await wait(q);
    assert.equal((await signature(q)).handPoints,'0');
    await q.click('[data-pane="3"]');
    assert.match(await copy('game',q),/,298455,0$/);
    // Reject edited WB1 payloads that force a shield alongside a two-hand look.
    const malformed=JSON.parse(Buffer.from(code.slice(4),'base64url'));
    malformed[1][8]=251964;
    await q.fill('[data-input]','WB1.'+Buffer.from(JSON.stringify(malformed)).toString('base64url'));
    await q.click('[data-inspect]');
    assert.match(await q.innerText('.wr-import-note'),/双手/);
    assert(!await q.isVisible('[data-apply]'));
    assert.equal((await signature(q)).handPoints,'0');
    await q.keyboard.press('Escape');await q.waitForSelector('#wardrobe',{state:'detached'});
    for(const [race,key,straight] of [[2,24,439],[36,353,3427]]) {
      await pick('#wr-race',race);await click('[data-sex="0"]');await open(1);
      assert.equal(await p.locator('[data-posture]').count(),2);
      await click('[data-posture]:text-is("驼背")');
      const bent=await snap();
      await click('[data-posture]:text-is("直背")');
      assert.equal((await signature(p)).upright,'true');
      assert.equal(JSON.parse((await signature(p)).custom)[key],straight);
      assert.notEqual(await snap(),bent);
      await click('[data-sex="1"]');assert.equal(await p.locator('[data-posture]').count(),0);
      await click('[data-sex="0"]');assert.equal((await signature(p)).upright,'true');
      await open(2);await click('[data-action=run]');await click('[data-freeze]');await open(3);
      const saved=await signature(p),game=await copy('game'),shared=await copy('link');
      const row='.wr-collection>div:first-child button:text-is("穿上")';
      await p.fill('.wr-save input','站姿 '+race);await p.click('.wr-save button');
      await open(1);await click('[data-defaults]');await open(3);
      assert.equal((await signature(p)).upright,'false');assert.equal(await copy('game'),game);
      await p.click(row);await ready();assert.deepEqual(await signature(p),saved);
      await q.goto(shared);await wait(q);assert.deepEqual(await signature(q),saved);
      await q.keyboard.press('Escape');await q.waitForSelector('#wardrobe',{state:'detached'});
    }
    console.log('兽人、玛格汉兽人直背对比、切换体型、奔跑定格、保存、恢复默认、收件人回读和游戏码不含站姿通过');
    assert.deepEqual(errors,[]);
    console.log('保存刷新回读、更新、取消删除、删除、搭配码恢复、390 像素新用户接收链接、异常输入、关闭通过');
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
