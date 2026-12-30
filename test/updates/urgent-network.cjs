'use strict';
// Isolated preview only. Simulate minute-boundary refreshes just before a deadline.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const root='http://127.0.0.1:55999/';
async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const mode of ['503','stall','withdraw']){
      const p=await browser.newPage({serviceWorkers:'block'});
      p.setDefaultTimeout(8000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(/^https?:/,r=>r.request().url().startsWith(root)?r.continue():r.abort());
      const start=Math.floor(Date.now()/60000)*60000+58400;
      const row={id:'00000000-0000-4000-8000-000000000245',revision:1,title:'截止前网络回归',
        at:start-2000,state:'live',level:'S',urgentUntil:start+3950};
      let calls=0,release,notify;
      const hold=new Promise(resolve=>{release=resolve;});
      const polling=new Promise(resolve=>{notify=resolve;});
      await p.route(root+'api/updates?active=1',async r=>{
        if(++calls===1)return r.fulfill({json:{now:start,rows:[row]}});
        notify();
        if(mode==='stall')await hold;
        if(mode==='withdraw')return r.fulfill({json:{now:start+1600,rows:[]}});
        return r.fulfill({status:503,body:'unavailable'});
      });
      await p.goto(root+'?role=guest#/home',{waitUntil:'domcontentloaded'});
      const alert=p.locator('#wbUrgent');
      await alert.filter({hasText:row.title}).waitFor();
      const elapsed=Date.now();
      await Promise.race([polling,p.waitForTimeout(4500)]);
      assert(calls>=2,'expected background revalidation');
      await p.waitForTimeout(220);
      if(mode==='withdraw'){
        await alert.waitFor({state:'hidden',timeout:900});
      }else{
        assert(await alert.isVisible(),mode+' must not clear a current alert');
        await alert.waitFor({state:'hidden',timeout:3300});
        assert(Date.now()-elapsed<5000,'the network may not extend the deadline');
        assert(await p.locator('#wbUpdateBadge').isHidden());
      }
      release();
      await p.waitForTimeout(150);
      assert(await alert.isHidden());
      assert.deepEqual(errors,[]);
      await p.close();
      console.log('PASS',mode);
    }
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e.stack);process.exitCode=1;});
