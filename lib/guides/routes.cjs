'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {field,check,link,buildDocument}=require('./document.cjs');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const readOnly=['catalog','references','post','mine','work','inspect','queue','drafts','media'];
const writes=['save','submit','approve','return','publish','revise','withdraw','delete','comment','uncomment','like','unlike','move','remove','folder','view','forget','clear','upload'];
const staff=['queue','inspect','approve','publish','return'];
const files=new Set(['index.html','guide.css','browse.css','studio.css','blocks.js','links.js','framing.js','compose.js','equipment.js','insights.js','media.js','client.js','app.js','feed.js','home.js','home-guide.css','metrics.js','offline.js']);
const fail=(status,message)=>Object.assign(Error(message),{status});
const base=path.resolve(__dirname,'../../guides');
module.exports=({auth,write,body,signingKey,serveFile,sharedRoot=path.resolve(base,'..'),mediaRoot=process.env.WB_GUIDE_MEDIA_ROOT,artRoot=process.env.WB_GUIDE_ART_ROOT})=>{
 async function rpc(actor,action,input){
  const r=await write('POST','/rest/v1/rpc/guide_command',{p_actor:actor,p_action:action,p_input:input});
  if(r.status>=200&&r.status<300&&r.body)return r.body;
  const code=r.body?.code;
  if(code==='P0001')throw fail(400,r.body.message);
  if(code==='P0002')throw fail(404,'内容不存在或暂不可用');
  if(code==='42501')throw fail(403,'没有操作此内容的权限');
  if(code==='23505'||code==='40001')throw fail(409,'已有其他修改，已保留本机内容，请核对云端版本。');
  throw fail(503,'攻略服务暂不可用，请稍后重试');
 }
 const storage=require('./media.cjs')(mediaRoot,rpc);
 const buckets=new Map();
 function limit(key,max){
  const now=Date.now();
  let bucket=buckets.get(key);
  if(!bucket||bucket.end<now){
   if(buckets.size>10000)for(const [k,v] of buckets)if(v.end<now)buckets.delete(k);
   bucket={end:now+60000,count:0};buckets.set(key,bucket);
  }
  if(++bucket.count>max)throw fail(429,'操作过于频繁，请稍后再试');
 }
 return async(req,res,headers,urlPath)=>{
  if(!urlPath.startsWith('/api/guides/')&&!urlPath.startsWith('/guides/')&&urlPath!=='/guides')return false;
  function send(status,data){
   res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
   res.end(JSON.stringify(data));return true;
  }
  try{
   if(urlPath==='/guides'){res.writeHead(308,{Location:'/guides/'});res.end();return true;}
   if(urlPath.startsWith('/guides/')){
    const f=urlPath.slice(8)||'index.html';
    if(!['GET','HEAD'].includes(req.method))return send(405,{message:'请求方式不正确'});
    if(/^art\/[0-9]{2,4}\.webp$/.test(f)){
     if(!artRoot||!path.isAbsolute(artRoot)||!fs.existsSync(path.join(artRoot,path.basename(f))))return send(404,{message:'暂无插画'});
     serveFile(res,path.join(artRoot,path.basename(f)),req);return true;
    }
    if(!files.has(f))return send(404,{message:'未找到页面'});
    if(f==='index.html'){
     const terms=fs.existsSync(path.resolve(sharedRoot,'js/wbTerms.js'))&&fs.existsSync(path.resolve(sharedRoot,'css/wb-terms.css'));
     const html=await fs.promises.readFile(path.join(base,f),'utf8');
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Referrer-Policy':'strict-origin-when-cross-origin','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://render.worldofwarcraft.com; connect-src 'self' https:; frame-src https://player.bilibili.com https://www.youtube.com https://open.douyin.com; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"});
     res.end(html.replace('<!-- terms -->',terms?'<link rel="stylesheet" href="/css/wb-terms.css?v=20261222.4"><script src="/js/wbTerms.js?v=20261222.4"></script>':'').replace('<!-- art -->',artRoot&&path.isAbsolute(artRoot)&&fs.existsSync(artRoot)?'<meta name="guide-art" content="/guides/art/">':''));
    }else serveFile(res,path.join(base,f),req);
    return true;
   }
   const action=urlPath.slice('/api/guides/'.length);
   const read=readOnly.includes(action);
   if(!read&&!writes.includes(action))return send(404,{message:'未找到操作'});
   if(req.method!==(read?'GET':'POST'))return send(405,{message:'请求方式不正确'});
   const token=(req.headers.authorization||'').replace(/^Bearer /i,'');
   const user=token?await auth(token):null,actor=user?.id||null;
   if(!actor&&(token||!['catalog','post','view','references','media'].includes(action)))throw fail(401,'请先登录');
   if(staff.includes(action)&&user?.app_metadata?.role!=='superadmin')throw fail(403,'需要站点审阅权限');
   const raw=read?Object.fromEntries(new URL(req.url,'http://localhost').searchParams):JSON.parse(await body(req));
   check(raw&&typeof raw==='object'&&!Array.isArray(raw));
   const {id}=raw;
   if(action==='media'){
    const file=await storage.read(actor,id);
    res.writeHead(200,{'Content-Type':file.mime,'Content-Length':file.bytes.length,'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
    res.end(file.bytes);return true;
   }
   if(!read)limit((actor||req.socket.remoteAddress)+':'+action,action==='comment'?12:action==='upload'?160:100);
   if(action==='upload')return send(200,await storage.upload(actor,raw));
   const input={};
   if(action==='mine'){
    // Keep old preferences in storage, outside the reader API.
    const {likes,saved,folders,history,admin}=await rpc(actor,'mine',input);
    return send(200,{likes,saved,folders,history,admin});
   }
   if(!['catalog','references','queue','drafts','clear','folder'].includes(action)){
    check(uuid.test(id),'稿件编号无效');input.id=id;
   }
   if(['catalog','references','post'].includes(action)){
    input.offset=Number(raw.offset||0);check(Number.isSafeInteger(input.offset)&&input.offset>=0&&input.offset<=1000000);
   }
   if(['save','submit','approve','publish','withdraw','return','revise','delete'].includes(action)){
    check(Number.isSafeInteger(raw.revision)&&raw.revision>=0&&raw.revision<2147483647,'请刷新稿件版本');input.revision=raw.revision;
   }
   if(action==='save')input.doc=buildDocument(raw.doc);
   if(action==='submit'){
    const current=await rpc(actor,'work',{id});
    if(current.doc.origin==='reprint')link(current.doc.source);
    check(current.doc.specId&&current.doc.title.trim()&&current.doc.text.trim()&&current.doc.origin,'请填写标题、职业、专精、正文和声明');
   }
   if(action==='approve'){
    check(JSON.stringify(raw.checks)==='[true,true,true]','请完成三项人工核对');
    input.checks=raw.checks;input.evidence=field(raw.evidence,160);
    // Each approval has its own private attribution. Never merge identities by nickname.
    input.attribution={};
    for(const key of ['creatorId','workId','ngaId','biliId']){
     const value=field(raw.attribution?.[key],80).trim();
     if(key==='biliId'&&value)check(/^\d+$/.test(value),'请填写 B 站数字 UID');
     if(value)input.attribution[key]=value;
    }
    if(raw.expiry){check(Number.isFinite(Date.parse(raw.expiry)));input.expiry=new Date(raw.expiry).toISOString();}
   }
   if(action==='return'){input.note=field(raw.note,600).trim();check(input.note,'请填写退回原因');}
   if(action==='comment'||action==='uncomment'){
    check(uuid.test(raw.commentId));input.commentId=raw.commentId;
    if(action==='comment'){input.text=field(raw.text,1000).trim();check(input.text,'请输入评论');}
   }
   if(['folder','move'].includes(action)){input.folder=field(raw.folder,18).trim();check(input.folder,'请输入收藏夹名称');}
   if(action==='view'){
    check(actor||uuid.test(raw.visitor));
    input.hash=crypto.createHmac('sha256',signingKey()).update('guide:'+id+':'+(actor||raw.visitor)+':'+new Date().toISOString().slice(0,10)).digest('hex');
   }
   return send(200,await rpc(actor,action,input));
  }catch(e){
   const status=e.status||e.statusCode||(e instanceof SyntaxError?400:503);
   return send(status,{message:e.status?e.message:status===413?'文件或稿件过大':'攻略服务请求失败，请稍后重试'});
  }
 };
};
