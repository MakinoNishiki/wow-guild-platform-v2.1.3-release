'use strict';
const fs=require('node:fs'), vm=require('node:vm');
const {randomUUID,createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {boundaryTools:old}=require('../../auth-email/contracts.cjs');
const runtime=()=>{
  const value=JSON.parse(fs.readFileSync('/state/runtime.json','utf8'));
  if(value.marker!=='req227-native-integration'||value.url!=='https://edge:8443')throw new Error('isolated_runtime_required');
  return value;
};
const report={environment:'req227-final-integration',phase:process.argv[2],passed:0,failed:0,checks:[],observations:[]};
function expect(value,label){if(!value)throw Object.assign(new Error(label),{safeLabel:label});report.passed++;report.checks.push(label);}
async function scenario(name,action){
  try{await action();}catch(error){report.failed++;report.observations.push({scenario:name,failure:error.safeLabel||'execution_error_redacted'});}
}
async function request(path,{method='GET',body,token,base='https://edge:8443',headers={}}={}){
  if(!['https://edge:8443','http://website:5000','http://website:5001','http://auth:9999'].includes(base))throw new Error('fixed_internal_target_required');
  const response=await fetch(base+path,{method,redirect:'manual',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json',apikey:runtime().anon,...(token?{Authorization:'Bearer '+token}:{}),...headers},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=null;}
  return{status:response.status,data,location:response.headers.get('location')};
}
let factory;
function sdk(){
  if(factory)return factory;
  const context=vm.createContext({URL,URLSearchParams,fetch,Headers,Request,Response,WebSocket,
    AbortController,AbortSignal,TextEncoder,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval,
    atob,btoa,Buffer,crypto:globalThis.crypto,console:{debug(){},log(){},warn(){},error(){}},
    process:{version:process.version,versions:{node:process.versions.node},env:{}}});
  const source=fs.readFileSync('/work/assets/vendor/supabase-js-2.js','utf8');
  vm.runInContext(source,context);factory=context.supabase.createClient;
  report.observations.push({sdk_sha256:createHash('sha256').update(source).digest('hex')});
  return factory;
}
function client({onRequest}={}){
  const value=runtime();
  const tracedFetch=async(input,options)=>{
    const url=new URL(typeof input==='string'?input:input.url||String(input));
    onRequest({path:url.pathname,method:(options?.method||input.method||'GET').toUpperCase(),started:Date.now()});
    return fetch(input,options);
  };
  return sdk()(value.url,value.anon,{...(onRequest?{global:{fetch:tracedFetch}}:{}),
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'req227-'+randomUUID()}});
}
const code=result=>result?.error?.code||result?.data?.error_code||result?.data?.code;
function ok(result,label){expect(!result.error,label);return result.data;}
async function actor(name,{pending=false}={}){
  const value={email:'req227-'+name+'-'+randomUUID()+'@example.test',password:old.password()};
  if(pending){
    value.client=client();const data=ok(await value.client.auth.signUp({email:value.email,password:value.password}),'native_signup_pending_request');
    value.id=data.user.id;value.pending=data.session===null;
  }else{
    const result=await request('/auth/v1/admin/users',{method:'POST',token:runtime().service,body:{email:value.email,password:value.password,email_confirm:true}});
    expect(result.status===200,'synthetic_admin_fixture_created');value.id=result.data.id;
  }
  return value;
}
async function login(actor,options){const c=client(options);const data=ok(await c.auth.signInWithPassword({email:actor.email,password:actor.password}),'native_sdk_password_session');return{client:c,...data};}
async function mailCode(actor,after=0){return old.code(await old.mail(actor.email,after));}
async function age(actor,field,seconds){
  const result=await request('/rest/v1/rpc/req227_age',{method:'POST',token:runtime().service,body:{p_user:actor.id,p_field:field,p_seconds:seconds}});
  expect(result.status===200,'synthetic_time_fixture_applied');return result.data;
}
function timing(stamp,name,started){
  const elapsed=started/1000-stamp.stamped_at_epoch;
  report.observations.push({name,age_seconds:stamp.age_seconds,started_after_ms:Math.round(elapsed*1000),
    completed_after_ms:Math.round((Date.now()/1000-stamp.stamped_at_epoch)*1000)});
  expect(elapsed>=-0.1&&elapsed<0.8,'boundary_request_started_within_800ms');
}
async function control(body){return request('/control',{base:'http://website:5001',method:'POST',body});}
async function ready(){
  const health=await(await fetch('http://capture:8025/health')).json();
  expect(health.environment==='req227-isolated-capture'&&health.outbound===false,'capture_outbound_disabled');
  await require('./readiness.cjs').waitForAuth({observations:report.observations});
  try{runtime();}catch(error){
    report.observations.push({target:'isolated_runtime',transport_error:require('./readiness.cjs').safeError(error)});
    throw Object.assign(new Error('isolated_runtime_unavailable'),{safeLabel:'isolated_runtime_unavailable'});
  }
  expect(true,'fixed_native_auth_ready');
}
module.exports={report,expect,scenario,request,client,ok,code,actor,login,mailCode,age,timing,control,ready,runtime,delay,old};
