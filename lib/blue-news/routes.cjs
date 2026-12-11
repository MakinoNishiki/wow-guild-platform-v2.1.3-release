'use strict';

const {randomUUID, createHmac} = require('node:crypto');
const page = require('./pages.cjs');
const slugPattern = /^[a-f0-9]{32}$/;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const order = 'order=published_at.desc,slug.asc';
const fields = 'slug,product,source,stage,coverage_kind,published_at,title,summary,views,likes,comments,author';
const href = slug => '/blue-news/post/' + slug + '/';
const beijingDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const dto = row => ({...row, stage:row.stage==='ptr'?'ptr':'standard', href:href(row.slug),
  date:row.published_at, displayDate:beijingDate.format(new Date(row.published_at))});

function visitor(req,res,user,key) {
  if (!key) throw new Error('view identity unavailable');
  const sign = v => createHmac('sha256',key).update('blue-news:'+v).digest('hex');
  if (user) return sign('account:'+user.id);
  const cookie = (req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith('wb_news_reader='));
  const [value,mac] = (cookie||'').slice('wb_news_reader='.length).split('.');
  if (uuidPattern.test(value) && mac===sign(value)) return sign('guest:'+value);
  const id=randomUUID();
  const secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?'; Secure':'';
  res.setHeader('Set-Cookie','wb_news_reader='+id+'.'+sign(id)+'; Path=/api/blue-news/; Max-Age=31536000; HttpOnly; SameSite=Lax'+secure);
  return sign('guest:'+id);
}

