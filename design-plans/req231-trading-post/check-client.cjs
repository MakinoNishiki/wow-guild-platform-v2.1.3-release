// REQ-231. Run with Node, optionally --game-dir <WoW installation>. JSON on stdout.
// Read-only. Uses the existing local TASK-084 wow.export and schema cache.
// No account files, database, downloads, image export or calls to the running game.
// Month sample checked against https://db.damijing.com/trading/2026/12 and
// https://warcraft.wiki.gg/wiki/Template%3ATrading_Post/2026-12 . The client
// relation alone does not attest to live vendor availability or server hotfixes.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const OUT = path.resolve(__dirname, '../../scripts/decor/out');
const SRC = path.join(OUT, 'wow.export-main/src/js');
const BUILD = '12.1.7.71423';
const monthlyIds = [
  284016, 249745, 249736, 250105, 248994, 248830, 248827, 252199, 229366, 252200,
  248912, 248915, 248812, 248733, 248818, 248736, 282641, 282563, 285956, 282273,
  282571, 257978, 257971, 279434, 270280, 270286, 274626, 274621, 252741, 279429,
  274051, 274056, 262825, 262861, 262820, 262856, 262838, 262843
];
// Intersection with https://db.damijing.com/trading/2025/12 by item ID,
// plus the corresponding prior client records. ID order is not a date.
const prior = new Map([[249736,2765], [252200,2752], [248994,2751], [248733,2758],
  [248827,2759], [248812,2761], [248912,2757]]);

// Fixed DB2 field layouts from wowdev/WoWDBDefs, keyed to this build.
// https://github.com/wowdev/WoWDBDefs/tree/master/definitions
const defs = {
  PerksVendorItemXInterval: ['D8D92220', '$noninline,id$ID<32>', 'PerksVendorItemID<32>', 'PerksActivityThresholdID<32>'],
  TransmogSet: ['C6875C71', 'Name_lang', '$id$ID<32>', 'ClassMask<32>', 'TrackingQuestID<32>', 'Flags<32>',
    'TransmogSetGroupID<32>', 'ItemNameDescriptionID<32>', '$relation$ParentTransmogSetID<32>', 'CompleteWorldStateID<32>',
    'ExpansionID<32>', 'PatchIntroduced<32>', 'UiOrder<32>', 'ConditionID<32>'],
  TransmogSetItem: ['E6EFF061', '$noninline,id$ID<32>', '$relation$TransmogSetID<u32>', 'ItemModifiedAppearanceID<u32>', 'Flags<32>']
};
function define([hash, ...fields]) {
  const columns = fields.map(f => f.includes('<') ? 'int ' + f.replace(/^\$.+?\$/, '').split('<')[0] : 'locstring ' + f);
  return ['COLUMNS', ...columns, '', 'LAYOUT ' + hash, 'BUILD ' + BUILD, ...fields, ''].join('\n');
}

async function openLocal() {
  const stub = (relative, exports) => { const filename = path.join(SRC, relative); require.cache[filename] = { id: filename, filename, loaded: true, exports, paths: [], children: [] }; };
  global.nw = { __dirname: SRC, App: { dataPath: OUT, manifest: { version: '0.2.14-headless' } } };
  global.BUILD_RELEASE = true;
  const core = { events: new EventEmitter(), view: { config: { cacheExpiry: 0 }, cacheSize: 0, casc: null, $watch: (name, cb, options) => { if (options?.immediate) cb(0x40); } }, progressLoadingScreen: async () => {}, showLoadingScreen() {}, hideLoadingScreen() {}, setToast() {}, create_busy_lock: () => ({}) };
  stub('core.js', core);
  stub('casc/listfile.js', { getByID() {}, getByFilename() {}, getByIDOrUnknown: (id, ext) => id + ext, formatUnknownFile: (id, ext) => id + ext });
  stub('mmap.js', { create_virtual_file() { throw new Error('mmap_not_available'); }, release_virtual_files() {} });
  const Cache = class { async init() {} async getFile() { return null; } async storeFile() {} };
  stub('casc/build-cache.js', Cache);
  stub('log.js', {write() {}, timeLog() {}, timeEnd() {}});
  stub('casc/tact-keys.js', { getKey: () => undefined, load: async () => {} });
  const generics = require(path.join(SRC, 'generics.js'));
  generics.downloadFile = async () => { throw Error('offline only'); };
  const Local = require(path.join(SRC, 'casc/casc-source-local.js'));
  const source = new Local(process.argv[2] === '--game-dir' ? process.argv[3] : 'C:/Azeroth/World of Warcraft');
  await source.init();
  source.build = source.builds.find(b => b.Product === 'wow' && b.Branch === 'cn' && b.Active === '1');
  if (!source.build) throw new Error('active_CN_retail_build_missing');
  source.cache = new Cache();
  source.initializeRemoteCASC = async () => { throw new Error('remote_fallback_disabled'); };
  assert.equal(source.build.Version, BUILD, 'Client build changed. Recheck layouts, month and item IDs.');
  // Local indexing needs the build config only. Battle.net may have pruned
  // the CDN routing file, and this reader never resolves remote archives.
  source.buildConfig = await source.getConfigFileWithRemoteFallback(source.build.BuildKey);
  source.cdnConfig = {};
  await source.loadIndexes();
  await source.loadEncoding();
  await source.loadRoot();
  core.view.casc = source;
  return source;
}

