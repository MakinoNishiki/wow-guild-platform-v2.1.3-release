'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {probe,waitForAuth,safeError}=require('../../scripts/auth-email-integration/cases/readiness.cjs');
const response=(status=200,version='v2.189.0')=>({status,json:async()=>({version})});

test('就绪探测区分直连Auth正常与TLS链失败，且不输出原始错误或秘密',async()=>{
  const fetch=async url=>{
    if(url.startsWith('http://auth:'))return response();
    throw Object.assign(new Error('secret-token-and-mail-body'),{cause:{code:'UNABLE_TO_VERIFY_LEAF_SIGNATURE'}});
  };
  assert.deepEqual(await probe('auth_direct',{fetch}),{target:'auth_direct',status:200,version_matches:true});
  const tls=await probe('auth_tls',{fetch});
  assert.deepEqual(tls,{target:'auth_tls',transport_error:'UNABLE_TO_VERIFY_LEAF_SIGNATURE'});
  assert.ok(!JSON.stringify(tls).includes('secret'));
});
test('就绪响应保留HTTP状态和固定版本匹配，不泄漏响应正文',async()=>{
  assert.deepEqual(await probe('auth_tls',{fetch:async()=>response(502,'private-body')}),{target:'auth_tls',status:502,version_matches:false});
  assert.deepEqual(await probe('auth_direct',{fetch:async()=>response(200,'v9.0.0')}),{target:'auth_direct',status:200,version_matches:false});
});
test('错误分类只允许固定传输枚举，拒绝攻击者控制的code与message',()=>{
  assert.equal(safeError({code:'secret-key',cause:{message:'private'}}),'unclassified');
  assert.equal(safeError({cause:{code:'ECONNREFUSED'}}),'ECONNREFUSED');
  assert.equal(safeError({name:'TimeoutError'}),'TIMEOUT');
});
test('就绪失败保留分层证据、有限重试，并以明确标签拒绝',async()=>{
  const observations=[],calls=[];
  await assert.rejects(waitForAuth({observations,attempts:2,delay:async()=>{},fetch:async url=>{
    calls.push(url);return response(url.startsWith('https:')?502:200);
  }}),e=>e.safeLabel==='auth_readiness_failed');
  assert.equal(calls.filter(v=>v.includes('/auth/v1/health')).length,2);
  assert.equal(observations.find(v=>v.target==='auth_direct').status,200);
  assert.equal(observations.find(v=>v.target==='auth_tls').status,502);
});
test('成功只在原生固定版本与TLS反代同时可用时返回',async()=>{
  const observations=[];
  await waitForAuth({observations,attempts:1,fetch:async()=>response()});
  assert.equal(observations.filter(v=>v.version_matches).length,2);
});
test('探测只接受固定内部目标且不附带凭据或放宽TLS',async()=>{
  await assert.rejects(probe('https://production.invalid',{fetch:async()=>{throw Error('must not call');}}),/fixed_probe_required/);
  await probe('auth_tls',{fetch:async(url,options)=>{
    assert.equal(url,'https://edge:8443/auth/v1/health');assert.equal(options.headers,undefined);
    assert.equal(options.dispatcher,undefined);assert.equal(options.redirect,'manual');return response();
  }});
});
