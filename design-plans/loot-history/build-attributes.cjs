// Run locally after build-archive.cjs + build-sets.cjs. Only base stat types,
// not historical values, socket budgets, tertiary stats or proc effects.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { client, db, SRC } = require('./build-archive.cjs');
const root = path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-history');
const read = file => JSON.parse(fs.readFileSync(path.join(root,file+'.json'),'utf8'));

// StatModifier_bonusStat, same keys as scripts/verify-loot-rewards.cjs.
const primary = {3:'敏捷',4:'力量',5:'智力',7:'耐力',71:'力量 敏捷 智力',72:'力量 敏捷',73:'敏捷 智力',74:'力量 智力'};
const secondary = {32:'爆击',36:'急速',40:'全能',49:'精通'};
const statNames = (types, keys) => [...new Set(types.flatMap(type => keys[type]?.split(' ') || []))];
function base(row) {
  const types = row.StatModifier_bonusStat.filter((type,i) => type !== -1 && row.StatPercentEditor[i] > 0);
  return {primary:statNames(types,primary), secondary:statNames(types,secondary)};
}
async function run() {
  const source = await client(), archive = read('archive'), sets = read('sets');
  assert.equal(source.build.Version,'12.1.7.71586');
  assert.equal(archive.build,source.build.Version);
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const R = require(path.join(SRC,'buffer.js'));
  const fileID = require(path.join(db,'manifest.json')).find(r => r.tableName==='ItemSparse').db2FileDataID;
  source.getVirtualFileByName = name => {
    assert.equal(path.basename(name),'ItemSparse.db2');
    return source.getFile(fileID,true,true,false);
  };
  source.cache.getFile = async name => {
    assert.equal(name,'ItemSparse.dbd');
    return new R(fs.readFileSync(path.join(db,name)));
  };
  const sparse = new WDC('DBFilesClient/ItemSparse.db2');
  await sparse.parse();
  const rows = {};
  const ids = new Set(archive.instances.flatMap(i => i.bosses.flatMap(b => b.items))
    .filter(t => t.slot!=='套装兑换物').map(t => t.id));
  const pieces = sets.flatMap(s => s.pieces);
  assert.equal(new Set(pieces.map(p=>p.id)).size,585);
  for (const p of pieces) ids.add(p.id);
  const reviewed = read('../loot-refresh/reviewed-B').filter(t => t.slot!=='套装兑换物');
  for (const t of reviewed) ids.add(Number(t.official_item_id));
  for (const id of ids) {
    assert(Number.isSafeInteger(id) && id>0);
    const row = sparse.getRow(id);
    assert(row,'Missing ItemSparse ' + id);
    rows[id] = base(row);
  }
  for (const piece of pieces) {
    const row = rows[piece.id];
    assert(row.primary.includes('耐力') && row.secondary.length > 0, 'Unresolved set piece ' + piece.id);
  }
  // The reviewed 12.x snapshot stores stamina separately. Require parity for
  // every known base type before using the same extractor for older items.
  for (const {official_item_id:id, primary_stats, secondary_stats} of reviewed) {
    const row = rows[id];
    assert.deepEqual(new Set(row.primary.filter(k=>k!=='耐力')),new Set(primary_stats || []),'Primary ' + id);
    assert.deepEqual(new Set(row.secondary),new Set(secondary_stats || []),'Secondary ' + id);
  }
  const empty = Object.values(rows).filter(r=>!(r.primary.length || r.secondary.length)).length;
  const unknown = new Set();
  for (const id of ids) {
    for (const type of sparse.getRow(id).StatModifier_bonusStat) {
      if (type !== -1 && !primary[type] && !secondary[type]) unknown.add(type);
    }
  }
  console.log({ids:ids.size, pieces:pieces.length, reviewed:reviewed.length, empty, omittedTypes:[...unknown]});
  const target = path.join(root,'attributes.json'), json = JSON.stringify(rows);
  if (!fs.existsSync(target) || fs.readFileSync(target,'utf8')!==json) fs.writeFileSync(target,json);
}
if (require.main===module) run().catch(e => {console.error(e);process.exitCode=1});
