'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {isolatedInspect}=require('../../scripts/resources/worker.cjs');

function createJobs({command,getJob,storage,releases,inspect=isolatedInspect}){
 const running=new Map();let tail=Promise.resolve();
 async function process(actor,id){
  if(running.has(id))return running.get(id);
  if(running.size>=32)throw Object.assign(Error('资源任务繁忙，请稍后重试'),{status:429});
  const task=tail.then(()=>execute(actor,id)).finally(()=>running.delete(id));
  tail=task.catch(()=>{});running.set(id,task);return task;
 }
 async function execute(actor,id){
  const job=await command(actor,'claim-job',{id});
  if(!job)return getJob(actor,id);
  try{
   let result;
   if(job.type==='publish')result=await releases.publish(actor,job.input);
   else if(job.type==='upload'){
    const staged=await storage.assemble(id,job.input);
    const description=await inspect(staged,job.input.kind,job.input.language||'简中');
    description.metadata={...description.metadata,name:job.input.filename||''};
    if(job.input.kind==='font')description.metadata.fontSha=job.input.sha256;
    const object=await storage.accept(staged,description,job.input);
    const registered=await command(actor,'object',object);
    if(registered.status!=='ready')throw Error('同一资源正在清理，请稍后重试');
    result={object:registered};
    if(description.sample){
     const sample=description.sample;
     if(path.resolve(path.dirname(sample.path))!==path.resolve(storage.jobDir(id)))throw Error('样张输出目录无效');
     const file=await storage.accept(sample.path,{kind:'sample',extension:'json',mime:'application/json',metadata:description.metadata},sample);
     result.sample=await command(actor,'object',file);
    }
   }else throw Error('未知的资源任务类型');
   return command(actor,'job',{id,status:'ready',result});
  }catch(error){
   const message=error.status?error.message:'文件处理或发布失败，请检查文件、空间和处理依赖后重试';
   return command(actor,'job',{id,status:'failed',error:message,result:{}});
  }
 }
 async function cancel(actor,id){
  if(running.has(id))throw Object.assign(Error('任务正在处理，请等待结果后操作'),{status:409});
  const job=await getJob(actor,id);if(job.status==='ready')return job;
  return command(actor,'job',{id,status:'cancelled'});
 }
 async function retry(actor,id){
  const job=await getJob(actor,id);
  if(job.status!=='failed')throw Object.assign(Error('仅失败任务可以重试'),{status:409});
  await command(actor,'job',{id,status:'queued',result:{}});return process(actor,id);
 }
 return {process,cancel,retry,running};
}
module.exports={createJobs};
