'use strict';
// Explicit 12.1.7 CN retail layout. This task reads only local game data files.
// Reuse the project's offline-only reader, including its exact build guard.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const definitions={
  CurrencyTypes:'dd7d02234c8f0511ceb609b58e29b5dbc3a6cd99f28ba0ac52adeade535fed05',
  DataTagInfo:'172c07a6fb75bbc8b9bf35d3c557cb00a784b45833d4bd2d462f444413063f3e',
  DataTagXHouseDecorRecord:'af96cbc030c733c87241876e17169fb6e19bf5ebfb833c05a9fcd0f2c0a4ed66',
  DecorDyeSlot:'cbbf02e99919c5505c3709420844a2812fcf5aa336646e9a5efe6fc963ecc409',
  DecorSubcategory:'67aa457c4da550295f06ea00a85de49089e245a2a3c9aefc757d370d6522e125',
  DecorXDecorSubcategory:'faa9873dd936f039e54feda80f62252c47a77efe5b75afa66b56b53e146bee39'
};
const gameRoot='C:/Azeroth/World of Warcraft';
const cache=path.join(gameRoot,'_retail_/Cache/ADB/zhCN/DBCache.bin');
const hash=data=>createHash('sha256').update(data).digest('hex');

function definitionCheck(directory) {
  fs.mkdirSync(directory,{recursive:true});
  for(const [name,digest] of Object.entries(definitions)){
    const target=path.join(directory,name+'.dbd');
    const data=fs.existsSync(target)?fs.readFileSync(target):
      execFileSync('curl.exe',['-q','-fsS','--max-time','30','https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/'+name+'.dbd'],
        {windowsHide:true,maxBuffer:2048*1024});
    assert.equal(hash(data),digest,'Check DBD version '+name);
    if(!fs.existsSync(target))fs.writeFileSync(target,data,{flag:'wx'});
  }
}

function fingerprint() {
  return hash(JSON.stringify([hash(fs.readFileSync(path.join(gameRoot,'.build.info'))),
    hash(fs.readFileSync(cache)),hash(fs.readFileSync(__filename))]));
}

function applyHotfix(input,b) {
  assert.equal(b.readUInt32LE(8),71586,'Review game build');
  assert.equal(b.readUInt32LE(4),9,'Review cache layout');
  const houses=new Map(input.houses.map(r=>[r.ID,r]));
  const tags=new Map(input.tagLinks.map(r=>[r.ID,r]));
  const subs=new Map(input.subLinks.map(r=>[r.ID,r]));
  let patches=0;
  for(let p=44;p<b.length;){
    assert.equal(b.toString('ascii',p,p+4),'XFTH');
    const [table,id,size,status]=[16,20,24,28].map(k=>b.readUInt32LE(p+k));
    const data=b.subarray(p+32,p+32+size);
    assert.equal(data.length,size);
    p+=32+size;
    if(table===0x137145d0){
      assert.equal(status,1,'Review HouseDecor removal');
      const end=data.indexOf(0),at=end+1;
      assert(end>=0&&size-at===63);
      const n=k=>data.readUInt32LE(at+k);
      assert.equal(n(12),id);
      const base=houses.get(id);
      assert(base,'Review newly added hotfix '+id);
      Object.assign(base,{Name_lang:data.toString('utf8',0,end),Flags:n(20),Type:data[at+24],ModelType:data[at+25],
        ModelFileDataID:n(26),ThumbnailFileDataID:n(30),WeightCost:n(34),ItemID:n(38),
        FirstTimeAcquisitionXP:n(46),Field_12_0_0_63534_015:n(54),UiModelSceneID:n(59)});
      patches++;
    }else if(table===0xd99d1a0b||table===0xd94b42d9){
      const rel=table===0xd99d1a0b?tags:subs;
      if(status===2){rel.delete(id);continue}
      assert.equal(status,1);assert.equal(size,12);assert.equal(data.readUInt32LE(0),id);
      const a=data.readUInt32LE(4),c=data.readUInt32LE(8);
      rel.set(id,rel===tags?{ID:id,DataTagID:a,HouseDecorID:c}:{ID:id,HouseDecorID:a,DecorSubcategoryID:c});
    }
  }
  input.hotfixes=patches;
  input.tagLinks=[...tags.values()];
  input.subLinks=[...subs.values()];
}

async function capture(directory) {
  definitionCheck(directory);
  const before=fingerprint();
  const out=path.join(__dirname,'out'), src=path.join(out,'wow.export-main/src/js');
  const {auditClient}=require('../../design-plans/req228-collection/illusion-input.cjs');
  const source=await auditClient();
  const build=source.build.Version;
  assert.equal(build,'12.1.7.71586','Recheck local DB2 and hotfix layout');
  const ids=new Map(require(path.join(out,'room-data/manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  const BufferWrapper=require(path.join(src,'buffer.js'));
  const WDCReader=require(path.join(src,'db/WDCReader.js'));
  source.getVirtualFileByName=name=>source.getFile(ids.get(path.basename(name,'.db2')),true,false,false);
  source.cache.getFile=async name=>{
    assert.equal(name,path.basename(name));
    for(const dir of [directory,path.join(out,'room-data'),path.join(out,'room-recheck-1123')]){
      const file=path.join(dir,name);
      if(fs.existsSync(file))return new BufferWrapper(fs.readFileSync(file));
    }
    throw Error('Missing definition '+name);
  };
  async function table(name){
    const reader=new WDCReader('DBFilesClient/'+name+'.db2');
    await reader.parse();
    return reader;
  }
  async function read(name) {
    const reader=await table(name);
    return [...reader.getAllRows().values()];
  }
  const input={build,fingerprint:before,houses:await read('HouseDecor'),tagLinks:await read('DataTagXHouseDecorRecord'),
    tags:await read('DataTagInfo'),subLinks:await read('DecorXDecorSubcategory'),subcategories:await read('DecorSubcategory'),
    dyes:await read('DecorDyeSlot'),currencies:(await read('CurrencyTypes')).filter(r=>[1166,3361].includes(r.ID))};
  applyHotfix(input,fs.readFileSync(cache));
  const sparse=await table('ItemSparse'),icons=await table('Item');
  input.items=[...new Set(input.houses.map(r=>r.ItemID))].map(id=>sparse.getRow(id)).filter(Boolean)
    .map(r=>({id:r.ID,name:r.Display_lang,quality:r.OverallQualityID,icon:icons.getRow(r.ID)?.IconFileDataID}));
  assert.equal(before,fingerprint(),'Client updated during read');
  return input;
}

module.exports={capture,fingerprint,applyHotfix,hash};
