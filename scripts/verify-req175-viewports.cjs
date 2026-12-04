'use strict';

const assert = require('node:assert/strict');
const pw = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:54886/design-plans/req175-trial/';
const engine = process.env.TRIAL_ENGINE || 'chromium';

async function verify(browser, width, height, touch) {
  const context = await browser.newContext({
    viewport:{width,height}, isMobile:touch, hasTouch:touch, deviceScaleFactor:touch ? 2 : 1
  });
  try {
    const page = await context.newPage();
    const press = locator => touch ? locator.tap() : locator.click();
    await page.goto(base);
    await press(page.locator('#begin-story'));
    let first, longestScroll = 0;
    for (let act = 1; act <= 6; act++) {
      await page.locator('.scene-camera img').evaluate(img => img.decode());
      const state = await page.evaluate(() => {
        const rect = sel => {
          const b = document.querySelector(sel).getBoundingClientRect();
          return [b.x + scrollX,b.y + scrollY,b.width,b.height].map(Math.round);
        };
        const paper = document.querySelector('#paper'), img = document.querySelector('.scene-camera img');
        return {
          bounds:['main','#scene','.scene-camera','#paper'].map(rect), step:document.querySelector('#scene').dataset.act,
          pageWidth:document.documentElement.scrollWidth, viewport:innerWidth, scrollTop:paper.scrollTop,
          scrollRange:paper.scrollHeight-paper.clientHeight, drawn:img.getBoundingClientRect().width,
          natural:img.naturalWidth, ratio:img.naturalWidth / img.naturalHeight
        };
      });
      assert.equal(state.step,String(act));
      if (!first) first = state.bounds;
      assert.deepEqual(state.bounds,first,'All six spreads, illustrations and text frames must align');
      assert.ok(state.drawn <= state.natural + 1,'No upscaling of act illustrations');
      assert.ok(Math.abs(state.bounds[2][2] / state.bounds[2][3] - state.ratio) < 0.01);
      assert.ok(state.pageWidth <= state.viewport);
      assert.ok(state.scrollTop < 2,'New text starts at the top');
      longestScroll = Math.max(longestScroll,state.scrollRange);
      if (act === 3) {
        await press(page.getByRole('button',{name:'返回上一幕'}));
        assert.equal(await page.locator('#scene').getAttribute('data-act'),'2');
        await press(page.locator('.answers button').first());
      }
      await press(page.locator('.answers button').last());
    }
    const result = await page.locator('#scene .plate h1').innerText();
    assert.match(result,/ · /);
    if (touch) {
      const box = await page.locator('#scene .plate h1').boundingBox();
      assert.ok(box.y >= 0 && box.y < height,'Result first shows the specialization');
    }
    await press(page.getByRole('button',{name:'预览收件人页面'}));
    assert.equal(await page.locator('.profile-card strong').innerText(),result);
    await press(page.getByRole('button',{name:'开始我的故事'}));
    await press(page.locator('#begin-story'));
    assert.equal(await page.locator('#scene').getAttribute('data-act'),'1');
    console.log(engine,width,height,'spread',first[0].slice(2),'painting',first[2].slice(2),'max text scroll',longestScroll);
  } finally { await context.close(); }
}

(async() => {
  const browser = await pw[engine].launch(engine === 'chromium' ? {channel:'chrome'} : {});
  try {
    for (const [w,h,touch] of [[320,568,true],[375,667,true],[390,844,true],[430,932,true],[844,390,true],[1025,901,false],[1440,900,false]]) {
      await verify(browser,w,h,touch);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
