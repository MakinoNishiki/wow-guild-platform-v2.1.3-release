// Historical journal cross-reference. Read-only CN retail 71586, no network.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {auditClient}=require('../req228-collection/illusion-input.cjs');
const {SRC}=require('../req231-trading-post/check-client.cjs');
const db=path.resolve(__dirname,'../../scripts/decor/out/room-data');
const root=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-history');
const build='12.1.7.71586';
const layout=T=>{
  const {NonInlineID:n,Relation:r,String:s,Int32:i,UInt32:u,UInt16:w,Int16:h,Int8:b,UInt8:a,Float:f}=T;
  // wowdev/WoWDBDefs, same journal layouts as req228-collection/audit-coverage.cjs.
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
    Item: ['9A2A4834', { ID:n, ClassID:i, SubclassID:a, Material:a, InventoryType:b, SheatheType:a, ItemPetFoodID:i,
      Sound_override_subclassID:b, IconFileDataID:i, ItemGroupSoundsID:u, ContentTuningID:i, ModifiedCraftingReagentItemID:i,
      AmmunitionType:a, CraftingQualityID:i, ItemSquishEraID:i, RecraftReagentCountPercentage:f, OrderSource:a }],
    ItemModifiedAppearance: ['03A6C979', { ID:i, ItemID:i, ItemAppearanceModifierID:i, ItemAppearanceID:i,
      OrderIndex:i, TransmogSourceTypeEnum:a, Flags:i }],
    ItemAppearance: ['481C4281', { ID:n, DisplayType:b, ItemDisplayInfoID:i, DefaultIconFileDataID:i, UiOrder:i,
      TransmogPlayerConditionID:i }]
  }
};
async function load(source){
  assert.equal(source.build.Version,build);
  const WDC=require(path.join(SRC,'db/WDCReader.js'));
  const R=require(path.join(SRC,'buffer.js'));
  const layouts=layout(require(path.join(SRC,'db/FieldType.js')));
  const ids=new Map(require(path.join(db,'manifest.json')).map(row=>[row.tableName,row.db2FileDataID]));
  source.getVirtualFileByName=name=>source.getFile(ids.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile=async name=>{assert.equal(name,'ItemSparse.dbd');return new R(fs.readFileSync(path.join(db,name)))};
  const tables={};
  for(const name of [...Object.keys(layouts),'ItemSparse']){
    const reader=new WDC('DBFilesClient/'+name+'.db2');
    if(layouts[name]) reader.loadSchema=async hash=>{
      const [h,cols]=layouts[name];assert.equal(hash.toUpperCase(),h,name);reader.idField='ID';
      for(const [k,v] of Object.entries(cols))reader.schema.set(k,v);
    };
    await reader.parse();
    tables[name]=reader;
    console.log(name,reader.sections.filter(s=>s.isEncrypted).reduce((n,s)=>n+s.header.recordCount,0));
    if(name.startsWith("Journal")){
      const rows=Array.from(reader.getAllRows().values());
      fs.writeFileSync(path.join(root,name+'.json'),JSON.stringify(rows));
    }
  }
  return tables;
}
async function client(){
  const source=await auditClient();
  // Current WoW installations retain several revisions of the same CASC index.
  // Prefer the most recent revision in each bucket before older duplicate pointers.
  source.localIndexes.clear();
  for(const index of fs.readdirSync(source.storageDir).filter(n=>/^[0-9a-f]+\.idx$/i.test(n)).sort().reverse())
    await source.parseIndex(path.join(source.storageDir,index));
  return source;
}
module.exports={client,db,SRC,layout};
const seasons={
  df1:[1200,1202,1198,1203,1201,721,800,537,313],
  df2:[1208,1196,1204,1199,1197,1001,1022,767,68],
  df3:[1207,1209,968,1021,762,740,556,65],
  df4:[1200,1208,1207,1201,1196,1204,1199,1202,1203,1198,1197],
  tww1:[1273,1271,1274,1269,1270,1184,1182,1023,71],
  tww2:[1296,1298,1272,1268,1210,1267,1012,1178,1187],
  tww3:[1302,1185,1194,1271,1270,1267,1298,1303]
};
const all=[...new Set(Object.values(seasons).flat())];
const raids=[1200,1207,1208,1273,1296,1302];
const cached=n=>JSON.parse(fs.readFileSync(path.join(root,n+'.json'),'utf8'));
function iconOf(items,mods,id){
  // 178708 has no static Item icon or usable appearance. Client ManifestInterfaceData
  // maps the verified item/trigger icon INV_Pet_SpectralPorcupineRed.blp to 838551.
  if(id===178708)return 838551;
  const options=mods[id]||[];
  return items[id][4]||options.find(row=>row[0]===0&&row[1])?.[1]||options.find(row=>row[1])?.[1]||null;
}
async function exportImages(source){
  const {build:version,items,mods}=cached('metadata');assert.equal(version,build);
  const WDC=require(path.join(SRC,'db/WDCReader.js')),T=require(path.join(SRC,'db/FieldType.js'));
  source.getVirtualFileByName=()=>source.getFile(1375801,true,true,false);
  const table=new WDC('DBFilesClient/ManifestInterfaceData.db2');
  table.loadSchema=async hash=>{
    assert.equal(hash.toUpperCase(),'618AD009');table.idField='ID';
    table.schema.set('ID',T.NonInlineID);table.schema.set('FilePath',T.String);table.schema.set('FileName',T.String);
  };
  await table.parse();
  assert.equal(table.getRow(838551).FileName,'INV_Pet_SpectralPorcupineRed.blp');
  const art=new Set(cached('JournalInstance').filter(i=>all.includes(i.ID)).map(i=>i.LoreFileDataID));
  const bosses=new Set(cached('JournalEncounter').filter(b=>all.includes(b.JournalInstanceID)).map(b=>b.ID));
  const icons=new Set(cached('JournalEncounterItem').filter(l=>bosses.has(l.JournalEncounterID)).map(l=>iconOf(items,mods,l.ItemID)));
  const BLP=require(path.join(SRC,'casc/blp.js'));
  for(const [dir,ids] of [['art',art],['icons',icons]]){
    const out=path.join(root,dir);fs.mkdirSync(out,{recursive:true});
    let n=0,missing=[];
    for(const id of ids){
      if (!id)continue;
      const file=path.join(out,id+'.png');
      if (fs.existsSync(file))continue;
      try{
        const blp=new BLP(await source.getFile(id,false,true,false));
        const png=blp.toPNG().raw;
        assert.equal(png.toString('ascii',1,4),'PNG');
        fs.writeFileSync(file,png,{flag:'wx'});n++;
      }catch(e){if(missing.length<3)console.error(id,e.message);missing.push(id)}
    }
    console.log({dir,n,missing:missing.length,total:ids.size});
  }
}
const labels={1:'头部',2:'颈部',3:'肩部',4:'衬衣',5:'胸部',6:'腰部',7:'腿部',8:'脚',9:'手腕',10:'手部',11:'手指',12:'饰品',13:'单手',14:'副手',15:'远程',16:'背部',17:'双手',19:'战袍',20:'胸部',21:'主手',22:'副手',23:'副手',25:'远程',26:'远程'};
const weapons={0:'单手斧',1:'双手斧',2:'弓',3:'枪械',4:'单手锤',5:'双手锤',6:'长柄武器',7:'单手剑',8:'双手剑',9:'战刃',10:'法杖',13:'拳套',15:'匕首',18:'弩',19:'魔杖'};
const armor={1:'布甲',2:'皮甲',3:'锁甲',4:'板甲',5:'装饰品',6:'盾牌'};
const split={
  1209:[['永恒黎明：迦拉克隆的陨落',1,4],['永恒黎明：姆诺兹多的崛起',5,8]],
  1194:[['塔扎维什：琳彩天街',1,5],['塔扎维什：索·莉亚的宏图',6,8]],
  1178:[['麦卡贡行动：车间',5,8]]
};
function compose(){
  const {build:version,items,mods}=cached('metadata');assert.equal(version,build);
  const journal=cached('JournalInstance'),encounters=cached('JournalEncounter'),loot=cached('JournalEncounterItem');
  const links=new Map();
  for(const r of cached('JournalItemXDifficulty')){
    const a=links.get(r.JournalEncounterItemID)||[];a.push(r.DifficultyID);links.set(r.JournalEncounterItemID,a);
  }
  const instances=[];
  for(const id of all){
    const row=journal.find(i=>i.ID===id),seasonKeys=Object.keys(seasons).filter(k=>seasons[k].includes(id));
    const type=raids.includes(id)?'raid':'dungeon',expansion=seasonKeys[0].startsWith('df')?10:11;
    const art=row.LoreFileDataID;
    assert(fs.existsSync(path.join(root,'art',art+'.png')));
    for(const [name,min,max] of split[id]||[[row.Name_lang,0,99]]){
      const bosses=[];
      for(const b of encounters.filter(e=>e.JournalInstanceID===id&&e.OrderIndex>=min&&e.OrderIndex<=max).sort((a,b)=>a.OrderIndex-b.OrderIndex)){
        // Two faction-specific versions of the same encounter have the same drops.
        const boss=bosses.find(t=>t.order===b.OrderIndex&&t.name===b.Name_lang)||{id:b.ID,name:b.Name_lang,order:b.OrderIndex,items:[]};
        for(const l of loot.filter(r=>r.JournalEncounterID===b.ID)){
          const [title,c,s,slotId,,quality,era]=items[l.ItemID];
          const token=type==='raid'&&((c===15&&s===0&&/^(秘术|恐惧|崇圣|天顶)/.test(title))||(c===5&&s===2));
          if(!token&&(![2,4].includes(c)||!labels[slotId]))continue;
          const difficulties=links.get(l.ID)||[];
          // Drop links with an explicit non-keystone-only restriction do not belong in the rotation.
          if(type==='dungeon'&&difficulties.length&&!difficulties.includes(8))continue;
          if(era>=expansion)continue;
          const isDFRaid=type==='raid'&&expansion===10;
          // Priory's Bloodstained Memento was added in 11.2. The current journal
          // lists it without a season restriction. See 属性对账.md for the 11.1.7 list.
          const keys=isDFRaid&&token ? seasonKeys.filter(k=>l.DisplaySeasonID===23?k==='df4':k!=='df4')
            : id===1267 && l.ItemID===252009 ? seasonKeys.filter(k=>k!=='tww2') : seasonKeys;
          const key=l.ItemID,prior=boss.items.find(it=>it.id===key);
          if(prior){prior.journal.push(l.ID);prior.difficulties=prior.difficulties.length&&difficulties.length?[...new Set([...prior.difficulties,...difficulties])]:[];continue}
          const slot=token?'套装兑换物':labels[slotId];
          const category=token?slot:c===2?weapons[s]:[2,11,12,16,23].includes(slotId)?slot:armor[s]||slot;
          const icon=iconOf(items,mods,key);
          assert(icon && fs.existsSync(path.join(root,'icons',icon+'.png')),'Missing icon for '+key);
          const appearances=(mods[key]||[]).filter(m=>m[3]&&m[4]).map(([modifier,,source,appearance,display])=>({modifier,source,appearance,display}));
          assert(title&&category&&keys.length);
          boss.items.push({id:key,name:title,slot,category,icon,quality,difficulties,seasonKeys:keys,journal:[l.ID],appearances});
        }
        if(boss.items.length&&!bosses.includes(boss))bosses.push(boss);
      }
      assert(bosses.length);
      instances.push({id,key:String(id)+(split[id]?'-'+min:''),name,type,expansion,art,seasonKeys,bosses});
    }
  }
  const rows=instances.flatMap(i=>i.bosses.flatMap(b=>b.items));
  assert.equal(instances.length,50);
  assert.equal(new Set(instances.map(i=>i.key)).size,50);
  assert.equal(rows.length,1866);
  assert.equal(new Set(rows.map(r=>r.id)).size,1824);
  assert.deepEqual(rows.find(r=>r.id===252009)?.seasonKeys,['tww3']);
  console.log({instances:instances.length,bosses:instances.reduce((n,i)=>n+i.bosses.length,0),rows:rows.length,unique:new Set(rows.map(r=>r.id)).size,noIcon:rows.filter(r=>!r.icon).map(r=>r.id),appearances:rows.filter(r=>r.appearances.length).length});
  for(const k of Object.keys(seasons)){
    const list=instances.filter(i=>i.seasonKeys.includes(k));
    assert.equal(list.filter(i=>i.type==='dungeon').length,8);
    assert.equal(list.filter(i=>i.type==='raid').length,k==='df4'?3:1);
    for(const i of list) for(const b of i.bosses)assert(b.items.some(r=>r.seasonKeys.includes(k)),k+' '+i.name+' '+b.name);
    const included=list.flatMap(i=>i.bosses.flatMap(b=>b.items.filter(r=>r.seasonKeys.includes(k))));
    console.log(k,included.length,new Set(included.map(r=>r.id)).size);
  }
  const file=path.join(root,'archive.json');
  fs.writeFileSync(file+'.part',JSON.stringify({build,instances})+'\n');
  fs.renameSync(file+'.part',file);
}
async function run(){
  fs.mkdirSync(root,{recursive:true});
  if(process.argv.includes('--compose'))return compose();
  const source=await client();
  if(process.argv.includes("--images")) return exportImages(source);
  const t=await load(source);
  const items={};
  for(const {ItemID:id} of t.JournalEncounterItem.getAllRows().values()){
    const row=t.Item.getRow(id),s=t.ItemSparse.getRow(id);
    items[id]=[s?.Display_lang,row?.ClassID,row?.SubclassID,row?.InventoryType,row?.IconFileDataID,s?.OverallQualityID,s?.ExpansionID];
  }
  const mods={};
  for(const row of t.ItemModifiedAppearance.getAllRows().values()){
    if (!items[row.ItemID])continue;
    const a=t.ItemAppearance.getRow(row.ItemAppearanceID);
    (mods[row.ItemID]??=[]).push([row.ItemAppearanceModifierID,a?.DefaultIconFileDataID,row.ID,row.ItemAppearanceID,a?.ItemDisplayInfoID]);
  }
  fs.writeFileSync(path.join(root,'metadata.json'),JSON.stringify({build,items,mods}));
}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1});
