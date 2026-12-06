'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {templateResponse}=require('../../lib/auth-email/templates.cjs');
const {safeResponseSummary}=require('../../scripts/auth-email/contracts.cjs');
const url='/auth-email/req227-v1/confirmation.html';

// ---- 真实项目模块的故障注入；不改模板文件，不运行原生Go或SMTP ----
test('模板读取失败/内容漂移均拒绝且不泄漏错误；故障解除后保持原ETag',()=>{
  const baseline=templateResponse(url,'GET');
  assert.equal(baseline.status,200);
  const read=fs.readFileSync;
  for(const behavior of ['missing','changed']){
    fs.readFileSync=function(file,...args){
      if(String(file).endsWith('confirmation.html')){
        if(behavior==='missing') throw new Error('synthetic-secret private-address@example.test');
        return Buffer.from('synthetic-private-template');
      }
      return read.call(this,file,...args);
    };
    try{
      const result=templateResponse(url,'GET');
      assert.equal(result.status,503);
      assert.equal(result.headers['Cache-Control'],'no-store');
      assert.equal(result.body,'Template unavailable');
      assert.doesNotMatch(JSON.stringify(result),/synthetic|example\.test/);
    }finally{fs.readFileSync=read;}
  }
  const restored=templateResponse(url,'GET');
  assert.equal(restored.headers.ETag,baseline.headers.ETag);
  assert.deepEqual(restored.body,baseline.body);
});

test('模板HTTP契约的HEAD/方法拒绝/未知路径不回显秘密或任意文件',()=>{
  assert.equal(templateResponse(url,'HEAD').body,undefined);
  assert.equal(templateResponse(url,'POST').status,405);
  assert.equal(templateResponse('/auth-email/req227-v1/.env','GET').status,404);
  assert.equal(templateResponse(url+'?token=synthetic-secret','GET').status,404);
});

test('未知/429/5xx上游错误通过真实UI白名单，不回显原错误或认证字段',()=>{
  const window={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../js/auth-email/view.js'),'utf8'),
    {window,document:{addEventListener(){}}});
  for(const status of [400,401,403,429,500,503]){
    const result=window.AuthEmailUI.message({status,code:'unknown_provider_code',
      message:'synthetic-secret private-address@example.test',access_token:'synthetic-access'});
    assert.doesNotMatch(result,/synthetic|example\.test/);
    assert.equal(typeof result,'string');
  }
});

test('工具异常报告去掉URL查询/邮箱/正文/令牌及未知供应商错误码',()=>{
  const result=safeResponseSummary('/recover?email=private@example.test&token=synthetic-secret',
    {status:503,data:{error_code:'synthetic-private-code',message:'synthetic-secret',access_token:'synthetic-access'}});
  assert.deepEqual(result,{name:'http_rejection',endpoint:'/recover',status:503,error_code:'unknown_redacted'});
  assert.doesNotMatch(JSON.stringify(result),/synthetic|example\.test|access_token/);
});
