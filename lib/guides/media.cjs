'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {photos,check}=require('./document.cjs');
const MAX=5*1024*1024;
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
function inspect(bytes){
 check(bytes.length>=32&&bytes.length<=MAX,'图片大小无效');
 let mime,w,h;
 if(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.toString('ascii',bytes.length-8,bytes.length-4)==='IEND'){
  mime='image/png';w=bytes.readUInt32BE(16);h=bytes.readUInt32BE(20);
 }else if(bytes.readUInt16BE(0)===0xffd8&&bytes.readUInt16BE(bytes.length-2)===0xffd9){
  mime='image/jpeg';
  for(let i=2;i+9<bytes.length&&bytes[i]===255;){
   const tag=bytes[i+1],len=bytes.readUInt16BE(i+2);
   if([192,193,194,195].includes(tag)){w=bytes.readUInt16BE(i+7);h=bytes.readUInt16BE(i+5);break;}
   if(len<2)break;i+=2+len;
  }
 }else if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length){
  mime='image/webp';
  switch(bytes.toString('ascii',12,16)){
   case 'VP8X':w=1+bytes.readUIntLE(24,3);h=1+bytes.readUIntLE(27,3);break;
   case 'VP8L':w=1+(bytes.readUInt16LE(21)&16383);h=1+((bytes.readUInt32LE(21)>>>14)&16383);break;
   case 'VP8 ':w=bytes.readUInt16LE(26)&16383;h=bytes.readUInt16LE(28)&16383;break;
  }
 }
 check(w>0&&h>0&&w*h<=24000000,'仅支持 2400 万像素以内的 JPG、PNG 或 WebP 图片');
 return mime;
}
module.exports=function storage(root,rpc){
 const active=new Map();
 function ensure(){
  const relative=root&&path.relative(path.resolve(__dirname,'../..'),root);
  if(!root||!path.isAbsolute(root)||!(path.isAbsolute(relative)||relative.startsWith('..'+path.sep)))throw Object.assign(Error('攻略图片存储未配置，原图仍保存在本机'),{status:503});
 }
 return {
  async upload(actor,{id,index,total,part}){
   ensure();
   check(photos.test(id)&&Number.isInteger(index)&&Number.isInteger(total)&&index>=0&&index<total&&total<=10);
   check(typeof part==='string'&&part.length<=700000&&/^[a-zA-Z0-9+/]+={0,2}$/.test(part));
   if(index===0){
    if(active.size>=8&&!active.has(actor))throw Object.assign(Error('正在上传的图片较多，请稍后重试'),{status:429});
    clearTimeout(active.get(actor)?.timeout);
    const timeout=setTimeout(()=>active.delete(actor),120000);timeout.unref();
    active.set(actor,{id,total,chunks:[],timeout});
   }
   const batch=active.get(actor);
   check(batch?.id===id&&batch.total===total&&batch.chunks.length===index,'图片同步中断，请重试');
   batch.chunks.push(Buffer.from(part,'base64'));
   if(index+1<total)return {next:index+1};
   active.delete(actor);clearTimeout(batch.timeout);
   const bytes=Buffer.concat(batch.chunks),mime=inspect(bytes),sha=hash(bytes);
   await fs.mkdir(root,{recursive:true,mode:0o700});
   const file=path.join(root,sha);
   // Publish immutable bytes only after a complete write. Never overwrite another image.
   const stage=path.join(root,crypto.randomUUID()+'.part');
   await fs.writeFile(stage,bytes,{flag:'wx',mode:0o600});
   try{
    const receipt=await rpc(actor,'upload',{id,sha,mime,bytes:bytes.length});
    try{await fs.link(stage,file);}catch(e){if(e.code!=='EEXIST')throw e;}
    return receipt;
   }finally{await fs.unlink(stage);}
  },
  async read(actor,id){
   ensure();check(photos.test(id));
   const file=await rpc(actor,'media',{id});
   check(/^[a-f0-9]{64}$/.test(file.sha));
   const bytes=await fs.readFile(path.join(root,file.sha));
   if(bytes.length!==file.bytes||hash(bytes)!==file.sha)throw Error('missing media');
   return {mime:file.mime,bytes};
  }
 };
};
