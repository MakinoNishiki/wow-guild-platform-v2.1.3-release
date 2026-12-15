// CN retail. Read only the local game cache. Put derived metadata outside Git.
'use strict';
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const shop='../design-plans/req231-trading-post/';
const {BUILD,openLocal}=require(shop+'check-client.cjs');
const {vendorIndex}=require(shop+'history-icons.cjs');
const {setLookup,slots}=require(shop+'history-outfits.cjs');
const {folder}=require(shop+'models.cjs');
const {tableReader,resolveDisplays,groupFiles}=require(shop+'scan-appearances.cjs');
const {scan}=require('../design-plans/req229-dressing-room/clothes.cjs');
const out=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','req231-expansion','wardrobe-v3');
const prev=path.resolve(folder,'../../req229',BUILD);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const save=(file,data)=>fs.writeFileSync(path.join(out,file),JSON.stringify(data));

async function main(){
  // Resolve the verified cloak component before reading the broader catalog.
  // A bundle unlocks it, but it is not a separately priced monthly sale.
  const pack=read(path.join(out,'../hands/233359.json'));
  const piece=pack.pieces.find(p=>p.itemId===233274&&p.slot==='背部');
  assert(pack.id===233359&&piece&&piece.name==='蒸汽动力碧绿披风');
  const source=await openLocal();
  const vendor=await vendorIndex(source);
  const all=[2024,2025,2026].flatMap(y=>require(shop+'data/archive-'+y+'.json'));
  const inputs=read(path.join(folder,'history-worn/inputs.json'));
  const old=read(path.join(folder,'history-models/map.json'));
  const current=read(path.join(prev,'public/index.json'));
  for(const data of [inputs,old,current])assert.equal(data.build,BUILD);
  const known=new Set(current.offers.map(o=>o.id));
  const aliases={'背部/披风':'背部',披风:'背部',靴子:'脚部','腿部/腿部':'腿部'};
  const entries=inputs.entries.concat(old.rows.filter(r=>Object.values(slots).includes(aliases[r.type]||r.type)));
  for(const {month,items,rewards} of all) {
    for(const [index,{id,name,type}] of [...items,...rewards].entries()) {
      if(!known.has(id)&&(type==='套装'||Object.values(slots).includes(aliases[type]||type))) {
        entries.push({month,index:index<items.length?index:items.length-index-1,name,type,id});
      }
    }
  }
  const offers=[...new Map(entries.map(({name,type,id})=>[id,{id,name,type}])).values()];
  if(!offers.some(o=>o.id===piece.itemId))offers.push({id:piece.itemId,name:piece.name,type:piece.slot});
  for(const o of offers)if(o.type==='套装')o.status='set-needs-components';
  const findSet=await setLookup(source,offers);
  const get=tableReader(source), items=await get('Item');
  const byId=new Map([...vendor.entries()].flatMap(([name,rows])=>rows.map(r=>[r.item.ID,name])));
  const parts=new Map();
  for(const o of offers){
    if(o.status==='set-needs-components') {
      o.reason=findSet(o);
      delete o.status;
      if(o.reason)continue;
    }else{
      const part=slots[items.getRow(o.id)?.InventoryType];
      if(!part){o.reason='unsupported inventory';continue}
      o.pieces=[{itemId:o.id,name:byId.get(o.id)||o.name,part}];
    }
    for(const {itemId,part,name} of o.pieces){
      const inventory=items.getRow(itemId)?.InventoryType;
      assert.equal(slots[inventory],part);
      if(!parts.has(itemId))parts.set(itemId,{itemId,name,part,parentId:o.setId?o.id:null,inventory});
    }
  }
  const rows=[...parts.values()];
  const components=await resolveDisplays(get,rows);
  const files=groupFiles(await get('ModelFileData'),new Set(components.map(c=>c.modelResourceId)));
  const colors=groupFiles(await get('TextureFileData'),new Set(components.map(c=>c.materialResourceId)),true);
  for(const c of components) {
    c.modelIds=files.get(c.modelResourceId)||[];
    c.textureIds=c.materialResourceId?colors.get(c.materialResourceId)||[]:[];
  }
  for(const row of (await get('ItemModifiedAppearance')).getAllRows().values()){
    const p=parts.get(row.ItemID);
    if(!p||row.ItemAppearanceModifierID!==0||row.ItemAppearanceID!==p.appearanceId)continue;
    if(!p.source||row.ID<p.source)p.source=row.ID;
  }
  for(const o of offers) {
    if(o.reason)continue;
    for(const p of o.pieces) {
      const row=parts.get(p.itemId);
      if(!row.source||!row.displayId||(o.setId&&row.appearanceId!==p.appearanceId))o.reason='unverified-display';
    }
    if(!o.reason&&new Set(o.pieces.map(p=>p.part)).size!==o.pieces.length)o.reason='alternate-parts';
  }
  const clothes=await scan({source,rows,additionalSlots:{腕部:[9,[]],战袍:[19,[12]]}});
  fs.mkdirSync(out,{recursive:true});
  save('inputs.json',{build:BUILD,entries,offers,rows,clothes});
  console.log({out,rows:rows.length,offers:offers.length,entries:entries.length});
}
module.exports={out,prev,read,save};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
