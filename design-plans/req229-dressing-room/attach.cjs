// REQ-229. Read only the active retail client's static bind pose.
// No model/texture files or player data are copied into the worktree.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BUILD, SRC } = require('../req231-trading-post/check-client.cjs');
const { folder } = require('../req231-trading-post/models.cjs');
const { target } = require('./clothes.cjs');

// Signed octets matter: an unpaired component has PositionIndex -1.
// https://github.com/wowdev/WoWDBDefs/blob/master/definitions/ComponentModelFileData.dbd
async function readVariants(source) {
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const { Int8, NonInlineID } = require(path.join(SRC, 'db/FieldType.js'));
  const manifest = require('../../scripts/decor/out/room-data/manifest.json');
  const name = 'ComponentModelFileData';
  const file = 'DBFilesClient/' + name + '.db2';
  const id = manifest.find(t => t.tableName === name).db2FileDataID;
  const table = new WDC(file);
  table.loadSchema = async hash => {
    assert.equal(hash.toUpperCase(), 'AD90D87A', 'Check layout of ' + name);
    table.idField = 'ID';
    table.schema.set('ID', NonInlineID);
    for (const field of ['sex', 'classId', 'raceId', 'side']) table.schema.set(field, Int8);
  };
  // openLocal deliberately has no general listfile. Restore the caller's resolver.
  const previous = source.getVirtualFileByName;
  source.getVirtualFileByName = (key, ...args) => key === file
    ? source.getFile(id, true, true, false)
    : previous.call(source, key, ...args);
  try {
    await table.parse();
    return table;
  } finally {
    source.getVirtualFileByName = previous;
  }
}

// ModelType 0 = rigid accessory relative to an attachment. ModelType 1 =
// character-specific mesh already authored in the same bind space as the body.
const anchors = { '头部': [11], '肩部': [6, 5], '腰部': [53], '背部': [12] };

function variantFor(ids, variants, raceId, sex, side, fallback) {
  const candidates = ids.map(id => variants.getRow(id));
  // Generic belt buckles have only one file, with no component row.
  if (ids.length === 1 && !candidates[0]) return ids[0];
  // Only the client's explicit clothing compatibility mapping can supply a
  // shared outfit variant. The body and its attachment points never change.
  const pairs=[{raceId,sex}];
  if(fallback?.raceId) pairs.push(fallback);
  pairs.push({raceId:0,sex});
  for (const {raceId:race,sex:body} of pairs) {
    for (const gender of [body, 2]) {
      const matches = candidates.filter(v => v && v.raceId === race && v.sex === gender &&
        v.classId === 0 && (v.side === side || v.side === -1));
      assert(matches.length < 2, 'Ambiguous equipment model for ' + ids[0]);
      if (matches.length) return matches[0].ID;
    }
  }
  return null; // Never silently borrow the first race's geometry.
}

// These inspected model families use the second replaceable texture for the
// base draw. Scope the replacement to the verified region of the model. In
// particular 85098 also contains a face covering with a different material.
function usesSecondaryTexture(modelResourceId, geoset) {
  return (modelResourceId === 77967 && geoset === 2701) ||
    (modelResourceId === 81894 && geoset === 0) ||
    (modelResourceId === 85098 && [1101, 501, 2001].includes(geoset));
}

function meshParts(model, skin, allowed, component, embedded=false) {
  const textureId = component.textureIds[0];
  const parts = [], geosets = new Set();
  for (const [i, sub] of skin.subMeshes.entries()) {
    if (!sub.triangleCount || !allowed.has(sub.submeshID)) continue;
    for (const draw of skin.textureUnits) {
      if (draw.skinSectionIndex !== i) continue;
      const slot = model.textureCombos[draw.textureComboIndex];
      const type = model.textureTypes[slot];
      const secondary = type === 3 && usesSecondaryTexture(component.modelResourceId, sub.submeshID);
      const id = type === 2 || secondary ? textureId : type === 0 ? model.textures[slot].fileDataID : null;
      const blend = model.materials[draw.materialIndex].blendingMode;
      if (!id || blend > 1) continue; // static preview, no particle or glow layers
      const indices = skin.triangles.slice(sub.triangleStart, sub.triangleStart + sub.triangleCount)
        .map(n => skin.indices[n]);
      assert(indices.length === sub.triangleCount && indices.length % 3 === 0 &&
        indices.every(n => Number.isInteger(n) && n >= 0 && n * 3 < model.vertices.length),
      'Invalid equipment indices');
      parts.push({ id, blend, indices });
      geosets.add(sub.submeshID);
      break;
    }
  }
  assert(embedded ? parts.length : parts.some(p => p.id === textureId),
    'Missing equipment texture variant ' + textureId);
  return { parts, geosets: [...geosets] };
}

