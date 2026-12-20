'use strict';
// node verify-single-illusions.cjs [55759] [external/report.json]
// Only the local preview is allowed. Keep frames, textures and models in memory.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const port=Number(process.argv[2]||55759);
const base='http://127.0.0.1:'+port+'/';
const url=base+'#/illusions';
const report={port,measurements:[],errors:[]};
const sorted=ids=>[...ids].sort((a,b)=>a-b);

function reportFile(file){
  if(!file)return;
  const dir=fs.realpathSync(path.dirname(file));
  const relative=path.relative(fs.realpathSync(path.join(__dirname,'../..')),dir);
  assert(path.isAbsolute(relative)||relative==='..'||relative.startsWith('..'+path.sep),'Report must be outside the repository');
  assert(path.extname(file)==='.json','Expected an external JSON report path');
  assert(!fs.existsSync(file),'Choose a new report path');
  return path.join(dir,path.basename(file));
}

function inventory(catalog,pack){
  const rows=catalog.illusions;
  const groups=new Map();
  for(const row of rows){
    const key=row.visualId+'-'+row.name;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  const candidates=rows.filter(r=>!r.kits.length&&r.models.length===1);
  const byId=new Map(candidates.map(r=>[r.id,r]));
  const packaged=new Map(pack.illusions.map(r=>[r.id,r]));
  const complete=new Set([...packaged.keys(),...(pack.deferred||[]).map(r=>r.id)]);
  const absent=[...groups.values()].filter(group=>group.every(r=>!complete.has(r.id)));
  Object.assign(report,{
    catalogBuild:catalog.build,previewBuild:pack.build,records:rows.length,appearances:groups.size,
    candidates:candidates.length,packaged:pack.illusions.length,
    missingCandidates:candidates.filter(r=>!packaged.has(r.id)).map(r=>r.id),
    uncovered:absent.map(group=>({name:group[0].name,ids:group.map(r=>r.id),visualId:group[0].visualId,
      models:group[0].models.length,kits:group[0].kits.length}))
  });
  console.log('Catalogue, appearances, candidates, packaged, uncovered:',rows.length,groups.size,candidates.length,packaged.size,absent.length);
  assert.deepEqual([rows.length,groups.size,candidates.length],[84,83,33],'Review catalogue baseline');
  assert(rows.every(r=>!r.classMask && r.channels.length && !/待核实|未列出|^商贩$|^节日$|^学习物品/.test(r.source)));
  for(const [id,factors] of [[24,[8,1,10.1,4.5]],[26,[8,.5,7,3]],[36,[5]],[57,[11.5]],[58,[.05,25]],[63,[8]]]){
    assert.deepEqual(packaged.get(id).emitters.map(e=>+e.twinkle[2].toFixed(2)),factors,'Incorrect layer scale '+id);
  }
  assert.equal(packaged.size,pack.illusions.length,'Repeated preview ID');
  assert.equal(pack.weapon.id,2801);
  assert.equal(pack.weapon.name,'汉娜之刃');
  assert.equal(pack.weapon.attachments.length,5);
  for(const fx of pack.illusions){
    const row=byId.get(fx.id);
    assert(row,'Not a single model without kits: '+fx.id);
    assert.deepEqual([fx.name,fx.visualId,fx.modelId],[row.name,row.visualId,row.models[0]],'Wrong model for '+row.name);
    assert(fx.emitters.length||fx.meshes?.length,'No effect layers for '+row.name);
    assert(fx.emitters.every(e=>pack.textures[e.texture]),'Missing emitter textures for '+row.name);
  }
  return packaged;
}

// Same raw RGBA threshold as verify-illusion-preview. Also composite over a fixed
// dark surface: invisible RGB in almost-transparent pixels is not visual evidence.
async function sample(source,[frames,phase]){
  const {width:w,height:h,dataset:d}=source;
  const copy=document.createElement('canvas');
  copy.width=w;copy.height=h;
  const ctx=copy.getContext('2d');
  ctx.drawImage(source,0,0);
  const data=ctx.getImageData(0,0,w,h).data;
  const view=[w,h,d.angle,d.zoom].join(':');
  if(!frames.view)frames.view=view;
  if(frames.view!==view)throw Error('Blade viewport or camera changed: '+frames.view+' -> '+view);
  if(d.paused!=='true'||d.fx!==String(phase!=='plain'))throw Error('Unexpected playback or effect state');
  if(phase==='on'){
    frames.on=data;
    const hash=await crypto.subtle.digest('SHA-256',data);
    return {view,particles:+d.particles,signature:Array.from(new Uint8Array(hash)).join('.')};
  }
  if(phase==='restored')return data.every((v,i)=>v===frames.on[i]);
  if(!frames.plain)frames.plain=data;
  const fx=frames.on,background=[28,42,58];
  let opaque=0,changed=0,visible=0;
  for(let i=0;i<data.length;i+=4){
    const a=data[i+3],b=fx[i+3];
    if(a>128)opaque++;
    let raw=Math.abs(a-b),composite=0;
    for(let j=0;j<3;j++){
      raw=Math.max(raw,Math.abs(data[i+j]-fx[i+j]));
      composite=Math.max(composite,Math.abs((data[i+j]-background[j])*a-(fx[i+j]-background[j])*b));
    }
    if(raw>=24)changed++;
    if(composite>=24*255)visible++;
  }
  return {opaque,changed,visible,plainMatches:data.every((v,i)=>v===frames.plain[i]),offParticles:+d.particles};
}

// Exercise the same miniature renderer at known times, independent of frame
// rate. A changing UI counter alone cannot prove a visible animation.
async function sampleMotion(){
  const entry=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/illusion-viewer.js');
  const {createIllusionViewer}=await import(entry.name);
  const data=await (await fetch('/illusion-preview.json')).json();
  const host=document.createElement('div');
  host.style.cssText='width:700px;height:400px;position:fixed;top:0;left:-800px';
  document.body.append(host);
  let viewer;
  try{
    viewer=await createIllusionViewer({host,data,signal:new AbortController().signal});
    const target=document.createElement('canvas');
    target.width=280;target.height=148;
    const ctx=target.getContext('2d',{willReadFrequently:true});
    return data.illusions.map(({id})=>{
      const frame=t=>{
        if(!viewer.paintPreview(id,target,t))throw Error('No miniature for '+id);
        return ctx.getImageData(0,0,target.width,target.height).data;
      };
      const start=frame(0);
      function changed(t){
        const other=frame(t);
        let pixels=0;
        for(let i=0;i<start.length;i+=4){
          for(let j=i;j<i+3;j++){
            if(Math.abs((start[j]-35)*start[i+3]-(other[j]-35)*other[i+3])>255*8){pixels++;break}
          }
        }
        return pixels;
      }
      return {id,changes:[.31,1.13,5.72].map(changed),reset:changed(0)};
    });
  }finally{viewer?.destroy();host.remove()}
}

async function check(browser){
  const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request();
    if(req.url().startsWith(base)&&req.method()==='GET')return route.continue();
    report.errors.push('Unexpected network request');
    return route.abort();
  });
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,options){
      return get.call(this,type,type==='webgl2'?{...options,preserveDrawingBuffer:true}:options);
    };
  });
  const ready=async()=>{
    const panel=page.locator('#enchant:is([data-state=ready],[data-state=error])');
    await panel.waitFor({timeout:90000});
    assert.equal(await panel.getAttribute('data-state'),'ready',await page.textContent('#fx-notice'));
  };
  const canvas=page.locator('#fx-scene canvas');
  const choices=page.locator('#fx-choices [data-spell]');
  const choose=id=>page.click('#fx-choices [data-spell="'+id+'"]');
  const toggle=()=>page.click('#fx-toggle');
  const stats=()=>page.locator('#events dt').evaluateAll(nodes=>Object.fromEntries(
    nodes.map(node=>[node.textContent,Number(node.nextElementSibling.textContent)])));
  const data=async name=>{
    const response=await page.waitForResponse(r=>r.url().split('?')[0]===base+name,{timeout:90000});
    assert(response.ok(),name+' returned '+response.status());
    return response.json();
  };
  const [catalog,pack]=await Promise.all([data('illusions.json'),data('illusion-preview.json'),page.goto(url)]);
  const packaged=inventory(catalog,pack);
  await ready();
  const allIds=await choices.evaluateAll(nodes=>nodes.map(n=>+n.dataset.spell));
  assert.deepEqual(sorted(allIds),sorted([...packaged.keys(),...(pack.deferred||[]).map(r=>r.id)]));
  const ids=allIds.filter(id=>packaged.has(id));
  assert.deepEqual(sorted(ids),sorted(packaged.keys()),'Picker differs from the served package');
  assert.equal(await canvas.getAttribute('data-illusion'),'4');
  const checkSelected=async id=>{
    await page.waitForSelector('#fx-scene canvas[data-illusion="'+id+'"]');
    assert.equal(page.url(),url+'/'+id);
    assert.equal(await canvas.getAttribute('data-illusion'),String(id));
    assert.equal(await page.innerText('#fx-name'),catalog.illusions.find(r=>r.id===id).name);
    assert.equal(await page.locator('#fx-choices [aria-pressed=true]').getAttribute('data-spell'),String(id));
    assert.equal(await page.getAttribute('#fx-toggle','aria-pressed'),'true');
  };
  const frames=await page.evaluateHandle(()=>({}));
  const read=phase=>canvas.evaluate(sample,[frames,phase]);
  const signatures=new Map();
  // Select the current entry too: repeated selection must not count as a switch.
  for(const id of [4,...ids.filter(x=>x!==4)]){
    const {name,modelId,visualId,emitters,meshes=[]}=packaged.get(id);
    await choose(id);
    await checkSelected(id);
    const {signature,view,particles}=await read('on');
    await toggle();
    assert(await page.isDisabled('#fx-pause'));
    const plain=await read('plain');
    await toggle();
    const restored=await read('restored');
    report.measurements.push({id,name,modelId,visualId,emitters:emitters.length,meshes:meshes.length,view,particles,...plain,restored});
    if(signatures.has(signature))report.errors.push(name+' duplicates the frozen frame of '+signatures.get(signature));
    signatures.set(signature,name);
    if(!(particles>0||meshes.length)||plain.changed<=64||plain.visible<=64)report.errors.push(name+' has no significant paused effect');
    if(plain.opaque<=1000||plain.offParticles!==0||!plain.plainMatches||!restored)report.errors.push(name+' failed the blade comparison');
  }
  await frames.dispose();
  console.table(report.measurements.map(({id,name,particles,changed,visible,plainMatches,restored})=>
    ({id,name,particles,changed,visible,plainMatches,restored})));
  const counts=await stats();
  report.localCounts={ready:counts['幻象实装加载成功'],switches:counts['切换武器幻象'],comparisons:counts['对照附魔原貌'],errors:counts['预览失败']};
  assert.deepEqual(report.localCounts,{ready:1,switches:ids.length-1,comparisons:ids.length*2,errors:0});

  const cards=page.locator('#illusions .illusion');
  assert.equal(await page.innerText('#fx-summary'),report.appearances+' 种幻象 · '+allIds.length+' 种实装预览');
  assert.equal(await cards.count(),report.appearances);
  assert.equal(await cards.locator('tbody tr').count(),report.records);
  const entries=await cards.evaluateAll(nodes=>nodes.map(node=>[node.querySelector('strong').textContent,
    +node.querySelector('[data-preview]')?.dataset.preview||0]));
  const lookup=new Map([...pack.illusions,...(pack.deferred||[])].map(fx=>[fx.name,fx.id]));
  assert.deepEqual(entries.sort(),[...new Set(catalog.illusions.map(r=>r.name))].map(name=>[name,lookup.get(name)||0]).sort());
  await page.selectOption('#fx-source','preview');
  const shown=[];
  for(let i=0;i<Math.ceil(allIds.length/20);i++){
    if(i)await page.click('#fx-next');
    const current=await cards.locator('[data-preview]:visible').evaluateAll(nodes=>nodes.map(n=>+n.dataset.preview));
    assert.equal(current.length,Math.min(20,allIds.length-i*20));
    shown.push(...current);
  }
  assert.deepEqual(sorted(shown),sorted(allIds),'Missing or duplicate filtered previews');
  assert(await page.isDisabled('#fx-next'));
  // Force a real change, even if the last catalogue card is already active.
  const target=shown.at(-1);
  assert.notEqual(target,4);
  await choose(4);
  await checkSelected(4);
  await page.click('#illusions [data-preview="'+target+'"]');
  await checkSelected(target);
  await page.fill('#search','煞能腐蚀');
  assert.equal(await cards.locator('[data-preview]').count(),pack.deferred?1:0);
  await page.selectOption('#fx-source','');
  assert.equal(await cards.count(),1);
  await cards.locator('summary').click();
  assert.equal(await cards.locator('tbody tr:visible').count(),2);
  assert.equal(await cards.locator('[data-preview]').count(),pack.deferred?1:0);
  await page.reload();
  await ready();
  await checkSelected(target);
  assert.equal((await stats())['切换武器幻象'],0);
  report.reloadedId=target;
  report.widths=[];
  for(const width of [390,320]){
    await page.setViewportSize({width,height:780});
    const id=width===390?4:target;
    await choose(id);
    await checkSelected(id);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px horizontal overflow');
    const box=await canvas.boundingBox();
    assert(box.width>=250&&box.height>=200,width+'px blade too small');
    await toggle();
    assert.equal(await canvas.getAttribute('data-fx'),'false');
    await toggle();
    assert.equal(await canvas.getAttribute('data-fx'),'true');
    report.widths.push({width,id,canvas:[box.width,box.height]});
  }
  report.motion=await page.evaluate(sampleMotion);
  assert.deepEqual(sorted(report.motion.map(r=>r.id)),sorted(ids));
  for(const row of report.motion){
    assert(row.changes.every(n=>n>64),'Static animation at a sampled time: '+row.id);
    assert.equal(row.reset,0,'Unstable miniature at time zero: '+row.id);
  }
  console.log('OK motion, three timestamps and reset for',report.motion.length,'effects');
  await page.close();
  assert.deepEqual(report.missingCandidates,[],'Not every candidate was packaged');
  assert.deepEqual(report.errors,[]);
  console.log('OK local picker, frozen blade comparisons, counts, filtered pages, uncovered sources, deep link, narrow layouts');
}

(async()=>{
  assert(Number.isInteger(port)&&port>0&&port<65536,'Expected a loopback port');
  const file=reportFile(process.argv[3]);
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{await check(browser);report.passed=true}
  catch(e){report.passed=false;report.failure=e.message;throw e}
  finally{
    await browser.close();
    if(file)fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