module.exports = ({auth,get,write,body,signingKey,origin='https://wow.ddctl.com'}) => {
  async function rows(query) {
    const result=await get('/rest/v1/'+query);
    if(result.status!==200||!Array.isArray(result.body))throw new Error('database unavailable');
    return result.body;
  }
  async function sitemapPaths() {
    const paths=['/blue-news/','/blue-news/retail/','/blue-news/forever/'];
    let cursor='';
    for(;;){
      const result=await rows('blue_news_feed?select=slug&order=slug&limit=500'+(cursor?'&slug=gt.'+cursor:''));
      paths.push(...result.map(r=>href(r.slug)));
      if(result.length<500) return paths;
      cursor=result.at(-1).slug;
    }
  }
  async function state(slug,actor,offset=0) {
    const [feed,own,messages] = await Promise.all([
      rows('blue_news_feed?select=views,likes,comments&slug=eq.'+slug),
      actor?rows('blue_news_likes?select=slug&slug=eq.'+slug+'&user_id=eq.'+actor.id):[],
      rows('blue_news_comments?slug=eq.'+slug+'&hidden=eq.false&select=id,body,created_at,display_name,user_id&order=created_at.desc,id.desc&limit=51&offset='+offset)
    ]);
    if(!feed[0])return null;
    return {...feed[0],liked:own.length>0,signed:Boolean(actor),more:messages.length>50,
      replies:messages.slice(0,50).map(r=>({id:r.id,text:r.body,time:r.created_at,name:r.display_name,canDelete:Boolean(actor&&(r.user_id===actor.id||actor.app_metadata?.role==='superadmin'))}))};
  }
  async function handle(req,res,headers,path){
    if(!/^\/(?:api\/)?blue-news(?:\/|$)/.test(path))return false;
    const api=path.startsWith('/api/');
    function send(status,kind,value,extra={}){
      res.writeHead(status,{...headers,'Content-Type':kind+'; charset=utf-8','Cache-Control':'no-store',...extra});
      res.end(req.method==='HEAD'?undefined:value);return true;
    }
    const json=(status,value)=>send(status,'application/json',JSON.stringify(value));
    const error=(status,message)=>api?json(status,{message}):send(status,'text/html',page.error(status,message));
    try{
      const u=new URL(req.url,'http://localhost');
      if(api){
        const action=path.slice('/api/blue-news/'.length);
        if(action==='latest'&&req.method==='GET')return json(200,{items:(await rows('blue_news_feed?select='+fields+'&'+order+'&limit=15')).map(dto)});
        if(!['state','view','like','comment','delete'].includes(action))return error(404,'找不到此功能');
        if(req.method!==(action==='state'?'GET':'POST'))return error(405,'请求方式不支持');
        const input=req.method==='POST'?JSON.parse(await body(req)):Object.fromEntries(u.searchParams);
        if(!input||!slugPattern.test(input.slug))return error(400,'文章编号无效');
        const token=(req.headers.authorization||'').replace(/^Bearer /i,'');
        const actor=token?await auth(token):null;
        if((token||!['view','state'].includes(action))&&!actor?.id)return error(401,'请先登录');
        if(action==='state'){
          const offset=Number(input.offset||0);
          if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return error(400,'页码无效');
          const data=await state(input.slug,actor,offset);
          return data?json(200,data):error(404,'文章不存在');
        }
        const value={};
        if(action==='view')value.visitor=visitor(req,res,actor,signingKey());
        if(action==='like'){
          if(typeof input.liked!=='boolean')return error(400,'点赞状态无效');
          value.liked=input.liked;
        }
        if(action==='comment'||action==='delete'){
          if(!uuidPattern.test(input.id))return error(400,'评论编号无效');
          value.id=input.id;
          if(action==='delete')value.moderator=actor.app_metadata?.role==='superadmin';
          else{
            if(typeof input.text!=='string'||!input.text.trim()||input.text.length>500)return error(400,'评论须为 1 至 500 字');
            value.text=input.text.trim();
            value.name=String(actor.user_metadata?.display_name||'冒险者').slice(0,50);
          }
        }
        const result=await write('POST','/rest/v1/rpc/blue_news_react',{p_slug:input.slug,p_action:action,p_user:actor?.id||null,p_value:value});
        if(result.body?.code==='42501')return error(403,'你无权操作这条评论');
        if(result.body?.code==='P0002')return error(404,'文章不存在');
        if(result.body?.code==='23505')return error(409,'评论已经变更，请刷新后重试');
        if(result.body?.code==='P0429')return error(429,'评论太频繁，请稍后再发。');
        if(!result.status||result.status>=300)throw new Error('write failed');
        const data=await state(input.slug,actor);
        return data?json(200,data):error(404,'文章不存在');
      }
      if(!['GET','HEAD'].includes(req.method))return error(405,'请求方式不支持');
      if(path==='/blue-news/sitemap.xml'){
        const paths=await sitemapPaths();
        return send(200,'application/xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>'<url><loc>'+page.escape(origin+p)+'</loc></url>').join('')+'</urlset>');
      }
      if(!path.endsWith('/'))return send(308,'text/plain','',{Location:path+'/'+u.search});
      const match=path.match(/^\/blue-news\/post\/([a-f0-9]{32})\/$/);
      if(match){
        const [article]=await rows('blue_news_public_articles?slug=eq.'+match[1]+'&select=slug,title,summary,published_at,last_revised_at,payload,product,source,url,stage,coverage_topic,coverage_kind,release_date');
        if(!article)return error(404,'这条官方蓝帖尚未收录或已撤下。');
        const topic=article.coverage_topic;
        const hasCoverage=article.stage==='ptr'||article.coverage_kind;
        let related=[];
        if(hasCoverage&&typeof topic==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(topic)){
          const query='blue_news_feed?select=slug,title,published_at,source,stage,coverage_kind,release_date'+
            '&product=eq.'+article.product+'&coverage_topic=eq.'+encodeURIComponent(topic)+'&slug=neq.'+article.slug+
            '&or=(stage.eq.ptr,coverage_kind.in.(preview,release))&'+order;
          related=(await rows(query)).map(dto);
        }
        return send(200,'text/html',page.detail(dto(article),origin,related));
      }
      const list=path.match(/^\/blue-news\/(?:(retail|forever)\/)?$/);
      if(!list)return error(404,'这篇官方蓝帖不存在。');
      const requestedSource=u.searchParams.get('source');
      const source=requestedSource==='cn'?'国服公告':requestedSource==='us'?'美服蓝帖':'';
      const requestedStage=u.searchParams.get('stage');
      const stage=['ptr','standard'].includes(requestedStage)?requestedStage:'';
      const num=Math.min(20000,Math.max(1,Number.parseInt(u.searchParams.get('page'),10)||1));
      const query='blue_news_feed?select='+fields+'&'+order+'&limit=31&offset='+((num-1)*30)
        +(list[1]?'&product=eq.'+list[1]:'')+(source?'&source=eq.'+encodeURIComponent(source):'')+(stage?'&stage=eq.'+stage:'');
      const [result,facets]=await Promise.all([rows(query),rows('blue_news_facets?select=product,source,stage,total')]);
      return send(200,'text/html',page.list(result.slice(0,30).map(dto),{product:list[1]||'',source,stage,num,more:result.length>30,facets},origin));
    } catch (e){
      return error(e instanceof SyntaxError?400:503,e instanceof SyntaxError?'请求内容无效':'官方蓝帖暂时无法读取，请稍后重试。');
    }
  }
  handle.sitemapPaths=sitemapPaths;
  return handle;
};
