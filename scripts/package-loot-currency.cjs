// REQ-237. Build the public currency pack from local zhCN BLP exports (mip 0).
// Only the eight named PNGs are public. Keep the release and manifest outside Git.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { inflateSync } = require('node:zlib');
const { execFileSync } = require('node:child_process');
const build = '12.1.7.71586';
const digest = '6a2b64ec764b42fa0571abf7598b4370be4ad6e0433898035a670ef3d2761dac';
const version = build + '-' + digest.slice(0, 12);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const icons = [
  // CurrencyTypes.InventoryIconFileID
  ['3418', 7658129, '晦暗虚空核心'],
  ['3442', 7734054, '冒险者迷雾纹章'],
  ['3443', 7734062, '老兵迷雾纹章'],
  ['3444', 7734056, '勇士迷雾纹章'],
  ['3445', 7734058, '英雄迷雾纹章'],
  ['3446', 7734060, '神话迷雾纹章'],
  // Item.IconFileDataID
  ['280562', 7658134, '晋升毒液石'],
  // ManifestInterfaceData, INV_Misc_Coin_17. UI-GoldIcon is only 16x16.
  ['gold', 237281, '金币']
];

function external(dir) {
  const absolute = path.resolve(dir);
  let parent = absolute;
  while (!fs.existsSync(parent)) {
    assert.notEqual(path.dirname(parent), parent, 'Unreachable resource directory');
    parent = path.dirname(parent);
  }
  const project = fs.realpathSync.native(path.join(__dirname, '..'));
  const relative = path.relative(project, fs.realpathSync.native(parent));
  assert(path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep),
    'Use a directory outside the checkout');
  return absolute;
}

function inventory(directory, raw) {
  const images = new Map();
  const files = icons.map(([key, fileDataID, name]) => {
    const file = path.join(directory, (raw ? fileDataID : key) + '.png');
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && stat.size > 57 && stat.size <= 32768, file);
    const data = fs.readFileSync(file);
    // 64x64 RGBA, one IDAT in the client's lossless export.
    assert.equal(data.toString('hex',0,29), '89504e470d0a1a0a0000000d4948445200000040000000400806000000');
    assert.equal(data.toString('ascii',37,41), 'IDAT');
    assert.equal(data.readUInt32BE(33) + 57, data.length);
    assert.equal(data.toString('hex',data.length-12), '0000000049454e44ae426082');
    const size = (64 * 4 + 1) * 64;
    assert.equal(inflateSync(data.subarray(41,data.length-16), {maxOutputLength:size}).length, size);
    images.set(key+'.png', data);
    return {key, fileDataID, name, width:64, height:64, bytes:data.length, sha256:sha(data)};
  });
  const manifest = Buffer.from(JSON.stringify({version:1,build,files})+'\n');
  assert.equal(sha(manifest), digest, 'Currency pack differs from the reviewed client export');
  return {images, manifest};
}

function readCurrencyPack(directory) {
  const root = external(directory || path.join(process.env.LOCALAPPDATA,'WoWButler','releases','loot-currency',version));
  const {images, manifest} = inventory(root, false);
  const file = path.join(root,'manifest.json');
  assert(fs.lstatSync(file).isFile() && fs.readFileSync(file).equals(manifest), 'Currency manifest mismatch');
  assert.deepEqual(fs.readdirSync(root).sort(), [...images.keys(),'manifest.json'].sort());
  return images;
}

function packageCurrency(source, output) {
  const {images, manifest} = inventory(external(source), true);
  const directory = external(path.join(output, version));
  fs.mkdirSync(directory, {recursive:true});
  for (const [name, data] of [...images, ['manifest.json',manifest]]) {
    const file = path.join(directory,name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, data, {flag:'wx'});
  }
  readCurrencyPack(directory);
  const archive = external(directory + '.tar.gz');
  const names = fs.readdirSync(directory).sort();
  if (!fs.existsSync(archive)) execFileSync('tar',['-czf',archive,'-C',directory,...names]);
  assert(fs.lstatSync(archive).isFile());
  assert.deepEqual(execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).trim().split(/\r?\n/),names);
  const contents = execFileSync('tar',['-xOzf',archive],{maxBuffer:512*1024});
  const expected = Buffer.concat(names.map(name=>name==='manifest.json' ? manifest : images.get(name)));
  assert(contents.equals(expected), 'Currency archive mismatch');
  return {directory, manifestSha256:digest, files:images.size, bytes:contents.length-manifest.length,
    archiveSha256:sha(fs.readFileSync(archive))};
}

if (require.main === module) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || args.length === 2, 'Usage: node scripts/package-loot-currency.cjs [source output]');
  if (!args.length) {
    const base = path.join(process.env.LOCALAPPDATA,'WoWButler');
    args.push(path.join(base,'preview','loot-currency',build), path.join(base,'releases','loot-currency'));
  }
  console.log(packageCurrency(...args));
}
module.exports = {readCurrencyPack, packageCurrency};
