'use strict';
const c=require('./common.cjs');
async function main(){
  if(process.env.REQ227_RUN_CONTRACTS!=='isolated')throw new Error('isolated_marker_required');
  await c.ready();
  if(c.report.phase==='ready')return;
  if(c.report.phase==='schema'){
    for(let i=0;i<45;i++){
      const r=await c.request('/rest/v1/user_profiles?select=user_id');
      if(r.status===200){c.expect(Array.isArray(r.data),'native_rest_rls_schema_ready');return;}
      await c.delay(1000);
    }
    throw new Error('schema_not_ready');
  }
  if(c.report.phase==='sdk'){
    const sdk=require('./sdk.cjs');
    await c.scenario('sdk_registration',sdk.registration);
    await c.scenario('sdk_private_permissions_and_logout',sdk.integration);
  }else if(c.report.phase==='sdk-security')await c.scenario('sdk_private_permissions_and_logout',require('./sdk.cjs').integration);
  else if(c.report.phase==='native-reauth599')await c.scenario('reauth_ttl_599',()=>require('./native.cjs').reauthExpiry(599));
  else if(c.report.phase==='native')await require('./native.cjs').run();
  else if(c.report.phase==='direct')await require('./direct.cjs').run();
  else if(c.report.phase==='limits')await c.scenario('native_limits',require('./native.cjs').limits);
  else throw new Error('unknown_integration_phase');
}
main().catch(error=>{c.report.failed++;c.report.observations.push({failure:error.safeLabel||'execution_error_redacted'});})
  .finally(()=>console.log(JSON.stringify(c.report)));
