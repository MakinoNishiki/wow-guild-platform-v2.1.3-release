// REQ-229. Only bake the local eye pose into the static character mesh.
'use strict';
const { SRC } = require('../req231-trading-post/check-client.cjs');

// M2Loader and SKELLoader both return X,Z,-Y. Rotate about the eye's own
// pivot, then translate. The rest of the skeleton stays in bind space.
function eyeOffset(bone, stand) {
  const translation = bone.translation.values[stand]?.[0];
  const rotation = bone.rotation.values[stand]?.[0];
  const scale = bone.scale.values[stand]?.[0];
  if (!translation && !rotation && !scale) return null;
  const [px, py, pz] = bone.pivot;
  const [dx, dy, dz] = translation || [0, 0, 0];
  const [sx, sy, sz] = scale || [1, 1, 1];
  const quaternion = rotation || [0, 0, 0, 1];
  const length = Math.hypot(...quaternion);
  if (!length) throw Error('Invalid eye rotation for bone ' + bone.boneID);
  const [a, b, c, w] = quaternion.map(n => n / length);
  return (x, y, z) => {
    const u = (x - px) * sx, v = (y - py) * sy, t = (z - pz) * sz;
    // q * vector * inverse(q), using two cross products.
    const i = 2 * (b * t - c * v), j = 2 * (c * u - a * t), k = 2 * (a * v - b * u);
    return [
      px + dx + u + w * i + b * k - c * j - x,
      py + dy + v + w * j + c * i - a * k - y,
      pz + dz + t + w * k + a * j - b * i - z
    ];
  };
}

async function applyFace(source, model, ch) {
  // Some models (e.g. trolls) embed their bones. Use the model's own SKEL
  // when present, including allied races' overrides of the Stand pose.
  let rig = model;
  if (model.skeletonFileID) {
    const SKEL = require(SRC + '/3D/loaders/SKELLoader.js');
    rig = new SKEL(await source.getFile(model.skeletonFileID, false, true, false));
    await rig.load();
  }
  const stand = rig.animations.findIndex(a => a.id === 0 && a.variationIndex === 0);
  if (stand < 0) return 0;
  const offsets = [];
  for (const [index, bone] of rig.bones.entries()) {
    // Eyes 285–286, upper and lower lids 287–290, directly under head 6.
    if (bone.boneID < 285 || bone.boneID > 290 || rig.bones[bone.parentBone]?.boneID !== 6) continue;
    offsets[index] = eyeOffset(bone, stand);
  }
  const { vertices, boneIndices, boneWeights } = model;
  let affected = 0;
  for (let v = 0, n = 0; v < vertices.length; v += 3, n += 4) {
    const x = vertices[v], y = vertices[v + 1], z = vertices[v + 2];
    // Weight displacements from the original point, retaining the unmodified
    // contribution from the head and every other non-eye influence.
    for (let j = n; j < n + 4; j++) {
      const offset = offsets[boneIndices[j]];
      if (!offset || !boneWeights[j]) continue;
      const [dx, dy, dz] = offset(x, y, z);
      const weight = boneWeights[j] / 255;
      vertices[v] += dx * weight;
      vertices[v + 1] += dy * weight;
      vertices[v + 2] += dz * weight;
    }
    if (x === vertices[v] && y === vertices[v + 1] && z === vertices[v + 2]) continue;
    if (![vertices[v], vertices[v + 1], vertices[v + 2]].every(Number.isFinite))
      throw Error('Invalid eye vertex for model ' + ch.modelId);
    affected++;
  }
  return affected;
}

module.exports = { applyFace };
