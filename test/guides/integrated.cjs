'use strict';
// Run at the project root: WB_PGLITE_PATH=<external PGlite package> node test/guides/integrated.cjs [55946].
// No production client, account, database or HTTP endpoint. All writes are disposable.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const assets=process.env.WB_PREVIEW_ASSETS||(process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'WoWButler'));
const js='text/javascript; charset=utf-8',css='text/css; charset=utf-8';
const types={'.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.avif':'image/avif','.jpg':'image/jpeg','.gif':'image/gif','.html':'text/html; charset=utf-8','.js':js,'.css':css,'.json':'application/json; charset=utf-8','.woff2':'font/woff2','.mp4':'video/mp4'};
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const textBody=async(req,max=8*1024*1024)=>{
  const chunks=[];let size=0;
  for await(const chunk of req){
    if((size+=chunk.length)>max)throw Error('Request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
};
function whitelist(){
  // Read the real event lists as data, without booting server.js or loading .env.
  const server=read('server.js').match(/const TRACK_EVENTS\s*=\s*(\[[\s\S]*?\]);/)[1];
  return new Set(JSON.parse(server));
}
function inject(data,p,review){
  let html=String(data);
  if(p.startsWith('/guides/')||p.startsWith('/blue-news/'))html=html.replace('src="/js/cloud.js','src="/__preview/cloud.js');
  const script='<script src="/__preview/bridge.js"></script>'+
    (fs.existsSync(path.join(__dirname,'preview-bar.js'))?'<script defer src="/__preview/bar.js"></script>':'')+
    (fs.existsSync(path.join(__dirname,'preview-bar.css'))?'<link rel="stylesheet" href="/__preview/bar.css">':'');
  if(review==='stats'&&['/library/terms/spell/6544/','/library/terms/spell/109132/'].includes(p)){
    html=html.replace('</head>','<script defer src="/__preview/stats.js"></script></head>');
  }
  if(p==='/library/terms/spell/6544/'&&review==='damage'){
    html=html.replace('</head>','<link rel="stylesheet" href="/css/wb-glossary.css"><script defer src="/js/wbGlossary.js"></script><script defer src="/__preview/damage.js"></script></head>');
  }
  return html.replace(/<head>/i,'<head>'+script);
}
function staticFiles(){
  const local=name=>assets?path.join(assets,name):null;
  const latest=(prefix,dir='releases')=>{
    const releases=local(dir);
    if(!releases||!fs.existsSync(releases))return;
    return fs.readdirSync(releases,{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name.startsWith(prefix))
      .map(d=>path.join(releases,d.name)).sort().at(-1);
  };
  const dirs=[
    ['/assets/home-cards/',local('releases/home-cards')],
    ['/assets/loot-art/v1/',latest('12.','releases/loot-art')],
    ['/assets/loot-art/v1/',local('preview/loot-history/art')],
    ['/trial/',path.join(root,'design-plans/req175-trial')],
    ['/trading-post/calendar/',local('preview/req233-calendar')],
    ['/trading-post/models/',local('preview/req231/12.1.7.71423')],
    ['/trading-post/',latest('trading-post-')],
    ['/loot-appearance/',path.join(root,'design-plans/loot-refresh')],
    ['/trading-post/',path.join(root,'design-plans/req231-trading-post')],
    ['/collection/',path.join(root,'design-plans/req228-collection')],
    ['/assets/',path.join(root,'assets')],['/css/',path.join(root,'css')],['/js/',path.join(root,'js')]
  ];
  return p=>{
    if(['/','/index.html','/rankings','/housing-decor'].includes(p))return path.join(root,'index.html');
    if(!/^\/[a-zA-Z0-9_./-]+$/.test(p))return;
    if(p.endsWith('/'))p+='index.html';
    for(const [prefix,dir] of dirs){
      if(!dir||!p.startsWith(prefix))continue;
      const file=path.join(dir,p.slice(prefix.length));
      if(fs.existsSync(file)&&fs.statSync(file).isFile())return file;
    }
  };
}
// Optional read-only bridge to a trusted loopback homepage preview. Never forward cookies,
// request headers, login data, writes, user search terms or arbitrary paths to it.
function sharedHome(port){
  if(!Number.isInteger(port)||port<=0||port>65535)return async()=>null;
  const source='http://127.0.0.1:'+port;
  const special=new Set(require('../../lib/terms/index.cjs').sources.map(s=>s.slug));
  const filterKeys={days:/^(1|3|7|30)$/,source:/^(cn|us)$/,stage:/^(ptr|standard)$/,product:/^(forever|retail)$/,page:/^\d{1,4}$/};
  return async url=>{
    const p=url.pathname,query=new URLSearchParams();
    if(p==='/api/wow-token/cn'){
      const market=url.searchParams.get('market'),hours=url.searchParams.get('hours');
      if(!['wow_mainline','wow_classic','wow_classictrr','wow_classicann'].includes(market)||!['1','720'].includes(hours))return null;
      query.set('market',market);query.set('hours',hours);
    }else if(/^\/blue-news\/(?:(?:retail|forever)\/|post\/[a-f0-9]{32}\/)?$/.test(p)||p==='/api/blue-news/latest'){
      if(special.has(p.split('/')[3]))return null;
      for(const [name,pattern] of Object.entries(filterKeys)){
        const value=url.searchParams.get(name);
        if(value&&pattern.test(value))query.set(name,value);
      }
    }else if(p==='/api/blue-news/state'){
      const slug=url.searchParams.get('slug');
      if(!/^[a-f0-9]{32}$/.test(slug)||special.has(slug))return null;
      query.set('slug',slug);
    }else if(p!=='/api/portal/home'&&!/^\/api\/portal\/media\/[a-f0-9]{64}$/.test(p))return null;
    try{
      const out=await fetch(source+p+(query.size?'?'+query:''),{redirect:'error',signal:AbortSignal.timeout(6000)});
      if(!out.ok)return null;
      return {type:out.headers.get('content-type'),data:Buffer.from(await out.arrayBuffer())};
    }catch{return null;}
  };
}
async function create({port=55946,homePort=Number(process.env.WB_HOME_PREVIEW_PORT||0)}={}){
  const shared=sharedHome(homePort),policy=require('../../js/track.js');
  if(assets&&!process.env.GUIDE_TEST_ART){
    const art=path.join(assets,'preview/loot-history/artwork');
    if(fs.existsSync(art))process.env.GUIDE_TEST_ART=art;
  }
  const files=staticFiles(),events=[],allowed=whitelist();
  const fixture=await require('./preview.cjs').create({sharedRoot:root});
  try{await require('./seed.cjs')(fixture);}catch(e){await fixture.close();throw e;}
  const cloud='window.CloudSync={init:async()=>{const role=window.WBGuidePreview.role,user=('+JSON.stringify(fixture.accounts)+')[role];'+
    'const session=user?{user,access_token:role}:null;return {auth:{getSession:async()=>({data:{session}})}}}};';
  const aliases={'/__preview/stats.js':'test/guides/preview-stats.js','/__preview/damage.js':'test/guides/preview-damage.js',
    '/__preview/bar.js':'test/guides/preview-bar.js','/__preview/bar.css':'test/guides/preview-bar.css',
    '/__preview/analytics.js':'js/analyticsBreakdown.js','/__preview/home-guide.css':'guides/home-guide.css'};
  let origin,news;
  async function serve(req,res){
    const send=(type,data,status=200)=>{
      res.writeHead(status,{'Content-Type':type});
      res.end(req.method==='HEAD'?undefined:data);
    };
    const json=data=>send('application/json; charset=utf-8',JSON.stringify(data));
    const fail=code=>send('text/plain; charset=utf-8','Local preview '+code,code);
    const readOnly=['GET','HEAD'].includes(req.method);
    if(req.headers.host!==origin.slice(7)||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return fail(403);
    if((req.headers.origin&&req.headers.origin!==origin)||(!readOnly&&req.headers['sec-fetch-site']==='cross-site'))return fail(403);
    const url=new URL(req.url,origin),p=url.pathname;
    if(url.origin!==origin||/%|\/\.|\.\./.test(p))return fail(403);
    res.setHeader('X-Robots-Tag','noindex');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'");
    // Insert the bridge for HTML responses only, including server-rendered news and term pages.
    const head=res.writeHead.bind(res),end=res.end.bind(res);
    let html=false;
    res.writeHead=(status,headers={})=>{
      html=/^text\/html/.test(headers['Content-Type']);
      return head(status,headers);
    };
    res.end=data=>end(html&&data?inject(data,p,url.searchParams.get('review')):data);
    if(p==='/api/track'){req.resume();res.writeHead(204);return res.end();}
    if(p==='/__preview/events'){
      if(req.method==='DELETE'){events.length=0;return json([]);}
      if(readOnly)return json(events);
      if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return fail(405);
      let data;
      try{data=JSON.parse(await textBody(req,1024));}catch{return fail(400);}
      const {event,page,role}=data||{};
      if(!allowed.has(event)||!['index:home','index:guides','index:terms','index:blue-news'].includes(page)||
         policy.guideAndTermAction(page,event)===false||typeof role!=='string'||
         !(role==='guest'||Object.hasOwn(fixture.accounts,role)))return fail(400);
      events.push({event,page,role,at:new Date().toISOString()});
      if(events.length>2000)events.shift();
      return json({ok:true});
    }
    if(readOnly&&homePort!==server.address().port){
      const cached=await shared(url);
      if(cached)return send(cached.type,cached.data);
    }
    if(/^\/(?:api\/)?blue-news\//.test(p))return news(req,res,{},p);
    if(/^\/(?:api\/(?:terms|guides)|library\/terms|guides)(?:\/|$)/.test(p)){
      if(!readOnly&&req.method!=='POST')return fail(405);
      const headers={'Content-Type':'application/json'};
      const auth=req.headers.authorization;
      if(auth&&/^Bearer (?:author|staff|other)$/.test(auth))headers.Authorization=auth;
      const output=await fetch(fixture.origin+p+url.search,{method:req.method,headers,redirect:'manual',body:readOnly?undefined:await textBody(req)});
      if(output.headers.has('location'))res.setHeader('Location',output.headers.get('location'));
      return send(output.headers.get('content-type')||'application/octet-stream',Buffer.from(await output.arrayBuffer()),output.status);
    }
    if(!readOnly)return fail(405);
    if(p==='/__preview/bridge.js')return send(js,require('./integrated-bridge.cjs'));
    if(p==='/__preview/cloud.js')return send(js,cloud);
    if(Object.hasOwn(aliases,p))return send(types[path.extname(p)],read(aliases[p]));
    if(p==='/api/supabase-config')return json({url:origin+'/fixture',anonKey:'preview'});
    if(p.startsWith('/fixture/'))return json([]);
    if(p==='/api/auth-email-config')return json({});
    if(p==='/api/portal/home')return json({modules:['review','drops','collection','fonts','token','ranks'],banners:[]});
    if(p==='/api/wow-token/cn')return json({samples:[]});
    const file=files(p),type=file&&types[path.extname(file)];
    if(!type)return fail(404);
    if(/^\/trading-post\/data\/\d{4}-\d{2}\.json$/.test(p)){
      // Use already exported local posters instead of probing the original article's CDN.
      const data=JSON.parse(fs.readFileSync(file,'utf8'));
      for(const item of [...data.items,...data.rewards])if(/^https?:/.test(item.image))delete item.image;
      return json(data);
    }
    return send(type,fs.readFileSync(file));
  }
  const server=http.createServer((req,res)=>serve(req,res).catch(e=>{
    console.error(req.method,req.url?.split('?')[0],e.message);
    if(!res.headersSent)res.writeHead(500);res.end();
  }));
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
    origin='http://127.0.0.1:'+server.address().port;
    news=require('./integrated-news.cjs')(origin,fixture.accounts,textBody);
    return {origin,async close(){server.closeAllConnections();server.close();await fixture.close();}};
  }catch(e){server.close();await fixture.close();throw e;}
}
module.exports={create};
if(require.main===module)create({port:Number(process.argv[2]||55946)}).then(t=>{
  console.log('Isolated guide preview:',t.origin);
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>t.close());
}).catch(e=>{console.error(e);process.exitCode=1;});
