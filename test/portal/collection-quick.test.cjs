'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const pack=process.env.WB_COLLECTION_PACK;
test('选择单件只需一套体型与待机，全部装备、动作和体型的可用范围不变',{skip:!pack},()=>{
  const {create}=require('../../design-plans/req228-collection/quick-wardrobe.cjs');
  const shop=process.env.REQ228_BASE||path.join(process.env.LOCALAPPDATA,'WoWButler/preview/req231-expansion/candidate-4inhfv');
  const files=new Map(require(path.join(pack,'release-inventory.json')).files.map(r=>['/'+r.url,r]));
  const map=process.env.WB_COLLECTION_LOCAL_FILES;
  const local=map&&JSON.parse(fs.readFileSync(map));
  const resolve=url=>{
    assert(files.has(url),url);
    return local?local[url.slice(1)]:path.join(files.get(url).source==='shop'?shop:path.join(pack,'public'),url);
  };
  const wardrobe=require(resolve('/wardrobe/index.json'));
  const split=create(wardrobe,resolve);
  const read=file=>split.get('wardrobe/quick/'+file);
  const index=JSON.parse(read('index.json'));
  assert.equal(index.characters.length,52);
  for(const key of ['items','defaults','offers','build'])assert.deepEqual(index[key],wardrobe[key]);
  for(const [i,c] of wardrobe.characters.entries()){
    const {id,available}=index.characters[i];
    assert.equal(id,c.id);
    assert.deepEqual(available,Object.keys(c.equipment).map(Number));
    assert.deepEqual(JSON.parse(read(id+'.json')),c);
  }
  const old=fs.readFileSync(resolve('/wardrobe/motion/1-0.bin'));
  const idle=read('idle.bin');
  function meta(bytes){
    const b=zlib.gunzipSync(bytes);
    return JSON.parse(b.subarray(4,4+b.readUInt32LE(0)));
  }
  const full=meta(old),short=meta(idle);
  assert.deepEqual(short.clips,{stand:full.clips.stand});
  for(const key of ['bones','points','eyes','parts'])assert.deepEqual(short[key],full[key]);
  const summary=zlib.gzipSync(read('index.json')).length+zlib.gzipSync(read('1-0.json')).length;
  const nine=JSON.parse(fs.readFileSync(resolve('/catalog.json'))).seasons.length===9;
  if(nine){
    // Denser equipment skinning increases the share of the stand animation.
    // The complete first-view transfer still fits in half the unsplit payload.
    const fullIndex=zlib.gzipSync(fs.readFileSync(resolve('/wardrobe/index.json'))).length;
    assert(summary<1100000);
    assert(idle.length<9200000);
    assert(summary+idle.length<(fullIndex+old.length)/2);
  }else{
    assert(summary<200000);
    assert(idle.length<old.length/2);
  }
  console.log({summary,idle:idle.length,full:old.length});
});
