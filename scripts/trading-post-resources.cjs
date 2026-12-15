// Local, offline only. No network, credentials, server mutations or downloads.
// node scripts/trading-post-resources.cjs prepare [--link] [--root ABSOLUTE_NEW_DIRECTORY]
// node scripts/trading-post-resources.cjs check [--root ABSOLUTE_RELEASE_DIRECTORY]
// --link is for immutable local previews only. Never edit either hardlink in place.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {parseArgs} = require('node:util');
const {BUILD,INVENTORY,SHA256,sha,outsideCheckout,checkedFile,inventory,checkBytes,
  modelIndex,readRelease} = require('../lib/trading-post/release.cjs');
const repo = path.resolve(__dirname,'..');
const base = path.join(process.env.LOCALAPPDATA || os.homedir(),'WoWButler');
const defaultRoot = path.join(base,'releases','trading-post-'+BUILD+'-'+SHA256.slice(0,12));

function check(directory) {
  const {dir,files,index,inventorySha256} = readRelease(repo,directory);
  const expected = new Set([INVENTORY,'models.json',...files.keys()]);
  let bytes = 0;
  function walk(sub) {
    for (const entry of fs.readdirSync(path.join(dir,sub),{withFileTypes:true})) {
      const url = sub + entry.name;
      if (entry.isDirectory()) {
        walk(url+'/');
        continue;
      }
      assert(entry.isFile() && expected.delete(url),'存在清单外文件或链接 '+url);
      if (!files.has(url)) continue;
      const data = fs.readFileSync(checkedFile(dir,url));
      checkBytes(data,{url,...files.get(url)});
      bytes += data.length;
    }
  }
  walk('');
  assert.equal(expected.size,0,'缺少文件 '+[...expected].slice(0,5).join(', '));
  return {build:BUILD,files:files.size,bytes,inventorySha256,modelsSha256:sha(index)};
}

function prepare(directory, link) {
  assert(path.isAbsolute(directory),'请指定绝对路径');
  assert(!fs.existsSync(directory),'禁止覆盖已有版本。使用 check 校验或选新目录。');
  // Check the nearest existing parent before creating any directories.
  const parent = path.dirname(directory);
  let existing = parent;
  while (!fs.existsSync(existing)) {
    assert(path.dirname(existing)!==existing,'找不到目标磁盘');
    existing = path.dirname(existing);
  }
  outsideCheckout(repo,path.resolve(fs.realpathSync.native(existing),path.relative(existing,directory)));
  const source = {
    req229:fs.realpathSync.native(path.join(base,'preview/req229',BUILD,'public')),
    req231:fs.realpathSync.native(path.join(base,'preview/req231',BUILD))
  };
  for (const dir of Object.values(source)) outsideCheckout(repo,dir);
  const manifest = fs.readFileSync(checkedFile(path.dirname(source.req229),INVENTORY));
  const info = inventory(manifest);
  fs.mkdirSync(parent,{recursive:true});
  const stage = fs.mkdtempSync(path.join(parent,'.trading-post-'));
  // On failure only the private staging directory remains. Never patch an
  // existing release and never recursively delete caller-provided directories.
  try {
    const created = new Set();
    for (const item of info.files) {
      const src = checkedFile(source[item.group],item.relative);
      const dst = path.join(stage,item.url);
      const dir = path.dirname(dst);
      if (!created.has(dir)) {
        fs.mkdirSync(dir,{recursive:true});
        created.add(dir);
      }
      if (link) fs.linkSync(src,dst);
      else fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
    }
    fs.writeFileSync(path.join(stage,INVENTORY),manifest,{flag:'wx'});
    fs.writeFileSync(path.join(stage,'models.json'),modelIndex(stage,info),{flag:'wx'});
    const result = check(stage);
    fs.renameSync(stage,directory);
    return result;
  } catch (err) {
    console.error('未发布，暂存目录仍保留',stage);
    throw err;
  }
}

if (require.main===module) {
  const {values,positionals} = parseArgs({allowPositionals:true,options:{root:{type:'string'},link:{type:'boolean'}}});
  const [action] = positionals;
  assert(positionals.length===1 && ['prepare','check'].includes(action),'使用 prepare 或 check');
  assert(!values.link || action==='prepare','--link 仅用于本地准备');
  const dir = values.root || (action==='check' && process.env.WB_TRADING_POST_ROOT) || defaultRoot;
  const result = action==='prepare' ? prepare(dir,values.link) : check(dir);
  console.log(JSON.stringify({...result,directory:dir},null,2));
}
module.exports = {defaultRoot,check,prepare};
