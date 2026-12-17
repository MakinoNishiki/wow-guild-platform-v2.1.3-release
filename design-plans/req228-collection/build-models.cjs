// Offline REQ-228 preview. Only writes a local overlay. See model-notes.md.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { gzipSync, gunzipSync } = require('node:zlib');
const { openLocal, SRC, BUILD } = require('../req231-trading-post/check-client.cjs');
const { tableReader, groupFiles } = require('../req231-trading-post/scan-appearances.cjs');
const { scan, resolve } = require('../req229-dressing-room/clothes.cjs');
const { createAttacher } = require('../req229-dressing-room/attach.cjs');
const { bindings } = require('../req229-dressing-room/motion-export.cjs');
const { compact, packStaticGroups, texture } = require('../req229-dressing-room/mesh.cjs');
const { outsideCheckout } = require('../../lib/trading-post/release.cjs');
const catalog = require('./catalog.json');

const preview = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview');
const base = process.env.REQ228_BASE || path.join(preview, 'req231-expansion', 'candidate-4inhfv');
const out = path.join(preview, 'req228', BUILD);
const wardrobe = path.join(out, 'wardrobe');
const assets = path.join(wardrobe, 'assets');
const cache = path.join(out, 'cache');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data));
const entries = catalog.items.flatMap(item => item.variants.filter(v => v.source).map(v => ({item,v})));

function guard(dir) {
  const absolute = fs.realpathSync.native(dir);
  outsideCheckout(path.resolve(__dirname,'../..'), absolute);
  assert(!absolute.toLowerCase().startsWith(fs.realpathSync.native(base).toLowerCase()+path.sep));
  assert.notEqual(absolute.toLowerCase(),fs.realpathSync.native(base).toLowerCase());
}

// The same item may point to multiple models or textures. Preserve the source
// ID for game codes. The wardrobe's synthetic key is only used by the preview.
async function variants(source) {
  const db = tableReader(source);
  const items = await db('Item'), mods = await db('ItemModifiedAppearance');
  const looks = await db('ItemAppearance'), displays = await db('ItemDisplayInfo');
  const rows = [];
  assert.equal(catalog.build, BUILD);
  assert.equal(entries.length, 24);
  for (const {item,v} of entries) {
    const mod = mods.getRow(v.source);
    const original = mod.ItemID, modifier = mod.ItemAppearanceModifierID;
    assert.equal(original,item.id);
    assert.equal(modifier,v.modifier);
    assert.equal(mod.ItemAppearanceID,v.appearance);
    const { InventoryType: inv, SheatheType: sheath } = items.getRow(original);
    const displayId = looks.getRow(mod.ItemAppearanceID).ItemDisplayInfoID;
    assert.equal(displayId,v.display);
    const display = displays.getRow(displayId);
    const part = [13,17].includes(inv) ? item.type : item.slot;
    const models = [];
    for (const [slot, modelResourceId] of display.modelResources.entries()) {
      if (modelResourceId) models.push({ slot, modelResourceId, materialResourceId: display.modelMaterials[slot] });
    }
    rows.push({ itemId:1000000+mod.ID, source:mod.ID, original, modifier, displayId,
      part, name:item.name+' · '+v.difficulty, inv, sheath, models });
  }
  rows.sort((a,b) => a.source-b.source);
  assert.equal(new Set(rows.map(r => r.source)).size, rows.length);
  const components = rows.flatMap(r => r.models);
  const meshes = groupFiles(await db('ModelFileData'), new Set(components.map(c => c.modelResourceId)));
  const maps = groupFiles(await db('TextureFileData'), new Set(components.map(c => c.materialResourceId)), true);
  for (const c of components) {
    c.modelIds = meshes.get(c.modelResourceId) || [];
    c.textureIds = maps.get(c.materialResourceId) || [];
    assert(c.modelIds.length && c.textureIds.length === 1);
  }
  return rows;
}

async function hand(source, row) {
  const { models, itemId:id, name, part:type, inv, sheath } = row;
  assert.equal(models.length, 1);
  const [{ modelIds, textureIds }] = models;
  assert.equal(modelIds.length, 1);
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const model = new M2(await source.getFile(modelIds[0], false, true, false));
  await model.load();
  const skin = await model.getSkin(0), draws = [];
  for (const unit of skin.textureUnits) {
    const sub = skin.subMeshes[unit.skinSectionIndex];
    const blend = model.materials[unit.materialIndex].blendingMode;
    if (blend > 1 || !sub.triangleCount) continue; // No additive or particle passes.
    assert.equal(sub.submeshID, 0);
    assert.equal(model.textureTypes[model.textureCombos[unit.textureComboIndex]], 2);
    const indices = skin.triangles.slice(sub.triangleStart, sub.triangleStart + sub.triangleCount)
      .map(n => skin.indices[n]);
    assert(indices.length === sub.triangleCount && indices.length % 3 === 0);
    draws.push({ id:textureIds[0], blend, indices });
  }
  assert(draws.length);
  const mesh = compact({ vertices:model.vertices, normals:model.normals, uv:model.uv, parts:draws });
  const bytes = await packStaticGroups(source, [mesh], cache);
  fs.writeFileSync(path.join(out, 'models', id+'.glb'), bytes);
  return { id, name, type, inv, sheath, source:row.source };
}

