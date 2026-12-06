'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,'assets/vendor/supabase-js-2.js'),'utf8');
async function measure(ttl){
  let refreshes=0,sequence=0;
  const user={id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.test',email_confirmed_at:'2026-01-01T00:00:00Z'};
  const session=()=>{
    const payload={sub:user.id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+ttl};
    const token=[{alg:'HS256',typ:'JWT'},payload].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.synthetic-signature';
    return{user,access_token:token,refresh_token:'synthetic-refresh-'+(++sequence),token_type:'bearer',expires_in:ttl,expires_at:payload.exp};
  };
  const fetch=async(input)=>{
    const url=new URL(input);
    assert.equal(url.origin,'https://isolated.invalid');
    if(url.pathname==='/auth/v1/token'){
      if(url.searchParams.get('grant_type')==='refresh_token')refreshes++;
      return new Response(JSON.stringify(session()),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(url.pathname==='/rest/v1/user_profiles')return new Response(JSON.stringify([{user_id:user.id}]),{status:200});
    throw Error('unexpected_synthetic_endpoint');
  };
  const context=vm.createContext({URL,URLSearchParams,fetch,Headers,Request,Response,WebSocket,AbortController,AbortSignal,
    TextEncoder,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,Buffer,crypto:globalThis.crypto,
    console:{log(){},warn(){},error(){},debug(){}},process:{version:process.version,versions:{node:process.versions.node},env:{}}});
  vm.runInContext(source,context);
  const client=context.supabase.createClient('https://isolated.invalid','synthetic-anon',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'synthetic-expiry-'+ttl}});
  const logged=await client.auth.signInWithPassword({email:user.email,password:'synthetic-password'});
  assert.equal(logged.error,null);
  const result=await client.from('user_profiles').select('user_id');
  assert.equal(result.error,null);assert.equal(result.data.length,1);
  return refreshes;
}
test('真实固定SDK即使关闭自动刷新，也会因70秒JWT立即执行按需刷新',async()=>{
  assert.ok(await measure(70)>0);
});
test('隔离profile的JWT必须支持真实SDK正常读请求而不立即旋转共享refresh',async()=>{
  const config=fs.readFileSync(path.join(root,'scripts/auth-email-integration/profile.py'),'utf8');
  const ttl=Number(config.match(/'GOTRUE_JWT_EXP':'(\d+)'/)[1]);
  assert.equal(await measure(ttl),0,'The actual test JWT lifetime must exceed the fixed SDK refresh margin');
});
