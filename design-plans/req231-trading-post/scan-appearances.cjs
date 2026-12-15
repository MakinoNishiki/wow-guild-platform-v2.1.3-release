// REQ-231. Run: node design-plans/req231-trading-post/scan-appearances.cjs
// Optional --game-dir <WoW> as in check-client.cjs. Default JSON on stdout.
// --write stores metadata under the existing local preview cache only.
// Read-only offline probe. No exports, account files, downloads or uploads.
// A component is not a complete outfit. Probe the first model per component
// for an isolated preview, retaining all variants without assuming race or sex.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { openLocal, SRC, BUILD } = require('./check-client.cjs');
const catalog = require('./data/2026-12.json');
const dbDir = path.resolve(__dirname, '../../scripts/decor/out/room-data');

// Build-specific WDC5 field positions, checked against the local table headers
// and wow.export db/caches/DB{ItemModels,ModelFileData,TextureFileData}.
// Only the unsigned ID and array columns named below enter the results.
// Stop if a layout changes, even when a later client passes openLocal.
const layout = {
  ItemDisplayInfo: {
    hash: '9F3AB8A9', id: -1, count: 16,
    columns: { 10: 'modelResources', 11: 'modelMaterials', 13: 'geoset', 14: 'attachment' },
    arrays: { 10: 2, 11: 2, 12: 2, 13: 6, 14: 6, 15: 2 }
  },
  ModelFileData: {
    hash: '2AE4E788', id: 1, count: 5, columns: { 4: 'resource' }
  },
  TextureFileData: {
    hash: 'BD7C74C2', id: 0, count: 3, columns: { 1: 'usage', 2: 'resource' }
  }
};

function tableReader(source) {
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const types = require(path.join(SRC, 'db/FieldType.js'));
  const BufferWrapper = require(path.join(SRC, 'buffer.js'));
  const files = new Map(require(path.join(dbDir, 'manifest.json')).map(t => [t.tableName, t.db2FileDataID]));
  source.getVirtualFileByName = name => {
    const fid = files.get(path.basename(name, '.db2'));
    assert(fid, 'Missing local DB2 ID ' + name);
    return source.getFile(fid, true, true, false);
  };
  source.cache.getFile = async name => {
    assert(['Item.dbd', 'ItemModifiedAppearance.dbd', 'ItemAppearance.dbd'].includes(name), 'Unexpected definition ' + name);
    return new BufferWrapper(fs.readFileSync(path.join(dbDir, name)));
  };
  return async name => {
    const table = new WDC('DBFilesClient/' + name + '.db2');
    const spec = layout[name];
    if (spec) {
      table.loadSchema = async hash => {
        assert.equal(hash.toUpperCase(), spec.hash, 'Unexpected layout for ' + name);
        table.idField = 'ID';
        if (spec.id < 0) table.schema.set('ID', types.NonInlineID);
        for (let i = 0; i < spec.count; i++) {
          const label = spec.id === i ? 'ID' : spec.columns[i] || 'unused' + i;
          const len = spec.arrays?.[i];
          table.schema.set(label, len ? [types.UInt32, len] : types.UInt32);
        }
      };
    }
    await table.parse();
    return table;
  };
}

function monthlyProducts() {
  const products = [...catalog.rewards, ...catalog.items];
  const inputs = products.flatMap(product => [
    { itemId: product.id, parentId: null, name: product.name, part: product.type },
    ...(product.pieces || []).map(p => ({ itemId: p.itemId, parentId: product.id, name: p.name, part: p.slot }))
  ]);
  assert.equal(catalog.month, '2026-12');
  assert.equal(catalog.items.length, 37);
  assert.equal(catalog.rewards.length, 1);
  assert.equal(inputs.length, 69, 'Expected 31 set pieces');
  return inputs;
}

function groupFiles(table, wanted, texture = false) {
  const index = new Map();
  for (const row of table.getAllRows().values()) {
    if (!wanted.has(row.resource) || (texture && row.usage !== 0)) continue;
    if (!index.has(row.resource)) index.set(row.resource, []);
    index.get(row.resource).push(row.ID);
  }
  return index;
}

