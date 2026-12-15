// REQ-231. Offline CN client icons only. These images can be shared by different recolors.
// node icons.cjs [--game-dir <installation>] [--from-check]
// --from-check reuses the local check-client.cjs result from the same build.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {openLocal, SRC, BUILD} = require('./check-client.cjs');
const {folder} = require('./models.cjs');
const month = require('./data/2026-12.json');

function clientRows() {
  const input = process.argv.includes('--from-check')
    ? fs.readFileSync(path.join(os.tmpdir(), 'wb-req231-client.json'), 'utf8')
    : execFileSync(process.execPath, [path.join(__dirname, 'check-client.cjs'),
        ...(process.argv[2] === '--game-dir' ? process.argv.slice(2,4) : [])],
      {encoding:'utf8', windowsHide:true});
  const {month: key, build, rows} = JSON.parse(input.replace(/^\uFEFF/, ''));
  assert.equal(build, BUILD);
  assert.equal(key, month.month);
  const expected = new Map([...month.rewards, ...month.items].map(i=>[i.id,i.name]));
  for (const {itemId, name, iconId} of rows) {
    assert(Number.isSafeInteger(itemId) && itemId > 0 && expected.has(itemId), 'Unexpected item ' + itemId);
    assert.equal(expected.get(itemId), name);
    assert(Number.isSafeInteger(iconId) && iconId > 0, 'Missing icon for ' + itemId);
    expected.delete(itemId);
  }
  assert.equal(expected.size,0,'Incomplete month');
  return rows;
}

async function encode(source, iconId) {
  const BLP = require(path.join(SRC,'casc/blp.js'));
  const img = new BLP(await source.getFile(iconId,false,true,false));
  const pixels = img.toUInt8Array(0);
  assert(img.scaledWidth === img.scaledHeight && img.scaledWidth >= 16, 'Invalid icon shape');
  assert.equal(pixels.length,img.scaledWidth * img.scaledHeight * 4);
  const dimensions = img.scaledWidth + 'x' + img.scaledHeight;
  const bytes = execFileSync('ffmpeg', ['-loglevel','error','-f','rawvideo','-pixel_format','rgba',
    '-video_size',dimensions,'-i','pipe:0','-frames:v','1','-c:v','libwebp','-quality','84',
    '-compression_level','6','-f','webp','pipe:1'], {input:pixels, windowsHide:true});
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  return {dimensions, bytes};
}

async function prepare() {
  const rows = clientRows();
  const source = await openLocal();
  const icons = new Map();
  const out = path.join(folder, 'icons');
  fs.mkdirSync(out, {recursive:true});
  let total = 0;
  for (const {itemId, iconId, name} of rows) {
    if (!icons.has(iconId)) icons.set(iconId, await encode(source,iconId));
    const {dimensions, bytes} = icons.get(iconId);
    const target = path.join(out, itemId + '.webp');
    fs.writeFileSync(target + '.tmp',bytes);
    fs.renameSync(target + '.tmp',target);
    assert(bytes.equals(fs.readFileSync(target)), target);
    total += bytes.length;
    console.log(itemId, iconId, dimensions, bytes.length, name);
  }
  console.log(rows.length,'items',icons.size,'distinct icon IDs',total,'bytes');
}
module.exports={encode};
if (require.main===module) prepare().catch(error=>{ console.error(error); process.exitCode=1; });
