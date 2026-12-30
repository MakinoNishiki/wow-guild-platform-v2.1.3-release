'use strict';
// BUG-199. Only the preceding homepage's explicit, versioned JS/CSS links
// are retained. Request data is never used as a path on disk.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function previousAssets(root) {
  const file = path.join(root,'.wb-previous.json');
  if (!fs.existsSync(file)) return () => false;
  const entries = new Map();
  for (const {url, hash, content} of JSON.parse(fs.readFileSync(file,'utf8'))) {
    if (!/^\/(?:[\w-]+\/)*[\w.-]+\.(?:js|css)\?v=[\w.-]+$/.test(url)) throw Error('Invalid asset URL');
    const bytes = Buffer.from(content,'base64');
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('Invalid asset snapshot');
    entries.set(url,bytes);
  }
  return function serve(req,res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const body = entries.get(req.url);
    if (!body) return false;
    res.writeHead(200,{
      'Content-Type': req.url.includes('.css?') ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8',
      'Content-Length': body.length, 'Cache-Control':'no-store'
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}

// Share the published index during the handover without acquiring a writer lease.
function readDirectory(root) {
  const {DatabaseSync} = require('node:sqlite');
  const {dbFile} = require('./roleDirectorySync.cjs');
  const {lookup} = require('./mythicDirectory.cjs');
  const db = new DatabaseSync(dbFile(root), {readOnly:true});
  db.prepare('SELECT id FROM schedule WHERE id=1').get();
  return {search: query => lookup(db,query,{partial:true}), close: () => db.close()};
}
module.exports = {previousAssets, readDirectory};