async function dress(source, rows, index) {
  const { body, modelFor } = require('../../scripts/req231-wardrobe-bodies.cjs');
  const clothes = await scan({ source, rows });
  const attach = await createAttacher(source, { clothes, scan:{ build:BUILD, rows } });
  for (const { itemId:id, name, part:slot, source, inv:inventory } of rows) {
    const { layer } = clothes.items[id];
    assert(Number.isSafeInteger(layer));
    index.items[id] = { id, name, slot, source, inventory, layer, bodies:[] };
  }
  for (const character of index.characters) {
    const { id, raceId, sex } = character;
    const ch = modelFor(id), { model, bones, load } = await body(source, ch);
    const layout = clothes.layouts[ch.layoutId];
    const raw = gunzipSync(fs.readFileSync(path.join(base,'wardrobe/motion',id+'.bin')));
    const offset = 4 + raw.readUInt32LE(0), meta = JSON.parse(raw.toString('utf8', 4, offset));
    assert(meta.id === id && meta.bones.length === bones.length && meta.version === 2);
    const skin = bindings(bones), used = new Map();
    const visible = new Set(character.sections.map(s => s.geo));
    for (const row of rows) {
      const { itemId, part } = row;
      if (character.hiddenSlots.includes(part)) continue;
      const args = { model, raceId, sex, itemId, modelFallback:ch.modelFallback };
      const groups = await attach(args);
      if (!groups.length && row.models.length) {
        console.warn('No matching model', id, itemId);
        continue;
      }
      const layers = [];
      for (const { fileId, section } of resolve(clothes, itemId, raceId, sex, ch.textureFallback?.raceId)) {
        const { x, y, w, h } = layout.sections[section];
        layers.push({ file:await texture(source, fileId, assets),
          rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height] });
      }
      assert(groups.length || layers.length);
      let mesh = null;
      if (groups.length) {
        mesh = id+'-'+itemId+'.glb';
        fs.writeFileSync(path.join(assets, mesh), await packStaticGroups(source, groups.map(compact), cache));
        meta.parts[itemId] = groups.flatMap(g => {
          if (g.attachmentId == null) {
            if (!used.has(g.modelId)) used.set(g.modelId, new Set());
            for (const p of g.parts) for (const v of p.indices) used.get(g.modelId).add(v);
          } else assert(meta.points[g.attachmentId]);
          return g.parts.map(() => g.attachmentId);
        });
      }
      const shapes = clothes.items[itemId].geosets.filter(g => visible.has(g));
      character.equipment[itemId] = { layers, mesh, cape:null, shapes, hide:attach.hideGroups(args) };
      index.items[itemId].bodies.push(id);
    }
    // Preserve all original clips and bindings. Like the shop exporter, keep
    // old weights last to avoid changing existing looks on coordinate ties.
    for (const [modelId, vertices] of used) skin.add(await load(modelId), null, vertices);
    const header = Buffer.alloc(4), data = Buffer.from(JSON.stringify(meta));
    header.writeUInt32LE(data.length);
    const packed = gzipSync(Buffer.concat([header, data, skin.pack(), raw.subarray(offset)]), {level:3});
    fs.writeFileSync(path.join(wardrobe, 'motion', id+'.bin'), packed);
    console.log('Body',id,rows.filter(r => character.equipment[r.itemId]).length);
  }
  for (const { itemId:id, name } of rows) {
    const { bodies } = index.items[id];
    assert(bodies.includes('1-0'));
    index.offers.push({ id, name, items:[id], bodies });
  }
}

async function build() {
  assert.equal(BUILD, '12.1.7.71423');
  const index = read(path.join(base,'wardrobe/index.json'));
  const effects = read(path.join(base,'wardrobe/effects/index.json'));
  assert(index.build === BUILD && index.characters.length === 52 && effects.build === BUILD);
  const source = await openLocal(), rows = await variants(source);
  if (process.argv.includes('--check')) {
    assert.deepEqual(read(path.join(out,'variants.json')), rows);
    return console.log('Client and preview match', BUILD, rows.length);
  }
  for (const dir of [cache, assets, path.join(wardrobe,'effects'), path.join(wardrobe,'motion'), path.join(out,'models')]) {
    fs.mkdirSync(dir, {recursive:true});
    guard(dir);
  }
  for (const r of rows) {
    assert(!index.items[r.itemId] && !index.offers.some(o => o.id === r.itemId));
    assert(!effects.hands.some(h => h.id === r.itemId || h.source === r.source));
    if ([13,17].includes(r.inv)) effects.hands.push(await hand(source, r));
  }
  write(path.join(wardrobe,'effects/index.json'), effects);
  console.log('Hands ready');
  await dress(source, rows.filter(r => ![13,17].includes(r.inv)), index);
  write(path.join(wardrobe,'index.json'), index);
  write(path.join(out,'variants.json'), rows);
  for (const r of rows) console.log(r.itemId, r.name, index.items[r.itemId]?.bodies.length ?? 'hand');
}
module.exports = { base, out, guard };
if (require.main === module) build().catch(err => { console.error(err); process.exitCode = 1; });
