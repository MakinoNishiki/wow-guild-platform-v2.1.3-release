'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {previousAssets, readDirectory} = require('../../lib/releaseBridge.cjs');
const {openDatabase} = require('../../lib/roleDirectorySync.cjs');
const {createTokenMarket, MARKETS} = require('../../lib/wowToken.cjs');

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'wb-bridge-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('only exact versioned JS and CSS URLs in the previous snapshot are reachable', t => {
  const root = scratch(t);
  assert.equal(previousAssets(root)({}),false);
  const file = path.join(root,'.wb-previous.json');
  const url = '/js/app.js?v=1';
  const asset = {url,hash:crypto.createHash('sha256').update('old').digest('hex'),content:Buffer.from('old').toString('base64')};
  const save = v => fs.writeFileSync(file,JSON.stringify([v]));
  save(asset);
  const serve = previousAssets(root);
  const res = { writeHead(status,h) {assert.equal(status,200); assert.equal(h['Content-Length'],3);}, end(bytes) {this.bytes=bytes;} };
  assert.equal(serve({url,method:'GET'},res),true);
  assert.equal(res.bytes.toString(),'old');
  assert.equal(serve({url,method:'HEAD'},res),true);
  assert.equal(res.bytes,undefined);
  assert.equal(serve({url,method:'POST'},res),false);
  for(const key of ['/js/app.js','/js/app.js?v=2',url+'&extra=1','/.wb-previous.json','/.env']) {
    assert.equal(serve({url:key,method:'GET'},res),false);
  }
  save({...asset,url:'/../app.js?v=1'});
  assert.throws(()=>previousAssets(root),/Invalid asset URL/);
  save({...asset,content:'AA=='});
  assert.throws(()=>previousAssets(root),/Invalid asset snapshot/);
});

test('secondary reader never seeds an absent index or modifies the primary schedule', t => {
  const root = scratch(t);
  assert.throws(()=>readDirectory(root));
  assert.deepEqual(fs.readdirSync(root),[]);
  const writer = openDatabase(root);
  try {
    const before = writer.prepare('SELECT * FROM schedule').all();
    const reader = readDirectory(root);
    try {
      assert.throws(()=>reader.search({name:'测试'}),{code:'DIRECTORY_UNAVAILABLE'});
      assert.deepEqual(writer.prepare('SELECT * FROM schedule').all(),before);
    } finally {reader.close();}
  } finally {writer.close();}
});

test('bridge can serve a new token quote without replacing the primary history', async t => {
  const root=scratch(t), historyFile=path.join(root,'cn.json'), now=Date.now();
  const list=MARKETS.map(server_version=>({server_version,price:123456,price_unit:'gold',
    available:true,stale:false,last_success_at:Math.floor(now/1000)}));
  const load=async()=>({code:0,data:{list}});
  const market=createTokenMarket({load,loadFallback:async()=>null,now:()=>now,historyFile,readOnly:true});
  assert.equal((await market.read()).gold,123456);
  assert.deepEqual(fs.readdirSync(root),[]);
});
