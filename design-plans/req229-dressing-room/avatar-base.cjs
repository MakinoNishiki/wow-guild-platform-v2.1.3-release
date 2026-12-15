// REQ-229. Build default character descriptors from the installed CN retail client.
// No account data, network or game directory writes. The local output is not a public asset.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { openLocal, BUILD, SRC } = require('../req231-trading-post/check-client.cjs');
const { readTables } = require('./base-db.cjs');

const defaultRaces = [1, 2, 10];
// Additional geometry probes are separate from the preview roster. Faction
// aliases share the same body. Mechagnomes use their own mechanical limb groups.
const extraRaces = [3, 4, 5, 6, 7, 8, 9, 11, 22, 24, 27, 28, 29, 30, 31, 32, 34, 35, 36, 52, 84, 86];
const specialRaces = [75, 37];
// Option -> choice. Prefer a visible hair style where the first choice is bald.
// Remaining options use the first regular choice for the character model.
const presets = { 11: 46, 12: 62, 13: 81, 21: 410, 22: 420, 32: 573, 60: 942, 82: 1201,
  92: 1327, 235: 2700, 285: 3014, 300: 3115, 320: 3225, 350: 3403,
  362: 3494, 738: 8083, 784: 8766,
  1768: 26955, 1774: 27043, 1795: 27653, 1828: 28100, 1979: 29845, 1980: 29847,
  8672: 55709, 8702: 55835, 8772: 56492, 8777: 56555 };

function byField(rows, field) {
  const groups = new Map();
  for (const row of rows.values()) {
    if (!groups.has(row[field])) groups.set(row[field], []);
    groups.get(row[field]).push(row);
  }
  return key => groups.get(key) || [];
}

function customization(db) {
  const options = byField(db.ChrCustomizationOption, 'ChrModelID');
  const choices = byField(db.ChrCustomizationChoice, 'ChrCustomizationOptionID');
  const elements = byField(db.ChrCustomizationElement, 'ChrCustomizationChoiceID');
  const layers = byField(db.ChrModelTextureLayer, 'CharComponentTextureLayoutsID');
  const materialSizes = byField(db.ChrModelMaterial, 'CharComponentTextureLayoutsID');
  const sections = byField(db.CharComponentTextureSections, 'CharComponentTextureLayoutID');
  const diffuse = new Map();
  for (const row of db.TextureFileData.values()) {
    if (!row.UsageType) diffuse.set(row.MaterialResourcesID, row.ID);
  }

  return (character, meshIds, catalog) => {
    const layoutId = character.CharComponentTextureLayoutID;
    const materials = {};
    for (const part of materialSizes(layoutId)) {
      materials[part.TextureType] = { width: part.Width, height: part.Height };
    }
    // Keep the base skin, normal equipment defaults and face sections. A face
    // mesh can have both an invariant section (3201) and selectable variants.
    const visible = new Set(meshIds.filter(id =>
      id === 0 || Math.floor(id / 100) === 32 ||
      (id % 100 === 1 && ![17, 35].includes(Math.floor(id / 100)))
    ));
    // Without an ear choice, most bodies use 702. Their 701, if present,
    // closes the ear opening for a helmet. Night elves explicitly pick 701.
    if (meshIds.includes(702)) {
      visible.delete(701);
      visible.add(702);
    }
    const selected = new Set();
    const describeLayer = materialId => {
      const material = db.ChrCustomizationMaterial.get(materialId);
      const layer = material.ChrModelTextureTargetID;
      const slot = layers(layoutId).find(l => l.ChrModelTextureTargetID[0] === layer);
      if (!slot) return;
      const type = slot.TextureType;
      const size = materials[type];
      const mask = slot.TextureSectionTypeBitMask | 0;
      const section = mask === -1 ? { X: 0, Y: 0, Width: size.width, Height: size.height }
        : sections(layoutId).find(s => mask & (1 << s.SectionType));
      const fileId = diffuse.get(material.MaterialResourcesID);
      if (!fileId || !size || !section) return null;
      return { type, fileId, x: section.X, y: section.Y, w: section.Width,
        h: section.Height, blend: slot.BlendMode, layer };
    };
    for (const option of options(character.ID)) {
      const list = choices(option.ID);
      if (option.Flags & 0x20 || !list.length) continue;
      const choice = list.find(c => c.ID === presets[option.ID]) ||
        list.reduce((a, b) => b.OrderIndex < a.OrderIndex ? b : a);
      selected.add(choice.ID);
      catalog?.option(option, choice, list, elements, describeLayer);
      for (const candidate of list) {
        for (const element of elements(candidate.ID)) {
          const geo = db.ChrCustomizationGeoset.get(element.ChrCustomizationGeosetID);
          if (geo && geo.GeosetID >= 0) visible.delete(geo.GeosetType * 100 + geo.GeosetID);
        }
      }
    }
    visible.add(0);
    if (catalog) catalog.invariant = [...visible];
    const textures = [];
    const skinned = new Map();
    for (const choiceId of selected) {
      for (const e of elements(choiceId)) {
        if (e.RelatedChrCustomizationChoiceID && !selected.has(e.RelatedChrCustomizationChoiceID)) continue;
        const part = db.ChrCustomizationSkinnedModel.get(e.ChrCustomizationSkinnedModelID);
        if (part && part.GeosetID > 0) {
          const id = part.CollectionsFileDataID;
          if (!skinned.has(id)) skinned.set(id, new Set());
          skinned.get(id).add(part.GeosetType * 100 + part.GeosetID);
        }
        const geo = db.ChrCustomizationGeoset.get(e.ChrCustomizationGeosetID);
        if (geo) {
          // A selected variant replaces the default, not the invariant head
          // connector at 3201 or the main skin at zero.
          if (geo.GeosetType !== 32) visible.delete(geo.GeosetType * 100 + 1);
          if (geo.GeosetType === 7) visible.delete(702);
          if (geo.GeosetID >= 0) visible.add(geo.GeosetType * 100 + geo.GeosetID);
        }
        if (!e.ChrCustomizationMaterialID) continue;
        const layer = describeLayer(e.ChrCustomizationMaterialID);
        assert(layer !== null, 'Unresolved texture for choice ' + choiceId);
        if (layer) textures.push(layer);
      }
    }
    textures.sort((a, b) => a.layer - b.layer);
    const geosets = [...new Set(meshIds.filter(id => visible.has(id)))];
    const parts = [...skinned].map(([modelId, ids]) => ({ modelId, geosets: [...ids] }));
    return { layoutId, materials, textures, geosets, choiceIds: [...selected], ...(parts.length && { parts }) };
  };
}

