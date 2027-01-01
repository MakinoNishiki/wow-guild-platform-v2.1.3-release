'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Only the gallery consumes this larger inventory. Keep the shop sources,
// WB1 storage key and public share links intact. Both the picker and the code
// exporter must import the same module instance after a catalogue change.
const handModule = ["'./game.js?v=20261216.240'", "'./game.js?v=20261220.264'"];
// Only the gallery changes the version of these shared wardrobe modules.
const galleryModule = name => ["'./"+name+".js?v=20261225.7'", "'./"+name+".js?v=20261227.5'"];
const wardrobeChanges = new Map([
  // The loot renderer also dispatches its custom.js here. Only requests
  // from the nine-season gallery use the new models and motion binaries.
  ['/collection/wardrobe/custom.js', [
    ["const url=path.startsWith('wardrobe/')",
      "const url=galleryBundle?path+'?v=20261227.5':path.startsWith('wardrobe/')"],
    ['export function fetchPreview(path,signal) {', [
      'const originModule=new URL(import.meta.url);',
      "const galleryBundle=originModule.pathname.startsWith('/collection/') && (!originModule.search || originModule.searchParams.get('v')==='20261227.5');",
      'export function fetchPreview(path,signal) {'
    ].join('\n')]
  ]],
  ['/collection/wardrobe/game.js', [
    ["['主手',[13,15,17,26]]", "['主手',[13,15,17,21,26]]"]
  ]],
  ['/collection/wardrobe/looks.js', [handModule]],
  ['/collection/wardrobe/motion.js', [galleryModule('custom')]],
  ['/collection/wardrobe/room.js', [
    handModule,
    ["'./viewer.js?v=20261225.7'", "'./viewer.js?v=20270102.1'"], galleryModule('custom'), galleryModule('looks'),
    ['机械四肢无法单独展示手套或鞋靴','机械四肢无法展示护腕、手套或鞋靴'],
    ['手套和鞋靴只保留选择','护腕、手套和鞋靴无法显示']
  ]]
]);

// Only client code is in the application. Models, textures and indexes are
// served by scripts/resources/collection.caddy from an immutable release.
function createCollectionRoutes(root) {
  const dir = path.join(root, 'design-plans/req228-collection');
  const entries = new Map();
  const add = (name, file = name) => entries.set('/collection/' + name, path.join(dir, file));
  for (const f of ['collection.css','collection.js','analytics.js','illusion-panel.js',
    'illusion-panel.css','illusion-viewer.js','illusion-geometry.js','illusion-surface.js','wardrobe-search.js','wardrobe-search.css','clothes.js','quick.js','skin-data.js']) add(f);
  add('shop.css', '../req231-trading-post/shop.css');
  add('display.js', 'preview-renderer/display.js');
  add('wardrobe/viewer.js', 'preview-renderer/viewer.js');
  add('wardrobe/store-effects.js', 'preview-renderer/effects.js');
  add('wardrobe/effects.js', 'raid-effects.js');
  add('wardrobe/skin191.js', 'skin191/index.js');
  add('wardrobe/shader191.js', 'shader191/layer.js');
  add('wardrobe/particles191.js', 'particle191/view.js');
  for(const name of ['monk-ribbons.js','head-trims.js','armor-trims.js','weapon-drape.js'])add('wardrobe/'+name,name);
  add('wardrobe/monk-eyes.js', 'monk-eyes.js');
  add('wardrobe/omega.js', 'omega.js');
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
        .replaceAll('href="http://127.0.0.1:55814/', 'href="/')
        .replace(/<!-- preview-only -->[\s\S]*?<!-- \/preview-only -->/g, '')
        .replace('<!-- public-analytics -->', [
          '<link rel="stylesheet" href="/css/wb-home-link.css?v=' + version + '">',
          '<link rel="stylesheet" href="/css/library-nav.css?v=' + version + '">',
          '<script src="/js/track.js?v=' + version + '"></script>',
          '<script src="analytics.js?v=' + version + '"></script>',
          '<script defer src="/js/libraryNav.js?v=' + version + '"></script>'
        ].join('\n  '))
        // Keep file requests on the original asset route. A base tag would
        // also move same-page hashes and break shared try-on links.
        .replace(/((?:href|src)=")(?=[a-z-]+(?:\/|\.)[^:"]*\?v=)/g, '$1/collection/');
      if (!version || !html.includes('src="/collection/analytics.js?') || !html.includes('href="/#/home"') ||
          /本机预览|127\.0\.0\.1|id="events"/.test(html)) {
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
        if (wardrobeChanges.has(url)) {
          let source = body.toString('utf8');
          for (const [before, after] of wardrobeChanges.get(url)) {
            if (source.split(before).length !== 2) return res.writeHead(503).end();
            source = source.replace(before, after);
          }
          body = Buffer.from(source);
        }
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
