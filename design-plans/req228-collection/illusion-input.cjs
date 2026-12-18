'use strict';
// Loopback preview worker only. Never write assets or accept caller-supplied IDs, paths or build selectors.
const path = require('node:path');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const OUT = path.resolve(__dirname, '../../scripts/decor/out');
const SRC = path.join(OUT, 'wow.export-main/src/js');
const BUILD = '12.1.7.71535';
// CN retail build verified against ItemDisplayInfo 5188 and these four ItemVisuals.
// [magic, decoded bytes, MD20 size, emitter count, emitter offset] or BLP dimensions,
// then the archive checksum from the local zhCN root/encoding lookup.
const files = new Map([
  [148420, ['MD21', 5076, 5040, 0, '2252a74ba22906f8193744a6ff19031d']],
  [491426, ['SKIN', 1040, '3f03f3b6733f4b677ab1a498b674ea10']],
  [166011, ['MD21', 2080, 2048, 1, 704, '3697783153ec517474481e7e34ab4b45']],
  [166030, ['MD21', 2144, 2112, 1, 704, '4ce683ad3202f8696efc2a0c9fd985a4']],
  [166006, ['MD21', 3972, 3936, 2, 864, 'c2eb83a526bbd2f5f49034b1edd2db66']],
  [166032, ['MD21', 2080, 2048, 1, 704, '596ba7442084ff27c028bdbfb6056493']],
  [148421, ['BLP2', 6652, 128, 64, 'd14a47d539886d025e7a85e6851f0fcd']],
  [145515, ['BLP2', 2564, 32, 32, '1b505c2f13a38771b01f4423568b49ec']],
  [166487, ['BLP2', 23036, 256, 128, '7f1177fab56f7ccaa714a8df834dd83a']]
]);
const visuals = [
  [4, 25, 166011], [5, 126, 166030], [6, 155, 166006], [13, 103, 166032]
];

// The host runs this adapter in a disposable worker. Block cache writes, telemetry,
// key downloads, missing-file CDN fallback and the desktop application's UI.
async function openLocal() {
  const stub = (relative, exports) => {
    const filename = path.join(SRC, relative);
    require.cache[filename] = { id: filename, filename, loaded: true, exports, paths: [], children: [] };
  };
  global.nw = { __dirname: SRC, App: { dataPath: OUT, manifest: { version: '0.2.14-headless' } } };
  global.BUILD_RELEASE = true;
  const core = {
    events: new EventEmitter(),
    view: { config: { cacheExpiry: 0 }, cacheSize: 0, casc: null,
      $watch(name, cb, options) { if (options?.immediate) cb(0x40); } },
    async progressLoadingScreen() {}, showLoadingScreen() {}, hideLoadingScreen() {},
    setToast() {}, create_busy_lock: () => ({})
  };
  stub('core.js', core);
  stub('casc/listfile.js', { getByID() {}, getByFilename() {}, getByIDOrUnknown: (id, ext) => id + ext, formatUnknownFile: (id, ext) => id + ext });
  stub('mmap.js', { create_virtual_file() { throw new Error('mmap_not_available'); }, release_virtual_files() {} });
  const Cache = class { async init() {} async getFile() { return null; } async storeFile() {} };
  stub('casc/build-cache.js', Cache);
  stub('log.js', {write() {}, timeLog() {}, timeEnd() {}});
  stub('casc/tact-keys.js', { getKey: () => undefined, load: async () => {} });
  const generics = require(path.join(SRC, 'generics.js'));
  generics.downloadFile = async () => { throw Error('offline only'); };
  const Local = require(path.join(SRC, 'casc/casc-source-local.js'));
  const source = new Local('C:/Azeroth/World of Warcraft');
  await source.init();
  source.build = source.builds.find(b => b.Product === 'wow' && b.Branch === 'cn' && b.Active === '1');
  if (!source.build) throw new Error('active_CN_retail_build_missing');
  source.cache = new Cache();
  source.initializeRemoteCASC = async () => { throw new Error('remote_fallback_disabled'); };
  assert.equal(source.build.Version, BUILD, 'Client build changed. Recheck the weapon, visuals and emitter layouts.');
  // Encoding keys are content hashes, pinned to the exact CN build. This avoids
  // loading millions of unrelated entries from the retail root and encoding tables.
  assert.equal(source.build.BuildKey, '619e2f0e4220770aee062be424af83bc', 'Unexpected client manifest');
  const prefixes = new Set([...files.values()].map(shape => shape.at(-1).slice(0, 18)));
  class PreviewIndexes extends Map {
    set(hash, entry) { return prefixes.has(hash) ? super.set(hash, entry) : this; }
  }
  source.localIndexes = new PreviewIndexes();
  await source.loadIndexes();
  const { BLTEReader } = require(path.join(SRC, 'casc/blte-reader.js'));
  source.getFile = async id => {
    const shape = files.get(id);
    assert(shape, 'Unexpected preview file ID');
    const hash = shape.at(-1);
    const file = new BLTEReader(await source.getDataFile(hash), hash, false);
    assert.equal(file.raw.length, shape[1], 'Client file size changed: ' + id);
    file.processAllBlocks();
    assert.equal(file.raw.toString('ascii', 0, 4), shape[0], 'Client header changed: ' + id);
    return file;
  };
  core.view.casc = source;
  return source;
}

