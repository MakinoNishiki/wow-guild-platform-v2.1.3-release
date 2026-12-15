// Local CASC only. Export a small, private operations dictionary, never client files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const base = '../design-plans/req231-trading-post/';
const {openLocal, BUILD, SRC, defs, define} = require(base+'check-client.cjs');
const {resolve, articles} = require('./req231-matches.cjs');

// WoWDBDefs/definitions/PerksActivityThreshold{,Group}.dbd for the pinned build.
const schemas = {
  ...defs,
  PerksActivityThreshold:['F25916E9','$id$ID<32>','BonusTendies<32>','OrderIndex<32>','Threshold<32>',
    '$noninline,relation$PerksActivityThresholdGroupID<32>'],
  PerksActivityThresholdGroup:['780A31D9','Name_lang','$id$ID<32>','PerksMonth<32>']
};
function itemType(item, category, name) {
  if (category===8) return name.startsWith('军械：')?'军械':'套装';
  if (category!==1) return ({2:'坐骑',3:'宠物',5:'玩具'})[category];
  if (item.ClassID===2) return ({0:'单手斧',1:'双手斧',2:'弓',3:'枪械',4:'单手锤',5:'双手锤',
    6:'长柄武器',7:'单手剑',8:'双手剑',9:'战刃',10:'法杖',13:'拳套',15:'匕首',18:'弩',19:'魔杖'})[item.SubclassID];
  if (item.ClassID===4) return ({1:'头部',3:'肩部',4:'衬衣',5:'胸部',6:'腰部',7:'腿部',8:'脚部',9:'腕部',
    10:'手部',14:'盾牌',16:'背部',19:'战袍',20:'胸部',23:'副手物品'})[item.InventoryType];
}
async function clientDictionary() {
  const source = await openLocal();
  const out = path.resolve(__dirname,'decor/out');
  const ids = new Map(require(path.join(out,'room-data/manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const BufferWrapper = require(path.join(SRC,'buffer.js'));
  source.getVirtualFileByName = n => source.getFile(ids.get(path.basename(n,'.db2')),true,true,false);
  source.cache.getFile = async n => {
    const def = schemas[path.basename(n,'.dbd')];
    return new BufferWrapper(def ? Buffer.from(define(def)) :
      fs.readFileSync(path.join(out,n==='PerksVendorItem.dbd'?'room-recheck-1123':'room-data',path.basename(n))));
  };
  async function read(name) {
    const db = new WDC('DBFilesClient/'+name+'.db2');
    await db.parse();
    return db;
  }
  const vendor = await read('PerksVendorItem'), intervals = await read('PerksVendorItemXInterval');
  const thresholds = await read('PerksActivityThreshold'), groups = await read('PerksActivityThresholdGroup');
  const items = await read('Item'), sparse = await read('ItemSparse');
  const byId = new Map(), rewards = {};
  for (const offer of vendor.getAllRows().values()) {
    const id = offer.ItemID;
    const item = items.getRow(id), name = sparse.getRow(id)?.Display_lang;
    const type = item && name && itemType(item,offer.PerksVendorCategoryID,name);
    if (!type) continue;
    const row = byId.get(id) || {id,name,type,prices:[]};
    assert.equal(row.type,type,'同一物品类型冲突 '+id);
    if (!row.prices.includes(offer.Cost)) row.prices.push(offer.Cost);
    byId.set(id,row);
  }
  // Normal sales have no month field. Only rewards have this exact join.
  for (const interval of intervals.getAllRows().values()) {
    if (!interval.PerksActivityThresholdID) continue;
    const threshold = thresholds.getRow(interval.PerksActivityThresholdID);
    const n = groups.getRow(threshold?.PerksActivityThresholdGroupID)?.PerksMonth;
    if (!Number.isInteger(n) || n<1) continue;
    const key = new Date(Date.UTC(2023,n-1,1)).toISOString().slice(0,7);
    const id = vendor.getRow(interval.PerksVendorItemID)?.ItemID;
    if (!byId.has(id)) continue;
    const list = rewards[key] ||= [];
    if (!list.includes(id)) list.push(id);
  }
  const aliases = {};
  const known = new Map(Object.keys(articles).map(m=>[m,require(base+'data/'+m+'.json')]));
  for (const [,,id,name,clientName] of resolve(known)) {
    assert.equal(byId.get(id)?.name,clientName);
    if (name!==clientName) aliases[name]=id;
  }
  assert.deepEqual(rewards['2026-12'],[249745],'客户端月份基准变化');
  return {build:BUILD,items:[...byId.values()].sort((a,b)=>a.id-b.id),aliases,rewards};
}
module.exports = {clientDictionary};
