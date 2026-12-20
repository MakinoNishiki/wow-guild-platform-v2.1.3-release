'use strict';
// Exercise the actual WebGL surface. The hilt/guard bands refer to the stock
// front perspective of item 2801, not to arbitrary swords. No game assets here.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]||55878);
assert(Number.isInteger(port)&&port>0&&port<65536);
const base='http://127.0.0.1:'+port+'/';

async function inspect(){
  const {createIllusionViewer}=await import('/illusion-viewer.js');
  const data=await (await fetch('/illusion-preview.json')).json();
  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;width:640px;height:320px';
  document.body.appendChild(host);
  const viewer=await createIllusionViewer({host,data,signal:new AbortController().signal});
  const canvas=host.querySelector('canvas');
  const target=document.createElement('canvas');
  target.width=640;target.height=320;
  const ctx=target.getContext('2d',{willReadFrequently:true});
  const pixels=()=>ctx.getImageData(0,0,target.width,target.height).data;
  const sample=(id,t)=>{
    if(!viewer.paintPreview(id,target,t))throw Error('Missing preview '+id);
    return pixels();
  };
  try {
    viewer.setEffects(false);
    ctx.drawImage(canvas,0,0);
    const raw=pixels();
    const valid=[];
    for(let i=0;i<raw.length;i+=4)if(raw[i+3]===255)valid.push(i);
    const x=i=>(i/4)%target.width;
    const xs=valid.map(x),left=Math.min(...xs),right=Math.max(...xs);
    // Compare only solid weapon pixels and leave space on each side of the
    // joints. Lens, yaw, elapsed time, viewport and light must not change.
    const bands=[[.055,.214],[.27,.35],[.46,.90]].map(([a,b])=>
      valid.filter(i=>x(i)>=left+(right-left)*a&&x(i)<left+(right-left)*b));
    const coverage=frame=>bands.map(indices=>indices.reduce((n,i)=>{
      const d=Math.max(...[0,1,2].map(j=>Math.abs(frame[i+j]-raw[i+j])));
      return n+(d>8?1:0);
    },0)/indices.length);
    // Compare material-only variants with their matching particle versions.
    // Same camera and clock isolates the added aura from the shared surface.
    const checks=[];
    for(const [plain,full] of [[68,67],[69,70]]){
      await viewer.prepare(plain);
      await viewer.prepare(full);
      const pos=i=>(x(i)-left)/(right-left);
      const metal=bands[2].filter(i=>raw[i+1]>120);
      let change=0,weighted=0,dark=0,retained=0,total=0;
      for(const time of [0,.31,1.13,2.3,3.7]){
        const a=sample(plain,time),b=sample(full,time);
        for(const i of metal){
          total++;
          if(a[i+1]<45)dark++;
          if(a[i+1]>raw[i+1]*.68&&a[i]>raw[i]*.66)retained++;
        }
        for(let i=0;i<a.length;i+=4){
          const c=full===70?1:0;
          const delta=Math.abs(a[i+c]*a[i+3]-b[i+c]*b[i+3])/255;
          if(delta>4){weighted+=pos(i)*delta;change+=delta}
        }
      }
      checks.push({full,center:weighted/change,dark:dark/total,retained:retained/total});
    }
    // Same-camera checks from the CN dressing room, not a screenshot match.
    // Position the strongest off-sword glow relative to pommel and point.
    const fidelity=[];
    for(const id of [98,62,78,80,103,92]){
      await viewer.prepare(id);
      const grip=bands[0].filter(i=>raw[i]>raw[i+1]+12);
      let energy=0,moment=0,redHaze=0,brown=0,blue=0,sparks=0,lit=0;
      const times=[0,.31,1.13,2.3,3.7];
      for(const t of times){
        const f=sample(id,t);
        for(const i of grip)if(f[i]>f[i+1]&&f[i]>f[i+2])brown++;
        for(const i of valid)if(f[i+2]>f[i]+46)blue++;
        for(const i of bands[2]){
          if(id===80&&f[i]>185&&f[i]-f[i+1]>50)lit++;
          if(id===98&&f[i+1]>155&&f[i+1]-f[i]>24)lit++;
        }
        if(id!==98&&id!==62)continue;
        for(let i=0;i<f.length;i+=4){
          if(raw[i+3])continue;
          const a=f[i+3]/255,pos=(x(i)-left)/(right-left);
          if(id===62&&(f[i]-f[i+2])*a>10)redHaze++;
          const bright=(f[i+1]-f[i+2])*a;
          if(pos>.5&&pos<1&&bright>12)sparks++;
          if(bright>80){energy+=bright;moment+=bright*pos}
        }
      }
      fidelity.push({id,center:energy?moment/energy:null,redHaze,sparks,lit:lit/(bands[2].length*times.length),
        brown:brown/(grip.length*times.length),blue:blue/(valid.length*times.length)});
    }
    // Only the five elemental weapon kits use the blade boundary. Include
    // the wrap next to the guard, and sample the surrounding plume separately
    // so a moving sprite can't hide behind a "still brown" surface check.
    const primal=[],wrap=valid.filter(i=>x(i)>left+.035*(right-left)&&x(i)<left+.315*(right-left));
    const beside=[];
    for(let i=0;i<raw.length;i+=4){
      if(!raw[i+3]&&x(i)>=left&&x(i)<left+.29*(right-left))beside.push(i);
    }
    for(const id of [78,79,80,81,83]){
      await viewer.prepare(id);
      let stained=0,haze=0,visible=0;
      for(const t of [0,.13,.31,.63,.89,1.13,1.51,2.3,3.7,5.72]){
        const f=sample(id,t);
        const changed=i=>Math.max(Math.abs(f[i]-raw[i]),Math.abs(f[i+1]-raw[i+1]),Math.abs(f[i+2]-raw[i+2]))>8;
        stained=Math.max(stained,wrap.filter(changed).length);
        haze=Math.max(haze,beside.filter(i=>f[i+3]>8).length);
        visible=Math.max(visible,bands[2].filter(changed).length);
      }
      primal.push({id,stained,haze,visible});
    }
    const rows=[];
    for (const {id,name,kitId} of data.deferred) {
      if(!kitId)continue;
      await viewer.prepare(id);
      const frames=[0,.31,1.13].map(t=>coverage(sample(id,t)));
      const fractions=bands.map((_,i)=>+Math.max(...frames.map(f=>f[i])).toFixed(3));
      rows.push({id,name,grip:fractions[0],guard:fractions[1],blade:fractions[2]});
    }
    return {counts:bands.map(a=>a.length),rows,checks,fidelity,primal};
  }finally{viewer.destroy();host.remove()}
}

