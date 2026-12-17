// REQ-228. Offline CN retail DB2 audit. Reads the local client only, prints JSON.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { SRC, openLocal } = require('../req231-trading-post/check-client.cjs');

// Field order, sizes and layout hashes from https://github.com/wowdev/WoWDBDefs/tree/master/definitions
// Inline relations keep their stored integer. Only non-inline links use Relation.
function schemas(T) {
  const { NonInlineID: n, Relation: r, String: s, Int32: i, UInt32: u, UInt16: w,
    Int16: h, Int8: b, UInt8: a, Float: f } = T;
  return {
    JournalTier: ['F4AFE752', { ID:n, Name_lang:s, Expansion:i, PlayerConditionID:i }],
    JournalTierXInstance: ['BFCBF1F0', { ID:n, JournalTierID:w, JournalInstanceID:w, OrderIndex:i, AvailabilityCondition:i }],
    JournalInstance: ['6C5ED7F2', { ID:n, Name_lang:s, Description_lang:s, MapID:w, BackgroundFileDataID:i,
      ButtonFileDataID:i, ButtonSmallFileDataID:i, LoreFileDataID:i, Flags:i, AreaID:w, CovenantID:w }],
    JournalEncounter: ['B88D11CC', { Name_lang:s, Description_lang:s, Map:[f,2], ID:i, JournalInstanceID:w,
      DungeonEncounterID:w, OrderIndex:u, FirstSectionID:w, UiMapID:w, MapDisplayConditionID:u, Flags:i, DifficultyMask:b }],
    JournalEncounterItem: ['8ED8EAEA', { ID:i, JournalEncounterID:w, ItemID:u, FactionMask:b, Flags:i,
      DifficultyMask:b, DisplaySeasonID:w, WorldStateExpressionID:i }],
    JournalItemXDifficulty: ['0AD35082', { ID:n, DifficultyID:h, JournalEncounterItemID:r }],
    MapDifficulty: ['24A16AD3', { Message_lang:s, ID:i, DifficultyID:h, LockID:i, ResetInterval:a, MaxPlayers:i,
      ItemContext:a, ItemContextPickerID:i, Flags:i, ContentTuningID:i, WorldStateExpressionID:i, MapID:r }],
    Difficulty: ['B810C351', { ID:n, Name_lang:s, InstanceType:a, OrderIndex:a, OldEnumValue:b, FallbackDifficultyID:h,
      MinPlayers:a, MaxPlayers:a, Flags:i, ItemContext:a, ToggleDifficultyID:h, GroupSizeHealthCurveID:u,
      GroupSizeDmgCurveID:u, GroupSizeSpellPointsCurveID:u, Field_1_15_4_56400_013:i }],
    JournalEncounterXDifficulty: ['C038156D', { ID:n, DifficultyID:h, JournalEncounterID:r }],
    ItemModifiedAppearance: ['03A6C979', { ID:i, ItemID:i, ItemAppearanceModifierID:i, ItemAppearanceID:i,
      OrderIndex:i, TransmogSourceTypeEnum:a, Flags:i }],
    ItemAppearance: ['481C4281', { ID:n, DisplayType:b, ItemDisplayInfoID:i, DefaultIconFileDataID:i, UiOrder:i,
      TransmogPlayerConditionID:i }],
    ItemXBonusTree: ['5A99E55B', { ID:n, ItemBonusTreeID:w, ItemID:r }],
    ItemBonusTreeNode: ['4049606F', { ID:n, ItemContext:a, ChildItemBonusTreeID:w, ChildItemBonusListID:w,
      ChildItemLevelSelectorID:w, ChildItemBonusListGroupID:i, IblGroupPointsModSetID:i, MinMythicPlusLevel:i,
      MaxMythicPlusLevel:i, ItemCreationContextGroupID:i, Flags:i, ParentItemBonusTreeID:r }],
    ItemBonus: ['79CD4525', { ID:n, Value:[i,4], ParentItemBonusListID:w, Type:a, OrderIndex:a }],
    ItemBonusListGroupEntry: ['24840319', { ID:i, ItemBonusListGroupID:i, ItemBonusListID:i, ItemLevelSelectorID:i,
      SequenceValue:i, ItemExtendedCostID:i, PlayerConditionID:i, Flags:i, ItemLogicalCostGroupID:i }],
    Map: ['D43AFAC3', { ID:n, Directory:s, MapName_lang:s, MapDescription0_lang:s, MapDescription1_lang:s,
      PvpShortDescription_lang:s, PvpLongDescription_lang:s, Corpse:[f,2], MapType:a, InstanceType:b,
      ExpansionID:a, AreaTableID:w, LoadingScreenID:h, TimeOfDayOverride:h, ParentMapID:h, CosmeticParentMapID:h,
      TimeOffset:a, MinimapIconScale:f, CorpseMapID:h, MaxPlayers:a, WindSettingsID:h, ZmpFileDataID:i, WdtFileDataID:i,
      OceanLiquidTypeID:i, NavigationMaxDistance:i, PreloadFileDataID:i, Flags:[i,3] }],
    Item: ['9A2A4834', { ID:n, ClassID:i, SubclassID:a, Material:a, InventoryType:b, SheatheType:a, ItemPetFoodID:i,
      Sound_override_subclassID:b, IconFileDataID:i, ItemGroupSoundsID:u, ContentTuningID:i, ModifiedCraftingReagentItemID:i,
      AmmunitionType:a, CraftingQualityID:i, ItemSquishEraID:i, RecraftReagentCountPercentage:f, OrderSource:a }]
  };
}

