'use strict';
// Only public projections reach this function. Never use the inbound Host header.
const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = value => String(value ?? '').replace(/[\s\u0000-\u001f]+/g,' ').trim();
function meta({title,description,url,image,author,kind,date,label}) {
  const page = new URL(url);
  const logo = new URL(image || '/assets/brand/logo_B_256.png', page);
  if(!['https:','http:'].includes(page.protocol) || logo.origin!==page.origin)throw new TypeError('分享资源地址无效');
  const headline = clean(title);
  const category = clean(label) || (kind==='guide'?'职业攻略':'官方蓝帖');
  const desc = clean(description)||[category,clean(author),'魔兽管家'].filter(Boolean).join(' · ');
  function tags(attr,fields){
    return Object.entries(fields).filter(([,value])=>value).map(([name,value])=>
      '<meta '+attr+'="'+name+'" content="'+escape(value)+'">').join('');
  }
  return tags('property',{
    'og:type':'article','og:site_name':'魔兽管家','og:locale':'zh_CN',
    'og:title':headline,'og:description':desc,'og:url':page.href,
    'og:image':logo.href,'og:image:alt':'魔兽管家','og:image:type':'image/png',
    'og:image:width':'256','og:image:height':'256','article:section':category,
    'article:published_time':/^\d{4}-\d\d-\d\d/.test(date)&&Number.isFinite(Date.parse(date))?date:''
  })+tags('name',{author:clean(author),'twitter:card':'summary','twitter:title':headline,
    'twitter:description':desc,'twitter:image':logo.href,'twitter:image:alt':'魔兽管家'})+
    tags('itemprop',{name:headline,description:desc,image:logo.href});
}
module.exports={meta};
