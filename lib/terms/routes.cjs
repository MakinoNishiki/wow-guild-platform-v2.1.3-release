'use strict';
const fs=require('node:fs'), path=require('node:path');
const {search,resolve,notes,entry,catalog,frost,effects,sources,sourceHref}=require('./index.cjs');
const {publicGuides}=require('./guides.cjs');
const rootPath='/library/terms/';
// All labels and descriptions below are reviewed catalogue constants. User input stays in the search field.
function link(row) {
  const e=entry(row);
  return '<a class="wt-row" href="'+e.href+'"><span><b>'+e.name+'</b><small>'+e.scope+'</small></span><span aria-hidden="true">→</span></a>';
}
function source(row,i) {
  const s=sources[i];
  return '<a data-wt-source href="'+sourceHref(row,i)+'">'+s.date+' · '+s.label+' ↗</a>';
}
function panel(title,body) {
  return '<section><h2>'+title+'</h2>'+body+'</section>';
}
function view(subpath,params) {
  if (!subpath) return {
    title:'职业技能与套装效果',
    main:'<label for="wt-query">查找词条</label><input id="wt-query" autocomplete="off" type="search" maxlength="100" placeholder="搜索名称、英文或法术 ID">'+
      '<div id="wt-results" aria-live="polite">'+panel('职业技能',link(frost))+panel('套装效果',effects.map(link).join(''))+'</div>',
    side:panel('蓝帖来源',source(effects[0],1)+source(effects[0],0))+
      '<p>收录 1 项正式服技能与 3 项测试服套装效果。测试服数值仍可能变化。</p>'
  };
  const row=catalog.find(x=>subpath===(x===frost?'spell/'+x.ref.id:'set_effect/'+x.id)+'/');
  if (!row) return;
  if (row===frost) {
    if(params.has('revision') && params.get('revision')!==frost.ref.revision)return;
    return {
      term:entry(row),title:row.name+' · '+row.en,scope:row.scope+' · 法术 ID '+row.ref.id,
      main:panel('技能效果','<p>'+row.summary+'</p>')+
        panel('冰霜疫病','<p>持续造成冰霜伤害，每次造成伤害时都有几率获得符文能量。</p>')+
        '<p class="wt-foot">依据国服正式服客户端 '+row.ref.version+' · 法术 49184、55095<br>天赋可能改变作用范围。此处只列出职业技能的基础机制。</p>',
      side:panel('关联套装效果',link(effects.find(x=>x.spellId===row.ref.id)))+
        '<p>测试服的四件套调整与正式服技能说明分开记录。</p>'
    };
  }
  const index=params.has('revision')?sources.findIndex(s=>s.revision===params.get('revision')):1;
  if(index<0)return;
  const e=entry(row,index);
  return {
    term:e,title:e.name,scope:e.scope,
    main:panel(sources[index].date+' · '+(index?'调整后':'初稿'),'<p>'+e.summary+'</p>')+
      '<div class="wt-notice" data-wt-change><strong>'+row.delta+'</strong><p>'+row.note+'</p></div>'+
      panel('变更记录 · 北京时间',[1,0].map(i=>'<div class="wt-record">'+source(row,i)+'<p>'+row.lines[i]+'</p></div>').join(''))+
      '<p class="wt-foot">此处为公开测试服的阶段记录，实际效果以正式服公告为准。</p>',
    side:(row.spellId===frost.ref.id?panel('关联职业技能',link(frost)):'')+panel('其他套装效果',effects.filter(t=>t!==row).map(link).join(''))
  };
}
function createTermRoutes(root,{write}={}) {
  const template=fs.readFileSync(path.join(root,'library/terms/index.html'),'utf8');
  return async function handleTerms(req,res,urlPath) {
    if (urlPath!=='/library/terms' && !urlPath.startsWith(rootPath) && !urlPath.startsWith('/api/terms/'))return false;
    const isHead=req.method==='HEAD';
    function send(status,data,type='application/json') {
      const body=Buffer.from(type==='application/json'?JSON.stringify(data):data);
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Content-Length':body.length});
      res.end(isHead?undefined:body);
      return true;
    }
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const post=urlPath==='/api/terms/resolve';
    if (post ? req.method!=='POST' : !isHead && req.method!=='GET') {
      res.setHeader('Allow',post?'POST':'GET, HEAD');
      return send(405,{error:'method'});
    }
    if(post) {
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return send(415,{error:'json'});
      const chunks=[];let size=0;
      try{
        for await(const chunk of req) {
          size+=chunk.length;
          if(size>32768)return send(413,{error:'size'});
          chunks.push(chunk);
        }
        const {refs}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if(!Array.isArray(refs)||refs.length>50)return send(400,{error:'refs'});
        return send(200,resolve(refs));
      }catch{return send(400,{error:'body'})}
    }
    const query=new URLSearchParams(req.url.split('?').slice(1).join('?'));
    if(urlPath==='/api/terms/search') {
      const q=query.get('q')||'';
      return q.length>100 ? send(400,{error:'query'}) : send(200,search(q,Object.fromEntries(query)));
    }
    if(urlPath.startsWith('/api/terms/guides/')){
      const term=view(urlPath.slice('/api/terms/guides/'.length),query)?.term;
      if(!term)return send(404,{error:'not_found'});
      try{return send(200,await publicGuides(write,term.ref))}
      catch{return send(503,{error:'guides_unavailable'})}
    }
    if(urlPath.startsWith('/api/terms/')) {
      const m=/^\/api\/terms\/notes\/([a-f0-9]{32})$/.exec(urlPath);
      return m ? send(200,{items:notes(m[1])}) : send(404,{error:'not_found'});
    }
    if(urlPath==='/library/terms'){
      res.writeHead(308,{Location:rootPath});res.end();return true;
    }
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const page=view(urlPath.slice(rootPath.length),query);
    const title=page?.title||'暂时查不到此词条';
    const guides=write&&page?.term?panel('引用这条资料的攻略',
      '<div class="wt-guides" data-wt-guides="'+page.term.href.slice(rootPath.length)+'" aria-live="polite">正在查找公开攻略…</div>'):'';
    const content='<div class="wt-hero"><div>资料库　/　'+(page?.scope||'词条查询')+'</div><h1>'+title+'</h1></div>'+
      (page?.scope||!page?'<a href="'+rootPath+'">← 返回词条列表</a>':'')+
      (page?'<div class="wt-grid"'+(page.scope?' data-wt-detail':'')+'><article>'+page.main+guides+'</article><aside>'+page.side+'</aside></div>':'');
    return send(page?200:404,template.replace('{{title}}',title).replace('{{content}}',content),'text/html');
  };
}
module.exports={createTermRoutes};
