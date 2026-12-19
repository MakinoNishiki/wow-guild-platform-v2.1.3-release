'use strict';
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const PREFIX='/assets/icons/items/';
const SOURCE='https://render.worldofwarcraft.com/icons/56/';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
// PNG signature + IHDR for 64 x 64, 8-bit RGBA, no interlacing, and final IEND.
const ICON_HEADER='89504e470d0a1a0a0000000d4948445200000040000000400806000000';
const ICON_END='0000000049454e44ae426082';
// Reviewed offline export, shared by the original 637 rows and the B correction.
const PORTAL_ICON_RELEASE='12.1.7.71535-f57853ef4e18';
const PORTAL_ICON_SHA256='f57853ef4e1828ba2eac63419f7417d784c5263fa7b1e89a22fd5da1297adac4';

// BUG-159. Only the trusted, off-checkout manifest can name a local icon.
// Keep this bounded snapshot separate from the upstream LRU and pending queue.
function readIconPack(directory,expected,maxImageBytes=65536){
  if(!path.isAbsolute(directory)||!/^[a-f0-9]{64}$/.test(expected))throw Error('Invalid icon pack settings');
  const root=fs.realpathSync.native(directory);
  const relative=path.relative(fs.realpathSync.native(path.join(__dirname,'..')),root);
  if(!path.isAbsolute(relative)&&!relative.startsWith('..'+path.sep))throw Error('Icon pack inside checkout');
  function file(name,limit){
    const target=path.join(root,name),stat=fs.lstatSync(target);
    if(!stat.isFile()||stat.size>limit)throw Error('Invalid icon file');
    return fs.readFileSync(target);
  }
  const raw=file('manifest.json',192*1024);
  if(digest(raw)!==expected)throw Error('Unverified icon manifest');
  const manifest=JSON.parse(raw),entries=manifest.files;
  if(manifest.version!==1||!Array.isArray(entries)||!entries.length||entries.length>1024)throw Error('Invalid icon manifest');
  const images=new Map(),missing=[];
  let previous=0,total=0;
  for(const {id,bytes,sha256} of entries){
    if(!Number.isSafeInteger(id)||id<=previous||id>999999999999||
      !Number.isInteger(bytes)||bytes<57||bytes>65536||typeof sha256!=='string'||
      !/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid icon entry');
    total+=bytes;
    if(total>8*1024*1024)throw Error('Oversized icon pack');
    previous=id;
    try{
      const data=file(id+'.png',Math.min(maxImageBytes,bytes));
      if(data.length!==bytes||digest(data)!==sha256||
        data.toString('hex',0,29)!==ICON_HEADER||
        data.toString('hex',bytes-12)!==ICON_END)throw Error('Invalid icon data');
      images.set(String(id),{status:200,data,type:'image/png',etag:'"'+sha256+'"'});
    }catch{missing.push(id);}
  }
  return {manifest,images,missing};
}

// ---- 固定图源、受限文件名；不接收用户提供的上游地址 ----
function iconKey(value){
  const text=String(value??'').toLowerCase();
  return /^(?:[1-9][0-9]{0,11}|(?=[a-z0-9_]*[a-z_])[a-z0-9_]{1,128})$/.test(text)?text:null;
}
const fault=status=>Object.assign(new Error('Item icon unavailable'),{status});
async function imageBytes(response,limit){
  if(!/^image\/jpeg(?:;|$)/i.test(response.headers.get('content-type')||'')||Number(response.headers.get('content-length'))>limit){
    await response.body?.cancel();throw fault(502);
  }
  const chunks=[];let bytes=0;
  for await(const chunk of response.body){
    bytes+=chunk.length;if(bytes>limit)throw fault(502);
    chunks.push(chunk);
  }
  const data=Buffer.concat(chunks);
  if(data.length<4||data.readUInt16BE(0)!==0xffd8||data.readUInt16BE(data.length-2)!==0xffd9)throw fault(502);
  return data;
}

function createItemIcons(options={}){
  const fetcher=options.fetcher||fetch,now=options.now||Date.now;
  const maxEntries=options.maxEntries??4096,maxBytes=options.maxBytes??32*1024*1024;
  const concurrency=options.concurrency??8,maxPending=options.maxPending??256;
  const timeoutMs=options.timeoutMs??8000,maxImageBytes=options.maxImageBytes??64*1024;
  let local;
  // server.js constructs this handler before loading .env. Read it once after
  // synchronous startup, or immediately if warm()/handle() is already called.
  function preset(){
    if(local)return local;
    local=new Map();
    let directory=options.iconDir??process.env.WB_LOOT_ICON_DIR;
    let expected=options.iconManifestSha256??process.env.WB_LOOT_ICON_MANIFEST_SHA256;
    const portal=process.env.WB_PORTAL_RESOURCE_ROOT;
    if(directory===undefined&&expected===undefined&&portal&&path.isAbsolute(portal)){
      directory=path.join(portal,'loot-icons',PORTAL_ICON_RELEASE);
      if(!fs.existsSync(directory))return local;
      expected=PORTAL_ICON_SHA256;
    }
    if(!directory)return local;
    const warn=options.warn??console.warn;
    try{
      const pack=readIconPack(directory,expected,maxImageBytes);
      local=pack.images;
      if(pack.missing.length)warn('[itemIcons] Unavailable preset icons: '+pack.missing.length+'. Using fallback for these icons.');
    }catch{warn('[itemIcons] Unverified preset. Using upstream fallback.');}
    return local;
  }
  queueMicrotask(preset);
  const cache=new Map(),pending=new Map(),queue=[];let bytes=0,active=0;
  function remember(key,value){
    if(cache.has(key)){bytes-=cache.get(key).data?.length||0;cache.delete(key);}
    cache.set(key,value);bytes+=value.data?.length||0;
    while(cache.size>maxEntries||bytes>maxBytes){const first=cache.keys().next().value;bytes-=cache.get(first).data?.length||0;cache.delete(first);}
  }
  function cached(key){
    const value=cache.get(key);if(!value)return null;
    if(value.expires<=now()){bytes-=value.data?.length||0;cache.delete(key);return null;}
    cache.delete(key);cache.set(key,value);return value;
  }
  async function download(key){
    const signal=AbortSignal.timeout(timeoutMs);
    try{
      const response=await fetcher(SOURCE+key+'.jpg',{redirect:'error',credentials:'omit',signal});
      if(response.status===403||response.status===404){await response.body?.cancel();return {status:404,expires:now()+60_000};}
      if(response.status!==200){await response.body?.cancel();throw fault(502);}
      const data=await imageBytes(response,maxImageBytes);
      return {status:200,data,type:'image/jpeg',etag:'"'+digest(data)+'"',expires:now()+(/^[0-9]+$/.test(key)?30:1)*86400_000};
    }catch(error){throw fault(signal.aborted?504:(error.status||502));}
  }
  function drain(){
    while(active<concurrency&&queue.length){
      const {key,resolve,reject}=queue.shift();active++;
      download(key).then(value=>{remember(key,value);resolve(value);},reject)
        .finally(()=>{active--;pending.delete(key);drain();});
    }
  }
  function read(value){
    const key=iconKey(value);if(!key)return Promise.reject(fault(404));
    const image=preset().get(key);if(image)return Promise.resolve(image);
    const valueCached=cached(key);if(valueCached)return Promise.resolve(valueCached);
    if(pending.has(key))return pending.get(key);
    if(pending.size>=maxPending)return Promise.reject(fault(503));
    const promise=new Promise((resolve,reject)=>queue.push({key,resolve,reject}));
    pending.set(key,promise);drain();return promise;
  }
  async function handle(req,res){
    const pathname=req.url.split('?',1)[0];if(!pathname.startsWith(PREFIX)||!pathname.endsWith('.jpg'))return false;
    if(!['GET','HEAD'].includes(req.method)){req.resume();res.writeHead(405,{Allow:'GET, HEAD','Cache-Control':'no-store'});res.end();return true;}
    const file=pathname.slice(PREFIX.length),key=iconKey(file.slice(0,-4));
    if(!key){res.writeHead(404,{'Cache-Control':'no-store'});res.end();return true;}
    try{
      const value=await read(key);if(res.destroyed)return true;
      if(value.status!==200){res.writeHead(value.status,{'Cache-Control':'no-store'});res.end();return true;}
      const headers={'Content-Type':value.type,'Cache-Control':/^[0-9]+$/.test(key)?'public, max-age=31536000, immutable':'public, max-age=86400','X-Content-Type-Options':'nosniff',ETag:value.etag};
      const matches=String(req.headers['if-none-match']||'').split(',').some(tag=>tag.trim()==='*'||tag.trim().replace(/^W\//,'')===value.etag);
      if(matches){res.writeHead(304,headers);res.end();return true;}
      res.writeHead(200,{...headers,'Content-Length':value.data.length});res.end(req.method==='HEAD'?undefined:value.data);
    }catch(error){if(!res.destroyed){res.writeHead(error.status||502,{'Cache-Control':'no-store'});res.end();}}
    return true;
  }
  async function warm(values){
    const keys=[...new Set(values.map(iconKey).filter(Boolean))];let cursor=0,loaded=0,failed=0;
    await Promise.all(Array.from({length:Math.min(concurrency,keys.length)},async()=>{
      while(cursor<keys.length){try{const value=await read(keys[cursor++]);value.status===200?loaded++:failed++;}catch{failed++;}}
    }));
    return {loaded,failed};
  }
  return {handle,warm};
}

// ---- 预热仅查询公开 RPC 的图标编号；不使用 service_role，不写数据库 ----
async function warmPublicItemIcons(icons,config,fetcher=fetch){
  if(!config.url||!config.anonKey)return {loaded:0,failed:0};
  const response=await fetcher(config.url.replace(/\/+$/,'')+'/rest/v1/rpc/get_public_loot_detail',{
    method:'POST',headers:{apikey:config.anonKey,Authorization:'Bearer '+config.anonKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(10_000)
  });
  if(!response.ok)throw fault(502);
  const rows=await response.json();if(!Array.isArray(rows)||rows.length>5000)throw fault(502);
  return icons.warm(rows.map(row=>row.icon_id));
}
module.exports={createItemIcons,warmPublicItemIcons,readIconPack};
