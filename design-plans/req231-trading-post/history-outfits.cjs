// Offline links for history-worn.cjs. Full-name, category and unique-ID checks
// precede set decomposition. A set ID is never used to stand in for a piece.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {BUILD, openLocal, SRC, defs, define} = require('./check-client.cjs');
const {tableReader, resolveDisplays, groupFiles} = require('./scan-appearances.cjs');
const {folder} = require('./models.cjs');
const {vendorIndex,sameType} = require('./history-icons.cjs');
const {catalog} = require('./history-models.cjs');
const {scan} = require('../req229-dressing-room/clothes.cjs');
const root = path.join(folder,'history-worn');
const slots = {1:'头部',3:'肩部',4:'衬衣',5:'胸部',6:'腰部',7:'腿部',8:'脚部',9:'腕部',10:'手部',
  16:'背部',19:'战袍',20:'胸部'};
const aliases = {'腿部/腿部':'腿部','靴子':'脚部','背部/披风':'背部','披风':'背部'};
// Month copy disagrees with the retail inventory slot. Keep the source type
// for row validation; use only checked full-name + ID + client-slot matches.
const corrections = [
  {name:'热带晨曦裹腕',id:221527,type:'腕部',clientType:'手部'},
  {name:'砖红沙丘布背心',id:262862,type:'腿部',clientType:'胸部'}
];

const setName = name=>name.replace(/^(套装|军械)：/,'');
// The item and its TransmogSet can have different translations. Use the
// retail unlock effect, not a colour synonym, to resolve the set. Item effect
// layouts match history-creatures.cjs. SpellEffect is read from the local DBD.
async function unlocks(WDC,read,audit) {
  const types = require(path.join(SRC,'db/FieldType.js'));
  const anchors = new Map([[249736,5238],[249745,5239],[257971,5338],[257978,5343],[284016,5949]]);
  const wanted = new Set([...anchors.keys(),...audit.filter(r=>r.status==='set-needs-components').map(r=>r.id)]);
  const x = new WDC('DBFilesClient/ItemXItemEffect.db2');
  x.loadSchema = async hash=>{
    assert.equal(hash,'96F083AD');
    x.idField='ID';
    x.schema.set('ID',types.NonInlineID);
    x.schema.set('effect',types.UInt32);
    x.schema.set('item',types.Relation);
  };
  const y = new WDC('DBFilesClient/ItemEffect.db2');
  y.loadSchema = async hash=>{
    assert.equal(hash,'4CA77678');
    y.idField='ID';
    y.schema.set('ID',types.NonInlineID);
    for (let i=0;i<9;i++) y.schema.set(i===6?'spell':'unused'+i,types.UInt32);
  };
  await x.parse();
  await y.parse();
  const spells = new Map();
  for (const row of x.getAllRows().values()) {
    if (!wanted.has(row.item)) continue;
    const spell = y.getRow(row.effect)?.spell;
    if (!spell) continue;
    if (!spells.has(spell)) spells.set(spell,new Set());
    spells.get(spell).add(row.item);
  }
  const effects = await read('SpellEffect');
  const links = new Map();
  // Resolve only the linked records rather than decoding every game spell.
  for (const section of effects.sections) {
    if (section.isEncrypted || !section.relationshipMap) continue;
    for (const [index,spell] of section.relationshipMap) {
      if (!spells.has(spell)) continue;
      const effect = effects.getRow(section.idList[index]);
      assert.equal(effect.SpellID,spell);
      if (effect.Effect!==255) continue;
      const setId = effect.EffectMiscValue[0];
      assert(Number.isSafeInteger(setId) && setId>0);
      for (const itemId of spells.get(spell)) {
        const other = links.get(itemId);
        assert(!other || other.setId===setId,'Conflicting set links for '+itemId);
        links.set(itemId,{setId,spell});
      }
    }
  }
  for (const [id,set] of anchors) assert.equal(links.get(id)?.setId,set,'Check set linkage '+id);
  return links;
}

