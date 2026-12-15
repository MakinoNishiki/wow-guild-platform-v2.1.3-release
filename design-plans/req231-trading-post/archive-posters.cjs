// Render only verified, locally mapped historical models. Handhelds use card-clips.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function run({base,folder,files,rows,hands=new Set(),only=new Set()}){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage();
    await page.route('https://**',r=>r.abort());
    await page.route(base+'studio',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><div id="stage" style="width:1280px;height:720px"></div>'}));
    await page.route(base+'archive-view.js',r=>r.fulfill({contentType:'application/javascript',path:path.join(__dirname,'archive-view.js')}));
    await page.route(base+'models/*.glb',r=>{
      const id=Number(path.basename(r.request().url(),'.glb'));
      return files.has(id)?r.fulfill({path:path.join(folder,files.get(id),id+'.glb')}):r.abort();
    });
    await page.goto(base+'studio');
    await page.evaluate(async()=>{
      const {createViewer}=await import('/js/decorModelViewer.js');
      const {archiveView}=await import('/archive-view.js');
      const host=document.getElementById('stage');
      const surface=document.createElement('canvas');
      surface.width=640;surface.height=360;
      const ctx=surface.getContext('2d',{willReadFrequently:true});
      const bg=ctx.createRadialGradient(315,174,8,320,180,375);
      bg.addColorStop(0,'#2b435d');bg.addColorStop(.66,'#162436');bg.addColorStop(1,'#101722');
      window.paint=async item=>{
        const controller=new AbortController();
        try {
          const view=await createViewer({host,url:'/models/'+item.id+'.glb',metadata:item,signal:controller.signal});
          archiveView(view,item);
          ctx.clearRect(0,0,640,360);
          ctx.drawImage(host.querySelector('canvas'),0,0,640,360);
          const rgba=ctx.getImageData(0,0,640,360).data;
          let pixels=0,edge=0,minX=640,maxX=0,minY=360,maxY=0;
          for(let i=3;i<rgba.length;i+=4) if(rgba[i]>40){
            pixels++;
            const x=(i>>2)%640,y=Math.floor(i/2560);
            minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
            if(i<2560||i>=rgba.length-2560||i%2560===3||i%2560===2559)edge++;
          }
          const w=maxX-minX+1,h=maxY-minY+1;
          ctx.fillStyle=bg;ctx.fillRect(0,0,640,360);
          // A single-slot garment reads better framed around its actual location.
          const part=[230174,230177].includes(item.id)?'头部':item.type;
          const focus=item.outfit&&({'头部':[.14,.44],'肩部':[.22,.56],'脚部':[.845,.43],'靴子':[.845,.43],
            '腕部':[.49,.47],'手部':[.49,.47],'腰部':[.43,.42],'腿部':[.68,.7],'腿部/腿部':[.68,.7],
            '胸部':[.32,.66],'衬衣':[.32,.66]})[part];
          const scale=focus?Math.min(3.4,360/(h*focus[1])):Math.min(560/w,310/h);
          const cx=minX+w/2,cy=minY+h*(focus?focus[0]:.5);
          ctx.imageSmoothingQuality='high';
          ctx.drawImage(host.querySelector('canvas'),320-cx*scale,180-cy*scale,640*scale,360*scale);
          return {pixels,edge,photo:surface.toDataURL('image/jpeg',.94).split(',')[1]};
        } finally {controller.abort()}
      };
    });
    let count=0;
    for(const [id,dir] of files){
      if(hands.has(id)||only.size&&!only.has(id))continue;
      const file=path.join(folder,dir,id+'.jpg');
      if(!only.size&&!process.argv.includes('--redo')&&fs.existsSync(file))continue;
      const row=rows.find(r=>r.id===id);
      const {photo,pixels,edge}=await page.evaluate(row=>window.paint(row),{...row,type:row.clientType||row.type,outfit:dir==='history-worn'?(row.back?'back':'front'):''});
      if(pixels<2500||edge)console.warn(id,row.name,pixels,edge);
      assert(pixels>500,'空封面 '+id);
      fs.writeFileSync(file,Buffer.from(photo,'base64'));
      count++;
    }
    console.log('生成封面',count);
  }finally{await browser.close()}
}
module.exports={run};
if(require.main===module) {
  const {folder}=require('./models.cjs');
  const base='http://127.0.0.1:'+(+process.argv[2]||55741)+'/';
  const {files,rows}=require('./archive.cjs')({strict:true});
  const hands=new Set(require(path.resolve(folder,'../../req229',path.basename(folder),'public/effects/index.json')).hands.map(i=>i.id));
  const only=new Set(process.argv.slice(3).map(Number).filter(Boolean));
  run({base,folder,files,rows,hands,only}).catch(e=>{console.error(e);process.exitCode=1});
}
