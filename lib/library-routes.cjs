'use strict';

// Only exact document aliases may redirect. Preserve the request search and let
// the browser carry its fragment (outfit, item or month) to the destination.
const pages = new Map([
  ['/library/collection/', '/collection/'],
  ['/library/trading-post/', '/trading-post/']
]);
const aliases = new Map([['/library', '/library/collection/'], ['/library/', '/library/collection/'],
  ['/library/index.html','/library/collection/'], ['/data.html','/library/loot/']]);
for (const route of [...pages.keys(), '/library/loot/', '/library/sets/', '/library/terms/']) {
  aliases.set(route.slice(0,-1),route);
  aliases.set(route+'index.html',route);
  const old = pages.get(route);
  if (old) for (const p of [old,old.slice(0,-1),old+'index.html']) aliases.set(p,route);
}
function libraryRoute(req,res,path) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return path;
  if (!aliases.has(path)) return pages.get(path) || path;
  const start = req.url.indexOf('?');
  const query = start < 0 ? '' : req.url.slice(start);
  let target = aliases.get(path);
  if (path === '/data.html') {
    const params = new URLSearchParams(query);
    if (params.get('view') === 'sets' && !params.has('item')) target = '/library/sets/';
  }
  res.writeHead(302,{Location:target+query,'Cache-Control':'no-store'}).end();
  return null;
}
module.exports = {libraryRoute};
