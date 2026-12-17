'use strict';
// Run against the enhanced preview with node design-plans/req228-collection/verify-camera.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:55759';
const ready='#wardrobe[data-state="ready"] .wr-model canvas';
const near=(a,b)=>Math.abs(a-b)<1e-6;

async function verify(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname!=='/wardrobe/viewer.js')return route.continue();
      // Observe the final projection in this browser only, after outfit framing.
      const response=await route.fetch();
      const body=(await response.text()).replace('renderer.render(scene,camera);',`
        renderer.render(scene,camera);
        canvas.cameraSample={distance:camera.position.distanceTo(orbit.target),zoom:camera.zoom,
          yaw:orbit.getAzimuthalAngle(),pitch:orbit.getPolarAngle()};`);
      return route.fulfill({response,body});
    });
    await page.goto(origin+'/');
    await page.click('[data-item="280799"]');
    await page.click('[data-source="311586"]');
    await page.click('#try');
    const canvas=page.locator(ready);
    const sample=()=>canvas.evaluate(c=>c.cameraSample);
    const button=op=>page.click('#wardrobe [data-view="'+op+'"]');
    async function body(id){
      await page.locator(ready+'[data-character="'+id+'"]').waitFor();
      assert((await canvas.getAttribute('data-equipment')).split(',').includes('1311586'));
    }
    async function rotate(label,tilt=false){
      const {x,y,width,height}=await canvas.boundingBox();
      const start=x+width/2,mid=y+height/2;
      const frames=[await sample()];
      await page.mouse.move(start,mid);
      await page.mouse.down();
      // OrbitControls maps a horizontal drag of one canvas height to a full turn.
      for(let i=1;i<=24;i++){
        const dy=tilt?Math.sin(i*Math.PI/12)*height*.10:0;
        await page.mouse.move(start+height*i/24,mid+dy);
        frames.push(await sample());
      }
      await page.mouse.up();
      frames.push(await sample());
      const first=frames[0];
      const range=key=>[Math.min(...frames.map(f=>f[key])),Math.max(...frames.map(f=>f[key]))];
      const [min,max]=range('distance'),[low,high]=range('zoom');
      console.log(label,{distance:[min,max],zoom:[low,high]});
      assert(frames.some(f=>Math.cos(f.yaw-first.yaw)<-.99),'No half-turn detected');
      assert(Math.cos(frames.at(-1).yaw-first.yaw)>.99,'Incomplete turn');
      if(tilt)assert(frames.some(f=>Math.abs(f.pitch-first.pitch)>.4),'No tilt detected');
      assert(near(min,max)&&near(low,high),label+' changed the camera scale during rotation');
    }
    await body('1-0');
    const initial=await sample();
    await rotate('Human 1');
    await button('in');
    const closer=await sample();
    assert(closer.distance<initial.distance);
    await rotate('Zoomed in',true);
    await button('out');
    const farther=await sample();
    assert(farther.distance>closer.distance);
    await canvas.hover();
    await page.mouse.wheel(0,120);
    await page.waitForFunction(({ready,d})=>document.querySelector(ready)?.cameraSample.distance>d,
      {ready,d:farther.distance*1.01});
    await rotate('Wheel zoom');
    await button('reset');
    const reset=await sample();
    for(const key of ['distance','zoom','yaw','pitch'])assert(near(initial[key],reset[key]),'Reset '+key);
    await page.selectOption('#wr-race','22');
    await body('22-0');
    await page.click('#wardrobe [data-sex="1"]');
    await body('22-1');
    await rotate('Worgen 2',true);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1});
