'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const base = '/design-plans/req227-auth-email/';
const allowed = new Set([
  ...['index.html','prototype.css','prototype.js'].map(name => base + name),
  '/css/main.css', '/assets/brand/logo_B_64.png',
  ...['confirmation','reauthentication','recovery','password-changed-notification'].map(name => '/auth-email/templates/' + name + '.html')
]);
// ---- 独立评审服务器：窄白名单、仅loopback，不加载.env/业务服务器 ----
http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  if (name === '/') { res.writeHead(302, { Location: base + 'index.html' }); return res.end(); }
  if (!['GET','HEAD'].includes(req.method) || !allowed.has(name)) { res.writeHead(404); return res.end(); }
  try {
    const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.png':'image/png' };
    const data = fs.readFileSync(path.join(root, name));
    res.writeHead(200, { 'Content-Type': types[path.extname(name)], 'Cache-Control':'no-store' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(404); res.end(); }
}).listen(18227, '127.0.0.1', () => console.log('REQ-227 preview: http://127.0.0.1:18227/'));
