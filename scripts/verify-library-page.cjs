'use strict';
// Verify the actual versioned resources referenced by a document. A working
// media directory alone does not prove that players can enter the new section.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const shared = ['/css/wb-home-link.css','/css/library-nav.css','/js/libraryNav.js'];

function libraryChecks(origin) {
  const cache = new Map();
  const options = {headers:{'Cache-Control':'no-cache'}};
  async function read(path, type) {
    if (!cache.has(path)) cache.set(path, (async () => {
      const res = await fetch(origin + path, {...options, redirect:'error', signal:AbortSignal.timeout(15000)});
      assert.equal(res.status, 200, path + ' HTTP ' + res.status);
      assert.match(res.headers.get('content-type') || '', type, path + ' 类型不符');
      return res.text();
    })());
    return cache.get(path);
  }
  async function redirect(path, target) {
    const res = await fetch(origin + path, {...options, redirect:'manual', signal:AbortSignal.timeout(15000)});
    await res.body?.cancel();
    assert.equal(res.status, 302, path + ' 应跳转到新栏目');
    assert.equal(res.headers.get('location'), target, path + ' 跳转目标或参数不符');
    assert.match(res.headers.get('cache-control') || '', /no-store/i, path + ' 不应缓存旧地址');
  }
  async function page(section, clients) {
    const route = '/library/' + section + '/';
    const html = await read(route, /^text\/html\b/i);
    assert.match(html, /\bwb-home-link\b[^>]*>首页<\/(?:a|button)>/, route + ' 缺少首页入口');
    assert.match(html, /data-library-current="/, route + ' 缺少资料库导航');
    const base = new URL(html.match(/<base href="([^"]+)"/)?.[1] || route, origin);
    const files = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
      .map(m => new URL(m[1], base));
    await Promise.all([...shared,...Object.keys(clients)].map(async name => {
      const asset = files.find(url => url.origin === origin && url.pathname === name);
      assert.ok(asset?.searchParams.get('v'), route + ' 缺少版本化资源 ' + name);
      const content = await read(name + asset.search, name.endsWith('.css') ? /^text\/css\b/i : /javascript/i);
      if (shared.includes(name)) {
        const source = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
        assert.ok(content.replaceAll('\r\n','\n') === source.replaceAll('\r\n','\n'), route + ' 导航资源与发布版本不符 ' + name);
      } else assert.match(content, clients[name], route + ' 加载了错误的资源 ' + name);
    }));
    return html;
  }
  return {page, redirect};
}
module.exports = libraryChecks;
