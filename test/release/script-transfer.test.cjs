'use strict';
// Real HTTP handler only, no timers, production API requests or local credentials.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const zlib=require('node:zlib');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const markup=fs.readFileSync(path.join(root,'index.html'),'utf8');
const vendor='/js/vendor/three-r180/';
const engine=['three.core','three.module','GLTFLoader','OrbitControls','BufferGeometryUtils'].map(f=>vendor+f+'.js');
const site=['js/app.js','js/cloud.js','assets/vendor/supabase-js-2.js'].map(file=>{
  const src=[...markup.matchAll(/<script\b[^>]*\bsrc="\/?([^"]+)"/g)].find(m=>m[1].startsWith(file+'?v='));
  assert.ok(src,file);
  return '/'+src[1];
});
let server;
before(async()=>{
  process.env.WOW_BUTLER_SKIP_DOTENV='1';
  ({server}=require('../../server.js'));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
});
after(()=>server && new Promise(resolve=>server.close(resolve)));
function get(url,accept='br, gzip',extra={},method='GET'){
  return new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port:server.address().port,path:url,method,
      headers:{'Accept-Encoding':accept,...extra}},res=>{
      const chunks=[];
      res.on('error',reject);
      res.on('data',b=>chunks.push(b));
      res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
    });
    req.on('error',reject);
    req.end();
  });
}
for(const url of [...engine,...site])test('脚本传输 '+url,async()=>{
  const raw=fs.readFileSync(path.join(root,url.split('?')[0]));
  const tags=new Set();
  for (const [coding,decode] of [['br',zlib.brotliDecompressSync],['gzip',zlib.gunzipSync],['identity',b=>b]]) {
    const r=await get(url,coding),head=await get(url,coding,{},'HEAD');
    assert.equal(r.code,200);
    assert.equal(head.code,200);
    assert.equal(head.body.length,0);
    assert.equal(r.headers.vary,'Accept-Encoding');
    assert.equal(r.headers['content-encoding']||'identity',coding);
    assert.equal(+r.headers['content-length'],r.body.length);
    for (const k of ['content-encoding','content-length','content-type','cache-control','vary','etag']) {
      assert.equal(head.headers[k],r.headers[k],k);
    }
    assert.ok(decode(r.body).equals(raw));
    if(coding!=='identity')assert.ok(r.body.length<raw.length/2);
    if (engine.includes(url)) {
      assert.equal(r.headers['cache-control'],undefined);
      assert.equal(r.headers.etag,undefined);
    } else {
      assert.equal(r.headers['cache-control'],'public, max-age=300, must-revalidate');
      assert.equal(r.headers.etag,'"'+crypto.createHash('sha256').update(r.body).digest('hex')+'"');
      const hit=await get(url,coding,{'If-None-Match':r.headers.etag});
      assert.equal(hit.code,304);
      assert.equal(hit.headers.vary,'Accept-Encoding');
      tags.add(r.headers.etag);
    }
  }
  if (site.includes(url))assert.equal(tags.size,3);
  const handover=await get(url,'gzip',{'X-WB-Check':'handover'});
  assert.equal(handover.headers['content-encoding'],undefined);
  assert.ok(handover.body.equals(raw));
  assert.equal((await get(url,'*;q=0')).code,406);
  assert.equal((await get(url,'br;q=0.4, gzip;q=0.9')).headers['content-encoding'],'gzip');
});

test('额外参数、无版本首页脚本、未知版本以及其他脚本保持原协议',async()=>{
  for(const url of [engine[0]+'?x=1',site[0]+'&x=1','/js/app.js','/js/cloud.js?v=other','/js/track.js']){
    const r=await get(url);
    assert.equal(r.code,200);
    assert.equal(r.headers['content-encoding'],undefined);
    assert.ok(r.body.equals(fs.readFileSync(path.join(root,url.split('?')[0]))));
  }
});

test('同名同长度变更重建编码，合并并发，编码失败后允许重试',async t=>{
  const url=engine[1],file=path.join(root,url);
  const bytes=fs.readFileSync(file);
  const read=fs.readFile,compress=zlib.brotliCompress;
  t.mock.method(fs,'readFile',(p,...args)=>p===file?setImmediate(args.at(-1),null,Buffer.from(bytes)):read(p,...args));
  bytes[2]^=1;
  let calls=0;
  t.mock.method(zlib,'brotliCompress',(raw,options,cb)=>{
    if(!raw.equals(bytes))return compress(raw,options,cb);
    if(++calls<=2)return setImmediate(cb,new Error('测试压缩失败'));
    return compress(raw,options,cb);
  });
  const fallback=await get(url,'br');
  assert.equal(fallback.code,200);
  assert.equal(fallback.headers['content-encoding'],undefined);
  assert.ok(fallback.body.equals(bytes));
  assert.equal((await get(url,'br, identity;q=0')).code,500);
  const results=await Promise.all(Array.from({length:8},()=>get(url,'br')));
  assert.equal(calls,3);
  for (const r of results)assert.ok(zlib.brotliDecompressSync(r.body).equals(bytes));
});
