'use strict';
// ---- 真实主站处理器；不替换Auth/REST/TLS传输，不启动无关定时预热 ----
const fs = require('node:fs'), http = require('node:http');
const {createHmac} = require('node:crypto');
if (process.env.REQ227_RUN_CONTRACTS !== 'isolated') throw new Error('isolated_marker_required');
const secret = process.env.REQ227_SYNTHETIC_JWT_SECRET;
if (!/^[a-f0-9]{64}$/.test(secret || '')) throw new Error('synthetic_secret_required');
function roleToken(role) {
  const enc = object => Buffer.from(JSON.stringify(object)).toString('base64url');
  const value = enc({alg:'HS256',typ:'JWT'})+'.'+enc({role,aud:'authenticated',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+7200});
  return value+'.'+createHmac('sha256',secret).update(value).digest('base64url');
}
const runtime = {marker:'req227-native-integration',url:'https://edge:8443',anon:roleToken('anon'),service:roleToken('service_role')};
fs.writeFileSync('/state/runtime.json',JSON.stringify(runtime),{mode:0o600});
Object.assign(process.env,{WOW_BUTLER_SKIP_DOTENV:'1',COZE_SUPABASE_URL:runtime.url,COZE_SUPABASE_ANON_KEY:runtime.anon,
  COZE_SUPABASE_SERVICE_ROLE_KEY:runtime.service,AUTH_EMAIL_MODE:'production',RESOURCE_ADMIN_ENABLED:'false'});
for (const key of ['LEGACY_OWNERSHIP','AUTH_ENTRYPOINTS','SESSION_BOUNDARIES','SMTP_AND_LIMITS']) process.env['AUTH_EMAIL_APPROVED_'+key]='true';
// 以上签核仅是本隔离fixture配置，不是生产事实。没有继承宿主环境或.env。
const originalCreate=http.createServer;
let site;
http.createServer=function(...args){site=originalCreate(...args);return site;};
try { require('../../../server.js'); } finally { http.createServer=originalCreate; }
if (!site) throw new Error('real_site_handler_missing');
site.listen(5000,'0.0.0.0');
const control=originalCreate(async(req,res)=>{
  if(req.method!=='POST'||req.url!=='/control'){res.writeHead(404);return res.end();}
  let raw='';for await(const piece of req){raw+=piece;if(raw.length>512){res.writeHead(413);return res.end();}}
  try {
    const body=JSON.parse(raw);
    if(body.mode==='off'||body.mode==='production') process.env.AUTH_EMAIL_MODE=body.mode;
    if(body.pauseAuth===true)fs.writeFileSync('/state/pause-auth','isolated pause',{mode:0o644});
    if(body.pauseAuth===false)fs.rmSync('/state/pause-auth',{force:true});
    res.writeHead(200,{'Content-Type':'application/json'});res.end('{"status":"updated"}');
  }catch{res.writeHead(400);res.end();}
});
control.listen(5001,'0.0.0.0');
const stop=()=>{site.close();control.close();};
process.once('SIGINT',stop);process.once('SIGTERM',stop);
