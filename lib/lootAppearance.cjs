'use strict';
const fs = require('node:fs');
const path = require('node:path');

// D1 shares renderer code with the gallery, never its model and motion indexes.
// Caddy handles the separate data release. Do not fall back to /collection/ on
// a data miss: a different revision may bind an item to the wrong skeleton.
const prefix = '/loot-appearance/';
const shared = new Set([
  'shop.css', 'wardrobe-search.js', 'wardrobe-search.css', 'display.js', 'clothes.js', 'quick.js',
  'wardrobe/room.css', 'wardrobe/viewer.js', 'wardrobe/custom.js', 'wardrobe/motion.js',
  'wardrobe/fit.js', 'wardrobe/store-effects.js', 'wardrobe/effects.js', 'wardrobe/shader191.js',
  'wardrobe/monk-eyes.js', 'wardrobe/omega.js', 'wardrobe/monk-ribbons.js',
  'wardrobe/head-trims.js', 'wardrobe/armor-trims.js', 'wardrobe/weapon-drape.js'
]);
const own = new Set(['appearance.html','appearance.js','appearance.css','appearance.viewer.js','appearance.viewer.css']);
const adaptations = new Map([
  ['wardrobe/game.js', [
    ["['主手',[13,15,17,26]]", "['主手',[13,15,17,21,26]]"]
  ]],
  ['wardrobe/looks.js', [
    ["const publicLook=['/library/trading-post/','/library/collection/','/trading-post/','/collection/'].includes(location.pathname);",
     'const publicLook=true;'],
    ["const storageKey='wb.trial.wardrobe.v1';", "const storageKey='wb.loot.wardrobe.v1';"]
  ]],
  ['wardrobe/room.js', [
    ['机械四肢无法单独展示手套或鞋靴','机械四肢无法展示护腕、手套或鞋靴'],
    ['手套和鞋靴只保留选择','护腕、手套和鞋靴无法显示']
  ]]
]);
const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css'};
const policy = "default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

function createLootAppearanceRoutes(root, handleCollection) {
  const files = new Map();
  for (const name of own) files.set(name, path.join(root, 'design-plans/loot-refresh', name));
  for (const name of adaptations.keys()) {
    files.set(name, path.join(root, 'design-plans/req229-dressing-room', path.basename(name)));
  }
  const cache = new Map();
  return function handleLootAppearance(req, res, url) {
    if (!url.startsWith(prefix)) return false;
    const name = url.slice(prefix.length);
    const head = req.method === 'HEAD';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (!head && req.method !== 'GET') {
      res.writeHead(405, {Allow:'GET, HEAD'}).end();
    } else if (shared.has(name)) {
      // Internal dispatch, not a redirect. Module-relative imports stay here.
      return handleCollection(req, res, '/collection/' + name);
    } else if (!files.has(name)) {
      res.writeHead(404).end();
    } else {
      const send = body => {
        const type = types[path.extname(name)];
        if (type === 'text/html') res.setHeader('Content-Security-Policy', policy);
        res.writeHead(200, {'Content-Type':type+'; charset=utf-8', 'Content-Length':body.length});
        res.end(head ? undefined : body);
      };
      if (cache.has(name)) send(cache.get(name));
      else fs.readFile(files.get(name), 'utf8', (err, source) => {
        if (err) return res.writeHead(404).end();
        for (const [before, after] of adaptations.get(name) || []) {
          // A changed template must never silently write the gallery's saves.
          if (source.split(before).length !== 2) return res.writeHead(503).end();
          source = source.replace(before, after);
        }
        const body = Buffer.from(source);
        cache.set(name, body);
        send(body);
      });
    }
    return true;
  };
}
module.exports = {createLootAppearanceRoutes};
