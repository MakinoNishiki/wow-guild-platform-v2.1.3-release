'use strict';
// ---- 只读分层探测；禁止输出异常message、响应正文、请求头或凭据 ----
const {setTimeout:delayDefault}=require('node:timers/promises');
const targets=Object.freeze({auth_direct:'http://auth:9999/health',auth_tls:'https://edge:8443/auth/v1/health',
  edge_http:'http://edge:8080/health',website:'http://website:5000/api/auth-email-config'});
const errors=new Set(['ECONNREFUSED','ECONNRESET','ENOTFOUND','EAI_AGAIN','ETIMEDOUT','ENOENT','EACCES',
  'CERT_HAS_EXPIRED','CERT_NOT_YET_VALID','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','CERT_SIGNATURE_FAILURE',
  'ERR_TLS_CERT_ALTNAME_INVALID','ERR_SSL_TLSV1_UNRECOGNIZED_NAME','ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE',
  'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR','ERR_SSL_NO_SUITABLE_SIGNATURE_ALGORITHM','ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
  'ERR_SSL_CERTIFICATE_VERIFY_FAILED','ERR_SSL_WRONG_VERSION_NUMBER','ERR_TLS_CERT_SIGNATURE_ALGORITHM_UNSUPPORTED',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET']);
function safeError(error){
  for(const value of [error?.code,error?.cause?.code])if(errors.has(value))return value;
  return error?.name==='TimeoutError'?'TIMEOUT':'unclassified';
}
async function probe(target,{fetch=globalThis.fetch}={}){
  if(!Object.hasOwn(targets,target))throw new Error('fixed_probe_required');
  try{
    const response=await fetch(targets[target],{redirect:'manual',signal:AbortSignal.timeout(3000)});
    const result={target,status:response.status};
    if(target.startsWith('auth_')){
      let value;try{value=await response.json();}catch{}
      result.version_matches=response.status===200&&/2\.189\.0/.test(value?.version||'');
    }else await response.body?.cancel();
    return result;
  }catch(error){return{target,transport_error:safeError(error)};}
}
async function waitForAuth({observations,fetch=globalThis.fetch,attempts=90,delay=delayDefault}){
  let latest;
  for(let attempt=0;attempt<attempts;attempt++){
    latest=await Promise.all(['auth_direct','auth_tls'].map(target=>probe(target,{fetch})));
    if(latest.every(result=>result.version_matches)){
      observations.push(...latest);return;
    }
    if(attempt+1<attempts)await delay(1000);
  }
  observations.push(...latest,...await Promise.all(['edge_http','website'].map(target=>probe(target,{fetch}))));
  throw Object.assign(new Error('auth_readiness_failed'),{safeLabel:'auth_readiness_failed'});
}
module.exports={safeError,probe,waitForAuth};
