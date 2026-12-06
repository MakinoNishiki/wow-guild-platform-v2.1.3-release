'use strict';
const {randomUUID}=require('node:crypto');
const c=require('./common.cjs');
const {expect,scenario,request,client,actor,login,ok,mailCode,runtime,old}=c;
const core=require('../../../js/auth-email/service.js');

async function seed(a,b){
  const ga=randomUUID(),gb=randomUUID();
  const post=async(table,body)=>{
    const value=await request('/rest/v1/'+table,{method:'POST',token:runtime().service,body});
    expect(value.status===201,'isolated_business_seed_'+table);
  };
  await post('guilds',[{id:ga,name:'Synthetic guild A',owner_id:a.id,invite_code:randomUUID().slice(0,8)},
    {id:gb,name:'Synthetic guild B',owner_id:b.id,invite_code:randomUUID().slice(0,8)}]);
  await post('guild_members',[{guild_id:ga,user_id:a.id,role:'owner'},{guild_id:gb,user_id:b.id,role:'owner'}]);
  await post('user_profiles',[{user_id:a.id,display_name:'Synthetic A'},{user_id:b.id,display_name:'Synthetic B'}]);
  await post('notifications',[{guild_id:ga,user_id:a.id,title:'Synthetic A',is_read:false},{guild_id:gb,user_id:b.id,title:'Synthetic B',is_read:false}]);
  return{ga,gb};
}
async function registration(){
  const main=client(), service=core.createAuthEmail({main,makeClient:client,getUserId:()=>null});
  const email='req227-sdk-signup-'+randomUUID()+'@example.test',password=old.password();
  await service.register(email,password,'Synthetic registration');
  expect(!(await main.auth.getSession()).data.session,'native_pending_core_does_not_persist_main_session');
  const controlUser=await actor('pending-private-control');
  const inserted=await request('/rest/v1/user_profiles',{method:'POST',token:runtime().service,
    body:{user_id:controlUser.id,display_name:'Protected synthetic control'}});
  expect(inserted.status===201,'private_control_row_exists_before_unconfirmed_access_test');
  const wrong=await client().auth.signInWithPassword({email,password});
  expect(c.code(wrong)==='email_not_confirmed','native_sdk_unconfirmed_password_login_rejected');
  const anonymous=await request('/rest/v1/user_profiles?select=user_id');
  expect(anonymous.status===200&&anonymous.data.length===0,'unconfirmed_anonymous_has_no_private_rows');
  const denied=await request('/api/db/rest/v1/guilds?id=eq.'+randomUUID(),{base:'http://website:5000'});
  expect(denied.status===401,'actual_node_unconfirmed_client_without_session_rejected');
  const data=await service.verify(await mailCode({email}));
  expect(data.user.email_confirmed_at&&(await main.auth.getUser()).data.user.id===data.user.id,'native_core_confirmed_session_transferred_through_sdk');
}
async function integration(){
  const a=await actor('sdk-a'),b=await actor('sdk-b'),{ga,gb}=await seed(a,b);
  const normal=await login(a),other=await login(a),bMain=await login(b);
  const coreA=core.createAuthEmail({main:normal.client,makeClient:client,getUserId:()=>a.id,
    onGlobalSignOut:async()=>{ok(await normal.client.auth.signOut({scope:'local'}),'sdk_local_cleanup_after_memory_global');}});
  const wrong=coreA.changePassword('incorrect',old.password());
  await expectReject(wrong,'current_password_invalid','final_native_sdk_current_password_enforced');
  await c.age(a,'session',86401);
  await expectReject(coreA.changePassword(a.password,old.password()),'reauthentication_needed','final_native_sdk_older_session_requires_nonce');
  // 后续recovery独立；先证明原始普通session的RLS/RPC/Node权限。
  const access=normal.session.access_token;
  const claims=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString('utf8'));
  const subjectMatches=claims.sub===a.id,roleMatches=claims.role==='authenticated';
  const audienceMatches=claims.aud==='authenticated'||Array.isArray(claims.aud)&&claims.aud.includes('authenticated');
  c.report.observations.push({name:'native_password_session_claim_contract',subject_matches:subjectMatches,
    role_is_authenticated:roleMatches,audience_matches:audienceMatches});
  expect(subjectMatches&&roleMatches&&audienceMatches,'native_session_has_expected_unprivileged_subject');
  const own=await normal.client.from('user_profiles').select('user_id');
  const rawOwn=await request('/rest/v1/user_profiles?select=user_id',{token:access});
  const safeCodes=['PGRST301','PGRST302','PGRST303','PGRST202','PGRST204','42501','42P17','42883','22023'];
  c.report.observations.push({name:'own_profile_sdk_and_raw_comparison',sdk_status:own.status,
    sdk_error_code:own.error?(safeCodes.includes(own.error.code)?own.error.code:'unknown_redacted'):null,
    sdk_rows:Array.isArray(own.data)?own.data.length:null,raw_status:rawOwn.status,
    raw_rows:Array.isArray(rawOwn.data)?rawOwn.data.length:null,
    sdk_owner_matches:Array.isArray(own.data)&&own.data.length>0&&own.data.every(row=>row.user_id===a.id),
    raw_owner_matches:Array.isArray(rawOwn.data)&&rawOwn.data.length>0&&rawOwn.data.every(row=>row.user_id===a.id),
    initial_session_ttl_seconds:normal.session.expires_in});
  expect(!own.error&&Array.isArray(own.data)&&own.data.length===1&&own.data[0].user_id===a.id,'sdk_rls_own_profile_only');
  const foreign=await normal.client.from('guilds').select('id').eq('id',gb);
  expect(!foreign.error&&foreign.data.length===0,'sdk_rls_foreign_guild_hidden');
  const changeB=await normal.client.from('user_profiles').update({display_name:'Not allowed'}).eq('user_id',b.id).select('user_id');
  expect(!changeB.error&&changeB.data.length===0,'sdk_rls_foreign_profile_update_no_rows');
  const deny=await request('/api/db/rest/v1/user_profiles?user_id=eq.'+b.id,{base:'http://website:5000',method:'PATCH',token:access,body:{display_name:'Not allowed'}});
  expect(deny.status===403,'actual_node_foreign_profile_update_denied');
  const rpcOwn=await normal.client.rpc('get_unread_notification_count',{p_user_id:a.id});
  const rpcOther=await normal.client.rpc('get_unread_notification_count',{p_user_id:b.id});
  expect(!rpcOwn.error&&rpcOwn.data===1&&!rpcOther.error&&rpcOther.data===0,'direct_rpc_security_definer_checks_auth_uid');
  await scenario('node_rpc_owner_result',async()=>{
    const own=await request('/api/db/rpc/v1/get_unread_notification_count',{base:'http://website:5000',method:'POST',token:access,body:{p_user_id:a.id}});
    expect(own.status===200&&own.data===1,'node_rpc_preserves_owner_identity_and_result');
  });
  const foreignRpc=await request('/api/db/rpc/v1/get_unread_notification_count',{base:'http://website:5000',method:'POST',token:access,body:{p_user_id:b.id}});
  const unsafe=await request('/api/db/rpc/v1/req227_age',{base:'http://website:5000',method:'POST',token:access,body:{}});
  expect(foreignRpc.status===403&&unsafe.status===403,'node_rpc_foreign_payload_and_nonallowlisted_function_denied');
  const memory=core.createAuthEmail({main:bMain.client,makeClient:client,getUserId:()=>b.id,onGlobalSignOut:async id=>{expect(id===a.id,'recovery_global_target_a');}});
  await memory.recover(a.email);await memory.verify(await mailCode(a));
  expect((await bMain.client.auth.getUser()).data.user.id===b.id,'native_recovery_a_keeps_main_b_session');
  // 另取原生recovery JWT，明确记录它的普通认证权限；同类冷却用隔离sent_at，不修改Auth代码。
  await c.age(a,'recovery_sent_at',61);const recovered=client();
  const beforeRecovery=(await old.messages()).length;
  ok(await recovered.auth.resetPasswordForEmail(a.email),'native_recovery_permission_send');
  const token=await mailCode(a,beforeRecovery);
  const verified=ok(await recovered.auth.verifyOtp({email:a.email,token,type:'recovery'}),'native_recovery_permission_verified');
  const recoveredProfile=await recovered.from('user_profiles').select('user_id');
  expect(!recoveredProfile.error&&recoveredProfile.data.length===1&&recoveredProfile.data[0].user_id===a.id,'recovery_jwt_has_real_authenticated_rls_permissions');
  const noticesBefore=(await old.messages()).length;
  const changedPassword=old.password();
  const replay=await recovered.auth.updateUser({password:changedPassword});
  expect(!replay.error,'native_recovery_jwt_can_update_without_current_password_before_global');
  const notice=await old.mail(a.email,noticesBefore,true),html=old.decodeMail(notice.raw);
  expect(html.includes('魔兽管家')&&!html.includes(changedPassword)&&!html.includes(token),'native_https_notice_template_has_brand_without_credentials');
  await globalBoundary(a,bMain,verified.session,other.session,ga);
  await scenario('memory_global_after_other_recovery_revoked',async()=>{
    // 前面的全局撤销会使memory恢复session失效；它不能因此更改B。
    let rejected;
    try{await memory.updateRecovery(old.password());}catch(error){rejected=error;}
    const sessionErrors=['session_not_found','session_expired','refresh_token_not_found','refresh_token_already_used','bad_jwt','user_not_found'];
    expect(!!rejected&&(sessionErrors.includes(rejected.code)||rejected.name==='AuthSessionMissingError')
      &&memory.state().passwordChanged===false,'revoked_recovery_does_not_report_update_success');
    expect((await bMain.client.auth.getUser()).data.user.id===b.id,'revoked_a_still_does_not_clear_b');
  });
}
async function expectReject(pending,code,label){try{await pending;expect(false,label);}catch(error){expect(error.code===code,label);}}
async function globalBoundary(a,bMain,session,other,ga){
  const profileResult=(result,value)=>result.status===200&&Array.isArray(result.data)&&result.data.length===1
    &&result.data[0].user_id===a.id&&result.data[0].display_name===value;
  const authErrors=['session_not_found','session_expired','bad_jwt','jwt_expired','user_not_found'];
  const authDenied=result=>[401,403].includes(result.status)&&authErrors.includes(c.code(result));
  const authError=result=>result.status<400?null:authErrors.includes(c.code(result))?c.code(result):'unknown_redacted';
  const prime=await request('/api/db/rest/v1/guilds?id=eq.'+ga,{base:'http://website:5000',token:session.access_token});
  expect(prime.status===200,'node_identity_cache_primed_before_global');
  const positive=await request('/api/db/rest/v1/user_profiles?user_id=eq.'+a.id,{base:'http://website:5000',method:'PATCH',
    token:session.access_token,body:{display_name:'Synthetic pre-global control'}});
  expect(profileResult(positive,'Synthetic pre-global control'),'node_owned_profile_write_positive_control_before_global');
  const logged=await request('/auth/v1/logout?scope=global',{method:'POST',token:session.access_token});
  expect(logged.status===204,'native_global_logout_accepted');
  for(const refresh_token of [session.refresh_token,other.refresh_token]){
    const refreshed=await client().auth.refreshSession({refresh_token});
    expect([400,401].includes(refreshed.error?.status)
      &&['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired'].includes(c.code(refreshed)),
    'all_target_refresh_sessions_rejected_after_global');
  }
  const observe=async name=>{
    const auth=await request('/auth/v1/user',{token:session.access_token});
    const authWrite=await request('/auth/v1/user',{method:'PUT',token:session.access_token,body:{data:{req227_boundary_check:true}}});
    const node=await request('/api/db/rest/v1/guilds?id=eq.'+ga,{base:'http://website:5000',token:session.access_token});
    const nodeWrite=await request('/api/db/rest/v1/user_profiles?user_id=eq.'+a.id,{base:'http://website:5000',method:'PATCH',
      token:session.access_token,body:{display_name:'Synthetic node boundary'}});
    const restWrite=await request('/rest/v1/user_profiles?user_id=eq.'+a.id,{method:'PATCH',token:session.access_token,
      body:{display_name:'Synthetic rest boundary'},headers:{Prefer:'return=representation'}});
    const rest=await request('/rest/v1/user_profiles?select=user_id,display_name',{token:session.access_token});
    const rpc=await request('/rest/v1/rpc/get_unread_notification_count',{method:'POST',token:session.access_token,body:{p_user_id:a.id}});
    const nodeRpc=await request('/api/db/rpc/v1/get_unread_notification_count',{base:'http://website:5000',method:'POST',
      token:session.access_token,body:{p_user_id:a.id}});
    c.report.observations.push({name,at_epoch:Date.now()/1000,statuses:{auth:auth.status,auth_write:authWrite.status,
      node:node.status,node_write:nodeWrite.status,node_rpc:nodeRpc.status,rest:rest.status,rest_write:restWrite.status,rpc:rpc.status},
      native_auth_errors:{read:authError(auth),write:authError(authWrite)},
      node_write_verified:profileResult(nodeWrite,'Synthetic node boundary'),rest_write_verified:profileResult(restWrite,'Synthetic rest boundary'),
      rest_write_readback_verified:profileResult(rest,'Synthetic rest boundary')});
    return{auth,authWrite,node,nodeWrite,nodeRpc,rest,restWrite,rpc};
  };
  const immediately=await observe('immediately_after_global');
  expect(authDenied(immediately.auth)&&authDenied(immediately.authWrite)
    &&profileResult(immediately.restWrite,'Synthetic rest boundary')&&profileResult(immediately.rest,'Synthetic rest boundary')
    &&immediately.rpc.status===200,'global_revokes_auth_read_write_but_stateless_rest_read_write_rpc_can_remain');
  expect(immediately.nodeWrite.status===401||profileResult(immediately.nodeWrite,'Synthetic node boundary'),
    'node_immediate_write_is_verified_success_or_authentication_rejection');
  await c.delay(61000);
  const cached=await observe('after_node_cache_61_seconds');
  expect(cached.node.status===401&&cached.nodeWrite.status===401&&cached.nodeRpc.status===401,'node_read_write_rpc_old_identity_denied_after_cache_bound');
  const exp=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url')).exp;
  await c.delay(Math.max(0,(exp+35)*1000-Date.now()));
  const expired=await observe('jwt_exp_plus_35_seconds');
  expect(expired.rest.status===401&&expired.restWrite.status===401&&expired.rpc.status===401,'old_access_denied_by_rest_read_write_rpc_after_measured_expiry_bound');
  const bFresh=ok(await bMain.client.auth.refreshSession(),'global_a_keeps_other_account_refresh_session');
  expect(bFresh.user.id!==a.id&&(await bMain.client.auth.getUser()).data.user.id===bFresh.user.id,'global_a_does_not_revoke_b');
}
module.exports={registration,integration};
