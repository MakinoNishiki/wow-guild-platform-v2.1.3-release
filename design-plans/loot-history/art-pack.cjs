// Local review only. No request may name a file in the source directories.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const repo = path.resolve(__dirname, '../..');
const raidSpecs = require('../../js/wbRaidSpecs.js');
const preview = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview');
const history = path.join(preview, 'loot-history');
const current = path.join(preview, 'loot-refresh');
const extracted = path.join(preview, 'nine-1225', 'source-art', 'banners');
const defaultDir = path.join(preview, 'nine-1225', 'pack', 'art');
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name + '.json'), 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const unique = xs => [...new Set(xs)];
const safeURL = /^\/(?:hist\/(?:art|icons|pieces)\/[1-9]\d*\.png|hist\/artwork\/(?:[1-9]\d*|[a-z]+)\.webp|assets\/icons\/items\/[1-9]\d*\.jpg|assets\/icons\/(?:classes|specs|roles)\/[a-z0-9_-]+\.png|assets\/loot-art\/v1\/[1-9]\d*\.png|assets\/loot-currency\/v1\/(?:gold|[1-9]\d*)\.png)$/;
const packs = {
  'loot-icons': '12.1.7.71535-f57853ef4e18',
  'loot-art': '12.1.7.71535-6ea3af86565d',
  'loot-currency': '12.1.7.71586-6a2b64ec764b'
};
const fileFor = (dir, row) => path.join(dir, 'files', row.sha256 + (row.url.endsWith('.webp') ? '.webp' : '.png'));

function openArtPack(dir = defaultDir) {
  const manifest = read(dir, 'manifest');
  assert.equal(manifest.version, 1);
  const paths = new Map();
  for (const row of manifest.files) {
    assert(safeURL.test(row.url) && !paths.has(row.url), row.url);
    assert(/^[0-9a-f]{64}$/.test(row.sha256));
    paths.set(row.url, row);
  }
  assert.equal(paths.size, manifest.stats.paths);
  for (const id of Object.values(manifest.banners)) assert(paths.has('/hist/art/' + id + '.png'));
  return {
    manifest,
    serve(url, send) {
      const row = paths.get(url.split('?')[0]);
      if (!row) return false;
      const file = fileFor(dir, row);
      assert(fs.lstatSync(file).isFile(), row.url);
      const bytes = fs.readFileSync(file);
      assert.equal(bytes.length, row.bytes, row.url);
      assert.equal(sha256(bytes), row.sha256, row.url);
      // The legacy /items/*.jpg requests point to 64px PNG release files.
      send(row.url.endsWith('.webp') ? 'image/webp' : 'image/png', bytes);
      return true;
    }
  };
}