async function readTables(source, names, skipped) {
  assert.equal(source.build.Version, '12.1.7.71423', 'Recheck DB2 layouts and audit rules for a new build.');
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const layouts = schemas(require(path.join(SRC, 'db/FieldType.js')));
  const manifest = require('../../scripts/decor/out/room-data/manifest.json');
  const ids = new Map(manifest.map(row => [row.tableName, row.db2FileDataID]));
  const original = source.getVirtualFileByName;
  source.getVirtualFileByName = name => {
    const id = ids.get(path.basename(name, '.db2'));
    assert.ok(id, 'Unknown DB2 file ' + name);
    return source.getFile(id, true, true, false);
  };
  const tables = {};
  try {
    for (const name of names || Object.keys(layouts)) {
      const [hash, fields] = layouts[name];
      const reader = new WDC('DBFilesClient/' + name + '.db2');
      reader.loadSchema = async header => {
        assert.equal(header.toUpperCase(), hash, name);
        reader.idField = 'ID';
        for (const [field, type] of Object.entries(fields)) reader.schema.set(field, type);
      };
      await reader.parse();
      tables[name] = reader.getAllRows();
      if (skipped) skipped[name] = reader.sections.filter(s => s.isEncrypted)
        .reduce((count, section) => count + section.header.recordCount, 0);
    }
    return tables;
  } finally {
    source.getVirtualFileByName = original;
  }
}

function readJournal(source) {
  return readTables(source, ['JournalTier', 'JournalTierXInstance', 'JournalInstance', 'JournalEncounter',
    'JournalEncounterItem', 'JournalItemXDifficulty', 'MapDifficulty', 'Difficulty', 'JournalEncounterXDifficulty']);
}
const bonusTables = ['ItemXBonusTree', 'ItemBonusTreeNode', 'ItemBonusListGroupEntry', 'ItemBonus'];
const group = (table, key) => Map.groupBy(table.values(), row => row[key]);
function single(rows, label) {
  assert.equal(rows.length, 1, 'Missing or ambiguous ' + label);
  return rows[0];
}

