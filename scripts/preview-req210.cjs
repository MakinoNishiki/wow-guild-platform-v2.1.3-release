// Isolated homepage, no production credentials or writes. The second origin uses a labelled fixture.
'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
process.env.WOW_BUTLER_SKIP_DOTENV = '1';
process.env.WB_TRADING_POST_ROOT ||= require('./trading-post-resources.cjs').defaultRoot;
process.env.WB_TOKEN_HISTORY_DIR = path.join(process.env.LOCALAPPDATA || os.homedir(), 'WoWButler', 'preview', 'req210');
const { server } = require('../server.js');
const { MARKETS, HOURS } = require('../lib/wowToken.cjs');

function fixture(params) {
  const market = params.get('market') || MARKETS[0];
  const hours = Number(params.get('hours') || 24);
  const index = MARKETS.indexOf(market);
  if (index < 0 || !HOURS.includes(hours)) return null;
  const readAt = Date.now(), sourceAt = Math.floor(readAt / 600000) * 600000;
  const samples = [];
  for (let i = hours * 6; i >= 0; --i) {
    const n = i + index * 27;
    const ratio = 1 + .032 * Math.sin(n / 71) + .011 * Math.cos(n / 8) + .002 * Math.sin(n / 2);
    samples.push({ at:sourceAt - i * 600000, gold: Math.round([687500,753100,10920,6340][index] * ratio) });
  }
  return { market, gold:samples.at(-1).gold, source:'official', sourceAt, readAt, samples, stale:false };
}
function preview(onTrack, demo = false) {
  return http.createServer(async (req,res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    if (req.headers.host !== host) return res.writeHead(403).end();
    const key = req.url.split('?')[0];
    const json = data => res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data));
    if (key === '/api/track') {
      if (onTrack) {
        let body = '';
        for await (const chunk of req) { body += chunk; if (body.length > 8192) return res.writeHead(413).end(); }
        try { onTrack(JSON.parse(body)); } catch { return res.writeHead(400).end(); }
      } else req.resume();
      return res.writeHead(204).end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    if (key === '/api/supabase-config') return json({ url:'http://' + host, anonKey:'preview' });
    if (key === '/api/auth-email-config') return json({});
    if (key === '/api/portal/home') return json({modules:['trial','fonts','planner','drops','token','news'], banners:[]});
    if (key === '/api/blue-news/latest') return json({ items:[] });
    if (key === '/api/wow-token/cn') {
      if (demo) return json(fixture(new URL(req.url,'http://' + host).searchParams));
      return server.emit('request',req,res);
    }
    if (key === '/' || key === '/index.html') {
      let html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
      if (demo) html = html.replace('时光徽章 <small>国服正式服', '时光徽章 · 模拟数据 <small>国服正式服');
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
    }
    if (!/^\/(?:css|js|assets|trading-post)\//.test(key) || /[%\\]|\.\./.test(key)) return res.writeHead(404).end();
    server.emit('request',req,res);
  });
}
module.exports = {preview};
if (require.main === module) {
  const port = Number(process.argv[2] || 55761);
  for (const demo of [false,true]) {
    const app = preview(null, demo);
    app.listen(port + Number(demo), '127.0.0.1', () => {
      const base = 'http://127.0.0.1:' + app.address().port;
      console.log(demo ? 'Demo' : 'Live', base + '/#/home');
      if (demo) return;
      const warm = () => fetch(base + '/api/wow-token/cn').then(r=>r.body?.cancel()).catch(()=>{});
      warm();
      const timer = setInterval(warm,60000);
      app.once('close',()=>clearInterval(timer));
    });
  }
}
