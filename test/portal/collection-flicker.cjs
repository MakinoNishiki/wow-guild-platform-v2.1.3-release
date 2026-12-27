'use strict';
// BUG-192: a still screenshot (or reduced motion) misses alternating depth failures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]);
assert(Number.isInteger(port)&&port>1024&&port<65536);
const base='http://127.0.0.1:'+port;

async function measure(canvas,front){
  return canvas.evaluate(async(c,front)=>{
    const w=c.width,h=c.height,gl=c.getContext('webgl2');
    // Read the rendered canvas in the same RAF as the preview, before compositing.
    const n=w*h,frames=40,pixels=new Uint8Array(n*4);
    const history=[new Uint8Array(n),new Uint8Array(n),new Uint8Array(n)];
    const changes=new Uint8Array(n);
    let lit=0,moving=0,reversals=0;
    for(let i=0;i<frames;i++){
      await new Promise(requestAnimationFrame);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const prev=history[(i+2)%3],older=history[(i+1)%3],now=history[i%3];
      for(let j=0;j<n;j++){
        const k=j*4,x=(j%w-w/2)/h,y=1-((j/w)|0)/h;
        const luma=(77*pixels[k]+150*pixels[k+1]+29*pixels[k+2])>>8;
        now[j]=luma;
        if(luma>180&&pixels[k]>190)lit++;
        if(i&&Math.abs(luma-prev[j])>10)moving++;
        // Human front crop, blade tips below the moving smoke. Other views
        // use the entire canvas so a rotation cannot hide the problem.
        if(front&&(Math.abs(x)<.21||Math.abs(x)>.48||y<.44||y>.65))continue;
        const a=prev[j]-older[j],b=prev[j]-luma;
        if(i>=2&&Math.abs(a)>=30&&Math.abs(b)>=30&&a*b>0){
          changes[j]++;reversals++;
        }
      }
    }
    let hotspots=0;
    for(const count of changes)if(count>=10)hotspots++;
    return {lit:Math.round(lit/frames),moving:Math.round(moving/(frames-1)),
      reversals,hotspots,area:n};
  },front);
}
async function run(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1050,height:960},reducedMotion:'no-preference'});
    const errors=[],failures=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await page.goto(base+'/library/collection/?era=tww1#/item/212027/222317');
    const model=page.locator('#model canvas[data-fx=true]');
    async function check(label,canvas,front=false){
      const m=await measure(canvas,front);
      console.log(label,m);
      assert(m.lit>12&&m.moving>10,'Expected illuminated and animated armour: '+label);
      if(m.hotspots>Math.max(5,m.area*.0001)||front&&m.reversals>m.area*.003)
        failures.push(label);
    }
    const light=page.locator('#light');
    await light.waitFor();
    for(const source of [222317,222316,194537,222315]){
      const dye=page.locator('#dyes .dye[data-source="'+source+'"]');
      if(await dye.getAttribute('aria-pressed')!=='true')await dye.click();
      await page.waitForSelector('#model-actions:not([hidden])');
      assert.equal(await dye.getAttribute('aria-pressed'),'true');
      await check(String(source),model,true);
      if(source!==222316)continue;
      for(let i=0;i<4;i++)await page.click('#model-actions [data-view=in]');
      await check('heroic zoom',model);
      const box=await model.boundingBox();
      await page.mouse.move(box.x+box.width*.2,box.y+box.height*.5);
      await page.mouse.down();
      await page.mouse.move(box.x+box.width*.2+box.height*.45,box.y+box.height*.5,{steps:8});
      await page.mouse.up();
      await check('heroic rotated',model);
      await page.click('#model-actions [data-view=reset]');
      await light.click();
      await page.waitForSelector('#model canvas[data-fx=false]');
      await light.click();
      await check('heroic restored',model,true);
    }
    await page.click('#try');
    const room=page.locator('#wardrobe[data-state=ready]');
    await room.waitFor();
    await room.locator('[data-view=back]').click();
    await check('fitting room',room.locator('.wr-model canvas[data-fx=true]'));
    await room.locator('[data-exit]').click();
    // The same coplanar pass occurs on a second pair of shoulders, belt
    // and helm. Do not apply shoulder pixel bounds to other equipment.
    for(const [id,sources] of [
      [212429,[194820,194819,194821,194822]],
      [225580,[221113,221112,221114,221115]],
      [212029,[222329,194539,222330,222331]]
    ]){
      await page.goto(base+'/library/collection/?era=tww1#/item/'+id+'/'+sources[0]);
      await light.waitFor();
      for(const source of sources){
        const dye=page.locator('#dyes .dye[data-source="'+source+'"]');
        if(await dye.getAttribute('aria-pressed')!=='true')await dye.click();
        await page.waitForSelector('#model-actions:not([hidden])');
        assert.equal(await dye.getAttribute('aria-pressed'),'true');
        await check(id+'/'+source,model);
      }
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(failures,[],'Rapid light reversals on armour: '+failures.join(', '));
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
