const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAuthEmail } = require('../../js/auth-email/service.js');

function fixture(extra={}) {
  const calls = [];
  const user = { id:'synthetic-a', email:'a@example.test', email_confirmed_at:'2026-12-06T00:00:00Z' };
  const session = { user, access_token:'synthetic-access', refresh_token:'synthetic-refresh' };
  const response = { signUp:{ data:{ user, session:null } }, verifyOtp:{ data:{ user, session } } };
  const clients = [];
  let mainUser = null;
  const makeClient = () => {
    const auth = {};
    for (const method of ['signUp','verifyOtp','resend','resetPasswordForEmail','reauthenticate','updateUser','signOut','setSession']) {
      auth[method] = async arg => { calls.push([method,arg]); return response[method] || { data:{ user } }; };
    }
    auth.getSession = async () => ({ data:{ session } });
    auth.stopAutoRefresh = () => {};
    const client = { auth }; clients.push(client); return client;
  };
  const main = makeClient();
  let now = 100000;
  const service = createAuthEmail({ main, makeClient, getUserId:() => mainUser,
    now:() => now, onGlobalSignOut:id => calls.push(['cleared',id]), ...extra });
  return { service, calls, response, user, session, clients, login:() => { mainUser=user.id; }, advance:n => { now+=n; } };
}

test('注册 pending 不修改主客户端，只有正确验码后才转交确认会话', async () => {
  const f = fixture();
  await f.service.register(' a@example.test ', 'Synthetic123', '合成用户');
  assert.equal(f.service.state().phase, 'signup');
  assert.equal(f.calls.filter(c => c[0] === 'setSession').length, 0);
  await assert.rejects(f.service.verify('12345'), { code:'invalid_otp' });
  await f.service.verify('012345');
  assert.deepEqual(f.calls.find(c => c[0] === 'verifyOtp')[1], { email:'a@example.test', token:'012345', type:'signup' });
  assert.equal(f.calls.filter(c => c[0] === 'setSession').length, 1);
});

test('恢复只写临时会话，成功更新后显式 global；失败退出只能重试退出', async () => {
  const f = fixture(); f.login();
  await f.service.recover('a@example.test');
  await f.service.verify('012345');
  assert.equal(f.calls.filter(c => c[0] === 'setSession').length, 0);
  f.response.signOut = { error:{ code:'unexpected_failure' } };
  await assert.rejects(f.service.updateRecovery('Otherpass456'), e => e.code === 'logout_failed');
  assert.equal(f.service.state().passwordChanged, true);
  await assert.rejects(f.service.updateRecovery('Otherpass789'), { code:'already_changed' });
  f.response.signOut = {};
  await f.service.retrySignOut();
  assert.deepEqual(f.calls.find(c => c[0] === 'updateUser')[1], { password:'Otherpass456' });
  assert.deepEqual(f.calls.filter(c => c[0] === 'signOut').map(c => c[1]), [{ scope:'global' },{ scope:'global' }]);
  assert.deepEqual(f.calls.find(c => c[0] === 'cleared'), ['cleared','synthetic-a']);
});

test('普通改密最终入口传 current_password，旧会话按需 reauth 而非再登录', async () => {
  const f = fixture(); f.login();
  f.response.updateUser = { error:{ code:'reauthentication_needed' } };
  await assert.rejects(f.service.changePassword('Oldpass123','Otherpass456'), { code:'reauthentication_needed' });
  assert.equal(f.service.state().needsReauth, true);
  await f.service.sendReauthentication();
  await assert.rejects(f.service.sendReauthentication(), { code:'cooldown' });
  f.response.updateUser = {};
  await f.service.changePassword('Oldpass123','Otherpass456','012345');
  const updates = f.calls.filter(c => c[0] === 'updateUser');
  assert.deepEqual(updates.map(c => c[1]), [
    { password:'Otherpass456', current_password:'Oldpass123' },
    { password:'Otherpass456', current_password:'Oldpass123', nonce:'012345' }
  ]);
  assert.equal(f.calls.some(c => c[0] === 'verifyOtp'), false);
});

