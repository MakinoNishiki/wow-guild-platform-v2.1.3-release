'use strict';
// Only decode the local, build-pinned layer layouts used by the illusion viewer.
const assert = require('node:assert/strict');

function constant(track) {
  assert(track.interpolation === 0 && track.timestamps.length === 1 && track.timestamps[0][0] === 0);
  assert(track.values[0].length === 1);
  return track.values[0][0];
}

async function readMesh(m) {
  const skin = await m.getSkin(0);
  assert(skin.textureUnits.length === 1 && skin.subMeshes.length === 1);
  const unit = skin.textureUnits[0], section = skin.subMeshes[unit.skinSectionIndex];
  assert(section.triangleStart === 0 && section.triangleCount === skin.triangles.length);
  const indices = Array.from(skin.triangles, t => skin.indices[t]);
  const count = m.vertices.length / 3;
  assert(count <= 164 && indices.length % 3 === 0 && indices.every(i => Number.isInteger(i) && i >= 0 && i < count));
  assert(m.normals.length === 3 * count && m.uv.length === 2 * count);
  assert([m.vertices, m.normals, m.uv].every(a => a.every(Number.isFinite)));

  // These skins have one full-weight bone per vertex. Group rigid triangles
  // by joint so the skull jaws can move independently without CPU skinning.
  assert(m.boneWeights.every((w, i) => w === (i % 4 === 0 ? 255 : 0)));
  const parts = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const tri = indices.slice(i, i + 3);
    const bone = m.boneIndices[tri[0] * 4];
    assert(m.bones[bone] && tri.every(v => m.boneIndices[v * 4] === bone));
    if (!parts.has(bone)) parts.set(bone, []);
    parts.get(bone).push(...tri);
  }
  const { color, alpha } = m.colors[unit.colorIndex];
  const weight = m.textureWeights[m.transparencyLookup[unit.textureWeightComboIndex]];
  // All six layers run continuously. Any zero at the exact animation end
  // belongs to the closing key, before wrapping to timestamp zero.
  assert(alpha.interpolation === 0 && alpha.timestamps[0][0] === 0 && alpha.values[0][0] === 32767);
  assert(alpha.values[0].length === 1 || (alpha.values[0].length === 2 &&
    alpha.timestamps[0][1] === m.animations[0].duration && alpha.values[0][1] === 0));
  const material = m.materials[unit.materialIndex];
  const first = m.textures[m.textureCombos[unit.textureComboIndex]];
  const out = {
    positions: m.vertices, normals: m.normals, uv: m.uv,
    parts: Array.from(parts, ([bone, indices]) => ({ bone, indices })),
    texture: first.fileDataID, wrap: first.flags,
    color: constant(color), opacity: constant(weight) / 32767,
    unlit: !!(material.flags & 1), blend: material.blendingMode
  };
  assert(out.texture && out.color.every(Number.isFinite) && out.opacity > 0 && out.opacity <= 1);
  const transform = unit.textureTransformComboIndex;
  if (out.blend === 0) {
    assert(unit.shaderID === 0 && unit.textureCount === 1 && out.opacity === 1);
    assert(m.textureTransformsLookup[transform] === 65535);
    return out;
  }
  // Life-stealing uses two UV sets, one looping translation and Mod_Mod2x.
  assert(out.blend === 4 && unit.shaderID === 0x4014 && unit.textureCount === 2);
  const anim = m.textureTransforms[m.textureTransformsLookup[transform]];
  const { timestamps, values, globalSeq, interpolation } = anim.translation;
  assert(m.textureTransformsLookup[transform + 1] === 65535);
  assert(!anim.rotation.values.length && !anim.scaling.values.length && interpolation === 1);
  assert(timestamps[0].length === 2 && timestamps[0][0] === 0 && timestamps[0][1] === m.globalLoops[globalSeq]);
  assert(timestamps[0][1] > 0 && values[0].flat().every(Number.isFinite));
  const second = m.textures[m.textureCombos[unit.textureComboIndex + 1]];
  assert(second.fileDataID && second.flags === 0 && m.uv2.length === m.uv.length && m.uv2.every(Number.isFinite));
  out.uv2 = m.uv2;
  out.texture2 = second.fileDataID;
  // The loader already flipped V on both UV sets.
  out.scroll = { duration: timestamps[0][1] / 1000, keys: values[0].map(([u, v]) => [u, -v]) };
  return out;
}

