// Local retail client only. Requires build-archive.cjs and build-sets.cjs outputs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { client, db, SRC } = require('./build-archive.cjs');
const root = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview', 'loot-history');
const read = key => JSON.parse(fs.readFileSync(path.join(root, key + '.json'), 'utf8'));
const aliases = {头盔:'头部',护肩:'肩部',胸甲:'胸部',护手:'手部',护腿:'腿部'};
function slotOf(text) {
  if (!text?.includes('灵魂绑定')) return null;
  const m = /(?:职业|套装)(头部|肩部|胸部|手部|腿部)物品。$|套装(头盔|护肩|胸甲|护手|护腿)。$/.exec(text);
  return m && (m[1] || aliases[m[2]]);
}
function journalRows() {
  const rows = [];
  for (const raid of read('archive').instances.filter(x => x.type === 'raid')) {
    for (const boss of raid.bosses) for (const item of boss.items) {
      if (item.slot !== '套装兑换物') continue;
      assert.equal(item.seasonKeys.length, 1);
      rows.push({season:item.seasonKeys[0], id:item.id, boss:boss.name, raid:raid.name, name:item.name, icon:item.icon});
    }
  }
  const mid = new Map([[1307,'mid1'],[1308,'mid1'],[1314,'mid1'],[1317,'mid2'],[1320,'mid2'],[1324,'mid2']]);
  const raids = new Map(read('JournalInstance').map(r => [r.ID, r.Name_lang]));
  const bosses = new Map(read('JournalEncounter').map(b => [b.ID, b]));
  const {items} = read('metadata');
  for (const {ItemID:id, JournalEncounterID} of read('JournalEncounterItem')) {
    const b = bosses.get(JournalEncounterID), raidId = b?.JournalInstanceID;
    if (!mid.has(raidId)) continue;
    const [name,,,,icon] = items[id];
    rows.push({season:mid.get(raidId), id, boss:b.Name_lang, raid:raids.get(raidId), name, icon});
  }
  return rows;
}
async function tables(source) {
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const R = require(path.join(SRC,'buffer.js'));
  const ids = new Map(require(path.join(db,'manifest.json')).map(r => [r.tableName,r.db2FileDataID]));
  source.getVirtualFileByName = name => source.getFile(ids.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile = async name => {
    assert.equal(name, 'ItemSparse.dbd');
    return new R(fs.readFileSync(path.join(db, name)));
  };
  // Layout hashes pinned to wowdev/WoWDBDefs. Do not guess relations on a new layout.
  const {NonInlineID:n, Relation:r, Int32:i, UInt16:w, UInt8:a, Int16:h, String:s} = require(path.join(SRC,'db/FieldType.js'));
  const schemas = {
    ItemXItemEffect:['96F083AD', {ID:n, ItemEffectID:i, ItemID:r}],
    ItemEffect:['4CA77678', {ID:n, LegacySlotIndex:a, TriggerType:a, Charges:h, CoolDownMSec:i,
      CategoryCoolDownMSec:i, SpellCategoryID:w, SpellID:i, ChrSpecializationID:w, PlayerConditionID:i}],
    Spell:['E3D134FB', {ID:n, NameSubtext_lang:s, Description_lang:s, AuraDescription_lang:s}]
  };
  const result = {};
  for (const name of [...Object.keys(schemas),'ItemSparse']) {
    const table = new WDC('DBFilesClient/' + name + '.db2');
    if (schemas[name]) table.loadSchema = async hash => {
      const [expected, fields] = schemas[name];
      assert.equal(hash.toUpperCase(), expected, name);
      table.idField = 'ID';
      for (const [k,v] of Object.entries(fields)) table.schema.set(k,v);
    };
    await table.parse();
    result[name] = table;
  }
  return result;
}
async function run() {
  const source = await client();
  assert.equal(source.build.Version, '12.1.7.71586');
  assert.equal(read('archive').build, source.build.Version);
  const sets = read('sets'), journal = journalRows(), tokens = [];
  const items = new Set(journal.map(r => r.id));
  const {ItemXItemEffect,ItemEffect,Spell,ItemSparse} = await tables(source);
  const effects = new Map();
  for (const link of ItemXItemEffect.getAllRows().values()) {
    if (!items.has(link.ItemID)) continue;
    const spellId = ItemEffect.getRow(link.ItemEffectID)?.SpellID;
    const slot = slotOf(Spell.getRow(spellId)?.Description_lang);
    if (!slot) continue; // Generic exchange items do not prove any particular slot.
    assert(!effects.has(link.ItemID), 'Ambiguous spell for ' + link.ItemID);
    effects.set(link.ItemID, {spellId, slot});
  }
  for (const row of journal) {
    const effect = effects.get(row.id);
    if (!effect) continue;
    const item = ItemSparse.getRow(row.id);
    assert.equal(item.Display_lang, row.name);
    assert(item.AllowableClass > 0 && item.AllowableClass < 8191);
    for (let classId=1; classId<=13; classId++) {
      if (!(item.AllowableClass & (1 << (classId-1)))) continue;
      tokens.push({...row, ...effect, classId});
    }
  }
  assert.equal(effects.size, 180);
  assert.equal(tokens.length, 715);
  assert.equal(sets.length, 117);
  for (const {season,classId,pieces} of sets) for (const piece of pieces) {
    const rows = tokens.filter(t => t.season===season && t.classId===classId && t.slot===piece.slot);
    assert.equal(rows.length, season === 'df4' ? 3 : 1, [season,classId,piece.slot].join('/'));
    assert.equal(new Set(rows.map(t => t.raid)).size, rows.length);
    assert.equal(new Set(rows.map(t => t.id)).size, 1);
  }
  const BLP = require(path.join(SRC,'casc/blp.js'));
  for (const id of new Set(tokens.map(t => t.icon))) {
    assert(id);
    const file = path.join(root,'icons',id+'.png');
    if (fs.existsSync(file)) continue;
    const png = new BLP(await source.getFile(id,false,true,false)).toPNG().raw;
    assert.equal(png.toString('ascii',1,4),'PNG');
    fs.writeFileSync(file, png, {flag:'wx'});
  }
  fs.writeFileSync(path.join(root,'tokens.json'), JSON.stringify(tokens));
  console.log({distinctTokens:effects.size, sources:tokens.length, sets:sets.length});
}
if (require.main===module) run().catch(e => {console.error(e); process.exitCode=1});
