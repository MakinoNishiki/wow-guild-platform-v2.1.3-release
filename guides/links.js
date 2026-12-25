(() => {
'use strict';
const modules=[
 [/^\/collection(?:\/|$)/,'幻化图鉴','跨种族试穿装备，预览武器幻象。'],
 [/^\/blue-news\//,'官方蓝帖','查看官方公告、热修和测试服动态。'],
 [/^\/(?:#\/(?:team\/)?lootdrop|data\.html)/,'副本掉落','查团本和大秘境掉落，对比套装与属性。'],
 [/^\/(?:#\/house\/decor|decor\.html)/,'家宅图鉴','按家具名称查获取方式和参考价格。'],
 [/^\/#\/team\/wishlist/,'装备心愿单','查看团员需求和装备竞争情况。'],
 [/^\/#\/raid-review/,'团本复盘','查看团队战斗与阵亡记录。'],
 [/^\/(?:#\/)?rankings/,'排行榜','团本名人堂、大秘境和 PvP 排名。'],
 [/^\/trading-post\//,'商栈','浏览商栈商品。'],
 [/^\/guides\/?#mine/,'我的阅读','查看自己的收藏、点赞与浏览历史。'],
 [/^\/guides\/?#author\//,'攻略作者','查看该作者已公开的攻略。'],
 [/^\/(?:guides\/?|#guides)/,'职业攻略','按职业、专精和场景浏览玩家攻略。'],
 [/^\/(?:#\/?home)?$/,'魔兽管家首页','职业攻略、官方蓝帖、副本掉落与幻化图鉴。']
];
let api;
function resolve(href){
 const u=new URL(href);
 const host=u.hostname.replace(/^(www|m)\./,'');
 if(u.origin===location.origin||u.origin==='https://wow.ddctl.com'){
  const path=u.pathname.replace(/index\.html$/,'')+u.hash;
  const post=path.match(/^\/guides\/post\/([a-f0-9-]{36})\/$/)||path.match(/^\/(?:guides\/?)?#\/?(?:guides\/)?post\/([\w-]+)(?:\?|$)/);
  if(post){
   const article=api.find(post[1]);
   if(!article&&api.catalogPending?.())return {title:'查看职业攻略',summary:'',site:'职业攻略',local:true,pending:true};
   return article?{title:article.title,summary:api.brief(article),image:api.cover(article,'home'),site:'职业攻略 · '+article.by,local:true}:
    {title:'攻略暂不可用',summary:'仅展示已公开的攻略信息。',site:'职业攻略',local:true};
  }
  const mod=modules.find(([re])=>re.test(path));
  const item=path.match(/^\/collection\/?#\/item\/(\d+)(?:\/(\d+))?/);
  return {local:true,title:(mod?.[1]||'魔兽管家')+(item?' · 物品 '+item[1]:''),summary:mod?.[2]||'前往魔兽管家查看此页面。',site:'魔兽管家',image:'<img class="brand-symbol" src="/assets/brand/logo_B_64.png" alt="">'};
 }
 const site=({'bilibili.com':'哔哩哔哩','b23.tv':'哔哩哔哩','youtube.com':'YouTube','youtu.be':'YouTube','douyin.com':'抖音','v.douyin.com':'抖音','nga.cn':'NGA','ngabbs.com':'NGA'})[host]||host;
 const bv=host==='bilibili.com'&&u.pathname.match(/^\/video\/(BV[\w]{10})(?:\/|$)/)?.[1];
 const yt=host==='youtu.be'?u.pathname.slice(1):host==='youtube.com'?(u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})/)?.[1]):'';
 const dy=host==='douyin.com'&&u.pathname.match(/^\/video\/(\d{15,22})(?:\/|$)/)?.[1];
 let player='';
 if(bv){
  const params=new URLSearchParams({bvid:bv,autoplay:'0'});
  for(const k of ['p','t'])if(/^\d{1,7}$/.test(u.searchParams.get(k)))params.set(k,u.searchParams.get(k));
  player='https://player.bilibili.com/player.html?'+params;
 }else if(yt&&/^[\w-]{11}$/.test(yt))player='https://www.youtube.com/embed/'+yt;
 else if(dy)player='https://open.douyin.com/player/video?vid='+dy+'&autoplay=0';
 return {site:u.hostname,title:site+(player?' · 视频':''),summary:player?'点击播放时连接原站。清晰度以播放器菜单为准。':'在新窗口打开 '+site,player};
}
function anchor(href,kind,label,summary,esc){
 const card=kind==='card';
 const caption=kind==='url'?href:label.trim().slice(0,120);
 const attrs=card?' data-mode="card" contenteditable="false" data-caption="'+esc(caption)+'" data-summary="'+esc(summary.slice(0,180))+'"':kind==='url'?' data-mode="url"':'';
 return '<a href="'+esc(href)+'"'+attrs+' target="_blank" rel="noopener noreferrer nofollow">'+esc(card?href:caption||href)+'</a>';
}
function decorate(root){
 for(const a of root.querySelectorAll('a[data-mode="card"]')){
  const info=resolve(a.href);
  const title=info.local?info.title:a.dataset.caption||info.title;
  const summary=info.local?info.summary:a.dataset.summary||info.summary;
  const markup=(info.image||'<span class="symbol" aria-hidden="true">'+(info.player?'▷':'↗')+'</span>')+
    '<span class="card-info"><b>'+api.esc(title)+'</b><span>'+api.esc(summary)+'</span><small>'+api.esc(info.site)+' ↗</small></span>';
  if(a.innerHTML!==markup&&(!a.querySelector('.card-info')||a.hasAttribute('data-waiting-guide')))a.innerHTML=markup;
  a.toggleAttribute('data-waiting-guide',!!info.pending);
 }
}
function bind(root,signal){
 for(const a of root.querySelectorAll('.bodytext a[data-mode="card"]')){
  const {player,title}=resolve(a.href);
  if(!player||a.nextElementSibling?.matches('.inline-player'))continue;
  const slot=document.createElement('span');slot.className='inline-player';
  slot.innerHTML='<button type="button">▷ 站内播放</button><a target="_blank" rel="noopener noreferrer">去原站查看</a>';
  slot.lastChild.href=a.href;
  slot.firstChild.onclick=()=>{
   const iframe=document.createElement('iframe');iframe.allowFullscreen=true;
   iframe.title=title;iframe.src=player;iframe.referrerPolicy='strict-origin-when-cross-origin';
   slot.firstChild.replaceWith(iframe);GuideInsights.count('video');
  };
  if(player.startsWith('https://open.douyin.com/'))slot.classList.add('vertical');
  a.after(slot);
 }
 root.addEventListener('click',e=>{
  if(e.target.closest('.bodytext a:not(.ref),.rights a'))GuideInsights.count('outlink');
 },{signal});
}
// Only on explicit request. Never proxy arbitrary addresses or import remote DOM or images.
async function external(href,signal){
 const u=new URL(href);
 if(u.protocol!=='https:'||resolve(href).local||!u.hostname.includes('.')||/^[\d.]+$|(?:^|\.)(?:localhost|local|internal)$/.test(u.hostname))throw Error();
 const res=await fetch(href,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal});
 if(!res.ok||!res.headers.get('Content-Type')?.includes('text/html'))throw Error();
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let html='';
 try{
  while(html.length<100000&&!/<\/head>/i.test(html)){
   const next=await reader.read();if(next.done)break;
   html+=decoder.decode(next.value.subarray(0,100000-html.length),{stream:true});
  }
 }finally{reader.cancel().catch(()=>{});}
 const tpl=document.createElement('template');tpl.innerHTML=html;
 const get=s=>tpl.content.querySelector(s)?.content?.trim()||'';
 const title=get('meta[property="og:title"]')||tpl.content.querySelector('title')?.textContent.trim();
 const summary=get('meta[property="og:description"]')||get('meta[name="description"]');
 if(!title&&!summary)throw Error();
 return {title:title?.slice(0,120)||'',summary:summary.slice(0,180)};
}
function form($,editor,insert,tip,signal){
 const url=$('#url'),caption=$('#caption'),summary=$('#linkSummary'),mode=$('#linkMode'),hint=$('#linkHint');
 const lines=()=>url.value.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const href=()=>GuideEquipment.link(lines()[0]);
 let previous=1,editing=false;
 function preview(){
  const entries=lines(),multi=entries.length>1;
  if(multi&&previous<=1)mode.value='card';
  previous=entries.length;
  mode.options[0].disabled=multi;
  $('#putLink').textContent=editing?'更新链接':multi?'插入 '+entries.length+' 条链接':'插入链接';
  if(multi){
   caption.hidden=summary.hidden=$('#readMeta').hidden=true;
   hint.textContent='逐行识别，站外仅显示网站名。';
   const target=$('#linkSample');
   target.innerHTML=entries.map(v=>GuideEquipment.link(v)).map(v=>v?anchor(v,mode.value,'','',api.esc):'<small>地址格式有误</small>').join('<br>');
   decorate(target);GuideMedia.hydrate(target);return;
  }
  const address=href(),info=address&&resolve(address),card=mode.value==='card';
  caption.hidden=mode.value==='url'||(card&&!!info?.local);
  summary.hidden=!card||!!info?.local;
  $('#readMeta').hidden=!card||!info||info.local||!address.startsWith('https:');
  hint.textContent=card?(info?.local?'自动关联公开资料':info?'可手填标题与摘要，读取网页时会连接该网站。':'粘贴攻略、模块或外站地址。'):'视频请选「链接卡片」，支持 B 站、YouTube 和抖音视频页长链接。';
  const target=$('#linkSample');
  target.innerHTML=address?anchor(address,mode.value,caption.value,summary.value,api.esc):'';
  decorate(target);GuideMedia.hydrate(target);
 }
 for(const el of [url,caption,summary,mode])el.oninput=preview;
 url.oninput=()=>{summary.value='';preview();};
 $('#readMeta').onclick=async e=>{
  const address=href(),button=e.currentTarget;
  button.disabled=true;hint.textContent='正在读取原站…';
  try{
   const data=await external(address,AbortSignal.any([signal,AbortSignal.timeout(4500)]));
   if(href()!==address)return;
   caption.value=data.title;summary.value=data.summary;preview();GuideInsights.count('parse');
  }catch{
   if(!signal.aborted&&href()===address){hint.textContent='未读取到网页信息，可自行填写标题和摘要。';GuideInsights.count('parseFail');}
  }finally{button.disabled=false;}
 };
 $('#putLink').onclick=()=>{
  const entries=lines().map(s=>GuideEquipment.link(s));
  if(!entries.length||entries.some(v=>!v))return tip('请输入完整的 http 或 https 网页地址。');
  const many=entries.length>1;
  const html=entries.map(v=>anchor(v,mode.value,many?'':caption.value,many?'':summary.value,api.esc)).join('<br>');
  insert(html+(editing?'':'&nbsp;'),mode.value==='card'?'card':'insert');
  url.value=caption.value=summary.value='';preview();
 };
 return (existing,addresses='')=>{
  editing=!!existing;previous=1;
  mode.value=existing?.dataset.mode||'text';
  caption.value=existing?(existing.dataset.caption??existing.textContent):editor.selected();
  summary.value=existing?.dataset.summary||'';
  url.value=existing?.href||addresses;preview();url.focus();
 };
}
window.GuideLinks={isVideo:href=>!!resolve(href).player,setup:options=>{api=options;},form,anchor,decorate,bind};
})();
