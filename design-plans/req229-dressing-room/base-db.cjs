'use strict';

// Offline, fixed client layouts. Columns checked against the local WDC5 headers
// and https://github.com/wowdev/WoWDBDefs/tree/master/definitions .
// [layout hash, ID position (-1 = non-inline), field count, fields, array sizes].
const assert = require('node:assert/strict');
const path = require('node:path');
const { SRC } = require('../req231-trading-post/check-client.cjs');
const layouts = {
  ChrRaces: ['4F44C796', -1, 51, {
    2: 'Name_lang', 15: 'Flags', 29: 'TransmogrifyDisabledSlotMask', 38: 'UnalteredVisualRaceID',
    41: 'MaleModelFallbackRaceID', 42: 'MaleModelFallbackSex',
    43: 'FemaleModelFallbackRaceID', 44: 'FemaleModelFallbackSex',
    45: 'MaleTextureFallbackRaceID', 46: 'MaleTextureFallbackSex',
    47: 'FemaleTextureFallbackRaceID', 48: 'FemaleTextureFallbackSex'
  }, { 23: 3, 24: 3, 30: 3, 32: 3, 33: 3 }],
  ChrRaceXChrModel: ['A203BC29', -1, 4, { 0: 'ChrRacesID', 1: 'ChrModelID', 2: 'Sex' }],
  ChrModel: ['03FAB755', 2, 17, { 3: 'Sex', 4: 'DisplayID', 5: 'CharComponentTextureLayoutID', 7: 'SkeletonFileDataID' }, { 0: 3, 1: 3 }],
  CreatureDisplayInfo: ['7275F5F6', 0, 28, { 1: 'ModelID' }, { 27: 4 }],
  CreatureModelData: ['0F5449F8', -1, 34, { 2: 'FileDataID' }, { 0: 6, 33: 2 }],
  ChrModelMaterial: ['22469480', 0, 7, { 1: 'CharComponentTextureLayoutsID', 2: 'TextureType', 3: 'Width', 4: 'Height' }],
  ChrModelTextureLayer: ['D0583FB4', -1, 9, {
    0: 'TextureType', 1: 'Layer', 3: 'BlendMode', 4: 'TextureSectionTypeBitMask',
    7: 'ChrModelTextureTargetID', 8: 'CharComponentTextureLayoutsID'
  }, { 6: 3, 7: 2 }],
  CharComponentTextureSections: ['2173BA71', -1, 7, { 0: 'CharComponentTextureLayoutID', 1: 'SectionType', 2: 'X', 3: 'Y', 4: 'Width', 5: 'Height' }],
  ChrCustomizationChoice: ['9559C358', 1, 11, { 0: 'Name_lang', 2: 'ChrCustomizationOptionID', 5: 'OrderIndex' }, { 10: 2 }],
  ChrCustomizationElement: ['6483C37E', -1, 13, {
    0: 'ChrCustomizationChoiceID', 1: 'RelatedChrCustomizationChoiceID',
    2: 'ChrCustomizationGeosetID', 3: 'ChrCustomizationSkinnedModelID', 4: 'ChrCustomizationMaterialID',
    6: 'ChrCustomizationCondModelID'
  }],
  ChrCustomizationSkinnedModel: ['4C32AA8A', -1, 5, { 0: 'CollectionsFileDataID', 1: 'GeosetType', 2: 'GeosetID' }],
  ChrCustomizationMaterial: ['BE9767E9', -1, 2, { 0: 'ChrModelTextureTargetID', 1: 'MaterialResourcesID' }],
  ChrCustomizationGeoset: ['BF55F2FB', -1, 3, { 0: 'GeosetType', 1: 'GeosetID' }],
  ChrCustomizationOption: ['DCC2A86E', 1, 13, { 0: 'Name_lang', 3: 'Flags', 4: 'ChrModelID' }],
  TextureFileData: ['BD7C74C2', 0, 3, { 1: 'UsageType', 2: 'MaterialResourcesID' }]
};

async function readTables(source) {
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const types = require(path.join(SRC, 'db/FieldType.js'));
  const manifest = require('../../scripts/decor/out/room-data/manifest.json');
  const ids = new Map(manifest.map(t => [t.tableName, t.db2FileDataID]));
  const original = source.getVirtualFileByName;
  const tables = {};
  source.getVirtualFileByName = name => {
    const id = ids.get(path.basename(name, '.db2'));
    assert(id, 'Missing local table ' + name);
    return source.getFile(id, true, true, false);
  };
  try {
    for (const [name, [hash, id, count, columns, arrays]] of Object.entries(layouts)) {
      const reader = new WDC('DBFilesClient/' + name + '.db2');
      reader.loadSchema = async actual => {
        assert.equal(actual.toUpperCase(), hash, 'Recheck layout for ' + name);
        reader.idField = 'ID';
        if (id < 0) reader.schema.set('ID', types.NonInlineID);
        for (let i = 0; i < count; i++) {
          const field = id === i ? 'ID' : columns[i] || 'unused' + i;
          let type = types.UInt32;
          if (name === 'ChrRaces' && i >= 34) type = types.Int8;
          if (field === 'GeosetType') type = types.Int8;
          if (field === 'Name_lang') type = types.String;
          if (field === 'TextureSectionTypeBitMask' || field === 'GeosetID') type = types.Int32;
          if (name === 'ChrModelTextureLayer' && i === 8) type = types.Relation;
          reader.schema.set(field, arrays?.[i] ? [type, arrays[i]] : type);
        }
      };
      await reader.parse();
      // CreatureDisplayInfo uses inline IDs; repeated getRow() would rescan
      // the entire table for every body. Retain only character display rows.
      if (name === 'CreatureDisplayInfo') {
        const displays = reader.getAllRows();
        tables[name] = new Map();
        for (const { DisplayID } of tables.ChrModel.values()) {
          tables[name].set(DisplayID, displays.get(DisplayID));
        }
      } else {
        tables[name] = reader.getAllRows();
      }
    }
    return tables;
  } finally {
    source.getVirtualFileByName = original;
  }
}

module.exports = { readTables };