async function setLookup(source,audit) {
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const BufferWrapper = require(path.join(SRC,'buffer.js'));
  const get = source.cache.getFile;
  source.cache.getFile = async name=>{
    if (name==='SpellEffect.dbd') return new BufferWrapper(fs.readFileSync(
      path.resolve(__dirname,'../../scripts/decor/out/room-recheck-1123',name)));
    const schema = defs[path.basename(name,'.dbd')];
    return schema ? new BufferWrapper(Buffer.from(define(schema))) : get(name);
  };
  async function read(name) {
    const db = new WDC('DBFilesClient/'+name+'.db2');
    await db.parse();
    return db;
  }
  const unlocked = await unlocks(WDC,read,audit);
  const sets = await read('TransmogSet');
  const links = await read('TransmogSetItem');
  const items = await read('Item');
  const sparse = await read('ItemSparse');
  // Inline IDs require scanning the table for every getRow. Index once before
  // resolving hundreds of set pieces across multiple years.
  const mods = (await read('ItemModifiedAppearance')).getAllRows();
  const byName = new Map(), bySet = new Map();
  const wanted = new Set(audit.filter(r=>r.status==='set-needs-components').map(r=>setName(r.name)));
  const setIds = new Set([...unlocked.values()].map(v=>v.setId));
  for (const set of sets.getAllRows().values()) {
    if (!wanted.has(set.Name_lang)) continue;
    if (!byName.has(set.Name_lang)) byName.set(set.Name_lang,[]);
    byName.get(set.Name_lang).push(set.ID);
  }
  for (const link of links.getAllRows().values()) {
    const id = link.TransmogSetID;
    if (!setIds.has(id)) continue;
    if (!bySet.has(id)) bySet.set(id,[]);
    const mod = mods.get(link.ItemModifiedAppearanceID);
    const item = mod && items.getRow(mod.ItemID);
    bySet.get(id).push({itemId:mod?.ItemID, appearanceId:mod?.ItemAppearanceID,
      name:mod && sparse.getRow(mod.ItemID)?.Display_lang, part:slots[item?.InventoryType]});
  }
  return offer=>{
    const candidates = byName.get(setName(offer.name))||[];
    const match = unlocked.get(offer.id);
    if (!match) return 'no-unlock-effect';
    if (candidates.length && !candidates.includes(match.setId)) return 'conflicting-set';
    offer.setId = match.setId;
    offer.unlockSpell = match.spell;
    offer.clientSetName = sets.getRow(offer.setId)?.Name_lang;
    if (!offer.clientSetName) return 'set-not-found';
    offer.pieces = bySet.get(offer.setId)||[];
    if (!offer.pieces.length) return 'empty-set';
    if (offer.pieces.some(p=>!p.name || !p.part || !p.itemId || !p.appearanceId)) return 'unsupported-set-piece';
  };
}

async function prepare(source) {
  const vendor = await vendorIndex(source);
  const {audit} = catalog(vendor);
  for (const correction of corrections) {
    const {name,id,type,clientType} = correction;
    const candidates = vendor.get(name)||[];
    assert(candidates.length && candidates.every(r=>r.item.ID===id && sameType(clientType,r)),
      'Check retail slot for '+name);
    const matches = audit.filter(r=>r.name===name && r.type===type && !r.id);
    assert(matches.length,'Recheck source slot for '+name);
    for (const entry of matches) Object.assign(entry,{id,clientType,status:'checked-retail-slot'});
    console.log(id,name,type,'->',clientType,matches.length);
  }
  const models = JSON.parse(fs.readFileSync(path.join(folder,'history-models','map.json'),'utf8'));
  assert.equal(models.build,BUILD);
  const done = new Set(models.rows.map(r=>r.id));
  const byId = new Map(), entries = [];
  const findSet = await setLookup(source,audit);
  for (const {id,name,type,month,index,status,clientType} of audit) {
    if (!id || done.has(id) || (status!=='set-needs-components' && !Object.values(slots).includes(aliases[type]||type))) continue;
    entries.push({month,index,name,type,id,clientType});
    if (byId.has(id)) continue;
    const offer = {id,name,type};
    byId.set(id,offer);
    if (status==='set-needs-components') offer.reason = findSet(offer);
    else offer.pieces = [{itemId:id,name,part:clientType||aliases[type]||type}];
  }
  const items = new Map();
  for (const offer of byId.values()) {
    if (offer.reason) continue;
    for (const {itemId,name,part} of offer.pieces) {
      if (items.has(itemId)) assert.equal(items.get(itemId).part,part);
      else items.set(itemId,{itemId,name,part,parentId:offer.setId ? offer.id : null});
    }
  }
  const read = tableReader(source);
  const rows = [...items.values()];
  const components = await resolveDisplays(read,rows);
  const files = groupFiles(await read('ModelFileData'),new Set(components.map(c=>c.modelResourceId)));
  const colors = groupFiles(await read('TextureFileData'),new Set(components.map(c=>c.materialResourceId)),true);
  for (const c of components) {
    c.modelIds = files.get(c.modelResourceId)||[];
    c.textureIds = c.materialResourceId ? colors.get(c.materialResourceId)||[] : [];
  }
  const offers = [...byId.values()];
  for (const o of offers) {
    if (o.reason) continue;
    for (const p of o.pieces) {
      const row = items.get(p.itemId);
      if (!row.displayId || (o.setId && row.appearanceId!==p.appearanceId)) o.reason = 'unverified-display';
    }
    if (!o.reason && new Set(o.pieces.map(p=>p.part)).size!==o.pieces.length) o.reason='alternate-parts';
  }
  const clothes = await scan({source,rows,additionalSlots:{腕部:[9,[]],战袍:[19,[12]]}});
  return {build:BUILD,entries,offers,rows,clothes};
}
function publish(file,json) {
  fs.mkdirSync(root,{recursive:true});
  const dest = path.join(root,file), tmp = dest+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(json),{flag:'wx'});
  fs.renameSync(tmp,dest);
}
module.exports = {prepare,publish,root,setLookup,slots};
if (require.main===module) openLocal().then(prepare).then(data=>{
  console.log(data.entries.length,'entries',data.offers.length,'offers',data.rows.length,'pieces');
  if (process.argv.includes('--write')) publish('inputs.json',data);
}).catch(error=>{console.error(error);process.exitCode=1});
