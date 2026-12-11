'use strict';

// Serve the storyboard directly from the checkout. Optionally pass this computer's
// private IPv4 address as argv[3] to offer the same read-only page on the LAN.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const folder = '/design-plans/req175-trial/';
const port = Number(process.argv[2] || 54885);
const lan = process.argv[3];
const addresses = ['127.0.0.1'];
if (lan) {
  const assigned = Object.values(os.networkInterfaces()).flat().some(i => i && i.address === lan);
  if (!assigned || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan)) {
    throw Error('请选择这台电脑的局域网 IPv4 地址');
  }
  addresses.push(lan);
}
const storyFiles = ['index.html','story.css','story.js','chapter-turn.css','chapter-turn.js','ink-mask.png','ink-edge.png','encounter.js','cards.js','qrcode.js','road.png','mist-road.mp3',
  ...Array.from({length:6},(_,i) => 'scene-' + (i+1) + '.webp')];
storyFiles.push('v2-preview.html','v2-review.html','journey-v2-scenes.js','journey-v2-profiles.js','journey-v2-model.js','journey-v2-ui.js','journey-v2.css');
storyFiles.push(...require('../lib/trialSceneFiles.cjs'));
const files = new Set([...storyFiles.map(name => folder + name), '/js/iconMap.js','/js/wbRaidSpecs.js','/assets/brand/logo_B_64.png']);
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'};
async function serve(req, res) {
  if (!addresses.some(addr => req.headers.host === addr + ':' + port)) { res.writeHead(403).end(); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let location = new URL(req.url, 'http://127.0.0.1').pathname;
  if (location === '/') { res.writeHead(302, {Location:folder}).end(); return; }
  if (location === folder) location += 'index.html';
  if (!files.has(location) && !/^\/assets\/icons\/specs\/[a-z]+_[a-z]+\.png$/.test(location)) { res.writeHead(404).end(); return; }
  try {
    const preview = location === folder + 'v2-preview.html';
    const body = await fs.readFile(path.join(root, preview ? folder + 'journey.html' : location));
    if (preview) res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.writeHead(200, {'Content-Type':mime[path.extname(location)], 'Content-Length':body.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404).end(); }
}
for (const address of addresses) http.createServer(serve).listen(port,address);
