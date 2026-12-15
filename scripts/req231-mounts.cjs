// REQ-231. Run scripts/preview-req231.cjs on loopback for the viewer JS,
// then node scripts/req231-mounts.cjs --write. Never overwrite published files.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const shop = '../design-plans/req231-trading-post/';
const {openLocal,BUILD} = require(shop+'check-client.cjs');
const {vendorIndex,sameType,months} = require(shop+'history-icons.cjs');
const {tables,resolve,geometry,staticGlow} = require(shop+'history-creatures.cjs');
const {run:render} = require(shop+'archive-posters.cjs');
const {packStaticGroups} = require('./decor/export_catalog_models.cjs');
const {outsideCheckout} = require('../lib/trading-post/release.cjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (file,data) => fs.writeFileSync(file,JSON.stringify(data,null,2),{flag:'wx'});
const creature = item => item.type==='坐骑'||item.type==='宠物';
const app = path.join(process.env.LOCALAPPDATA,'WoWButler');
const archive = [2024,2025,2026].flatMap(y=>require(shop+'data/archive-'+y+'.json'));
const all = archive.flatMap(({month,items,rewards})=>[...items,...rewards].map(({name,id,type})=>({month,name,id,type})));

function identify(vendor,{name,type,id}) {
  // The January 2026 announcement uses a mount name instead of its reins.
  const key = id===212631 && name==='夺目日冕雌孔雀' ? '夺目日冕孔雀的缰绳' : name;
  const matches = (vendor.get(key)||[]).filter(row=>sameType(type,row));
  const distinctItemIds = [...new Set(matches.map(x=>x.item.ID))];
  assert.equal(distinctItemIds.length,1,'ambiguous vendor item '+key);
  if (id) assert.equal(distinctItemIds[0],id,key);
  const icons = [...new Set(matches.flatMap(x=>[...x.icons]))];
  return {id:distinctItemIds[0],distinctItemIds,icons,category:matches[0].category};
}

function originals(vendor,prev) {
  const extra=[],rewards=[];
  const mapped = new Set(prev.archive.map(([m,i])=>m+':'+i));
  for (const month of months) {
    const data = require(shop+'data/'+month+'.json');
    for (const [index,item] of data.items.entries()) {
      const {name,type} = item;
      if (item.id || mapped.has(month+':'+index) || !creature(item) && type!=='玩具') continue;
      const {id,category,distinctItemIds,icons} = identify(vendor,item);
      const references = all.filter(x=>x.name===name && x.type===type).map(x=>({month:x.month,id:x.id}));
      assert(references.every(x=>x.id===id),'archive item mismatch '+name);
      const pastIcon = prev.pastIcons.find(([m,i])=>m===month&&i===index)?.[2];
      if (pastIcon) assert(icons.includes(pastIcon),'icon mismatch '+name);
      extra.push({month,index,id,name,type,evidence:{
        build:BUILD,source:'PerksVendorItem.ItemID + ItemSparse.Display_lang + PerksVendorCategoryID',
        category,distinctItemIds,icons,pastIcon,references}});
    }
    for (const item of data.rewards.filter(creature)) {
      const {id} = identify(vendor,item);
      rewards.push({month,id,name:item.name,type:item.type});
    }
  }
  return {extra,rewards};
}

async function group(source,db,dir,rows) {
  const folder = path.join(dir,'models'), cache = path.join(dir,'texture');
  for (const dest of [folder,cache]) fs.mkdirSync(dest,{recursive:true});
  const problems=[],looks=[];
  for (const {name,type,id} of new Map(rows.map(x=>[x.id,x])).values()) {
    const variant = id===190231 ? {display:104779,condition:95517} : undefined;
    const look = resolve(db,id,type,variant);
    if (variant) assert.deepEqual(look.variants,[[104779,95517],[104786,95542]]);
    if (id===238942 && look.display===127826 && !look.colors.some(Boolean)) {
      // Four alternate displays use the same mesh with incompatible skins.
      // Never guess one from the model ID or replace the official picture.
      problems.push({name,type,id,reason:'missing-texture'});
      continue;
    }
    const part = await geometry(source,look);
    const glb = staticGlow(await packStaticGroups(source,[part],cache),part.parts);
    assert(glb.toString('ascii',0,4)==='glTF' && glb.readUInt32LE(8)===glb.length);
    fs.writeFileSync(path.join(folder,id+'.glb'),glb,{flag:'wx'});
    looks.push({name,type,...look,bytes:glb.length,sha256:hash(glb)});
  }
  const port=Number(process.env.REVIEW_PORT||55751);
  assert(Number.isInteger(port) && port>0 && port<=65535);
  const files=new Map(looks.map(x=>[x.id,'.']));
  await render({base:'http://127.0.0.1:'+port+'/',folder,files,rows:looks});
  for (const row of looks) {
    const pic=fs.readFileSync(path.join(folder,row.id+'.jpg'));
    assert.equal(pic.readUInt16BE(0),0xffd8);
    row.poster={bytes:pic.length,sha256:hash(pic)};
  }
  save(path.join(dir,'audit.json'),{build:BUILD,rows,looks,problems});
  console.log(dir,'listings',rows.length,'models',looks.length,'not exported',problems);
}

async function main() {
  assert(process.argv.includes('--write'),'pass --write to create an isolated preview outside Git');
  // The expansion is a delta against v3.10.1, even after the active release changes.
  const old = fs.readFileSync(path.join(app,'releases','trading-post-'+BUILD+'-588f5f1bcc0d','models.json'));
  assert.equal(hash(old),'922cd932c8abdcd0bbcf1c143063dd575103cf5ac61e88ccfcdf09a67b4d7369');
  const prev=JSON.parse(old);
  const source=await openLocal();
  const vendor=await vendorIndex(source);
  const db=await tables(source);
  const rows=all.filter(x=>creature(x)&&!prev.ids.includes(x.id));
  for (const row of rows) identify(vendor,row);
  const {extra,rewards}=originals(vendor,prev);
  const root=path.join(app,'preview','req231-expansion','mounts');
  outsideCheckout(path.resolve(__dirname,'..'),fs.realpathSync.native(app));
  fs.mkdirSync(root,{recursive:true});
  outsideCheckout(path.resolve(__dirname,'..'),fs.realpathSync.native(root));
  const dir=fs.mkdtempSync(path.join(root,'replay-'));
  save(path.join(dir,'extra.json'),extra);
  await group(source,db,dir,rows);
  await group(source,db,path.join(dir,'rewards'),rewards);
}
main().catch(error=>{console.error(error);process.exitCode=1});
