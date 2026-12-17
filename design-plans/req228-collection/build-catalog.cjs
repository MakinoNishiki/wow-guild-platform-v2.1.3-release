// REQ-228. CN retail only. No server calls. --scan optionally compares an explicitly supplied guide export.
// Without --write, compare with catalog.json. --icons also verifies (or exports) WebP files.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {openLocal, SRC, BUILD} = require('../req231-trading-post/check-client.cjs');
const {tableReader} = require('../req231-trading-post/scan-appearances.cjs');
const {encode} = require('../req231-trading-post/icons.cjs');
const {outsideCheckout} = require('../../lib/trading-post/release.cjs');
const {readJournal,getSampleModes} = require('./audit-coverage.cjs');
const root = path.resolve(__dirname,'../..');
const write = process.argv.includes('--write');
// In-game adventure guide export checked independently. See sources.md.
const fourModes = [280799,281056,281239,281236,281238,281235,281029,280617,281215,280835];
const order = [...fourModes,281213,281615,284159];
const slots = {1:'头部',5:'胸部',7:'腿部',10:'手部',11:'手指',12:'饰品',13:'单手',17:'双手'};
const types = {'2/8':'双手剑','2/7':'单手剑','4/4':'板甲','4/3':'锁甲','4/2':'皮甲','4/1':'布甲','20/0':'家宅装饰'};

async function readItems(source) {
  const get = tableReader(source);
  const items = await get('Item'), appearances = await get('ItemAppearance');
  const modified = (await get('ItemModifiedAppearance')).getAllRows();
  const Data = require(path.join(SRC,'buffer.js'));
  const toySchema = ['COLUMNS','locstring SourceText_lang','int ID','int ItemID','int Flags','int SourceTypeEnum',
    '', 'LAYOUT 821B5D20','BUILD '+BUILD,'SourceText_lang','$id$ID<32>','ItemID<32>','Flags<32>','SourceTypeEnum<8>',''].join('\n');
  source.cache.getFile = async name => {
    if(name === 'Toy.dbd') return new Data(Buffer.from(toySchema));
    assert.equal(name,'ItemSparse.dbd');
    return new Data(fs.readFileSync(path.join(root,'scripts/decor/out/room-data',name)));
  };
  const sparse = await get('ItemSparse');
  const toy = await get('Toy');
  const toys = new Map([...toy.getAllRows().values()].map(row => [row.ItemID,row]));
  return {items,appearances,modified,sparse,toys};
}

