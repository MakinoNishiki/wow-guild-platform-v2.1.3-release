// Loopback-only review of the real homepage and /trading-post/. No production writes.
'use strict';
const http = require('node:http');
const https = require('node:https');
const origin = 'http://127.0.0.1:' + (Number(process.argv[2]) || 55751);
Object.assign(process.env, {
  COZE_SUPABASE_URL:origin, COZE_SUPABASE_ANON_KEY:'preview',
  COZE_SUPABASE_SERVICE_ROLE_KEY:'', SUPABASE_SERVICE_ROLE_KEY:''
});
if (require.main===module && !process.env.WB_TRADING_POST_ROOT) {
  process.env.WB_TRADING_POST_ROOT=require('./trading-post-resources.cjs').defaultRoot;
}
const {server} = require('../server.js');
const pages = new Set(['/api/blue-news/latest','/api/portal/home','/api/wow-token/cn','/trial/road.png']);
const cache = new Map();
function snapshot(key) {
  if (!cache.has(key)) cache.set(key, new Promise((resolve,reject)=>{
    const req = https.get('https://wow.ddctl.com'+key, r=>{
      if(r.statusCode!==200) {r.resume();reject(Error('HTTP '+r.statusCode));return}
      const parts=[];
      r.on('data',v=>parts.push(v)).on('end',()=>resolve(Buffer.concat(parts))).on('error',reject);
    });
    req.setTimeout(7500,()=>req.destroy(Error('timeout'))).on('error',reject);
  }).catch(e=>{cache.delete(key); throw e}));
  return cache.get(key);
}
function preview(onTrack) {
return http.createServer(async(req,res)=>{
  const key=req.url.split('?')[0];
  if(req.headers.host!=='127.0.0.1:'+req.socket.localPort) return res.writeHead(403).end();
  if(key==='/api/track') {
    if(onTrack) {
      let body='';
      for await (const chunk of req) {body+=chunk;if(body.length>4096) return res.writeHead(413).end()}
      onTrack(JSON.parse(body));
    } else req.resume();
    return res.writeHead(204).end();
  }
  if(key==='/api/auth-email-config') return res.writeHead(200,{'Content-Type':'application/json'}).end('{}');
  if(!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
  if(pages.has(key)) {
    try {
      const bytes=await snapshot(key);
      return res.writeHead(200,{'Content-Type':key.endsWith('.png')?'image/png':'application/json'}).end(bytes);
    } catch {return res.writeHead(503).end()}
  }
  if(!/^\/(?:$|index\.html$|trading-post(?:\/|$)|js\/|css\/|assets\/|api\/supabase-config$)/.test(key) || /(?:%|\.\.|\\)/.test(key)) return res.writeHead(404).end();
  server.emit('request',req,res);
});
}
module.exports = {preview};
if(require.main===module) preview().listen(Number(new URL(origin).port),'127.0.0.1',()=>console.log(origin+'/#/home'));
