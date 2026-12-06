'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../../assets/vendor/supabase-js-2.js'),'utf8');

// ---- 固定真实SDK → loopback HTTP合成Auth；不等于再次执行原生Auth ----
test('固定SDK真实HTTP保留注册/重发/两类验码/reauth/最终改密/global的wire契约', async () => {
  const calls = [];
  const user={id:'00000000-0000-4000-8000-000000000001',email:'wire@example.test',
    email_confirmed_at:'2026-12-07T00:00:00Z',aud:'authenticated',role:'authenticated'};
  const exp=Math.floor(Date.now()/1000)+3600;
  const access=[{alg:'HS256',typ:'JWT'},{sub:user.id,role:'authenticated',aud:'authenticated',exp}]
    .map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.synthetic-signature';
  const session={user,access_token:access,refresh_token:'synthetic-wire-refresh',
    token_type:'bearer',expires_in:3600,expires_at:exp};
  const server=http.createServer(async(req,res)=>{
    let raw=''; for await(const chunk of req)raw+=chunk;
    const url=new URL(req.url,'http://127.0.0.1');
    const body=raw?JSON.parse(raw):null;
    calls.push({method:req.method,path:url.pathname,query:url.searchParams.toString(),
      body,authorization:req.headers.authorization,apikey:req.headers.apikey});
    res.setHeader('Content-Type','application/json');
    if(url.pathname==='/auth/v1/signup')return res.end(JSON.stringify({user:{...user,email_confirmed_at:null}}));
    if(url.pathname==='/auth/v1/verify')return res.end(JSON.stringify(session));
    if(url.pathname==='/auth/v1/user')return res.end(JSON.stringify({user}));
    if(url.pathname==='/auth/v1/logout'){res.statusCode=204;return res.end();}
    if(['/auth/v1/resend','/auth/v1/reauthenticate','/auth/v1/recover'].includes(url.pathname))return res.end('{}');
    res.statusCode=404;res.end(JSON.stringify({error_code:'unexpected_synthetic_path'}));
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;
  const allowed=new Set(['/auth/v1/signup','/auth/v1/resend','/auth/v1/verify',
    '/auth/v1/user','/auth/v1/reauthenticate','/auth/v1/logout','/auth/v1/recover']);
  const guarded=async(input,options)=>{
    const url=new URL(typeof input==='string'?input:input.url);
    assert.equal(url.origin,origin,'SDK must not contact any external origin');
    assert.ok(allowed.has(url.pathname),'unexpected path, including token refresh, is rejected');
    return fetch(input,{...options,redirect:'error'});
  };
  const context=vm.createContext({URL,URLSearchParams,fetch:guarded,Headers,Request,Response,
    WebSocket,AbortController,AbortSignal,TextEncoder,TextDecoder,
    setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,Buffer,crypto:globalThis.crypto,
    console:{log(){},debug(){},warn(){},error(){}},
    process:{version:process.version,versions:{node:process.versions.node},env:{}}});
  vm.runInContext(source,context);
  const client=context.supabase.createClient(origin,'synthetic-wire-anon',{
    global:{fetch:guarded},auth:{persistSession:false,autoRefreshToken:false,
      detectSessionInUrl:false,storageKey:'synthetic-wire-only'}});
  const invoke=async(method,...args)=>{
    const result=await client.auth[method](...args);
    assert.equal(result.error,null,method+' should accept the synthetic wire response');
    return result;
  };
  try {
    const registered=await invoke('signUp',{email:user.email,password:'Synthetic123',
      options:{data:{display_name:'合成用户'}}});
    assert.equal(registered.data.session,null);
    await invoke('resend',{type:'signup',email:user.email});
    await invoke('verifyOtp',{type:'signup',email:user.email,token:'012345'});
    await invoke('reauthenticate');
    await invoke('updateUser',{password:'Synthetic456',current_password:'Synthetic123',nonce:'012345'});
    await invoke('resetPasswordForEmail',user.email);
    await invoke('verifyOtp',{type:'recovery',email:user.email,token:'654321'});
    await invoke('signOut',{scope:'global'});

    const one=(method,path)=>{
      const rows=calls.filter(v=>v.method===method&&v.path===path);
      assert.equal(rows.length,1,method+' '+path+' occurs once');return rows[0];
    };
    const signup=one('POST','/auth/v1/signup');
    assert.equal(signup.body.email,user.email);
    assert.equal(signup.body.password,'Synthetic123');
    assert.equal(signup.body.data.display_name,'合成用户');
    const resend=one('POST','/auth/v1/resend');
    assert.equal(resend.body.type,'signup');assert.equal(resend.body.email,user.email);
    const verified=calls.filter(v=>v.path==='/auth/v1/verify');
    assert.deepEqual(verified.map(v=>[v.method,v.body.type,v.body.email,v.body.token]),[
      ['POST','signup',user.email,'012345'],['POST','recovery',user.email,'654321']]);
    assert.equal(one('GET','/auth/v1/reauthenticate').authorization,'Bearer '+access);
    const update=one('PUT','/auth/v1/user');
    assert.equal(update.authorization,'Bearer '+access);
    assert.equal(update.body.password,'Synthetic456');
    assert.equal(update.body.current_password,'Synthetic123');
    assert.equal(update.body.nonce,'012345');
    assert.equal(one('POST','/auth/v1/recover').body.email,user.email);
    const logout=one('POST','/auth/v1/logout');
    assert.equal(logout.query,'scope=global');
    assert.equal(logout.authorization,'Bearer '+access);
    assert.ok(calls.every(v=>v.apikey==='synthetic-wire-anon'));
    assert.equal(calls.some(v=>v.path==='/auth/v1/token'),false);
  } finally {
    client.auth.stopAutoRefresh();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
});
