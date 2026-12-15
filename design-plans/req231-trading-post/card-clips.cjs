// Prepare a local poster + muted 4s product loop from the existing preview.
'use strict';
const fs=require('node:fs'), path=require('node:path'), {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {folder}=require('./models.cjs');
const base='http://127.0.0.1:'+(+process.argv[2]||55741)+'/';
const archive=require('./archive.cjs')({strict:true});
const historical=process.argv.includes('--archive');
const covers=process.argv.includes('--covers');
const requested=process.argv.slice(3).filter(s=>/^\d+$/.test(s)).map(Number);
const only=new Set(requested);
const missingOnly=process.argv.includes('--missing');
const fps=20, frames=4*fps;
async function prepare() {
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage();
    page.on('pageerror',e=>console.warn(e.message));
    await page.route('https://**',r=>r.abort());
    await page.route(base+'studio',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.goto(base+'studio');
    const hands=await page.evaluate(async()=>{
      document.body.replaceChildren();
      const {createViewer}=await import('/display.js');
      const host=document.createElement('div');
      host.style.cssText='width:640px;height:360px';
      document.body.append(host);
      const surface=document.createElement('canvas');
      surface.width=640;surface.height=360;
      const ctx=surface.getContext('2d',{alpha:false});
      const bg=ctx.createRadialGradient(315,174,8,320,180,375);
      bg.addColorStop(0,'#2b435d');bg.addColorStop(.66,'#162436');bg.addColorStop(1,'#101722');
      let stage,ctrl,canvas;
      window.setup=async item=>{
        ctrl?.abort();
        ctrl=new AbortController();
        stage=await createViewer({itemId:item.id,metadata:item,host,signal:ctrl.signal,capture:true});
        if(stage.missing)throw Error('缺少效果资源');
        canvas=host.querySelector('canvas');
        return stage.layers;
      };
      window.paint=(u)=>{
        // Longer tracks sample a reversible 4s window.
        const phase=u*Math.PI*2;
        stage.pose(window.period===4?u*4:2*(1-Math.cos(phase)),phase);
        ctx.fillStyle=bg;ctx.fillRect(0,0,640,360);
        ctx.save();
        ctx.filter='blur(14px)';ctx.globalAlpha=.23;ctx.globalCompositeOperation='screen';
        ctx.drawImage(canvas,0,0);
        ctx.restore();
        ctx.drawImage(canvas,0,0);
        return surface.toDataURL('image/jpeg',.954).split(',')[1];
      };
      return (await (await fetch('/wardrobe/effects/index.json')).json()).hands;
    });
    for(const item of hands){
      const {id}=item;
      if(!!item.archive!==historical)continue;
      if(only.size&&!only.has(id)) continue;
      const dir=historical?path.join(folder,archive.files.get(id)):folder;
      if(covers&&!requested.length&&fs.existsSync(path.join(dir,id+'.jpg'))) continue;
      if(!covers&&missingOnly&&['.mp4','-lit.jpg'].every(ext=>fs.existsSync(path.join(dir,id+ext)))) continue;
      const count=await page.evaluate(async row=>{
        window.period=[248830,248827].includes(row.id)?0:4;
        return await window.setup(row);
      },item);
      if(covers){
        const cover=Buffer.from(await page.evaluate(()=>window.paint(0)),'base64');
        assert(cover.length>4000,'空封面 '+id);
        fs.writeFileSync(path.join(dir,id+'.jpg'),cover);
        console.log(id,item.name,cover.length);
        continue;
      }
      const temp=path.join(dir,id+'.partial.mp4');
      const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-threads','3','-vcodec','libx264','-pix_fmt','yuv420p','-crf','18','-preset','medium','-movflags','+faststart',temp],{windowsHide:true,stdio:['pipe','ignore','inherit']});
      const finished=once(proc,'close');
      let poster;
      try {
        for(let f=0;f<frames;f++){
          const data=Buffer.from(await page.evaluate(t=>window.paint(t),f/frames),'base64');
          if(!f)poster=data;
          if(!proc.stdin.write(data))await once(proc.stdin,'drain');
        }
      } finally {proc.stdin.end()}
      assert.equal((await finished)[0],0,'编码失败');
      assert(fs.statSync(temp).size>4000);
      fs.writeFileSync(path.join(dir,id+'-lit.jpg'),poster);
      fs.renameSync(temp,path.join(dir,id+'.mp4'));
      console.log(id,item.name,count?'叠加材质':'转动',fs.statSync(path.join(dir,id+'.mp4')).size);
    }
  } finally {await browser.close()}
}
prepare().catch(err=>{console.error(err);process.exitCode=1})