async function resolveDisplays(read, rows) {
  const wanted = new Set(rows.map(r => r.itemId));
  const mods = await read('ItemModifiedAppearance');
  const looks = await read('ItemAppearance');
  const displays = await read('ItemDisplayInfo');
  const defaultLooks = new Map();
  for (const mod of mods.getAllRows().values()) {
    if (!wanted.has(mod.ItemID) || mod.ItemAppearanceModifierID !== 0) continue;
    const prior = defaultLooks.get(mod.ItemID);
    assert(!prior || prior === mod.ItemAppearanceID, 'Ambiguous default appearance for ' + mod.ItemID);
    defaultLooks.set(mod.ItemID, mod.ItemAppearanceID);
  }
  const components = [];
  for (const row of rows) {
    row.appearanceId = defaultLooks.get(row.itemId) || null;
    row.displayId = row.appearanceId ? looks.getRow(row.appearanceId)?.ItemDisplayInfoID || null : null;
    row.models = [];
    if (!row.displayId) {
      row.status = row.appearanceId ? 'missing-display-link' : 'no-default-item-appearance';
      continue;
    }
    const display = displays.getRow(row.displayId);
    if (!display) {
      row.status = 'missing-display-row';
      continue;
    }
    // The two six-value group columns are inferred for this layout. Confirm
    // visibility against the SKIN submesh IDs before rendering a component.
    row.geosetGroup = display.geoset;
    row.attachmentGeosetGroup = display.attachment;
    // Keep the original slot index. Some belts only use slot 1.
    for (const [slot, modelResourceId] of display.modelResources.entries()) {
      if (!modelResourceId) continue;
      const component = { slot, modelResourceId, materialResourceId: display.modelMaterials[slot] };
      row.models.push(component);
      components.push(component);
    }
    row.status = row.models.length ? 'component' : 'no-standalone-model';
  }
  return components;
}

async function sampleGeometry(source, modelId) {
  const result = { modelId, skinIds: [], hasSkin: false, types: [], txid: [], geosetIds: [], draws: [] };
  if (!modelId) return { ...result, issue: 'missing-model' };
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  try {
    const model = new M2(await source.getFile(modelId, false, true, false));
    await model.load();
    result.skinIds = [...model.getSkinList(), ...(model.lodSkins || [])].map(s => s.fileDataID);
    result.types = model.textureTypes;
    result.txid = model.textures.map(t => t.fileDataID);
    if (!result.skinIds[0]) return { ...result, issue: 'missing-skin' };
    const skin = await model.getSkin(0);
    result.geosetIds = skin.subMeshes.map(s => s.submeshID);
    result.draws = skin.textureUnits.map(unit => {
      const section = unit.skinSectionIndex;
      const textureSlot = model.textureCombos[unit.textureComboIndex];
      return {
        section, geosetId: result.geosetIds[section], layer: unit.materialLayer,
        blend: model.materials[unit.materialIndex].blendingMode,
        textureSlot, type: result.types[textureSlot], textureCount: unit.textureCount,
        indexCount: skin.subMeshes[section].triangleCount
      };
    });
    result.hasSkin = skin.triangles.length > 0 && result.geosetIds.length > 0;
  } catch {
    result.issue = result.skinIds.length ? 'skin-read-failed' : 'model-read-failed';
  }
  return result;
}

// The same collection geometry may represent different garments (e.g.
// a skirt and belt). Follow wow.export modules/tab_characters.js slot mapping
// for this sample. An unnumbered standalone mesh uses submesh ID 0.
function sectionsFor(row, model) {
  const groups = {
    '头部': [27, 21], '肩部': [26], '胸部': [8, 10, 13, 22, 28],
    '腰部': [18], '腿部': [11, 9, 13], '脚部': [5, 20], '手部': [4, 23], '背部': [15]
  };
  const allowed = new Set([0]);
  for (const [i, group] of (groups[row.part] || []).entries()) {
    allowed.add(group * 100 + 1 + row.attachmentGeosetGroup[i]);
  }
  return model.geosetIds.flatMap((id, i) => allowed.has(id) ? [i] : []);
}

async function scan() {
  assert.equal(BUILD, '12.1.7.71423');
  const source = await openLocal();
  const read = tableReader(source);
  const rows = monthlyProducts();
  const components = await resolveDisplays(read, rows);
  const models = groupFiles(await read('ModelFileData'), new Set(components.map(c => c.modelResourceId)));
  const textures = groupFiles(await read('TextureFileData'), new Set(components.map(c => c.materialResourceId)), true);
  const inspected = new Map();
  for (const c of components) {
    c.modelIds = models.get(c.modelResourceId) || [];
    c.variantCount = c.modelIds.length;
    c.textureIds = textures.get(c.materialResourceId) || [];
    const id = c.modelIds[0] || null;
    if (!inspected.has(id)) inspected.set(id, await sampleGeometry(source, id));
    Object.assign(c, inspected.get(id));
  }
  for (const row of rows) {
    for (const model of row.models) model.previewSections = sectionsFor(row, model);
  }
  return { build: BUILD, month: catalog.month, rows };
}

function output(snapshot) {
  const payload = JSON.stringify(snapshot);
  if (!process.argv.includes('--write')) return console.log(payload);
  const { folder } = require('./models.cjs');
  const file = path.join(folder, 'appearances.json');
  fs.mkdirSync(folder, { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, payload, {flag: 'wx'});
  fs.renameSync(tmp, file);
  console.log(file);
}

module.exports = { scan, tableReader, resolveDisplays, groupFiles, sampleGeometry, sectionsFor };
if (require.main === module) scan().then(output).catch(error => {
  console.error('商栈外观复核失败', error.message);
  process.exitCode = 1;
});
