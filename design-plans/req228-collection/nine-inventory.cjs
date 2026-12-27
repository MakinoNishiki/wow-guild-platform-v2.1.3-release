'use strict';
// node nine-inventory.cjs OLD_PACK NINE_LOOKS NEW_DIRECTORY [--shop SHOP_ROOT]
// Offline delta assembly. The output contains private source paths, never serve it.
// Only pack/release-inventory.json is portable. Its digest pins every public path.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {combine}=require('./nine-catalog.cjs');
const {positionals,values}=require('node:util').parseArgs({allowPositionals:true,options:{shop:{type:'string'}}});
assert.equal(positionals.length,3,'Expected OLD_PACK NINE_LOOKS NEW_DIRECTORY [--shop SHOP_ROOT]');
const [old,looks,out]=positionals.map(p=>path.resolve(p));
const base=path.join(old,'public'),src=path.join(looks,'models/public');
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=(dir,f)=>fs.readFileSync(path.join(dir,f));
const json=(dir,f)=>JSON.parse(read(dir,f));
const manifest='release-inventory.json',previous=read(old,manifest);
assert.equal(hash(previous),'580dbea3a4661a14601c6f295d446014aec17e465ad55bd44b5c91fc737d9bfe','Unexpected base release');
const inv=JSON.parse(previous),rows=new Map(inv.files.map(f=>[f.url,f]));
const reuse=new Map(inv.files.map(f=>[f.sha256,f.url])),diff=new Map(),sources=new Map();
const rules=read(__dirname,'../../scripts/resources/collection.caddy').toString();
const allowed=new RegExp(rules.match(/path_regexp wb_collection_assets (.+)/)[1].trim());
const overlay=json(looks,'d9-manifest.json');
assert.equal(overlay.root,'d9live');
const patches=new Map(overlay.files.map(f=>[f.path,f]));
assert.equal(patches.size,1869,'Incomplete drape release');
assert.equal(patches.size,overlay.files.length,'Duplicate drape resource');

// Resolve only the same immutable storefront inventory used by the old pack.
const store=path.resolve(looks,'../req231-expansion');
const shops=values.shop?[path.resolve(values.shop)]:fs.readdirSync(store).map(name=>path.join(store,name));
const shop=shops.find(dir=>fs.existsSync(path.join(dir,manifest))&&hash(read(dir,manifest))===inv.shopSHA256);
assert(shop,'Original shop inventory required. Supply --shop SHOP_ROOT');
const repo=fs.realpathSync(path.resolve(__dirname,'../..'));
const rel=path.relative(repo,fs.realpathSync(path.dirname(out)));
assert(path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep),'Output must be outside repository');
fs.mkdirSync(out); // No replacement or reuse of an existing directory.
const write=(name,bytes)=>fs.writeFileSync(path.join(out,name),bytes,{flag:'wx'});

const pending=new Map();
for(const f of fs.readdirSync(src,{recursive:true,withFileTypes:true})){
  assert(f.isFile()||f.isDirectory(),'Unexpected link in model output');
  if(!f.isFile())continue;
  const file=path.join(f.parentPath,f.name);
  pending.set(path.relative(src,file).split(path.sep).join('/'),file);
}
for(const url of patches.keys())pending.set(url,path.join(looks,'d9live',url));
const catalog=combine(json(base,'catalog.json'),json(looks,'index/catalog.json'),
  json(looks,'models/catalog.json'),json(looks,'models/preview-notes.json'),json(looks,'index/fx-notes.json'));
const effects=json(src,'wardrobe/effects/index.json');
assert.equal(catalog.items.length,2393);
assert.equal(Object.keys(effects.refs.raid).length,5776);
for(const item of catalog.items){
  for(const {key} of item.variants)assert(effects.refs.raid[key],'Missing effect audit '+key);
  const icon=item.icon+'.png',url='icons/'+icon;
  if(!item.expanded||pending.has(url))continue;
  const file=['loot-refresh/icons','loot-history/icons','loot-history/pieces']
    .map(d=>path.resolve(looks,'..',d,icon)).find(f=>fs.existsSync(f));
  assert(file,'Missing icon '+icon);
  pending.set(url,file);
}
for(const [url,value] of [['catalog.json',catalog],['wardrobe/effects/index.json',effects]]){
  const name=path.basename(url);
  write(name,JSON.stringify(value));
  pending.set(url,path.join(out,name));
}
for(const [url,file] of pending){
  assert(allowed.test('/collection/'+url),'Unservable asset '+url);
  const data=fs.readFileSync(file),sha256=hash(data),bytes=data.length;
  assert(bytes,url);
  if(patches.has(url))assert.equal(sha256,patches.get(url).sha256,url);
  if(rows.get(url)?.sha256===sha256)continue;
  rows.set(url,{url,source:'collection',bytes,sha256});
  sources.set(url,file);
  if(!reuse.has(sha256)&&!diff.has(sha256))diff.set(sha256,[url,file,bytes]);
}
const files=[...rows.values()].sort((a,b)=>a.url<b.url?-1:1);
const inventory=JSON.stringify({...inv,files}),digest=hash(inventory);
// The approved inventory also protects unreferenced compatibility files, every
// model, all split illusion bundles and FX textures against silent omissions.
assert.equal(digest,'4aa20137ccd2b67f0a9212293f7c70e182943e64e3f076f2ec62226e8e06360d','Nine-season inventory mismatch');
const local={},links=[];
for(const {url,source,sha256} of files){
  local[url]=sources.get(url)||path.join(source==='shop'?shop:base,url);
  links.push([url,sha256,reuse.get(sha256)||null]);
}
fs.mkdirSync(path.join(out,'pack'));
write('pack/'+manifest,inventory);
write('local.json',JSON.stringify(local));
write('install.json',JSON.stringify(links));
write('diff.json',JSON.stringify([...diff]));
write('id',digest.slice(0,12));
console.log({digest,files:files.length,delta:diff.size});
