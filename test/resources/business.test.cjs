'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('公开绑定：数据库版本替换/解绑生效，网络失败不复活旧映射',async()=>{
 const snapshot={managed:true,id:'v1',entries:[{kind:'decor',key:'221',data:{record_id:221,name:'桌子'},deleted:false}],bindings:[{kind:'decor',key:'221',slot:'icon',objectId:'image',options:{priority:0}},{kind:'decor',key:'221',slot:'model',objectId:'model',options:{hideBlendModes:[4]}}],objects:[{id:'image',url:'/static-resources/v1/new-image.png'},{id:'model',url:'/static-resources/v1/new-model.glb'}]};
 let value=snapshot,broken=false;
 const context={window:{},fetch:async()=>{if(broken)throw Error('offline');return{ok:true,status:200,json:async()=>structuredClone(value)};},CustomEvent:class{},console};context.window.dispatchEvent=()=>{};
 vm.runInNewContext(fs.readFileSync('js/resourceCatalog.js','utf8'),context);
 const catalog=context.window.ResourceCatalog;await catalog.load();
 assert.equal(catalog.images(221)[0].url,'/static-resources/v1/new-image.png');assert.equal(catalog.model(221).url,'/static-resources/v1/new-model.glb');
 value={...snapshot,objects:[{id:'image',url:'https://untrusted.invalid/image.png'}]};await catalog.load(true);assert.equal(catalog.images(221)[0].url,'/static-resources/v1/new-image.png');
 value={...snapshot,id:'v2',bindings:[]};await catalog.load(true);assert.equal(catalog.images(221).length,0);assert.equal(catalog.model(221),null);
 broken=true;await catalog.load(true);assert.equal(catalog.model(221),null);assert.equal(catalog.current().id,'v2');
});
test('初次读取目录失败明确拒绝，不默默退回源码映射',async()=>{
 const context={window:{dispatchEvent:()=>{}},fetch:async()=>{throw Error('offline');},CustomEvent:class{},console};
 vm.runInNewContext(fs.readFileSync('js/resourceCatalog.js','utf8'),context);
 await assert.rejects(context.window.ResourceCatalog.load(),/目录/);
});

test('字体接管：许可证链接保留原文网址',async()=>{
 const original={id:'a'.repeat(64),url:'/static-resources/v/font.ttf',metadata:{}};
 const catalog={load:async()=>({managed:true}),rows:()=>[{key:'new',data:{name:'新字体',source:'https://example.invalid/font',license:'OFL',licenseUrl:'https://example.invalid/LICENSE'}}],slot:(kind,key,slot)=>slot==='original'?original:null};
 const context={window:{FONT_REVIEW:[],ResourceCatalog:catalog},ResourceCatalog:catalog,location:{protocol:'http:'}};
 vm.runInNewContext(fs.readFileSync('font-manager/resource-catalog.js','utf8'),context);await context.window.ResourceFontCatalog.prepare();
 assert.equal(context.window.WBFontSources['新字体'][3],'https://example.invalid/LICENSE');
});
