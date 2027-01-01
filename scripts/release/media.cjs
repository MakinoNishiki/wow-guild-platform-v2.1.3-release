'use strict';
// REQ-259. Use the exact URLs and decoded bytes accepted by the existing media
// validators. The runner receives only paths, lengths and digests, never bodies.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const site='https://wow.ddctl.com';
const slice=2048;
const sha=b=>createHash('sha256').update(b).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const movie='/trading-post/models/248733.mp4';
const compressed='/trading-post/wardrobe/index.json';
function checked(path){
  assert.match(path,/^\/(?:collection|trading-post|loot-appearance|assets\/loot-(?:art|currency))\/[a-zA-Z0-9_./-]+(?:\?v=[0-9.]+)?$/);
  assert.equal(new URL(path,site).href,site+path);
  return site+path;
}
function describeAsset(path,b){
  checked(path);
  assert(b.length);
  return {path,size:b.length,hash:sha(b),first:sha(b.subarray(0,slice)),last:sha(b.subarray(-slice))};
}
function validate(rows){
  const tally=[0,0,0],paths=new Set();
  for(const r of rows){
    checked(r.path);
    assert(!paths.has(r.path),'duplicate '+r.path);
    paths.add(r.path);
    assert(Number.isSafeInteger(r.size)&&r.size>0&&r.size<128*1024*1024);
    for(const h of [r.hash,r.first,r.last])assert.match(h,/^[a-f0-9]{64}$/);
    tally[r.path.startsWith('/collection/')?0:r.path.startsWith('/trading-post/')?1:2]++;
  }
  assert.deepEqual(tally,[143,14,20],'unexpected verification scope');
  assert(paths.has(movie)&&paths.has(compressed));
  return rows;
}
async function checkAsset(row,send=fetch){
  const {path,size,first,last,hash}=row;
  const url=checked(path);
  // Keep the original clip range and compressed index checks. For larger
  // files use two separate ranges so that ignoring a Range is never success.
  const supported=/^(gzip|br|zstd|deflate)$/i;
  async function part(start,end,digest,compressedGet=false){
    const range=start!==null;
    const headers=range?{Range:'bytes='+start+'-'+end,'Accept-Encoding':'identity'}:
      compressedGet?{'Accept-Encoding':'gzip'}:{};
    const response=await send(url,{redirect:'error',signal:AbortSignal.timeout(compressedGet?90000:35000),headers,compressedGet});
    const {status}=response;
    const h=k=>response.headers.get(k)||'';
    try{
      if([408,429,502,503,504].includes(status))throw Object.assign(Error('temporary HTTP '+status),{retry:true});
      assert.equal(status,range?206:200,path+' HTTP '+status);
      if(compressedGet)assert.match(h('content-encoding'),supported,path+' GET did not confirm compression');
      if(range)assert.equal(h('content-range'),'bytes '+start+'-'+end+'/'+(path===movie?307648:size),path);
      if(path===movie)assert.match(h('content-type'),/^video\/mp4/);
      if(path.startsWith('/trading-post/calendar/'))assert.match(h('content-type'),/^image\/webp\b/);
      const bytes=Buffer.from(await response.arrayBuffer());
      assert.equal(bytes.length,range?end-start+1:size,path);
      assert.equal(sha(bytes),digest,path+' content differs from origin');
      return bytes.length;
    }finally{
      if(response.body&&!response.bodyUsed)await response.body.cancel();
    }
  }
  if(path===movie)return part(0,15,hash);
  let extra=0;
  if(path===compressed){
    // Some edge nodes omit Content-Encoding on HEAD. Only an actual
    // compressed GET with the exact decoded length and hash can replace it.
    let encoding;
    const r=await send(url,{method:'HEAD',headers:{'Accept-Encoding':'gzip'},redirect:'error',signal:AbortSignal.timeout(15000)});
    try{
      if([408,429,502,503,504].includes(r.status))throw Object.assign(Error('temporary HTTP '+r.status),{retry:true});
      assert.equal(r.status,200,path);
      encoding=r.headers.get('content-encoding');
    }finally{await r.body?.cancel()}
    if(encoding)assert.match(encoding,supported,path+' unexpected HEAD encoding');
    else {
      extra=await part(null,null,hash,true);
      console.log('Compressed GET and full digest verified after incomplete HEAD',extra);
    }
  }
  if(size<=slice*4)return extra || part(null,null,hash);
  const n=await part(0,slice-1,first);
  return extra+n+await part(size-slice,size-1,last);
}
// One transfer at a time. A batch boundary gives other traffic a quiet window.
// Never retry wrong content, redirect, 404, or a missing range.
async function publicBatch(rows,send=fetch,pause=wait){
  let bytes=0,requests=0,retries=0;
  for(const [i,row] of rows.entries()){
    for(let attempt=0;;attempt++){
      try{
        bytes+=await checkAsset(row,async(...args)=>{requests++;return send(...args)});
        break;
      }catch(e){
        if(attempt>=2||!(e.retry||e.name==='TimeoutError'||e.name==='TypeError'&&e.cause))throw e;
        retries++;
        await pause(2000*(attempt+1));
      }
    }
    if((i+1)%48===0)console.log('Public media progress',i+1,'of',rows.length);
    await pause(i%12===11?900:90);
  }
  return {files:rows.length,requests,decodedBytes:bytes,retries};
}
// The host starts one isolated checker per family. Preserve validators' own
// status, digest, JSON, compression and Range assertions before emitting proof.
// Each completed read reserves time before its worker can request more.
// Do not bank idle time. On the private network this keeps many small FX
// files as well as large models from competing in a tight loop with users.
function originPacer(clock=()=>performance.now(),sleep=wait){
  let until=0;
  return async size=>{
    const now=clock();
    until=Math.max(now,until)+Math.max(5,1000*size/(16*1024*1024));
    await sleep(Math.ceil(until-now));
  };
}
function capture(){
  const send=global.fetch,rows=[],pace=originPacer();
  let count=0,total=0;
  const full=process.argv.includes('--full');
  assert(process.argv.includes('--media-only'));
  global.fetch=async(input,options)=>{
    const url=new URL(input);
    assert.equal(url.origin,site);
    const path=url.pathname+url.search;
    checked(path);
    if(url.pathname.startsWith('/collection/'))
      options={...options,headers:{...options.headers,'Accept-Encoding':'identity'}};
    const r=await send(input,options);
    if(!r.ok)return r;
    const take=r.arrayBuffer.bind(r);
    r.arrayBuffer=async()=>{
      const data=await take();
      count++; total+=data.byteLength;
      await pace(data.byteLength);
      if(!full)rows.push(describeAsset(path,Buffer.from(data)));
      return data;
    };
    return r;
  };
  process.once('beforeExit',code=>{
    if(!code)console.log('WB_RECEIPT='+JSON.stringify({count,total,rows}));
  });
}
if(require.main===module){
  (async()=>{
    const [file,phase,rev]=process.argv.slice(2);
    assert.match(rev,/^[a-f0-9]{40}$/);
    assert(['AUDITED','DEPLOYED'].includes(phase));
    const lines=fs.readFileSync(file,'utf8').split(/\r?\n/);
    assert(lines.includes('WB_'+phase+'='+rev),'missing verified release receipt');
    const manifests=lines.filter(l=>l.startsWith('WB_MEDIA='));
    assert.equal(manifests.length,1);
    const raw=manifests[0].slice('WB_MEDIA='.length);
    const fingerprint=sha(raw);
    if(phase==='DEPLOYED')assert.equal(fingerprint,process.argv[5],'media changed during release');
    const rows=validate(JSON.parse(raw));
    const result=await publicBatch(rows);
    console.log('Public media verified',result);
    if(phase==='AUDITED')fs.writeFileSync(file+'.sha',fingerprint+'\n',{mode:0o600});
  })().catch(e=>{console.error(e.message,e.cause?.code||'');process.exitCode=1});
}else if(process.env.WB_CAPTURE_MEDIA==='1')capture();
module.exports={originPacer,describeAsset,validate,checkAsset,publicBatch};