function inspect(bytes, webp) {
  if (webp) {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8 ');
    return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  }
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
  assert.equal(bytes.toString('ascii', bytes.length - 8, bytes.length - 4), 'IEND');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function inventory(write) {
  const archive = read(history, 'archive');
  const sets = read(history, 'sets');
  const tokens = read(history, 'tokens');
  const art = read(history, 'artwork/index');
  const raw = read(current, 'raw');
  const catalog = read(current, 'catalog');
  const reviewed = read(current, 'reviewed-B');
  const bonuses = read(history, 'bonuses');
  const meta = read(history, 'metadata');
  const journal = new Map(read(history, 'JournalInstance').map(i => [i.ID, i]));
  const encounters = new Map(read(history, 'JournalEncounter').map(i => [i.ID, i]));
  const paths = new Map(), seen = new Map(), banners = {}, stats = {};
  const counts = {};
  assert.equal(archive.build, '12.1.7.71586');
  assert.equal(art.build, archive.build);
  assert.equal(archive.instances.length, 50);
  assert.equal(sets.length, 117);
  assert.equal(tokens.length, 715);
  if (write) fs.mkdirSync(path.join(defaultDir, 'files'), { recursive: true });

  function include(group, url, file, size, proof) {
    assert(safeURL.test(url), url);
    if (paths.has(url)) {
      assert.equal(seen.get(url), file, url);
      return;
    }
    assert(fs.lstatSync(file).isFile(), file);
    const data = fs.readFileSync(file);
    const [width, height] = inspect(data, url.endsWith('.webp'));
    assert(width > 0 && height > 0);
    if (size) assert.deepEqual([width, height], size, url);
    const row = { url, sha256: sha256(data), bytes: data.length, width, height };
    if (proof) {
      assert.equal(proof.bytes, row.bytes, url);
      assert.equal(proof.sha256, row.sha256, url);
    }
    if (write) {
      const out = fileFor(defaultDir, row);
      if (!fs.existsSync(out)) fs.writeFileSync(out, data, { flag: 'wx' });
      else assert(fs.lstatSync(out).isFile() && sha256(fs.readFileSync(out)) === row.sha256, url);
    }
    paths.set(url, row);
    seen.set(url, file);
    counts[group] = (counts[group] || 0) + 1;
  }

  const histIcon = (group, id) => include(group, '/hist/' + group + '/' + id + '.png',
    path.join(history, group, id + '.png'), [64, 64]);
  const iconFor = id => {
    const mods = meta.mods[id] || [];
    // Verified ManifestInterfaceData exception in build-archive.cjs.
    if (Number(id) === 178708) return 838551;
    return meta.items[id]?.[4] || mods.find(m => m[0] === 0 && m[1])?.[1] || mods.find(m => m[1])?.[1];
  };
  let bossCount = 0, itemCount = 0;
  for (const zone of archive.instances) {
    const source = journal.get(zone.id);
    assert.equal(zone.art, source.LoreFileDataID, zone.name);
    const id = source.ButtonFileDataID;
    banners[zone.id] = id;
    include('banners', '/hist/art/' + id + '.png', path.join(extracted, id + '.png'), [256, 128]);
    include('scenes', '/hist/art/' + zone.art + '.png', path.join(history, 'art', zone.art + '.png'), [512, 512]);
    for (const boss of zone.bosses) {
      assert.equal(encounters.get(boss.id)?.JournalInstanceID, zone.id, boss.name);
      bossCount++;
      for (const item of boss.items) {
        assert.equal(item.icon, iconFor(item.id), String(item.id));
        histIcon('icons', item.icon);
        itemCount++;
      }
    }
  }
  const seasons = unique(sets.map(s => s.season));
  assert.equal(seasons.length, 9);
  for (const season of seasons) {
    const rows = sets.filter(s => s.season === season);
    assert.equal(unique(rows.map(s => s.classId)).length, 13);
    for (const set of rows) {
      assert.equal(unique(set.pieces.map(p => p.slot)).length, 5);
      for (const piece of set.pieces) {
        histIcon('pieces', piece.icon);
        const sources = tokens.filter(t => t.season === season && t.classId === set.classId && t.slot === piece.slot);
        assert.equal(sources.length, season === 'df4' ? 3 : 1, piece.name);
        for (const t of sources) {
          assert.equal(t.icon, iconFor(t.id), t.name);
          histIcon('icons', t.icon);
        }
      }
    }
  }

  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(repo, 'js', 'iconMap.js'), 'utf8'), { window });
  const iconMap = window.IconMap;
  const badge = (kind, url) => {
    assert(url && url.startsWith('assets/icons/' + kind + '/'), kind + ' ' + url);
    include(kind, '/' + url, path.join(repo, url));
  };
  const specArt = new Map();
  for (const row of art.images) {
    const { id } = row;
    const spec = raidSpecs.byId(id);
    const cls = raw.classes.find(c => c.name_zh === raidSpecs.className(spec.classFile));
    const instance = raw.specs.find(s => s.class_id === cls.id && cls.name_zh + '·' + s.name_zh === spec.name);
    assert(instance && !specArt.has(instance.id), spec.name);
    specArt.set(instance.id, id);
    include('specArt', '/hist/artwork/' + id + '.webp', path.join(history, 'artwork', id + '.webp'), null, row);
    badge('specs', iconMap.specIcon(cls.name_zh, instance.name_zh));
    badge('roles', iconMap.roleIcon(({ TANK: '坦克', DAMAGE: '输出', HEALER: '治疗' })[instance.role]));
  }
  assert.equal(specArt.size, 40);
  for (const c of raw.classes) {
    const id = art.defaults[c.name_en];
    assert(raw.specs.some(s => s.class_id === c.id && specArt.get(s.id) === id));
    include('classFallbacks', '/hist/artwork/' + c.name_en + '.webp', path.join(history, 'artwork', id + '.webp'));
    badge('classes', iconMap.classIcon(c.name_zh));
  }
  for (const b of [...bonuses, ...raw.tierSets]) {
    assert(raw.specs.some(s => s.id === b.spec_id && s.class_id === b.class_id));
    assert(specArt.has(b.spec_id) && (!b.specId || specArt.get(b.spec_id) === b.specId));
  }

  for (const [group, folder] of Object.entries(packs)) {
    const dir = path.join(preview, '..', 'releases', group, folder);
    const manifest = read(dir, 'manifest');
    assert(folder.startsWith(manifest.build + '-'));
    for (const f of manifest.files) {
      const key = f.key || f.id;
      const url = group === 'loot-icons' ? '/assets/icons/items/' + key + '.jpg' : '/assets/' + group + '/v1/' + key + '.png';
      include(group, url, path.join(dir, key + '.png'), [f.width || 64, f.height || 64], f);
    }
    if (group === 'loot-art') {
      for (const r of catalog.rows) {
        assert.deepEqual([r.art, r.scene], manifest.instances[r.instance], r.instance);
        for (const id of [r.art, r.scene]) assert(paths.has('/assets/loot-art/v1/' + id + '.png'));
      }
      for (const set of sets.filter(s => s.season === 'mid2')) {
        for (const piece of set.pieces) {
          assert.equal(manifest.pieces[piece.id], piece.icon, piece.name);
          assert(paths.has('/assets/loot-art/v1/' + piece.icon + '.png'));
        }
      }
    }
  }
  for (const row of reviewed) {
    assert.equal(row.icon_id, iconFor(row.official_item_id), row.item_name);
    assert(paths.has('/assets/icons/items/' + row.icon_id + '.jpg'), row.item_name);
  }
  const files = [...paths.values()].sort((a, b) => a.url < b.url ? -1 : 1);
  const sizes = new Map(files.map(f => [f.sha256, f.bytes]));
  Object.assign(stats, {
    seasons: seasons.length, sets: sets.length, pieces: sets.flatMap(s => s.pieces).length,
    tokenLinks: tokens.length, specLinks: raw.tierSets.length + bonuses.length,
    historicalInstances: archive.instances.length, historicalBosses: bossCount, historicalRows: itemCount,
    recentRows: reviewed.length, counts, paths: files.length, uniqueFiles: sizes.size,
    bytes: [...sizes.values()].reduce((a, b) => a + b, 0)
  });
  const manifest = { version: 1, build: archive.build, packs, banners, stats, files };
  if (write) {
    const staging = path.join(defaultDir, 'manifest-' + process.pid + '.tmp');
    fs.writeFileSync(staging, JSON.stringify(manifest, null, 2) + '\n');
    fs.renameSync(staging, path.join(defaultDir, 'manifest.json'));
  }
  return manifest;
}

