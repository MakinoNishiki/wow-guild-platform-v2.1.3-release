// REQ-229/231. This digest pins the reviewed, offline resource-list.cjs output.
// Deploy the prepared version directory read-only, outside the app checkout.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const BUILD = '12.1.7.71423';
const INVENTORY = 'release-inventory.json';
const SHA256 = '588f5f1bcc0d4c22aa8076e5d76279723b96d13f3ced0b3b107f4c2ccd325222';
// The archive maps into month arrays by position. Bind each mapped row to
// its checked identity so a future reordering cannot swap product artwork.
const ARCHIVE_SHA256 = 'd6f97539ae5539c22038d1456c5fff350a41fb527dad40387eb74b7cad5aa140';
const sha = data => createHash('sha256').update(data).digest('hex');

function outsideCheckout(root, dir) {
  const relative = path.relative(fs.realpathSync.native(root),dir);
  assert(path.isAbsolute(relative) || relative.startsWith('..'+path.sep),'资源目录不能在代码仓库内');
}

// Parts are literal, case-sensitive release names. Never follow a link to a
// sibling directory, a work folder, the repository, or private metadata.
function checkedFile(dir, relative) {
  const file = path.join(dir,relative);
  assert(file.startsWith(dir+path.sep) && fs.realpathSync.native(file)===file && fs.lstatSync(file).isFile(),
    '不是清单内的常规文件 '+relative);
  return file;
}

function inventory(data) {
  assert.equal(sha(data),SHA256,'商栈资源清单与已核验版本不符');
  const info = JSON.parse(data);
  assert.equal(info.build,BUILD);
  return info;
}

function checkBytes(data, item) {
  assert.equal(data.length,item.bytes,item.url+' 长度不符');
  assert.equal(sha(data),item.sha256,item.url+' SHA-256 不符');
}

// The browser receives only IDs and the actual archive/try-on associations.
// The full inventory (source-relative names and digests) is never served.
function modelIndex(dir, info) {
  const files = new Map(info.files.map(f=>[f.url,f]));
  const get = key => {
    const data = fs.readFileSync(checkedFile(dir,key));
    checkBytes(data,files.get(key));
    const index = JSON.parse(data);
    assert.equal(index.build,BUILD);
    return index;
  };
  const room = get('wardrobe/index.json');
  const effects = get('wardrobe/effects/index.json');
  const collect = pattern => info.files.flatMap(f=>{
    const m = pattern.exec(f.url);
    return m ? [Number(m[1])] : [];
  });
  const ids = collect(/^models\/(\d+)\.glb$/);
  const posters = collect(/^models\/(\d+)\.jpg$/);
  const clips = collect(/^models\/(\d+)\.mp4$/);
  const icons = collect(/^icons\/(\d+)\.webp$/);
  const tryOn = [...room.offers,...effects.hands].map(o=>o.id);
  for (const id of ids) assert(files.has('models/'+id+'.jpg'),'缺少封面 '+id);
  for (const id of clips) {
    assert(files.has('models/'+id+'.glb') && files.has('models/'+id+'-lit.jpg'),'动态外观不完整 '+id);
  }
  for (const item of effects.hands) assert(ids.includes(item.id),'手持外观缺失 '+item.id);
  return Buffer.from(JSON.stringify({ids,posters,icons,tryOn,clips,pastIcons:info.pastIcons,archive:info.archive}));
}

function readRelease(root, directory) {
  assert(path.isAbsolute(directory),'资源目录必须使用绝对路径');
  const dir = fs.realpathSync.native(directory);
  outsideCheckout(root,dir);
  const info = inventory(fs.readFileSync(checkedFile(dir,INVENTORY)));
  const months = new Map();
  const identities = [...info.archive,...info.pastIcons].map(([month,index])=>{
    if (!months.has(month)) {
      const source = checkedFile(fs.realpathSync.native(root),'design-plans/req231-trading-post/data/'+month+'.json');
      months.set(month,JSON.parse(fs.readFileSync(source)).items);
    }
    const item = months.get(month)[index];
    return [month,index,item.name,item.type,item.id];
  });
  assert.equal(sha(JSON.stringify(identities)),ARCHIVE_SHA256,'往期商品与资源映射不符，需重新核对月单');
  const index = fs.readFileSync(checkedFile(dir,'models.json'));
  assert(index.equals(modelIndex(dir,info)),'商栈索引与清单不符');
  const files = new Map(info.files.map(f=>[f.url,{bytes:f.bytes,sha256:f.sha256}]));
  return {dir,files,index};
}
module.exports = {BUILD,INVENTORY,SHA256,sha,outsideCheckout,checkedFile,inventory,checkBytes,modelIndex,readRelease};
