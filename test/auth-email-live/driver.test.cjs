'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {invoke,templates}=require('../../scripts/auth-email-live/driver.cjs');

test('固定四模板路径有指纹校验且不映射任意文件',()=>{
  const files=templates();
  assert.deepEqual([...files.keys()].sort(),['confirmation','password-changed-notification','reauthentication','recovery']
    .map(v=>'/auth-email/req227-v1/'+v+'.html').sort());
  assert.match(files.get('/auth-email/req227-v1/confirmation.html').toString(),/魔兽管家/);
  assert.equal(files.has('/.env'),false);
});

test('未置人工联调环境时请求立即拒绝且不访问网络',async()=>{
  const before=process.env.REQ227_LIVE_OPERATOR;delete process.env.REQ227_LIVE_OPERATOR;
  try{await assert.rejects(invoke({action:'auth',path:'/signup',method:'POST'}),/operator_environment_required/);}
  finally{if(before!==undefined)process.env.REQ227_LIVE_OPERATOR=before;}
});

test('私有HTTP驱动限定原生路径/方法，只返回会话必要字段',async()=>{
  const previous=process.env.REQ227_LIVE_OPERATOR;process.env.REQ227_LIVE_OPERATOR='authorized-session';
  const real=global.fetch;const calls=[];
  global.fetch=async(url,options)=>{calls.push({url,options});return {status:200,json:async()=>({
    access_token:'synthetic-access',refresh_token:'synthetic-refresh',user:{id:'synthetic-owner',email:'must-not-return@example.test',other:'private'}})};};
  try{
    await assert.rejects(invoke({action:'auth',path:'https://production.invalid/user',method:'GET'}));
    await assert.rejects(invoke({action:'auth',path:'/user',method:'GET'}));
    assert.equal(calls.length,0);
    const result=await invoke({action:'auth',path:'/verify',method:'POST',body:{token:'012345'}});
    assert.equal(calls[0].url,'http://auth:9999/verify');assert.equal(calls[0].options.redirect,'manual');
    assert.deepEqual(result,{status:200,access_token:'synthetic-access',refresh_token:'synthetic-refresh',user_id:'synthetic-owner'});
  }finally{global.fetch=real;if(previous===undefined)delete process.env.REQ227_LIVE_OPERATOR;else process.env.REQ227_LIVE_OPERATOR=previous;}
});

test('补测只向固定新Auth创建已确认合成用户，不调用signup/invite发信',async()=>{
  const previous=process.env.REQ227_LIVE_OPERATOR;process.env.REQ227_LIVE_OPERATOR='authorized-session';
  const real=global.fetch;const calls=[];
  global.fetch=async(url,options)=>{calls.push({url,options});return {status:200,json:async()=>({id:'synthetic-owner'})};};
  try{
    const result=await invoke({action:'fixture',recipient:'owned@example.test',password:'Req227-'+'a'.repeat(32)+'A1',service_token:'header.payload.signature'});
    assert.equal(result.user_id,'synthetic-owner');assert.equal(calls.length,1);
    assert.equal(calls[0].url,'http://auth:9999/admin/users');assert.equal(calls[0].options.method,'POST');
    assert.deepEqual(JSON.parse(calls[0].options.body),{email:'owned@example.test',password:'Req227-'+'a'.repeat(32)+'A1',email_confirm:true});
    await assert.rejects(invoke({action:'auth',path:'/admin/users',method:'POST',token:'anything'}));
    assert.equal(calls.length,1);
  }finally{global.fetch=real;if(previous===undefined)delete process.env.REQ227_LIVE_OPERATOR;else process.env.REQ227_LIVE_OPERATOR=previous;}
});
