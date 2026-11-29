'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

async function verify() {
  const url = new URL(process.argv[2] || 'http://127.0.0.1:65375/design-plans/req219-tactics/');
  url.searchParams.set('preset','practice');
  url.hash='view-formation';
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const at=id=>page.locator('#'+id);
    const board=at('fm-board');
    const pointer=id=>board.locator('[data-facing="'+id+'"]');
    const stage=key=>at('fm-steps').locator('[data-step="'+key+'"]').click();
    const world=async(x,y)=>{
      await board.scrollIntoViewIfNeeded();
      return board.evaluate((n,p)=>{
        const v = new DOMPoint(...p).matrixTransform(n.getScreenCTM());
        return [v.x,v.y];
      },[x,y]);
    };
    const tokenPoint = id => board.locator('[data-unit="'+id+'"]').evaluate(n=>{
      const matrix=n.transform.baseVal[0].matrix; return [matrix.e,matrix.f];
    });
    const png=async()=>{
      const pending=page.waitForEvent('download',{timeout:12000});
      await at('fm-image').click();
      return fs.readFile(await (await pending).path());
    };
    const setAngle=async(n)=>{
      await at('fm-facing-angle').fill(String(n));
      await at('fm-facing-angle').press('Tab');
    };
    await page.goto(url.href);
    await at('fm-detail').locator('h3').waitFor();
    await at('fm-unit').selectOption('boss');
    await setAngle(345);
    assert.equal(await pointer('boss').getAttribute('transform'),'rotate(345.00)');
    await at('fm-turn-right').click();
    assert.equal(await at('fm-facing-angle').inputValue(),'0');
    await at('fm-turn-left').click();
    await at('fm-copy-position').click();
    assert.equal(await at('fm-facing-angle').inputValue(),'345','copy carries bearing');
    await setAngle(15);
    await at('fm-seek').fill('0.5');
    assert.equal(await pointer('boss').getAttribute('transform'),'rotate(0.00)','playback should use 30-degree arc');
    assert(await at('fm-face-point').isDisabled());

    await stage('pull');
    await at('fm-unit').selectOption('p1');
    await at('fm-face-point').click();
    const origin=await tokenPoint('p1');
    await page.mouse.click(...await world(origin[0]+60,origin[1]));
    assert(Math.abs(+(await at('fm-facing-angle').inputValue())-90)<=1);
    await at('fm-zoom-in').click(); await at('fm-zoom-in').click();
    assert.equal(await at('fm-zoom-level').textContent(),'150%');
    const start=await world(600,520);
    await page.mouse.move(...start); await page.mouse.down();
    await page.mouse.move(start[0]-52,start[1]-28,{steps:5}); await page.mouse.up();
    assert.deepEqual(await tokenPoint('p1'),origin,'panning cannot move a player');
    const closeTo=(actual,expected) => actual.every((v,i)=>Math.abs(v-expected[i])<2);
    const placeNew=async(kind,xy,drag)=>{
      const tile=page.locator('.fm-tile[data-palette="'+kind+'"]');
      if (drag) {
        const screen=await world(...xy), rect=await board.boundingBox();
        await tile.dragTo(board,{targetPosition:{x:screen[0]-rect.x,y:screen[1]-rect.y}});
      } else {
        await tile.click();
        await page.mouse.click(...await world(...xy));
      }
      const id=await at('fm-unit').inputValue();
      assert(closeTo(await tokenPoint(id),xy),'zoomed '+kind+' at '+xy);
      return id;
    };
    const skull=await placeNew('skull',[490,352],true);
    const guard=await placeNew('guard',[519,365],true);
    const egg=await placeNew('egg',[545,380],false);
    await setAngle(270);
    assert.equal(await pointer(egg).getAttribute('transform'),'rotate(270.00)');
    await at('fm-unit').selectOption('p1');
    await at('fm-place').click();
    await page.mouse.click(...await world(565,415));
    const moved=await tokenPoint('p1');
    assert(Math.abs(moved[0]-565)<2 && Math.abs(moved[1]-415)<2,'zoomed placement uses world coordinates');
    const pngAtZoom=await png();
    await at('fm-fit').click();
    assert.equal(await board.getAttribute('viewBox'),'0 0 960 740');
    const pngAtFit=await png();
    const visibleDifferences=await page.evaluate(async(images)=>{
      async function pixels(encoded) {
        const img=new Image();
        img.src='data:image/png;base64,'+encoded;
        await img.decode();
        const canvas=new OffscreenCanvas(img.width,img.height), ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,0);
        return ctx.getImageData(0,0,img.width,img.height).data;
      }
      const [a,b]=await Promise.all(images.map(pixels));
      let count=0;
      for (let i=0;i<a.length;i+=4) {
        if (Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>3) count++;
      }
      return count;
    },[pngAtFit,pngAtZoom].map(buffer=>buffer.toString('base64')));
    assert(visibleDifferences<50,'export covers entire unchanged map at any zoom: '+visibleDifferences+' pixels differ');
    await at('fm-save').click();
    await page.reload();
    await at('fm-detail').locator('h3').waitFor();
    await at('fm-unit').selectOption('p1');
    assert.deepEqual(await tokenPoint('p1'),moved);
    assert(Math.abs(+(await at('fm-facing-angle').inputValue())-90)<=1);
    assert(closeTo(await tokenPoint(skull),[490,352]));
    assert(closeTo(await tokenPoint(guard),[519,365]));
    assert(closeTo(await tokenPoint(egg),[545,380]));
    assert.equal(await pointer(egg).getAttribute('transform'),'rotate(270.00)');

    const place=async(id,where)=>{
      await at('fm-unit').selectOption(id);
      await at('fm-place').click();
      await page.mouse.click(...await world(...where));
    };
    const newMonster=async(kind,where,bearing)=>{
      const shown = board.locator('[data-egg-outcome][data-outcome="'+kind+'"]:visible');
      const count=await shown.count();
      assert(count>0,'expected '+kind);
      await board.scrollIntoViewIfNeeded();
      const target = await shown.evaluateAll(nodes=>{
        for (const n of nodes) {
          const p=new DOMPoint().matrixTransform(n.getScreenCTM());
          if (document.elementFromPoint(p.x,p.y)?.closest('[data-unit]')===n) {
            return {child:n.dataset.unit,owner:n.dataset.eggOutcome,client:[p.x,p.y]};
          }
        }
      });
      assert(target,'clickable automatic '+kind+' portrait');
      await page.mouse.move(...target.client); await page.mouse.down();
      await page.mouse.move(...await world(...where),{steps:6}); await page.mouse.up();
      assert.equal(await at('fm-unit').inputValue(),target.child);
      assert(closeTo(await tokenPoint(target.child),where),'drag '+kind);
      await setAngle(bearing);
      assert.equal(await pointer(target.child).getAttribute('transform'),'rotate('+bearing.toFixed(2)+')');
      return target;
    };
    await stage('first');
    const baby=await newMonster('hatchling',[604,561],240);
    await at('fm-save').click(); await page.reload(); await stage('first');
    assert(closeTo(await tokenPoint(baby.child),[604,561]));
    assert.equal(await pointer(baby.child).getAttribute('transform'),'rotate(240.00)');
    assert((await png()).length>100000);
    await stage('pickup'); await place(baby.owner,[75,600]);
    await stage('first');
    assert.equal(await board.locator('[data-unit="'+baby.child+'"]').isVisible(),false);
    assert.equal(await at('fm-unit').locator('option[value="'+baby.child+'"]').count(),0);
    await stage('bubble');
    const carriers=await board.locator('[data-egg-owner]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.eggOwner));
    const old=await tokenPoint(carriers[0]), collision=await tokenPoint(carriers[1]);
    await place(carriers[0],collision);
    const viper=await newMonster('viper',[283,491],120);
    await at('fm-save').click(); await page.reload(); await stage('bubble');
    assert(closeTo(await tokenPoint(viper.child),[283,491]));
    assert.equal(await pointer(viper.child).getAttribute('transform'),'rotate(120.00)');
    await place(carriers[0],old);
    assert.equal(await board.locator('[data-unit="'+viper.child+'"]').isVisible(),false);
    await at('fm-save').click(); await page.reload(); await stage('bubble');
    assert.equal(await at('fm-unit').locator('option[value="'+viper.child+'"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome: bearing, rotation playback, 150% pan and placement, full-map PNG; automatic hatchling and viper drag/rotation/save/reload, undo hatching without stale tokens.');
  } finally { await browser.close(); }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
