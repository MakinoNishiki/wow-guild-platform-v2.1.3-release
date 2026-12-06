'use strict';
const {randomUUID}=require('node:crypto');
const c=require('./common.cjs');
const {expect,scenario,actor,login,request,client,control,old,mailCode,ok}=c;

async function controlsDoNotAuthorize(){
  const a=await actor('legacy-unproven'),normal=await login(a);
  await control({mode:'off'});
  try{
    const flags=await request('/api/auth-email-config',{base:'http://website:5000'});
    expect(flags.data.enabled===false,'real_website_new_flow_switch_off');
    const send=await request('/auth/v1/recover',{method:'POST',body:{email:a.email}});
    expect(send.status===200,'website_off_does_not_disable_native_recovery_api');
    const verified=await client().auth.verifyOtp({type:'recovery',email:a.email,token:await mailCode(a)});
    expect(!verified.error&&verified.data.user.id===a.id,'autoconfirm_fixture_mailbox_holder_recovers_same_original_identity');
    for(const endpoint of ['otp','magiclink']){
      const value=await request('/auth/v1/'+endpoint,{method:'POST',body:{email:a.email,create_user:false}});
      expect(value.status===200||value.status===429&&c.code(value)==='over_email_send_rate_limit','website_off_native_'+endpoint+'_still_reachable_or_natively_limited');
    }
    await control({pauseAuth:true});
    for(const endpoint of ['signup','recover','otp','magiclink','resend','verify']){
      const value=await request('/auth/v1/'+endpoint,{method:'POST',body:{email:a.email,type:'signup',token:'000000',password:a.password}});
      expect(value.status===503,'existing_edge_pause_covers_'+endpoint);
    }
    expect((await request('/auth/v1/verify?type=signup&token=synthetic-invalid')).status===503,'edge_pause_covers_get_verify');
    expect((await request('/auth/v1/user',{method:'PUT',token:normal.session.access_token,body:{email:'req227-change@example.test'}})).status===503,'edge_pause_also_covers_all_user_updates');
    const preserved=await login(a);
    expect(preserved.user.id===a.id,'pause_preserves_existing_password_login_and_user_id');
    expect((await request('/auth/v1/user',{token:normal.session.access_token})).status===200,'pause_does_not_claim_existing_access_revoked');
  }finally{await control({pauseAuth:false,mode:'production'});}
  const restored=await request('/api/auth-email-config',{base:'http://website:5000'});
  expect(restored.data.enabled===true,'isolated_flag_and_edge_pause_rollback_restored');
}
async function changeEmail(){
  const a=await actor('email-a'),b=await actor('email-b'),session=await login(a);
  const target='req227-new-'+randomUUID()+'@example.test';
  const combined=await request('/auth/v1/user',{method:'PUT',token:session.session.access_token,
    body:{email:target,password:old.password(),current_password:'incorrect'}});
  expect(combined.status===400&&c.code(combined)==='current_password_invalid','combined_email_password_wrong_current_rejected');
  const after=await session.client.auth.getUser();
  expect(after.data.user.email===a.email&&!after.data.user.new_email,'rejected_combination_keeps_email_and_pending_state');
  const collision=await request('/auth/v1/user',{method:'PUT',token:session.session.access_token,body:{email:b.email}});
  expect(collision.status===422&&c.code(collision)==='email_exists','cannot_bind_another_existing_account_email');
  const before=(await old.messages()).length;
  const sent=await request('/auth/v1/user',{method:'PUT',token:session.session.access_token,body:{email:target}});
  expect(sent.status===200,'native_secure_email_change_requested_without_frontend_route');
  const links={};
  for(let i=0;i<60;i++){
    for(const message of await old.messages()){
      if(message.id<=before||![a.email,target].includes(message.to))continue;
      const html=old.decodeMail(message.raw);
      for(const text of html.match(/https?:\/\/[^\s"'<>]+/g)||[]){
        try{const url=new URL(text.replace(/&amp;/g,'&'));if(url.hostname==='edge'&&url.searchParams.get('type')==='email_change')links[message.to]=url.searchParams.get('token');}catch{}
      }
    }
    if(links[a.email]&&links[target])break;
    await c.delay(100);
  }
  expect(!!links[a.email]&&!!links[target],'native_email_change_sends_current_and_new_mailbox_proofs');
  const confirm=hash=>request('/auth/v1/verify',{method:'POST',body:{type:'email_change',token_hash:hash}});
  const onlyNew=await confirm(links[target]);
  expect(onlyNew.status===200&&(await session.client.auth.getUser()).data.user.email===a.email,'new_mailbox_only_does_not_complete_secure_email_change');
  const both=await confirm(links[a.email]);
  const user=await session.client.auth.getUser();
  expect(both.status===200&&user.data.user.id===a.id&&user.data.user.email===target,'both_mailbox_proofs_change_email_without_changing_user_id');
}
async function identityAndMetadata(){
  const a=await actor('identity-a'),b=await actor('identity-b'),s=await login(a),other=await login(b);
  const token=s.session.access_token;
  const admin=await request('/auth/v1/user',{method:'PUT',token,body:{app_metadata:{role:'superadmin'}}});
  expect(admin.status===403&&c.code(admin)==='not_admin','raw_app_metadata_escalation_rejected');
  ok(await s.client.auth.updateUser({data:{role:'superadmin'}}),'untrusted_user_metadata_is_not_authority');
  const forbidden=await request('/api/db/rest/v1/game_patches',{base:'http://website:5000',method:'POST',token,body:{name:'synthetic'}});
  expect(forbidden.status===403,'actual_node_does_not_trust_user_metadata_admin_role');
  const authz=await request('/auth/v1/user/identities/authorize?provider=github',{token});
  expect([400,404,422].includes(authz.status),'unconfigured_native_manual_linking_not_authorized');
  const foreignId=other.user.identities?.[0]?.identity_id||other.user.identities?.[0]?.id;
  expect(!!foreignId,'synthetic_foreign_identity_exists');
  const unlink=await request('/auth/v1/user/identities/'+foreignId,{method:'DELETE',token});
  expect([400,403,404,422].includes(unlink.status),'foreign_identity_unlink_rejected_in_fixed_config');
  const anon=await request('/auth/v1/signup',{method:'POST',body:{}});
  expect(anon.status===422&&c.code(anon)==='anonymous_provider_disabled','anonymous_signup_disabled_in_target_profile');
  const sso=await request('/auth/v1/sso',{method:'POST',body:{domain:'example.test'}});
  expect([400,404,422].includes(sso.status),'unconfigured_sso_not_a_credential_bypass');
  c.report.observations.push({name:'identity_entry_rejections',statuses:{link:authz.status,unlink:unlink.status,sso:sso.status},
    production_settings_verified:false});
}
async function recoveryCombinedUpdate(){
  const a=await actor('combined-recovery'),auth=client();
  ok(await auth.auth.resetPasswordForEmail(a.email),'recovery_combined_send');
  const session=ok(await auth.auth.verifyOtp({email:a.email,token:await mailCode(a),type:'recovery'}),'recovery_combined_verified');
  const password=old.password(),email='req227-combined-new-'+randomUUID()+'@example.test';
  const updated=await request('/auth/v1/user',{method:'PUT',token:session.session.access_token,
    body:{email,password,current_password:'incorrect'}});
  expect(updated.status===200,'native_recovery_combined_update_has_current_password_exception');
  const user=await auth.auth.getUser();
  expect(user.data.user.id===a.id&&user.data.user.email===a.email,'combined_recovery_keeps_old_email_until_secure_change_proofs');
  const fresh=await client().auth.signInWithPassword({email:a.email,password});
  expect(!fresh.error,'combined_recovery_password_really_changed_without_old_password');
  c.report.observations.push({name:'recovery_combined_email_password_native_exception',
    ordinary_current_password_guarantee_applies:false,production_legacy_risk_still_open:true});
}
async function run(){
  await scenario('website_switch_and_authoritative_pause',controlsDoNotAuthorize);
  await scenario('direct_native_email_change',changeEmail);
  await scenario('direct_identity_and_metadata',identityAndMetadata);
  await scenario('recovery_combined_email_password',recoveryCombinedUpdate);
}
module.exports={run};
