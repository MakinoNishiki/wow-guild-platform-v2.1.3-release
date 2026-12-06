'use strict';
const fs = require('node:fs');
const { setTimeout:delay } = require('node:timers/promises');
const { boundaryTools:t, isNativeRejection } = require('../contracts.cjs');
const file='/state/incremental-synthetic.json';
const state={};
const expect=t.expect;
async function sendRecovery(actor) {
  const before=(await t.messages()).length;
  expect((await t.request('/recover',{body:{email:actor.email}})).status===200,'incremental_recovery_sent');
  actor.code=t.code(await t.mail(actor.email,before));
}
async function ordinary(name) {
  const actor=await t.confirmed(name);
  actor.session=(await t.signIn(actor)).data;
  return actor;
}
async function seed() {
  state.expired=await t.actor('expired'); state.valid=await t.actor('valid');
  state.rotation=await t.actor('rotation');
  const immediate=await t.request('/resend',{body:{type:'signup',email:state.rotation.email}});
  expect(isNativeRejection(immediate,[429],['over_email_send_rate_limit']),'direct_immediate_resend_rejected');
  for (const name of ['recover-expired','recover-valid']) { state[name]=await t.confirmed(name); await sendRecovery(state[name]); }
  for (const name of ['reauth-expired','reauth-valid','before24','after24']) {
    state[name]=await ordinary(name);
    if (name.startsWith('reauth')) {
      const before=(await t.messages()).length;
      expect((await t.request('/reauthenticate',{method:'GET',token:state[name].session.access_token})).status===200,'incremental_reauth_sent');
      state[name].code=t.code(await t.mail(state[name].email,before));
    }
  }
  fs.writeFileSync(file,JSON.stringify(state),{mode:0o600});
}
async function refresh(actor) {
  const result=await t.request('/token?grant_type=refresh_token',{body:{refresh_token:actor.session.refresh_token}});
  expect(result.status===200,'incremental_refresh_preserves_session'); return result.data.access_token;
}
async function check() {
  Object.assign(state,JSON.parse(fs.readFileSync(file,'utf8')));
  expect(isNativeRejection(await t.verify(state.expired),[403],['otp_expired']),'signup_610_seconds_expired');
  expect(Boolean((await t.verify(state.valid)).data.access_token),'signup_590_seconds_valid');
  for (const age of ['expired','valid']) {
    const result=await t.verify(state['recover-'+age],'recovery');
    expect(age==='expired' ? isNativeRejection(result,[403],['otp_expired']) : Boolean(result.data.access_token),'recovery_'+age+'_ttl');
  }
  for (const age of ['expired','valid']) {
    const actor=state['reauth-'+age], token=await refresh(actor);
    const result=await t.request('/user',{method:'PUT',token,body:{current_password:actor.password,password:t.password(),nonce:actor.code}});
    expect(age==='expired' ? isNativeRejection(result,[400],['reauthentication_not_valid']) : result.status===200,'reauth_'+age+'_ttl');
  }
  for (const name of ['before24','after24']) {
    const actor=state[name], token=await refresh(actor);
    const result=await t.request('/user',{method:'PUT',token,body:{current_password:actor.password,password:t.password()}});
    expect(name==='before24' ? result.status===200 : isNativeRejection(result,[400],['reauthentication_needed']),name+'_native_nonce_policy');
  }
  const before=(await t.messages()).length;
  expect((await t.request('/resend',{body:{type:'signup',email:state.rotation.email}})).status===200,'resend_allowed_after_61_seconds');
  const next=t.code(await t.mail(state.rotation.email,before));
  if (next!==state.rotation.code) expect(isNativeRejection(await t.verify(state.rotation),[403],['otp_expired']),'rotated_previous_code_rejected');
  else t.report.observations.push({name:'random_otp_collision_rotation_not_proven'});
  state.rotation.code=next;
  expect(Boolean((await t.verify(state.rotation)).data.access_token),'rotated_latest_code_accepted');
  // 已核对 burst=30；本夹具补充率为 1/5min，避免重跑高配额核心矩阵。
  const wrong=()=>t.request('/verify',{body:{type:'signup',email:'req227-missing@example.test',token:'000000'}});
  const results=await Promise.all(Array.from({length:40},wrong));
  expect(results.some(value=>isNativeRejection(value,[429],['over_request_rate_limit'])),'native_verify_request_limit_enforced');
  fs.unlinkSync(file);
}
async function main() {
  if (process.env.REQ227_RUN_CONTRACTS!=='isolated') throw new Error('isolated_marker_required');
  const capture=await (await fetch('http://capture:8025/health')).json();
  expect(capture.environment==='req227-isolated-capture' && capture.outbound===false,'incremental_capture_has_no_outbound');
  let ready=false;
  for (let attempt=0;attempt<90;attempt++) {
    try { const result=await t.request('/health',{method:'GET'}); if (result.status===200 && /2\.189\.0/.test(result.data.version)) {ready=true;break;} } catch {}
    await delay(1000);
  }
  expect(ready,'incremental_fixed_native_auth_ready');
  if (process.argv[2]==='seed') await seed();
  else if (process.argv[2]==='check') await check();
  else throw new Error('unknown_incremental_phase');
}
main().catch(error=>{ t.report.failed++; t.report.checks.push(/^[a-z0-9_]+$/.test(error.message)?error.message:'incremental_execution_error'); })
  .finally(()=>console.log(JSON.stringify({...t.report,environment:'req227-isolated-boundaries'})));
