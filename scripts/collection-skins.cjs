'use strict';
// Node 24.18.0. Build a new private directory or compare it to approved sources:
// node scripts/collection-skins.cjs build --root NEW_ABS_DIR --collection PACK --shop STORE
// node scripts/collection-skins.cjs check --root ABS_DIR --collection PACK --shop STORE
// node scripts/collection-skins.cjs verify --root ABS_DIR  (standalone, no sources)
// node scripts/collection-skins.cjs public  (paced, before AND after switching)
// node scripts/collection-skins.cjs public --origin http://127.0.0.1:PORT
// PACK contains public/ and release-inventory.json. STORE holds shared assets.
// Only the three fixed files and digest-named skin shards are for publication.
const fs=require('node:fs');
const path=require('node:path');
const {parseArgs}=require('node:util');
const {setTimeout:wait}=require('node:timers/promises');
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const assert=require('node:assert/strict');

const INDEX='179d80184fb47ce97215840089cd5475f2a22754d2f6f62e7cf5d07f211643b1';
const SOURCE='7cc839fb8f43fdc02b1f67a30b64869f8ec75dba6f2405e9ddd37bd51cd2cc91';
const SITE='https://wow.ddctl.com';
const PREFIX='/collection/wardrobe/quick/skin-v1/';
const MAX_FILE=512*1024;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function json(value){return Buffer.from(JSON.stringify(value));}
function gzip(bytes){
  const body=gzipSync(bytes);
  body[9]=255; // No platform-specific OS metadata in content addresses.
  return body;
}
function build({base,menu,parts}){
  const models={},files=new Map();
  const body=gzip(base),mini=json(menu);
  files.set('base.bin',body);
  files.set('menu.json',mini);
  for(const [key,raw] of parts()){
    if(!raw.length){models[key]=null;continue;}
    const bytes=gzip(raw),digest=sha(bytes);
    models[key]=digest;
    files.set('skin-'+digest+'.bin',bytes);
  }
  const index=json({version:1,id:'1-0',source:SOURCE,base:sha(body),menu:sha(mini),models});
  files.set('index.json',index);
  assert.equal(sha(index),INDEX,'Unexpected output. Use the approved inputs and compression runtime.');
  return files;
}
function decodeIndex(bytes){
  const index=JSON.parse(bytes);
  assert(index.version===1&&index.id==='1-0'&&index.source===SOURCE);
  assert.equal(Object.keys(index.models).length,4751);
  const hashes=new Set(Object.values(index.models));
  assert(hashes.delete(null)&&hashes.size===403);
  for(const hash of hashes)assert.match(hash,/^[0-9a-f]{64}$/);
  return {index,hashes};
}
function verify(root,reference){
  assert(fs.lstatSync(root).isDirectory(),'Expected an independent directory');
  const entries=fs.readdirSync(root,{withFileTypes:true});
  assert(entries.every(e=>e.isFile()),'Expected only regular files');
  const missing=new Set(entries.map(e=>e.name));
  function take(name,hash){
    assert(missing.delete(name),'Missing '+name);
    const file=path.join(root,name);
    assert(fs.statSync(file).size<=MAX_FILE,'Oversized '+name);
    const bytes=fs.readFileSync(file);
    assert.equal(sha(bytes),hash,'Digest mismatch: '+name);
    return bytes;
  }
  const {index,hashes}=decodeIndex(take('index.json',INDEX));
  const menu=JSON.parse(take('menu.json',index.menu));
  const base=gunzipSync(take('base.bin',index.base));
  const models=index.models,shards=new Map();
  for(const hash of hashes){
    const delta=gunzipSync(take('skin-'+hash+'.bin',hash));
    assert(delta.length&&delta.length%18===0,'Invalid skin shard');
    shards.set(hash,delta);
  }
  assert.equal(missing.size,0,'Unexpected files in skin pack');
  if(reference){
    assert.deepEqual(menu,reference.menu,'Menu differs from source');
    assert(base.equals(reference.base),'Body differs from source');
    const pending=new Set(Object.keys(models));
    for(const [key,raw] of reference.parts()){
      assert(pending.delete(key),'Missing model '+key);
      const digest=models[key];
      if(!raw.length)assert.equal(digest,null,key);
      else assert(shards.get(digest)?.equals(raw),'Skin table differs for '+key);
    }
    assert(!pending.size,'Extra models in skin index');
  }
  return {index:INDEX,files:entries.length,shards:shards.size,models:Object.keys(models).length,
    menu:Object.keys(menu.items).length,verifiedAgainstSource:!!reference};
}

