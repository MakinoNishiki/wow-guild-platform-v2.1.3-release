'use strict';
// Local-only. Measure the two actual WebGL canvases with avatar motion frozen.
// Check the visual result, not just an aria state or the presence of a layer.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const port=Number(process.argv[2]||55914);
assert(Number.isInteger(port)&&port>0&&port<65536);
const origin='http://127.0.0.1:'+port;
const base=origin+(process.argv.includes('--pack')?'/collection/':'/');
async function measure(canvas,toggle){
  const changed=await canvas.evaluate((src,selector)=>{
    const {width,height}=src,copy=document.createElement('canvas');
    copy.width=width;copy.height=height;
    const ctx=copy.getContext('2d',{willReadFrequently:true});
    function read(){
      ctx.clearRect(0,0,width,height);
      ctx.drawImage(src,0,0);
      return ctx.getImageData(0,0,width,height).data;
    }
    const initial=read();
    const btn=document.querySelector(selector);
    function compare(){
      btn.click();
      const frame=read();
      let n=0;
      for(let i=0;i<frame.length;i+=4){
        for(let j=i;j<i+3;j++){
          if(Math.abs((frame[j]-35)*frame[i+3]-(initial[j]-35)*initial[i+3])>=12*255){n++;break}
        }
      }
      return n;
    }
    return [compare(),compare()];
  },toggle);
  assert.equal(changed[1],0,'Residual light or unexpected camera movement');
  return changed[0];
}
// Optional full sweep against the same release, without hundreds of full
// page navigations. A reference alone never counts as a visual pass.
async function sweep(page){
  await page.goto(base+'quick.js');
  const rows=await page.evaluate(async()=>{
    const [{garment},{createViewer},{effects},catalog]=await Promise.all([
      import('./clothes.js'),import('./display.js'),import('./quick.js?v=20261220.268'),
      fetch('catalog.json').then(r=>r.json())
    ]);
    const {refs}=await effects(),results=[];
    const host=document.createElement('div');
    host.style.cssText='position:fixed;top:0;left:0;width:480px;height:325px';
    document.body.replaceChildren(host);
    const copy=document.createElement('canvas'),ctx=copy.getContext('2d',{willReadFrequently:true});
    for(const item of catalog.items)for(const v of item.variants){
      const fx=refs.raid[v.key];
      if(!fx.layers&&!fx.material?.emissive&&!fx.materials?.some(m=>m.emissive))continue;
      const stop=new AbortController();
      let scene;
      try{
        scene=await (v.glb?createViewer:garment)({host,itemId:v.key,metadata:item,quick:true,
          signal:stop.signal,onError:()=>stop.abort(),capture:true});
        if(scene.missing||!scene.layers&&!scene.unconfirmed)throw Error('Missing '+v.key);
        const src=host.querySelector('canvas');
        copy.width=src.width;copy.height=src.height;
        function read(enabled){
          scene.setEffects(enabled);
          ctx.clearRect(0,0,copy.width,copy.height);
          ctx.drawImage(src,0,0);
          return ctx.getImageData(0,0,copy.width,copy.height).data;
        }
        let delta=0;
        for(const t of scene.unconfirmed?[]:[0,.6,1.43]){
          scene.pose(t);
          const plain=read(false),lit=read(true);
          let count=0;
          for(let i=0;i<lit.length;i+=4)for(let j=i;j<i+3;j++){
            if(Math.abs((lit[j]-35)*lit[i+3]-(plain[j]-35)*plain[i+3])>=12*255){count++;break}
          }
          delta=Math.max(delta,count);
          if(delta>32)break;
        }
        results.push({key:v.key,delta,unconfirmed:!!scene.unconfirmed});
      }finally{scene?.destroy();stop.abort();host.replaceChildren()}
    }
    return results;
  });
  assert.equal(rows.length,457);
  assert.equal(rows.filter(r=>r.unconfirmed).length,28);
  assert.deepEqual(rows.filter(r=>!r.unconfirmed&&!r.delta),[]);
  console.log('Visible, subtle, withheld',rows.filter(r=>r.delta>=64).length,
    rows.filter(r=>r.delta>0&&r.delta<64).length,rows.filter(r=>r.unconfirmed).length);
}
async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1240,height:884},reducedMotion:'reduce',serviceWorkers:'block'});
    const errors=[],paths=[];
    page.setDefaultTimeout(30000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))});
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.origin!==origin)return r.abort();
      if(url.pathname==='/favicon.ico')return r.fulfill({status:204});
      if(url.pathname==='/api/track')return r.fulfill({status:204});
      paths.push(url.pathname);
      return r.continue();
    });
    await page.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,args){
        return get.call(this,kind,kind==='webgl2'?{...args,preserveDrawingBuffer:true}:args);
      };
    });
    if(process.argv.includes('--sweep'))await sweep(page);
    for(const route of ['273793/308597','273780/308586','273774/308580','249313/296089','249374/296197','268234/304422','249332/296165','193714/180829']){
      paths.length=0;
      await page.goto(base+'#/item/'+route);
      await page.waitForSelector('#model-actions:visible,#retry-model:visible');
      assert.equal(await page.isVisible('#retry-model'),false,route+' '+await page.innerText('#model-note'));
      assert(!paths.some(u=>u.endsWith('/wardrobe/index.json')||u.includes('/wardrobe/motion/')));
      if(route.startsWith('249332')){
        assert(!await page.isVisible('#light'));
        assert.match(await page.innerText('#model-note'),/当前体型光效待核实/);
        continue;
      }
      if(route.startsWith('193714')){
        assert(!await page.isVisible('#light'));
        assert.match(await page.innerText('#model-note'),/未收录独立光效/);
        continue;
      }
      const single=await measure(page.locator('#model canvas'),'#light');
      await page.click('#try');
      const room='#wardrobe[data-state=ready]';
      const avatar=page.locator(room+' .wr-model canvas');
      await avatar.waitFor();
      const dressed=await measure(avatar,room+' .wr-end [data-fx]');
      console.log(route,{single,dressed});
      assert(single>8&&dressed>8,'No visible effect on '+route);
      assert.equal(await page.locator(room+' .wr-actions [data-action]').count(),6);
      if(route.startsWith('249313')){
        await page.selectOption('#wr-race','2');
        await avatar.waitFor();
        assert.equal(await page.inputValue('#wr-race'),'2');
        const orc=await measure(avatar,room+' .wr-end [data-fx]');
        console.log('Orc',{orc});
        assert(orc>8);
        assert(paths.some(u=>u.endsWith('/wardrobe/quick/2-0.json')));
      }
      await page.click('#wardrobe [data-exit]');
    }
    assert.deepEqual(errors,[]);
    // 503 during the detail-only action pack leaves a usable still and a
    // retry that must recover in place, without the full six-action load.
    let miss=true;
    await page.route('**/quick/idle.bin*',r=>{
      if(!miss)return r.continue();
      miss=false;
      return r.fulfill({status:503});
    });
    await page.goto(base+'#/item/249313/296089');
    await page.waitForSelector('#retry-model:visible');
    assert(await page.isVisible('#portrait'));
    await page.click('#retry-model');
    await page.waitForSelector('#model-actions:visible');
    assert(!await page.isVisible('#retry-model'));
    assert(await page.isVisible('#light'));
    assert(errors.every(t=>t.includes('503')),errors.join(', '));
    console.log('PASS idle retry and static fallback');
  }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
