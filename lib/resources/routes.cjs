'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto');
const {requireSuperadmin,fail}=require('./access.cjs');
const {validateEntry,publicCatalog,normalizeSources}=require('./catalog.cjs');
const {createStorage,UUID,HASH}=require('./storage.cjs');
const {createReleases}=require('./releases.cjs');
const {createJobs}=require('./jobs.cjs');
const isResourceChunk=req=>req.method==='PUT'&&/^\/api\/resources\/admin\/uploads\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/chunks\/\d+$/i.test((req.url||'').split('?')[0]);

function createResourceRoutes({auth,get,write,body,enabled=false,root='',legacyRoot='',minFree,inspect,worker=true,queueOnly=false}){
 const storage=root?createStorage({root,legacyRoot,...(minFree===undefined?{}:{minFree})}):null;
 function checked(result){
  if(result.status<400&&result.body!=null)return result.body;
  const message=result.body?.message||'';
  const status=message.includes('RESOURCE_FORBIDDEN')?403:message.includes('RESOURCE_CONFLICT')?409:message.includes('RESOURCE_NOT_FOUND')?404:message.includes('RESOURCE_LIMIT')?429:message.includes('RESOURCE_REFERENCED')?409:message.includes('RESOURCE_INVALID')?400:503;
  throw fail(status,/RESOURCE_/.test(message)?message.replace(/^RESOURCE_[A-Z_]+:\s*/, ''):'资源服务暂时不可用，请检查迁移和服务配置');
 }
 const command=async(actor,action,input={})=>checked(await write('POST','/rest/v1/rpc/resource_command',{p_actor:actor,p_action:action,p_input:input}));
 const getJob=async(actor,id)=>{
  if(!UUID.test(id))throw fail(400,'任务编号无效');
  const rows=checked(await get('/rest/v1/resource_jobs?'+new URLSearchParams({id:'eq.'+id,actor:'eq.'+actor,select:'*',limit:'1'})));
  if(!rows[0])throw fail(404,'任务不存在或不属于当前账号');return rows[0];
 };
 const releases=storage?createReleases({command,storage}):null;
 const jobs=storage?createJobs({command,getJob,storage,releases,...(inspect?{inspect}:{})}):null;
 const start=(actor,id)=>{if(queueOnly)return;jobs.process(actor,id).catch(()=>{});};
 async function recover(){
  if(!jobs||!enabled||!worker)return;
  try{
   const expired=await command(null,'maintenance');for(const id of expired)await storage.pruneWork(id);
   const query=new URLSearchParams({or:'(status.eq.queued,and(status.eq.processing,lease_until.lt.'+new Date().toISOString()+'))',select:'id,actor',order:'created_at.asc',limit:'32'});
   const pending=checked(await get('/rest/v1/resource_jobs?'+query));
   for(const job of pending)start(job.actor,job.id);
  }catch{/* 数据库未就绪时等待下轮；任务状态保留，不重建或清空队列。 */}
 }
 const timer=jobs&&enabled&&worker?setInterval(recover,5000):null;timer?.unref();
 function send(res,cors,status,value){res.writeHead(status,{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));return true;}
 async function stream(req,res,cors,object,immutable=false){
  const file=storage.objectPath(object),stat=await fsp.stat(file);
  if(!stat.isFile())throw fail(404,'资源文件不存在');
  const headers={...cors,'Content-Type':object.mime,'Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Cache-Control':immutable?'public, max-age=31536000, immutable':'no-store',ETag:'"'+object.id+'"'};
  if(immutable&&req.headers['if-none-match']===headers.ETag){delete headers['Content-Length'];res.writeHead(304,headers);res.end();return true;}
  res.writeHead(200,headers);if(req.method==='HEAD')res.end();else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);return true;
 }
 async function binary(req){
  const limit=storage.chunkSize,chunks=[];let length=0;
  for await(const piece of req){length+=piece.length;if(length>limit)throw fail(413,'分片超过上传上限');chunks.push(piece);}
  return Buffer.concat(chunks,length);
 }
 async function handler(req,res,cors,urlPath){
  if(!urlPath.startsWith('/api/resources/')&&!urlPath.startsWith('/static-resources/'))return false;
  try{
   if(!enabled){if(urlPath==='/api/resources/catalog')return send(res,cors,200,{managed:false});return send(res,cors,503,{message:'资源后台尚未启用'});}
   if(urlPath==='/api/resources/catalog'){
    if(!['GET','HEAD'].includes(req.method))throw fail(405,'请求方式不正确');
    const snapshot=checked(await write('POST','/rest/v1/rpc/resource_public_catalog',{}));
    const view=publicCatalog(snapshot),etag='"'+(view.id?view.id+':'+view.generation:'unmanaged')+'"';
    if(req.headers['if-none-match']===etag){res.writeHead(304,{ETag:etag,'Cache-Control':'no-cache'});res.end();return true;}
    res.writeHead(200,{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-cache',ETag:etag});res.end(req.method==='HEAD'?undefined:JSON.stringify(view));return true;
   }
   if(urlPath.startsWith('/static-resources/')){
    if(!storage||!['GET','HEAD'].includes(req.method))throw fail(404,'资源文件不存在');
    let object;
    const modern=/^\/static-resources\/([a-f0-9-]{36})\/objects\/([a-f0-9]{64})\.(png|glb|ttf|otf|json)$/.exec(urlPath);
    if(modern&&UUID.test(modern[1])){
     const links=checked(await get('/rest/v1/resource_bindings?'+new URLSearchParams({scope:'eq.'+modern[1],object_id:'eq.'+modern[2],select:'object_id',limit:'1'})));
     if(links.length)object=checked(await get('/rest/v1/resource_objects?'+new URLSearchParams({id:'eq.'+modern[2],status:'eq.ready',select:'*',limit:'1'})))[0];
     if(object&&!object.storage_key.endsWith('.'+modern[3]))object=null;
    }else if(urlPath.startsWith('/static-resources/20261203-v1/')){
     const key='legacy/'+urlPath.slice('/static-resources/20261203-v1/'.length);
     const known=require('../../data/static-resources/manifest.json').files.find(file=>'legacy/'+file.path===key);
     if(known){const record=checked(await get('/rest/v1/resource_objects?'+new URLSearchParams({id:'eq.'+known.sha256,select:'*',limit:'1'})))[0];if(record)object={...record,storage_key:key};}
    }
    if(!object)throw fail(404,'资源文件不存在');return await stream(req,res,cors,object,true);
   }
   const actor=await requireSuperadmin(req,auth);
   const action=urlPath.slice('/api/resources/admin/'.length);
   if(!urlPath.startsWith('/api/resources/admin/'))throw fail(404,'资源接口不存在');
   if(action==='state'&&req.method==='GET')return send(res,cors,200,await command(actor.id,'state'));
   const jobRead=/^jobs\/([a-f0-9-]{36})$/.exec(action);
   if(jobRead&&req.method==='GET')return send(res,cors,200,await getJob(actor.id,jobRead[1]));
   const preview=/^objects\/([a-f0-9]{64})$/.exec(action);
   if(preview&&['GET','HEAD'].includes(req.method)){
    if(!storage)throw fail(503,'尚未配置资源工作目录');
    const object=checked(await get('/rest/v1/resource_objects?'+new URLSearchParams({id:'eq.'+preview[1],status:'eq.ready',select:'*',limit:'1'})))[0];
    if(!object)throw fail(404,'资源对象不存在');return await stream(req,res,cors,object);
   }
   const chunk=/^uploads\/([a-f0-9-]{36})\/chunks\/(\d+)$/.exec(action);
   if(chunk&&req.method==='PUT'){
    if(!storage)throw fail(503,'尚未配置资源工作目录');
    const job=await getJob(actor.id,chunk[1]);
    if(job.status!=='uploading')throw fail(409,'该任务不再接受分片');
    const received=await storage.chunk(job.id,Number(chunk[2]),await binary(req),job.input);
    return send(res,cors,200,await command(actor.id,'job',{id:job.id,status:'uploading',received}));
   }
   if(req.method!=='POST')throw fail(404,'资源接口不存在或请求方式不正确');
   const input=JSON.parse(await body(req));
   if(action==='entries/save'){
    const valid=validateEntry(input);
    const previous=checked(await get('/rest/v1/resource_entries?'+new URLSearchParams({kind:'eq.'+valid.kind,key:'eq.'+valid.key,select:'data',limit:'1'})))[0];
    return send(res,cors,200,await command(actor.id,'save',await normalizeSources(valid,previous?.data)));
   }
   if(action==='entries/delete'){
    if(!['decor','font','brand'].includes(input.kind)||typeof input.key!=='string'||!Number.isSafeInteger(input.expectedRevision))throw fail(400,'条目参数无效');
    return send(res,cors,200,await command(actor.id,'delete',input));
   }
   if(!storage)throw fail(503,'尚未配置资源专用工作目录');
   if(action==='uploads'){
    const upload={kind:input.kind,bytes:input.bytes,sha256:input.sha256,language:input.language||'简中',filename:typeof input.filename==='string'?input.filename.split(/[\\/]/).at(-1).slice(0,255):''};
    if(!['简中','繁中','外文'].includes(upload.language))throw fail(400,'字体语种无效');
    const job=await command(actor.id,'job',{type:'upload',status:'uploading',input:upload});
    try{await storage.begin(job.id,upload);}catch(error){await command(actor.id,'job',{id:job.id,status:'failed',error:error.message});throw fail(400,error.message);}
    return send(res,cors,201,{...job,chunkSize:storage.chunkSize});
   }
   const complete=/^uploads\/([a-f0-9-]{36})\/complete$/.exec(action);
   if(complete){const job=await getJob(actor.id,complete[1]);if(job.status!=='uploading')throw fail(409,'该任务不能重复完成');await command(actor.id,'job',{id:job.id,status:'queued'});start(actor.id,job.id);return send(res,cors,202,{id:job.id});}
   const cancel=/^jobs\/([a-f0-9-]{36})\/(cancel|retry)$/.exec(action);
   if(cancel){await getJob(actor.id,cancel[1]);if(cancel[2]==='cancel')return send(res,cors,200,await jobs.cancel(actor.id,cancel[1]));jobs.retry(actor.id,cancel[1]).catch(()=>{});return send(res,cors,202,{id:cancel[1]});}
   if(action==='releases'){
    if(typeof input.idempotencyKey!=='string'||!input.idempotencyKey.length||input.idempotencyKey.length>160||!Number.isSafeInteger(input.draftRevision)||input.draftRevision<0||(input.baseRelease!==null&&!UUID.test(input.baseRelease||'')))throw fail(400,'发布参数无效');
    const job=await command(actor.id,'job',{type:'publish',status:'queued',input:{baseRelease:input.baseRelease,draftRevision:input.draftRevision,idempotencyKey:input.idempotencyKey,releaseId:crypto.randomUUID()}});
    start(actor.id,job.id);return send(res,cors,202,{id:job.id});
   }
   if(action==='rollback'){if(!UUID.test(input.targetRelease||''))throw fail(400,'回退版本无效');return send(res,cors,200,await releases.rollback(actor.id,input));}
   if(action==='references'||action==='cleanup'){
    if(!HASH.test(input.objectId||''))throw fail(400,'资源对象编号无效');
    return send(res,cors,200,action==='references'?await command(actor.id,'references',input):await releases.cleanup(actor.id,input));
   }
   throw fail(404,'资源接口不存在');
  }catch(error){
   if(res.headersSent){res.destroy();return true;}
   return send(res,cors,error.status||(error instanceof SyntaxError?400:503),{message:error.status?error.message:'资源请求未完成，请检查服务配置后重试'});
  }
 }
 handler.close=()=>{if(timer)clearInterval(timer);};
 return handler;
}
module.exports={createResourceRoutes,isResourceChunk};
