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

const build='12.1.7.71423',modelBuild='12.1.7.71586';
const shopSHA256='47d177ff23f64db69f1601af525e4637be66ec3688a12fac38fde2dd5ca0fc9b';
const inventory='release-inventory.json';
const allowed=/^(?:(?:catalog|illusions|illusion-preview)\.json|illusions\/first\.json|illusions\/fx-[1-9]\d{0,2}\.json|8280897\.webp|(?:icons|illusions)\/\d+\.webp|icons\/\d+\.png|models\/\d+(?:\.(?:glb|jpg)|-(?:lit|plain)\.jpg|-motion\.webp)|wardrobe\/(?:(?:effects\/)?index\.json|quick\/(?:(?:index|\d+-[01])\.json|idle\.bin)|motion\/\d+-[01]\.bin|assets\/(?:a-[a-f0-9]{64}\.glb|\d+-[01](?:-\d+)?\.glb|(?:custom\/|effects\/)?t-\d+\.webp|custom\/\d+-[01]\.(?:json|glb)|effects\/\d+-\d+\.json)))$/;
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function archiveDigest(archive){
  const hash=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(archive))hash.update(chunk);
  return {archive,bytes:fs.statSync(archive).size,sha256:hash.digest('hex')};
}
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
  // Retain the integrity check for the previous release during a rollback.
  assert(release.build===build&&[modelBuild,'12.1.7.71535'].includes(release.modelBuild)&&release.shopSHA256===shopSHA256);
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
async function comparePreview(dir,review){
  const http=require('node:http');
  const {execFile}=require('node:child_process');
  const serve=require('../../scripts/preview-collection-public.cjs')(dir);
  const server=http.createServer((req,res)=>serve(req,res,req.url.split('?')[0]));
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  try {
    const origin='http://127.0.0.1:'+server.address().port;
    const args=[path.join(__dirname,'../../scripts/verify-collection-public.cjs'),'--full','--split','--media-only','--origin',origin,'--review',review];
    const {stdout}=await require('node:util').promisify(execFile)(process.execPath,args,{windowsHide:true,timeout:180000});
    console.log(stdout.trim());
  } finally { server.close(); }
}
async function assemble(review){
  execFileSync(process.execPath,['--max-old-space-size=7168',path.join(__dirname,'audit-illusion-sources.cjs')],{stdio:'inherit',windowsHide:true});
  const {resolve:baseFile,catalog,illusionPack}=require('./preview.cjs');
  const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
  const seasons=require('./seasons.cjs').release(path.join(local,'preview'),catalog);
  const resolve=url=>seasons.resolve(url)||baseFile(url);
  const {data:catalogData,effects,wardrobe}=seasons;
  const gate=new RegExp(read(path.join(__dirname,'../../scripts/resources/collection.caddy'))
    .toString().match(/path_regexp wb_collection_assets (.+)/)[1].trim());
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
    assert(allowed.test(url)&&gate.test('/collection/'+url),'Private or unservable reference '+url);
    if(rows.has(url))return;
    const file=generated?null:resolve('/'+url);
    const shopFile=table.get(url);
    if(shopFile&&file===path.join(shop,url)){
      rows.set(url,{url,source:'shop',bytes:shopFile.bytes,sha256:shopFile.sha256});
      return;
    }
    const data=Buffer.isBuffer(generated)?generated:generated?Buffer.from(JSON.stringify(generated)):read(regular(file));
    assert(data.length,'Empty asset '+url);
    if(url.endsWith('.glb'))assert(data.toString('ascii',0,4)==='glTF'&&data.readUInt32LE(8)===data.length,url);
    if(url.endsWith('.webp'))assert(data.toString('ascii',8,12)==='WEBP',url);
    if(url.endsWith('.jpg'))assert.equal(data.readUInt16BE(0),0xffd8,url);
    if(url.endsWith('.png'))assert.equal(data.readUInt32BE(0),0x89504e47,url);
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
  function references(node,visit,field){
    if(typeof node==='string'){visit(node,field);return}
    if(node&&typeof node==='object')for(const [key,value] of Object.entries(node))references(value,visit,key);
  }
  const index=require('./illusion-catalog.cjs').publicCatalog();
  add('wardrobe/index.json',wardrobe);
  assert.equal(catalogData.quick,1,'Incomplete split wardrobe index');
  for(const [url,bytes] of require('./quick-wardrobe.cjs').create(wardrobe,resolve))add(url,bytes);
  add('illusions.json',index);
  const visual=JSON.parse(await illusionPack());
  for(const [url,json] of require('./quick-illusions.cjs').split(visual))add(url,json);
  assert(visual.build===modelBuild&&visual.weapon.id===2801&&visual.weapon.attachments.length===5);
  const candidates=index.illusions.filter(row=>row.models.length===1&&!row.kits.length);
  assert.equal(candidates.length,33);
  assert.deepEqual(visual.illusions.map(item=>item.id),candidates.map(row=>row.id));
  assert(Buffer.byteLength(JSON.stringify(visual))<5*1024*1024,'Review preview size before adding more effects');
  assert.deepEqual(visual.illusions.filter(item=>item.meshes.length).map(item=>item.id),[2,11]);
  assert(!visual.illusions.some(item=>item.ribbons.length));
  for(const item of visual.illusions){
    const row=index.illusions.find(r=>r.id===item.id);
    assert(row.name===item.name&&row.visualId===item.visualId&&row.models.includes(item.modelId));
    assert(item.anchors.length&&item.anchors.every(n=>visual.weapon.attachments[n]));
    assert(item.emitters.length&&item.emitters.every(e=>item.bones[e.bone]&&e.rate>0&&e.lifetime>0));
    for(const layer of [...item.emitters,...item.meshes,...item.ribbons]){
      assert(visual.textures[layer.texture]&&(!layer.texture2||visual.textures[layer.texture2]));
      assert(!layer.masks||layer.masks.every(id=>visual.textures[id]));
    }
  }
  assert(visual.textures[visual.weapon.texture]);
  const ids=new Set(visual.illusions.map(r=>r.id));
  assert.equal(visual.deferred.length,50);
  for(const head of visual.deferred){
    const row=index.illusions.find(r=>r.id===head.id);
    assert(row&&!ids.has(row.id)&&head.visualId===row.visualId&&head.name===row.name);
    ids.add(row.id);
    const body=await illusionPack(row.id);
    assert(Buffer.byteLength(body)<5*1024*1024,'Review bundle size for '+row.name);
    const data=JSON.parse(body);
    const {parts,kit,textures,build:version,...identity}=data;
    assert.deepEqual(identity,head);
    assert(version===visual.build && (kit?.kitId||0)===head.kitId);
    assert(kit?row.kits.includes(kit.kitId)&&kit.textureIds.every(n=>textures[n]):!row.kits.length);
    assert(parts.length||kit);
    assert.deepEqual(parts.map(p=>p.modelId),head.models);
    for(const part of parts){
      assert(row.models.includes(part.modelId)&&part.anchors.length&&part.anchors.every(n=>visual.weapon.attachments[n]));
      assert(part.emitters.every(e=>part.bones[e.bone]&&e.rate>0&&e.lifetime>0));
      for(const layer of [...part.emitters,...part.meshes,...part.ribbons]){
        for(const id of [layer.texture,layer.texture2,layer.texture3,...(layer.masks||[])])if(id)assert(textures[id]);
      }
    }
    add('illusions/fx-'+head.id+'.json',data);
  }
  assert.equal(ids.size,83);
  assert.deepEqual(ids,new Set(index.illusions.filter((r,i,all)=>i===all.findIndex(x=>x.name===r.name&&x.visualId===r.visualId)).map(r=>r.id)));
  assert([catalogData,effects,wardrobe,index].every(value=>value.build===build));
  assert.equal(new Set(catalogData.items.map(i=>i.id)).size,489);
  assert.equal(catalogData.wardrobeItems.length,2615);
  for(const [season,raids,raidItems,dungeonItems] of [['S1',4,76,170],['S2',3,77,166]]){
    for(const [category,instances,count] of [['团队副本',raids,raidItems],['地下城',8,dungeonItems]]){
      const group=catalogData.items.filter(item=>item.season===season&&item.category===category);
      assert.equal(group.length,count,season+category);
      assert.equal(new Set(group.map(item=>item.raid)).size,instances,season+category);
    }
  }
  assert.equal(wardrobe.characters.length,52);
  assert(index.illusions.every(row=>!row.classMask&&row.channels.length&&row.source));
  assert.equal(index.illusions.length,84);
  assert.equal(new Set(index.illusions.map(i=>i.visualId+'-'+i.name)).size,83);
  add('catalog.json',catalogData);
  add('wardrobe/effects/index.json',effects);
  add('illusion-preview.json',visual);
  add('8280897.webp');
  for(const row of index.illusions)add('illusions/'+row.icon+'.webp');
  const gear=new Map(catalogData.wardrobeItems.map(w=>[w.key,w]));
  const hands=new Set(effects.hands.map(h=>h.id));
  const codes=new Set();
  let fits=0;
  for(const row of catalogData.items){
    add('icons/'+row.icon+(row.expanded?'.png':'.webp'));
    assert(row.boss&&row.raid&&row.variants.length,'Missing source '+row.id);
    for(const v of row.variants){
      const w=gear.get(v.key);
      assert(!codes.has(v.key)&&v.poster&&v.tryOn&&v.key===1000000+v.source&&w?.id===row.id,'Missing look '+v.key);
      codes.add(v.key);
      const bodies=wardrobe.characters.filter(c=>!w.bodies||w.bodies.includes(c.id));
      assert(bodies.length&&bodies.length===(w.bodies?.length??52));
      assert(v.glb?hands.has(v.key):bodies.every(c=>c.equipment[v.key]),'Missing fitting '+v.key);
      fits+=bodies.length;
      add('models/'+v.key+'.jpg');
      assert(effects.refs.raid[v.key],'Missing audit for appearance '+v.key);
      if(!row.expanded){
        assert(v.lit&&v.plain&&v.motion&&effects.refs.raid[v.key]);
        for(const suffix of ['-lit.jpg','-plain.jpg','-motion.webp'])add('models/'+v.key+suffix);
      }
    }
  }
  assert.equal(codes.size,939);
  assert.equal(fits,48382);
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
  references(effects.refs,(name,field)=>{
    if(field==='key'&&/^\d+-\d+$/.test(name))keys.add(name);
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
  await comparePreview(dir,review);
  assert(!fs.existsSync(release),'Release exists; leaving verified stage in '+dir);
  fs.renameSync(dir,release);
  const archive=release+'.tar.gz';
  assert(!fs.existsSync(archive),'Refusing to overwrite '+archive);
  execFileSync('tar',['-czf',archive,'-C',release,inventory,'public'],{stdio:'inherit'});
  console.log(JSON.stringify(await archiveDigest(archive)));
}

async function main([action,...args]){
  if(action==='build'&&args.length<=1)return assemble(args[0]||'http://127.0.0.1:55812/');
  if(action==='compare'&&args.length===2)return comparePreview(canonical(args[0]),args[1]);
  if(action==='digest'&&args.length===1)return console.log(JSON.stringify(await archiveDigest(canonical(args[0]))));
  if(action==='install'&&args.length===4)return install(canonical(args[0]),canonical(args[1]),args[2],args[3]);
  if(action==='check'&&args.length===2)return validateRelease(canonical(args[0]),args[1]);
  throw Error('Usage: build [REVIEW_URL] | compare STAGE REVIEW_URL | digest ARCHIVE | install STAGE SHOP NEW_DIRECTORY INVENTORY_SHA256 | check DIRECTORY INVENTORY_SHA256');
}
main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1});