async function checkParticles(){
  const {createIllusionViewer}=await import('/illusion-viewer.js');
  const data=await (await fetch('/illusion-preview.json')).json();
  let emitters=0,cuts=0,gains=0;
  const capped=new Set(),normal=new Set(),cut=new Set(),boost=new Set();
  for(const header of [...data.illusions,...data.deferred]){
    const f=header.emitters?header:await(await fetch('/illusions/fx-'+header.id+'.json')).json();
    if(f.id===62&&(!f.kit?.edge||f.parts.length))throw Error('Legacy smoke on edge kit');
    if(f.id===98&&!(f.parts[0].anchors[0]===0&&f.parts[0].guardOffset<0))throw Error('Missing guard binding');
    if(f.id===101&&f.parts[0].anchors[0]!==4)throw Error('Lost reverse sheath');
    for(const part of f.parts||[f])for(const e of part.emitters){
      emitters++;
      if(e.alphaCutoff){
        if(e.alphaCutoff.some(([t,v],i,keys)=>!(v>=0&&v<=1&&t>=0&&t<=1&&(!i||keys[i-1][0]<=t))))throw Error('Bad cutoff '+f.name);
        cuts++;cut.add(f.id);
      }
      if(e.colorMult!==undefined){gains++;boost.add(f.id)}
      if(!(e.flags&0x4000000))continue;
      const unit=(part.scale??1)*(part.whole?1:data.weapon.attachments[0].scale);
      const v=e.scaleVariation;
      for(const [,w,h] of e.scales){
        const size=unit*Math.max(...e.twinkle.slice(2));
        if(size*Math.max(w,h)>.32)normal.add(f.id);
        if(size*Math.max(w*(1+v[0]),h*(1+(v[1]>0&&v[1]<=1?v[1]:v[0])))>.32)capped.add(f.id);
      }
    }
  }
  // Isolate the size curve: two identical emitted sprites differ only in one
  // flag. Both should reach the same width and double when the curve doubles.
  // Regenerate the same frame with an EXP2 threshold to test discard order.
  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;width:640px;height:320px';
  document.body.append(host);
  const src=data.illusions.find(f=>f.id===4),stub=src.emitters[0];
  // Place the test sprite above the guard to avoid measuring blade occlusion.
  const patch=document.createElement('canvas');
  patch.width=patch.height=32;
  const c=patch.getContext('2d');
  c.fillStyle='rgba(255,255,255,0.8)';c.fillRect(0,0,32,32);
  data.textures[stub.texture]=patch.toDataURL();
  data.deferred=[];
  data.illusions=[0,1,2,3].map(i=>({
    id:i+1,anchors:[2],emitters:[{...stub,flags:i===0?0:0x4000000,kind:1,position:[0,.24,0],
      blend:2,cols:1,rows:1,masks:null,scroll:null,lifetime:1,rate:1,rateTrack:null,enabled:null,
      gravity:0,gravityZ:0,speed:0,length:0,width:0,baseSpin:0,spinSpeed:0,spinJitter:0,baseJitter:0,
      colors:[[0,1,1,1]],alphas:[[0,.2]],frames:[],scaleVariation:[0,0],twinkle:[0,1,1,1],
      scales:[[0,i===2?.18:.36,.06]],alphaCutoff:i===3?[[0,.9]]:[[0,.5]]}]
  }));
  // Identical origin with and without a circular spread. A half-disc
  // implementation reaches only one end of the horizontal diameter.
  for(const radius of [0,.125]){
    const id=data.illusions.length+1;
    data.illusions.push({id,anchors:[2],emitters:[{...data.illusions[0].emitters[0],
      kind:2,verticalRange:Math.PI,horizontalRange:0,orientation:null,
      width:radius,length:radius,rate:radius?96:1,scales:[[0,.008,.008]]}]});
  }
  const viewer=await createIllusionViewer({host,data,signal:new AbortController().signal});
  const widths=[],spread=[];
  try{
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=320;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    for(let id=1;id<=4;id++){
      viewer.paintPreview(id,canvas,0);
      const buf=ctx.getImageData(0,0,640,320).data;
      const points=[];
      for(let y=0;y<320;y++){
        let count=0;
        for(let x=0;x<640;x++){
          const alpha=buf[4*(640*y+x)+3];
          if(alpha>30&&alpha<50)count++;
        }
        if(count>12)points.push(count);
      }
      widths.push(Math.max(0,...points));
    }
    for(const id of [5,6]){
      viewer.paintPreview(id,canvas,0);
      const buf=ctx.getImageData(0,0,640,320).data;
      let min=640,max=-1;
      for(let p=0;p<640*320;p++){
        const alpha=buf[4*p+3];
        if(alpha>30&&alpha<210&&buf[4*p]>245&&buf[4*p+2]>245){
          min=Math.min(min,p%640);max=Math.max(max,p%640);
        }
      }
      if(max<min)throw Error('Missing ring probe '+id);
      spread.push([min,max]);
    }
  }finally{viewer.destroy();host.remove()}
  return {emitters,cuts,gains,capped:[...capped],normal:[...normal],cut:[...cut],boost:[...boost],widths,spread};
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base);
    const {counts,rows,checks,fidelity,primal}=await page.evaluate(inspect);
    console.table(primal);
    for(const r of primal){
      assert(r.stained===0 && r.haze===0,'Elemental effect on the hilt of '+r.id);
      assert(r.visible>counts[2]*.60,'Missing blade effect on '+r.id);
    }
    console.table(fidelity);
    const [fel,edge,...veils]=fidelity;
    assert(fel.center>.12&&fel.center<.28&&fel.sparks>50,'Fel rift or blade sparks misplaced');
    assert(edge.redHaze===0&&edge.blue>.8,'Void Edge must be blue without red smoke');
    for(const r of fidelity.filter(f=>f.id===98||f.id===80))
      assert(r.lit>.015&&r.lit<.85,'Missing or uniform blade reflections on '+r.id);
    for(const r of [fel,...veils])assert(r.brown>.60,'Lost grip texture on '+r.id);
    console.table(checks);
    const [red,mist]=checks;
    assert(red.center>.52&&red.center<.75&&mist.center>.32&&mist.center<.50,'Misplaced aura');
    assert(red.retained>.45,'Blade underlying the red fan is obscured');
    assert(mist.dark>.12&&mist.retained>.12,'Missing black and silver contrast');
    const stats=await page.evaluate(checkParticles);
    console.log(stats);
    assert.deepEqual([stats.emitters,stats.cuts,stats.gains],[298,28,2]);
    assert.deepEqual(stats.boost,[98]);
    assert.equal(stats.cut.length,12);
    const [plain,marked,half,cut]=stats.widths;
    const [[a,b],[l,r]]=stats.spread;
    assert(a-l>30&&r-b>30&&Math.abs((a-l)-(r-b))<6,'Ring missing one side');
    assert(plain>100&&plain===marked&&Math.abs(marked-2*half)<5&&cut===0,'Incorrect particle size or cutoff');
    assert(counts.every(n=>n>100),'Cannot identify the bare model');
    assert.equal(rows.length,31);
    assert.equal(rows.filter(r=>r.id>=65&&r.id<=72).length,8);
    console.log('Solid pixels (grip, guard, blade)',counts);
    console.table(rows);
    assert.deepEqual(errors,[]);
    for(const r of rows){
      if(primal.some(p=>p.id===r.id)){
        assert(r.grip===0 && r.guard<.05 && r.blade>.60,'Incorrect blade-only coverage on '+r.name);
      }else assert(r.grip>.60 && r.guard>.60 && r.blade>.60,'Missing whole-weapon coverage on '+r.name);
    }
    console.log('OK material coverage on 5 blade-only and 26 whole-weapon kits');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
