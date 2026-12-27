'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {external,select}=require('./export-media-batch.cjs');
const {inspect}=require('./verify-media-batch.cjs');
const {packStaticGroups}=require('./export_catalog_models.cjs');

function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wbd-media-test-'));
  t.after(()=>{
    for(const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
    fs.rmdirSync(dir);
  });
  return dir;
}
test('offline media rejects checkout output, pre-existing directories and duplicate IDs', t=>{
  const dir=temp(t);
  assert.throws(()=>external(path.resolve(__dirname,'must-not-exist')),/external storage/);
  assert.throws(()=>external(dir),/new directory/);
  const client={build:'12.1.7.71586',houses:[{ID:1,ItemID:2,ModelType:1,ModelFileDataID:3,ThumbnailFileDataID:4,Name_lang:'测试'}],
    items:[{id:2,icon:5}]};
  const row={record_id:1,item_id:2,asset_id:3,icon_file_id:4};
  const write=(key,data)=>fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(data));
  write('client',client);
  write('new',[row]);
  assert.deepEqual(select(dir),[{...row,name:'测试',item_icon_id:5}]);
  write('new',[row,row]);
  assert.throws(()=>select(dir),/duplicate/);
  write('new',[{...row,asset_id:22}]);
  assert.throws(()=>select(dir),/asset_id/);
  write('new',[row]);
  write('client',{...client,build:'old'});
  assert.throws(()=>select(dir),/version/);
});
test('manifest verification fails on omissions and wrong catalog binding', t=>{
  const dir=temp(t);
  const row={record_id:1,item_id:2,asset_id:3,icon_file_id:4};
  const manifest=path.join(dir,'manifest.json'),wrong=path.join(dir,'wrong.json');
  fs.writeFileSync(manifest,JSON.stringify({rows:[row],files:[]}));
  assert.throws(()=>inspect(dir),/Missing media files/);
  fs.writeFileSync(wrong,JSON.stringify([{...row,icon_file_id:5}]));
  assert.throws(()=>inspect(dir,wrong),/icon_file_id mismatch/);
  fs.writeFileSync(manifest,JSON.stringify({rows:[row],files:[{path:'unlisted.png'}]}));
  assert.throws(()=>inspect(dir),/Extra/);
});
test('unlit material and separate texture coverage are opt-in, including shared texture IDs', async t=>{
  const dir=temp(t);
  for(const suffix of ['','-add','-opaque'])fs.writeFileSync(path.join(dir,'101'+suffix+'.webp'),'synthetic'+suffix);
  async function doc(parts) {
    const group={vertices:[0,0,0,1,0,0,1,1,0],normals:[0,0,1,0,0,1,0,0,1],uv:[0,0,0,1,1,1],parts};
    const buf=await packStaticGroups(null,[group],dir);
    return JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
  }
  const base={id:101,indices:[0,1,2],blend:0};
  const legacy=await doc([base,{...base,blend:4}]);
  assert.equal(legacy.textures.length,1);
  assert.deepEqual(legacy.extensionsUsed,['EXT_texture_webp']);
  const current=await doc([{...base,coverage:'-opaque'},{...base,blend:4,coverage:'-add',additive:true,tint:[1,0,0]}]);
  assert.equal(current.textures.length,2);
  assert.equal(current.materials[0].alphaMode,'OPAQUE');
  assert.deepEqual(current.materials[1].extensions,{KHR_materials_unlit:{}});
  assert.deepEqual(current.materials[1].pbrMetallicRoughness.baseColorFactor,[1,0,0,1]);
});
