'use strict';
// Render local 16:9 thumbnails from the exact validated model, never from the icon.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const origin='http://127.0.0.1:'+Number(process.argv[2]||55812);
const dest=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-refresh','appearance','gallery');
async function start(){
  fs.mkdirSync(dest,{recursive:true});
  const items=(await (await fetch(origin+'/catalog.json')).json()).items.filter(r=>r.expanded);
  const all=items.flatMap(row=>row.variants.filter(v=>!v.poster).map(v=>({row,v})));
  const priority=({v})=>['基础','普通'].includes(v.difficulty)?0:1;
  all.sort((a,b)=>priority(a)-priority(b));
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  let completed=0,failed=0;
  async function worker(){
    const p=await browser.newPage({reducedMotion:'reduce'});
    await p.route(origin+'/capture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><body></body>'}));
    await p.goto(origin+'/capture');
    await p.evaluate(async()=>{
      const {createViewer}=await import('/display.js'),{garment}=await import('/clothes.js');
      const host=document.createElement('div'),canvas=document.createElement('canvas');
      canvas.width=384;canvas.height=216;
      host.style.cssText='width:384px;height:216px';
      document.body.replaceChildren(host);
      const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      const bg=ctx.createRadialGradient(192,108,5,192,108,225);
      bg.addColorStop(0,'#334e6a');bg.addColorStop(.66,'#1c2b3e');bg.addColorStop(1,'#111a26');
      window.renderImage=async({row,v})=>{
        const ctrl=new AbortController();
        try{
          const stage=await (v.glb?createViewer:garment)({host,itemId:v.key,metadata:row,capture:true,signal:ctrl.signal,onError:()=>{throw Error('WebGL')}});
          stage.pose(0,0);
          const frame=host.querySelector('canvas');
          ctx.clearRect(0,0,384,216);ctx.drawImage(frame,0,0);
          const pixels=ctx.getImageData(0,0,384,216).data;
          let n=0;
          for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>30)n++;
          if(n<120)throw Error('Empty output');
          ctx.fillStyle=bg;ctx.fillRect(0,0,384,216);ctx.drawImage(frame,0,0);
          return canvas.toDataURL('image/jpeg',.93).split(',')[1];
        }finally{ctrl.abort()}
      };
    });
    while(all.length){
      const next=all.shift();
      try{
        const image=await p.evaluate(x=>window.renderImage(x),next);
        if(!Number.isInteger(next.v.key))throw Error('Key');
        fs.writeFileSync(path.join(dest,next.v.key+'.jpg'),Buffer.from(image,'base64'));
        if((++completed)%50===0)console.log('Rendered '+completed);
      }catch(e){
        console.error(next.v.key,e.message);
        if(++failed>5)throw e;
      }
    }
  }
  try{await Promise.all(Array.from({length:3},worker));}
  finally{await browser.close()}
  console.log('New posters',completed,'failed',failed);
  if(failed)process.exitCode=1;
}
start().catch(e=>{console.error(e);process.exitCode=1});
