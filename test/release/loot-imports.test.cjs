'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createLootAppearanceRoutes}=require('../../lib/lootAppearance.cjs');
const {createCollectionRoutes}=require('../../lib/collection/routes.cjs');
const {lootImports,verifyLootImports}=require('../../scripts/verify-loot-public.cjs');
const root=path.resolve(__dirname,'../..');
const handle=createLootAppearanceRoutes(root,createCollectionRoutes(root));

function request(url,method='GET'){
  return new Promise((resolve,reject)=>{
    const headers={};
    const res={
      setHeader(k,v){headers[k.toLowerCase()]=v;},
      writeHead(code,values){this.code=code;for(const [k,v] of Object.entries(values||{}))this.setHeader(k,v);return this;},
      end(body){resolve({code:this.code,headers,body});}
    };
    if(!handle({method},res,url.split('?')[0]))reject(new Error('unhandled '+url));
  });
}
async function read(url){
  const r=await request(url);
  assert.equal(r.code,200,url);
  assert.match(r.headers['content-type'],/javascript/);
  return r.body;
}
test('D1 garment and weapon preview imports resolve under the loot prefix at their own versions',async()=>{
  await verifyLootImports(read);
  assert.equal(lootImports().length,6);
  const quick=(await read('/loot-appearance/quick.js')).toString();
  for(const name of ['garmentData','mannequin'])assert.match(quick,new RegExp('export (?:async )?function '+name+'\\b'));
  assert.equal((await request('/loot-appearance/quick.js','HEAD')).code,200);
  assert.equal((await request('/loot-appearance/quick.js','POST')).code,405);
  for(const f of ['wardrobe/quick/index.json','quick.js.bak','index.html','collection.js'])
    assert.equal((await request('/loot-appearance/'+f)).code,404);
});
test('a stale module fails the deployment check even with a valid JavaScript response',async()=>{
  for(const [name] of lootImports())await assert.rejects(
    verifyLootImports(url=>url==='/loot-appearance/'+name?Buffer.from('export function bindLayerShader(){}'):read(url)),
    /发布版本内容不一致/
  );
});