// The pinned index is the entire allowlist. Do not follow redirects, accept
// partial reads, substitute samples or retry a digest error. Read sequentially.
async function publicCheck(origin=SITE){
  if(origin===SITE)require('./release/public-fetch.cjs');
  else assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)&&new URL(origin).origin===origin,
    'Use the production origin or an explicit loopback port');
  let files=0,total=0,retries=0;
  async function read(name,expected){
    const url=origin+PREFIX+name+'?v=20261227.5';
    const jsonFile=name.endsWith('.json');
    // Binary files are already gzip payloads. A second gzip layer would also
    // make the shared public checker's byte budget underestimate wire usage.
    const headers={'Accept-Encoding':jsonFile?'gzip':'identity'};
    for(let attempt=0;;attempt++){
      try{
        const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(35000)});
        try{
          if([408,429,502,503,504].includes(r.status))throw Object.assign(Error(name+' HTTP '+r.status),{retry:true});
          assert.equal(r.status,200,name+' HTTP '+r.status);
          const type=jsonFile?'application/json':'application/octet-stream';
          assert.equal((r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),type,name);
          const chunks=[];
          let size=0;
          for await(const part of r.body){
            size+=part.length;
            assert(size<=MAX_FILE,'Oversized '+name);
            chunks.push(part);
          }
          const bytes=Buffer.concat(chunks);
          assert.equal(sha(bytes),expected,'Digest mismatch: '+name);
          files++;
          total+=size;
          if(files%100===0)console.log('Public skin pack progress',files,'of 406');
          return bytes;
        }finally{if(r.body&&!r.bodyUsed)await r.body.cancel();}
      }catch(e){
        if(attempt>=2||!(e.retry||e.name==='TimeoutError'||e.cause?.code&&e.name==='TypeError'))throw e;
        retries++;
        await wait(2000*(attempt+1));
      }
    }
  }
  const {index,hashes}=decodeIndex(await read('index.json',INDEX));
  await read('menu.json',index.menu);
  await read('base.bin',index.base);
  for(const hash of hashes)await read('skin-'+hash+'.bin',hash);
  assert.equal(files,406);
  assert.equal(total,4482951);
  return {index:INDEX,files,total,retries};
}
function outside(parent,child){
  const rel=path.relative(parent,child);
  return path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep);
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
  if(action==='verify')return verify(root);
  assert(values.collection&&values.shop,'Source comparison requires --collection and --shop');
  const collection=fs.realpathSync(values.collection),shop=fs.realpathSync(values.shop);
  if(action==='build'){
    const parent=fs.realpathSync(path.dirname(root));
    for(const source of [fs.realpathSync(path.join(__dirname,'..')),collection,shop]){
      assert(outside(source,parent),'Build outside the checkout and source releases');
    }
    assert(!fs.existsSync(root),'Refusing to replace a release. Use check to validate.');
  }
  const {motionParts}=require('./collection-skins-source.cjs');
  const reference=motionParts(collection,shop,sha,SOURCE);
  if(action==='build'){
    const files=build(reference);
    fs.mkdirSync(root);
    // Never overwrite assets. The trusted index is written last.
    for(const [name,bytes] of files)fs.writeFileSync(path.join(root,name),bytes,{flag:'wx'});
  }
  return verify(root,reference);
}
if(require.main===module){
  main().then(result=>console.log(JSON.stringify(result))).catch(error=>{
    console.error(error.message,error.cause?.code||'');
    process.exitCode=1;
  });
}
module.exports={verify};