// Newer enchantments use multiple sections, independent animated UVs, and
// spherical / cylindrical billboards. Keep the old simple layers unchanged.
function uvAnimation(m, combo) {
  const index = m.textureTransformsLookup[combo];
  if (index === 65535) return null;
  const tr = m.textureTransforms[index];
  const [x,y,z,w] = tr.rotation.values[0]?.[0] || [0,0,0,1];
  assert(!x && !y && Number.isFinite(z) && Number.isFinite(w) &&
    tr.rotation.values.every(row => row.every(([a,b,c,d]) => !a && !b && c === z && d === w)),
    'Unsupported texture rotation');
  function track(t) {
    const values = t.values[0], times = t.timestamps[0];
    if (!values?.length) return;
    const ms = t.globalSeq === 65535 ? m.animations[0].duration : m.globalLoops[t.globalSeq];
    assert(t.interpolation <= 1 && values.length <= 800 && times.length === values.length);
    assert(ms > 0 && times[0] === 0 && times.at(-1) <= ms && values.flat().every(Number.isFinite));
    const keys = values.map(([x,y], i) => [times[i] / 1000, x, y]);
    // Many M2 scales have hundreds of identical samples.
    if (keys.every(([,x,y]) => x === keys[0][1] && y === keys[0][2])) keys.length = 1;
    assert(keys.length === 1 || t.interpolation === 1);
    return { period: ms / 1000, keys };
  }
  return { translation: track(tr.translation), scale: track(tr.scaling), angle: 2 * Math.atan2(z,w) };
}

function readSections(m, skin) {
  const count = m.vertices.length / 3;
  assert(count <= 4320 && skin.textureUnits.length <= 6 && m.boneWeights.length === 4 * count);
  assert(m.boneWeights.every((w,i) => w === (i % 4 ? 0 : 255)));
  const sections = [];
  for (const unit of skin.textureUnits) {
    const section = skin.subMeshes[unit.skinSectionIndex];
    const material = m.materials[unit.materialIndex];
    const weight = m.textureWeights[m.transparencyLookup[unit.textureWeightComboIndex]];
    const tint = m.colors[unit.colorIndex];
    assert(tint || unit.colorIndex === 65535);
    // Some models include an unused zero-opacity quad, or keys belonging
    // only to the closing sequence. Export only the looping idle state.
    const alpha = tint?.alpha.values[0]?.length ? constant(tint.alpha) / 32767 : 1;
    const opacity = constant(weight) / 32767 * alpha;
    assert(opacity >= 0 && opacity <= 1);
    if (!opacity) continue;
    const color = tint ? constant(tint.color) : [1,1,1];
    const shader = unit.shaderID, blend = material.blendingMode;
    assert([1,2,4,7].includes(blend) && color.every(Number.isFinite));
    assert(unit.textureCount === 1 ? [0x10,0x8022].includes(shader) :
      unit.textureCount === 2 && [0x4011,0x4014,0x4016,0x8021].includes(shader));
    const maps = Array.from({length: unit.textureCount}, (_,i) =>
      m.textures[m.textureCombos[unit.textureComboIndex + i]]);
    assert(maps.every(t => t.fileDataID > 0));
    const out = {
      shader, blend, color, opacity, texture: maps[0].fileDataID, texture2: maps[1]?.fileDataID,
      wrap: maps[0].flags, wrap2: maps[1]?.flags, doubleSided: !!(material.flags & 4),
      transforms: maps.map((_,i) => uvAnimation(m, unit.textureTransformComboIndex + i))
    };
    // Copy only referenced vertices. The skin can reuse non-contiguous
    // indices across its submeshes, including a separate UV mask channel.
    const local = new Map(), parts = new Map();
    const {triangleStart: start, triangleCount: length} = section;
    assert(length > 0 && length % 3 === 0 && start + length <= skin.triangles.length);
    for (let j = start; j < start + length; j += 3) {
      const indices = Array.from(skin.triangles.slice(j, j + 3), t => skin.indices[t]);
      const bone = m.boneIndices[indices[0] * 4];
      assert(m.bones[bone] && indices.every(i => i < count && m.boneIndices[i * 4] === bone));
      if (!parts.has(bone)) {
        const {flags, pivot} = m.bones[bone];
        const facing = flags & 0x78;
        assert([0,8,16].includes(facing) && pivot.every(Number.isFinite));
        parts.set(bone, {bone, indices:[], facing, pivot});
      }
      for (const i of indices) {
        if (!local.has(i)) local.set(i, local.size);
        parts.get(bone).indices.push(local.get(i));
      }
    }
    function vertices(data, size) {
      assert(data.length === count * size);
      const array = [];
      for (const i of local.keys()) for (let j = 0; j < size; j++) {
        const v = data[i * size + j];
        assert(Number.isFinite(v));
        array.push(Math.round(v * 1e6) / 1e6);
      }
      return array;
    }
    out.positions = vertices(m.vertices, 3);
    out.normals = vertices(m.normals, 3);
    out.uv = vertices(m.uv, 2);
    if (maps[1]) out.uv2 = vertices(m.uv2, 2);
    out.parts = [...parts.values()];
    sections.push(out);
  }
  return sections;
}

