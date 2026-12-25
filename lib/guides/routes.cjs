'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {field,check,link,buildDocument,escape}=require('./document.cjs');
const guideShareData=require('../../guides/share.js');
const {meta}=require('../article-share.cjs');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const readOnly=['catalog','references','post','mine','work','inspect','queue','drafts','media'];
const writes=['save','submit','approve','return','publish','revise','withdraw','delete','comment','uncomment','like','unlike','move','remove','folder','view','forget','clear','upload'];
const staff=['queue','inspect','approve','publish','return'];
const files=new Set(['index.html','guide.css','browse.css','studio.css','blocks.js','links.js','framing.js','compose.js','equipment.js','insights.js','media.js','client.js','app.js','feed.js','home.js','home-guide.css','metrics.js','offline.js','share.js']);
const fail=(status,message)=>Object.assign(Error(message),{status});
const base=path.resolve(__dirname,'../../guides');
// Use only the guest-visible original. Reprints stay in the attributed in-site reader.
function firstRead(article){
 if(article.origin!=='original'||!article.text)return '';
 const labels=['原创',article.ai&&'AI 辅助创作',article.sponsor&&'含商业合作'].filter(Boolean);
 const paragraphs=article.text.split(/\r?\n/).map(line=>'<p>'+(escape(line)||'<br>')+'</p>').join('');
 return '<div id="public-reading"><div class="crumb"><a class="action" href="/guides/">‹ 返回专区</a></div>'+
  '<div class="layout"><article class="post panel"><div class="who"><b>'+escape(article.spec+' · '+article.cls)+'</b> 作者 '+escape(article.by||'')+'</div>'+
  '<h1>'+escape(article.title)+'</h1><p class="rights">'+labels.join(' · ')+'</p><div class="bodytext">'+paragraphs+'</div></article></div></div>';
}
module.exports=({auth,write,body,signingKey,serveFile,origin='https://wow.ddctl.com',sharedRoot=path.resolve(base,'..'),mediaRoot=process.env.WB_GUIDE_MEDIA_ROOT,artRoot=process.env.WB_GUIDE_ART_ROOT})=>{
 const site=new URL(origin).origin;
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
 async function page(req,res,postPath){
  function sendHtml(status,content){
   res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':postPath?'private, no-store':'no-cache','Referrer-Policy':'strict-origin-when-cross-origin','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://render.worldofwarcraft.com; connect-src 'self' https:; frame-src https://player.bilibili.com https://www.youtube.com https://open.douyin.com; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"});
   res.end(req.method==='HEAD'?undefined:content);
   return true;
  }
  function unavailable(status){
   const message=status===404?'这篇攻略暂不可用':'攻略服务暂不可用，请稍后重试';
   return sendHtml(status,'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+message+' · 魔兽管家</title><link rel="stylesheet" href="/guides/guide.css?v=20261225.7">'+
     '<link rel="stylesheet" href="/css/wb-home-link.css?v=20261225.7"></head><body><header><div class="shell bar"><a class="wb-home-link" href="/#/home" aria-label="返回魔兽管家首页">首页</a></div></header>'+
     '<main class="shell"><h1>'+message+'</h1><p><a href="/guides/">返回职业攻略</a></p></main></body></html>');
  }
  try{
   let head='<title>职业攻略 · 魔兽管家</title>',reading='';
   if(postPath){
    const id=/^post\/([^/]+)\/$/.exec(postPath)?.[1];
    if(!id||!uuid.test(id))return unavailable(404);
    // Always ask for the guest-visible revision, even when the requester is an author or reviewer.
    const {article}=await rpc(null,'post',{id,offset:0});
    if(!article||article.id!==id||!article.title)return unavailable(404);
    const data=guideShareData(article,site);
    reading=firstRead(article);
    head='<title>'+escape(data.title)+' · 职业攻略 · 魔兽管家</title>'+
     '<meta name="description" content="'+escape(data.description)+'">'+
     '<link rel="canonical" href="'+escape(data.url)+'">'+
     '<meta name="guide-id" content="'+id+'">'+meta(data);
   }
   const terms=fs.existsSync(path.resolve(sharedRoot,'js/wbTerms.js'))&&fs.existsSync(path.resolve(sharedRoot,'css/wb-terms.css'));
   const html=await fs.promises.readFile(path.join(base,'index.html'),'utf8');
   return sendHtml(200,html
    .replace('<!-- terms -->',terms?'<link rel="stylesheet" href="/css/wb-terms.css?v=20261225.7"><script src="/js/wbTerms.js?v=20261225.7"></script>':'')
    .replace('<!-- art -->',artRoot&&path.isAbsolute(artRoot)&&fs.existsSync(artRoot)?'<meta name="guide-art" content="/guides/art/">':'')
    .replace(/<title>[^<]*<\/title>/,()=>head+'<meta name="guide-origin" content="'+escape(site)+'">')
    .replace('<!-- reader -->',()=>reading||'<p class="muted" role="status">正在读取攻略…</p>'));
  }catch(e){
   return unavailable([403,404].includes(e.status)?404:503);
  }
 }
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
    if(f==='index.html'||f.startsWith('post/'))return page(req,res,f==='index.html'?'':f);
    if(!files.has(f))return send(404,{message:'未找到页面'});
    serveFile(res,path.join(base,f),req);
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