// This is a check for the sample's specific trees, not a universal item-bonus interpreter.
// ItemBonus.Type 7 (appearance) per TrinityCore src/server/game/DataStores/DBCEnums.h.
function sampleTracks(t, other = false) {
  const trees = group(t.ItemXBonusTree, 'ItemID');
  const nodes = group(t.ItemBonusTreeNode, 'ParentItemBonusTreeID');
  const entries = group(t.ItemBonusListGroupEntry, 'ItemBonusListGroupID');
  const lists = group(t.ItemBonus, 'ParentItemBonusListID');
  const [instance, parent, child, mythic, items] = other
    ? [1307, 5725, 5742, 16, [249281, 249294, 260423]]
    : [1324, 5996, 5998, 233, [280799, 281056, 281235, 281236, 281238, 281239]];
  const mapID = t.JournalInstance.get(instance).MapID;
  const tracks = [17, 14, 15, mythic].map(id => {
    const diff = t.Difficulty.get(id);
    const map = single([...t.MapDifficulty.values()].filter(row => row.MapID === mapID && row.DifficultyID === id), 'map');
    assert.equal(map.ItemContextPickerID, 0);
    const context = map.ItemContext || diff.ItemContext;
    const node = single(nodes.get(child).filter(row => row.ItemContext === context), 'context');
    const groupID = node.ChildItemBonusListGroupID;
    // The three matching items from the previous raid are compared at rank 1 only.
    const ranks = entries.get(groupID).filter(entry => !other || entry.SequenceValue === 1).map(entry => {
      const bonus = single(lists.get(entry.ItemBonusListID).filter(b => b.Type === 7), 'appearance bonus');
      return { rank: entry.SequenceValue, list: entry.ItemBonusListID, modifier: bonus.Value[0] };
    }).sort((a,b) => a.rank - b.rank);
    assert.deepEqual(ranks.map(r => r.rank), ranks.map((_, i) => i + 1));
    return { difficulty: diff.Name_lang, id, context, groupID, ranks };
  });
  for (const item of items) assert(trees.get(item).some(tree => tree.ItemBonusTreeID === parent));
  assert(nodes.get(parent).some(n => n.ChildItemBonusTreeID === child && !n.ItemContext && !n.ItemCreationContextGroupID));
  return tracks;
}
async function getSampleModes(source, journal) {
  const tracks = sampleTracks({ ...journal, ...await readTables(source, bonusTables) });
  return tracks.map(({difficulty, id, ranks}) => ({difficulty, id, modifier: ranks[0].modifier}));
}
module.exports = { readJournal, readTables, getSampleModes };

