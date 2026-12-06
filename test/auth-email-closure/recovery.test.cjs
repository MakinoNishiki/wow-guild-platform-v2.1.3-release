'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createAuthEmail} = require('../../js/auth-email/service.js');

// ---- 真实网站编排模块 + 可控SDK边界；不冒称原生Auth或生产证据 ----
function fixture() {
  const calls = [], clients = [];
  const a = {id:'synthetic-a', email:'a@example.test', email_confirmed_at:'synthetic-confirmed'};
  let mainId = 'synthetic-b';
  function makeClient() {
    const id = clients.length;
    const client = {auth:{
      resetPasswordForEmail:async email => {calls.push({id,method:'recover',email});return {};},
      verifyOtp:async args => {calls.push({id,method:'verify',args});return {data:{user:a,session:{user:a}}};},
      updateUser:async args => {calls.push({id,method:'update',args});return {};},
      signOut:async args => {calls.push({id,method:'logout',args});return {};},
      stopAutoRefresh:() => {calls.push({id,method:'stop'});}
    }};
    clients.push(client); return client;
  }
  const main = makeClient();
  const service = createAuthEmail({main,makeClient,getUserId:()=>mainId,
    onGlobalSignOut:async id => {calls.push({method:'cleared',id});}});
  return {service,clients,calls,a,setMain:id=>{mainId=id;},main:()=>mainId};
}
async function verified(f) {
  await f.service.recover('a@example.test');
  await f.service.verify('012345');
}

test('恢复A取消撤销失败仍清临时状态，明确报错且不能误称服务端已撤销', async () => {
  const f=fixture(); await verified(f);
  f.clients[1].auth.signOut=async args=>{f.calls.push({id:1,method:'logout',args});return {error:{code:'synthetic_failure'}};};
  await assert.rejects(f.service.cancel(),{code:'cancel_revoke_failed'});
  assert.equal(f.service.state().phase,'idle');
  assert.equal(f.service.state().email,'');
  assert.equal(f.main(),'synthetic-b');
  assert.deepEqual(f.calls.filter(x=>x.method==='logout'),[{id:1,method:'logout',args:{scope:'local'}}]);
  assert.equal(f.calls.some(x=>x.method==='cleared'),false);
  await assert.rejects(f.service.updateRecovery('Synthetic456'),{code:'invalid_state'});
});

test('迟到的A验码在取消并开始B恢复后仅清理旧客户端，不能覆盖新上下文', async () => {
  const f=fixture(); await f.service.recover('a@example.test');
  let resolveVerify;
  f.clients[1].auth.verifyOtp=()=>new Promise(resolve=>{resolveVerify=resolve;});
  f.clients[1].auth.signOut=async args=>{f.calls.push({id:1,method:'logout',args});throw new Error('synthetic network');};
  const pending=f.service.verify('012345');
  await f.service.cancel();
  await f.service.recover('b@example.test');
  resolveVerify({data:{user:f.a,session:{user:f.a}}});
  await assert.rejects(pending,{code:'cancelled'});
  assert.equal(f.service.state().phase,'recovery');
  assert.equal(f.service.state().email,'b@example.test');
  assert.deepEqual(f.calls.filter(x=>x.method==='logout'),[{id:1,method:'logout',args:{scope:'local'}}]);
  assert.equal(f.calls.some(x=>x.method==='update'),false);
  assert.equal(f.main(),'synthetic-b');
});

test('恢复改密A期间主会话换C，退出失败重试仍只用A客户端，不重复改密', async () => {
  const f=fixture(); await verified(f);
  let attempts=0;
  f.clients[1].auth.signOut=async args=>{
    f.calls.push({id:1,method:'logout',args});
    return ++attempts===1 ? {error:{code:'synthetic_failure'}} : {};
  };
  f.setMain('synthetic-c');
  await assert.rejects(f.service.updateRecovery('Synthetic456'),{code:'logout_failed'});
  await assert.rejects(f.service.cancel(),{code:'logout_failed'});
  await assert.rejects(f.service.updateRecovery('Synthetic789'),{code:'already_changed'});
  const result=await f.service.retrySignOut();
  assert.equal(result.userId,'synthetic-a');
  assert.equal(f.main(),'synthetic-c');
  assert.equal(f.calls.filter(x=>x.method==='update').length,1);
  assert.deepEqual(f.calls.filter(x=>x.method==='logout').map(x=>[x.id,x.args.scope]),[[1,'global'],[1,'global']]);
  assert.deepEqual(f.calls.filter(x=>x.method==='cleared'),[{method:'cleared',id:'synthetic-a'}]);
});

test('恢复改密响应在取消尝试后迟到成功，取消被拒绝且成功后继续global', async () => {
  const f=fixture(); await verified(f);
  let resolveUpdate;
  f.clients[1].auth.updateUser=args=>{f.calls.push({id:1,method:'update',args});return new Promise(resolve=>{resolveUpdate=resolve;});};
  const pending=f.service.updateRecovery('Synthetic456');
  await assert.rejects(f.service.cancel(),{code:'operation_in_progress'});
  resolveUpdate({});
  const result=await pending;
  assert.equal(result.passwordChanged,true);
  assert.equal(f.service.state().phase,'complete');
  assert.deepEqual(f.calls.filter(x=>x.method==='logout').map(x=>x.args),[{scope:'global'}]);
  assert.equal(f.main(),'synthetic-b');
});

test('恢复请求结果未知不自行重试，不虚报改密或global成功', async () => {
  const f=fixture(); await verified(f);
  f.clients[1].auth.updateUser=async args=>{f.calls.push({id:1,method:'update',args});throw new Error('synthetic timeout');};
  await assert.rejects(f.service.updateRecovery('Synthetic456'),/synthetic timeout/);
  assert.equal(f.calls.filter(x=>x.method==='update').length,1);
  assert.equal(f.service.state().passwordChanged,false);
  assert.equal(f.calls.some(x=>x.method==='logout'),false);
  assert.equal(f.calls.some(x=>x.method==='cleared'),false);
  assert.equal(f.main(),'synthetic-b');
});

test('刷新产生的新编排实例不继承恢复秘密，不把重建当原生撤销', async () => {
  const old=fixture(); await verified(old);
  const fresh=fixture();
  assert.equal(fresh.service.state().phase,'idle');
  await assert.rejects(fresh.service.updateRecovery('Synthetic456'),{code:'invalid_state'});
  assert.equal(fresh.calls.some(x=>['update','logout'].includes(x.method)),false);
  // 旧实例没有收到取消/退出请求；服务端会话是否仍有效由既有原生合同记录。
  assert.equal(old.calls.some(x=>x.method==='logout'),false);
});

test('验码返回其他邮箱或未确认用户时拒绝恢复更新，不撤销主账号', async () => {
  for (const user of [{id:'synthetic-c',email:'c@example.test',email_confirmed_at:'synthetic'},
    {id:'synthetic-a',email:'a@example.test',email_confirmed_at:null}]) {
    const f=fixture(); await f.service.recover('a@example.test');
    f.clients[1].auth.verifyOtp=async()=>({data:{user,session:{user}}});
    await assert.rejects(f.service.verify('012345'),{code:'invalid_session'});
    await assert.rejects(f.service.updateRecovery('Synthetic456'),{code:'invalid_state'});
    assert.equal(f.calls.some(x=>['update','logout','cleared'].includes(x.method)),false);
    assert.equal(f.main(),'synthetic-b');
  }
});
