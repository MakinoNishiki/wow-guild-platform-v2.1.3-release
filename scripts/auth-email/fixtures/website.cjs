'use strict';
// ---- 浏览器接入替身：真实主站/SDK/HTTP，绝不当作原生 Auth 或数据库证据 ----
const http = require('node:http');
const https = require('node:https');
const { createHmac, randomUUID } = require('node:crypto');
const users = new Map();
const sessions = new Map();
const controls = { failLogout:false, oldSession:false, failSend:false };
const metrics = { sends:0, notices:0, passwordUpdates:0, globalLogouts:0, verifyCalls:0 };
const seed = (email, id) => users.set(email, { id, email, password:'Oldpass123', confirmed:true, user_metadata:{ display_name:'隔离合成账号' } });
seed('existing@example.test','00000000-0000-4000-8000-000000000001');
seed('other@example.test','00000000-0000-4000-8000-000000000002');
function publicUser(user) {
  return { id:user.id, email:user.email, aud:'authenticated', role:'authenticated',
    app_metadata:{ provider:'email', providers:['email'] }, user_metadata:user.user_metadata,
    email_confirmed_at:user.confirmed ? '2026-12-06T00:00:00Z' : null, identities:[] };
}
function issue(user, method) {
  const payload = { sub:user.id, exp:Math.floor(Date.now()/1000)+3600, iat:Math.floor(Date.now()/1000),
    aud:'authenticated', role:'authenticated', session_id:randomUUID(), amr:[{ method }] };
  const value = Buffer.from(JSON.stringify({ alg:'HS256',typ:'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify(payload)).toString('base64url');
  const access_token = value + '.' + createHmac('sha256','req227-synthetic-fixture-only').update(value).digest('base64url');
  const session = { access_token, refresh_token:randomUUID(), token_type:'bearer', expires_in:3600, expires_at:payload.exp, user:publicUser(user) };
  sessions.set(access_token, { session, user, method, old:controls.oldSession });
  return session;
}
async function read(req) {
  let raw=''; for await (const chunk of req) { raw+=chunk; if (raw.length>8192) throw new Error('body'); }
  return raw ? JSON.parse(raw) : {};
}
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type':'application/json', 'Access-Control-Allow-Origin':'http://127.0.0.1:18229',
    'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,range,x-upsert',
    'Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Expose-Headers':'content-range',
    'Cache-Control':'no-store' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}
const error = (res, status, code) => json(res,status,{ code, error_code:code, msg:code, message:code });
async function auth(req, res) {
  const url = new URL(req.url,'http://127.0.0.1:18228');
  if (req.method === 'OPTIONS') return json(res,200,{});
  if (url.pathname === '/__fixture/control' && req.method === 'POST') {
    const values = await read(req);
    for (const key of Object.keys(controls)) if (typeof values[key] === 'boolean') controls[key]=values[key];
    return json(res,200,{ status:'synthetic_control_updated' });
  }
  if (url.pathname === '/__fixture/metrics') return json(res,200,metrics);
  const body = ['POST','PUT','PATCH'].includes(req.method) ? await read(req) : {};
  const session = sessions.get((req.headers.authorization || '').replace(/^Bearer /,''));
  if (url.pathname.startsWith('/rest/v1/')) {
    if (req.method === 'POST' && url.pathname.endsWith('user_profiles')) return json(res,201,[{ tag_num:12345 }]);
    if (req.headers.accept?.includes('object+json')) return json(res,200,null);
    return json(res,200,[]);
  }
  const route = url.pathname.replace('/auth/v1','');
  if (route === '/signup') {
    metrics.sends++;
    if (controls.failSend) return error(res,429,'over_email_send_rate_limit');
    if (!users.has(body.email)) users.set(body.email,{ id:randomUUID(),email:body.email,password:body.password,confirmed:false,user_metadata:body.data || {} });
    return json(res,200,publicUser(users.get(body.email)));
  }
  if (route === '/resend' || route === '/recover') {
    metrics.sends++;
    return controls.failSend ? error(res,429,'over_email_send_rate_limit') : json(res,200,{});
  }
  if (route === '/verify') {
    metrics.verifyCalls++;
    const user = users.get(body.email);
    if (body.token !== '012345' || !user) return error(res,403,'otp_expired');
    user.confirmed=true;
    return json(res,200,issue(user,'otp'));
  }
  if (route === '/token') {
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const found = [...sessions.values()].find(item => item.session.refresh_token === body.refresh_token);
      return found ? json(res,200,issue(found.user,found.method)) : error(res,400,'refresh_token_not_found');
    }
    const user = users.get(body.email);
    if (!user || user.password !== body.password) return error(res,400,'invalid_credentials');
    if (!user.confirmed) return error(res,400,'email_not_confirmed');
    return json(res,200,issue(user,'password'));
  }
  if (!session) return error(res,403,'session_not_found');
  if (route === '/user' && req.method === 'GET') return json(res,200,publicUser(session.user));
  if (route === '/reauthenticate') { metrics.sends++; return json(res,200,{}); }
  if (route === '/user' && req.method === 'PUT') {
    if (session.method === 'password' && !body.current_password) return error(res,400,'current_password_required');
    if (session.method === 'password' && body.current_password !== session.user.password) return error(res,400,'current_password_invalid');
    if (session.method === 'password' && session.old && !body.nonce) return error(res,400,'reauthentication_needed');
    if (body.nonce && body.nonce !== '012345') return error(res,400,'reauthentication_not_valid');
    session.user.password=body.password; metrics.passwordUpdates++; metrics.notices++;
    return json(res,200,publicUser(session.user));
  }
  if (route === '/logout') {
    if (controls.failLogout) return error(res,503,'unexpected_failure');
    if (url.searchParams.get('scope') === 'global') {
      metrics.globalLogouts++;
      for (const [key,value] of sessions) if (value.user.id === session.user.id) sessions.delete(key);
    } else sessions.delete(session.session.access_token);
    return json(res,204);
  }
  return json(res,200,{});
}

// ---- 拒绝任何非本机网络；不读取 .env，不继承生产 Supabase 配置 ----
process.env.WOW_BUTLER_SKIP_DOTENV='1';
process.env.COZE_SUPABASE_URL='http://127.0.0.1:18228';
process.env.COZE_SUPABASE_ANON_KEY='synthetic-anon-not-a-credential';
process.env.COZE_SUPABASE_SERVICE_ROLE_KEY='synthetic-service-not-a-credential';
process.env.DEPLOY_RUN_PORT='18229'; process.env.DEPLOY_RUN_HOST='127.0.0.1';
process.env.AUTH_EMAIL_MODE='isolated';
const originalFetch = global.fetch;
global.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url || String(input));
  if (url.hostname !== '127.0.0.1') return Promise.reject(new Error('fixture_external_network_blocked'));
  return originalFetch(input,options);
};
// 主站生产仍使用 HTTPS，此替身只让主站现有 HTTPS adapter 接到固定本机 HTTP fixture。
https.request = (options, callback) => {
  if (options.hostname !== '127.0.0.1' || Number(options.port) !== 18228) throw new Error('fixture_external_network_blocked');
  return http.request({ ...options, protocol:'http:', agent:false },callback);
};
const fakeAuth = http.createServer((req,res) => { auth(req,res).catch(() => error(res,500,'fixture_failure')); });
fakeAuth.listen(18228,'127.0.0.1', () => {
  const server = require('../../../server.js').startServer();
  const stop = () => { server.close(); fakeAuth.close(); setTimeout(() => process.exit(0),300).unref(); };
  process.once('SIGINT',stop); process.once('SIGTERM',stop);
  console.log('REQ-227 synthetic website: http://127.0.0.1:18229/?auth=login');
});