async function model(source, id) {
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const file = await source.getFile(id);
  const [, , size, count, offset] = files.get(id);
  const b = file.raw.subarray(8, 8 + size);
  assert.equal(file.raw.readUInt32LE(4), size, 'Unexpected MD21 chunk size');
  assert.equal(b.toString('ascii', 0, 4), 'MD20');
  assert.equal(b.readUInt32LE(4), 272, 'Unexpected M2 layout');
  assert.equal(b.readUInt32LE(296), count, 'Unexpected emitter count');
  if (count) assert.equal(b.readUInt32LE(300), offset, 'Unexpected emitter table');
  const m = new M2(file);
  await m.load();
  assert(m.md21Ofs === 8 && m.version === 272 && m.animations.length === 1);
  return { m, b, count, offset };
}

async function readBlade(source) {
  const { m } = await model(source, 148420);
  assert.equal(m.skins[0].fileDataID, 491426);
  const skin = await m.getSkin(0);
  const { vertices: positions, normals, uv } = m;
  assert(positions.length === 183 && normals.length === 183 && uv.length === 122);
  assert([positions, normals, uv].every(a => a.every(Number.isFinite)));
  assert(m.textureTypes[0] === 2 && m.materials[0].blendingMode === 0);
  const indices = Array.from(skin.triangles, t => skin.indices[t]);
  assert(indices.length === 204 && indices.every(i => Number.isInteger(i) && i >= 0 && i < 61));
  // M2Loader already converts vertices, normals and UV. Attachments remain in game space.
  const attachments = m.attachments.map(({ id, bone, position: [x, y, z] }, i) => {
    const position = [x, z, -y];
    const joint = m.bones[bone];
    assert(id === i && bone === i + 1 && joint.parentBone === -1 && !joint.rotation.values.length);
    assert(position.every((v, j) => Math.abs(v - joint.pivot[j]) < 0.00001));
    const scale = joint.scale.values[0][0];
    assert(scale.length === 3 && scale.every(value => value === scale[0] && value > 0 && value < 2));
    return { id, bone, position, scale: scale[0] };
  });
  assert.equal(attachments.length, 5);
  return { id: 2801, name: '汉娜之刃', displayId: 5188, modelId: 148420, texture: 148421,
    positions, normals, uv, indices, attachments };
}

const emitterFields = {
  speed: 52, variation: 72, verticalRange: 92, horizontalRange: 112, gravity: 132,
  lifetime: 152, rate: 176, length: 200, width: 220, spread: 240
};

