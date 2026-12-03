'use strict';
const {createHash}=require('node:crypto');
const PREFIX='/assets/icons/items/';
const SOURCE='https://render.worldofwarcraft.com/icons/56/';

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
      return {status:200,data,etag:'"'+createHash('sha256').update(data).digest('hex')+'"',expires:now()+(/^[0-9]+$/.test(key)?30:1)*86400_000};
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
      const headers={'Content-Type':'image/jpeg','Cache-Control':/^[0-9]+$/.test(key)?'public, max-age=31536000, immutable':'public, max-age=86400','X-Content-Type-Options':'nosniff',ETag:value.etag};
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
module.exports={createItemIcons,warmPublicItemIcons};
