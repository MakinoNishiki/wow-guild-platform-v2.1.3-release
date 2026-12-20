'use strict';
// node verify-all-illusions.cjs [port] [expected previews] [external evidence directory] [--pack]
// Exercise the visible weapon canvas. Renderer output is not proof of in-game fidelity.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const port = Number(process.argv[2] || 55878);
const expected = Number(process.argv[3] || 83);
const base = 'http://127.0.0.1:' + port + '/';
const installed=process.argv.includes('--pack');
const report = {port, expected, rows:[], sheets:[], errors:[]};

function evidenceFolder(root) {
  const repo = fs.realpathSync(path.resolve(__dirname, '../..'));
  function outside(dir) {
    const rel = path.relative(repo, dir);
    assert(path.isAbsolute(rel) || rel==='..' || rel.startsWith('..'+path.sep), 'Use a directory outside the repository');
  }
  const folder = path.resolve(root || path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/req228/checks/multi-1220/qa'));
  let ancestor = folder;
  while (!fs.existsSync(ancestor)) {
    assert.notEqual(ancestor,path.dirname(ancestor),'Evidence volume unavailable');
    ancestor = path.dirname(ancestor);
  }
  outside(fs.realpathSync(ancestor));
  fs.mkdirSync(folder, {recursive:true});
  outside(fs.realpathSync(folder));
  return fs.mkdtempSync(path.join(folder, 'previews-'+expected+'-'));
}

// Keep the full RGBA frames in Chrome. Only measurements and labelled contact sheets leave the page.
function sampler(source) {
  const {width, height, dataset:d} = source;
  const buffer = document.createElement('canvas');
  buffer.width = width;
  buffer.height = height;
  const ctx = buffer.getContext('2d', {willReadFrequently:true});
  const sheet = document.createElement('canvas');
  const w = 360, h = Math.round(height*w/width);
  sheet.width = 3*w;
  sheet.height = 4*(h+36);
  const g = sheet.getContext('2d');
  const $ = selector => document.querySelector(selector);
  const toggle = $('#fx-toggle'), pause = $('#fx-pause');
  const view = () => [source.width,source.height,d.angle,d.zoom].join(':');
  const reference = view();
  let plain, start, bladePixels;
  function capture(id, enabled, paused) {
    if (reference!==view() || +d.illusion!==id || d.fx!==String(enabled) || d.paused!==String(paused) ||
        toggle.getAttribute('aria-pressed')!==String(enabled) || pause.disabled!==(!enabled||id===62) ||
        (id===62 ? pause.textContent!=='静态'||pause.hasAttribute('aria-pressed') :
          pause.getAttribute('aria-pressed')!==String(paused))) throw Error('Scene, control or camera mismatch on '+id);
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(source,0,0);
    return ctx.getImageData(0,0,width,height).data;
  }
  // Compare actual composited colour, discarding invisible RGB in transparent pixels.
  function difference(a,b,threshold) {
    let n=0;
    for (let i=0; i<a.length; i+=4) {
      for (let j=i; j<i+3; j++) {
        if (Math.abs((a[j]-35)*a[i+3]-(b[j]-35)*b[i+3])>=255*threshold) { n++; break }
      }
    }
    return n;
  }
  function tile(index,id,name) {
    const i=index%12, x=i%3*w, y=Math.floor(i/3)*(h+36);
    if (!i) { g.fillStyle='#0d1117'; g.fillRect(0,0,sheet.width,sheet.height) }
    const gradient=g.createRadialGradient(x+w/2,y+h/2,0,x+w/2,y+h/2,Math.hypot(w,h)/2);
    gradient.addColorStop(0,'#34485f');
    gradient.addColorStop(.6,'#1c2a3a');
    gradient.addColorStop(1,'#101721');
    g.fillStyle=gradient;
    g.fillRect(x+2,y,w-4,h);
    g.drawImage(buffer,x+2,y,w-4,(w-4)*height/width);
    g.fillStyle='#f3c467';
    g.font='bold 16px "Microsoft YaHei",sans-serif';
    g.textAlign='center';
    g.fillText(name+'   ·   '+id,x+w/2,y+h+23);
  }
  return {
    async compare({id,name,index}) {
      if (location.hash!=='#/illusions/'+id || $('#fx-name').textContent!==name ||
          +$('#fx-choices [aria-pressed=true]').dataset.spell!==id) throw Error('Selection mismatch on '+id);
      start=capture(id,true,true);
      tile(index,id,name);
      toggle.click();
      const off=capture(id,false,true);
      if (!plain) {
        plain=off;
        bladePixels=0;
        for (let i=3;i<plain.length;i+=4) if (plain[i]>128) bladePixels++;
      }
      const bare=+d.particles===0 && off.every((v,i)=>v===plain[i]) && bladePixels>1000;
      toggle.click();
      const restored=capture(id,true,true).every((v,i)=>v===start[i]);
      const signature=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',start)),
        v=>v.toString(16).padStart(2,'0')).join('');
      pause.click();
      return {id,name,signature,view:reference,bare,restored,visible:difference(start,off,24)};
    },
    finish(id) {
      const playing=capture(id,true,id===62);
      pause.click();
      const stopped=capture(id,true,true);
      return {motion:difference(start,playing,8),frozen:playing.every((v,i)=>v===stopped[i])};
    },
    png:()=>sheet.toDataURL('image/png').split(',')[1]
  };
}

