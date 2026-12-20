// BUG-159/160. Package client exports outside Git. Only the PNGs are public.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { inflateSync } = require('node:zlib');
const { execFileSync } = require('node:child_process');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const build = '12.1.7.71535';

function external(directory) {
  const absolute = path.resolve(directory);
  let parent = absolute;
  while (!fs.existsSync(parent)) parent = path.dirname(parent);
  const relative = path.relative(fs.realpathSync.native(path.join(__dirname, '..')), fs.realpathSync.native(parent));
  assert(path.isAbsolute(relative) || relative.startsWith('..' + path.sep), 'Use a directory outside the checkout');
  return absolute;
}

function inventory(source) {
  const catalog = JSON.parse(fs.readFileSync(path.join(external(source), 'catalog.json'), 'utf8'));
  assert.equal(catalog.build, build);
  const art = new Map(), instances = new Map(), pieces = new Map();
  function add(id, kind) {
    assert(Number.isSafeInteger(id) && id > 0);
    if (art.has(id)) assert.equal(art.get(id), kind);
    art.set(id, kind);
  }
  for (const row of catalog.rows) {
    const pair = [row.art, row.scene];
    if (instances.has(row.instance)) assert.deepEqual(pair, instances.get(row.instance));
    instances.set(row.instance, pair);
    add(row.art, 'banner');
    add(row.scene, 'scene');
    for (const piece of row.unlock) {
      if (pieces.has(piece.id)) assert.equal(pieces.get(piece.id), piece.icon);
      pieces.set(piece.id, piece.icon);
      add(piece.icon, 'piece');
    }
  }
  assert.deepEqual([instances.size, pieces.size, art.size], [23, 65, 111]);
  const dimensions = { banner:[256,128], scene:[512,512], piece:[64,64] };
  const images = new Map();
  const files = [...art.keys()].sort((a,b) => a-b).map(id => {
    const file = path.join(source, 'icons', id + '.png');
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && stat.size > 57 && stat.size <= 2 * 1024 * 1024);
    const data = fs.readFileSync(file);
    const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
    const kind = art.get(id);
    assert.deepEqual([width,height], dimensions[kind]);
    assert.equal(data.toString('hex',0,16), '89504e470d0a1a0a0000000d49484452');
    assert.equal(data.toString('hex',24,29), '0806000000');
    assert.equal(data.toString('ascii',37,41), 'IDAT');
    assert.equal(data.readUInt32BE(33) + 57, data.length);
    assert.equal(data.toString('hex',data.length-12), '0000000049454e44ae426082');
    const size = (width*4+1)*height;
    assert.equal(inflateSync(data.subarray(41,data.length-16), {maxOutputLength:size}).length, size);
    images.set(id, data);
    return {id,kind,width,height,bytes:data.length,sha256:sha(data)};
  });
  const manifest = Buffer.from(JSON.stringify({version:1, build,
    instances:Object.fromEntries([...instances].sort()), pieces:Object.fromEntries(pieces), files}) + '\n');
  return {manifest,images};
}

function packageArt(source, output) {
  const {manifest,images} = inventory(source);
  const version = build + '-' + sha(manifest).slice(0,12);
  const directory = external(path.join(output, version));
  fs.mkdirSync(directory, {recursive:true});
  const files = new Map([['manifest.json',manifest]]);
  for (const [id, bytes] of images) files.set(id+'.png', bytes);
  for (const [name,bytes] of files) {
    const file = path.join(directory, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, bytes, {flag:'wx'});
    assert(fs.lstatSync(file).isFile() && sha(fs.readFileSync(file)) === sha(bytes), 'Mismatched file ' + name);
  }
  assert.deepEqual(fs.readdirSync(directory).sort(), [...files.keys()].sort());
  return {directory,images,manifestSha256:sha(manifest)};
}

function standardPaths() {
  const base = path.join(process.env.LOCALAPPDATA, 'WoWButler');
  return [path.join(base,'preview','loot-refresh'), path.join(base,'releases','loot-art')];
}
if (require.main === module) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || args.length === 2, 'Usage: node scripts/package-loot-art.cjs [source output]');
  const {directory,images,manifestSha256} = packageArt(...(args.length ? args : standardPaths()));
  const archive = directory + '.tar.gz';
  if (!fs.existsSync(archive)) {
    execFileSync('tar',['-czf',archive,'-C',directory,...fs.readdirSync(directory).sort()]);
  }
  assert(fs.lstatSync(archive).isFile());
  const names = fs.readdirSync(directory).sort();
  assert.deepEqual(execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).trim().split(/\r?\n/),names);
  const bytes = execFileSync('tar',['-xOzf',archive],{maxBuffer:10*1024*1024});
  let offset = 0;
  for (const name of names) {
    const file = fs.readFileSync(path.join(directory,name));
    assert(file.equals(bytes.subarray(offset, offset+file.length)), 'Archive mismatch: '+name);
    offset += file.length;
  }
  assert.equal(offset,bytes.length);
  console.log({directory,manifestSha256,files:images.size,
    bytes:[...images.values()].reduce((n,image)=>n+image.length,0),
    archiveSha256:sha(fs.readFileSync(archive))});
}
module.exports = {packageArt,standardPaths};
