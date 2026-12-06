'use strict';
const c=require('./common.cjs');
const {expect,scenario,actor,client,login,age,request,mailCode,old,timing,ok}=c;

async function signupExpiry(seconds){
  const a=await actor('signup-exp-'+seconds,{pending:true});
  const token=await mailCode(a);const stamp=await age(a,'confirmation_sent_at',seconds);
  const started=Date.now();
  const result=await a.client.auth.verifyOtp({email:a.email,token,type:'signup'});
  if(seconds===599)timing(stamp,'signup_599_measured_window',started);
  expect(seconds<600 ? !!result.data.session : c.code(result)==='otp_expired','signup_ttl_'+seconds);
}
async function recoveryExpiry(seconds){
  const a=await actor('recover-exp-'+seconds), auth=client();
  ok(await auth.auth.resetPasswordForEmail(a.email),'recovery_send');const token=await mailCode(a);
  const stamp=await age(a,'recovery_sent_at',seconds);
  const started=Date.now();
  const result=await auth.auth.verifyOtp({email:a.email,token,type:'recovery'});
  if(seconds===599)timing(stamp,'recovery_599_measured_window',started);
  expect(seconds<600 ? !!result.data.session : c.code(result)==='otp_expired','recovery_ttl_'+seconds);
}
async function reauthExpiry(seconds){
  const wire=[];
  const a=await actor('reauth-exp-'+seconds), s=await login(a,{onRequest:meta=>{
    if(meta.method==='PUT'&&meta.path==='/auth/v1/user')wire.push(meta.started);
  }});
  await age(a,'session',86401);
  ok(await s.client.auth.reauthenticate(),'reauth_send');const token=await mailCode(a);
  const stamp=await age(a,'reauthentication_sent_at',seconds);
  const started=Date.now();
  const result=await s.client.auth.updateUser({current_password:a.password,password:old.password(),nonce:token});
  if(seconds===599){
    expect(wire.length===1,'reauth599_exactly_one_native_put_observed');
    timing(stamp,'reauth_599_actual_put_window',wire[0]);
    c.report.observations.push({name:'reauth_599_wire_result',sdk_to_put_ms:wire.at(-1)?wire.at(-1)-started:null,
      status:result.error?(result.error.status??null):200,error_code:result.error?
        ['reauthentication_not_valid','current_password_invalid','session_not_found','refresh_token_not_found','over_request_rate_limit'].includes(c.code(result))?c.code(result):'unknown_redacted':null});
  }
  expect(seconds<600 ? !result.error : c.code(result)==='reauthentication_not_valid','reauth_ttl_'+seconds);
}
async function sessionBoundary(seconds){
  const a=await actor('session-'+seconds), s=await login(a);
  // 刷新同一session后再老化；检查刷新没有重置身份会话ID。
  const before=JSON.parse(Buffer.from(s.session.access_token.split('.')[1],'base64url')).session_id;
  const fresh=ok(await s.client.auth.refreshSession(),'refresh_same_session');
  const after=JSON.parse(Buffer.from(fresh.session.access_token.split('.')[1],'base64url')).session_id;
  expect(before===after,'refresh_keeps_native_session_id');
  const stamp=await age(a,'session',seconds);
  const started=Date.now();
  const result=await s.client.auth.updateUser({current_password:a.password,password:old.password()});
  if(seconds===86399)timing(stamp,'session_24h_minus_1s_measured_window',started);
  expect(seconds<86400 ? !result.error : c.code(result)==='reauthentication_needed','session_age_'+seconds+'_nonce_policy');
}
async function rotationAndReplay(){
  const a=await actor('rotation',{pending:true});const first=await mailCode(a);
  const immediate=await a.client.auth.resend({type:'signup',email:a.email});
  expect(c.code(immediate)==='over_email_send_rate_limit','native_direct_resend_before_60s_rejected');
  await age(a,'confirmation_sent_at',59);
  expect(c.code(await a.client.auth.resend({type:'signup',email:a.email}))==='over_email_send_rate_limit','native_resend_59_seconds_rejected');
  const at60=(await old.messages()).length;
  await age(a,'confirmation_sent_at',60);
  ok(await a.client.auth.resend({type:'signup',email:a.email}),'native_resend_60_seconds_plus_transport_accepted');
  await mailCode(a,at60);
  const before=(await old.messages()).length;
  await age(a,'confirmation_sent_at',61);
  ok(await a.client.auth.resend({type:'signup',email:a.email}),'native_resend_after_61s');
  const next=await mailCode(a,before);
  expect(next!==first,'native_random_rotation_distinct_sample');
  expect(c.code(await a.client.auth.verifyOtp({type:'signup',email:a.email,token:first}))==='otp_expired','rotated_old_code_rejected');
  ok(await a.client.auth.verifyOtp({type:'signup',email:a.email,token:next}),'rotated_current_code_accepted');
  expect(c.code(await a.client.auth.verifyOtp({type:'signup',email:a.email,token:next}))==='otp_expired','consumed_signup_code_rejected');
  const r=await actor('recovery-replay'), auth=client();
  ok(await auth.auth.resetPasswordForEmail(r.email),'recovery_replay_send');const token=await mailCode(r);
  ok(await auth.auth.verifyOtp({type:'recovery',email:r.email,token}),'recovery_code_first_consumption');
  expect(c.code(await client().auth.verifyOtp({type:'recovery',email:r.email,token}))==='otp_expired','consumed_recovery_code_rejected');
}
async function concurrentConsumption(){
  const a=await actor('concurrent-code',{pending:true}), token=await mailCode(a);
  const results=await Promise.all([client(),client()].map(auth=>auth.auth.verifyOtp({email:a.email,token,type:'signup'})));
  const accepted=results.filter(value=>!!value.data.session).length;
  const rejected=results.filter(value=>!!value.error);
  c.report.observations.push({name:'native_same_code_concurrent_consumption',accepted,rejected:rejected.length});
  expect(accepted>=1&&accepted<=2&&rejected.every(value=>c.code(value)==='otp_expired'),'same_code_concurrent_outcomes_are_native_sessions_or_consumed_rejection');
}
async function run(){
  for(const seconds of [599,600,601]){
    await scenario('signup_ttl_'+seconds,()=>signupExpiry(seconds));
    await scenario('recovery_ttl_'+seconds,()=>recoveryExpiry(seconds));
    await scenario('reauth_ttl_'+seconds,()=>reauthExpiry(seconds));
  }
  for(const seconds of [86399,86400,86401])await scenario('session_boundary_'+seconds,()=>sessionBoundary(seconds));
  await scenario('rotation_replay',rotationAndReplay);
  await scenario('concurrent_consumption',concurrentConsumption);
}
async function limits(){
  const wrong=()=>request('/auth/v1/verify',{method:'POST',body:{type:'signup',email:'req227-missing@example.test',token:'000000'},
    headers:{'X-Forwarded-For':'198.51.100.'+Math.floor(Math.random()*200),'Sb-Forwarded-For':'203.0.113.1'}});
  const values=await Promise.all(Array.from({length:40},wrong));
  const counts={};for(const value of values)counts[value.status]=(counts[value.status]||0)+1;
  c.report.observations.push({name:'native_verify_limiter_via_sanitized_edge',statuses:counts,configured_refill_per_5min:1});
  expect(values.some(v=>v.status===429),'native_verify_rate_limit_returns_429_despite_forged_forwarded_headers');
  const direct=await request('/verify',{base:'http://auth:9999',method:'POST',body:{type:'signup',email:'req227-missing@example.test',token:'000000'},
    headers:{'X-Forwarded-For':'192.0.2.113'}});
  c.report.observations.push({name:'internal_direct_auth_with_other_ip_header',status:direct.status});
  expect(direct.status===403,'direct_auth_ip_header_can_select_fresh_bucket_without_edge');
}
module.exports={run,limits,reauthExpiry};
