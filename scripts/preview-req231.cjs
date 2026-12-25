// Loopback-only review of the homepage and /library/trading-post/. Assets stay under /trading-post/.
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
  // Keep comparison controls and alternate designs on loopback only.
  const requested=new URL(req.url,'http://127.0.0.1');
  if(key==='/index.html' && requested.searchParams.has('festivals')){
    const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8')
      .replace('</head>','<link rel="stylesheet" href="/festivals/review.css"></head>')
      .replace('</body>','<script src="/festivals/review.js"></script></body>');
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
  }
  if(['/festivals/review.js','/festivals/review.css'].includes(key)){
    const file=require('node:path').join(__dirname,'../design-plans/req233-calendar',key.slice(11));
    const mime=key.endsWith('css')?'text/css':'text/javascript';
    return require('node:fs').readFile(file,(err,data)=>err?res.writeHead(404).end():
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'}).end(data));
  }
  if(['/season/','/season/season.css','/season/season.js'].includes(key)){
    const file=key==='/season/'?'index.html':key.slice(8);
    const mime={'index.html':'text/html','season.css':'text/css','season.js':'text/javascript'}[file];
    const source=require('node:path').join(__dirname,'../design-plans/req231-trading-post/season',file);
    return require('node:fs').readFile(source,(err,data)=>err?res.writeHead(404).end():
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'}).end(data));
  }
  if(pages.has(key)) {
    try {
      const bytes=await snapshot(key);
      return res.writeHead(200,{'Content-Type':key.endsWith('.png')?'image/png':'application/json'}).end(bytes);
    } catch {return res.writeHead(503).end()}
  }
  if(!/^\/(?:$|index\.html$|library\/trading-post\/$|trading-post(?:\/|$)|js\/|css\/|assets\/|api\/supabase-config$)/.test(key) || /(?:%|\.\.|\\)/.test(key)) return res.writeHead(404).end();
  server.emit('request',req,res);
});
}
module.exports = {preview};
if(require.main===module) preview().listen(Number(new URL(origin).port),'127.0.0.1',()=>console.log(origin+'/#/home'));
