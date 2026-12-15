// Optional static detail images for the four previously icon-only pieces.
// Render the same real, dressed model in Chrome. No uploads, official page or player account.
'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const {target}=require('./clothes.cjs');
const base='http://127.0.0.1:'+(Number(process.argv[2])||55741)+'/';
async function run() {
  const output=path.join(path.dirname(target),'public');
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:820},deviceScaleFactor:1.5});
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    for(const id of [262856,262861,279429,279434]) {
      await page.goto(base+'?poster='+id+'#shop/2026-12/'+id+'?try');
      await page.waitForSelector('#wardrobe[data-state=ready]');
      await page.click('[data-view=closeup]');
      if(id===279429||id===279434) {
        await page.locator('.wr-model canvas').focus();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await page.locator('.wr-model canvas').blur();
      }
      await page.locator('.wr-tools').evaluate(el=>el.hidden=true);
      await page.locator('.wr-model').screenshot({path:path.join(output,'look-'+id+'.jpg'),quality:93});
      console.log(id,fs.statSync(path.join(output,'look-'+id+'.jpg')).size);
    }
  } finally { await browser.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1});
