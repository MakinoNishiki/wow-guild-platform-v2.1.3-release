'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const {validateDocument}=require('../../lib/resources/glb.cjs');

// ---- 隔离文件检查：GLB只允许内嵌数据，不能触发网络或磁盘外部读取 ----
function inspectGlb(bytes){
 if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('GLB结构或长度无效');
 let offset=12,document=null,binaryLength=0;
 while(offset<bytes.length){
  if(offset+8>bytes.length)throw Error('GLB分块不完整');
  const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);offset+=8;
  if(length%4||offset+length>bytes.length)throw Error('GLB分块长度无效');
  if(!document&&length>16*1024*1024)throw Error('GLB索引超出16MiB处理预算');
  if(!document){if(type!==0x4e4f534a)throw Error('GLB缺少JSON索引');document=JSON.parse(bytes.toString('utf8',offset,offset+length));}
  else {if(type!==0x004e4942||binaryLength)throw Error('GLB二进制分块无效');binaryLength=length;}
  offset+=length;
 }
 if(document?.asset?.version!=='2.0')throw Error('GLB版本无效');
 for(const source of [...(document.buffers||[]),...(document.images||[])])if(source.uri)throw Error('GLB不能包含外部资源引用');
 if((document.meshes||[]).length>4096||(document.nodes||[]).length>16384)throw Error('GLB复杂度超出处理预算');
 if(!document.scenes?.some(scene=>scene.nodes?.length)||!document.nodes?.some(node=>Number.isInteger(node.mesh))||!document.meshes?.some(mesh=>mesh.primitives?.some(p=>Number.isInteger(p.attributes?.POSITION))))throw Error('GLB缺少可渲染的场景或网格');
 if(document.buffers?.length!==1||!binaryLength||document.buffers[0].byteLength>binaryLength)throw Error('GLB缓冲范围无效');
 for(const view of document.bufferViews||[])if(view.buffer!==0||!Number.isInteger(view.byteLength)||view.byteLength<1||!Number.isInteger(view.byteOffset||0)||(view.byteOffset||0)<0||(view.byteOffset||0)+view.byteLength>document.buffers[0].byteLength)throw Error('GLB数据范围无效');
 for(const view of document.bufferViews||[])if(view.byteStride!=null&&(!Number.isInteger(view.byteStride)||view.byteStride<4||view.byteStride>252||view.byteStride%4))throw Error('GLB缓冲步长范围无效');
 validateDocument(document);
 return {kind:'model',extension:'glb',mime:'model/gltf-binary',metadata:{}};
}
async function inspectFile(file,kind,language='简中'){
 if(kind==='model')inspectGlb(await fs.readFile(file));
 if(!['font','image','model'].includes(kind))throw Error('不支持的文件类型');
 const destination=path.join(path.dirname(file),'inspection.json');
 try{await run(process.env.WB_RESOURCE_PYTHON||'python3',[path.join(__dirname,'process-font.py'),kind,file,destination,language],{timeout:500000,maxBuffer:1024*1024,windowsHide:true});}
 catch(error){
  const missing=error.code==='ENOENT'||/ModuleNotFoundError/.test(error.stderr||'');
  const oversized=/DecompressionBomb/.test(error.stderr||'');
  throw Object.assign(Error(missing?'处理依赖不可用，请安装Python3、fontTools和Pillow后重试':oversized?'图像或模型纹理超出4000万像素预算':error.killed?'文件处理超时，请缩小文件后重试':kind==='image'?'文件不是完整可解码PNG，请检查真实格式和文件内容':kind==='model'?'GLB内嵌纹理不完整或无法解码，请重新导出模型':'字体格式或字形数据无效，请上传完整单字体TTF或OTF'),{status:missing?503:400});
 }
 return JSON.parse(await fs.readFile(destination,'utf8'));
}
async function isolatedInspect(file,kind,language){
 try{const {stdout}=await run(process.execPath,['--max-old-space-size=256',__filename,file,kind,language||'简中'],{timeout:540000,maxBuffer:1024*1024,windowsHide:true});return JSON.parse(stdout);}
 catch(error){let detail;try{detail=JSON.parse(error.stderr);}catch{}throw Object.assign(Error(detail?.message||'资源处理进程超时或不可用，请检查依赖后重试'),{status:detail?.status||503});}
}
if(require.main===module)inspectFile(process.argv[2],process.argv[3],process.argv[4]).then(value=>process.stdout.write(JSON.stringify(value))).catch(error=>{process.stderr.write(JSON.stringify({message:error.status||/^GLB/.test(error.message)?error.message:'资源文件读取或校验失败，请检查文件和依赖',status:error.status||400}));process.exitCode=1;});
module.exports={inspectGlb,inspectFile,isolatedInspect};
