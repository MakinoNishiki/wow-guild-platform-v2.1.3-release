// Run after history-outfits. Use exact item/set/appearance links and publish
// groups only when every member has an independently verified display.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {folder}=require('./models.cjs');
const {openLocal,BUILD}=require('./check-client.cjs');
const {tableReader,resolveDisplays,groupFiles}=require('./scan-appearances.cjs');
const {render,publish}=require('./history-models.cjs');
async function main(){
  const input=require(path.join(folder,'history-worn','inputs.json'));
  assert.equal(input.build,BUILD);
  const source=await openLocal(),read=tableReader(source);
  const items=await read('Item');
  const slots={0:'单手斧',1:'双手斧',2:'弓',3:'枪械',4:'单手锤',5:'双手锤',6:'长柄武器',7:'单手剑',8:'双手剑',9:'战刃',10:'法杖',13:'拳套',15:'匕首',18:'弩',19:'魔杖'};
  const groups=[],pieces=[];
  for(const offer of input.offers){
    if(offer.type!=='军械'||offer.reason!=='unsupported-set-piece'||!offer.setId||!offer.pieces?.length) continue;
    const parts=offer.pieces.map(p=>{
      const item=items.getRow(p.itemId);
      const part=item?.ClassID===2?slots[item.SubclassID]:({14:'盾牌',23:'副手物品'})[item?.InventoryType];
      return {itemId:p.itemId,name:p.name,expected:p.appearanceId,part,parentId:offer.id};
    });
    if(parts.some(p=>!p.itemId||!p.expected||!p.part||!p.name))continue;
    groups.push({offer,parts});pieces.push(...parts);
  }
  const components=await resolveDisplays(read,pieces);
  const files=groupFiles(await read('ModelFileData'),new Set(components.map(c=>c.modelResourceId)));
  const textures=groupFiles(await read('TextureFileData'),new Set(components.map(c=>c.materialResourceId)),true);
  for(const c of components){
    c.modelIds=files.get(c.modelResourceId)||[];
    c.textureIds=c.materialResourceId?textures.get(c.materialResourceId)||[]:[];
  }
  const seen=new Map(),rows=[],appearances=[];
  for(const {offer,parts} of groups){
    if(parts.some(p=>p.expected!==p.appearanceId)){console.log(offer.name,'部件配色尚未核实');continue}
    const results=[];
    for(const p of parts) {
      try{results.push(await render(source,p,seen))}
      catch(e){if(e.code!=='ERR_ASSERTION')throw e;results.push(e.message)}
    }
    console.log(offer.name,results);
    if(!results.every(x=>x==='ready'))continue;
    appearances.push(...parts);
    const refs=parts.map(p=>({itemId:p.itemId,name:p.name,slot:p.part,appearanceId:p.appearanceId,sha256:p.sha256}));
    for(const ref of input.entries.filter(r=>r.id===offer.id))rows.push({...ref,setId:offer.setId,pieces:refs});
  }
  console.log(rows.length,'listings');
  if(process.argv.includes('--write')){
    const file='groups.json';
    const full=path.join(folder,'history-models',file);
    if(require('node:fs').existsSync(full))for(const r of require(full).rows)
      assert(rows.some(next=>next.month===r.month&&next.index===r.index&&next.id===r.id));
    publish(file,Buffer.from(JSON.stringify({build:BUILD,rows,appearances})));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
