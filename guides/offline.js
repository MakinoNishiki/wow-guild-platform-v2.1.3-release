// Cache only the public writing shell. Never cache API replies, account state or private images.
const cacheName='wb-guides-shell-20261225.7';
const asset=url=>url.origin===location.origin&&(/^\/css\/(?:main|wb-home-link)\.css$/.test(url.pathname)||/^\/guides\/(?:[\w-]+\.(?:css|js)|index\.html)?$/.test(url.pathname)||
 /^\/(?:js\/(?:iconMap|wbRaidSpecs|cloud)|assets\/vendor\/supabase-js-2)\.js$/.test(url.pathname));
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  const page=await fetch('/guides/');
  if(!page.ok)throw Error();
  const html=await page.clone().text();
  await cache.addAll(["/css/main.css?v=20261225.7",...[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>new URL(m[1],location.origin)).filter(asset).map(u=>u.href)]);
  await cache.put('/guides/',page);await self.skipWaiting();
 })());
});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!asset(new URL(req.url)))return;
 event.respondWith(fetch(req).catch(async()=>await (await caches.open(cacheName)).match(req)||Response.error()));
});
