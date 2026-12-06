'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const nativePaths=new Map([
  ['/signup','POST'],['/verify','POST'],['/token?grant_type=password','POST'],
  ['/user','PUT'],['/reauthenticate','GET'],['/recover','POST'],['/logout?scope=global','POST'],['/health','GET']
]);

function templates(){
  const base=path.join(root,'auth-email');
  const manifest=JSON.parse(fs.readFileSync(path.join(base,'manifest.json'),'utf8'));
  return new Map(manifest.templates.map(item=>{
    if(!/^[a-z-]+\.html$/.test(item.file))throw Error('template_manifest_invalid');
    const body=fs.readFileSync(path.join(base,'templates',item.file));
    if(createHash('sha256').update(body).digest('hex')!==item.sha256)throw Error('template_fingerprint_invalid');
    return ['/auth-email/req227-v1/'+item.file,body];
  }));
}

function serve(){
  const files=templates();
  require('node:http').createServer((req,res)=>{
    if(req.method==='GET'&&req.url==='/health'){res.writeHead(200);res.end('ready');return;}
    const file=req.method==='GET'&&files.get(req.url);
    res.writeHead(file?200:404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public,max-age=31536000,immutable'});
    res.end(file||'not found');
  }).listen(8025,'0.0.0.0');
}

async function invoke(input){
  if(process.env.REQ227_LIVE_OPERATOR!=='authorized-session')throw Error('operator_environment_required');
  if(input.action==='tls')return new Promise((resolve,reject)=>{
    const socket=require('node:tls').connect({host:'smtp.resend.com',port:465,servername:'smtp.resend.com',rejectUnauthorized:true});
    socket.setTimeout(10000,()=>socket.destroy(Error('tls_timeout')));
    socket.once('secureConnect',()=>{socket.end();resolve({smtpTLSVerified:true});});
    socket.once('error',()=>reject(Error('smtp_tls_probe_failed')));
  });
  if(input.action==='public'){
    const {address}=require('../../lib/email/validation.cjs');
    if(!/^req227smtp_[a-f0-9]{12}$/.test(input.run_id))throw Error('invalid_run_id');
    const env={RESEND_API_KEY:process.env.RESEND_API_KEY,EMAIL_FROM_ADDRESS:'noreply@ddctl.com',EMAIL_FROM_NAME:'魔兽管家',
      EMAIL_SMOKE_TO:address(input.recipient),EMAIL_SMOKE_SUBJECT:'【魔兽管家】REQ-226公共邮件联调',
      EMAIL_SMOKE_TEXT:'这是经人工授权的魔兽管家公共邮件模块验收邮件，不包含认证凭据。',
      EMAIL_SMOKE_IDEMPOTENCY_KEY:'req226-live/'+input.run_id};
    let result;
    const exit=await require('../email/smoke.cjs').runSmoke({args:['--send-authorized'],env,write:row=>{result=row;}});
    return exit===0?result:{status:'failed',code:result?.code||'public_mail_failed'};
  }
  if(input.action==='fixture'){
    const {address}=require('../../lib/email/validation.cjs');
    if(!/^Req227-[a-f0-9]{32}A1$/.test(input.password)||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(input.service_token))throw Error('isolated_fixture_credentials_required');
    input={path:'/admin/users',method:'POST',token:input.service_token,
      body:{email:address(input.recipient),password:input.password,email_confirm:true}};
  }else if(input.action!=='auth'||nativePaths.get(input.path)!==input.method)throw Error('native_request_not_allowed');
  const response=await fetch('http://auth:9999'+input.path,{method:input.method,redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json',...(input.token?{Authorization:'Bearer '+input.token}:{})},
    body:input.body==null?undefined:JSON.stringify(input.body)});
  let data={};try{data=await response.json();}catch{}
  // 仅供父进程私有stdin/stdout协议；不得将该原始管道输出回传或保存。
  return {status:response.status,access_token:data.access_token,refresh_token:data.refresh_token,user_id:data.user?.id||data.id};
}

async function main(){
  if(process.argv[2]==='serve'){serve();return;}
  if(process.argv[2]!=='invoke')throw Error('mode_required');
  let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>65536)throw Error('input_limit');}
  try{process.stdout.write(JSON.stringify(await invoke(JSON.parse(input))));}
  catch{process.stdout.write(JSON.stringify({status:'failed',code:'live_driver_stopped_no_raw_error'}));process.exitCode=1;}
}
if(require.main===module)main().catch(()=>{process.stderr.write('live_driver_stopped\n');process.exitCode=1;});
module.exports={invoke,templates};