function verify(expected) {
  const { manifest, serve } = openArtPack();
  assert.deepEqual(manifest, expected);
  for (const row of manifest.files) {
    assert(serve(row.url + '?v=local', (mime, data) => {
      assert.deepEqual(inspect(data, mime === 'image/webp'), [row.width, row.height]);
    }));
  }
  for (const route of ['/hist/art/1.png', '/hist/art/../archive.json', '/hist/artwork/index.json',
    '/hist/icons/0.png', '/assets/icons/items/%2f.jpg', '/manifest.json']) {
    assert.equal(serve(route, assert.fail), false);
  }
  console.log(JSON.stringify(manifest.stats, null, 2));
}


async function decodeImages() {
  // Only decodes the local bytes supplied by the serving adapter. No external traffic.
  const { manifest, serve } = openArtPack();
  const uniqueRows = [...new Map(manifest.files.map(f => [f.sha256, f])).values()];
  const browser = await require('playwright').chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    for (let i = 0; i < uniqueRows.length; i += 32) {
      const group = uniqueRows.slice(i, i + 32).map(row => {
        let src;
        assert(serve(row.url, (type, data) => { src = 'data:' + type + ';base64,' + data.toString('base64'); }));
        return { ...row, src };
      });
      errors.push(...await page.evaluate(async items => {
        const failed = [];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        for (const { url, src, width, height } of items) {
          try {
            const img = new Image();
            img.src = src;
            await img.decode();
            if (img.naturalWidth !== width || img.naturalHeight !== height) throw new Error('dimensions');
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0);
            const pixels = ctx.getImageData(0, 0, width, height).data;
            const colors = new Set();
            for (let i = 0; i < pixels.length && colors.size < 16; i += 4) {
              if (pixels[i + 3] > 32) colors.add((pixels[i] << 16) + (pixels[i + 1] << 8) + pixels[i + 2]);
            }
            if (colors.size < 16) throw new Error('empty or flat');
          } catch (e) { failed.push([url, e.message]); }
        }
        return failed;
      }, group));
    }
    assert.deepEqual(errors, []);
    console.log('Chromium', browser.version(), 'decoded', uniqueRows.length, 'unique files');
  } finally {
    await browser.close();
  }
}

