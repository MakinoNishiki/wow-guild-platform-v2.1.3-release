'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('资源目录：稳定家具编号、槽位与受控模型规则',()=>{
 const {validateEntry}=require('../../lib/resources/catalog.cjs');
 const input={kind:'decor',key:'30255',expectedRevision:0,data:{record_id:30255,name:'拱门',entry_type:1},bindings:[{slot:'model',objectId:'a'.repeat(64),options:{blendModes:[0,2],hideBlendModes:[4]}}]};
 assert.equal(validateEntry(input).data.record_id,30255);
 assert.throws(()=>validateEntry({...input,key:'7'}),/编号/);
 assert.throws(()=>validateEntry({...input,bindings:[{...input.bindings[0],options:{script:'alert(1)'}}]}),/参数/);
 assert.throws(()=>validateEntry({...input,bindings:[input.bindings[0],input.bindings[0]]}),/重复/);
 assert.equal(validateEntry({...input,bindings:[{slot:'model',objectId:null,options:{}}]}).bindings[0].objectId,null);
 assert.deepEqual(validateEntry({...input,bindings:[{...input.bindings[0],options:{blendModes:[null,1,0]}}]}).bindings[0].options.blendModes,[null,1,0]);
});
test('资源目录：字体来源许可和品牌槽位均受限',()=>{
 const {validateEntry}=require('../../lib/resources/catalog.cjs');
 assert.throws(()=>validateEntry({kind:'font',key:'new',expectedRevision:0,data:{name:'新字体'},bindings:[]}),/许可/);
 assert.throws(()=>validateEntry({kind:'brand',key:'../../app',expectedRevision:0,data:{name:'水印'},bindings:[]}),/槽位/);
 const font={kind:'font',key:'new',expectedRevision:0,data:{name:'新字体',source:'https://example.invalid/font',license:'OFL',licenseUrl:'javascript:alert(1)'},bindings:[]};
 assert.throws(()=>validateEntry(font),/网址/);
 assert.throws(()=>validateEntry({...font,data:{...font.data,licenseUrl:'https://example.invalid/license',unknown:'write'}}),/字段/);
});
test('资源目录：公开输出不包含后台操作者和任意服务器路径',()=>{
 const {publicCatalog}=require('../../lib/resources/catalog.cjs');
 const id='a'.repeat(64),snapshot={managed:true,id:'version',entries:[{kind:'decor',key:'1',data:{name:'桌子'},updated_by:'private-uid',deleted:false}],bindings:[{kind:'decor',key:'1',slot:'icon',objectId:id,options:{}}],objects:[{id,mime:'image/png',bytes:12,storage_key:'objects/'+id+'.png',metadata:{}}]};
 const view=publicCatalog(snapshot);assert(!JSON.stringify(view).includes('private-uid'));assert(view.objects[0].url.endsWith(id+'.png'));assert(!('storage_key' in view.objects[0]));
});
