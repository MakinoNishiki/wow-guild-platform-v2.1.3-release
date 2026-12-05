'use strict';
const site='官方蓝帖 · 魔兽管家';
const realms={retail:'正式服',forever:'无限服'};
function escape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function shell({title,description='',canonical='',jsonld,content,bodyAttrs=''}) {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>'+
    '<meta name="description" content="'+escape(description)+'">'+(canonical?'<link rel="canonical" href="'+escape(canonical)+'">':'<meta name="robots" content="noindex">')+
    '<link rel="icon" href="/assets/brand/favicon-32.png"><link rel="stylesheet" href="/css/main.css?v=20261205.205"><link rel="stylesheet" href="/css/blue-news.css?v=20261205.205">'+
    (jsonld?'<script type="application/ld+json">'+JSON.stringify(jsonld).replace(/</g,'\\u003c')+'</script>':'')+
    '</head><body class="wb-news" '+bodyAttrs+'><header><nav aria-label="当前位置"><a href="/#/home">魔兽管家首页</a><span aria-hidden="true">/</span><a href="/blue-news/">官方蓝帖</a></nav></header><main>'+content+'</main>'+
    (bodyAttrs?'<script defer src="/assets/vendor/supabase-js-2.js?v=20261205.205"></script><script defer src="/js/cloud.js?v=20261205.205"></script>':'')+
    '<script defer src="/js/iconMap.js?v=20261205.205"></script><script defer src="/js/track.js?v=20261205.205"></script><script defer src="/js/blueNews.js?v=20261205.205"></script></body></html>';
}
function error(code,text){return shell({title:site,content:'<h1>'+code+'</h1><p>'+escape(text)+'</p><a href="/blue-news/">返回蓝帖列表</a>'});}
function byline(r,detail){
  return '<div class="bn-byline"><span class="bn-edition '+r.product+'">'+realms[r.product]+'</span><span>'+escape(r.source)+'</span><time datetime="'+escape(r.date)+'">'+escape(r.date.slice(0,10))+'</time>'+
    '<span>'+escape(detail?r.payload.author:r.author)+'</span>'+(detail?'<a class="bn-source" target="_blank" rel="noopener noreferrer" href="'+escape(r.url)+'">阅读官方原文 ↗</a>':'')+'</div>';
}
function listPath(product,source,num=1){
  const p=new URLSearchParams();
  if(source)p.set('source',source==='国服公告'?'cn':'us');
  if(num>1)p.set('page',num);
  return '/blue-news/'+(product?product+'/':'')+(p.size?'?'+p:'');
}
function list(items,{product,source,num,more,facets=[]},origin){
  function filter(name,values,selected,isProduct){
    return '<div class="bn-filter"><span>'+name+'</span>'+values.map(([key,label])=>{
      const rp=isProduct?key:product,rs=isProduct?source:key;
      const count=facets.filter(f=>(!rp||f.product===rp)&&(!rs||f.source===rs)).reduce((n,f)=>n+Number(f.total),0);
      return '<a '+(key===selected?'aria-current="true" ':'')+'href="'+escape(listPath(rp,rs))+'">'+label+' <small>'+count+'</small></a>';
    }).join('')+'</div>';
  }
  const filters=filter('客户端版本',[['','全部'],...Object.entries(realms)],product,true)+filter('来源',[['','全部'],['国服公告','国服公告'],['美服蓝帖','美服蓝帖']],source,false);
  const cards=items.map(r=>'<article data-item="'+r.slug+'" data-product="'+r.product+'">'+byline(r,false)+'<h2><a href="'+r.href+'">'+escape(r.title)+'</a> <small class="bn-read-label" hidden>已读</small></h2><p>'+escape(r.summary.slice(0,80))+'</p><small class="bn-counts">浏览 '+Number(r.views)+'　♡ '+Number(r.likes)+'　评论 '+Number(r.comments)+'</small></article>').join('');
  const pager=(num>1?'<a href="'+escape(listPath(product,source,num-1))+'">上一页</a>':'')+(more?'<a href="'+escape(listPath(product,source,num+1))+'">下一页</a>':'');
  return shell({title:(realms[product]||'')+site,canonical:origin+listPath(product,'',num),description:'查看魔兽世界国服公告与美服官方蓝帖，按正式服、无限服及来源筛选。',
    content:'<h1>官方蓝帖</h1><nav class="bn-filters" aria-label="筛选文章">'+filters+'</nav>'+ (cards||'<p>当前筛选下还没有已发布蓝帖。</p>')+'<nav class="bn-pager">'+pager+'</nav><button class="bn-top" hidden aria-label="返回顶部">↑</button>'});
}
function detail(r,origin){
  const p=r.payload,t=p.translation;
  const canonical=origin+r.href;
  const toc=[];
  const body=(t?.bodyHtml||p.bodyHtml).replace(/<(h[23])>([\s\S]*?)<\/\1>/g,(all,tag,inner)=>{
    const id='section-'+(toc.length+1);
    toc.push('<a href="#'+id+'">'+inner.replace(/<[^>]+>/g,'')+'</a>');
    return '<'+tag+' id="'+id+'">'+inner+'</'+tag+'>';
  });
  const details=Array.isArray(p.history)&&p.history.length?'<details class="bn-history"><summary>收录与修订记录（'+p.history.length+'）</summary>'+p.history.map(h=>'<p>'+escape(h.time)+'　'+escape(h.title)+'</p>').join('')+'</details>':'';
  const note=t?'AI 翻译 · 术语参考国服客户端与国服公告。':r.source==='美服蓝帖'?'英文原文 · 中文译文待校对':'';
  const jsonld={'@context':'https://schema.org','@type':'NewsArticle',headline:r.title,datePublished:p.date,dateModified:r.last_revised_at,mainEntityOfPage:canonical,inLanguage:t||r.source==='国服公告'?'zh-CN':'en',isBasedOn:r.url,author:{'@type':'Organization',name:p.author||r.source}};
  return shell({title:r.title+' · '+site,description:r.summary.slice(0,120),canonical,jsonld,bodyAttrs:'data-slug="'+r.slug+'" data-product="'+r.product+'"',
    content:'<div class="bn-detail">'+byline(r,true)+'<h1>'+escape(r.title)+'</h1><div class="bn-tools"><span id="bnViews">浏览 —</span><a href="#comments">评论 <span data-comment-count>—</span></a></div>'+
    (note?'<p class="bn-note">'+note+'</p>':'')+
    '<div class="bn-columns"><div class="bn-text">'+body+(p.termNote?'<p>'+escape(p.termNote)+'</p>':'')+
    (t?'<details class="bn-original"><summary>对照英文原文</summary><div lang="en">'+p.bodyHtml+'</div></details>':'')+'</div>'+
    (toc.length>=3?'<aside><nav aria-label="文章目录"><strong>本文目录</strong>'+toc.join('')+'</nav></aside>':'')+'</div>'+
    '<div class="bn-reaction"><button id="bnLike" type="button" aria-label="点赞" aria-pressed="false" disabled><span aria-hidden="true">♡</span> <span data-like-count>—</span></button></div>'+details+
    '<section id="comments"><h2>评论 · <span data-comment-count>—</span></h2><form><label for="bnComment">写下你的看法</label><textarea id="bnComment" maxlength="500" placeholder="说说你对这次改动的看法"></textarea><div class="bn-actions"><button id="bnSend" disabled>发表评论</button><small id="bnDraft" role="status"></small></div></form><p id="bnStatus" role="status"></p><ol id="bnReplies"></ol><button id="bnMore" type="button" hidden>查看更多评论</button></section>'+
    '<a class="bn-back" href="'+listPath(r.product,'')+'">返回'+realms[r.product]+'蓝帖</a></div>'});
}
module.exports={escape,error,list,detail};
