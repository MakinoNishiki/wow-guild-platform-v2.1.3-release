'use strict';
// Exercise both real controls at the reported viewport. Compare only canvas
// pixels, never the text or button that already changed in the broken version.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const origin='http://127.0.0.1:'+Number(process.argv[2]||55759);
const room='#wardrobe[data-state=ready]';

async function verify(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    // Freeze at t=0. Neither avatar animation nor a steadier hand can fake a pass.
    const page=await browser.newPage({viewport:{width:809,height:909},reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>{
      // Keep the last frame readable for this test only.
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,options){
        return get.call(this,kind,kind==='webgl2'?{...options,preserveDrawingBuffer:true}:options);
      };
    });
    async function check(canvas,toggle){
      async function compare(save){
        return canvas.evaluate((source,save)=>{
          const {width,height}=source;
          const copy=document.createElement('canvas');
          copy.width=width;copy.height=height;
          const ctx=copy.getContext('2d');
          ctx.drawImage(source,0,0);
          const pixels=ctx.getImageData(0,0,width,height).data;
          if(save){source.lit=pixels;return}
          let count=0;
          const lit=source.lit;
          for(let i=0;i<pixels.length;i+=4){
            const delta=Math.max(...[0,1,2].map(c=>Math.abs(pixels[i+c]-lit[i+c])));
            if(delta>=24)count++;
          }
          return count;
        },save);
      }
      await compare(true);
      await toggle.click();
      const count=await compare(false);
      assert(count>=64,'Not enough visible changes: '+count);
      await toggle.click();
      assert.equal(await compare(false),0,'Changing light moved the character or left a residual effect');
      return count;
    }
    for(const source of [311827,311828,311829,311830]){
      await page.goto(origin+'/#/item/281238/'+source);
      const detail=page.locator('#model canvas[data-equipment*="1'+source+'"]');
      await detail.waitFor();
      const single=await check(detail,page.locator('#light'));
      await page.click('#try');
      const avatar=page.locator(room+' .wr-model canvas[data-equipment*="1'+source+'"]');
      await avatar.waitFor();
      const dressed=await check(avatar,page.locator(room+' .wr-end [data-fx]'));
      console.log(source,{single,dressed});
      await page.click('#wardrobe [data-exit]');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1});
