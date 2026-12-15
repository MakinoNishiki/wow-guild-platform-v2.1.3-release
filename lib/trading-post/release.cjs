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
// Keep the live release valid while the expanded catalog is reviewed.
const EXPANSION_SHA256 = '58ed1e16cbf1c0344015176c9dd20f2b76a9ae8749b05462ae460819cfdbc45d';
const FIT_SHA256 = '47d177ff23f64db69f1601af525e4637be66ec3688a12fac38fde2dd5ca0fc9b';
const EXPANSION_ARCHIVE_SHA256 = '47db94b60eaf1b701571c9e51e7375a1e104ba2ccc3b2346b1e7583a541f3abc';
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
  assert([SHA256,EXPANSION_SHA256,FIT_SHA256].includes(sha(data)),'商栈资源清单与已核验版本不符');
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
  const restricted = info.clientRows && room.offers.filter(o=>{
    const visible=room.characters.filter(c=>(!o.bodies || o.bodies.includes(c.id)) &&
      o.items.some(id=>!c.hiddenSlots?.includes(room.items[id].slot)));
    assert(visible.length,'没有可预览体型 '+o.id);
    return visible.length!==room.characters.length;
  }).map(o=>o.id);
  for (const id of ids) assert(files.has('models/'+id+'.jpg'),'缺少封面 '+id);
  for (const id of clips) {
    assert(files.has('models/'+id+'.glb') && files.has('models/'+id+'-lit.jpg'),'动态外观不完整 '+id);
  }
  for (const item of effects.hands) assert(ids.includes(item.id),'手持外观缺失 '+item.id);
  return Buffer.from(JSON.stringify({ids,posters,icons,tryOn,clips,pastIcons:info.pastIcons,archive:info.archive,
    matches:info.matches,toys:info.toys,restricted,clientRows:info.clientRows}));
}

function readRelease(root, directory) {
  assert(path.isAbsolute(directory),'资源目录必须使用绝对路径');
  const dir = fs.realpathSync.native(directory);
  outsideCheckout(root,dir);
  const manifest = fs.readFileSync(checkedFile(dir,INVENTORY));
  const info = inventory(manifest);
  const inventorySha256 = sha(manifest);
  const base = 'design-plans/req231-trading-post/data/';
  const repo = fs.realpathSync.native(root);
  const months = new Map();
  const identities = [...info.archive,...info.pastIcons].map(([month,index])=>{
    if (!months.has(month)) {
      const single = base+month+'.json';
      const file = fs.existsSync(path.join(repo,single)) ? single : base+'archive-'+month.slice(0,4)+'.json';
      const rows = JSON.parse(fs.readFileSync(checkedFile(repo,file)));
      for (const row of [rows].flat()) months.set(row.month,row);
    }
    const data = months.get(month);
    const item = index < 0 ? data?.rewards[-1-index] : data?.items[index];
    assert(item,'往期商品或奖励不存在 '+month+' '+index);
    return [month,index,item.name,item.type,item.id];
  });
  const expected = inventorySha256===SHA256 ? ARCHIVE_SHA256 : EXPANSION_ARCHIVE_SHA256;
  for(const [month,i,id,name,clientName,price,type] of info.matches||[]){
    const r=months.get(month)?.items[i];
    assert(r&&r.name===name&&r.type===type&&r.price===price&&(!r.id||r.id===id)&&clientName,'商品与客户端编号不符 '+month+'/'+i);
  }
  for (const [month,index,id,original,name] of info.clientRows||[]) {
    const d=months.get(month), row=index<0?d?.rewards[-1-index]:d?.items[index];
    assert(row && row.name===original && (!row.id||row.id===id) && name,'客户端物品名映射已失效 '+id);
  }
  assert.equal(sha(JSON.stringify(identities)),expected,'往期商品与资源映射不符，需重新核对月单');
  const index = fs.readFileSync(checkedFile(dir,'models.json'));
  assert(index.equals(modelIndex(dir,info)),'商栈索引与清单不符');
  const files = new Map(info.files.map(f=>[f.url,{bytes:f.bytes,sha256:f.sha256}]));
  return {dir,files,index,inventorySha256};
}
module.exports = {BUILD,INVENTORY,SHA256,sha,outsideCheckout,checkedFile,inventory,checkBytes,modelIndex,readRelease};
