'use strict';
// Node 24.18.0, outside the checkout. PACK contains release-inventory.json
// and public/, STORE holds the shared wardrobe assets.
// node scripts/collection-looks.cjs build --root NEW_ABS_DIR --collection PACK --shop STORE
// node scripts/collection-looks.cjs check --root ABS_DIR --collection PACK --shop STORE
// node scripts/collection-looks.cjs verify --root ABS_DIR
// node scripts/collection-looks.cjs public [--origin http://127.0.0.1:PORT]
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {parseArgs}=require('node:util');
const {setTimeout:wait}=require('node:timers/promises');
const z=require('node:zlib');

const COLLECTION='37a6575e9c3ca573ce8a8bd48aca9daead3bcf8425ca77fd51b17512c9c9ab73';
const INDEX='f47f9731043f3da25fc252e78678f658e342d19c6bedd494f8d925044ce1c41d';
const PREFIX='/collection/wardrobe/quick/look-'+INDEX.slice(0,12)+'/';
const SITE='https://wow.ddctl.com';
const COUNT=32;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=v=>Buffer.from(JSON.stringify(v));
const partName=i=>'part-'+i+'.json';

function sources(collection,shop){
  const raw=fs.readFileSync(path.join(collection,'release-inventory.json'));
  assert.equal(sha(raw),COLLECTION,'Unexpected collection inventory');
  const manifest=JSON.parse(raw);
  assert.equal(sha(fs.readFileSync(path.join(shop,'release-inventory.json'))),manifest.shopSHA256,'Unexpected shop inventory');
  function read(url){
    const row=manifest.files.find(f=>f.url===url);
    assert(row&&['shop','collection'].includes(row.source),url);
    const bytes=fs.readFileSync(path.join(row.source==='shop'?shop:path.join(collection,'public'),url));
    assert.equal(bytes.length,row.bytes,url);
    assert.equal(sha(bytes),row.sha256,url);
    return bytes;
  }
  const menu=JSON.parse(read('wardrobe/quick/index.json'));
  const human=JSON.parse(read('wardrobe/quick/1-0.json'));
  const effects=JSON.parse(read('wardrobe/effects/index.json'));
  const catalog=read('catalog.json'),body=read('wardrobe/assets/1-0.glb');
  const data=JSON.parse(catalog),variants=data.items.flatMap(row=>row.variants);
  assert.equal(menu.build,effects.build);
  assert.equal(menu.build,data.build);
  assert(human.id==='1-0'&&human.mesh==='1-0.glb');
  assert.equal(variants.length,5776);
  const refs=effects.refs;
  assert.deepEqual(new Set(variants.map(v=>String(v.key))),new Set(Object.keys(refs.raid)));
  assert.equal(variants.filter(v=>v.glb).length,1025);
  for(const v of variants){
    const k=String(v.key);
    assert(/^[1-9]\d*$/.test(k)&&Number.isSafeInteger(+k)&&refs.raid[k],k);
    assert.equal(!!human.equipment[k],!v.glb,k);
    assert.equal(!!menu.items[k],!v.glb,k);
  }
  return {catalog,body,menu,human,refs};
}

function partBytes({menu,human,refs},keys){
  const items={},equipment={},partRefs={raid:{}};
  const {build,defaults}=menu;
  for(const k of [String(defaults.shirt),String(defaults.pants),...keys]){
    if(refs.raid[k])partRefs.raid[k]=refs.raid[k];
    if(refs[k])partRefs[k]=refs[k];
    if(!human.equipment[k])continue;
    const {slot,layer}=menu.items[k];
    items[k]={slot,layer};
    equipment[k]={...human.equipment[k],slot};
  }
  return json({build,items,defaults,body:{...human,equipment},refs:partRefs});
}

function build(reference){
  const {catalog,body,refs}=reference;
  const files=new Map(),keys=Object.keys(refs.raid);
  const parts=Array.from({length:COUNT},(_,i)=>{
    const bytes=partBytes(reference,keys.filter(k=>Number(k)%COUNT===i));
    files.set(partName(i),bytes);
    return sha(bytes);
  });
  const index=json({version:1,catalog:sha(catalog),body:sha(body),parts});
  assert.equal(sha(index),INDEX,'Unexpected look pack');
  for(const [name,bytes] of [['catalog.json',catalog],['1-0.glb',body]]){
    files.set(name,bytes);
    const gzip=z.gzipSync(bytes,{level:9});
    gzip[9]=255;
    files.set(name+'.gz',gzip);
    files.set(name+'.br',z.brotliCompressSync(bytes,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}}));
  }
  files.set('index.json',index);
  return files;
}

