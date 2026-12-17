'use strict';
// Produce the gallery from the real preview path. Compare identical poses so
// that idle movement alone cannot cause the lighting check to pass.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const {out,guard}=require('./build-models.cjs');
const origin='http://127.0.0.1:'+(Number(process.argv[2])||55759);
async function run(){
  const dest=path.join(out,'fx');
  guard(dest);
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
    page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())});
    await page.route(origin+'/capture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><body></body>'}));
    await page.goto(origin+'/capture');
    const inputs=await page.evaluate(async()=>{
      const {items,enhanced}=await (await fetch('/catalog.json')).json();
      if(!enhanced)throw Error('Requires the full preview');
      const {createViewer}=await import('/display.js');
      const {garment}=await import('/clothes.js');
      const host=document.createElement('div'),canvas=document.createElement('canvas');
      canvas.width=640;canvas.height=360;
      host.style.cssText='width:640px;height:360px';
      document.body.replaceChildren(host);
      const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      const bg=ctx.createRadialGradient(315,174,8,320,180,380);
      bg.addColorStop(0,'#334e6a');bg.addColorStop(.66,'#1c2b3e');bg.addColorStop(1,'#111a26');
      function sample(stage,t,on){
        stage.setEffects(on);stage.pose(t,0);
        ctx.fillStyle=bg;ctx.fillRect(0,0,640,360);
        ctx.drawImage(host.querySelector('canvas'),0,0,640,360);
        return ctx.getImageData(0,0,640,360).data;
      }
      window.poster=async({row,v})=>{
        const ctrl=new AbortController();
        try {
          const stage=await (v.glb?createViewer:garment)({host,itemId:v.key,metadata:row,
            capture:true,signal:ctrl.signal,onError:()=>{throw Error('Lost WebGL')}});
          if(stage.missing||Boolean(stage.layers)===v.cloth)throw Error('Unexpected effect layers '+v.key);
          const changes=[];let best=-1,jpeg,time;
          for(const t of [.12,.68,1.2,1.84,2.48,3.14]){
            const off=sample(stage,t,false),on=sample(stage,t,true);
            let count=0,energy=0;
            for(let i=0;i<on.length;i+=4){
              const d=Math.max(Math.abs(off[i]-on[i]),Math.abs(off[i+1]-on[i+1]),Math.abs(off[i+2]-on[i+2]));
              if(d>=6)count++;
              energy+=d;
            }
            changes.push(count);
            if(energy>best){best=energy;time=t;jpeg=canvas.toDataURL('image/jpeg',.96).split(',')[1]}
          }
          sample(stage,time,false);
          const plain=canvas.toDataURL('image/jpeg',.96).split(',')[1];
          // Capture a gentle back-and-forth scrub, so there is no jump when
          // the preview loops even if its material and pose periods differ.
          const loop=[];
          stage.setEffects(true);
          for(let frame=0;frame<25;frame++){
            const phase=frame*Math.PI/24;
            stage.pose(time+1.04*(1-Math.cos(phase)),.38*Math.sin(phase));
            ctx.fillStyle=bg;ctx.fillRect(0,0,640,360);
            ctx.drawImage(host.querySelector('canvas'),0,0,640,360);
            loop.push(canvas.toDataURL('image/jpeg',.94).split(',')[1]);
          }
          return {jpeg,plain,loop,changes,time};
        }finally{ctrl.abort()}
      };
      return items.flatMap(row=>row.variants.filter(v=>v.key).map(v=>({row,v})));
    });
    assert.equal(inputs.length,24);
    const frames=[],seen=new Set();
    for(const input of inputs){
      const {jpeg,plain,loop,changes,time}=await page.evaluate(input=>window.poster(input),input);
      const {key,difficulty}=input.v;
      console.log(key,input.row.name,difficulty,changes.join(','),time);
      // Pulsing layers can be below the threshold at the dim end of the track.
      assert(jpeg&&(input.v.cloth?Math.max(...changes)===0:Math.max(...changes)>0),'Incorrect glow '+key);
      const bytes=Buffer.from(jpeg,'base64');
      const sha=createHash('sha256').update(bytes).digest('hex');
      assert(!seen.has(sha),'Repeated poster '+key);
      const movie=execFileSync('ffmpeg',['-v','error','-f','image2pipe','-framerate','12','-c:v','mjpeg','-i','pipe:0',
        '-vf','scale=384:216:flags=lanczos,format=yuv420p','-c:v','libwebp_anim','-quality','86','-compression_level','3',
        '-loop','0','-f','webp','pipe:1'],{windowsHide:true,maxBuffer:8<<20,
        input:Buffer.concat([...loop,...loop.slice(1,-1).reverse()].map(b=>Buffer.from(b,'base64')))});
      assert(movie.includes('ANIM')&&movie.includes('ANMF'),'Static movie '+key);
      seen.add(sha);frames.push({key,bytes,plain:Buffer.from(plain,'base64'),movie,changes,time,sha});
    }
    assert.deepEqual(errors,[]);
    for(const {key,bytes,plain,movie} of frames){
      fs.writeFileSync(path.join(dest,key+'-lit.jpg'),bytes);
      fs.writeFileSync(path.join(dest,key+'-plain.jpg'),plain);
      fs.writeFileSync(path.join(dest,key+'-motion.webp'),movie);
    }
    fs.writeFileSync(path.join(dest,'poster-checks.json'),JSON.stringify(frames.map(({bytes,plain,movie,...row})=>row),null,2));
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
