'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {PassThrough} = require('node:stream');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const {libraryRoute} = require('../../lib/library-routes.cjs');
const collection = require('../../lib/collection/routes.cjs').createCollectionRoutes(root);
const shop = require('../../lib/trading-post/routes.cjs').createTradingPostRoutes({root,resourceRoot:''});

// Exercise the public templates and module rewrites with no external server or player data.
async function read(url) {
  const req={url:url.pathname+url.search,method:'GET',headers:{}};
  const res=new PassThrough();
  res.setHeader=()=>{};
  res.writeHead=code=>{res.status=code;return res;};
  const route=libraryRoute(req,res,url.pathname);
  assert.ok(collection(req,res,route)||shop(req,res,route),url.href);
  let text='';
  res.setEncoding('utf8');
  for await(const chunk of res)text+=chunk;
  assert.equal(res.status,200,url.href);
  return text;
}

for(const key of ['collection','trading-post'])test(key+' 切版后模型与试衣间的间接依赖使用新版地址',async()=>{
  const page=new URL('/library/'+key+'/','https://local.invalid');
  const html=await read(page);
  const entry=html.match(/src="([^"]+\/(?:collection|shop)\.js\?v=[\d.]+)"/)?.[1];
  assert.ok(entry);
  // 仅更新目录界面时不替换模型包。两条版本线均锁定，避免入口或间接依赖回到旧缓存。
  const first=new URL(entry,page);
  const [ui,models]=key==='collection'?['20270102.1','20261227.5']:['20270101.1','20261225.7'];
  const visited=new Set();
  async function walk(url){
    assert.equal(url.origin,page.origin,url.href);
    const preview=key==='collection'&&/\/(?:clothes|skin-data|display|effects|quick|room|viewer|motion|illusion-panel|illusion-viewer)\.js$/.test(url.pathname);
    assert.equal(url.search,'?v='+(url===first||preview?ui:models),url.href);
    assert.ok(url.pathname.startsWith('/'+key+'/'),url.href);
    if(visited.has(url.pathname))return;
    visited.add(url.pathname);
    const source=await read(url);
    if(url.pathname==='/collection/clothes.js'){
      // Missing optional preview code must leave the original menu and rig reachable.
      assert.match(source,/import\(['"]\.\/skin-data\.js\?v=[\d.]+['"]\)/);
      assert.doesNotMatch(source,/from\s*['"]\.\/skin-data\.js/);
    }
    if(url.pathname.endsWith('/custom.js')){
      assert.match(source,/import\.meta\.url/);
      if(key==='collection')assert.ok(source.includes("originModule.searchParams.get('v')==='"+models+"'"),url.href);
    }
    for(const [,ref] of source.matchAll(/['"](\.\/(?:wardrobe\/)?(?:clothes|display|quick|room|viewer|motion|custom|looks|skin-data|illusion-panel|illusion-viewer)\.js(?:\?v=[\d.]+)?)['"]/g))
      await walk(new URL(ref,url));
  }
  await walk(first);
  if(key==='collection')assert(visited.has('/collection/skin-data.js'));
  for(const file of ['display.js','wardrobe/room.js','wardrobe/viewer.js','wardrobe/motion.js','wardrobe/custom.js','wardrobe/looks.js'])
    assert.ok(visited.has('/'+key+'/'+file),file);
});
