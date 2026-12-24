'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const endpoint = require('../../lib/blue-news/editor-snapshot.cjs');
test('private collector report cannot publish, leak text, or replace newer state',async()=>{
  const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const key=crypto.randomBytes(32);
  let t=1797866911;
  const run=endpoint({signingKey:()=>key,body:r=>r.text,now:()=>t*1000,publicKey});
  async function request(method,headers={},text){
    const res={setHeader(){},writeHead(n){this.status=n;},end(value){this.value=value;}};
    await run({method,headers,text},res);
    return res;
  }
  function send(data){
    const text=JSON.stringify(data);
    const sig=crypto.createHmac('sha256',key).update('wowbutler:blue-news:report:v1\n'+text).digest('hex');
    return request('POST',{'x-wb-report':sig},text);
  }
  const read={'x-wb-time':String(t),'x-wb-reader':crypto.sign('sha256',Buffer.from('wowbutler:blue-news:read:v1\n'+t),privateKey).toString('base64')};
  const data={at:t,boards:[171,346,352,353].flatMap(n=>['head','audit'].map(k=>[n,k,0,t,0])),
    errors:0,remaining:1,unsupported:0,blockedUntil:0,failed:0,held:1,tasks:[[88,49,'retail','a'.repeat(64),t]]};
  assert.equal((await request('GET')).status,403);
  assert.equal((await request('GET',read)).status,503);
  assert.equal((await request('POST',read)).status,403);
  assert.equal((await send({...data,raw:'forbidden'})).status,400);
  assert.equal((await send(data)).status,204);
  assert.equal((await send(data)).status,409);
  assert.equal((await request('GET')).status,403);
  assert.deepEqual(JSON.parse((await request('GET',read)).value),data);
  t++;
  for (const pendingTopics of [[[88,171,42,'body']],[[88,999,0,t]],[[88,347,-1,t]],[[88,347,0,t],[87,348,0,t]]])
    assert.equal((await send({...data,at:t,pendingTopics})).status,400);
  assert.equal((await send({...data,at:t,pendingTopics:[[88,347,42,t]]})).status,204);
  t+=300;
  assert.equal((await request('GET',read)).status,403);
  assert.equal((await send(data)).status,409);
});
