'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
function glb(document){const json=Buffer.from(JSON.stringify(document).padEnd(Math.ceil(JSON.stringify(document).length/4)*4));const head=Buffer.alloc(20),size=document.buffers?.[0]?.byteLength||36;head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(20+json.length+8+size,8);head.writeUInt32LE(json.length,12);head.writeUInt32LE(0x4e4f534a,16);const bin=Buffer.alloc(8+size);bin.writeUInt32LE(size,0);bin.writeUInt32LE(0x004e4942,4);return Buffer.concat([head,json,bin]);}
test('资源格式：自包含GLB通过，外链图片/缓冲与截断文件被拒',()=>{
 const {inspectGlb}=require('../../scripts/resources/worker.cjs');
 const document={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,count:3,componentType:5126,type:'VEC3'}],bufferViews:[{buffer:0,byteLength:36}],buffers:[{byteLength:36}]};
 assert.equal(inspectGlb(glb(document)).extension,'glb');
 assert.throws(()=>inspectGlb(glb({asset:{version:'2.0'},scenes:[{nodes:[]}]})),/可渲染/);
 assert.throws(()=>inspectGlb(glb({...document,bufferViews:[{buffer:0,byteLength:4000}]})),/范围/);
 assert.throws(()=>inspectGlb(glb({...document,scenes:[{nodes:[999]}],nodes:[{mesh:999}],meshes:[{primitives:[{attributes:{POSITION:999}}]}],accessors:[]})),/索引/);
 assert.throws(()=>inspectGlb(glb({...document,nodes:[{mesh:0,children:[0]}]})),/循环/);
 assert.throws(()=>inspectGlb(glb({...document,accessors:[{...document.accessors[0],count:300}]})),/范围/);
 assert.throws(()=>inspectGlb(glb({asset:{version:'2.0'},images:[{uri:'https://example.invalid/secret.png'}]})),/外部/);
 assert.throws(()=>inspectGlb(glb({asset:{version:'2.0'},buffers:[{uri:'..\/app'}]})),/外部/);
 assert.throws(()=>inspectGlb(Buffer.from('glTF')),/GLB/);
});
