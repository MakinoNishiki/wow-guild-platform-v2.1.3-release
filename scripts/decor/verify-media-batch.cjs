'use strict';
// node scripts/decor/verify-media-batch.cjs <media folder> <new external evidence directory> [new.json]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { external } = require('./export-media-batch.cjs');
const project=path.resolve(__dirname,'../..');
function inspect(directory, catalog){
  const doc=JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'),'utf8'));
  const wanted=new Set(), records=new Map();
  assert(doc.rows.length>0);
  for (const row of doc.rows) {
    for (const k of ['asset_id','record_id','item_id','icon_file_id']) assert(Number.isSafeInteger(row[k]) && row[k]>0, k);
    assert(!records.has(row.record_id),'Duplicate decor '+row.record_id);
    records.set(row.record_id,row);
    wanted.add('assets/decor-models/catalog/'+row.asset_id+'.glb');
    wanted.add('assets/decor-icons/'+row.icon_file_id+'.png');
  }
  if(catalog){
    const rows=JSON.parse(fs.readFileSync(catalog,'utf8').replace(/^\uFEFF/,''));
    assert(rows.length===records.size&&new Set(rows.map(r=>r.record_id)).size===rows.length,'Media and catalog counts differ');
    for (const row of rows){
      const entry=records.get(row.record_id);
      for (const k of ['asset_id','item_id','icon_file_id'])assert.equal(entry?.[k],row[k],k+' mismatch for '+row.record_id);
    }
  }
  for(const f of doc.files) {
    assert(wanted.delete(f.path),'Extra or duplicated file '+f.path);
    const data=fs.readFileSync(path.join(directory,f.path));
    assert.equal(data.length,f.bytes,f.path);
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'),f.sha256,f.path);
    if(f.path.endsWith('.glb')){
      assert(data.toString('ascii',0,4)==='glTF'&&data.readUInt32LE(4)===2&&data.readUInt32LE(8)===data.length,f.path);
      const model=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
      assert(model.buffers.length===1&&!model.buffers[0].uri&&model.images.length>0&&model.images.every(x=>!x.uri&&model.bufferViews[x.bufferView]),'External or missing texture '+f.path);
    }
  }
  assert.equal(wanted.size,0,'Missing media files '+[...wanted].slice(0,3));
  return doc;
}
async function render(page, rows) {
  return page.evaluate(async rows=>{
    const {createViewer}=await import('/js/decorModelViewer.js');
    const results=[],host=document.querySelector('main');
    const sheet=document.createElement('canvas');
    const size=150;
    sheet.width=size*2*4;
    sheet.height=(size+24)*Math.ceil(rows.length/4);
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#1c2634';ctx.fillRect(0,0,sheet.width,sheet.height);
    ctx.fillStyle='#e3ecf6';ctx.font='13px "Microsoft YaHei",sans-serif';
    for(const [index,row] of rows.entries()){
      const recordId=row.record_id;
      let viewer;
      const x=index%4*size*2,y=Math.floor(index/4)*(size+24);
      try{
        const icon=new Image();
        icon.src='/assets/decor-icons/'+row.icon_file_id+'.png';
        await icon.decode();
        const bitmap=document.createElement('canvas');
        bitmap.width=icon.naturalWidth;bitmap.height=icon.naturalHeight;
        const d=bitmap.getContext('2d');
        d.drawImage(icon,0,0);
        const image=d.getImageData(0,0,bitmap.width,bitmap.height).data;
        let poster=0;
        for(let i=3;i<image.length;i+=4)if(image[i]>8)poster++;
        if(!poster)throw Error('No visible icon');
        ctx.drawImage(icon,x,y,size,size);
        const signal=new AbortController().signal;
        viewer=await createViewer({host,recordId,metadata:{name:row.name,assetId:row.asset_id},
          url:'/assets/decor-models/catalog/'+row.asset_id+'.glb',signal,onError:msg=>{throw Error(msg)}});
        const cv=host.querySelector('canvas'),gl=cv.getContext('webgl2');
        const read=()=>{const data=new Uint8Array(cv.width*cv.height*4);
          gl.readPixels(0,0,cv.width,cv.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
          return data};
        viewer.reset();
        const first=read();
        ctx.drawImage(cv,x+size,y,size,size);
        ctx.fillText(recordId+'  '+row.name,x+4,y+size+14,size*2-8);
        viewer.rotate(.77,.19);
        const rotated=read();
        viewer.reset();
        const last=read();
        let visible=0,changed=0,residual=0;
        for(let i=3;i<first.length;i+=4){
          if(first[i]>8)visible++;
          if(first[i]!==rotated[i]||first[i-1]!==rotated[i-1])changed++;
          if(first[i]!==last[i]||first[i-1]!==last[i-1])residual++;
        }
        if(!visible||!changed||residual)throw Error('Unexpected render '+[visible,changed,residual].join('/'));
        results.push({recordId,poster,visible,changed,residual});
      }catch(e){results.push({recordId,error:e.message})}
      finally{viewer?.destroy()}
    }
    return {results,preview:sheet.toDataURL('image/png').split(',')[1]};
  },rows);
}
async function verify([dir, evidence, catalog]){
  assert(dir&&evidence,'Expected media folder and external evidence directory');
  const report=external(evidence);
  const doc=inspect(dir,catalog);
  fs.mkdirSync(report,{recursive:true});
  const allowed=new Set(doc.files.map(x=>'/'+x.path));
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const results=[];
  try{
    const page=await browser.newPage({serviceWorkers:'block'});
    await page.route('**/*', r=>{
      const u=new URL(r.request().url()), s=u.pathname;
      if(u.origin!=='http://127.0.0.1')return r.abort();
      if(s==='/')return r.fulfill({contentType:'text/html;charset=utf-8',body:'<main style="width:256px;height:256px"></main>'});
      if(/^\/js\/(decorModelViewer|vendor\/three-r180\/[\w.]+)\.js$/.test(s))
        return r.fulfill({contentType:'text/javascript',path:path.join(project,s)});
      if(allowed.has(s))return r.fulfill({contentType:s.endsWith('png')?'image/png':'model/gltf-binary',path:path.join(dir,s)});
      return r.abort();
    });
    await page.goto('http://127.0.0.1/');
    for(let i=0;i<doc.rows.length;i+=24){
      const batch=await render(page,doc.rows.slice(i,i+24));
      fs.writeFileSync(path.join(report,'preview-'+i+'.png'),Buffer.from(batch.preview,'base64'));
      results.push(...batch.results);
    }
    const failed=results.filter(r=>r.error);
    fs.writeFileSync(path.join(report,'checks.json'),JSON.stringify(results,null,2));
    fs.writeFileSync(path.join(report,'missing.json'),JSON.stringify(failed,null,2));
    assert.deepEqual(failed,[]);
    console.log(results.length,'visible images and models, rotated and reset. Min visible pixels',Math.min(...results.map(r=>r.visible)));
  }finally{await browser.close()}
}
if(require.main===module)verify(process.argv.slice(2)).catch(err=>{console.error(err);process.exitCode=1});
module.exports={inspect};
