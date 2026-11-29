'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run() {
  const base=process.argv[2] || 'http://127.0.0.1:65375/design-plans/req219-tactics/';
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1080},acceptDownloads:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const board=page.locator('#fm-board');
    const unit=id=>board.locator('[data-unit="'+id+'"]');
    const step=id=>page.locator('#fm-steps [data-step="'+id+'"]').click();
    const status=()=>board.locator('[data-egg-layer=states]').evaluate(n=>[+n.dataset.carried,+n.dataset.hatchlings,+n.dataset.vipers]);
    async function reset() {
      await page.goto(base+'?preset=practice&r=12#view-formation');
      await page.locator('#fm-detail h3').waitFor();
    }
    const at=id=>unit(id).evaluate(n=>[n.transform.baseVal[0].matrix.e,n.transform.baseVal[0].matrix.f]);
    async function screen(xy) {
      return board.evaluate((b,[x,y])=>{const p=new DOMPoint(x,y).matrixTransform(b.getScreenCTM()); return [p.x,p.y];},xy);
    }
    async function drag(id,xy) {
      await page.selectOption('#fm-unit',id);
      await board.scrollIntoViewIfNeeded();
      const placed=await at(id);
      // In a stack the selected unit can still be partly occluded by a later raid member.
      const grab=await board.evaluate((el,{id,placed})=>{
        const deltas=[[0,0],[-6,0],[6,0],[0,6],[0,-6],[-11,5],[11,-5],[0,11],[0,-11]];
        for(const [dx,dy] of deltas){
          const point=new DOMPoint(placed[0]+dx,placed[1]+dy).matrixTransform(el.getScreenCTM());
          if(document.elementFromPoint(point.x,point.y)?.closest('[data-unit]')?.dataset.unit===id)
            return [point.x,point.y,dx,dy];
        }
        throw Error('Unit '+id+' is completely hidden under another token at '+placed);
      },{id,placed});
      const a=grab.slice(0,2), dest=await screen([xy[0]+grab[2],xy[1]+grab[3]]);
      await page.mouse.move(...a);
      await page.mouse.down();
      await page.mouse.move(...dest,{steps:10});
      await page.mouse.up();
      const end=await at(id);
      assert(Math.hypot(end[0]-xy[0],end[1]-xy[1])<2,'drag '+id);
    }
    await reset();
    assert.deepEqual(await page.locator('#fm-steps button').evaluateAll(items=>items.map(n=>n.dataset.step)),
      ['pull','shield','pickup','bubble','first','second','adds']);
    assert.equal(await board.locator('[data-egg-zones] text').allTextContents().then(a=>a.join(' ')), '前区 · 2人 右区 · 2人 后区 · 2人 左区 · 2人');
    assert.match(await board.locator('[data-womb]').textContent(),/剧毒母体/);
    assert(await unit('wretch').isVisible());
    await step('shield');
    assert.equal(await board.locator('[data-egg-bars]:visible').count(),8);
    const seek=async value=>page.locator('#fm-seek').fill(String(value));
    await seek(2.15);
    const shell=board.locator('[data-womb-shield]');
    assert(await shell.evaluate(n=>+n.style.opacity>0 && +n.style.opacity<1),'womb opens on the map');
    assert(await board.locator('[data-womb-fracture]').evaluate(n=>+n.style.opacity>0));
    await seek(2.75);
    assert.match(await board.locator('[data-womb]').textContent(),/苏醒/);
    await step('shield');
    const sample=await at('egg1');
    assert(Math.hypot(sample[0]-(480-.7*740/85),sample[1]-(370-(1581.41-1553.67)*740/85))<.1);
    // Move an unobscured egg, then ensure a bound egg is not duplicated on the floor.
    await drag('egg3',[502,184]);
    await step('pickup');
    assert.deepEqual(await status(),[8,0,0]);
    assert.equal(await unit('egg3').isVisible(),false);
    assert.equal(await board.locator('[data-egg-owner]:visible').count(),8);
    assert.equal(await board.locator('[data-unit^=egg]:visible').count(),0);
    assert(Math.hypot(...(await at('p3')).map((v,i)=>v-[502,184][i]))<2,'picker followed the edited ground egg');
    await drag('p3',[603,215]);
    assert.deepEqual(await status(),[7,0,0]);
    assert(await unit('egg3').isVisible());
    assert.match(await board.locator('[data-egg-feedback]').textContent(),/1 人未拾蛋/);
    await drag('p3',[502,184]);
    for (const side of ['east','west']) {
      await page.selectOption('#fm-side',side);
      for (const [phase,expected] of [['bubble',[8,0,0]],['first',[4,4,0]],['second',[0,8,0]],['adds',[0,8,0]]]) {
        await step(phase); assert.deepEqual(await status(),expected,side+' '+phase);
      }
    }
    await page.selectOption('#fm-split','together');
    await step('first'); assert.deepEqual(await status(),[0,8,0]);
    await page.selectOption('#fm-split','split');
    await drag('p1',[475,382]);
    assert.deepEqual(await status(),[5,3,0],'out-of-ring egg remains with carrier');
    assert(await board.locator('[data-egg-owner=p1]').isVisible());
    await step('bubble');
    await drag('p1',await at('p2'));
    assert.deepEqual(await status(),[6,0,2]);
    await step('adds'); assert.deepEqual(await status(),[0,6,2]);
    assert.match(await board.locator('[data-egg-feedback]').textContent(),/3 码.*蝰蛇 2/);
    await page.click('#fm-save'); await page.reload();
    await step('adds'); assert.deepEqual(await status(),[0,6,2]);
    await step('shield');
    assert(Math.hypot(...(await at('egg3')).map((v,i)=>v-[502,184][i]))<2);
    await step('pickup'); assert.equal(await board.locator('[data-unit^=egg]:visible').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome: seven beats, four two-person sectors, actual egg sample, shield/HP, acquired eggs leave the ground, both tail sides, 4+4/8+0 hatches, out-of-range carry, early collision and refresh.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
