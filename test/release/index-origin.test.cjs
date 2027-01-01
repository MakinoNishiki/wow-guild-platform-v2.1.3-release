'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const http=require('node:http');
const {once}=require('node:events');
const {performance}=require('node:perf_hooks');
const {createIndexPacer}=require('../../lib/trading-post/index-pace.cjs');
const path='/trading-post/wardrobe/index.json',agent='WoWButler-Index-Verify/1';
function source(bytes,size=bytes.length,statusCode=200) {
  return Object.assign(Readable.from([bytes]),{statusCode,headers:{'content-length':String(size)}});
}
async function listen(t,openSource) {
  const lane=createIndexPacer({openSource});
  const s=http.createServer((req,res)=>{
    if(!lane(req,res)){res.writeHead(404);res.end()}
  });
  s.listen(0,'127.0.0.1');
  await once(s,'listening');
  t.after(()=>{s.closeAllConnections();s.close()});
  return async (method='GET')=>{
    const req=http.request({host:'127.0.0.1',port:s.address().port,path,method,agent:false,headers:{'User-Agent':agent}});
    req.end();
    return (await once(req,'response'))[0];
  };
}
async function read(res) {
  const chunks=[];
  for await(const chunk of res)chunks.push(chunk);
  return Buffer.concat(chunks);
}
test('only the marked, exact HEAD and whole GET can reach the isolated service',()=>{
  const lane=createIndexPacer({openSource(){assert.fail('unexpected read')}});
  for(const [method,url,ua,headers] of [
    ['GET',path,'Browser'],['HEAD',path,'Browser'],['POST',path,agent],
    ['GET',path+'?v=1',agent],['GET','/',agent],['GET',path,agent,{range:'bytes=1-10'}],
    ['GET','/trading-post/wardrobe/effects/index.json',agent]
  ]) assert.equal(lane({method,url,headers:{'user-agent':ua,...headers}}),false);
});
test('HEAD reads real metadata, GET paces the full body and rejects concurrent checks',async t=>{
  const bytes=Buffer.alloc(320*1024,43);
  const seen=[];
  const request=await listen(t,async method=>{seen.push(method);return source(bytes)});
  const head=await request('HEAD');
  assert.equal(head.headers['x-wb-index-pace'],'245760');
  assert.equal(Number(head.headers['content-length']),bytes.length);
  assert.equal((await read(head)).length,0);
  const started=performance.now();
  const first=await request();
  assert.equal(first.statusCode,200);
  assert.equal(first.headers['x-wb-index-pace'],'245760');
  assert.match(first.headers['cache-control'],/no-store/);
  const busy=await request();
  assert.equal(busy.statusCode,429);
  await read(busy);
  assert.deepEqual(await read(first),bytes);
  assert.ok(performance.now()-started>=1200);
  assert.deepEqual(seen,['HEAD','GET']);
});
test('no redirection, compressed or missing origin, excess or truncated body can pass',async t=>{
  const bad=[source(Buffer.from('x'),1,301),source(Buffer.from('x'),0),
    Object.assign(source(Buffer.from('x')),{headers:{'content-encoding':'gzip','content-length':'1'}}),
    source(Buffer.from('xxx'),2),source(Buffer.from('x'),2)];
  const request=await listen(t,async()=>bad.shift());
  for(let i=0;i<3;i++){
    const res=await request();
    assert.equal(res.statusCode,503);
    assert.equal(res.headers['x-wb-index-pace'],undefined);
    await read(res);
  }
  for(let i=0;i<2;i++)await assert.rejects(async()=>read(await request()));
});
