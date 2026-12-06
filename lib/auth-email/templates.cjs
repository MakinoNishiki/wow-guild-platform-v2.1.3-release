'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname,'../../auth-email');
const manifest = require('../../auth-email/manifest.json');
const files = new Map(manifest.templates.map(item => ['/auth-email/' + manifest.version + '/' + item.file, item]));

// ---- 固定版本只读 URL：内容漂移即拒绝，不公开源码目录 ----
function templateResponse(urlPath, method) {
  if (!urlPath.startsWith('/auth-email/')) return null;
  const item = files.get(urlPath);
  if (!item) return { status:404, headers:{}, body:'Not Found' };
  if (!['GET','HEAD'].includes(method)) return { status:405, headers:{ Allow:'GET, HEAD' }, body:'' };
  try {
    const body = fs.readFileSync(path.join(root,'templates',item.file));
    if (createHash('sha256').update(body).digest('hex') !== item.sha256) throw new Error('template_changed');
    return { status:200, headers:{ 'Content-Type':'text/html; charset=utf-8',
      'Cache-Control':'public, max-age=31536000, immutable', ETag:'"' + item.sha256 + '"',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options':'nosniff' }, body:method === 'HEAD' ? undefined : body };
  } catch { return { status:503, headers:{ 'Cache-Control':'no-store' }, body:'Template unavailable' }; }
}
module.exports = { templateResponse };
