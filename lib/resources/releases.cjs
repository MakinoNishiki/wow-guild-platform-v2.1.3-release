'use strict';
const crypto=require('node:crypto'),fs=require('node:fs/promises');
const {fail}=require('./access.cjs');
const {validateEntry}=require('./catalog.cjs');

function createReleases({command,storage}){
 async function publish(actor,input){
  const state=await command(actor,'state');
  const previous=state.releases.find(r=>r.idempotency_key===input.idempotencyKey);
  if(previous){
   if(previous.request.baseRelease!==input.baseRelease||previous.request.expectedDraftRevision!==input.draftRevision)throw fail(409,'发布标识已用于其他基准版本或草稿');
   return {id:previous.id};
  }
  if(state.activeRelease!==input.baseRelease)throw fail(409,'活动版本已变化，请重新预览');
  if(state.draftRevision!==input.draftRevision)throw fail(409,'预览后草稿已变化，请重新预览再发布');
  const objects=new Map(state.objects.map(o=>[o.id,o]));
  const fontNames=new Set();
  for(const entry of state.entries.filter(e=>!e.deleted)){
   if(entry.kind==='font'){
    const name=(entry.data.name||entry.data.n).trim().normalize('NFC').toLocaleLowerCase('en-US');
    if(fontNames.has(name))throw fail(400,'字体名称重复，请用字重或来源区分名称');fontNames.add(name);
   }
   const bindings=state.bindings.filter(b=>b.kind===entry.kind&&b.key===entry.key);
   validateEntry({...entry,expectedRevision:entry.revision,bindings});
   for(const binding of bindings){
    if(!binding.objectId)continue;
    const object=objects.get(binding.objectId);
    const kind=binding.slot==='model'?'model':binding.slot==='original'?'font':binding.slot==='sample'?'sample':binding.slot==='license'?'license':'image';
    if(object?.kind!==kind||object.status!=='ready')throw fail(400,'绑定素材类型不正确或尚未处理完成');
   }
   if(entry.kind==='font'&&!bindings.some(b=>b.slot==='original'&&b.objectId))throw fail(400,'字体尚未绑定原件');
   if(entry.kind==='font'){
    const original=bindings.find(b=>b.slot==='original')?.objectId,sample=objects.get(bindings.find(b=>b.slot==='sample')?.objectId);
    const legacy=entry.data.legacySource?.[0]===original&&/^[a-f0-9]{14}$/.test(entry.data.pack||'');
    if(!legacy&&sample?.metadata?.fontSha!==original)throw fail(400,'请为此字体原件生成并绑定匹配样张后再发布');
   }
  }
  const used=new Set(state.bindings.map(b=>b.objectId).filter(Boolean));
  const releaseId=input.releaseId||crypto.randomUUID();
  await storage.prepare(releaseId,state.objects.filter(o=>used.has(o.id)));
  return command(actor,'publish',{baseRelease:input.baseRelease,idempotencyKey:input.idempotencyKey,releaseId,expectedDraftRevision:state.draftRevision,objectsReady:true});
 }
 async function rollback(actor,input){
  const state=await command(actor,'state');
  if(!state.releases.some(r=>r.id===input.targetRelease))throw fail(404,'回退版本不存在');
  const snapshot=await command(actor,'release',{id:input.targetRelease});
  await storage.prepare(input.targetRelease,snapshot.objects);
  return command(actor,'rollback',input);
 }
 async function cleanup(actor,input){
  const object=await command(actor,'cleanup',input);
  if(!object)throw fail(404,'资源对象不存在');
  // 数据库先锁定为deleting，禁止并发新绑定；磁盘清理完成后再移除对象记录。
  await fs.unlink(storage.objectPath(object)).catch(error=>{if(error.code!=='ENOENT')throw error;});
  return command(actor,'cleanup-finish',input);
 }
 return {publish,rollback,cleanup};
}
module.exports={createReleases};