// Use the same installed-client reader as build-archive.cjs. Never connect to the game.
async function extractBanners() {
  const src = process.env.WB_ARCHIVE_SOURCE || repo;
  const { client, SRC } = require(path.join(src, 'design-plans/loot-history/build-archive.cjs'));
  const archive = read(history, 'archive');
  const journal = read(history, 'JournalInstance');
  const source = await client();
  assert.equal(source.build.Version, archive.build);
  const BLP = require(path.join(SRC, 'casc/blp.js'));
  const ids = unique(archive.instances.map(zone => journal.find(r => r.ID === zone.id).ButtonFileDataID));
  fs.mkdirSync(extracted, { recursive: true });
  for (const id of ids) {
    assert(Number.isInteger(id) && id > 0);
    const file = path.join(extracted, id + '.png');
    const image = new BLP(await source.getFile(id, false, true, false));
    const png = image.toPNG().raw;
    assert.deepEqual(inspect(png, false), [256, 128]);
    if (!fs.existsSync(file)) fs.writeFileSync(file, png, { flag: 'wx' });
    else assert.equal(sha256(fs.readFileSync(file)), sha256(png), String(id));
  }
}


async function compareClientTextures() {
  const { manifest } = openArtPack();
  const src = process.env.WB_ARCHIVE_SOURCE || repo;
  const { client, SRC } = require(path.join(src, 'design-plans/loot-history/build-archive.cjs'));
  const source = await client();
  assert.equal(source.build.Version, manifest.build);
  const BLP = require(path.join(SRC, 'casc/blp.js'));
  const requests = new Map();
  for (const row of manifest.files) {
    const match = /\/(\d+)\.(?:png|jpg)$/.exec(row.url);
    if (!match || row.url.includes('loot-currency')) continue;
    const id = Number(match[1]);
    if (requests.has(id)) assert.equal(requests.get(id), row.sha256, String(id));
    requests.set(id, row.sha256);
  }
  const differences = [];
  for (const [id, expected] of requests) {
    try {
      const png = new BLP(await source.getFile(id, false, true, false)).toPNG().raw;
      if (sha256(png) !== expected) differences.push([id, 'different']);
    } catch {
      differences.push([id, 'unavailable']);
    }
  }
  console.log('Checked', requests.size, 'textures. Mismatches', differences.length);
  assert.deepEqual(differences, []);
}

module.exports = { openArtPack };
if (require.main === module) {
  (async () => {
    if (process.argv.includes('--extract-banners')) await extractBanners();
    verify(inventory(process.argv.includes('--build')));
    if (process.argv.includes('--check-images')) await decodeImages();
    if (process.argv.includes('--check-client')) await compareClientTextures();
  })().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