// Keep the original miniature test independent from playback speed. Load one
// effect at a time so the same cache and eviction paths are exercised as on click.
async function sampleMotion(ids) {
  const entry=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname===location.pathname+'illusion-viewer.js');
  const {createIllusionViewer}=await import(entry?.name || './illusion-viewer.js');
  const data=await (await fetch('illusion-preview.json')).json();
  const host=document.createElement('div');
  host.style.cssText='width:700px;height:400px;position:fixed;top:0;left:-800px';
  document.body.append(host);
  let viewer;
  try {
    viewer=await createIllusionViewer({host,data,signal:new AbortController().signal});
    const target=document.createElement('canvas');
    target.width=280; target.height=148;
    const ctx=target.getContext('2d',{willReadFrequently:true});
    const samples=[];
    for (const id of ids) {
      await viewer.prepare?.(id); // Pre-bundle viewer has no deferred effects.
      const frame=t=>{
        if (!viewer.paintPreview(id,target,t)) throw Error('No miniature for '+id);
        return ctx.getImageData(0,0,target.width,target.height).data;
      };
      const start=frame(0);
      const changed=t=>{
        const other=frame(t);
        let pixels=0;
        for (let i=0;i<start.length;i+=4) {
          for (let j=i;j<i+3;j++) {
            if (Math.abs((start[j]-35)*start[i+3]-(other[j]-35)*other[i+3])>255*8) {pixels++;break}
          }
        }
        return pixels;
      };
      samples.push({id,changes:[.31,1.13,5.72].map(changed),reset:changed(0)});
    }
    return samples;
  } finally {viewer?.destroy();host.remove()}
}

