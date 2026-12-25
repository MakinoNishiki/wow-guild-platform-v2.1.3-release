// Local-only check. Use the live Midnight tooltip as the colour reference.
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = 'http://127.0.0.1:' + Number(process.argv[2] || 55968);
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:940}});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin===origin && url.pathname!=='/api/track' ? route.continue() : route.abort();
    });
    page.setDefaultTimeout(6500);
    const go = rel => page.goto(origin+'/library/'+rel);
    const colours = async selector => {
      await page.locator(selector).first().waitFor({state:'visible'});
      return page.locator(selector).evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));
    };
    const green = 'rgb(130, 219, 146)';
    const verify = async (selector,count) => assert.deepEqual(await colours(selector),Array(count).fill(green),selector);
    for (const [season,item] of [['mid1',249343],['mid2',270162]]) {
      await go('loot/?era='+season+'&item='+item);
      await page.waitForSelector('#dpx-stats .hx-mechanic',{state:'attached'});
      const original=page.locator('#dpx-stats details.original:not([open]) summary');
      if(await original.count()) await original.click();
      await verify('#dpx-stats .effect',1);
      const details=page.locator('#dpx-stats .hx-evidence:has(.hx-mechanic) summary');
      if(await details.count()) await details.click();
      await verify('#dpx-stats .hx-mechanic',1);
    }
    await go('loot/?era=tww1&item=220305');
    await verify('#dpx-stats .hx-effects p',2);
    assert(!(await colours('.hx-effects :is(b,small)')).includes(green));
    for(const season of ['df1','df2','df3','df4','tww1','tww2','tww3','mid1','mid2']){
      await go('sets/?era='+season+'&spec=71');
      const count=season==='tww3'?4:2;
      await verify('.hx-bonuses p',count);
      await page.locator('.hx-specs button[aria-pressed=false]').first().click();
      await verify('.hx-bonuses p',count);
      assert(!(await colours('.hx-bonuses b')).includes(green));
    }
    await page.setViewportSize({width:390,height:860});
    await go('sets/?era=mid2&spec=105');
    await verify('.hx-bonuses p',2);
    assert(!(await colours('.hx-bonuses small')).includes(green));
    assert.match(await page.locator('.hx-bonuses small').innerText(),/英文档案/);
    await go('loot/?era=tww1&item=220305');
    await page.waitForSelector('#dpx-sheet.show');
    await verify('#dpx-stats .hx-effects p',2);
    console.log('OK nine season set bonuses, spec switching, 3 tooltip samples, 1366 + 390');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