async function inspect() {
  const source = await openLocal();
  const manifest = require(path.join(OUT, 'room-data/manifest.json'));
  const ids = new Map(manifest.map(r => [r.tableName, r.db2FileDataID]));
  const BufferWrapper = require(path.join(SRC, 'buffer.js'));
  const WDCReader = require(path.join(SRC, 'db/WDCReader.js'));
  source.getVirtualFileByName = name => source.getFile(ids.get(path.basename(name, '.db2')), true, true, false);
  source.cache.getFile = async name => {
    const def = defs[path.basename(name, '.dbd')];
    if (def) return new BufferWrapper(Buffer.from(define(def)));
    for (const dir of ['room-data', 'room-recheck-1123']) {
      const file = path.join(OUT, dir, name);
      if (fs.existsSync(file)) return new BufferWrapper(fs.readFileSync(file));
    }
    throw Error('Missing local definition ' + name);
  };
  async function read(name) {
    const reader = new WDCReader('DBFilesClient/' + name + '.db2');
    await reader.parse();
    return reader;
  }

  const vendor = await read('PerksVendorItem');
  const intervals = await read('PerksVendorItemXInterval');
  const items = await read('Item');
  const sparse = await read('ItemSparse');
  const modified = await read('ItemModifiedAppearance');
  const appearances = await read('ItemAppearance');
  const sets = await read('TransmogSet');
  const setItems = await read('TransmogSetItem');
  const setIds = new Map([[249736,5238], [249745,5239], [257971,5338], [257978,5343], [284016,5949]]);
  const slots = {1:'头部', 3:'肩部', 5:'胸部', 6:'腰部', 7:'腿部', 8:'脚部', 10:'手部', 16:'背部'};
  const piecesBySet = new Map([...setIds.values()].map(id => [id, []]));
  for (const part of setItems.getAllRows().values()) {
    const pieces = piecesBySet.get(part.TransmogSetID);
    if (!pieces) continue;
    const mod = modified.getRow(part.ItemModifiedAppearanceID);
    const item = items.getRow(mod.ItemID);
    const slot = slots[item.InventoryType];
    assert(slot, 'Unknown equipment slot for ' + item.ID);
    pieces.push({itemId:item.ID, slot, name:sparse.getRow(item.ID).Display_lang, appearanceId:mod.ItemAppearanceID});
  }

  const appearanceByItem = new Map();
  const wanted = new Set(monthlyIds);
  for (const row of modified.getAllRows().values()) {
    if (wanted.has(row.ItemID) && row.ItemAppearanceModifierID === 0)
      appearanceByItem.set(row.ItemID, appearances.getRow(row.ItemAppearanceID));
  }
  // Selected relations cross-checked against both month lists. Do not extend the
  // range into January or omit 3618, which belongs to the current month.
  const rows = [];
  for (const interval of intervals.getAllRows().values()) {
    if ((interval.ID < 3544 || interval.ID > 3580) && interval.ID !== 3618) continue;
    const v = vendor.getRow(interval.PerksVendorItemID);
    const itemId = v.ItemID;
    assert(wanted.delete(itemId), 'Unexpected or duplicate monthly item ' + itemId);
    const name = sparse.getRow(itemId).Display_lang;
    const app = appearanceByItem.get(itemId);
    const iconId = items.getRow(itemId).IconFileDataID || app?.DefaultIconFileDataID;
    assert(iconId > 0 && name, 'Missing client item data for ' + itemId);
    const thresholdId = interval.PerksActivityThresholdID;
    assert.equal(thresholdId, itemId === 249745 ? 290 : 0);
    const previousIntervalId = prior.get(itemId);
    if (previousIntervalId) {
      const old = intervals.getRow(previousIntervalId);
      assert.equal(vendor.getRow(old.PerksVendorItemID).ItemID, itemId);
      assert.equal(old.PerksActivityThresholdID, 0);
    }
    const setId = setIds.get(itemId);
    const pieces = piecesBySet.get(setId) ?? [];
    if (setId) {
      assert.equal('套装：' + sets.getRow(setId).Name_lang, name);
      assert(pieces.length > 0);
    }
    const parts = [...new Set(pieces.map(p => p.slot))];
    rows.push({
      itemId, name, price:thresholdId ? null : v.Cost,
      kind:thresholdId ? 'reward' : previousIntervalId ? 'return' : 'new',
      iconId, displayId:app?.ItemDisplayInfoID ?? null, appearanceId:app?.ID ?? null,
      intervalId:interval.ID, vendorId:v.ID, thresholdId, categoryId:v.PerksVendorCategoryID,
      uiGroup:v.UiGroupInfo, previousIntervalId:previousIntervalId ?? null, parts, pieces
    });
  }
  assert.equal(wanted.size, 0, 'Missing monthly item IDs ' + [...wanted].join(', '));
  rows.sort((a,b) => a.intervalId - b.intervalId);
  return {build:source.build.Version, month:'2026-12', rows};
}

module.exports = { openLocal, SRC, BUILD, defs, define };
if (require.main === module) inspect().then(result => {
  if (!process.argv.includes('--verify')) return console.log(JSON.stringify(result));
  const data = require('./data/2026-12.json');
  const all = [...data.rewards, ...data.items];
  assert.equal(all.length, result.rows.length);
  for (const entry of result.rows) {
    const item = all.find(i => i.id === entry.itemId);
    assert(item, '未收录 ' + entry.itemId);
    assert.equal(item.name, entry.name);
    assert.equal(item.price ?? null, entry.price);
    assert.equal(item.status === '返场', entry.kind === 'return');
    assert.equal(data.rewards.includes(item), entry.thresholdId > 0);
    assert.deepEqual(item.pieces || [], entry.pieces.map(({itemId, name, slot}) => ({itemId, name, slot})));
  }
  console.log(result.build, all.length, '项名称、标价、奖励、往期编号和套装明细匹配');
}).catch(error => {
  console.error('商栈本机核对失败', error.message);
  process.exitCode = 1;
});
