'use strict';
// node test/portal/collection-framing.cjs <local preview port>
// Exercise the real gallery routes, controls and GLBs. No requests to live services.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]);
assert(Number.isInteger(port)&&port>1024&&port<65536,'Expected local gallery port');
const base='http://127.0.0.1:'+port;
const cases=[
  ['tww3',237737,293150],['tww3',237727,293156],['tww3',237736,293126],
  ['tww3',237728,293162],['df1',195503,183264],['df1',200363,182642],['df4',217188,198980]
];

async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:960},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
    await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const model=page.locator('#model canvas'),light=page.locator('#light');
    const shot=async()=>(await model.screenshot()).toString('base64');
    // Read actual composited pixels, excluding the corner controls and status text.
    const diff=(a,b)=>page.evaluate(async pair=>{
      const pixels=await Promise.all(pair.map(async src=>{
        const img=new Image();
        img.src='data:image/png;base64,'+src;await img.decode();
        const c=document.createElement('canvas'),ctx=c.getContext('2d');
        c.width=img.width;c.height=img.height;ctx.drawImage(img,0,0);
        return ctx.getImageData(0,0,c.width,c.height);
      }));
      const [{width:w,height:h,data:left},{data:right}]=pixels;
      let changed=0,eyes=0,farBlade=0;
      for(let y=44;y<h-33;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4;
        if(Math.max(...[0,1,2].map(k=>Math.abs(left[i+k]-right[i+k])))<24)continue;
        changed++;
        if(y>h*.48&&y<h*.58&&Math.abs(x-w*.52)<w*.08)eyes++;
        if(x>w*.65)farBlade++;
      }
      return {changed,eyes,farBlade};
    },[a,b]);
    for(const [era,id,source] of cases){
      await page.goto(base+'/library/collection/?era='+era+'#/item/'+id+'/'+source);
      await light.waitFor();
      const dyes=page.locator('#dyes .dye');
      assert.equal(await dyes.count(),4);
      for(let i=0;i<4;i++){
        await dyes.nth(i).click();
        await page.waitForSelector('#model-actions:not([hidden])');
        assert.equal(await dyes.nth(i).getAttribute('aria-pressed'),'true');
        assert.equal(await light.getAttribute('aria-pressed'),'true');
        const on=await shot();
        await light.click();
        const off=await shot(),delta=await diff(on,off);
        assert(delta.changed>60,'no visible effect '+id);
        if(id===200363||id===217188)assert(delta.eyes>20,'missing eye glow '+id);
        if(id===237737||id===195503)assert(delta.farBlade>220,'missing blade');
        await light.click();
        if(i===3){
          await model.press('ArrowLeft');
          await page.click('#model-actions [data-view=in]');
          await page.click('#model-actions [data-view=reset]');
          const restored=await diff(on,await shot());
          assert(restored.changed<15,'inconsistent reset '+id+' '+restored.changed);
        }
      }
      await page.click('#try');
      const room=page.locator('#wardrobe[data-state=ready]');
      await room.waitFor();
      const preview=room.locator('.wr-model canvas');
      const toggle=room.locator('input[data-fx]:visible').first();
      await toggle.uncheck();
      assert.equal(await preview.getAttribute('data-fx'),'false');
      await toggle.check();
      assert.equal(await preview.getAttribute('data-fx'),'true');
      await room.locator('[data-exit]').click();
      console.log(era,id,'4 dyes, light, orbit, zoom, reset, try-on, return');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
