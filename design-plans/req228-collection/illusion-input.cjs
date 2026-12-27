'use strict';
// Loopback preview worker only. Never write assets or accept caller-supplied IDs, paths or build selectors.
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const OUT = path.resolve(__dirname, '../../scripts/decor/out');
const SRC = path.join(OUT, 'wow.export-main/src/js');
// zhCN retail. See audit-illusion-sources.cjs for how to check a new build.
// Files are keyed by fileDataID, never by a request parameter or user path.
const { build: BUILD, buildKey, files: manifest, visuals } = require('./illusion-sources.json');
const composite = require('./illusion-composite.json');
assert.equal(composite.build, BUILD);
const files = new Map(Object.entries({...manifest,...composite.files}).map(([key, shape]) => [Number(key), shape]));

// The host runs this adapter in a disposable worker. Block cache writes, telemetry,
// key downloads, missing-file CDN fallback and the desktop application's UI.
async function client() {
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
  assert.equal(source.build.BuildKey, buildKey, 'Unexpected client manifest');
  core.view.casc = source;
  return source;
}

// Only the separate offline audit needs the full DB2/root lookup.
async function auditClient() {
  const source = await client();
  source.buildConfig = await source.getConfigFileWithRemoteFallback(source.build.BuildKey);
  source.cdnConfig = {};
  await loadCurrentIndexes(source);
  await source.loadEncoding();
  await source.loadRoot();
  return source;
}

// Battle.net can leave several generations of each index bucket after a patch.
// The reader keeps the first offset per key, so loading an older journal first
// may point at an unrelated record even when the requested build is unchanged.
async function loadCurrentIndexes(source) {
  const latest = new Map();
  for (const entry of await fs.readdir(source.storageDir, {withFileTypes: true})) {
    const match = /^([0-9a-f]{2})([0-9a-f]{8})\.idx$/i.exec(entry.name);
    if (!entry.isFile() || !match) continue;
    const bucket = parseInt(match[1],16), generation = parseInt(match[2],16);
    if (!latest.has(bucket) || latest.get(bucket).generation < generation)
      latest.set(bucket, {generation, name: entry.name});
  }
  assert(latest.size, 'Local client indexes missing');
  for (const {name} of latest.values()) await source.parseIndex(path.join(source.storageDir,name));
}

async function openLocal() {
  const source = await client();
  const prefixes = new Set([...files.values()].map(shape => shape.at(-1).slice(0, 18)));
  class PreviewIndexes extends Map {
    set(hash, entry) { return prefixes.has(hash) ? super.set(hash, entry) : this; }
  }
  source.localIndexes = new PreviewIndexes();
  await loadCurrentIndexes(source);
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
  return source;
}

// EXP2 is optional even on MD20 version 274. Offsets in this companion chunk
// are relative to its payload, not to MD20. One record per emitter, in order.
// https://skarndev.github.io/wowlib/python/m2/records/ (M2ExtendedParticle)
function extendedParticles(raw, count) {
  let data;
  for (let at = 0; at < raw.length;) {
    assert(at + 8 <= raw.length, 'Truncated M2 chunk header');
    const next = at + 8 + raw.readUInt32LE(at + 4);
    assert(next <= raw.length, 'Truncated M2 chunk');
    if (raw.toString('ascii', at, at + 4) === 'EXP2') {
      assert(!data, 'Duplicate EXP2 chunk');
      data = raw.subarray(at + 8, next);
    }
    at = next;
  }
  if (!data) return;
  assert(data.length >= 8 && data.readUInt32LE(0) === count, 'EXP2 emitter count mismatch');
  const offset = data.readUInt32LE(4), end = offset + count * 28;
  assert(offset >= 8 && end <= data.length, 'Invalid EXP2 emitter table');
  const fraction = p => data.readInt16LE(p) / 32767;
  return Array.from({length: count}, (_, i) => {
    const p = offset + i * 28, extra = {};
    assert.equal(data.readFloatLE(p), 0, 'Unexpected EXP2 z-source');
    for (const [field, pos] of [['colorMult', 4], ['alphaMult', 8]]) {
      const value = data.readFloatLE(p + pos);
      assert(Number.isFinite(value) && value >= 0, 'Invalid EXP2 multiplier');
      if (value !== 1) extra[field] = value;
    }
    const n = data.readUInt32LE(p + 12), times = data.readUInt32LE(p + 16);
    const values = data.readUInt32LE(p + 24);
    assert(n === data.readUInt32LE(p + 20) && n <= 32, 'Invalid EXP2 cutoff length');
    if (n) {
      assert([times, values].every(start => start >= end && start + n * 2 <= data.length),
        'Invalid EXP2 cutoff offset');
      const keys = Array.from({length: n}, (_, k) => [fraction(times + 2 * k), fraction(values + 2 * k)]);
      assert(keys.every(([t, v], k) => t >= 0 && v >= 0 && (!k || t >= keys[k - 1][0])),
        'Invalid EXP2 cutoff curve');
      if (keys.some(([, v]) => v > 0)) extra.alphaCutoff = keys;
    }
    return extra;
  });
}

