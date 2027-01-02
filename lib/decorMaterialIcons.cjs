'use strict';
// REQ-260. Fixed, external icon pack. Only a reviewed manifest can name a file.
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');

const digest = 'ee336bd8add96c794e332337b9fcfe28eedcd738fb3d8b2effcc0d538be5159f';
const release = digest.slice(0,12);
const prefix = '/decor-materials/' + release + '/';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function readChecked(file, length, expected) {
  // The root is canonical. Disallow symlinks below it, including directory links.
  if (await fs.realpath(file) !== file) throw Error('Unexpected material path');
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size !== length) throw Error('Invalid material file');
  const bytes = await fs.readFile(file);
  if (bytes.length !== length || sha(bytes) !== expected) throw Error('Unverified material file');
  return bytes;
}

async function inventory(root) {
  if (!root || !path.isAbsolute(root)) throw Error('Material root not set');
  const folder = path.join(await fs.realpath(root), 'decor-materials', release);
  const raw = await readChecked(path.join(folder,'manifest.json'),121711,digest);
  const {files} = JSON.parse(raw);
  const images = new Map();
  for (const {path:key, bytes, sha256} of files) {
    const name = /^assets\/decor-icons\/([1-9]\d{0,9}\.png)$/.exec(key)?.[1];
    if (!name || images.has(name) || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 65536)
      throw Error('Invalid material entry');
    images.set(name,{file:path.join(folder,key),bytes,sha256});
  }
  if (images.size !== 622) throw Error('Incomplete material pack');
  return images;
}

function createDecorMaterialIcons(root = process.env.WB_PORTAL_RESOURCE_ROOT || process.env.WB_RESOURCE_ROOT) {
  let index;
  return async function serve(req,res) {
    const url = req.url.split('?',1)[0];
    if (!url.startsWith('/decor-materials/')) return false;
    const fail = (status,headers={}) => {
      res.writeHead(status,{'Cache-Control':'no-store',...headers}).end();
      return true;
    };
    const name = url.slice(prefix.length);
    if (!url.startsWith(prefix) || !/^[1-9]\d{0,9}\.png$/.test(name)) return fail(404);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      req.resume();
      return fail(405,{Allow:'GET, HEAD'});
    }
    try {
      index ||= inventory(root).catch(error=>{index = null; throw error;});
      const row = (await index).get(name);
      if (!row) return fail(404);
      // Only trusted rows retain a promise. The complete cache is at most 3,607,561 image bytes.
      row.data ||= readChecked(row.file,row.bytes,row.sha256).catch(error=>{row.data = null; throw error;});
      const data = await row.data;
      if (res.destroyed) return true;
      const etag = '"' + row.sha256 + '"';
      const headers = {'Content-Type':'image/png','X-Content-Type-Options':'nosniff',
        'Cache-Control':'public, max-age=31536000, immutable',ETag:etag};
      const matches = String(req.headers['if-none-match'] || '').split(',').some(s=>
        s.trim() === '*' || s.trim().replace(/^W\//,'') === etag);
      if (matches) res.writeHead(304,headers).end();
      else res.writeHead(200,{...headers,'Content-Length':data.length}).end(req.method==='HEAD'?undefined:data);
      return true;
    } catch {
      return fail(503);
    }
  };
}

module.exports = {createDecorMaterialIcons};
