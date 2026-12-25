'use strict';
// Loopback only, disposable accounts, no real Supabase calls, no .env.
const {PGlite}=require(process.env.WB_PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs');
async function database(){
 const db=new PGlite();
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,raw_app_meta_data jsonb,raw_user_meta_data jsonb);create table public.user_profiles(user_id uuid,tag_num integer);");
 const sql=fs.readFileSync('sql/76_req178_guides.sql','utf8');
 await db.exec(sql);await db.exec(sql);return db;
}
const http=require('node:http'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'../..');
const roles=['author','staff','other'];
const accounts=Object.fromEntries(roles.map((role,i)=>[role,{
 id:'00000000-0000-4000-8000-00000000000'+(i+1),
 user_metadata:{display_name:['暮钟','审阅员','读者'][i]},
 app_metadata:{role:i===1?'superadmin':'user'}
}]));
const body=async req=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);return Buffer.concat(chunks).toString();};
function serveFile(res,file){
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'})[path.extname(file)]||'application/octet-stream'});
 res.end(fs.readFileSync(file));
}
async function create({port=0,realSdk=false,realTrack=false,sharedRoot=process.env.GUIDE_TERMS_ROOT||root,origin:publicOrigin}={}){
 const db=await database();
 for(const [i,user] of Object.values(accounts).entries()){
  await db.query('insert into auth.users values($1,$2,$3)',[user.id,JSON.stringify(user.app_metadata),JSON.stringify(user.user_metadata)]);
  await db.query('insert into public.user_profiles values($1,$2)',[user.id,10081+i]);
 }
 const call=async(actor,action,input={})=>(await db.query('select public.guide_command($1::uuid,$2,$3::jsonb) as result',[actor,action,JSON.stringify(input)])).rows[0].result;
 const mediaRoot=fs.mkdtempSync(path.join(os.tmpdir(),'wb-guide-test-'));
 const write=async(method,url,{p_actor,p_action,p_input})=>{
   try{return {status:200,body:await call(p_actor,p_action,p_input)};}
   catch(e){
    if(!['P0001','P0002','42501','40001','23505'].includes(e.code))console.error(e.code,e.message,e.where);
    return {status:400,body:{code:e.code,message:e.message}};
   }
 };
 const handler=require('../../lib/guides/routes.cjs')({
  auth:async key=>Object.hasOwn(accounts,key)?accounts[key]:null,signingKey:()=>'test',body,serveFile,
  mediaRoot,artRoot:process.env.GUIDE_TEST_ART||'',sharedRoot,write,origin:publicOrigin
 });
 const terms=fs.existsSync(path.join(sharedRoot,'lib/terms/routes.cjs'))&&require(path.join(sharedRoot,'lib/terms/routes.cjs')).createTermRoutes(sharedRoot,{write});
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  try{
   if(await handler(req,res,{},p))return;
   if(terms&&await terms(req,res,p))return;
   if(realTrack&&p==='/js/track.js'){serveFile(res,path.join(root,'js/track.js'));return;}
   if(realSdk&&p==='/js/cloud.js'){serveFile(res,path.join(root,'js/cloud.js'));return;}
   if(realSdk&&['/api/supabase-config','/api/auth-email-config'].includes(p)){
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(p==='/api/supabase-config'?{url:origin,anonKey:'test-local-only'}:{}));return;
   }
   if(p==='/js/cloud.js'||p==='/js/track.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'});
    res.end(p==='/js/cloud.js'?
     'window.CloudSync={init:async()=>{const role=localStorage.testRole||"author",user=('+JSON.stringify(accounts)+')[role];const session=user?{user,access_token:role}:null;return {auth:{getSession:async()=>({data:{session}})}}}};':
     'window.events=[];window.WBTrack={event:(...x)=>events.push(x),pageView:p=>events.push([p])};');return;
   }
   if(p==='/api/terms/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"items":[]}');return;}
   if(p==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end('<!doctype html><title>攻略隔离验证</title><link rel="stylesheet" href="/css/main.css"><style>body{max-width:1050px;margin:42px auto;padding:0 24px}body>a{display:inline-flex;margin:12px 6px 24px 0;border:1px solid #495361;color:#ffdf90;border-radius:5px;text-decoration:none}body>a:hover{background:#273345}</style><p>职业攻略 · 隔离体验</p><p>选择体验身份，点首页可返回切换。数据仅供测试，服务重启后清空。</p>'+
     [...roles,'guest'].map((k,i)=>'<a style="padding:12px" href="/guides/#'+['editor','review','mine','guides'][i]+'" onclick="localStorage.testRole=\''+k+'\'">'+['作者','审阅员','读者','游客'][i]+'</a>').join('')+
     '<div id="wbHomeGuides" '+(process.env.GUIDE_TEST_ART?'data-art-root="/guides/art/"':'')+'></div><script src="/js/iconMap.js"></script><script src="/js/wbRaidSpecs.js"></script><script src="/guides/home.js"></script>');return;
   }
   if(/^\/(?:assets\/[\w./-]+|js\/(?:wbTerms|iconMap|wbRaidSpecs|articleShare|libraryNav|vendor\/qrcode)\.js|css\/(?:wb-terms|main|article-share|wb-home-link|library-nav)\.css)$/.test(p)&&!p.includes('..')){
    // The writing shell still needs its home link CSS when term services are absent.
    serveFile(res,path.join(/wbTerms|wb-terms|wb-shield|libraryNav|library-nav/.test(p)?sharedRoot:root,p));return;
   }
   res.writeHead(404);res.end();
  }catch(e){console.error(e);res.writeHead(500);res.end();}
 });
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 async function api(role,action,input,method='POST'){
  const response=await fetch(origin+'/api/guides/'+action+(method==='GET'?'?'+new URLSearchParams(input):''),{
   method,headers:role?{authorization:'Bearer '+role}:{},body:method==='POST'?JSON.stringify(input):undefined});
  const data=response.headers.get('content-type')?.includes('json')?await response.json():await response.arrayBuffer();
  return {status:response.status,data};
 }
 return {db,origin,api,call,accounts,async close(){
  server.closeAllConnections();server.close();await db.close();
  for(const file of fs.readdirSync(mediaRoot))if(/^[a-f0-9]{64}$/.test(file))fs.unlinkSync(path.join(mediaRoot,file));
  fs.rmdirSync(mediaRoot);
 }};
}
module.exports={create};
