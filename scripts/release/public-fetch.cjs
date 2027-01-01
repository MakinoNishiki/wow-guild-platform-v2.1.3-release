'use strict';
// Dedicated public check processes only. Serialize the entire body, including
// caller Promise.all batches. Never patch the site or a browser session.
const {setTimeout:wait}=require('node:timers/promises');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const path=require('node:path');
const zlib=require('node:zlib');
const send=global.fetch;
const limit=16*1024*1024;

// A missing HEAD encoding requires a *full* compressed GET. Bound the
// receiver's TCP window and the wire read rate in a dedicated process,
// retaining the same digest, exact length and both subsequent range checks.
async function compressedIndex(url,init){
  if(url.href!=='https://wow.ddctl.com/trading-post/wardrobe/index.json'||
     (init.method||'GET')!=='GET'||init.headers?.Range||init.redirect!=='error'||
     init.headers?.['Accept-Encoding']!=='gzip')throw Error('Unexpected compressed index request');
  // Pass the interpreter search path only, never credentials from the release job.
  const env={PATH:process.env.PATH};
  if(process.platform==='win32')env.SystemRoot=process.env.SystemRoot;
  let stdout,stderr;
  try{
    ({stdout,stderr}=await execFile(process.platform==='win32'?'python':'python3',
      ['-I','-B',path.join(__dirname,'pace-index.py')],
      {env,encoding:'buffer',maxBuffer:limit+128,timeout:90000,windowsHide:true}));
  }catch(error){
    if(error.code===75||(error.killed&&error.code!=='ERR_CHILD_PROCESS_STDIO_MAXBUFFER'))
      throw Object.assign(Error('Index transfer interrupted'),{retry:true});
    throw Error('Compressed index transfer failed');
  }
  const end=stdout.indexOf(10);
  const meta=end>0&&end<32&&/^(\d{3}) (gzip|br|zstd|deflate|-)$/.exec(stdout.toString('latin1',0,end));
  if(!meta)throw Error('Invalid index transfer metadata');
  const [,status,coding]=meta;
  if(status!=='200'||coding==='-')return new Response(null,{status:Number(status)});
  const decode={gzip:zlib.gunzipSync,deflate:zlib.inflateSync,br:zlib.brotliDecompressSync,zstd:zlib.zstdDecompressSync}[coding];
  const body=decode(stdout.subarray(end+1),{maxOutputLength:limit});
  // Only publish counters. Do not copy worker errors, paths or headers to CI.
  const stats=/^WB_INDEX (\d{1,8}) (\d{1,6}) (\d{1,8})$/.exec(stderr.toString('ascii').trim());
  if(stats && Number(stats[1])===stdout.length-end-1){
    console.log('Index receiver',coding,stats[1],'bytes in',stats[2],'ms, peak',stats[3],'bytes/1s');
  }
  return new Response(body,{headers:{'content-encoding':coding}});
}
const rate=96*1024;
let queue=Promise.resolve(), total=0, calls=0;
async function read(input,init={}){
  const url=new URL(input);
  if(url.origin!=='https://wow.ddctl.com'||url.username||url.password||
     !['HEAD','GET'].includes(init.method||'GET'))throw Error('Unexpected verification request');
  // Existing checks construct AbortSignal before entering the queue. Start
  // the transfer budget only when the request is actually dispatched.
  const start=Date.now();
  const r=init.compressedGet?await compressedIndex(url,init):
    await send(input,{...init,signal:AbortSignal.timeout(90000)});
  calls++;
  const partial=init.headers?.Range;
  if(init.method==='HEAD' || (partial && r.status!==206) ||
     (init.compressedGet && (r.status!==200 || !/^(gzip|br|zstd|deflate)$/i.test(r.headers.get('content-encoding')||'')))){
    await r.body?.cancel();
    return new Response(null,r);
  }
  if(!r.body)return r;
  const body=[];
  let n=0;
  for await(const part of r.body){
    n+=part.length;
    if(n>(partial?8192:limit))throw Error('Check exceeded payload budget');
    body.push(part);
    // Pace long reads as well as the next request. Compressed responses may
    // lack a content-length; cap the estimated decompression ratio at four.
    const factor=r.headers.get('content-encoding')?4:1;
    const delay=Math.min(2500,n*1000/(factor*rate))-(Date.now()-start);
    if(delay>5)await wait(delay);
  }
  // Never strand a finished response behind the upstream keep-alive timeout.
  // Pay any remaining transfer budget before starting another request.
  const delay=n*1000/((r.headers.get('content-encoding')?4:1)*rate)-(Date.now()-start);
  if(delay>0)await wait(delay);
  total+=n;
  return new Response(Buffer.concat(body),r);
}
global.fetch=(...args)=>{
  const result=queue.then(()=>read(...args));
  queue=result.catch(()=>{}).then(()=>wait(60));
  return result;
};
process.once('beforeExit',()=>console.log('Public reads',calls,'decoded bytes',total));