async function model(source, id) {
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const file = await source.getFile(id);
  file.processAllBlocks(); // Full-index audit reads lazily, unlike the pinned worker.
  const [, , size, count, offset] = files.get(id);
  const b = file.raw.subarray(8, 8 + size);
  assert.equal(file.raw.readUInt32LE(4), size, 'Unexpected MD21 chunk size');
  assert.equal(b.toString('ascii', 0, 4), 'MD20');
  assert([272,274].includes(b.readUInt32LE(4)), 'Unexpected M2 layout');
  assert.equal(b.readUInt32LE(296), count, 'Unexpected emitter count');
  if (count) assert.equal(b.readUInt32LE(300), offset, 'Unexpected emitter table');
  const m = new M2(file);
  await m.load();
  assert(m.md21Ofs === 8 && m.version === b.readUInt32LE(4) && [1,2,3].includes(m.animations.length));
  // This loader reads the global animation lengths as int16. M2 stores uint32.
  const cycles=b.readUInt32LE(20), address=b.readUInt32LE(24);
  assert(cycles<=256 && address+cycles*4<=b.length);
  m.globalLoops=Array.from({length:cycles},(_,i)=>b.readUInt32LE(address+4*i));
  return { m, b, count, offset, extended: count ? extendedParticles(file.raw, count) : undefined };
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

// MD20-relative offsets. These builds use 492 bytes per emitter. Read the
// looping idle sequence (0) only. Particle-lifetime times are signed fractions.
function emitter({ m, b, offset, extended }, i, gear=false) {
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
  const idle = gear ? m.animations.findIndex(a=>a.id===0) : 0;
  assert(idle>=0);
  const duration = m.animations[idle].duration / 1000;
  const packed = u16(start + 22), flags = u32(start + 4);
  const multi = (flags & 0x10000000) !== 0;
  const textures = (multi ? [packed & 31, (packed >> 5) & 31, (packed >> 10) & 31] : [packed])
    .map(index => m.textures[index].fileDataID);
  const rows = u16(start + 48), cols = u16(start + 50);
  assert(duration > 0 && duration <= (gear?300:17) && m.animations[idle].id === 0);
  assert(textures.every(t => gear ? Number.isSafeInteger(t) && t!==0 : files.get(t)?.[0] === 'BLP2'));
  assert([rows,cols].every(n=>[1,2,4,8].includes(n)));
  const out = {
    ...extended?.[i],
    flags, position: [f32(start + 8), f32(start + 16), -f32(start + 12)],
    bone: u16(start + 20), texture: textures[0], blend: b[start + 40], kind: b[start + 41],
    rows, cols, duration, scaleVariation: [f32(start + 308), f32(start + 312)],
    // M2Particle (MD20 base) twinkle speed, duty and size range. A full
    // duty cycle still applies the scale, even if min and max are equal.
    twinkle: [352, 356, 360, 364].map(field => f32(start + field)),
    drag: f32(start + 372),
    baseSpin: f32(start + 376), baseJitter: f32(start + 380),
    spinSpeed: f32(start + 384), spinJitter: f32(start + 388)
  };
  const [frequency, duty, minScale, maxScale] = out.twinkle;
  assert(frequency >= 0 && duty >= 0 && duty <= 1 && (minScale > 0 || (gear && minScale===0)) && maxScale > 0);
  if (multi) {
    // Two secondary layers, signed-magnitude 6.9 UV velocity and variation.
    out.masks = textures.slice(1);
    out.tile = [b[start + 44] / 32, b[start + 45] / 32];
    out.scroll = Array.from({length:8}, (_, j) => {
      const n = u16(start + 476 + j * 2);
      return (n & 0x8000 ? -1 : 1) * (n & 0x7fff) / 512;
    });
  }
  assert([2,4,7].includes(out.blend) && [1,2].includes(out.kind) && m.bones[out.bone]);
  for (const [key, field] of Object.entries({...emitterFields, enabled: 456})) {
    const p = start + field;
    if (key === 'enabled' && !u32(p + 4) && !u32(p + 12)) continue;
    assert([1,m.animations.length].includes(u32(p + 4)) && u32(p + 4) === u32(p + 12), 'Unexpected sequence count');
    const slot=u32(p+4)===1?0:idle;
    const times = u32(p + 8)+8*slot, values = u32(p + 16)+8*slot;
    const n = u32(times);
    if(key==='enabled'&&!n&&!u32(values))continue;
    if(gear && key==='rate'&&!n&&!u32(values) && u32(p+4)>1)throw Error('no-idle-rate');
    assert(n === u32(values) && n >= 1 && n <= (gear && ['rate','enabled','speed','lifetime'].includes(key) ? 8192 : key === 'rate' ? 384 : key === 'enabled' ? 5 : key==='gravity'?121:1), 'Unexpected track: ' + key);
    const seq=u16(p+2), period=seq===65535 ? duration : m.globalLoops[seq]/1000;
    assert(period>0&&period<=(gear?300:60));
    // Compressed gravity has signed X/Y direction bytes and a signed Z term.
    // Only vertical acceleration occurs in this set. Preserve the signed value
    // separately; the preview maps its magnitude to model units.
    if (key === 'gravity' && flags & 0x800000) {
      const pos = u32(values + 4);
      // In equipment models the first two bytes can encode a horizontal
      // component. Preserve the 3D vector, in the same X,Z,-Y basis as position.
      if(gear && Array.from({length:n},(_,j)=>u16(pos+4*j)).some(Boolean)){
        out.force=Array.from({length:n},(_,j)=>{
          const q=pos+4*j, x=b.readInt8(q)/128, y=b.readInt8(q+1)/128;
          const z=Math.sqrt(Math.max(0,1-x*x-y*y)), strength=b.readInt16LE(q+2)*.04238648;
          return [u32(u32(times+4)+4*j)/1000,x*Math.abs(strength),z*strength,-y*Math.abs(strength)];
        });
        out.gravity=0;out.gravityPeriod=period;
        continue;
      }
      const keys=Array.from({length:n},(_,j)=>{
        assert.equal(u16(pos+4*j),0,'Unexpected off-axis compressed gravity');
        return [u32(u32(times+4)+4*j)/1000,b.readInt16LE(pos+4*j+2)];
      });
      if(n>1) {out.gravityTrack=keys;out.gravityPeriod=period}
      out.gravityZ = b.readInt16LE(pos + 2);
      out.gravity = 0;
      continue;
    }
    const track = Array.from({ length: n }, (_, k) => [
      u32(u32(times + 4) + 4 * k) / 1000,
      key === 'enabled' ? b.readUInt8(u32(values + 4) + k) : f32(u32(values + 4) + 4 * k)
    ]);
    assert(track.every(([t], k) => t <= period && (!k || t >= track[k - 1][0])));
    if (gear && n>1 && (key==='speed'||key==='lifetime')) {
      out[key+'Track']=track;
      out[key+'Period']=period;
      out[key]=Math.max(...track.map(([,value])=>value));
    } else if (key === 'rate') {
      out.ratePeriod=period;
      out.rateTrack = track;
      out.rate = Math.max(...track.map(([, rate]) => rate));
    } else if (key === 'enabled') {
      out.enabledPeriod=period;
      assert(track.every(([,v]) => v === 0 || v === 1));
      out.enabled = track;
    } else out[key] = track[0][1];
  }
  function profile(field, components, stride, read) {
    const p = start + field;
    const n = u32(p), times = u32(p + 4), values = u32(p + 12);
    assert(n === u32(p + 8) && n <= 32, 'Unexpected particle curve length');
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
  assert([out.colors, out.alphas, out.scales].every(a => a.length >= 2));
  // A one-cell texture can carry a constant frame of 1 (恶魔暴君).
  if (rows * cols === 1) out.frames = [];
  // Some atlas curves span a second cycle. Wrap after interpolation.
  assert(out.frames.every(([, index]) => index < (gear?256:2) * rows * cols));
  // The bronze arc spans both centre lines of the 128px BLP. The empty
  // frame track uses this whole image, not a randomly cropped quadrant.
  if(out.texture===3937766 && !out.frames.length)out.rows=out.cols=1;
  assert(out.lifetime > 0 && out.lifetime <= (gear?60:3) && out.rate > 0 && out.rate <= (gear?500:150));
  return out;
}

function skeleton(m,gear=false) {
  const idle=gear?m.animations.findIndex(a=>a.id===0):0;
  assert(idle>=0);
  function track(t, dimensions) {
    const slot=t.values.length===1?0:idle;
    const values = t.values[slot];
    if (!values?.length) return;
    const times = t.timestamps[slot];
    assert(times.length === values.length && times.length <= (gear?8192:600) && t.interpolation <= 1);
    const keys = values.map((v, i) => {
      assert(v.length === dimensions && v.every(Number.isFinite));
      assert(!i || times[i] >= times[i - 1]);
      return [times[i] / 1000, ...v];
    });
    const period = t.globalSeq === 65535 ? m.animations[idle].duration : m.globalLoops[t.globalSeq];
    return {period: (period || times.at(-1) || m.animations[idle].duration) / 1000, keys};
  }
  return m.bones.map(({pivot, parentBone: parent, translation, rotation, scale}, i) => {
    assert(parent >= -1 && parent < i && pivot.every(Number.isFinite));
    return {pivot, parent, translation: track(translation,3), rotation: track(rotation,4),scale:track(scale,3)};
  });
}

async function textureURL(source, id, limit=Infinity) {
  const BLP = require(path.join(SRC, 'casc/blp.js'));
  const image = new BLP(await source.getFile(id));
  const [, , width, height] = files.get(id);
  assert(image.width === width && image.height === height, 'Unexpected BLP dimensions');
  // Select an existing client mip for large atlases, never rescale a screenshot.
  const level=Math.min(image.mapCount-1,Math.max(0,Math.ceil(Math.log2(Math.max(width,height)/limit))));
  const data = image.toPNG(15,level).raw;
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a');
  return 'data:image/png;base64,' + data.toString('base64');
}

// Attachment 7 describes one effect in weapon space. Negative X alone
// confuses a transverse rift around the grip with a long backward sheath.
function weaponOrigin(vertices,weapon){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
  for(let i=0;i<vertices.length;i++){
    const k=i%3;
    lo[k]=Math.min(lo[k],vertices[i]);
    hi[k]=Math.max(hi[k],vertices[i]);
  }
  if(lo[0]>=-.5)return {tip:false};
  if(hi[0]-lo[0]>Math.max(hi[1]-lo[1],hi[2]-lo[2]))return {tip:true};
  // On the audited 2801 mesh the lowest Y is the lower guard vertex.
  // The first of the five blade points sits slightly ahead of that guard.
  const xyz=weapon.positions;
  let lower=1;
  for(let i=4;i<xyz.length;i+=3)if(xyz[i]<xyz[lower])lower=i;
  const guardOffset=xyz[lower-1]-weapon.attachments[0].position[0];
  assert(weapon.id===2801&&guardOffset<0&&guardOffset>-.1);
  return {tip:false,guardOffset};
}

async function loadComposite(source, catalog, weapon) {
  const {kitFor}=require('./illusion-kits.cjs');
  const models=new Map(), pictures=new Map(), chunks={};
  const deferred=[];
  for(const [id,visualId,bindings] of composite.visuals) {
    const row=catalog.illusions.find(r=>r.id===id);
    assert(row&&!row.classMask&&row.visualId===visualId);
    const kit=kitFor(id);
    assert.equal(Boolean(kit),Boolean(row.kits.length));
    if(kit)assert(kit.visualId===visualId&&row.kits.includes(kit.kitId));
    const groups=new Map();
    for(const [attachment,modelId,kitId,scale] of bindings){
      assert.equal(kitId,kit?.kitId||0);
      const mid=modelId||kit?.modelId;
      if(!mid){assert(kit);continue}
      assert(row.models.includes(mid)&&scale>0&&scale<=2);
      if(!models.has(mid)){
        const data=await model(source,mid);
        const emitters=Array.from({length:data.count},(_,i)=>emitter(data,i));
        const geometry=await require('./illusion-geometry.cjs').readGeometry(data);
        const bones=skeleton(data.m);
        const origin=geometry.meshes.length?weaponOrigin(data.m.vertices,weapon):{tip:false};
        models.set(mid,{modelId:mid,emitters,bones,...geometry,origin});
      }
      const whole=attachment===7,key=mid+'-'+scale+'-'+whole;
      if(!groups.has(key)){
        const {origin,...model}=models.get(mid);
        groups.set(key,{...model,...(whole?origin:{tip:false}),anchors:[],scale,whole});
      }
      const part=groups.get(key);
      if(attachment===7)part.anchors.push(part.tip?4:0);
      else { assert(attachment>=1&&attachment<=5);part.anchors.push(attachment-1) }
    }
    const parts=[...groups.values()];
    const ids=new Set(kit?.textureIds);
    for(const part of parts)for(const layer of [...part.emitters,...part.meshes,...part.ribbons]){
      for(const tx of [layer.texture,layer.texture2,layer.texture3,...(layer.masks||[])])if(tx)ids.add(tx);
    }
    const textures={};
    for(const tx of ids){
      if(!pictures.has(tx))pictures.set(tx,await textureURL(source,tx,512));
      textures[tx]=pictures.get(tx);
    }
    const header={id,name:row.name,visualId,kitId:kit?.kitId||0,models:parts.map(p=>p.modelId)};
    const chunk={...header,build:BUILD,parts,kit,textures};
    // The same rounded values are served locally and by the release packer.
    chunks[id]=JSON.stringify(chunk,(_,v)=>typeof v==='number'&&!Number.isInteger(v)?+v.toFixed(7):v);
    deferred.push(header);
  }
  return {deferred,chunks};
}

async function loadIllusions() {
  const catalog = require('./illusions.json');
  const source = await openLocal();
  const weapon = await readBlade(source);
  const textures = {}, illusions = [];
  const ids = new Set([weapon.texture]);
  for (const [id, visualId, modelId, slots, links] of visuals) {
    const entry = catalog.illusions.find(row => row.id === id);
    assert(entry && entry.visualId === visualId && entry.models.length === 1 &&
      entry.models[0] === modelId && !entry.kits.length, 'Catalog mapping changed: ' + id);
    if (entry.classMask) continue;
    const data = await model(source, modelId);
    const emitters = Array.from({ length: data.count }, (_, i) => emitter(data, i));
    const bones = skeleton(data.m);
    // Modern links take precedence (e.g. 雪崩 has four). When the requested
    // special point 6 is absent, use the explicit legacy slot on this blade.
    const matching = links.map(n => n - 1).filter(n => slots.includes(n));
    const anchors = matching.length ? matching : slots;
    assert(anchors.length && anchors.every(k => weapon.attachments[k]?.id === k));
    const duration = data.m.animations[0].duration / 1000;
    const geometry = await require('./illusion-geometry.cjs').readGeometry(data);
    for (const texture of data.m.textures) ids.add(texture.fileDataID);
    illusions.push({ id, name: entry.name, visualId, modelId, anchors, duration, bones, emitters, ...geometry });
  }
  for (const id of ids) textures[id] = await textureURL(source, id);
  const {deferred,chunks}=await loadComposite(source,catalog,weapon);
  return {index:JSON.stringify({build:BUILD,weapon,textures,illusions,deferred}),chunks};
}
module.exports = { loadIllusions, openLocal, model, readBlade, auditClient, extendedParticles, emitter, skeleton };