// MD20-relative offsets, 492 bytes per emitter in this build. Ordinary animation
// tracks have a sequence table. Particle-lifetime tracks have direct 16-bit times.
function emitter({ m, b, offset }, i) {
  const start = offset + 492 * i;
  assert(start + 492 <= b.length, 'Truncated particle record');
  const u32 = p => b.readUInt32LE(p);
  const u16 = p => b.readUInt16LE(p);
  const f32 = p => {
    const v = b.readFloatLE(p);
    assert(Number.isFinite(v), 'Invalid particle float');
    return v;
  };
  const fraction = p => b.readInt16LE(p) / 32767;
  const duration = m.animations[0].duration / 1000;
  const texture = m.textures[u16(start + 22)].fileDataID;
  const rows = u16(start + 48), cols = u16(start + 50);
  assert(duration > 0 && duration <= 10);
  assert((texture === 145515 && rows === 1 && cols === 1) ||
    (texture === 166487 && rows === 2 && cols === 4), 'Unverified particle atlas');
  const out = {
    flags: u32(start + 4), position: [f32(start + 8), f32(start + 16), -f32(start + 12)],
    bone: u16(start + 20), texture, blend: b[start + 40], kind: b[start + 41],
    rows, cols, duration, baseSpin: f32(start + 376), spinSpeed: f32(start + 384)
  };
  assert(out.blend === 4 && [1, 2].includes(out.kind) && m.bones[out.bone]);
  assert(f32(start + 380) === 0 && f32(start + 388) === 0, 'Unexpected spin variation');
  // These emitters sit at their pivots. Only the parent rotates the local
  // vertical emission axis. The lightning sprite has no parent at all.
  const joint = m.bones[out.bone];
  assert(!joint.rotation.values.length && [-1, 0].includes(joint.parentBone));
  const parent = m.bones[joint.parentBone];
  if (parent) {
    assert(parent.parentBone === -1 && parent.rotation.values[0].length === 1);
    assert(parent.pivot.every((v, j) => Math.abs(v - out.position[j]) < 0.00001));
  }
  const rotation = parent ? parent.rotation.values[0][0] : [0, 0, 0, 1];
  const norm = Math.hypot(...rotation);
  assert(Math.abs(norm - 1) < 0.001);
  out.orientation = rotation.map(v => v / norm);
  for (const [key, field] of Object.entries(emitterFields)) {
    const p = start + field;
    assert(u32(p + 4) === 1 && u32(p + 12) === 1, 'Unexpected sequence count');
    const times = u32(p + 8), values = u32(p + 16);
    const n = u32(times);
    assert(n === u32(values) && n >= 1 && n <= (key === 'rate' ? 49 : 1), 'Unexpected track: ' + key);
    const track = Array.from({ length: n }, (_, k) =>
      [u32(u32(times + 4) + 4 * k) / 1000, f32(u32(values + 4) + 4 * k)]);
    assert(track.every(([t], k) => t <= duration && (!k || t >= track[k - 1][0])));
    if (key === 'rate') {
      out.rateTrack = track;
      out.rate = Math.max(...track.map(([, rate]) => rate));
    } else out[key] = track[0][1];
  }
  function profile(field, components, stride, read) {
    const p = start + field;
    const n = u32(p), times = u32(p + 4), values = u32(p + 12);
    assert(n === u32(p + 8) && n <= 4, 'Unexpected particle curve length');
    const points = Array.from({ length: n }, (_, k) => [
      fraction(times + 2 * k),
      ...Array.from({ length: components }, (_, j) => read(values + (k * components + j) * stride))
    ]);
    assert(points.every(([t], k) => t >= 0 && t <= 1 && (!k || t >= points[k - 1][0])));
    return points;
  }
  out.colors = profile(260, 3, 4, p => Math.min(1, f32(p) / 255));
  out.alphas = profile(276, 1, 2, fraction);
  out.scales = profile(292, 2, 4, f32);
  out.frames = profile(316, 1, 2, u16);
  assert([out.colors, out.alphas, out.scales].every(a => a.length === 3));
  assert(out.frames.every(([, index]) => index < rows * cols));
  assert(out.lifetime > 0 && out.lifetime <= 1 && out.rate > 0 && out.rate <= 10);
  return out;
}

async function textureURL(source, id) {
  const BLP = require(path.join(SRC, 'casc/blp.js'));
  const image = new BLP(await source.getFile(id));
  const [, , width, height] = files.get(id);
  assert(image.width === width && image.height === height, 'Unexpected BLP dimensions');
  const data = image.toPNG().raw;
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a');
  return 'data:image/png;base64,' + data.toString('base64');
}

async function loadIllusions() {
  const catalog = require('./illusions.json');
  const source = await openLocal();
  const weapon = await readBlade(source);
  const textures = {}, illusions = [];
  for (const [id, visualId, modelId] of visuals) {
    const entry = catalog.illusions.find(row => row.id === id);
    assert(entry && entry.visualId === visualId && entry.models.length === 1 &&
      entry.models[0] === modelId && !entry.kits.length, 'Catalog mapping changed: ' + id);
    const data = await model(source, modelId);
    const emitters = Array.from({ length: data.count }, (_, i) => emitter(data, i));
    illusions.push({ id, name: entry.name, visualId, modelId, emitters });
  }
  const ids = new Set([weapon.texture, ...illusions.flatMap(row => row.emitters.map(e => e.texture))]);
  for (const id of ids) textures[id] = await textureURL(source, id);
  return { build: BUILD, weapon, textures, illusions };
}
module.exports = { loadIllusions };
