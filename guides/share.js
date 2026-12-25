// REQ-244. Both the public HTML head and the reader use this field allowlist.
(() => {
'use strict';
function guideShareData(article,origin='https://wow.ddctl.com'){
 const {id,title,deck,cls,spec,tags,by,origin:source,credit,publishedAt}=article;
 const label=[spec+cls,tags?.[0]].filter(Boolean).join(' · ');
 const author=source==='reprint'?credit+'（授权转载）':by;
 // Reprint permission covers reading on this site. Do not export an excerpt.
 const description=(source==='original'&&deck?.trim())||label+' · 职业攻略 · '+author;
 return {
  kind:'guide',title,description,label,author,
  date:new Date(publishedAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}),
  url:origin+'/guides/post/'+id+'/',image:origin+'/assets/brand/logo_B_256.png'
 };
}
if(typeof window==='undefined')module.exports=guideShareData;
else window.guideShareData=guideShareData;
})();
