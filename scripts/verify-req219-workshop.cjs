'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

async function verify() {
  const root = process.argv[2] || 'http://127.0.0.1:65375/design-plans/req219-tactics/';
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({ viewport: {width:1440,height:960}, acceptDownloads:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', dialog => dialog.accept());
    const at = id => page.locator('#'+id);
    const board = at('fm-board');
    const ring = id => board.locator('[data-ring="'+id+'"]');
    const token = id => board.locator('[data-unit="'+id+'"]');
    const step = id => at('fm-steps').locator('[data-step="'+id+'"]').click();
    const xy = node => node.evaluate(n => (n.hasAttribute('cx') ? [+n.getAttribute('cx'),+n.getAttribute('cy')] :
      [n.transform.baseVal[0].matrix.e,n.transform.baseVal[0].matrix.f]).map(v=>Math.round(v*10)/10));
    async function point(x,y) {
      await board.scrollIntoViewIfNeeded();
      return board.evaluate((n,p) => {const v=new DOMPoint(...p).matrixTransform(n.getScreenCTM()); return [v.x,v.y];},[x,y]);
    }
    async function add(kind,x,y) {
      await at('fm-enemies-tab').click();
      await page.locator('[data-palette="'+kind+'"]').click();
      await page.mouse.click(...await point(x,y));
      const id=await at('fm-unit').inputValue();
      assert(await token(id).isVisible(), 'placed '+id);
      return id;
    }
    async function getFile(id) {
      const pending = page.waitForEvent('download',{timeout:10000});
      await at(id).click();
      return fs.readFile(await (await pending).path());
    }
    await page.goto(root+'?preset=practice&r=12#view-formation');
    await at('fm-detail').locator('h3').waitFor();
    assert.equal(await at('fm-progress').textContent(),'开场分区');
    const migrated = await page.evaluate(async () => {
      const old = TacticsFormation.base();
      old.version = 2;
      delete old.pieces;
      delete old.side;
      delete old.frames.pull;
      for (const f of Object.values(old.frames)) delete f.blank;
      old.frames.first.positions.first = [661,461];
      old.frames.pickup.positions.p2 = [360,240];
      const {template} = await TacticsFormation.readFile(old);
      return [template.version, template.frames.pull.blank, template.frames.first.positions.first,
        template.frames.pickup.positions.p2,template.slots[1].egg,template.pieces.tail.kind];
    });
    assert.deepEqual(migrated,[4,false,[661,461],[360,240],'egg2','tail']);
    assert.equal(await token('tail').isVisible(),false);
    assert.equal(await board.locator('[data-unit^="p"]:visible').count(),20);
    const distances = await page.evaluate(() => {
      const state=TacticsFormation.read('practice');
      return Object.fromEntries(state.template.slots.map(s=> [state.assigned[s.id],document.querySelector('[data-unit="'+s.id+'"]').transform.baseVal[0].matrix.f]));
    });
    await at('fm-unit').selectOption('p1');
    const originalPerson = await at('fm-person').inputValue();
    const near = await page.locator('#fm-person option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('战士·武器'))?.value);
    const far = await page.locator('#fm-person option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('法师·'))?.value);
    assert(near && far && distances[near]+70 < distances[far],'melee and ranged opening bands');
    await step('first');
    for (const direction of ['east','west']) {
      await at('fm-side').selectOption(direction);
      const tail=await xy(token('tail')), first=await xy(ring('first')), second=await xy(ring('second'));
      assert(direction==='east' ? first[0]>600 && second[0]>600 && first[1]>tail[1] && second[1]<tail[1] :
        first[0]<360 && second[0]<360 && first[1]<tail[1] && second[1]>tail[1]);
      assert.match(await token('first').textContent(),/面尾右/);
      assert.match(await token('second').textContent(),/面尾左/);
    }
    await at('fm-side').selectOption('east');
    if (process.env.REQ219_SCREENSHOT) await at('formation').screenshot({path:process.env.REQ219_SCREENSHOT});
    const png = await getFile('fm-image');
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1920,1672]);
    assert(png.length>100000,'scene included in exported PNG');
    await step('bubble');
    assert.deepEqual(await xy(token('wretch')), await xy(ring('bubble')));
    await at('fm-new').click();
    assert.equal(await at('fm-count').textContent(),'20');
    assert.match(await at('fm-summary').innerText(),/本步已摆 0 人/);
    const boss = await add('boss',480,105);
    await at('fm-piece-name').fill('开场首领'); await at('fm-piece-name').press('Tab');
    await at('fm-generate').click();
    assert.equal(await board.locator('[data-unit^="p"]:visible').count(),20);
    await step('shield');
    await add('egg',355,240);
    await at('fm-detail').getByLabel('搬运职责').selectOption('p1');
    await step('pickup');
    assert(await token('egg1').isVisible(),'placed egg carries forward to pickup');
    await at('fm-generate').click();
    assert(await token('p1').isVisible());
    assert(await board.locator('[data-egg-owner=p1]').isVisible(),'the assigned carrier collects the hand-placed egg');
    assert.equal(await token('p2').isVisible(),false,'unassigned egg stays in tray');
    await at('fm-unit').selectOption('egg1');
    await at('fm-delete').click();
    assert.equal(await token('p1').isVisible(),false,'removed egg clears derived location');
    assert.equal(await token('egg1').count(),0);
    const star=await add('star',530,320);
    await at('fm-copy-position').click();
    assert(await token(star).isVisible());
    await at('fm-delete').click(); await step('pickup');
    assert.equal(await token(star).count(),0);
    await step('pull');
    await at('fm-unit').selectOption('p1'); await at('fm-park').click();
    const trayItem = at('fm-tray').locator('[data-tray=p1]');
    await trayItem.dragTo(board);
    assert(await token('p1').isVisible(),'drag from waiting tray');
    const edited = await xy(token('p1'));
    await at('fm-copy-position').click();
    assert.deepEqual(await xy(token('p1')),edited);
    await at('fm-files').locator('summary').click();
    const templateName='首轮 · 跨名单点验';
    await at('fm-name').fill(templateName); await at('fm-name').press('Tab');
    await at('fm-library-save').click(); await at('fm-save').click(); await page.reload();
    await at('fm-detail').locator('h3').waitFor();
    await step('shield'); assert.deepEqual(await xy(token('p1')),edited);
    await require('./req219-browser-team-fixture.cjs').importTeam(page,'formation');
    if (!await at('fm-files').evaluate(n=>n.open)) await at('fm-files').locator('summary').click();
    await at('fm-library').selectOption(templateName); await at('fm-library-use').click();
    await at('fm-unit').selectOption('p1');
    assert.notEqual(await at('fm-person').inputValue(),originalPerson);
    assert.deepEqual(await xy(token('p1')),edited);
    assert.match(await token(boss).textContent(),/开场首领/);
    await at('fm-play').click();
    await page.waitForFunction(()=>+document.getElementById('fm-seek').value>.15);
    await at('fm-play').click(); assert(await at('fm-image').isDisabled());
    await step('shield'); assert.deepEqual(await xy(token('p1')),edited);
    const template=JSON.parse(await getFile('fm-export'));
    const full=JSON.parse(await getFile('fm-share'));
    assert.deepEqual(full.template,template);
    assert(!JSON.stringify(template).includes(originalPerson));
    assert.equal(full.roster.length,20);
    assert.deepEqual(Object.keys(template.pieces),['boss']);
    assert.deepEqual(template.frames.shield.positions.p1,edited);
    assert.equal(template.slots[0].egg,null);
    await at('fm-files').locator('summary').click();
    await step('pull'); await at('fm-unit').selectOption(boss);
    await at('fm-delete').click(); await at('fm-save').click(); await page.reload();
    await at('fm-detail').locator('h3').waitFor();
    assert.equal(await token(boss).count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome: tail-side geometry, opening by spec, bubble caster, PNG, blank template, scene add/rename/delete, egg binding, tray drag, auto placement, cross-step copy, save/reload, template reuse on another roster, edited animation and file handoff.');
  } finally { await browser.close(); }
}
verify().catch(err=>{console.error(err); process.exitCode=1;});
