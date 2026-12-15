// Build an offline dictionary only for offers/rewards referenced by the checked media.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {openLocal,SRC,BUILD}=require('../design-plans/req231-trading-post/check-client.cjs');
const {outsideCheckout}=require('../lib/trading-post/release.cjs');
async function run(){
  const dir=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/req231-expansion');
  outsideCheckout(path.resolve(__dirname,'..'),fs.realpathSync.native(dir));
  const src=await openLocal();
  const data=path.resolve(__dirname,'decor/out/room-data');
  const manifest=require(path.join(data,'manifest.json'));
  const WDC=require(path.join(SRC,'db/WDCReader.js')), BufferWrapper=require(path.join(SRC,'buffer.js'));
  src.getVirtualFileByName=name=>src.getFile(manifest.find(r=>r.tableName===path.basename(name,'.db2')).db2FileDataID,true,true,false);
  src.cache.getFile=async name=>new BufferWrapper(fs.readFileSync(path.join(data,path.basename(name))));
  const db=new WDC('DBFilesClient/ItemSparse.db2');
  await db.parse();
  const names={};
  const list=path.resolve(__dirname,'../design-plans/req231-trading-post/data');
  const monthly=fs.readdirSync(list).filter(n=>n.endsWith('.json')).flatMap(n=>require(path.join(list,n)));
  const ids=new Set(monthly.flatMap(m=>[...m.items,...m.rewards]).map(r=>r.id).filter(Boolean));
  const byName=new Set(monthly.flatMap(m=>[...m.items,...m.rewards]).filter(i=>!i.id).map(i=>i.name));
  for(const id of require('./req231-expand-media.cjs').collect({idsOnly:true}))ids.add(id);
  for(const id of [233237,262372]) {
    assert(byName.has(db.getRow(id).Display_lang));
    ids.add(id);
  }
  for(const id of ids){
    const name=db.getRow(id)?.Display_lang?.trim();
    assert(name,'缺少客户端名称 '+id);
    names[id]=name;
  }
  fs.writeFileSync(path.join(dir,'retail-names.json'),JSON.stringify({build:BUILD,names}));
  console.log('客户端商品中文名称',ids.size);
}
run().catch(e=>{console.error(e);process.exitCode=1});