async function createAttacher(source, options = {}) {
  const scan = options.scan || JSON.parse(fs.readFileSync(path.join(folder, 'appearances.json'), 'utf8'));
  const clothes = options.clothes || JSON.parse(fs.readFileSync(target, 'utf8'));
  assert(BUILD === '12.1.7.71423' && scan.build === BUILD &&
    (options.scan ? Array.isArray(scan.rows) : scan.month === '2026-12'),
    'Check client version and re-run scan-appearances.cjs --write');
  assert.equal(clothes.build, BUILD, 'Re-run clothes.cjs');
  const variants = await readVariants(source);
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const SKEL = require(path.join(SRC, '3D/loaders/SKELLoader.js'));
  const items = new Map(scan.rows.filter(r => clothes.items[r.itemId]?.slot).map(r => [r.itemId, r]));
  const skeletons = new WeakMap();

  async function offsetFor(body, id) {
    let point = body.getAttachmentById(id);
    if (!point && body.skeletonFileID) {
      if (!skeletons.has(body)) {
        const skel = new SKEL(await source.getFile(body.skeletonFileID, false, true, false));
        await skel.load();
        skeletons.set(body, skel);
      }
      point = skeletons.get(body).getAttachmentById(id);
    }
    if (!point) return null;
    assert(point.id === id && point.position.every(Number.isFinite), 'Bad attachment ' + id);
    // SKA1 stores raw XYZ; M2Loader already converts mesh vertices to X,Z,-Y.
    // In bind pose the bone matrix is identity. Do not add the pivot twice.
    const [x, y, z] = point.position;
    return [x, z, -y];
  }

  async function attach({ model: body, raceId, sex, itemId, modelFallback, sections }) {
    const row = items.get(itemId);
    if (!row?.models.length) return [];
    const display = clothes.items[itemId];
    assert(display.displayId === row.displayId && display.modelTypes, 'Re-run clothes.cjs for ' + itemId);
    const groups = [];
    for (const c of row.models) {
      const { slot } = c;
      const embedded = options.embedded && c.materialResourceId===0 && c.textureIds.length===0;
      if (!embedded) assert.equal(c.textureIds.length, 1, 'Check item display ' + itemId);
      const modelId = variantFor(c.modelIds, variants, raceId, sex, row.part === '肩部' ? slot : -1, modelFallback);
      if (!modelId) return [];
      // DBItemModels compacts non-empty resource slots for a single rigid
      // backpack. Its material still comes from the original display slot.
      const backpack = options.singleBack && row.part==='背部' && row.models.length===1 &&
        slot===1 && display.modelTypes[0]===-1 && display.modelTypes[1]===4;
      const type = backpack ? 0 : display.modelTypes[slot];
      assert(type === 0 || type === 1, 'Unsupported equipment model type ' + type);
      const attachmentId = type === 0 ? anchors[row.part]?.[backpack ? 0 : slot] : null;
      if (attachmentId === undefined) return [];
      const delta = type === 0 ? await offsetFor(body, attachmentId) : null;
      if (type === 0 && !delta) return [];
      const model = new M2(await source.getFile(modelId, false, true, false));
      await model.load();
      const skin = await model.getSkin(0);
      // Both colours of this buckle have only an additive effect at 0. The
      // declared belt section is the rigid base, still attached at point 53.
      const belt = type === 0 && row.part === '腰部' && c.modelResourceId === 77751 &&
        display.attachmentGeosets.includes(1801);
      const standard = type === 0 ? [belt ? 1801 : 0] : display.attachmentGeosets;
      const allowed = sections ? sections({row,display,skin,type,standard}) : standard;
      if (allowed===null) continue; // Explicitly covered by other pieces of a verified set.
      if (embedded) {
        // A standalone diffuse is trustworthy only when all visible base draws
        // reference the embedded files directly. Never substitute a variant.
        for (const draw of skin.textureUnits) {
          const mesh = skin.subMeshes[draw.skinSectionIndex];
          if (!mesh.triangleCount || !allowed.includes(mesh.submeshID) ||
              model.materials[draw.materialIndex].blendingMode > 1) continue;
          const index = model.textureCombos[draw.textureComboIndex];
          assert(model.textureTypes[index]===0 && model.textures[index].fileDataID,'Missing direct texture');
        }
      }
      groups.push({
        modelId, itemId, attachmentId,
        vertices: delta ? model.vertices.map((v, i) => v + delta[i % 3]) : model.vertices,
        normals: model.normals, uv: model.uv,
        ...meshParts(model, skin, new Set(allowed), c, embedded)
      });
    }
    return groups;
  }

  // Each group G hides G*100+1 ... G*100+99. Always preserve body section 0.
  attach.hideGroups = ({ itemId, raceId, sex }) => {
    const vis = clothes.items[itemId]?.helmetVis?.[sex];
    return [...(clothes.helmetRules[vis]?.[raceId] || [])];
  };
  return attach;
}

module.exports = { createAttacher, readVariants, variantFor, anchors };
