'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('资源发布：文件准备成功后携带草稿代次激活，准备失败不发布',async()=>{
 const {createReleases}=require('../../lib/resources/releases.cjs');
 let prepared=false,activated=0;
 const state={activeRelease:null,draftRevision:7,entries:[],bindings:[],objects:[],releases:[]};
 const command=async(actor,action,input)=>{if(action==='state')return state;assert.equal(prepared,true);assert.equal(input.expectedDraftRevision,7);activated++;return {id:input.releaseId};};
 const releases=createReleases({command,storage:{prepare:async()=>{prepared=true;}}});
 await releases.publish('admin',{baseRelease:null,draftRevision:7,idempotencyKey:'once',releaseId:'00000000-0000-4000-8000-000000000221'});assert.equal(activated,1);
 const failed=createReleases({command,storage:{prepare:async()=>{throw Error('磁盘故障');}}});
 await assert.rejects(failed.publish('admin',{baseRelease:null,draftRevision:7,idempotencyKey:'failed'}),/磁盘故障/);assert.equal(activated,1);
});

test('资源发布：拒绝预览后被另一编辑者改变的草稿',async()=>{
 const {createReleases}=require('../../lib/resources/releases.cjs');let prepared=false;
 const releases=createReleases({command:async()=>({activeRelease:'current',draftRevision:2,releases:[],entries:[],bindings:[],objects:[]}),storage:{prepare:async()=>{prepared=true;}}});
 await assert.rejects(releases.publish('admin',{baseRelease:'current',draftRevision:1,idempotencyKey:'previewed'}),{status:409});assert.equal(prepared,false);
});

test('资源发布：同名字体不能覆盖另一条的安装源',async()=>{
 const {createReleases}=require('../../lib/resources/releases.cjs');
 const data={name:'同名字体',source:'https://example.invalid/font',license:'OFL',licenseUrl:'https://example.invalid/LICENSE',legacySource:['a'.repeat(64)],pack:'a'.repeat(14)};
 const entries=['first','second'].map(key=>({kind:'font',key,data,revision:1}));
 const bindings=entries.map(e=>({kind:'font',key:e.key,slot:'original',objectId:'a'.repeat(64),options:{}}));
 const state={activeRelease:null,draftRevision:1,releases:[],entries,bindings,objects:[{id:'a'.repeat(64),kind:'font',status:'ready'}]};
 const releases=createReleases({command:async()=>state,storage:{prepare:async()=>{}}});
 await assert.rejects(releases.publish('admin',{baseRelease:null,draftRevision:1,idempotencyKey:'same-name'}),/名称重复/);
});
test('资源发布：过期基准在读取文件前拒绝',async()=>{
 const {createReleases}=require('../../lib/resources/releases.cjs');
 const releases=createReleases({command:async()=>({activeRelease:'new',releases:[]}),storage:{prepare:async()=>{throw Error('不应准备');}}});
 await assert.rejects(releases.publish('admin',{baseRelease:'old',idempotencyKey:'x'}),{status:409});
});

test('资源回退：目标文件缺失时保留活动指针',async()=>{
 const {createReleases}=require('../../lib/resources/releases.cjs');let activated=false;
 const command=async(actor,action)=>action==='state'?{releases:[{id:'old'}]}:action==='release'?{objects:[{id:'missing'}]}:(activated=true);
 const releases=createReleases({command,storage:{prepare:async()=>{throw Error('资源缺失');}}});
 await assert.rejects(releases.rollback('admin',{baseRelease:'now',targetRelease:'old'}),/资源缺失/);
 assert.equal(activated,false);
});
