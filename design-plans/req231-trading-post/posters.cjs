// Save first views of local models beside the GLBs. Never downloads third party art.
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {folder,models,products}=require('./models.cjs');
const base='http://127.0.0.1:'+(process.argv[2]||55741)+'/';
async function capture(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1366,height:810}});
    page.setDefaultTimeout(6500);
    await page.route('https://**',request=>request.abort());
    for(const [item] of models){
      const owner=products.find(p=>p.id===item||p.pieces?.some(piece=>piece.itemId===item));
      await page.goto(base+'#shop/2026-12/'+owner.id);
      await page.waitForFunction(name=>document.querySelector('#detail h1')?.textContent===name,owner.name.replace(/^套装：/,''));
      const picker=page.locator('#piecePicker');
      if(await picker.count()&&await picker.inputValue()!==String(item)) await picker.selectOption(String(item));
      else await page.click('#openModel');
      await page.waitForFunction(()=>document.activeElement.tagName==='CANVAS');
      await page.locator('#model').evaluate(host=>{
        Object.assign(host.style,{width:'640px',height:'360px',border:'0',borderRadius:'0'});
        host.querySelector('canvas').blur();
      });
      await page.click('[data-restore]');
      const file=path.join(folder,item+'.jpg');
      const bytes=await page.locator('#model').screenshot({type:'jpeg',quality:91});
      fs.writeFileSync(file+'.tmp',bytes);
      fs.renameSync(file+'.tmp',file);
      console.log(item,bytes.length);
      await page.click('#openModel');
    }
  } finally {await browser.close()}
}
capture().catch(e=>{console.error(e);process.exitCode=1});
