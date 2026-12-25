'use strict';
const site='官方蓝帖 · 魔兽管家';
const realms={retail:'正式服',forever:'无限服'};
const ranges=new Map([['','不限时间'],['1','今天'],['3','近3天'],['7','近7天'],['30','近30天']]);
const {classes}=require('../../assets/iconMap.json');
const {meta}=require('../article-share.cjs');
const shareButton='<button type="button" data-article-share aria-haspopup="dialog"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>分享</button>';
function escape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function shell({title,description='',canonical='',jsonld,content,bodyAttrs='',empty=false,share}) {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>'+
    '<meta name="description" content="'+escape(description)+'">'+(canonical?'<link rel="canonical" href="'+escape(canonical)+'">':'<meta name="robots" content="noindex">')+
    (share?meta(share):'')+
    '<link rel="icon" href="/assets/brand/favicon-32.png"><link rel="stylesheet" href="/css/main.css?v=20261205.205"><link rel="stylesheet" href="/css/blue-news.css?v=20261225.7">'+
    (share?'<link rel="stylesheet" href="/css/article-share.css?v=20261225.7">':'')+
    (bodyAttrs?'<link rel="stylesheet" href="/css/wb-terms.css?v=20261225.7">':'')+
    '<link rel="stylesheet" href="/css/wb-home-link.css?v=20261225.7">'+
    (jsonld?'<script type="application/ld+json">'+JSON.stringify(jsonld).replace(/</g,'\\u003c')+'</script>':'')+
    '</head><body class="wb-news" '+(empty?'data-bn-empty="1"':bodyAttrs)+'><header><nav aria-label="当前位置"><a class="wb-home-link" href="/#/home" aria-label="返回魔兽管家首页">首页</a><span aria-hidden="true">/</span><a href="/blue-news/">官方蓝帖</a></nav></header><main>'+content+'</main>'+
    (bodyAttrs?'<script defer src="/assets/vendor/supabase-js-2.js?v=20261205.205"></script><script defer src="/js/cloud.js?v=20261205.205"></script>':'')+
    '<script defer src="/js/iconMap.js?v=20261205.205"></script><script defer src="/js/track.js?v=20261225.7"></script>'+
    (share?'<script defer src="/js/vendor/qrcode.js?v=20261225.7"></script><script defer src="/js/articleShare.js?v=20261225.7"></script>':'')+
    '<script defer src="/js/blueNews.js?v=20261225.7"></script>'+
    (bodyAttrs?'<script defer src="/js/wbTerms.js?v=20261225.7"></script>':'')+'</body></html>';
}
function error(code,text){return shell({title:site,content:'<h1>'+code+'</h1><p>'+escape(text)+'</p>'+(code===503?'<a href="">重试</a>　':'')+'<a href="/blue-news/">返回蓝帖列表</a>'});}
function coverageLabel(r){
  if(r.stage==='ptr')return 'PTR 测试中';
  if(r.source!=='国服公告')return '';
  const kind=r.coverage_kind;
  return kind==='preview'?'国服版本预览':kind==='release'?'国服实装公告':'';
}
function byline(r,detail){
  const label=coverageLabel(r);
  const stage=label?'<span class="bn-edition '+(r.stage==='ptr'?'ptr':'')+'">'+label+'</span>':'';
  return '<div class="bn-byline"><span class="bn-edition '+r.product+'">'+realms[r.product]+'</span>'+stage+'<span>'+escape(r.source)+'</span><time datetime="'+escape(r.date)+'" title="北京时间">'+escape(r.displayDate||r.date.slice(0,10))+'</time>'+
    '<span>'+escape(detail?r.payload.author:r.author)+'</span>'+(detail?'<a class="bn-source" target="_blank" rel="noopener noreferrer" href="'+escape(r.url)+'">阅读官方原文 ↗</a>':'')+'</div>';
}
function listPath({product,source,stage,days},num=1){
  const p=new URLSearchParams();
  if(source)p.set('source',source==='国服公告'?'cn':'us');
  if(stage)p.set('stage',stage);
  if(days)p.set('days',days);
  if(num>1)p.set('page',num);
  return '/blue-news/'+(product?product+'/':'')+(p.size?'?'+p:'');
}
function count(facets,{product,source,stage,days}){
  return facets.reduce((n,f)=> (f.days||'')===(days||'') && (!product||f.product===product)
    && (!source||f.source===source) && (!stage||f.stage===stage) ? n+Number(f.total) : n,0);
}
function list(items,{product,source,stage='',days='',num,more,facets=[]},origin){
  const selected={product,source,stage,days};
  const total=count(facets,selected);
  const reset=product||source||stage||days?'<a data-bn-filter="reset" href="/blue-news/">清除筛选</a>':'';
  function filter(name,dimension,values){
    return '<div class="bn-filter"><span>'+name+'</span>'+values.map(([key,label])=>{
      const next={...selected,[dimension]:key};
      return '<a data-bn-filter="'+dimension+'" '+(key===selected[dimension]?'aria-current="true" ':'')+'href="'+escape(listPath(next))+'">'+label+' <small>'+count(facets,next)+'</small></a>';
    }).join('')+'</div>';
  }
  const filters=filter('客户端版本','product',[['','全部'],...Object.entries(realms)])+
    filter('来源','source',[['','全部'],['国服公告','国服公告'],['美服蓝帖','美服蓝帖']])+
    filter('内容类型','stage',[['','全部'],['ptr','PTR 测试前瞻'],['standard','其他蓝帖']])+
    filter('发布时间','days',[...ranges]);
  const cards=items.map(r=>'<article data-item="'+r.slug+'" data-product="'+r.product+'">'+byline(r,false)+'<h2><a href="'+r.href+'">'+escape(r.title)+'</a> <small class="bn-read-label" hidden>已读</small></h2><p>'+escape(r.summary.slice(0,80))+'</p><small class="bn-counts">浏览 '+Number(r.views)+'　♡ '+Number(r.likes)+'　评论 '+Number(r.comments)+'</small></article>').join('');
  const pager=(num>1?'<a data-bn-filter="page" href="'+escape(listPath(selected,num-1))+'">上一页</a>':'')+(more?'<a data-bn-filter="page" href="'+escape(listPath(selected,num+1))+'">下一页</a>':'');
  const wider={...selected,days:''},available=count(facets,wider);
  const empty='<div class="bn-empty"><strong>'+(days?ranges.get(days):'当前条件下')+'暂无匹配蓝帖</strong>'+
    (days&&available?'<a data-bn-filter="days" href="'+escape(listPath(wider))+'">不限时间查看 '+available+' 篇</a>':'')+reset+'</div>';
  const heading='<div class="bn-heading"><h1>官方蓝帖</h1><span>'+total+' 篇</span>'+(cards?reset:'')+'</div>';
  return shell({title:(stage==='ptr'?'PTR 测试前瞻 · ':'')+(realms[product]||'')+site,canonical:origin+listPath(selected,num),description:'查看魔兽世界国服公告与美服官方蓝帖，可按客户端版本、来源、内容类型和北京时间的发布日期筛选。',
    empty:!cards,content:heading+'<nav class="bn-filters" aria-label="筛选文章">'+filters+'</nav>'+ (cards||empty)+'<nav class="bn-pager" aria-label="蓝帖翻页">'+pager+'</nav><button class="bn-top" hidden aria-label="返回顶部">↑</button>'});
}
function relatedCoverage(items){
  if(!items.length)return '';
  const list=items.map(item=>{
    const kind=item.stage==='ptr'?'PTR 测试前瞻':coverageLabel(item);
    const effective=item.coverage_kind==='release'&&item.release_date?' · 国服生效 '+escape(item.release_date):'';
    return '<li><div><strong>'+kind+'</strong><small>发布 <time datetime="'+escape(item.date)+'" title="北京时间">'+escape(item.displayDate||item.date.slice(0,10))+'</time>'+effective+'</small></div>'+
      '<a href="'+escape(item.href)+'">'+escape(item.title)+'</a></li>';
  }).join('');
  return '<section class="bn-related" aria-label="相关官方公告"><h2>相关官方公告</h2><ul>'+list+'</ul></section>';
}
function detail(r,origin,related=[]){
  const p=r.payload,t=p.translation;
  const canonical=origin+r.href;
  const toc=[];
  let narrative=t?.bodyHtml||p.bodyHtml;
  if(r.stage==='ptr'){
    // The official PTR forum sometimes puts a class on a line by itself before its list.
    narrative=narrative.replace(/(<\/(?:h[23]|p|ul|ol)>)(\s*)([^<>\r\n]{1,12}?)(\s*)(?=<ul>)/gu,(all,prev,space,name,after)=>{
      if(!Object.hasOwn(classes,name)&&!['萨满祭司','盗贼'].includes(name))return all;
      return prev+space+'<h3>'+name+'</h3>'+after;
    });
  }
  const body=narrative.replace(/<(h[23])>([\s\S]*?)<\/\1>/g,(all,tag,inner)=>{
    const id='section-'+(toc.length+1);
    toc.push('<a href="#'+id+'">'+inner.replace(/<[^>]+>/g,'')+'</a>');
    return '<'+tag+' id="'+id+'">'+inner+'</'+tag+'>';
  });
  const details=Array.isArray(p.history)&&p.history.length?'<details class="bn-history"><summary>收录与修订记录（'+p.history.length+'）</summary>'+p.history.map(h=>'<p>'+escape(h.time)+'　'+escape(h.title)+'</p>').join('')+'</details>':'';
  const note=t?'AI 翻译 · 术语参考国服客户端与国服公告。':'';
  const mobileContents=r.stage==='ptr'&&toc.length>6
    ? '<details class="bn-ptr-contents"><summary>跳到职业或章节</summary><nav aria-label="选择文章章节">'+toc.join('')+'</nav></details>' : '';
  const jsonld={'@context':'https://schema.org','@type':'NewsArticle',headline:r.title,datePublished:p.date,dateModified:r.last_revised_at,mainEntityOfPage:canonical,inLanguage:'zh-CN',isBasedOn:r.url,author:{'@type':'Organization',name:p.author||r.source}};
  const label=[coverageLabel(r)||realms[r.product],r.source].filter(Boolean).join(' · ');
  const description=Array.from(r.summary||'').slice(0,120).join('')||label;
  const share={kind:'blue',title:r.title,description,label,url:canonical,date:r.date,author:p.author||r.source};
  return shell({title:r.title+' · '+site,description,canonical,jsonld,share,bodyAttrs:'data-slug="'+r.slug+'" data-product="'+r.product+'"',
    content:'<div class="bn-detail">'+byline(r,true)+'<h1>'+escape(r.title)+'</h1><div class="bn-tools"><span id="bnViews">浏览 —</span><a href="#comments">评论 <span data-comment-count>—</span></a>'+shareButton+'</div>'+
    (r.stage==='ptr'?'<p class="bn-stage-note">本文记录公开测试服（PTR）的改动，数值和机制可能继续调整。国服生效时间以国服实装公告为准。</p>':'')+
    (r.coverage_kind==='release'&&r.release_date?'<p class="bn-stage-note">国服生效日期 <time datetime="'+escape(r.release_date)+'">'+escape(r.release_date)+'</time></p>':'')+
    (note?'<p class="bn-note">'+note+'</p>':'')+relatedCoverage(related)+mobileContents+
    '<div class="bn-columns"><div class="bn-text">'+body+(p.termNote?'<p>'+escape(p.termNote)+'</p>':'')+
    (t?'<details class="bn-original"><summary>对照英文原文</summary><div lang="en">'+p.bodyHtml+'</div></details>':'')+'</div>'+
    (toc.length>=3?'<aside><nav aria-label="文章目录"><strong>本文目录</strong>'+toc.join('')+'</nav></aside>':'')+'</div>'+
    '<div class="bn-reaction"><button id="bnLike" type="button" aria-label="点赞" aria-pressed="false" disabled><span aria-hidden="true">♡</span> <span data-like-count>—</span></button>'+shareButton+'</div>'+details+
    '<section id="comments"><h2>评论 · <span data-comment-count>—</span></h2><form><label for="bnComment">写下你的看法</label><textarea id="bnComment" maxlength="500" placeholder="说说你对这次改动的看法"></textarea><div class="bn-actions"><button id="bnSend" disabled>发表评论</button><small id="bnDraft" role="status"></small></div></form><p id="bnStatus" role="status"></p><ol id="bnReplies"></ol><button id="bnMore" type="button" hidden>查看更多评论</button></section>'+
    '<a class="bn-back" href="'+escape(listPath({product:r.product,stage:r.stage==='ptr'?'ptr':''}))+'">返回'+realms[r.product]+(r.stage==='ptr'?' PTR 测试前瞻':'蓝帖')+'</a></div>'});
}
module.exports={escape,error,list,detail,ranges,listPath,count};