// Preserve re-used instances under both journal tabs. Totals deduplicate by client ID.
function summarize(t) {
  const tiers = [...t.JournalTier.values()].sort((a, b) => a.Expansion - b.Expansion);
  const links = [...t.JournalTierXInstance.values()];
  const instances = [...t.JournalInstance.values()];
  const encounters = [...t.JournalEncounter.values()];
  const rows = [...t.JournalEncounterItem.values()];
  const gear = group(t.ItemModifiedAppearance, 'ItemID');
  const restrictions = group(t.JournalItemXDifficulty, 'JournalEncounterItemID');
  const instanceOf = row => t.JournalEncounter.get(row.JournalEncounterID)?.JournalInstanceID;
  const expansionIDs = new Set(links.filter(r => r.JournalTierID !== 505).map(r => r.JournalInstanceID));
  const tierIDs = id => new Set(links.filter(r => r.JournalTierID === id).map(r => r.JournalInstanceID));
  const unique = (list, key) => new Set(list.map(row => row[key]));
  // Reviewed regional journal categories. Map.InstanceType alone groups these with raids.
  const regional = new Set([322, 557, 822, 959, 1028, 1192, 1205, 1278, 1312]);
  function stats(list) {
    const ids = unique(list, 'ItemID');
    const looks = new Set();
    let withDisplay = 0, multiple = 0, missingItem = 0, noSlot = 0;
    for (const id of ids) {
      if (!t.Item.has(id)) missingItem++;
      if (t.Item.get(id)?.InventoryType === 0) noSlot++;
      const found = new Set();
      for (const mod of gear.get(id) || []) {
        if (t.ItemAppearance.get(mod.ItemAppearanceID)?.ItemDisplayInfoID > 0) {
          found.add(mod.ItemAppearanceID);
          looks.add(mod.ItemAppearanceID);
        }
      }
      if (found.size) withDisplay++;
      if (found.size > 1) multiple++;
    }
    return { instances: new Set(list.map(instanceOf).filter(id => t.JournalInstance.has(id))).size,
      encounters: unique(list, 'JournalEncounterID').size, rows: list.length, items: ids.size, missingItem,
      noSlot, withDisplay, multiple, withoutDisplay: ids.size - withDisplay, looks: looks.size,
      difficultyLinks: list.filter(r => restrictions.has(r.ID)).length,
      worldCondition: list.filter(r => r.WorldStateExpressionID).length,
      seasonCondition: list.filter(r => r.DisplaySeasonID).length };
  }
  const assigned = rows.filter(r => expansionIDs.has(instanceOf(r)));
  const outside = rows.filter(r => !expansionIDs.has(instanceOf(r)));
  const byType = Map.groupBy(assigned, row => {
    const inst = t.JournalInstance.get(instanceOf(row));
    if (regional.has(inst.ID)) return 'region';
    return ({ 1:'dungeon', 2:'raid' })[t.Map.get(inst.MapID)?.InstanceType] || 'unknown';
  });
  const byExpansion = tiers.map(tier => {
    const ids = tierIDs(tier.ID);
    return { name: tier.Name_lang, tier: tier.ID, linked: ids.size,
      ...stats(rows.filter(row => ids.has(instanceOf(row)))) };
  });
  const shared = instances.filter(i => links.filter(l => l.JournalInstanceID === i.ID && l.JournalTierID !== 505).length > 1);
  const noRows = instances.filter(i => !rows.some(row => instanceOf(row) === i.ID));
  const activeIDs = tierIDs(505);
  // The tab contains mixed seasons behind conditions. Report the selected dungeons'
  // raw relations separately. Do not infer a currently obtainable season pool.
  const seasonRows = type => {
    const ids = new Set(links.filter(link => link.JournalTierID === 505 && link.AvailabilityCondition === 156363 &&
      t.Map.get(t.JournalInstance.get(link.JournalInstanceID).MapID)?.InstanceType === type).map(link => link.JournalInstanceID));
    return rows.filter(r => ids.has(instanceOf(r)));
  };
  const result = {
    raw: { instanceRecords: instances.length, encounterRecords: encounters.length, ...stats(rows) },
    byExpansion, expansionTotal: stats(assigned),
    byType: Object.fromEntries([...byType].map(([key, list]) => [key, stats(list)])),
    regions: instances.filter(i => regional.has(i.ID)).map(i => i.Name_lang),
    shared: shared.map(i => i.Name_lang), noDrops: noRows.map(i => i.Name_lang),
    outside: [...Map.groupBy(outside, row => row.JournalEncounterID)].map(([id, list]) => {
      const boss = t.JournalEncounter.get(id);
      return { id, name: boss?.Name_lang, instance: boss?.JournalInstanceID, rows: list.length };
    }),
    seasonTab: links.filter(link => activeIDs.has(link.JournalInstanceID) && link.JournalTierID === 505).map(link => ({
      instance: t.JournalInstance.get(link.JournalInstanceID).Name_lang, condition: link.AvailabilityCondition,
      rows: rows.filter(r => instanceOf(r) === link.JournalInstanceID).length
    })),
    groupedByCondition156363: { dungeons: stats(seasonRows(1)), raids: stats(seasonRows(2)) },
    sample: stats(rows.filter(r => instanceOf(r) === 1324)),
    tracks: sampleTracks(t), otherTracks: sampleTracks(t, true),
    excludedExamples: rows.filter(r => [159437, 258045, 284159].includes(r.ItemID)).map(r => ({
      item: r.ItemID, relation: r.ID, encounter: r.JournalEncounterID, condition: r.WorldStateExpressionID,
      difficulties: (restrictions.get(r.ID) || []).map(x => x.DifficultyID) }))
  };
  assert.equal(result.raw.rows, result.expansionTotal.rows + result.outside.reduce((n, e) => n + e.rows, 0));
  assert.equal(result.expansionTotal.rows, Object.values(result.byType).reduce((n, e) => n + e.rows, 0));
  assert.equal(result.sample.items, 13);
  assert.equal(result.sample.withDisplay, 6);
  assert.equal(result.raw.missingItem, 0);
  assert.equal(result.byType.unknown, undefined);
  assert.equal(result.groupedByCondition156363.dungeons.instances, 8);
  assert.equal(result.groupedByCondition156363.raids.instances, 3);
  assert.deepEqual(result.tracks.map(a => a.ranks[0].modifier), result.otherTracks.map(a => a.ranks[0].modifier));
  for (const tr of result.tracks) {
    const modifier = tr.ranks[0].modifier;
    const look = id => single(gear.get(id).filter(m => m.ItemAppearanceModifierID === modifier), 'appearance').ItemAppearanceID;
    for (const id of [249281, 249294, 260423]) {
      assert.equal(look(id), look(281056));
      const row = single(rows.filter(r => r.ItemID === id), 'source');
      assert.equal(instanceOf(row), 1307);
    }
  }
  return result;
}

if (require.main === module) (async () => {
  const source = await openLocal();
  const skippedEncrypted = {};
  const tables = await readTables(source, undefined, skippedEncrypted);
  console.log(JSON.stringify({ build: source.build.Version, skippedEncrypted, ...summarize(tables) }, null, 2));
})().catch(err => { console.error(err); process.exitCode = 1; });