async function buildBases(source, races = defaultRaces) {
  const db = await readTables(source);
  const describe = customization(db);
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const characters = [];
  for (const raceId of races) {
    const race = db.ChrRaces.get(raceId);
    const visage = raceId === 75 && db.ChrRaces.get(52).UnalteredVisualRaceID === raceId;
    assert(race && (visage || !(race.Flags & 1)), 'No playable race ' + raceId);
    for (const sex of [0, 1]) {
      const mapping = [...db.ChrRaceXChrModel.values()].find(m => m.ChrRacesID === raceId && m.Sex === sex);
      const chr = db.ChrModel.get(mapping.ChrModelID);
      const display = db.CreatureDisplayInfo.get(chr.DisplayID);
      const modelId = db.CreatureModelData.get(display.ModelID).FileDataID;
      const m2 = new M2(await source.getFile(modelId, false, true, false));
      await m2.load();
      const skin = await m2.getSkin(0);
      const data = describe(chr, skin.subMeshes.map(mesh => mesh.submeshID));
      const bodyGeoset = raceId === 37 ? 2201 : 0;
      assert(data.geosets.includes(bodyGeoset), 'Missing skin on model ' + modelId);
      assert(data.textures.some(t => t.type === 1 && t.layer === 1), 'Missing body on model ' + modelId);
      if (raceId === 37) {
        // The default mechanical arms and legs are already in these M2s.
        // The customization collection duplicates them with separate feet.
        assert(data.geosets.includes(2901) && data.geosets.includes(3001), 'Missing mechanical limbs');
        assert(data.parts?.every(p => p.geosets.every(id => [2901, 3001, 3101].includes(id))));
        delete data.parts;
      }
      if (specialRaces.includes(raceId)) {
        data.bodyGeoset = bodyGeoset;
        data.disabledSlots = [];
        for (let index = 0; index < 32; index++) {
          if (race.TransmogrifyDisabledSlotMask & (1 << index)) data.disabledSlots.push(index + 1);
        }
      }
      function fallback(kind) {
        const prefix = (sex ? 'Female' : 'Male') + kind + 'Fallback';
        const id = race[prefix + 'RaceID'], body = race[prefix + 'Sex'];
        return id > 0 && (body === 0 || body === 1) ? { raceId: id, sex: body } : null;
      }
      const name = visage ? db.ChrRaces.get(52).Name_lang + '（' + race.Name_lang + '）' : race.Name_lang;
      characters.push({ raceId, name, sex, modelId, chrModelId: chr.ID,
        skeletonId: chr.SkeletonFileDataID, modelFallback: fallback('Model'),
        textureFallback: fallback('Texture'), ...data });
    }
  }
  return { build: BUILD, characters };
}

if (require.main === module) (async () => {
  const extra = process.argv.includes('--extra');
  const special = process.argv.includes('--special');
  assert(!(extra && special), 'Select one roster at a time');
  const data = await buildBases(await openLocal(), special ? specialRaces : extra ? extraRaces : defaultRaces);
  const dir = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview', 'req229', BUILD);
  fs.mkdirSync(dir, { recursive: true });
  const file = special ? 'base-special.json' : extra ? 'base-extra.json' : 'base.json';
  fs.writeFileSync(path.join(dir, file), JSON.stringify(data, null, 2));
  for (const c of data.characters) console.log(c.name, c.sex, c.modelId, c.geosets.join(','), c.textures.map(t => t.layer + ':' + t.fileId).join(','));
})().catch(err => { console.error(err); process.exitCode = 1; });

module.exports = { buildBases, customization };
