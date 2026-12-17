// Compare switching the mesh on the same character with a fresh load of
// each mesh. Do this in a real Chrome WebGL context without changing assets.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const port=Number(process.argv[2]||55759);
assert(Number.isInteger(port)&&port>1024&&port<65536);
const origin='http://127.0.0.1:'+port;

async function verify() {
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      if(url.pathname==='/fit-check') return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
      return route.continue();
    });
    await page.goto(origin+'/fit-check');
    const result=await page.evaluate(async()=>{
      const {createFittingView}=await import('/wardrobe/viewer.js');
      const {readCustom,resolveCustom}=await import('/wardrobe/custom.js');
      const [room,fx]=await Promise.all(['/wardrobe/index.json','/wardrobe/effects/index.json']
        .map(async url=>(await fetch(url)).json()));
      const host=document.createElement('div'), capture=document.createElement('canvas');
      host.style.cssText='width:352px;height:352px';
      capture.width=capture.height=352;
      document.body.append(host);
      const ctx=capture.getContext('2d',{willReadFrequently:true});
      const state={action:'run',play:false,fx:true,light:'dusk',time:.35,stow:false};
      const ctrl=new AbortController();
      const view=createFittingView(host,ctrl.signal,()=>{throw Error('WebGL context lost')},state);
      const ids=[1311820,1311836,1311812,1311828];
      const output=[];
      try {
        for(const id of ['22-0','22-1']) {
          const body=room.characters.find(c=>c.id===id);
          const custom=resolveCustom(await readCustom(body,ctrl.signal));
          if(!custom?.mesh||body.mesh===custom.mesh) throw Error('Expected distinct models for '+id);
          async function pose(character,appearance) {
            const frame=await view.dress(character,ids,appearance,[],fx.refs);
            if(!frame.actions.some(a=>a.id==='run')||frame.fxError) throw Error('Missing animation or effect');
            view.view('reset');
            ctx.clearRect(0,0,352,352);
            ctx.drawImage(host.querySelector('canvas'),0,0);
            const pixels=ctx.getImageData(0,0,352,352).data;
            if(!pixels.some((v,i)=>i%4===3&&v>200)) throw Error('Empty view');
            return pixels;
          }
          // Clones force an independent initialization of each reference frame.
          const baseline=[await pose({...body},null),await pose({...body},custom)];
          for(const mode of [0,1,0,1]) {
            const actual=await pose(body,mode?custom:null);
            const reference=baseline[mode];
            let changed=0;
            for(let i=0;i<actual.length;i+=4) {
              if([0,1,2,3].some(k=>Math.abs(actual[i+k]-reference[i+k])>5)) changed++;
            }
            output.push({id,mesh:mode?'custom':'base',changed});
          }
        }
      } finally {ctrl.abort()}
      return output;
    });
    console.table(result);
    for(const row of result) assert(row.changed<20,'Mesh switch changes pose for '+row.id+' / '+row.mesh);
  } finally {await browser.close()}
}
verify().catch(err=>{console.error(err);process.exitCode=1});
