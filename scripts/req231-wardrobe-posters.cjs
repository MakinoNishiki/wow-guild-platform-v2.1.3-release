'use strict';
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'../design-plans/req231-trading-post');
const {out,read}=require('./req231-wardrobe-scan.cjs');
const {openLocal,BUILD}=require(base+'/check-client.cjs');
const {fitter}=require(base+'/history-worn.cjs');
const {run}=require(base+'/archive-posters.cjs');
const {defaultRoot}=require('./trading-post-resources.cjs');
const exp=path.dirname(out), dir=path.join(exp,'history-worn');
const M=read(path.join(defaultRoot,'models.json'));
async function generate(){
  assert(process.argv.includes('--write'),'use --write to generate outside Git');
  const data=read(path.join(out,'inputs.json'));
  assert.equal(data.build,BUILD);
  fs.mkdirSync(path.join(dir,'texture'),{recursive:true});
  const source=await openLocal(), render=await fitter(source,data,dir);
  let bodyTwo;
  const ready=[], rejected=[];
  for(const o of data.offers) {
    if(M.ids.includes(o.id)||M.tryOn.includes(o.id))continue;
    if(o.reason==='alternate-parts'){
      const groups=[...new Set(o.pieces.map(p=>p.part))].map(s=>o.pieces.filter(p=>p.part===s));
      o.selection=groups.map(g=>g[0]);
      o.variant=groups.filter(g=>g.length>1).map(([used,...rest])=>'本例佩戴'+used.name+'，另有'+rest.map(p=>p.name).join('、')+'。').join('');
      delete o.reason;
    }
    if(!o.reason) try {
      const onlyBodyTwo=o.pieces.some(p=>data.clothes.items[p.itemId].sections.some(s=>
        s.variants.length && s.variants.every(v=>v.gender===1)));
      if (onlyBodyTwo) {
        bodyTwo ||= await fitter(source,data,dir,1);
        await bodyTwo(o);
        o.bodyTwo=true;
      } else await render(o);
    }catch(e) {
      if(e instanceof ReferenceError||e instanceof TypeError||e.code&&e.code!=='ERR_ASSERTION')throw e;
      o.reason=e.message.split('\n')[0];
    }
    if(o.reason)rejected.push(o);
    else ready.push({...o,back:(o.selection||o.pieces).length===1&&(o.selection||o.pieces)[0].part==='背部'});
  }
  fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify({build:BUILD,ready,rejected}));
  console.log({ready:ready.length,rejected:rejected.length,sample:rejected.slice(0,4).map(o=>[o.id,o.name,o.reason])});
}
async function covers(){
  const {ready}=read(path.join(dir,'audit.json'));
  const files=new Map(ready.map(o=>[o.id,'history-worn']));
  await run({base:'http://127.0.0.1:'+(Number(process.env.REVIEW_PORT)||55751)+'/',folder:exp,files,rows:ready});
}
(async()=>{if(!process.argv.includes('--covers-only'))await generate();await covers()})().catch(e=>{console.error(e);process.exitCode=1});
