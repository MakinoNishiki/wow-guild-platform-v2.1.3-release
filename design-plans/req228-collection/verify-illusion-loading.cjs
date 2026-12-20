'use strict';
// Run against the dedicated loopback preview only. No live APIs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]||55878);
assert(Number.isInteger(port)&&port>0&&port<65536);
const base='http://127.0.0.1:'+port+'/';
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[],seen=[];
    p.on('pageerror',e=>errors.push(e.message));
    let release;
    const pause=new Promise(resolve=>release=resolve);
    let hit;
    const blocked=new Promise(resolve=>hit=resolve);
    let fail80=true,fail103=true,delayed=true;
    await p.route('**/*',async r=>{
      const u=r.request().url();
      if(!u.startsWith(base)){errors.push('Outside preview');return r.abort()}
      if(u.includes('/illusions/fx-'))seen.push(u);
      if(u.endsWith('fx-80.json')&&fail80){fail80=false;return r.fulfill({status:503})}
      if(u.endsWith('fx-103.json')&&fail103){
        fail103=false;
        const data=await(await r.fetch()).json();
        data.visualId++;
        return r.fulfill({json:data});
      }
      if(u.endsWith('fx-98.json')&&delayed){delayed=false;hit();await pause}
      return r.continue();
    });
    const go=async id=>{
      await p.goto(base+'#/illusions/'+id);
      await p.waitForSelector('#enchant[data-state=ready]',{timeout:80000});
    };
    const selected=async id=>{
      await p.waitForSelector('#fx-scene canvas[data-illusion="'+id+'"]');
      assert.equal(await p.getAttribute('#fx-choices [aria-pressed=true]','data-spell'),String(id));
    };
    const choose=id=>p.click('#fx-choices [data-spell="'+id+'"]');
    const tally=label=>p.locator('#events dt').evaluateAll((nodes,label)=>
      +nodes.find(n=>n.textContent===label).nextElementSibling.textContent,label);
    await go(80);
    await selected(4);
    assert(await p.isVisible('#fx-retry'));
    assert.match(await p.innerText('#fx-notice'),/原始火焰.*灼热武器/);
    await p.click('#fx-retry');
    await selected(80);
    assert.equal(seen.length,2,'Narrow layout preloaded unrelated effects');
    assert.equal(await tally('切换武器幻象'),0);
    await choose(103);
    await p.waitForSelector('#enchant[data-extra=error] #fx-retry');
    await selected(80);
    assert.equal(await tally('切换武器幻象'),0);
    assert.equal(await tally('预览失败'),2);
    await p.click('#fx-retry');
    await selected(103);
    await choose(98);
    await blocked;
    await choose(101);
    await selected(101);
    const loaded=p.waitForResponse(r=>r.url().endsWith('fx-98.json'));
    release();
    await (await loaded).finished();
    await p.waitForTimeout(300);
    await selected(101);
    await choose(98);
    await selected(98);
    assert.equal(seen.filter(u=>u.endsWith('fx-98.json')).length,1);
    assert.equal(await tally('切换武器幻象'),3);
    await choose(62);
    await selected(62);
    assert.equal(await p.innerText('#fx-pause'),'静态');
    assert(await p.isDisabled('#fx-pause'));
    const blade=p.locator('#fx-scene canvas');
    const start=await blade.getAttribute('data-angle');
    await blade.press('ArrowLeft');
    assert.notEqual(await blade.getAttribute('data-angle'),start);
    await blade.press('Home');
    assert.equal(await blade.getAttribute('data-angle'),start);
    await choose(80);
    await selected(80);
    assert(await p.isEnabled('#fx-pause'));
    assert.equal(await p.innerText('#fx-pause'),'播放');
    await go(97);
    await selected(89);
    assert.equal(p.url(),base+'#/illusions/89');
    await go(35);
    await selected(4);
    assert(await p.isVisible('#catalog-notice'));
    assert.equal(await p.locator('[data-spell="35"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('OK per-effect failure, retry, wrong visual, last selection, shared request, aliases, old class links, counts');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
