// REQ-231. Offline, manual operation only. Run with --write to populate the
// external preview cache. No item IDs, artwork, price or return claims are added.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {openLocal, SRC, BUILD} = require('./check-client.cjs');
const {folder} = require('./models.cjs');
const out = path.join(folder, 'history-icons');
const months = ['2025-12','2026-02','2026-09'];
const slots = {头部:[1],肩部:[3],衬衣:[4],胸部:[5,20],腰部:[6],腿部:[7],'腿部/腿部':[7],
  靴子:[8],脚部:[8],腕部:[9],手部:[10],盾牌:[14],背部:[16],'背部/披风':[16],披风:[16],战袍:[19],副手物品:[23]};
const weaponTypes = {单手斧:0,双手斧:1,弓:2,枪械:3,单手锤:4,双手锤:5,长柄武器:6,单手剑:7,
  双手剑:8,战刃:9,法杖:10,拳套:13,匕首:15,魔杖:19};

function sameType(type, {category,item}) {
  if(type==='坐骑') return category===2 && item.ClassID===15 && item.SubclassID===5;
  if(type==='宠物') return category===3 && item.ClassID===15 && item.SubclassID===2;
  if(type==='玩具') return category===5;
  if(type==='套装'||type==='军械') return category===8 && item.ClassID===0 && item.SubclassID===8;
  if(category!==1) return false;
  if(item.ClassID===4) return slots[type]?.includes(item.InventoryType);
  return item.ClassID===2 && Object.hasOwn(weaponTypes,type) && weaponTypes[type]===item.SubclassID;
}

async function vendorIndex(source) {
  const root = path.resolve(__dirname,'../../scripts/decor/out');
  const files = new Map(require(path.join(root,'room-data/manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const BufferWrapper = require(path.join(SRC,'buffer.js'));
  source.getVirtualFileByName = name => source.getFile(files.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile = async name => {
    const dir = name==='PerksVendorItem.dbd' ? 'room-recheck-1123' : 'room-data';
    return new BufferWrapper(fs.readFileSync(path.join(root,dir,path.basename(name))));
  };
  async function read(name) {
    const db = new WDC('DBFilesClient/'+name+'.db2');
    await db.parse();
    return db;
  }
  const vendor = await read('PerksVendorItem');
  const items = await read('Item');
  const sparse = await read('ItemSparse');
  const index = new Map();
  const needsIcon = new Map();
  for(const row of vendor.getAllRows().values()) {
    const item = items.getRow(row.ItemID);
    const name = sparse.getRow(row.ItemID)?.Display_lang;
    if(!item || !name) continue;
    if(!index.has(name)) index.set(name,[]);
    if(!item.IconFileDataID && !needsIcon.has(row.ItemID)) needsIcon.set(row.ItemID,new Set());
    const icons = item.IconFileDataID ? new Set([item.IconFileDataID]) : needsIcon.get(row.ItemID);
    index.get(name).push({item,category:row.PerksVendorCategoryID,icons});
  }
  if(needsIcon.size) {
    const mods = await read('ItemModifiedAppearance');
    const looks = await read('ItemAppearance');
    for(const mod of mods.getAllRows().values()) {
      if(mod.ItemAppearanceModifierID===0 && needsIcon.has(mod.ItemID))
        needsIcon.get(mod.ItemID).add(looks.getRow(mod.ItemAppearanceID)?.DefaultIconFileDataID);
    }
  }
  return index;
}

function match(product,index) {
  const candidates = (index.get(product.name)||[]).filter(row=>sameType(product.type,row));
  if(!candidates.length || candidates.some(c=>c.icons.size!==1)) return;
  const values = new Set(candidates.map(c=>[...c.icons][0]));
  const [id] = values;
  if(values.size===1 && Number.isSafeInteger(id) && id>0) return id;
}

function webp(bytes) {
  return bytes.length>32 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'
    && bytes.readUInt32LE(4)+8===bytes.length;
}

function publish(file,bytes) {
  const tmp = file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,bytes);
  fs.renameSync(tmp,file);
  assert(fs.readFileSync(file).equals(bytes));
}

async function render(source,iconId) {
  const file = path.join(out,iconId+'.webp');
  if(fs.existsSync(file) && webp(fs.readFileSync(file))) return false;
  const BLP = require(path.join(SRC,'casc/blp.js'));
  const image = new BLP(await source.getFile(iconId,false,true,false));
  const rgba = image.toUInt8Array(0);
  const size = image.scaledWidth;
  assert(size===image.scaledHeight && size>=16 && rgba.length===size*size*4);
  const bytes = execFileSync('ffmpeg',['-loglevel','error','-f','rawvideo','-pixel_format','rgba',
    '-video_size',size+'x'+size,'-i','pipe:0','-frames:v','1','-c:v','libwebp','-quality','84',
    '-compression_level','6','-f','webp','pipe:1'],{input:rgba,windowsHide:true});
  assert(webp(bytes));
  publish(file,bytes);
  return true;
}

async function main() {
  const source = await openLocal();
  const index = await vendorIndex(source);
  const rows = [];
  for(const month of months) {
    const data = require('./data/'+month+'.json');
    assert.equal(data.month,month);
    let missing=0,matched=0;
    for(const [i,product] of data.items.entries()) {
      if(product.id || product.image) continue;
      missing++;
      const iconId = match(product,index);
      if(!iconId) continue;
      matched++;
      rows.push({month,index:i,iconId,name:product.name,type:product.type});
    }
    console.log(month,matched,'of',missing);
  }
  assert.equal(rows.find(r=>r.month==='2025-12'&&r.name==='翔天之狐的缰绳')?.iconId,5482799);
  const icons = new Set(rows.map(r=>r.iconId));
  console.log(rows.length,'rows',icons.size,'unique icons');
  if(!process.argv.includes('--write')) return;
  fs.mkdirSync(out,{recursive:true});
  let created=0;
  for(const iconId of icons) if(await render(source,iconId)) created++;
  const file = path.join(out,'map.json');
  const data = Buffer.from(JSON.stringify({build:BUILD,rows}));
  if(!fs.existsSync(file)||!data.equals(fs.readFileSync(file))) publish(file,data);
  console.log(created,'new icons',icons.size-created,'reused');
}
module.exports = {vendorIndex, sameType, months};
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1});
