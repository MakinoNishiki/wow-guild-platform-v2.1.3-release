'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
test('资源上传：重复分片幂等、重启恢复、指纹校验及受限路径',async()=>{
 const {createStorage}=require('../../lib/resources/storage.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'wb-resource-'));
 try{
 const bytes=Buffer.from('abcdefgh'),id=crypto.randomUUID(),input={kind:'model',bytes:8,sha256:hash(bytes)};
 let store=createStorage({root,chunkSize:4,minFree:0});await store.begin(id,input);
 assert.equal(await store.chunk(id,0,Buffer.from('abcd'),input),4);
 assert.equal(await store.chunk(id,0,Buffer.from('abcd'),input),4);
 await assert.rejects(store.chunk(id,0,Buffer.from('xxxx'),input),/分片内容不同/);
 store=createStorage({root,chunkSize:4,minFree:0});assert.equal(await store.progress(id,input),4);
 assert.equal(await store.chunk(id,1,Buffer.from('efgh'),input),8);
 const staged=await store.assemble(id,input);assert.equal(hash(await fs.readFile(staged)),input.sha256);
 const object=await store.accept(staged,{kind:'model',extension:'glb',mime:'model/gltf-binary'},input);
 assert.equal(object.id,input.sha256);assert.equal(hash(await fs.readFile(store.objectPath(object))),input.sha256);
 await assert.rejects(store.begin('../escape',input),/任务编号/);
 assert.throws(()=>store.objectPath({storage_key:'objects/../../escape'}),/存储路径/);
 }finally{assert(path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep+'wb-resource-'));await fs.rm(root,{recursive:true,force:true});}
});
test('资源上传：错误大小、缺片与伪造指纹不能完成',async()=>{
 const {createStorage}=require('../../lib/resources/storage.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'wb-resource-'));
 try{const store=createStorage({root,chunkSize:4,minFree:0}),id=crypto.randomUUID(),input={kind:'image',bytes:4,sha256:'a'.repeat(64)};
 await store.begin(id,input);await assert.rejects(store.chunk(id,0,Buffer.from('abc'),input),/分片大小/);
 await assert.rejects(store.assemble(id,input),/分片/);
 await store.chunk(id,0,Buffer.from('abcd'),input);await assert.rejects(store.assemble(id,input),/指纹/);
 }finally{assert(path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep+'wb-resource-'));await fs.rm(root,{recursive:true,force:true});}
});

test('资源上传：磁盘门槛拒绝且过期暂存仅清理当前任务',async()=>{
 const {createStorage}=require('../../lib/resources/storage.cjs');const root=await fs.mkdtemp(path.join(os.tmpdir(),'wb-resource-'));
 try{const id=crypto.randomUUID(),input={kind:'image',bytes:4,sha256:hash(Buffer.from('abcd'))};
 await assert.rejects(createStorage({root,minFree:Number.MAX_SAFE_INTEGER}).begin(id,input),/空间不足/);
 const store=createStorage({root,minFree:0});await store.begin(id,input);await store.chunk(id,0,Buffer.from('abcd'),input);
 await store.pruneWork(id);await assert.rejects(fs.stat(store.jobDir(id)),/ENOENT/);
 assert.throws(()=>store.jobDir('../other'),/编号/);
 }finally{assert(path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep+'wb-resource-'));await fs.rm(root,{recursive:true,force:true});}
});
