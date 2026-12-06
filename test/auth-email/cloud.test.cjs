const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../../js/auth-email/service.js');

function load(enabled=true) {
  const user={ id:'synthetic-user', email:'a@example.test', email_confirmed_at:'2026-12-06T00:00:00Z' };
  const session={ user,access_token:'synthetic-access',refresh_token:'synthetic-refresh' };
  let listener, guildReads=0, creates=0, guildFailure=false;
  let tagResult={data:{tag_num:12345}};
  const auth={ getUser:async()=>({data:{user}}), getSession:async()=>({data:{session}}),
    signUp:async()=>({data:{user,session:null}}), onAuthStateChange:fn=>{listener=fn;},
    signInWithPassword:async()=>{ listener?.('SIGNED_IN',session); return {data:{user,session}}; },
    signOut:async()=>({}),stopAutoRefresh(){} };
  function from(table) {
    if (table==='guild_members') guildReads++;
    const chain={};
    for (const key of ['select','eq','order','insert','limit']) chain[key]=()=>chain;
    chain.then=(resolve,reject)=>Promise.resolve({data:[],error:table==='guild_members' && guildFailure ? {code:'synthetic_unavailable'} : null}).then(resolve,reject);
    chain.maybeSingle=async()=>tagResult;
    return chain;
  }
  const window={ iaOnSignedOut(){}, navigator:{locks:{request:(_name,action)=>action()}}, AuthEmailService:core,supabase:{ createClient:()=>{ creates++; return {auth,from}; } } };
  const store=new Map();
  const context=vm.createContext({window,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    performance:{now:()=>0},console:{debug(){},warn(){},error(){}},setTimeout,clearTimeout,
    document:{body:{dataset:{}}},fetch:async url=>({ok:true,json:async()=>url==='/api/supabase-config'?{url:'http://127.0.0.1:18228',anonKey:'synthetic'}:{enabled}}) });
  vm.runInContext(fs.readFileSync(require.resolve('../../js/cloud.js'),'utf8'),context);
  return { cloud:window.CloudSync, user,auth,session,event:(...args)=>listener(...args),reads:()=>guildReads,creates:()=>creates, failGuild:value=>{guildFailure=value;},
    deferTag:()=>{let finish;tagResult=new Promise(resolve=>{finish=resolve;});return finish;} };
}

test('CloudSync 注册 pending 在新模式和旧模式都不从 user 或旧 session 初始化', async () => {
  for (const enabled of [true,false]) {
    const f=load(enabled); await f.cloud.init(); await f.cloud.signUp('a@example.test','Synthetic123','合成');
    assert.equal(f.cloud.getCachedUser(),null);
    assert.equal(f.cloud.isCloudMode(),false);
    assert.equal(f.reads(),0);
  }
});

test('并发初始化只创建一个主 SDK；登录事件与显式登录只初始化一次业务', async () => {
  const f=load(); await Promise.all([f.cloud.init(),f.cloud.init()]);
  assert.equal(f.creates(),1); f.cloud.setupAuthListener(); f.cloud.setupAuthListener();
  await f.cloud.signIn('a@example.test','Synthetic123');
  f.event('SIGNED_IN',f.session); await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(f.reads(),1);
  assert.equal(f.cloud.getCachedUser().id,f.user.id);
  assert.equal(f.cloud.getTagNum(),12345);
  f.event('SIGNED_OUT',null);
  assert.equal(f.cloud.getTagNum(),null);
});

test('未确认用户不能通过登录返回或 Auth 事件进入业务初始化', async () => {
  const f=load(); f.user.email_confirmed_at=null;
  await f.cloud.init(); f.cloud.setupAuthListener();
  await assert.rejects(f.cloud.signIn('a@example.test','Synthetic123'),{code:'email_not_confirmed'});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(f.cloud.getCachedUser(),null); assert.equal(f.reads(),0);
});

test('退出意图使进行中的密码登录失效，迟到返回不重建用户和业务', async () => {
  const f=load(); await f.cloud.init(); f.cloud.setupAuthListener();
  let finish;
  f.auth.signInWithPassword=()=>new Promise(resolve=>{finish=resolve;});
  const pending=f.cloud.signIn('a@example.test','Synthetic123');
  await new Promise(resolve=>setTimeout(resolve,0));
  const leaving=f.cloud.signOut();
  finish({ data:{user:f.user,session:f.session} });
  await assert.rejects(pending,{code:'cancelled'});
  await leaving;
  assert.equal(f.cloud.getCachedUser(),null); assert.equal(f.reads(),0);
});

test('广播缓存尚未更新时，注册确认也不得覆盖主 SDK 已有会话', async () => {
  const f=load(); await f.cloud.init();
  let promoted=0;
  f.auth.verifyOtp=async()=>({data:{user:f.user,session:f.session}});
  f.auth.setSession=async()=>{promoted++;return {data:{session:f.session}};};
  f.cloud.getAuthEmail().resumeRegistration('a@example.test');
  await assert.rejects(f.cloud.getAuthEmail().verify('012345'),{code:'cancelled'});
  assert.equal(promoted,0);
});

test('业务初始化读取失败后可以重试，不永久缓存失败或假报无公会', async () => {
  const f=load(); await f.cloud.init();
  f.failGuild(true);
  await assert.rejects(f.cloud.signIn('a@example.test','Synthetic123'));
  const before=f.reads(); f.failGuild(false);
  await f.cloud.signIn('a@example.test','Synthetic123');
  assert.equal(f.reads(),before+1);
});

test('退出后的迟到数字ID读取不能恢复已清除的用户状态', async () => {
  const f=load(); await f.cloud.init(); f.cloud.setupAuthListener();
  const finish=f.deferTag(); await f.cloud.signIn('a@example.test','Synthetic123');
  f.event('SIGNED_OUT',null); finish({data:{tag_num:67890}});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(f.cloud.getTagNum(),null);
  assert.equal(f.cloud.getCachedUser(),null);
});
