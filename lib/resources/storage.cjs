'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HASH=/^[a-f0-9]{64}$/;
async function fingerprint(file){const digest=crypto.createHash('sha256');for await(const part of fs.createReadStream(file))digest.update(part);return digest.digest('hex');}

function createStorage({root,legacyRoot='',chunkSize=4*1024*1024,minFree=5*1024**3}){
 if(!root||!path.isAbsolute(root))throw Error('请配置资源专用绝对目录');
 const base=path.resolve(root);
 const verified=new Map();
 function within(key){
  if(typeof key!=='string'||key.includes('..')||key.includes('\\')||path.isAbsolute(key)||!key)throw Error('资源存储路径无效');
  const result=path.resolve(base,key);
  if(!result.startsWith(base+path.sep))throw Error('资源存储路径越界');
  let cursor=result;
  while(cursor!==base){if(fs.existsSync(cursor)&&fs.lstatSync(cursor).isSymbolicLink())throw Error('资源存储路径不能包含符号链接');cursor=path.dirname(cursor);}
  return result;
 }
 function jobDir(id){if(!UUID.test(id))throw Error('上传任务编号无效');return within('work/'+id);}
 async function begin(id,input){
  if(!['image','model','font'].includes(input.kind)||!Number.isSafeInteger(input.bytes)||input.bytes<1||input.bytes>(input.kind==='image'?32:128)*1024**2||!HASH.test(input.sha256))throw Error('文件类型、大小或指纹无效');
  await fsp.mkdir(base,{recursive:true});const disk=await fsp.statfs(base);
  if(disk.bavail*disk.bsize<minFree+input.bytes*3)throw Error('资源磁盘空间不足，请清理后重试');
  await fsp.mkdir(jobDir(id),{recursive:true,mode:0o700});
 }
 function count(input){return Math.ceil(input.bytes/chunkSize);}
 async function progress(id,input){
  const dir=jobDir(id);let total=0;
  for(let i=0;i<count(input);i++){try{total+=(await fsp.stat(path.join(dir,String(i)))).size;}catch(error){if(error.code!=='ENOENT')throw error;}}
  return total;
 }
 async function chunk(id,index,bytes,input){
  if(!Number.isInteger(index)||index<0||index>=count(input))throw Error('分片编号无效');
  const expected=Math.min(chunkSize,input.bytes-index*chunkSize);
  if(!Buffer.isBuffer(bytes)||bytes.length!==expected)throw Error('上传分片大小不正确');
  const target=path.join(jobDir(id),String(index));
  try{await fsp.writeFile(target,bytes,{flag:'wx',mode:0o600});}
  catch(error){if(error.code!=='EEXIST')throw error;if(!(await fsp.readFile(target)).equals(bytes))throw Error('重复分片内容不同，请重新上传');}
  return progress(id,input);
 }
 async function assemble(id,input){
  if(await progress(id,input)!==input.bytes)throw Error('上传分片不完整');
  const target=path.join(jobDir(id),'assembled');
  await fsp.writeFile(target,Buffer.alloc(0),{mode:0o600});
  for(let i=0;i<count(input);i++)await pipeline(fs.createReadStream(path.join(jobDir(id),String(i))),fs.createWriteStream(target,{flags:'a'}));
  if(await fingerprint(target)!==input.sha256){await fsp.unlink(target);throw Error('文件指纹与预期不一致');}
  return target;
 }
 async function accept(file,description,input){
  if(!/^(png|glb|ttf|otf|json)$/.test(description.extension))throw Error('处理文件类型无效');
  const storage_key='objects/'+input.sha256+'.'+description.extension;
  await fsp.mkdir(within('objects'),{recursive:true,mode:0o700});
  const destination=within(storage_key);
  try{await fsp.copyFile(file,destination,fs.constants.COPYFILE_EXCL);}catch(error){if(error.code!=='EEXIST')throw error;}
  if(await fingerprint(destination)!==input.sha256)throw Error('已有资源指纹异常，停止覆盖');
  return {id:input.sha256,kind:description.kind,mime:description.mime,bytes:input.bytes,storage_key,status:'ready',metadata:description.metadata||{}};
 }
 function objectPath(object){
  if(object.storage_key?.startsWith('legacy/')){
   if(!legacyRoot)throw Error('尚未配置旧资源目录');
   const relative=object.storage_key.slice(7);
   if(relative.includes('..')||relative.includes('\\')||! /^(assets|font-manager)\/[a-zA-Z0-9_./-]+$/.test(relative))throw Error('旧资源存储路径无效');
   return path.resolve(legacyRoot,relative);
  }
  if(!/^objects\/[a-f0-9]{64}\.(png|glb|ttf|otf|json)$/.test(object.storage_key||''))throw Error('资源存储路径无效');
  return within(object.storage_key);
 }
 async function prepare(release,objects){
  if(!UUID.test(release))throw Error('发布版本编号无效');
  const dir=within('releases/'+release+'/objects');await fsp.mkdir(dir,{recursive:true});
  for(const object of objects){
   const source=objectPath(object);
   const stat=await fsp.stat(source),stamp=[stat.dev,stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs,object.id].join(':');
   if(stat.size!==object.bytes||(verified.get(source)!==stamp&&await fingerprint(source)!==object.id))throw Error('发布资源缺失或指纹异常：'+object.id.slice(0,12));
   verified.set(source,stamp);
   if(object.storage_key.startsWith('legacy/'))continue;
   const target=path.join(dir,path.basename(object.storage_key));
   try{await fsp.link(source,target);}catch(error){if(error.code!=='EEXIST')await fsp.copyFile(source,target,fs.constants.COPYFILE_EXCL);}
  }
 }
 async function pruneWork(id){
  const dir=jobDir(id);let files;try{files=await fsp.readdir(dir);}catch(error){if(error.code==='ENOENT')return;throw error;}
  // 仅删除已验证任务目录中的固定工作文件；未知文件和子目录留给人工核对。
  for(const name of files){if(!/^(\d+|assembled|inspection\.json|sample\.json)$/.test(name))continue;
   const file=path.join(dir,name),stat=await fsp.lstat(file);if(stat.isFile()&&!stat.isSymbolicLink())await fsp.unlink(file);
  }
  await fsp.rmdir(dir).catch(error=>{if(!['ENOTEMPTY','ENOENT'].includes(error.code))throw error;});
 }
 return {begin,chunk,progress,assemble,accept,objectPath,prepare,jobDir,within,pruneWork,chunkSize};
}
module.exports={createStorage,fingerprint,UUID,HASH};
