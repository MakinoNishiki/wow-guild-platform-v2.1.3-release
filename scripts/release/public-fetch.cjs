'use strict';
// Dedicated public check processes only. Serialize the entire body, including
// caller Promise.all batches. Never patch the site or a browser session.
const {setTimeout:wait}=require('node:timers/promises');
const send=global.fetch;
const rate=96*1024;
let queue=Promise.resolve(), total=0, calls=0;
async function read(input,init={}){
  const url=new URL(input);
  if(url.origin!=='https://wow.ddctl.com'||url.username||url.password||
     !['HEAD','GET'].includes(init.method||'GET'))throw Error('Unexpected verification request');
  // Existing checks construct AbortSignal before entering the queue. Start
  // the transfer budget only when the request is actually dispatched.
  const start=Date.now();
  const r=await send(input,{...init,signal:AbortSignal.timeout(90000)});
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
    if(n>(partial?8192:16*1024*1024))throw Error('Check exceeded payload budget');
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