function outside(parent,child){
  const rel=path.relative(parent,child);
  return path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep);
}
function target(root,collection,shop){
  assert(root&&path.isAbsolute(root)&&path.basename(root),'Pass an absolute output directory');
  const parent=fs.realpathSync(path.dirname(root));
  for(const source of [fs.realpathSync(path.join(__dirname,'..')),collection,shop]){
    assert(outside(source,parent),'Build outside the checkout and source releases');
  }
  // The private Windows release cache may be below a user-profile dotfiles
  // checkout. Still refuse a nested repository anywhere inside that cache.
  const cache=process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'WoWButler','releases');
  for(let dir=parent;;dir=path.dirname(dir)){
    assert(!fs.existsSync(path.join(dir,'.git')),'Build outside Git repositories');
    if(dir===path.dirname(dir)||(cache&&path.relative(cache,dir)===''))break;
  }
  assert(!fs.existsSync(root),'Refusing to overwrite a release');
}
function generate(root,collection,shop){
  target(root,collection,shop);
  const reference=sources(collection,shop),files=build(reference);
  fs.mkdirSync(root);
  // A missing index signals an interrupted build. Never replace or clean a directory.
  for(const [name,bytes] of files)fs.writeFileSync(path.join(root,name),bytes,{flag:'wx'});
  return reference;
}

// The manifest anchors decoded bytes. The sidecar pins separately detect
// trailing gzip streams and alternate encodings with the same decoded data.
const binaries=[
  {name:'catalog.json',field:'catalog',size:3083229,
   br:[160398,'b7853a86cf5f2e034557ce68730a788f2c773e7e2e4c35833cfad9df7a09f228'],
   gzip:[270376,'e029af15ee136d198829fbd77b99a9d0e7f22da719608a95d6468a2a477a68bf']},
  {name:'1-0.glb',field:'body',size:698968,
   br:[443475,'8f0d5956d579afdea27161703df939a0ec5c963db2f78f16340f2561f96dc9ba'],
   gzip:[502200,'b80b65aabb3da16ded35160f1f7fed2a23ba03a79f1c68ff3053423e66523755']}
];
const codings=['br','gzip'];

function manifest(bytes){
  assert.equal(sha(bytes),INDEX,'Digest mismatch: index.json');
  const index=JSON.parse(bytes);
  assert.equal(index.version,1);
  assert.equal(index.parts.length,COUNT);
  return index;
}

// Check each source projection, including extra body-specific material,
// particle and layer data. Never let a key from another bucket pass.
function comparePart(part,source,i){
  const {menu,human,refs}=source;
  const {equipment,...actor}=part.body;
  const {equipment:all,...expected}=human;
  assert.deepEqual(actor,expected);
  assert.equal(part.build,menu.build);
  assert.deepEqual(part.defaults,menu.defaults);
  const keys=Object.keys(refs.raid).filter(k=>Number(k)%COUNT===i);
  const ids=keys.concat(String(menu.defaults.shirt),String(menu.defaults.pants));
  const wearable=ids.filter(k=>all[k]);
  assert.deepEqual(new Set(Object.keys(equipment)),new Set(wearable));
  assert.deepEqual(new Set(Object.keys(part.items)),new Set(wearable));
  assert.deepEqual(new Set(Object.keys(part.refs.raid)),new Set(ids.filter(k=>refs.raid[k])));
  assert.deepEqual(new Set(Object.keys(part.refs)),new Set(['raid',...ids.filter(k=>refs[k])]));
  for(const k of ids){
    assert.deepEqual(part.refs.raid[k],refs.raid[k],k);
    assert.deepEqual(part.refs[k],refs[k],k);
    if(!all[k])continue;
    const {slot,layer}=menu.items[k];
    assert(slot&&Number.isSafeInteger(layer),k);
    assert.deepEqual(part.items[k],{slot,layer},k);
    assert.deepEqual(equipment[k],{...all[k],slot},k);
  }
}
function verify(root,source){
  assert(fs.lstatSync(root).isDirectory(),'Expected a real directory');
  const entries=fs.readdirSync(root,{withFileTypes:true});
  assert(entries.every(e=>e.isFile()),'Expected only regular files');
  const pending=new Set(entries.map(e=>e.name));
  let total=0;
  function take(name,limit,hash){
    assert(pending.delete(name),'Missing '+name);
    const file=path.join(root,name),stat=fs.statSync(file);
    assert(stat.size<=limit,'Oversized '+name);
    const b=fs.readFileSync(file);
    if(hash)assert.equal(sha(b),hash,'Digest mismatch: '+name);
    total+=b.length;
    return b;
  }
  const index=manifest(take('index.json',4096));
  for(const row of binaries){
    const raw=take(row.name,row.size,index[row.field]);
    if(source)assert(raw.equals(source[row.field]),row.name);
    for(const coding of codings){
      const name=row.name+(coding==='br'?'.br':'.gz');
      const bytes=take(name,...row[coding]);
      const decode=coding==='br'?z.brotliDecompressSync:z.gunzipSync;
      assert(decode(bytes,{maxOutputLength:row.size}).equals(raw),'Decoded bytes differ: '+name);
    }
  }
  let keys=0,wearables=0;
  for(let i=0;i<COUNT;i++){
    const part=JSON.parse(take(partName(i),192*1024,index.parts[i]));
    const ids=Object.keys(part.refs.raid);
    assert(ids.every(k=>+k%COUNT===i),'Unexpected bucket');
    keys+=ids.length;
    wearables+=ids.filter(k=>part.body.equipment[k]).length;
    if(source)comparePart(part,source,i);
  }
  assert.equal(pending.size,0,'Unexpected files in look pack');
  assert.equal(keys,5776);
  assert.equal(wearables,4751);
  return {index:INDEX,files:entries.length,total,parts:COUNT,keys,wearables,weapons:keys-wearables,verifiedAgainstSource:!!source};
}

