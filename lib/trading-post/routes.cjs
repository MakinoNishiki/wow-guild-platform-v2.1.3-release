// REQ-231 + REQ-229. Only the storefront client and a pinned, read-only
// release are reachable. No generic file server for design-plans or assets.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pipeline} = require('node:stream/promises');
const {readRewardArt}=require('./reward-art.cjs');
const {publicStatus}=require('./monthly-status.cjs');
const {readMonthly} = require('./monthly.cjs');
const {readRelease} = require('./release.cjs');
const prefix = '/trading-post/';
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.glb':'model/gltf-binary', '.jpg':'image/jpeg', '.webp':'image/webp',
  '.mp4':'video/mp4', '.bin':'application/octet-stream'
};
const empty = Buffer.from(JSON.stringify({ids:[],posters:[],icons:[],tryOn:[],clips:[],pastIcons:[],archive:[]}));
const policy = "default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob: https://i.17173cdn.com https://wow.res.netease.com https://nie.res.netease.com https://bnetcmsus-a.akamaihd.net; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

function clientFiles() {
  const files = new Map();
  for (const name of ['index.html','shop.js','shop.css','archive-view.js','display.js',
    'data/archive-2024.json','data/archive-2025.json','data/archive-2026.json',
    'data/2025-12.json','data/2026-02.json','data/2026-09.json','data/2026-12.json']) {
    files.set(name,'design-plans/req231-trading-post/'+name);
  }
  for (const name of ['room.css','room.js','viewer.js','motion.js','custom.js','game.js','looks.js','effects.js']) {
    files.set('wardrobe/'+name,'design-plans/req229-dressing-room/'+name);
  }
  return files;
}

function byteRange(header,size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const suffix = !match[1];
  const first = suffix ? Math.max(size-Number(match[2]),0) : Number(match[1]);
  const last = suffix || !match[2] ? size-1 : Math.min(Number(match[2]),size-1);
  if (!Number.isSafeInteger(first) || first>last || first>=size) return null;
  return {start:first,end:last};
}

function finish(res,status,headers={}) {
  res.writeHead(status,{'Cache-Control':'no-store',...headers});
  res.end();
}

async function send(req,res,dir,name,asset) {
  const file = path.join(dir,name);
  const contentType = types[path.extname(name)];
  if (!contentType || !file.startsWith(dir+path.sep) || await fs.promises.realpath(file)!==file) {
    return finish(res,404);
  }
  const handle = await fs.promises.open(file,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || !stat.size || (asset && asset.bytes!==stat.size)) return finish(res,404);
    const headers = {'Content-Type':contentType,'Cache-Control':asset ? 'public, max-age=300, must-revalidate' : 'no-cache'};
    if (asset) {
      headers['Accept-Ranges'] = 'bytes';
      headers.ETag = '"'+asset.sha256+'"';
      if (req.headers['if-none-match']===headers.ETag) return finish(res,304,headers);
    }
    let range;
    if (asset && req.headers.range && (!req.headers['if-range'] || req.headers['if-range']===headers.ETag)) {
      range = byteRange(req.headers.range,stat.size);
      if (!range) return finish(res,416,{'Content-Range':'bytes */'+stat.size,'Accept-Ranges':'bytes'});
      headers['Content-Range'] = 'bytes '+range.start+'-'+range.end+'/'+stat.size;
    }
    headers['Content-Length'] = range ? range.end-range.start+1 : stat.size;
    if (name.endsWith('.html')) headers['Content-Security-Policy'] = policy;
    res.writeHead(range ? 206 : 200,headers);
    if (req.method==='HEAD') return res.end();
    await pipeline(handle.createReadStream({...range,autoClose:false}),res);
  } finally {
    await handle.close();
  }
}

function createTradingPostRoutes({root,rewardRoot,monthlyDir=process.env.WB_TRADING_POST_MONTHLY_DIR,resourceRoot=process.env.WB_TRADING_POST_ROOT}) {
  const client = clientFiles();
  const repo = fs.realpathSync.native(root);
  let art={files:new Map(),ids:[]};
  try { art=readRewardArt(repo,monthlyDir,rewardRoot); }
  catch { console.warn('[trading-post] 奖励资源不可用，保留原资源。'); }
  let release;
  if (resourceRoot) {
    try { release = readRelease(repo,resourceRoot); }
    catch { console.warn('[trading-post] 资源版本不可用，已回退到月单。'); }
  }
  return function handleTradingPost(req,res,urlPath) {
    if (urlPath!=='/trading-post' && !urlPath.startsWith(prefix)) return false;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    if (!['GET','HEAD'].includes(req.method)) {
      finish(res,405,{Allow:'GET, HEAD'});
      return true;
    }
    if (urlPath==='/trading-post') {
      finish(res,308,{Location:prefix+req.url.slice(urlPath.length)});
      return true;
    }
    const key = urlPath.slice(prefix.length) || 'index.html';
    // Public GET/HEAD only. Expose validated editions, never the client
    // dictionary, pending files, rollback snapshot or raw cache directory.
    if (key==='data/current.json') {
      try {
        const state=publicStatus(monthlyDir);
        const editions=readMonthly(monthlyDir).filter(d=>d.month<=state.month);
        const previous=editions.map(d=>d.month).filter(m=>m<state.month && m>'2026-12').sort().pop();
        const released=new Set([...state.rewards,...editions.flatMap(d=>[...d.rewards,...d.items])].map(r=>r.id));
        const bytes=Buffer.from(JSON.stringify({...state,previous:previous||'2026-12',art:art.ids.filter(id=>released.has(id))}));
        res.writeHead(200,{'Content-Type':types['.json'],'Content-Length':bytes.length,'Cache-Control':'no-cache'});
        res.end(req.method==='HEAD'?undefined:bytes);
      } catch { finish(res,503); }
      return true;
    }
    if (key==='data/monthly.json' || /^data\/20\d\d-(0[1-9]|1[0-2])\.json$/.test(key) && !client.has(key)) {
      try {
        const editions=readMonthly(monthlyDir).filter(d=>d.month>'2026-12');
        const data=key==='data/monthly.json'?editions:editions.find(d=>key==='data/'+d.month+'.json');
        if(!data) return finish(res,404),true;
        const bytes=Buffer.from(JSON.stringify(data));
        res.writeHead(200,{'Content-Type':types['.json'],'Content-Length':bytes.length,'Cache-Control':'no-cache'});
        res.end(req.method==='HEAD'?undefined:bytes);
      } catch { finish(res,503); }
      return true;
    }
    if (key==='models.json') {
      const body = release?.index || empty;
      res.writeHead(release ? 200 : 503,{'Content-Type':types['.json'],'Content-Length':body.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD' ? undefined : body);
      return true;
    }
    const code = client.get(key);
    const extra=key.startsWith('reward-art/')?key.slice('reward-art/'.length):'';
    const supplement=art.files.get(extra);
    const asset = supplement || release?.files.get(key);
    if (!code && !asset) {
      finish(res,404);
      return true;
    }
    send(req,res,code ? repo : supplement ? art.dir : release.dir,supplement ? extra : code || key,asset).catch(()=>{
      if (res.destroyed) return;
      if (res.headersSent) res.destroy();
      else finish(res,404);
    });
    return true;
  };
}

module.exports = {createTradingPostRoutes};
