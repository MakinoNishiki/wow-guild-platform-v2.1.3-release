'use strict';
// REQ-228. Run "build" on the development machine, outside of the web server.
// The transfer contains only the delta, with a digest-pinned map of immutable shop files.
//   node package-assets.cjs install STAGE SHOP NEW_DIRECTORY INVENTORY_SHA256
//   node package-assets.cjs check DIRECTORY INVENTORY_SHA256
// Publish only NEW_DIRECTORY/public, never this script or the manifest.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {gunzipSync}=require('node:zlib');

const build='12.1.7.71423',modelBuild='12.1.7.71535';
const shopSHA256='47d177ff23f64db69f1601af525e4637be66ec3688a12fac38fde2dd5ca0fc9b';
const inventory='release-inventory.json';
const allowed=/^(?:(?:catalog|illusions|illusion-preview)\.json|8280897\.webp|(?:icons|illusions)\/\d+\.webp|models\/\d+(?:\.(?:glb|jpg)|-(?:lit|plain)\.jpg|-motion\.webp)|wardrobe\/(?:(?:effects\/)?index\.json|motion\/\d+-[01]\.bin|assets\/(?:\d+-[01](?:-\d+)?\.glb|(?:custom\/|effects\/)?t-\d+\.webp|custom\/\d+-[01]\.(?:json|glb)|effects\/\d+-\d+\.json)))$/;
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const canonical=name=>fs.realpathSync.native(path.resolve(name));
const read=name=>fs.readFileSync(name);
const write=(file,bytes)=>{
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,bytes,{flag:'wx'});
};
function regular(file){
  assert(fs.lstatSync(file).isFile()&&canonical(file)===file,'Unexpected link or directory '+file);
  return file;
}
function checked(file,row){
  const bytes=read(regular(file));
  assert(bytes.length===row.bytes&&digest(bytes)===row.sha256,'Corrupt asset '+row.url);
  return bytes;
}
function manifest(root,expected){
  const content=read(regular(path.join(root,inventory)));
  assert.equal(digest(content),expected,'Release digest mismatch');
  return JSON.parse(content);
}
function shopIndex(root){
  const release=manifest(root,shopSHA256);
  assert.equal(release.build,build);
  return new Map(release.files.map(row=>[row.url,row]));
}

function validateRelease(dir,expected,shop=null,dest=null){
  const release=manifest(dir,expected);
  assert(release.build===build&&release.modelBuild===modelBuild&&release.shopSHA256===shopSHA256);
  const table=shop&&shopIndex(shop);
  const seen=new Set();
  let bytes=0,links=0;
  for(const row of release.files){
    const {url,source}=row;
    assert(allowed.test(url)&&!seen.has(url)&&['collection','shop'].includes(source),'Invalid asset '+url);
    seen.add(url);
    const reuse=shop&&source==='shop';
    if(reuse)assert.equal(table.get(url)?.sha256,row.sha256,'Unpinned shop asset '+url);
    const from=path.join(reuse?shop:path.join(dir,'public'),url);
    checked(from,row);
    bytes+=row.bytes;
    if(dest){
      const target=path.join(dest,'public',url);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      if(reuse){
        // Never chmod or modify a shared inode, even when rolling back.
        fs.linkSync(from,target);
        links++;
      }else fs.copyFileSync(from,target,fs.constants.COPYFILE_EXCL);
    }
  }
  if(!shop){
    const inspect=(folder,prefix='')=>{
      for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
        const relative=prefix+entry.name;
        if(entry.isDirectory())inspect(path.join(folder,entry.name),relative+'/');
        else assert(entry.isFile()&&seen.has(relative),'Unexpected public content '+relative);
      }
    };
    inspect(path.join(dir,'public'));
  }
  if(dest)fs.copyFileSync(path.join(dir,inventory),path.join(dest,inventory),fs.constants.COPYFILE_EXCL);
  console.log(JSON.stringify({files:seen.size,bytes,links,sha256:expected}));
}

