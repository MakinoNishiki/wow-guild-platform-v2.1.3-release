'use strict';
// Exercise the actual wardrobe renderer without writing saves, sending
// analytics or relying on a live server. Run against the loopback preview.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const {work}=require('./appearance.races.cjs');
async function check(){
  const port=Number(process.argv[2]||55786);
  assert(Number.isInteger(port)&&port>0&&port<65536);
  const origin='http://127.0.0.1:'+port;
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1200,height:860}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto(origin+'/collection/appearance.html#/model/1304357');
    await page.waitForSelector('#ap-tools:not([hidden])');
    const results=await page.evaluate(async()=>{
      const [{createFittingView},{readCustom,resolveCustom},room,fx,items]=await Promise.all([
        import('./wardrobe/viewer.js'),import('./wardrobe/custom.js'),
        ...['wardrobe/index.json','wardrobe/effects/index.json','/appearance.json'].map(p=>fetch(p).then(r=>r.json()))
      ]);
      const host=document.createElement('div'),copy=document.createElement('canvas');
      host.style.cssText='width:352px;height:352px';
      copy.width=copy.height=352;
      document.body.append(host);
      const ctx=copy.getContext('2d',{willReadFrequently:true});
      const state={action:'stand',play:false,fx:false,light:'dusk',time:.35,stow:false};
      const stop=new AbortController(),results=[];
      const view=createFittingView(host,stop.signal,()=>{throw Error('WebGL lost')},state);
      try{
        for(const actor of room.characters){
          const mech=actor.raceId===37,orc=['2-0','36-0'].includes(actor.id);
          const boots=[6,8,11,22,24,28,30,31,35].includes(actor.raceId);
          if(!(mech||orc||boots))continue;
          const defs=await readCustom(actor,stop.signal);
          const posture=defs?.slots.find(x=>x.posture);
          const up=posture?.choices.find(x=>x.upright);
          const custom=resolveCustom(defs,orc&&up?{[posture.id]:up.id}:{});
          if(orc&&!custom?.upright)throw Error('No upright pose '+actor.id);
          const targets=mech?[249312,249324,268225,268236,249374]:boots?[268218]:[268219,268227,268246,268218,268225];
          async function draw(item){
            const ids=[room.defaults.shirt];
            if(item?.slot!=='腿部')ids.push(room.defaults.pants);
            if(item)ids.push(item.key);
            ids.sort((a,b)=>room.items[a].layer-room.items[b].layer);
            const pose=await view.dress(actor,ids,custom,[],fx.refs);
            view.view('reset');view.update();
            const canvas=host.querySelector('canvas');
            if(!pose.actions.length||pose.fxError||orc&&canvas.dataset.upright!=='true'||
                item&&!canvas.dataset.equipment.split(',').includes(String(item.key)))throw Error('No pose '+actor.id);
            ctx.clearRect(0,0,352,352);ctx.drawImage(canvas,0,0,352,352);
            return ctx.getImageData(0,0,352,352).data;
          }
          const base=await draw(null);
          for(const item of items.filter(x=>targets.includes(x.id))){
            const actual=await draw(item);
            let changed=0,visible=0;
            for(let i=0;i<base.length;i+=4){
              if(actual[i+3]>160)visible++;
              if(Math.abs(actual[i]-base[i])+Math.abs(actual[i+1]-base[i+1])+Math.abs(actual[i+2]-base[i+2])>15)changed++;
            }
            results.push({body:actor.id,key:item.key,visible,changed,upright:orc});
          }
        }
      }finally{stop.abort()}
      return results;
    });
    fs.writeFileSync(path.join(work,'browser.log'),JSON.stringify(results));
    const missing=results.filter(x=>x.visible<100||x.changed<10);
    console.log('Chrome',browser.version(),'captured',results.length,'upright',results.filter(x=>x.upright).length,
      'min changed',Math.min(...results.map(x=>x.changed)),'missing',missing.length,missing.slice(0,3),errors.slice(0,3));
    assert.equal(results.length,152);
    assert(!errors.length&&!missing.length);
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
