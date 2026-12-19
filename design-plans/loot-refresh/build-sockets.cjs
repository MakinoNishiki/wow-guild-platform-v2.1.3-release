'use strict';
// Local zhCN retail adapter for the loot review, pinned independently of the older shop build.
// Read only DB2 and game files from local CASC. No network or account data.
// Run after creating the preview catalog with: node design-plans/loot-refresh/build-sockets.cjs --audit
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const OUT=path.resolve(__dirname,'../../scripts/decor/out');
const SRC=path.join(OUT,'wow.export-main/src/js');
const BUILD='12.1.7.71535';

// Only the read-only socket comparison can inspect an unreviewed build.
// All generators, including the character adapters, use the pinned openLocal.
async function connectLocal(checkVersion) {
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
  source.initializeRemoteCASC = async () => { throw new Error('remote_fallback_disabled'); };
  await source.init();
  const active = source.builds.filter(b => b.Product === 'wow' && b.Branch === 'cn' && b.Active === '1');
  assert.equal(active.length,1,'Expected one active zhCN retail build');
  source.build = active[0];
  checkVersion(source.build.Version);
  source.cache = new Cache();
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

function openLocal() {
  return connectLocal(version => assert.equal(version, BUILD, 'Client build changed. Recheck field layouts and drop IDs.'));
}

async function readForSocketReview(onBuild) {
  const source = await connectLocal(onBuild);
  return {client:source.build.Version, tables:await readSockets(source)};
}

// Read the matching DB2 layouts only. Names and field order follow WoWDBDefs
// (https://github.com/wowdev/WoWDBDefs/tree/master/definitions).
async function readSockets(source) {
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const Buf = require(path.join(SRC, 'buffer.js'));
  const { NonInlineID:n, UInt16:w, UInt8:a, Int32:i, Relation:r } = require(path.join(SRC, 'db/FieldType.js'));
  const schemas = {
    ItemXBonusTree: ['5A99E55B', { ID:n, ItemBonusTreeID:w, ItemID:r }],
    ItemBonusTree: ['DD92E4D6', { ID:n, Flags:i, InventoryTypeSlotMask:i }],
    ItemBonusTreeNode: ['4049606F', { ID:n, ItemContext:a, ChildItemBonusTreeID:w, ChildItemBonusListID:w,
      ChildItemLevelSelectorID:w, ChildItemBonusListGroupID:i, IblGroupPointsModSetID:i, MinMythicPlusLevel:i,
      MaxMythicPlusLevel:i, ItemCreationContextGroupID:i, Flags:i, ParentItemBonusTreeID:r }],
    ItemBonus: ['79CD4525', { ID:n, Value:[i,4], ParentItemBonusListID:w, Type:a, OrderIndex:a }],
    ChallengeModeItemBonusOverride: ['C75A0165', { ID:n, ItemBonusTreeGroupID:i, DstItemBonusTreeID:i,
      Value:i, RequiredTimeEventPassed:i, RequiredTimeEventNotPassed:i, SrcItemBonusTreeID:r }]
  };
  const folder = path.join(OUT,'room-data');
  const files = new Map(require(path.join(folder,'manifest.json')).map(t => [t.tableName,t.db2FileDataID]));
  source.getVirtualFileByName = name => {
    const id = files.get(path.basename(name,'.db2'));
    assert(id, 'Missing local DB2 ID ' + name);
    return source.getFile(id, true, true, false);
  };
  source.cache.getFile = async name => {
    assert.equal(name,'ItemSparse.dbd');
    return new Buf(fs.readFileSync(path.join(folder,name)));
  };
  const tables = {};
  for (const name of ['ItemSparse', ...Object.keys(schemas)]) {
    const table = new WDC('DBFilesClient/' + name + '.db2');
    if (schemas[name]) table.loadSchema = async hash => {
      const [expected,fields] = schemas[name];
      assert.equal(hash.toUpperCase(),expected,name);
      table.idField = 'ID';
      for (const [key,type] of Object.entries(fields)) table.schema.set(key,type);
    };
    await table.parse();
    tables[name] = table.getAllRows();
  }
  return tables;
}

// Follow only the confirmed, unconditional prismatic reward in this build.
// Conditional bonuses 13534 / 13695 have alternative nodes and require
// creation context group 7. Neither those nor socketing items count.
function resolveSockets(t, rows) {
  const group = (table, key) => Map.groupBy(table.values(), row => row[key]);
  const trees = group(t.ItemXBonusTree,'ItemID');
  const overrides = group(t.ChallengeModeItemBonusOverride,'SrcItemBonusTreeID');
  const nodes = group(t.ItemBonusTreeNode,'ParentItemBonusTreeID');
  const bonus = [...t.ItemBonus.values()].filter(row => row.ParentItemBonusListID === 13668 && row.Type === 6);
  assert.equal(bonus.length,1);
  assert.deepEqual(bonus[0].Value,[1,7,0,0]);
  assert.equal(t.ItemBonusTree.get(5837).InventoryTypeSlotMask,(1 << 2) | (1 << 11));

  // Reverse lookup from the socket node avoids treating alternative paths
  // through a common child as multiple copies of the same bonus.
  const parents = group(t.ItemBonusTreeNode,'ChildItemBonusTreeID');
  function fixedTrees(slot) {
    const paths = new Map();
    function visit(node, suffix) {
      if (node.ItemContext || node.ItemCreationContextGroupID || node.Flags || node.MinMythicPlusLevel ||
          node.MaxMythicPlusLevel || node.ChildItemBonusListGroupID || node.ChildItemLevelSelectorID ||
          node.IblGroupPointsModSetID) return;
      const id = node.ParentItemBonusTreeID;
      if (paths.has(id)) return;
      const {Flags, InventoryTypeSlotMask:mask} = t.ItemBonusTree.get(id);
      if (mask && !(mask & (1 << slot))) return;
      if (Flags !== 4 && !(Flags === 0 && nodes.get(id).length === 1)) return;
      const chain = [id,...suffix];
      paths.set(id,chain);
      for (const parent of parents.get(id) || []) visit(parent,chain);
    }
    for (const node of nodes.get(5837)) if (node.ChildItemBonusListID === 13668) visit(node,[13668]);
    return paths;
  }
  const bySlot = new Map([2,11].map(slot => [slot, fixedTrees(slot)]));
  const items = {};
  const evidence = [];
  const counts = new Map();
  for (const row of rows) {
    const item = t.ItemSparse.get(row.id);
    assert(item,'Missing ItemSparse record ' + row.id);
    const native = item.SocketType.filter(Boolean);
    assert(native.every(color => color === 7),'Unexpected socket type ' + row.id);
    const paths = bySlot.get(item.InventoryType);
    let path = null;
    if (paths) {
      for (const {ItemBonusTreeID:tree} of trees.get(row.id) || []) {
        // Returning dungeons have a different tree for that season's keystone
        // rewards. Never apply a keystone override to the original legacy item.
        const replacements = (overrides.get(tree) || []).filter(o =>
          row.source === 'dungeon' && o.Value === -1 && !o.ItemBonusTreeGroupID &&
          ((row.season === 'S1' && o.RequiredTimeEventPassed === 1525 && o.RequiredTimeEventNotPassed === 1552) ||
           (row.season === 'S2' && o.RequiredTimeEventPassed === 1552 && !o.RequiredTimeEventNotPassed)));
        assert(replacements.length <= 1,'Ambiguous dungeon replacement ' + row.id);
        const target = replacements[0]?.DstItemBonusTreeID ?? tree;
        if (paths.has(target)) {
          path = (tree === target ? [] : [tree]).concat(paths.get(target));
          break;
        }
      }
    }
    const sockets = native.length + (path ? 1 : 0);
    if (counts.has(row.id)) assert.equal(counts.get(row.id),sockets,'Split seasonal data by season first');
    counts.set(row.id,sockets);
    if (!sockets) continue;
    items[row.id] = {sockets};
    evidence.push({id:row.id,season:row.season,source:row.source,slot:item.InventoryType,native:native.length,path,sockets});
  }
  return {items,evidence};
}

// The old exporter saved only the mythic effect, not four effect tiers.
// These six rows differ from the catalog. Values below follow its local
// 12.1.5.70448 snapshot (20261017-160750), including client rounding.
// At the same level the zhCN tooltip confirms which primary stats can
// apply to 270174 and 270175. Never scale this text to other item levels.
function checkedDetails(rows, items) {
  const catalog = new Map(rows.filter(r=>r.season==='S2' && r.source==='raid').map(r=>[r.id,r]));
  const tooltip = (id,ilvl) =>
    'https://nether.wowhead.com/tooltip/item/' + id + '?dataEnv=1&locale=4&ilvl=' + ilvl;
  const necklace = catalog.get(268265);
  assert.equal(necklace.name,'亚基克星藏骨匣');
  assert.equal(necklace.effect.replace(/\s/g,''),'装备：在盘卷蛇岛与烈毒之渊中，受到致命剧毒的伤害降低7%。');
  // 13668 supplies the second socket. Omitting 13987 from the tooltip
  // removes the second equip effect (237622, spell 1317582).
  const byLevel = [[289,307,52],[302,337,57],[315,367,62],[344,434,73]];
  Object.assign(items[268265],{
    stamina:{289:1309,302:1518,315:1768,344:2466},
    effectsByLevel:Object.fromEntries(byLevel.map(([level,up,down])=>[level,[
      necklace.effect.trim(),
      '装备：法术和技能有几率使一项随机副属性提高 '+up+'，其余三项各降低 '+down+'，持续 12 秒。'
    ]])),
    source:'国服手册与客户端奖励树 · 耐力及四档特效按 Wowhead 中文提示校核',
    sourceURL:tooltip(268265,'{ilvl}')+'&bonus=13668:13987'
  });

  const effects = {};
  function add(id,name,ilvl,text) {
    const row = catalog.get(id);
    assert.equal(row?.name,name,'Unexpected item for the recorded effect ' + id);
    assert.equal(row.ilvl,ilvl,'Unexpected mythic level ' + id);
    effects[id] = { ilvl, text, source:'国服手册 · 史诗档 · 12.1.5.70448，Wowhead 中文提示复核', sourceURL:tooltip(id,ilvl) };
  }
  add(270174,'呼啸枢纽神像',324,
    '装备：躲闪、招架或格挡有很高的几率唤来鼓舞之风，使你的力量或敏捷提高498点，加速提高136，持续12秒。\n如果你在15秒内没有躲闪、招架或格挡，此效果会立即触发。每1分钟只能触发一次。');
  add(270171,'超自然抗毒剂',324,
    '装备：你的治疗有很高几率向目标注入超自然抗毒剂，持续30秒，为你的盟友恢复相当于其受到的任何伤害75%的生命值，直到总计恢复291,183点生命值。');
  add(270175,'乌拉特克贪婪之心',344,
    '使用：咬下心脏，拥抱贪食的饥饿，获得479力量或敏捷，持续20秒。\n在饥饿感持续期间，每次攻击都有极高几率吞噬目标的一块血肉，造成15,989点物理伤害，并使你的力量或敏捷进一步提高53点。（1分钟30秒冷却）');
  add(270168,'剧毒狂怒之泉',344,
    '使用：引导剧毒狂怒洪流，持续2秒，对你的目标造成136万点自然伤害，并向附近的所有敌人飞溅，造成239,424点自然伤害。超过8个目标时造成的伤害降低。（4分钟冷却）');
  for (const [id,name,stat] of [[271878,'无羁深仇腿甲','爆击'],[271876,'觉醒恐牙胸甲','精通']]) {
    add(id,name,344,'装备：你的法术和技能有几率使你的'+stat+'提高377，但会使你的其他次要属性降低62，持续12秒。');
  }
  return effects;
}

async function build() {
  const preview = path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-refresh');
  const catalog = JSON.parse(fs.readFileSync(path.join(preview,'catalog.json'),'utf8'));
  const t = await readSockets(await openLocal());
  const {items,evidence} = resolveSockets(t,catalog.rows);
  assert.equal(items[268265]?.sockets,2);
  assert.equal(items[268215],undefined);
  assert.deepEqual(Object.keys(items).filter(k => items[k].sockets === 2),['249920','250247','268265']);
  assert.deepEqual(evidence.find(e=>e.id===268265).path,[6108,6005,5837,13668]);
  assert.deepEqual(evidence.find(e=>e.id===159459).path,[5953,5952,6005,5837,13668]);
  assert.deepEqual(evidence.find(e=>e.id===193708).path,[4829,5775,5743,5837,13668]);
  assert.equal(evidence.filter(e=>e.sockets===1).length,35,'Recheck slot coverage after changing the catalog');
  const effects = checkedDetails(catalog.rows,items);
  assert.ok([...t.ItemXBonusTree.values()].some(r=>r.ItemID===268265 && r.ItemBonusTreeID===6214));
  const proc = t.ItemBonusTreeNode.get(30278);
  assert.equal(proc.ParentItemBonusTreeID,6214);
  assert.equal(proc.ChildItemBonusListID,13987);
  assert.ok([...t.ItemBonus.values()].some(b=>b.ParentItemBonusListID===13987 && b.Type===23 && b.Value[0]===237622));
  const file = path.join(preview,'sockets.json');
  fs.writeFileSync(file, JSON.stringify({build:BUILD,items,effects}) + '\n');
  if (process.argv.includes('--audit')) console.table(evidence.map(e=>({...e,path:e.path?.join(' > ')})));
  console.log({build:BUILD,reviewed:catalog.rows.length,withSockets:Object.keys(items).length});
}

module.exports={openLocal,SRC,BUILD,OUT,resolveSockets,readForSocketReview};
if (require.main === module) build().catch(error=>{console.error(error);process.exitCode=1;});