function install(stage,shop,destination,expected){
  const dir=path.resolve(destination);
  assert(!fs.existsSync(dir),'Refusing to overwrite a release');
  manifest(stage,expected);
  shopIndex(shop);
  assert.equal(canonical(path.dirname(dir)),path.dirname(dir),'Release parent must exist and not be a link');
  const scratch=fs.mkdtempSync(dir+'.install-');
  validateRelease(stage,expected,shop,scratch);
  validateRelease(scratch,expected);
  assert(!fs.existsSync(dir),'Destination appeared during installation');
  fs.renameSync(scratch,dir);
}

// Collect only references reachable from the approved catalogue. No directory
// globbing of model caches, screenshots, build diagnostics or local work files.
async function assemble(){
  const {resolve,catalog,effectsIndex,illusionPack}=require('./preview.cjs');
  const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
  const shop=canonical(process.env.REQ228_BASE||path.join(local,'preview','req231-expansion','candidate-4inhfv'));
  const table=shopIndex(shop);
  const out=path.join(local,'releases','req228');
  fs.mkdirSync(out,{recursive:true});
  const repo=canonical(path.join(__dirname,'../..'));
  const rel=path.relative(repo,canonical(out));
  assert(path.isAbsolute(rel)||rel.startsWith('..'+path.sep),'Output must be outside the checkout');
  const dir=fs.mkdtempSync(path.join(out,'stage-'));
  const rows=new Map();
  function add(url,generated){
    assert(allowed.test(url),'Private or unexpected reference '+url);
    if(rows.has(url))return;
    const file=generated?null:resolve('/'+url);
    const shopFile=table.get(url);
    if(shopFile&&file===path.join(shop,url)){
      rows.set(url,{url,source:'shop',bytes:shopFile.bytes,sha256:shopFile.sha256});
      return;
    }
    const data=generated?Buffer.from(JSON.stringify(generated)):read(regular(file));
    assert(data.length,'Empty asset '+url);
    if(url.endsWith('.glb'))assert(data.toString('ascii',0,4)==='glTF'&&data.readUInt32LE(8)===data.length,url);
    if(url.endsWith('.webp'))assert(data.toString('ascii',8,12)==='WEBP',url);
    if(url.endsWith('.jpg'))assert.equal(data.readUInt16BE(0),0xffd8,url);
    if(url.endsWith('.json'))JSON.parse(data);
    const sha256=digest(data);
    const source=shopFile?.sha256===sha256?'shop':'collection';
    if(source==='collection')write(path.join(dir,'public',url),data);
    rows.set(url,{url,source,bytes:data.length,sha256});
  }
  function json(url){
    add(url);
    return JSON.parse(read(resolve('/'+url)));
  }
  function references(node,visit){
    if(typeof node==='string'){visit(node);return}
    if(node&&typeof node==='object')for(const value of Object.values(node))references(value,visit);
  }
  const catalogData=catalog(),effects=effectsIndex();
  const wardrobe=json('wardrobe/index.json'),index=json('illusions.json');
  const visual=JSON.parse(await illusionPack());
  assert(visual.build===modelBuild&&visual.weapon.id===2801&&visual.weapon.attachments.length===5);
  assert.equal(visual.illusions.length,4);
  assert.deepEqual(visual.illusions.map(item=>item.id),[4,5,6,13]);
  for(const item of visual.illusions){
    const row=index.illusions.find(r=>r.id===item.id);
    assert(row.name===item.name&&row.visualId===item.visualId&&row.models.includes(item.modelId));
    assert(item.emitters.length&&item.emitters.every(e=>visual.textures[e.texture]&&e.orientation.length===4));
  }
  assert(visual.textures[visual.weapon.texture]);
  assert([catalogData,effects,wardrobe,index].every(value=>value.build===build));
  assert.equal(catalogData.items.length,6);
  assert.equal(catalogData.wardrobeItems.length,1700);
  assert.equal(wardrobe.characters.length,52);
  assert.equal(index.illusions.length,91);
  assert.equal(new Set(index.illusions.map(i=>i.visualId+'-'+i.name)).size,90);
  add('catalog.json',catalogData);
  add('wardrobe/effects/index.json',effects);
  add('illusion-preview.json',visual);
  add('8280897.webp');
  for(const row of index.illusions)add('illusions/'+row.icon+'.webp');
  for(const row of catalogData.items){
    add('icons/'+row.icon+'.webp');
    assert.equal(row.variants.length,4);
    for(const v of row.variants){
      assert(v.poster&&v.lit&&v.plain&&v.motion&&v.tryOn&&v.key===1000000+v.source&&effects.refs.raid[v.key]);
      for(const suffix of ['.jpg','-lit.jpg','-plain.jpg','-motion.webp'])add('models/'+v.key+suffix);
    }
  }
  for(const item of effects.hands)add('models/'+item.id+'.glb');
  references(wardrobe,name=>{
    if(/\.(?:glb|webp)$/.test(name))add('wardrobe/assets/'+name);
  });
  for(const body of wardrobe.characters){
    const def=json('wardrobe/assets/custom/'+body.id+'.json');
    assert.equal(def.id,body.id);
    add('wardrobe/assets/'+def.mesh);
    for(const layer of def.layers)add('wardrobe/assets/custom/t-'+layer.fileId+'.webp');
    const motion='wardrobe/motion/'+body.id+'.bin';
    add(motion);
    const raw=gunzipSync(read(resolve('/'+motion)));
    const meta=JSON.parse(raw.subarray(4,4+raw.readUInt32LE(0)));
    assert(meta.id===body.id&&meta.version===2&&meta.clips.stand,'Missing motion '+body.id);
  }
  const keys=new Set();
  references(effects.refs,name=>{
    if(/^\d+-\d+$/.test(name))keys.add(name);
    if(name.endsWith('.webp'))add('wardrobe/assets/effects/'+name);
  });
  for(const key of keys){
    const layers=json('wardrobe/assets/effects/'+key+'.json');
    for(const layer of layers)for(const img of layer.images)add('wardrobe/assets/effects/'+img.file);
  }
  const files=[...rows.values()].sort((a,b)=>a.url<b.url?-1:1);
  const delta=files.filter(f=>f.source==='collection');
  const bytes=Buffer.from(JSON.stringify({build,modelBuild,shopSHA256,files}));
  const sha256=digest(bytes);
  write(path.join(dir,inventory),bytes);
  const release=path.join(out,sha256.slice(0,12));
  console.log(JSON.stringify({deltaFiles:delta.length,deltaBytes:delta.reduce((n,f)=>n+f.bytes,0),release,sha256}));
  validateRelease(dir,sha256,shop);
  assert(!fs.existsSync(release),'Release exists; leaving verified stage in '+dir);
  fs.renameSync(dir,release);
  const archive=release+'.tar.gz';
  assert(!fs.existsSync(archive),'Refusing to overwrite '+archive);
  execFileSync('tar',['-czf',archive,'-C',release,inventory,'public'],{stdio:'inherit'});
  console.log(JSON.stringify({archive,bytes:fs.statSync(archive).size,sha256:digest(read(archive))}));
}

async function main([action,...args]){
  if(action==='build'&&!args.length)return assemble();
  if(action==='install'&&args.length===4)return install(canonical(args[0]),canonical(args[1]),args[2],args[3]);
  if(action==='check'&&args.length===2)return validateRelease(canonical(args[0]),args[1]);
  throw Error('Usage: build | install STAGE SHOP NEW_DIRECTORY INVENTORY_SHA256 | check DIRECTORY INVENTORY_SHA256');
}
main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1});
