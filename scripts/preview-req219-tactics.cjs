'use strict';

// Local review only. Serves this prototype's assets and reads public combat logs.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const { queryClient, readReport, codeFrom } = require('./req219-wcl-tank-events.cjs');
const root = path.join(__dirname, '..');
const prefix = '/design-plans/req219-tactics/';
const shared = new Set(['/css/main.css', '/css/wb-glossary.css', '/js/wbGlossary.js', '/js/iconMap.js',
  '/js/masterDataSnapshot.js', '/js/wbSkillTags.js', '/js/track.js', '/js/cloud.js',
  '/assets/vendor/supabase-js-2.js', '/assets/brand/wb-shield.svg', '/assets/icons/nav/members.svg']);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp':'image/webp' };
for (const file of ['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','chi_sim.traineddata.gz','eng.traineddata.gz']) shared.add('/assets/vendor/roster-ocr/'+file);
mime['.gz'] = 'application/gzip';
const port = Number(process.argv[2] || 65370);
const origin = 'http://127.0.0.1:' + port;
const inFlight = new Map();
// Optional local fixture explicitly chosen by the reviewer. Never enumerate personal files.
const reviewRoster = process.argv[3];
function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}
function json(res, status, value) {
  send(res, status, JSON.stringify(value), 'application/json; charset=utf-8');
}
async function loadEvidence(req, res) {
  if (req.method !== 'POST' || req.headers.origin !== origin || !/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    return json(res, 403, { error: '请从本机战术规划器发起读取。' });
  }
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2048) return json(res, 413, { error: '报告链接过长。' });
  }
  let code;
  try { code = codeFrom(JSON.parse(body).report); }
  catch { return json(res, 400, { error: '请输入完整的公开 WCL 报告链接或 16 位编号。' }); }
  if (!inFlight.has(code)) {
    if (inFlight.size >= 2) return json(res, 429, { error: '另有报告正在读取，请稍后重试。' });
    inFlight.set(code, queryClient().then((query) => readReport(query, code, '')).finally(() => inFlight.delete(code)));
  }
  try {
    const fights = await inFlight.get(code);
    if (!fights.length) return json(res, 422, { error: '这份报告未找到有对应受击坦克的史诗乌拉特克战斗。' });
    return json(res, 200, { format: 'wb-tank-events/1', fights });
  } catch (error) { return json(res, 502, { error: error.message }); }
}
async function handle(req, res) {
  if (req.headers.host !== '127.0.0.1:' + port) return send(res, 403, '仅本机预览');
  let pathname = new URL(req.url, origin).pathname;
  if (pathname === '/api/review/formation-roster' && reviewRoster && req.method === 'GET') {
    if (req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, '');
    const source = await fs.readFile(reviewRoster, 'utf8');
    if (source.length > 65536) return send(res, 422, '名单文件过大');
    return send(res, 200, source, 'application/json; charset=utf-8');
  }
  if (pathname === '/api/review/tank-evidence') return loadEvidence(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '');
  if (pathname === '/') { res.writeHead(302, { Location: prefix }); res.end(); return; }
  if (pathname === prefix) pathname += 'index.html';
  const prototypeAsset = pathname.startsWith(prefix) && /^(?:index\.html|[a-z][a-z-]*\.(?:css|js)|art\/[a-z0-9_-]+\.jpg|art\/formation\/[a-z0-9_-]+\.(?:jpg|webp|png|svg))$/i.test(pathname.slice(prefix.length));
  const icon = /^\/assets\/icons\/(?:(?:classes|terms|specs)\/)?[a-z0-9_-]+\.(?:svg|png)$/i.test(pathname);
  if (!prototypeAsset && !icon && !shared.has(pathname)) return send(res, 404, '');
  try {
    const data = await fs.readFile(path.join(root, pathname));
    send(res, 200, req.method === 'HEAD' ? undefined : data, mime[path.extname(pathname)]);
  } catch { send(res, 404, ''); }
}
http.createServer((req, res) => handle(req, res).catch(() => send(res, 500, '未能完成本次读取。')))
  .listen(port, '127.0.0.1', () => console.log('PREVIEW ' + origin + prefix));
