'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Only client code is in the application. Models, textures and indexes are
// served by scripts/resources/collection.caddy from an immutable release.
function createCollectionRoutes(root) {
  const dir = path.join(root, 'design-plans/req228-collection');
  const entries = new Map();
  const add = (name, file = name) => entries.set('/collection/' + name, path.join(dir, file));
  for (const f of ['collection.css','collection.js','analytics.js','illusion-panel.js',
    'illusion-panel.css','illusion-viewer.js','wardrobe-search.js','wardrobe-search.css','clothes.js']) add(f);
  add('shop.css', '../req231-trading-post/shop.css');
  add('display.js', 'preview-renderer/display.js');
  add('wardrobe/viewer.js', 'preview-renderer/viewer.js');
  add('wardrobe/store-effects.js', 'preview-renderer/effects.js');
  add('wardrobe/effects.js', 'raid-effects.js');
  add('wardrobe/fit.js', 'fit.js');
  for (const f of ['room.css','room.js','looks.js','game.js','custom.js','motion.js']) {
    add('wardrobe/' + f, '../req229-dressing-room/' + f);
  }
  let page;
  function publicPage() {
    if (!page) {
      const source = fs.readFileSync(path.join(dir, 'index.html'),'utf8');
      const version = source.match(/src="collection\.js\?v=([0-9.]+)"/)?.[1];
      const html = source
        .replace('图鉴本机预览', '幻化图鉴')
        .replace('本机预览</span>', '<a href="/#/home">返回首页</a></span>')
        .replace(/<!-- preview-only -->[\s\S]*?<!-- \/preview-only -->/g, '')
        .replace('<!-- public-analytics -->',
          '<script src="/js/track.js?v=' + version + '"></script>\n  <script src="analytics.js?v=' + version + '"></script>');
      if (!version || !html.includes('src="analytics.js?') || /本机预览|id="events"/.test(html)) {
        throw new Error('Invalid public collection template');
      }
      page = Buffer.from(html);
    }
    return page;
  }
  return function handleCollection(req, res, url) {
    if (url !== '/collection' && !url.startsWith('/collection/')) return false;
    const head = req.method === 'HEAD';
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    if (!head && req.method !== 'GET') {
      res.writeHead(405, {Allow:'GET, HEAD'}).end();
    } else if (url === '/collection' || url === '/collection/index.html') {
      res.writeHead(308, {Location:'/collection/'}).end();
    } else if (url === '/collection/') {
      try {
        const body = publicPage();
        res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
        res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Content-Length':body.length});
        res.end(head ? undefined : body);
      } catch { res.writeHead(503).end(); }
    } else if (entries.has(url)) {
      fs.readFile(entries.get(url), (err, body) => {
        if (err) return res.writeHead(404).end();
        const type = url.endsWith('.css') ? 'text/css' : 'text/javascript';
        res.writeHead(200, {'Content-Type':type+'; charset=utf-8','Content-Length':body.length,
          'Cache-Control':'public, max-age=300, must-revalidate'});
        res.end(head ? undefined : body);
      });
    } else {
      res.writeHead(404).end();
    }
    return true;
  };
}
module.exports = {createCollectionRoutes};