async function build(source) {
  const j = await readJournal(source);
  const instance = j.JournalInstance.get(1324);
  const expansion = j.JournalTier.get(516).Name_lang;
  assert([...j.JournalTierXInstance.values()].some(x=>x.JournalTierID===516 && x.JournalInstanceID===instance.ID));
  const encounters = [...j.JournalEncounter.values()].filter(e=>e.JournalInstanceID===instance.ID);
  assert.deepEqual(encounters.map(x=>x.ID),[2896]);
  const boss = encounters[0].Name_lang;
  const rows = [...j.JournalEncounterItem.values()];
  const loot = rows.filter(row=>row.JournalEncounterID===2896);
  assert.deepEqual(loot.map(row=>row.ItemID).sort(),[...order].sort());
  const modes = await getSampleModes(source,j);
  assert.deepEqual(modes.map(m=>m.modifier),[4,0,1,3]);
  const {items,appearances,modified,sparse,toys} = await readItems(source);
  assert.equal(toys.get(281615).ID,1767);
  assert.equal(toys.get(284159).ID,1775);
  assert.match(toys.get(284159).SourceText_lang,/基希克斯.*史诗/);
  const mods = [...modified.values()].filter(m=>modes.some(mode=>mode.modifier===m.ItemAppearanceModifierID));
  const relevant = mods.filter(m=>order.includes(m.ItemID));
  const looks = new Set(relevant.map(m=>m.ItemAppearanceID));
  const same = mods.filter(m=>looks.has(m.ItemAppearanceID) && !order.includes(m.ItemID) && sparse.getRow(m.ItemID)?.Display_lang);
  function others(mod) {
    return same.filter(row=>row.ItemAppearanceID===mod.ItemAppearanceID && row.ItemAppearanceModifierID===mod.ItemAppearanceModifierID)
      .map(row=>{
        const id = row.ItemID, name = sparse.getRow(id).Display_lang;
        const from = rows.filter(x=>x.ItemID===id);
        assert(from.length<=1,'Review multiple journal sources for '+id);
        const e = j.JournalEncounter.get(from[0]?.JournalEncounterID);
        return {id,name,source:row.ID,raid:j.JournalInstance.get(e?.JournalInstanceID)?.Name_lang??null,boss:e?.Name_lang??null};
      }).sort((a,b)=>a.id-b.id);
  }
  const list = order.map(id=>{
    const item = items.getRow(id), name = sparse.getRow(id).Display_lang;
    const journal = loot.find(row=>row.ItemID===id).ID;
    const restrictions = [...j.JournalItemXDifficulty.values()].filter(r=>r.JournalEncounterItemID===journal);
    assert.deepEqual(restrictions.map(r=>r.DifficultyID),id===284159?[233]:[]);
    const slot = slots[item.InventoryType]??null;
    const type = toys.has(id)?'玩具':item.InventoryType===11?'戒指':item.InventoryType===12?'饰品':types[item.ClassID+'/'+item.SubclassID];
    assert(name && type,'Unexpected item '+id);
    const variants = [];
    let icon = item.IconFileDataID;
    for(const {difficulty,modifier,id:mode} of modes) {
      if(!fourModes.includes(id) && !restrictions.some(r=>r.DifficultyID===mode)) continue;
      if(![1,5,7,10,13,17].includes(item.InventoryType)) {
        variants.push({difficulty});
        continue;
      }
      const found = relevant.filter(row=>row.ItemID===id && row.ItemAppearanceModifierID===modifier);
      assert.equal(found.length,1,'Missing or ambiguous appearance for '+id+' / '+modifier);
      const mod = found[0], look = appearances.getRow(mod.ItemAppearanceID);
      icon ||= look.DefaultIconFileDataID;
      assert.equal(icon,look.DefaultIconFileDataID);
      variants.push({difficulty,source:mod.ID,appearance:mod.ItemAppearanceID,modifier,display:look.ItemDisplayInfoID,others:others(mod)});
    }
    assert(icon>0);
    return {id,name,slot,type,boss,icon,journal,variants};
  });
  const model = list.flatMap(i=>i.variants).filter(v=>v.source);
  assert.equal(model.length,24);
  assert.equal(new Set(model.map(v=>v.appearance)).size,24);
  assert.equal(model.flatMap(v=>v.others).length,28);
  assert.equal(model.flatMap(v=>v.others).filter(o=>o.raid && o.boss).length,12);
  return {build:BUILD,raid:instance.Name_lang,expansion,bosses:[boss],difficulties:modes.map(m=>m.difficulty),items:list};
}

// Optional independent check against the 2026-10-17 WJDC 1.0.28 guide export.
// Read the data using the project's parser, never run a SavedVariables Lua file.
function checkScan(data, file) {
  assert(file && fs.statSync(file).isFile(), 'Missing guide export');
  const query = `import json, sys
from wjdc_convert import parse_saved_variables
d = parse_saved_variables(sys.argv[1])
rows = [[i['id'], i['name'], i['iconID'], i.get('ilvl_tiers')]
        for r in d['raids'] if r['instance'] == sys.argv[2]
        for b in r['bosses'] if b['boss'] == sys.argv[3] for i in b['loot']]
print(json.dumps([d['meta']['build'], sorted(rows)]))`;
  const result = execFileSync('python',['-B','-X','utf8','-c',query,path.resolve(file),data.raid,data.bosses[0]],
    {encoding:'utf8',windowsHide:true,cwd:path.join(root,'scripts')});
  const historical = {lfr:285,normal:298,heroic:311,mythic:324};
  const expected = data.items.filter(i=>i.id!==284159).map(i=>[i.id,i.name,i.icon,fourModes.includes(i.id)?historical:null]);
  assert.deepEqual(JSON.parse(result),['70448',expected.sort((a,b)=>a[0]-b[0])]);
  console.log('WJDC 70448 matched',expected.length,'items');
}

async function main() {
  const source = await openLocal();
  const data = await build(source);
  const scan = process.argv.indexOf('--scan');
  if(scan!==-1) checkScan(data,process.argv[scan+1]);
  if(process.argv.includes('--icons')) {
    const out = path.join(process.env.LOCALAPPDATA,'WoWButler','preview','req228',BUILD,'icons');
    if(write) fs.mkdirSync(out,{recursive:true});
    outsideCheckout(root,fs.realpathSync.native(out));
    for(const {icon} of data.items) {
      const target = path.join(out,icon+'.webp');
      const {bytes} = await encode(source,icon);
      if(write && !fs.existsSync(target)) fs.writeFileSync(target,bytes,{flag:'wx'});
      assert(bytes.equals(fs.readFileSync(target)), 'Icon differs at '+icon);
    }
  }
  const file = path.join(__dirname,'catalog.json');
  if(write) fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),data);
  console.log(BUILD,data.raid,data.items.length,'items',data.items.flatMap(i=>i.variants).filter(v=>v.source).length,'appearances');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
