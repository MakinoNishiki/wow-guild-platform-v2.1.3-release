// Fail closed on a wrong colour, missing binding or changed shop outfit.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { base, out } = require('./build-models.cjs');
const read = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const sha = buf => createHash('sha256').update(buf).digest('hex');

function motion(dir, id) {
  const buf = gunzipSync(fs.readFileSync(path.join(dir,'wardrobe/motion',id+'.bin')));
  const end = 4 + buf.readUInt32LE(0);
  const { parts, ...rig } = JSON.parse(buf.toString('utf8', 4, end));
  assert.equal((buf.length-end)%18, 0);
  return { parts, rig, weights:buf.subarray(end) };
}

// Test motion.js's actual position/normal lookup against compact GLB data.
// Checking only pose zero would miss vertices that silently follow the head.
function verifyMesh(file, points, keys) {
  const glb = fs.readFileSync(file);
  assert.equal(glb.toString('ascii',0,4), 'glTF');
  assert.equal(glb.readUInt32LE(8), glb.length);
  const end = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8',20,end)), data = glb.subarray(end+8);
  const primitives = doc.meshes.flatMap(m => m.primitives);
  assert(primitives.length && doc.images.every(image => image.bufferView != null));
  if (!points) return 0;
  assert.equal(points.length, primitives.length);
  function start(id) {
    const a = doc.accessors[id], view = doc.bufferViews[a.bufferView];
    assert(!view.byteStride && a.componentType === 5126 && a.type === 'VEC3');
    return (view.byteOffset||0)+(a.byteOffset||0);
  }
  let vertices = 0;
  for (const [i, {attributes:a}] of primitives.entries()) {
    if (points[i] != null) continue;
    const pos = start(a.POSITION), normal = start(a.NORMAL);
    for (let v = 0; v < doc.accessors[a.POSITION].count; v++) {
      let low = 2166136261, high = 0;
      for (let k = 0; k < 6; k++) {
        const word = data.readUInt32LE((k<3?pos:normal) + v*12 + k%3*4);
        low = Math.imul(low^word, 16777619);
        high = Math.imul(high+word, 0x9e3779b1);
        high ^= high>>>15;
      }
      assert(keys.has((low>>>0)+(high&65535)*4294967296), 'Unbound vertex '+file+' '+v);
      vertices++;
    }
  }
  return vertices;
}

async function verify() {
  const rows = read(out,'variants.json'), index = read(out,'wardrobe/index.json');
  const old = read(base,'wardrobe/index.json'), fx = read(out,'wardrobe/effects/index.json');
  const gameJS = fs.readFileSync(path.join(__dirname,'../req229-dressing-room/game.js'));
  const game = await import('data:text/javascript;base64,'+gameJS.toString('base64'));
  game.setHandSources(fx.hands,index.items);
  const catalog = require('./catalog.json');
  assert.equal(catalog.build,index.build);
  assert.equal(rows.length,24);
  assert.equal(index.characters.length,52);
  assert.deepEqual(index.offers.slice(0,old.offers.length),old.offers);
  for (const [k,v] of Object.entries(old.items)) assert.deepEqual(index.items[k],v);
  const posters = new Set(), meshes = new Set();
  let vertices = 0, supported = 0;
  for (const r of rows) {
    const key = r.itemId, slot = index.items[key]?.slot || '主手';
    assert.equal(key,1000000+r.source);
    const source = catalog.items.find(i => i.id === r.original);
    const variant = source.variants.find(v => v.source === r.source);
    assert.equal(variant.modifier,r.modifier);
    assert.equal(variant.display,r.displayId);
    assert.equal(source.name+' · '+variant.difficulty,r.name);
    const item = index.items[key] || fx.hands.find(h => h.id === key);
    assert.equal(item.source,r.source);
    const slots = { [slot]:key };
    assert.deepEqual(game.importGame(game.exportGame(slots).code), { slots, warnings:[] });
    const jpg = fs.readFileSync(path.join(out,'models',key+'.jpg'));
    assert(jpg.length>5000 && jpg.readUInt16BE(0)===0xffd8);
    posters.add(sha(jpg));
    if (slot === '主手') {
      const file = path.join(out,'models',key+'.glb');
      verifyMesh(file);
      meshes.add(sha(fs.readFileSync(file)));
    } else {
      const offer = index.offers.find(o => o.id === key);
      assert.deepEqual(offer.items,[key]);
      assert.deepEqual(offer.bodies,item.bodies);
    }
  }
  assert.equal(posters.size,24);
  assert.equal(meshes.size,8);
  for (const ch of index.characters) {
    const prev = old.characters.find(c => c.id === ch.id);
    for (const [k,v] of Object.entries(prev.equipment)) assert.deepEqual(ch.equipment[k],v);
    const custom = read(base,'wardrobe/assets/custom/'+ch.id+'.json');
    const { parts, rig, weights } = motion(out,ch.id), original = motion(base,ch.id);
    assert.deepEqual(rig,original.rig);
    assert(weights.subarray(-original.weights.length).equals(original.weights));
    for (const [k,v] of Object.entries(original.parts)) assert.deepEqual(parts[k],v);
    const keys = new Set();
    for (let i=0; i<weights.length; i+=18) {
      keys.add(weights.readUInt32LE(i)+weights.readUInt16LE(i+16)*4294967296);
    }
    for (const r of rows) {
      const { itemId:k, part } = r;
      if (!index.items[k]) {
        assert(rig.points[1] && rig.clips.grip);
        supported++;
        continue;
      }
      const eq = ch.equipment[k], valid = !ch.hiddenSlots.includes(part);
      assert.equal(!!eq,valid);
      assert.equal(index.items[k].bodies.includes(ch.id),valid);
      if (!valid) continue;
      assert(eq.mesh || eq.layers.length);
      if (eq.mesh) {
        const points = parts[k];
        assert(points.length && points.every(p => p==null || rig.points[p]));
        vertices += verifyMesh(path.join(out,'wardrobe/assets',eq.mesh),points,keys);
      }
      for (const geo of eq.shapes) {
        for (const c of [ch,custom]) assert(c.sections.some(s => s.geo === geo));
      }
      for (const layer of eq.layers) {
        const buf = fs.readFileSync(path.join(out,'wardrobe/assets',layer.file));
        assert.equal(buf.toString('ascii',8,12),'WEBP');
        assert.equal(buf.readUInt32LE(4)+8,buf.length);
      }
      supported++;
    }
  }
  assert.equal(supported,1240);
  console.log({ supported, vertices, bodies:index.characters.length, posters:posters.size,
    handModels:meshes.size, gameCodes:rows.length });
}
verify().catch(err => { console.error(err); process.exitCode=1; });