function readRibbon(m, b, i, gear=false) {
  const u16 = p => b.readUInt16LE(p), u32 = p => b.readUInt32LE(p);
  const f32 = p => {
    const value = b.readFloatLE(p);
    assert(Number.isFinite(value));
    return value;
  };
  const p = u32(292) + 176 * i, duration = m.animations[0].duration;
  assert(p + 176 <= b.length && duration > 0 && u16(p + 6) === 0);
  const nMaps = u32(p + 20);
  assert(([1,3].includes(nMaps)||gear&&nMaps===2) && u32(p + 28) === 1 && u16(p + 128) === 1 && u16(p + 130) === 1);
  const maps = Array.from({length:nMaps}, (_,j) => m.textures[u16(u32(p + 24) + j * 2)]);
  const texture = maps[0].fileDataID;
  const material = m.materials[u16(u32(p + 32))];
  assert(maps.every(t => t.fileDataID > 0) && [2,4,7].includes(material.blendingMode));
  // M2Track offsets are relative to MD20. Absent idle keys use the asset's
  // default full opacity / enabled state, not the closing animation.
  function track(offset, get, fallback) {
    const q = p + offset;
    const seq = u16(q + 2), period = seq === 65535 ? duration : m.globalLoops[seq];
    if(fallback!==undefined&&!u32(q+4)&&!u32(q+12))return fallback;
    assert(period > 0 && u16(q) <= 1 && u32(q + 4) && u32(q + 4) === u32(q + 12));
    const times = u32(q + 8), values = u32(q + 16);
    const n = u32(times);
    assert(n === u32(values) && n <= 41);
    if (!n) {
      assert(fallback !== undefined);
      return fallback;
    }
    const keys = Array.from({length:n}, (_,k) =>
      [u32(u32(times + 4) + 4 * k) / 1000, get(u32(values + 4), k)]);
    assert(keys[0][0] === 0 && keys.at(-1)[0] <= period / 1000);
    if (n === 1 || (!u16(q) && n === 2 && keys[1][0] === period / 1000)) return keys[0][1];
    assert(u16(q) === 1 && keys.every(([,v]) => Number.isFinite(v)));
    return {period: period / 1000, keys};
  }
  const color = track(36, a => [f32(a), f32(a + 4), f32(a + 8)]);
  assert(track(132, u16) === 0 && track(152, (a,k) => b[a + k], 1) === 1);
  const alpha = track(56, (a,k) => u16(a + k * 2) / 32767, 1);
  const top = track(76, (a,k) => f32(a + k * 4)), bottom = track(96, (a,k) => f32(a + k * 4));
  const out = {
    texture, bone: u16(p + 4), position: [f32(p + 8), f32(p + 16), -f32(p + 12)],
    color, opacity: alpha.keys ? 1 : alpha,
    above: top.keys ? top.keys[0][1] : top, below: bottom.keys ? bottom.keys[0][1] : bottom,
    edgesPerSecond: f32(p + 116),
    lifetime: f32(p + 120), duration: duration / 1000
  };
  if (nMaps === 3) {
    out.texture2 = maps[1].fileDataID;
    out.texture3 = maps[2].fileDataID;
    out.transforms = maps.map((_,j) => uvAnimation(m, b[p + 175] + j));
    out.blend = material.blendingMode;
    out.gravity = f32(p + 124);
    if (alpha.keys) out.alpha = alpha;
    if (top.keys) out.top = top;
    if (bottom.keys) out.bottom = bottom;
  } else if(gear){
    // A duplicate reference on the same strip isn't a second ribbon.
    assert(maps.every(t=>t.fileDataID===texture));
    out.gravity=f32(p+124);out.blend=material.blendingMode;
    if(alpha.keys)out.alpha=alpha;
    if(top.keys)out.top=top;
    if(bottom.keys)out.bottom=bottom;
  } else assert(material.blendingMode === 4 && f32(p + 124) === 0);
  assert(m.bones[out.bone] && out.opacity > 0 && out.opacity <= 1 && out.above > 0 && out.below > 0);
  assert(out.edgesPerSecond > 0 && out.lifetime > 0 && out.edgesPerSecond * out.lifetime <= 64);
  return out;
}

async function readGeometry({ m, b }) {
  const ribbons = b.readUInt32LE(288);
  assert(ribbons <= 10, 'Unexpected illusion ribbon count');
  let meshes = [];
  if (m.vertices.length) {
    const skin = await m.getSkin(0);
    const simple = skin.textureUnits.length === 1 && [0,4].includes(m.materials[skin.textureUnits[0].materialIndex].blendingMode);
    meshes = simple ? [await readMesh(m)] : readSections(m, skin);
  }
  return { meshes, ribbons: Array.from({length:ribbons}, (_,i) => readRibbon(m, b, i)) };
}

module.exports = { readGeometry, readRibbon };
