'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
test('资源分片：仅严格匹配的PUT上传路由使用二进制协议',()=>{
 const {isResourceChunk}=require('../../lib/resources/routes.cjs');
 assert.equal(isResourceChunk({method:'PUT',url:'/api/resources/admin/uploads/00000000-0000-4000-8000-000000000221/chunks/0'}),true);
 for(const req of [{method:'POST',url:'/api/resources/admin/uploads/00000000-0000-4000-8000-000000000221/chunks/0'},{method:'PUT',url:'/api/db/rest/v1/guilds'},{method:'PUT',url:'/api/resources/admin/uploads/../chunks/0'}])assert.equal(isResourceChunk(req),false);
});
test('资源接口：公开目录、未登录和普通会长边界',async()=>{
 const {createResourceRoutes}=require('../../lib/resources/routes.cjs');
 const handler=createResourceRoutes({enabled:true,auth:async token=>token==='admin'?{id:'admin',app_metadata:{role:'superadmin'}}:{id:'owner',app_metadata:{}},write:async(method,url,body)=>({status:200,body:body?.p_action==='state'?{entries:[],bindings:[],objects:[],jobs:[],releases:[]}: {managed:false}}),get:async()=>({status:200,body:[]}),body:async()=> '{}'});
 const server=http.createServer(async(req,res)=>{if(!await handler(req,res,{},new URL(req.url,'http://local').pathname)){res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
 assert.equal((await fetch(base+'/api/resources/catalog')).status,200);
 assert.equal((await fetch(base+'/api/resources/admin/state')).status,401);
 assert.equal((await fetch(base+'/api/resources/admin/state',{headers:{Authorization:'Bearer owner'}})).status,403);
 assert.equal((await fetch(base+'/api/resources/admin/state',{headers:{Authorization:'Bearer admin'}})).status,200);
 assert.equal((await fetch(base+'/api/resources/admin/unknown',{headers:{Authorization:'Bearer admin'}})).status,404);
 }finally{handler.close();await new Promise(resolve=>server.close(resolve));}
});