test('重发 60 秒边界、控制字符先于 trim、取消后的迟到验码不登录', async () => {
  const f = fixture();
  await assert.rejects(f.service.register('\na@example.test', 'Synthetic123', '合成'), { code:'invalid_email' });
  await f.service.register('a@example.test', 'Synthetic123', '合成');
  f.advance(59999);
  await assert.rejects(f.service.resend(), { code:'cooldown' });
  f.advance(1); await f.service.resend();
  let finish;
  f.clients[1].auth.verifyOtp = () => new Promise(resolve => { finish=resolve; });
  const pending = f.service.verify('012345');
  await f.service.cancel();
  finish({ data:{ session:f.session, user:f.user } });
  await assert.rejects(pending, { code:'cancelled' });
  assert.equal(f.calls.some(c => c[0] === 'setSession'), false);
});

test('未知改密结果不自动重试；被拒绝的原密码也不触发 global', async () => {
  const f = fixture(); f.login();
  f.response.updateUser = { error:{ code:'current_password_invalid' } };
  await assert.rejects(f.service.changePassword('wrong','Changedpass456'), { code:'current_password_invalid' });
  assert.equal(f.calls.some(c => c[0] === 'signOut'), false);
  f.clients[1].auth.updateUser = async () => { f.calls.push(['unknown_update']); throw new TypeError('network'); };
  await assert.rejects(f.service.changePassword('Oldpass123','Changedpass456'));
  assert.equal(f.calls.filter(c => c[0] === 'unknown_update').length, 1);
  assert.equal(f.service.state().passwordChanged, false);
});

test('恢复取消撤销自己的会话；正常改密取消不撤销主登录会话', async () => {
  const f = fixture(); await f.service.recover('a@example.test'); await f.service.verify('012345');
  await f.service.cancel();
  assert.deepEqual(f.calls.find(c => c[0] === 'signOut')[1], { scope:'local' });
  assert.equal(f.service.state().phase,'idle');
  const g = fixture(); g.login(); g.response.updateUser={ error:{ code:'reauthentication_needed' } };
  await assert.rejects(g.service.changePassword('Oldpass123','Changedpass456'));
  await g.service.cancel();
  assert.equal(g.calls.some(c => c[0] === 'signOut'),false);
});

test('注册编辑/恢复刷新后可输入已有注册码，不重发且不持久保存凭据', async () => {
  const f = fixture();
  f.service.resumeRegistration('a@example.test');
  assert.equal(f.service.state().phase,'signup');
  assert.equal(f.calls.some(c => c[0] === 'signUp'),false);
  await f.service.verify('012345');
});

test('改密请求进行中不能丢弃结果或重置上下文，成功仍执行 global', async () => {
  const f=fixture(); f.login();
  let finish;
  f.response.updateUser=new Promise(resolve=>{finish=resolve;});
  const start=f.service.changePassword('Oldpass123','Changedpass456');
  await new Promise(resolve=>setTimeout(resolve,0));
  await assert.rejects(f.service.cancel(),{code:'operation_in_progress'});
  finish({});
  await start;
  assert.equal(f.calls.filter(c=>c[0]==='signOut').length,1);
  await f.service.cancel();
  assert.equal(f.service.state().passwordChanged,false);
});

test('上游错误消息即使携带凭据，也只展示白名单中文类别', () => {
  const vm=require('node:vm'), fs=require('node:fs');
  const window={};
  const context=vm.createContext({window,document:{addEventListener(){}}});
  vm.runInContext(fs.readFileSync(require.resolve('../../js/auth-email/view.js'),'utf8'),context);
  const echoed={code:'unknown_provider_code',message:'synthetic-password token=synthetic-private-body'};
  assert.equal(window.AuthEmailUI.message(echoed).includes('synthetic'),false);
  assert.equal(window.AuthEmailUI.message({...echoed,code:'current_password_invalid'}),'当前密码错误');
});

test('没有跨标签协调能力时新增认证操作显式拒绝且不发出Auth请求', async () => {
  const f=fixture({canCoordinate:()=>false});
  for(const action of [()=>f.service.register('a@example.test','Synthetic123','合成'),
    ()=>f.service.recover('a@example.test'),()=>f.service.verify('012345')]){
    await assert.rejects(action(),{code:'session_coordination_unavailable'});
  }
  f.login();
  await assert.rejects(f.service.changePassword('Oldpass123','Changedpass456'),{code:'session_coordination_unavailable'});
  assert.equal(f.calls.length,0);
});