// A separate process uses the release pacer for all production transfers.
// Fetch decodes HTTP encodings before the hash comparison. Inspect the
// encoded length too, and check identity ranges against those decoded bytes.
async function publicCheck(origin=SITE){
  if(origin===SITE)require('./release/public-fetch.cjs');
  else assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)&&new URL(origin).origin===origin,
    'Use the production origin or an explicit loopback port');
  let reads=0,total=0,retries=0;
  async function read(name,expected,limit,coding='gzip',length,range){
    const url=origin+PREFIX+name+'?v=20261227.5';
    const headers={'Accept-Encoding':coding};
    if(range)headers.Range='bytes='+range.split('/')[0];
    const type=name.endsWith('.json')?'application/json':'model/gltf-binary';
    for(let attempt=0;;attempt++){
      try{
        const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(35000)});
        try{
          if([408,429,502,503,504].includes(r.status))throw Object.assign(Error(name+' HTTP '+r.status),{retry:true});
          assert.equal(r.status,range?206:200,name+' HTTP '+r.status);
          assert.equal((r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),type,name);
          assert.equal(r.headers.get('content-encoding')||'identity',coding,'Encoding: '+name);
          if(length)assert.equal(Number(r.headers.get('content-length')),length,'Wire length: '+name);
          if(range)assert.equal(r.headers.get('content-range'),'bytes '+range,name);
          let size=0;
          const chunks=[];
          for await(const chunk of r.body){
            size+=chunk.length;
            assert(size<=limit,'Oversized '+name);
            chunks.push(chunk);
          }
          const bytes=Buffer.concat(chunks);
          assert.equal(sha(bytes),expected,'Digest mismatch: '+name);
          reads++;
          total+=size;
          return bytes;
        }finally{if(r.body&&!r.bodyUsed)await r.body.cancel();}
      }catch(e){
        if(attempt>=2||!(e.retry||e.name==='TimeoutError'||e.cause?.code&&e.name==='TypeError'))throw e;
        retries++;
        await wait(2000*(attempt+1));
      }
    }
  }
  const index=manifest(await read('index.json',INDEX,4096));
  for(let i=0;i<COUNT;i++)await read(partName(i),index.parts[i],192*1024);
  for(const row of binaries){
    let decoded;
    for(const coding of codings){
      decoded=await read(row.name,index[row.field],row.size,coding,row[coding][0]);
    }
    for(const offset of [0,row.size-4096]){
      const expected=sha(decoded.subarray(offset,offset+4096));
      await read(row.name,expected,4096,'identity',4096,offset+'-'+(offset+4095)+'/'+row.size);
    }
  }
  assert.equal(reads,41);
  return {index:INDEX,files:39,reads,total,retries};
}

async function main(){
  const {positionals,values}=parseArgs({allowPositionals:true,options:{
    collection:{type:'string'},shop:{type:'string'},root:{type:'string'},origin:{type:'string'}
  }});
  const [action]=positionals;
  assert(positionals.length===1&&['build','check','verify','public'].includes(action));
  if(action==='public'){
    assert(Object.keys(values).every(k=>k==='origin'));
    return publicCheck(values.origin);
  }
  assert(values.origin===undefined);
  const {root}=values;
  assert(root&&path.isAbsolute(root),'Pass an absolute --root directory');
  if(action==='verify'){
    assert(!values.collection&&!values.shop,'Use check to compare sources');
    return verify(root);
  }
  assert(values.collection&&values.shop,'Pass --collection and --shop');
  const collection=fs.realpathSync(values.collection),shop=fs.realpathSync(values.shop);
  const ref=action==='build'?generate(root,collection,shop):sources(collection,shop);
  return verify(root,ref);
}
if(require.main===module){
  main().then(result=>console.log(JSON.stringify(result))).catch(error=>{
    console.error(error.message,error.cause?.code||'');
    process.exitCode=1;
  });
}
module.exports={verify,publicCheck,partBytes,comparePart};