async function run(browser, dir) {
  const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')report.errors.push(msg.text().slice(0,180))});
  await page.route('**/*',route=>{
    const req=route.request();
    if(installed && req.url().startsWith(base+'js/track.js?'))
      return route.fulfill({contentType:'application/javascript',body:
        'window.eventsSeen={};window.WBTrack={pageView(){},event(k){eventsSeen[k]=(eventsSeen[k]||0)+1}};'});
    if (req.url().startsWith(base) && req.method()==='GET') return route.continue();
    report.errors.push('Unexpected network request');
    return route.abort();
  });
  // Same WebGL readback setup as verify-single-illusions.cjs.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,options){
      return get.call(this,type,type==='webgl2'?{...options,preserveDrawingBuffer:true}:options);
    };
  });
  const time=Date.now();
  await page.clock.install({time});
  await page.clock.pauseAt(time+60000);
  await page.goto(base+(installed?'collection/':'')+'#/illusions/4');
  const panel=page.locator('#enchant:is([data-state=ready],[data-state=error])');
  await panel.waitFor({timeout:90000});
  assert.equal(await panel.getAttribute('data-state'),'ready',await page.textContent('#fx-notice'));
  await page.clock.runFor(40);
  const buttons=page.locator('#fx-choices [data-spell]');
  const rows=await buttons.evaluateAll(nodes=>nodes.map(n=>({id:+n.dataset.spell,name:n.querySelector('b').textContent})));
  assert.equal(rows.length,expected,'Preview count');
  assert.equal(new Set(rows.map(r=>r.id)).size,expected,'Duplicate preview IDs');
  assert.equal(new Set(rows.map(r=>r.name)).size,expected,'Duplicate preview names');
  const cards=await page.locator('#illusions [data-preview]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.preview));
  assert.deepEqual(cards.sort(),rows.map(r=>r.id).sort(),'Source cards differ from the preview picker');
  // The highlighted picker can change before its deferred textures are ready.
  // Also wait for the live scene, and keep rendering callbacks advancing.
  async function choose(id) {
    await page.click('#fx-choices [data-spell="'+id+'"]');
    const deadline=Date.now()+30000;
    while (Date.now()<deadline) {
      const state=await page.evaluate(id=>{
        const panel=document.querySelector('#enchant');
        const button=document.querySelector('#fx-choices [data-spell="'+id+'"]');
        const canvas=document.querySelector('#fx-scene canvas');
        if (panel.dataset.state==='error'||panel.dataset.extra==='error'||button?.dataset.state==='error')
          return {error:document.querySelector('#fx-notice').textContent||'Load failed'};
        return {ready:panel.dataset.state==='ready' && +canvas?.dataset.illusion===id &&
          button?.getAttribute('aria-pressed')==='true' && !document.querySelector('#fx-toggle').disabled};
      },id);
      if (state.ready) return;
      if (state.error) throw Error(id+' '+state.error);
      await page.clock.runFor(32);
    }
    throw Error('Timed out loading '+id+' '+await page.textContent('#fx-notice'));
  }
  const frames=await page.locator('#fx-scene canvas').evaluateHandle(sampler);
  const seen=new Map();
  rows.sort((a,b)=>Number(b.id===4)-Number(a.id===4) || a.id-b.id);
  for (const [index,{id,name}] of rows.entries()) {
    await choose(id);
    const row=await frames.evaluate((s,item)=>s.compare(item),{id,name,index});
    // Advance the actual play loop with a reproducible interval on slow software GPUs.
    await page.clock.runFor(176);
    Object.assign(row,await frames.evaluate((s,id)=>s.finish(id),id));
    report.rows.push(row);
    if (!row.bare || !row.restored || !row.frozen) report.errors.push(name+' comparison failed');
    if (row.visible<=64 || (id===62?row.motion!==0:row.motion<=64)) report.errors.push(name+' unexpected visibility or motion');
    if (seen.has(row.signature)) report.errors.push(name+' same frame as '+seen.get(row.signature));
    seen.set(row.signature,name);
    if (index%12===11 || index===rows.length-1) {
      const file='sheet-'+String(report.sheets.length+1).padStart(2,'0')+'.png';
      const png=await frames.evaluate(s=>s.png());
      fs.writeFileSync(path.join(dir,file),Buffer.from(png,'base64'),{flag:'wx'});
      report.sheets.push(file);
      console.log(file,index+1+'/'+rows.length,'errors',report.errors.length);
    }
  }
  await frames.dispose();
  const stats=await page.locator('#events dt').evaluateAll(nodes=>Object.fromEntries(
    nodes.map(n=>[n.textContent,+n.nextElementSibling.textContent])));
  report.counts=[stats['幻象实装加载成功'],stats['切换武器幻象'],stats['对照附魔原貌'],stats['切换幻象播放'],stats['预览失败']];
  if(installed)report.counts=await page.evaluate(()=>['illusion_ready','illusion_switch','illusion_compare','illusion_pause','error']
    .map(action=>window.eventsSeen['collection_'+action]||0));
  const animated=rows.filter(r=>r.id!==62).length;
  assert.deepEqual(report.counts,[1,expected-1,2*expected,2*animated,0]);
  // A reset to the default camera would pass all straight-on comparisons.
  // Sweep once more after deliberately changing both angle and distance.
  const canvas=page.locator('#fx-scene canvas');
  const view=()=>canvas.evaluate(c=>[c.dataset.angle,c.dataset.zoom]);
  const initial=await view();
  await page.click('#fx-out');
  await canvas.press('ArrowRight');
  const adjusted=await view();
  assert.notEqual(adjusted[0],initial[0]);
  assert.notEqual(adjusted[1],initial[1]);
  report.nonDefaultView={angle:adjusted[0],zoom:adjusted[1],checked:0};
  for (const {id} of rows) {
    await choose(id);
    assert.deepEqual(await view(),adjusted,'Camera reset on '+id);
    report.nonDefaultView.checked++;
  }
  await page.click('#fx-reset');
  assert.deepEqual(await view(),initial);
  report.motion=await page.evaluate(sampleMotion,rows.map(r=>r.id));
  for (const {id,changes,reset} of report.motion) {
    if (changes.some(n=>id===62?n!==0:n<=64)) report.errors.push(id+' unexpected miniature motion: '+changes.join(','));
    if (reset!==0) report.errors.push(id+' unstable miniature: '+reset);
  }
  console.log('Miniatures at 0.31, 1.13, 5.72 seconds and reset:',report.motion.length);
  assert.deepEqual(report.errors,[]);
}

(async()=>{
  assert(Number.isInteger(expected) && expected>0 && Number.isInteger(port) && port>0 && port<65536);
  const dir=evidenceFolder(process.argv[4]);
  console.log(dir);
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {await run(browser,dir);report.passed=true;console.log('OK playback, camera, blade restoration, events',report.counts)}
  catch(error){report.passed=false;report.failure=error.message;throw error}
  finally {
    await browser.close();
    fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
