(() => {
'use strict';
const $=s=>document.querySelector(s),main=$('#main'),client=GuideClient;
const publicId=$('meta[name="guide-id"]')?.content;
const routeHash=()=>publicId?'#post/'+publicId:location.hash;
// Links from a standalone article return to the normal hash router, with a clean URL.
function normalizeLinks(root){
 if(publicId)root.querySelectorAll('a[href^="#"]').forEach(a=>a.href='/guides/'+a.hash);
}
normalizeLinks($('header'));
const {read,cloudCrud,recovery}=client;
const empty=()=>({likes:[],saved:{},folders:['默认收藏夹'],history:[]});
let searchTimer,closeEditor,db=empty(),timer,page,id,from='',tab='saved',folder='',query='',cls='',spec='',scene='';
let lastView='',guideRoute='#guides',model='',posts=[],binding,serial=0;
const insights=GuideInsights,track=insights.count;
const all=()=>posts,find=key=>posts.find(a=>a.id===key);
const feed=GuideFeed({all,artRoot:document.querySelector('meta[name="guide-art"]')?.content,track,filter:()=>({cls,spec}),select:()=>{query=scene=model='';},currentPage:()=>page});
const {specs,classes,variants,options,brief,meta,numbers,cover,row,selector,esc}=feed;
let catalogPending=false;
GuideLinks.setup({find,brief,cover,esc,catalogPending:()=>catalogPending});
const date=d=>new Date(d).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const link=(href,name)=>'<a class="action" href="#'+esc(href)+'">‹ '+name+'</a>';
const login=()=>location.assign('/?auth=login&returnTo='+encodeURIComponent('/guides/'+routeHash()));
$('#login').onclick=login;
function bindTip(refs,surface){
 binding?.abort();binding=new AbortController();
 GuideLinks.bind(main,binding.signal);GuideMedia.hydrate(main);
 GuideEquipment.mount(main,refs,surface);
}
function run(button,fn){
 const turn=serial;
 return async e=>{
  e?.preventDefault();
  if(button.disabled)return;
  button.disabled=true;
  try{await fn(e,turn);}catch(error){tip(error.message);}
  finally{button.disabled=false;}
 };
}
async function personal(action,input,event,turn){
 await cloudCrud(action,input,event);
 const next=await read('mine');
 if(serial!==turn)return false;
 db={...empty(),...next};return true;
}
function tip(text) {
 clearTimeout(timer);$('#notice').textContent=text;
 timer=setTimeout(()=>$('#notice').textContent='',3200);
}
const head=(title,small,back='')=>'<div class="line heading"><div><div class="kicker">'+small+'</div><h1>'+esc(title)+'</h1></div>'+back+'</div>';
function author(){
 const rows=all().filter(a=>a.uid===id);
 main.innerHTML=head(rows[0]?.by||'没有公开作品','公开作者　/　UID '+esc(id),link('guides','返回专区'))+
 '<section class="panel"><div class="line"><h2>公开攻略 · '+rows.length+' 篇</h2><span class="muted">'+esc([...new Set(rows.flatMap(insights.tags))].join(' / '))+'</span></div>'+rows.map(a=>row(a)).join('')+'</section>';
}
function navigateFilter(c,s=''){
 const x=variants(c).find(a=>a.spec===s);
 const target='#guides'+(x?'/'+x.no:c?'/c-'+variants(c)[0].no:'');
 if(target===location.hash)render();else location.hash=target;
}
let globalQ='';
function search(){
 main.innerHTML=head('攻略搜索','公开内容',link('guides','职业攻略'))+
 '<section class="panel"><label for="globalQuery">搜职业、专精、攻略、作者 UID 或引用名称</label><input type="search" id="globalQuery" autocomplete="off" value="'+esc(globalQ)+'" placeholder="试试「冰霜」或作者 UID">'+
 '<div class="tools examples">'+['武器','冰霜','团本','大秘境'].map(t=>'<button>'+t+'</button>').join('')+'</div><div id="matches" aria-live="polite"></div></section>';
 const field=$('#globalQuery'),area=$('#matches');
 function update(){
  const term=globalQ=field.value;
  clearTimeout(searchTimer);area.innerHTML='';
  if(!term.trim())return;
  const matches=fields=>insights.fuzzy(fields,term);
  const hits=all().filter(a=>insights.match(a,term));
  const authors=[...new Map(all().filter(a=>a.uid&&matches([a.by,'UID'+a.uid])).map(a=>[a.uid,a])).values()];
  const collect=(title,items)=>items.length?'<h2>'+title+' · '+items.length+'</h2><div class="tools">'+items.join('')+'</div>':'';
  const classes=specs.filter(x=>matches([x.cls,x.spec,x.cls+x.spec]));
  area.innerHTML=collect('作者',authors.map(a=>'<a class="action" href="#author/'+a.uid+'">'+esc(a.by)+' · UID '+a.uid+'</a>'))+
   collect('职业专精',classes.map(x=>'<a class="action" href="#guides/'+x.no+'">'+x.cls+' · '+x.spec+'</a>'))+
   (hits.length?'<h2>职业攻略 · '+hits.length+'</h2>'+hits.map(a=>row(a)).join(''):'');
  const none=!area.children.length;
  if(none)area.innerHTML='<p class="blank">当前没有匹配结果，试试较短的关键词。</p>';
  GuideMedia.hydrate(area);
  searchTimer=setTimeout(()=>{track('search','search');if(none)track('empty','search');},350);
 }
 field.oninput=update;area.onclick=e=>{if(e.target.closest('a'))track('suggest');};
 main.querySelectorAll('.examples button').forEach(b=>b.onclick=()=>{field.value=b.textContent;update();field.focus();});
 field.focus();update();
}
function guides(){
 guideRoute=location.hash;
 const preset=specs.find(x=>String(x.no)===id||'c-'+x.no===id);
 cls=preset?.cls||'';
 spec=preset&&String(preset.no)===id?preset.spec:'';
 if(spec)track('spec');
 const group=all().filter(a=>!cls||a.cls===cls);
 const label=cls?cls+(spec?' · '+spec:'')+'攻略':'职业攻略';
 main.innerHTML=head(label,'创作者专区')+
 '<section class="panel browse"><div class="chooser"></div><div class="toolbar"><select id="cls" aria-label="职业"><option value="">全部职业</option>'+options(classes,cls)+'</select><select id="spec" aria-label="专精"><option value="">全部专精</option>'+options((cls?variants(cls):specs).map(s=>cls?s.spec:s.cls+' · '+s.spec),cls?spec:'')+'</select><select id="scene" aria-label="场景"><option value="">全部场景</option>'+options(insights.scenes,scene)+'</select><select id="model" aria-label="战斗模型"><option value="">全部模型</option>'+options(insights.models,model)+'</select><button id="clear">重置</button></div>'+
 '<div class="lookup"><input aria-label="搜索攻略" placeholder="搜关键词、引用、作者或公开 UID" autocomplete="off" aria-controls="suggestions" value="'+esc(query)+'" id="query"><div id="suggestions" hidden></div><a href="#search" class="action" id="global">攻略搜索</a></div>'+
 '<div id="results"></div></section>';
 selector($('.chooser'));
 const box=$('#query'),list=$('#suggestions');
 const base=()=>group.filter(a=>(!scene||insights.tags(a).includes(scene))&&(!model||insights.tags(a).includes(model))&&(!spec||a.spec===spec));
 let lastQuery='';
 function result(suggest=false){
  const hits=base().filter(a=>insights.match(a,query));
  const other=spec&&!query&&!scene&&!model&&!hits.length&&group.length?'<div class="latest"><b>'+cls+'其他专精</b></div>'+group.map(a=>row(a)).join(''):'';
  $('#results').innerHTML='<p class="count">共 '+hits.length+' 篇 · 按发布时间从新到旧</p>'+
   (hits.map(a=>row(a)).join('')||(!all().length&&!cls&&!query&&!scene&&!model
    ?'<p class="blank">还没有公开攻略。<a href="#editor">写第一篇攻略</a></p>'
    :'<p class="blank">'+(query||scene||model?'没有匹配的攻略。':'这个分类暂时没有收录攻略。')+' <a href="#guides" id="showAll">查看全部职业</a></p>'+other));
  if($('#showAll'))$('#showAll').onclick=()=>{query=scene=model='';navigateFilter('');};
  GuideMedia.hydrate($('#results'));
  const authors=[...new Map(all().filter(a=>a.uid&&insights.norm(a.by+'UID'+a.uid).includes(insights.norm(query))).map(a=>[a.uid,a])).values()];
  const relevant=[...new Set(hits.flatMap(insights.tags))].filter(t=>insights.norm(t).includes(insights.norm(query)));
  list.innerHTML=authors.slice(0,2).map(a=>'<a href="#author/'+a.uid+'">作者　'+esc(a.by)+' · UID '+a.uid+'　查看公开作品</a>').join('')+
   relevant.slice(0,3).map(t=>'<button data-token="'+esc(t)+'">标签　'+esc(t)+'</button>').join('')+
   hits.slice(0,4).map(a=>'<a href="#post/'+a.id+'">攻略　'+esc(a.title)+'</a>').join('');
  list.hidden=!suggest||!query.trim()||!list.children.length;
  if(suggest){
   clearTimeout(searchTimer);
   if(!query.trim())lastQuery='';
   if(query.trim()&&lastQuery!==query)searchTimer=setTimeout(()=>{lastQuery=query;track('search','guides');if(!hits.length)track('empty','guides');},350);
  }
 }
 list.onclick=e=>{
  track('suggest');
  if(e.target.dataset.token){box.value=query=e.target.dataset.token;result();}
 };
 $('.lookup').onfocusout=e=>{if(!$('.lookup')?.contains(e.relatedTarget))list.hidden=true;};
 $('.lookup').onkeydown=e=>{
  if(e.key==='Escape'){list.hidden=true;return;}
  if(list.hidden)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();const els=[box,...list.children],dir=e.key==='ArrowDown'?1:-1;
   els[(els.indexOf(e.target)+dir+els.length)%els.length].focus();
  }
  if(e.key==='Enter'&&e.target===box)list.hidden=true;
 };
 $('#cls').onchange=e=>{track('job');navigateFilter(e.target.value);};
 $('#spec').onchange=e=>{
  const s=e.target.value;
  if(!cls&&s){const [c,name]=s.split(' · ');navigateFilter(c,name);}else navigateFilter(cls,s);
 };
 $('#scene').onchange=e=>{scene=e.target.value;track('filter');result();};
 $('#model').onchange=e=>{model=e.target.value;track('filter');result();};
 $('#global').onclick=()=>{globalQ=query;};
 box.oninput=()=>{query=box.value;result(true);};
 box.onfocus=()=>result(true);
 $('#clear').onclick=()=>{query=scene=model='';navigateFilter('');};
 result();
}
const format=(text,rich)=>GuideEquipment.markup(text,esc,rich);
function declarationIssue(a){
 if(a.origin==='original')return '';
 if(a.origin!=='reprint')return '请选择原创或已获授权转载。';
 if(!a.credit?.trim())return '转载稿请填写原作者。';
 if(!GuideEquipment.link(a.source))return '请提供原文的完整 http 或 https 链接。';
 return '';
}
function rights(a){
 const url=GuideEquipment.link(a.source);
 const by=a.origin==='original'?'原创':a.origin==='reprint'?'授权转载 · 原作者 '+esc(a.credit||'待补充')+
  (url?'　<a target="_blank" rel="noopener noreferrer nofollow" href="'+esc(url)+'">查看原文 ↗</a>':' · 待补原文'):
  a.origin?'待补充声明':'';
 const flags=[by,a.ai?'AI 辅助创作':'',a.sponsor?'含商业合作':''].filter(Boolean);
 return flags.length?'<p class="rights">'+flags.map(t=>'<span>'+t+'</span>').join('')+'</p>':'';
}
function mine(){
 const buttons=[['saved','收藏夹'],['likes','我的点赞'],['history','浏览历史']];
 const ids=tab==='saved'?Object.keys(db.saved).filter(k=>!folder||db.saved[k]===folder):db[tab];
 function record(k){
  const a=find(k);
  const label=tab==='saved'?'删除收藏':tab==='likes'?'取消点赞':'删除记录';
  const copy=a?row(a,tab==='saved'?db.saved[k]:''):'<span class="blank">攻略已下架</span>';
  return '<div class="record">'+copy+'<button class="remove-record" data-drop="'+esc(k)+'" aria-label="'+label+' '+esc(a?.title||'已下架攻略')+'">'+label+'</button></div>';
 }
 main.innerHTML=head('我的阅读','个人档案　/　阅读记录',link('guides','浏览职业攻略'))+
 '<section class="panel"><div class="toolbar reading-tabs">'+buttons.map(([t,n])=>'<button data-tab="'+t+'" aria-pressed="'+(tab===t)+'">'+n+'</button>').join('')+
 (tab==='saved'?'<select aria-label="筛选收藏夹" id="folders"><option value="">全部收藏夹</option>'+options(db.folders,folder)+'</select>'+(folder&&folder!==db.folders[0]?'<button id="deleteFolder">删除收藏夹</button>':''):'')+
 (tab==='history'&&ids.length?'<button class="plain" id="forget">清空历史</button>':'')+'</div><div id="undo-area" role="status"></div>'+
 (ids.map(record).join('')||'<p class="blank">这里还没有记录。<a href="#guides">去找一篇攻略</a></p>')+'</section>';
 GuideMedia.hydrate(main);
 main.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{tab=el.dataset.tab;mine();});
 main.querySelectorAll('[data-drop]').forEach(el=>el.onclick=run(el,async(e,turn)=>{
  const id=el.dataset.drop,op=tab==='saved'?'remove':tab==='likes'?'unlike':'forget',old=db.saved[id];
  if(!await personal(op,{id},op==='forget'?'history':op,turn))return;
  mine();
  $('#undo-area').innerHTML='<div class="line note">已移除记录。'+(op!=='forget'&&find(id)?'<button id="undo">撤销</button>':'')+'</div>';
  const undo=$('#undo');
  if(undo)undo.onclick=run(undo,async()=>{
   if(await personal(old&&op==='remove'?'move':'like',{id,folder:old},op==='remove'?'save':'like',turn))mine();
  });
 }));
 if($('#folders'))$('#folders').onchange=e=>{folder=e.target.value;mine();};
 if($('#deleteFolder'))$('#deleteFolder').onclick=run($('#deleteFolder'),async(e,turn)=>{
  if(!confirm('删除「'+folder+'」？其中的 '+ids.length+' 篇攻略会移入默认收藏夹。'))return;
  if(await personal('folder',{folder},'folder',turn)){folder='';mine();}
 });
 if($('#forget'))$('#forget').onclick=run($('#forget'),async(e,turn)=>{
  if(confirm('清空浏览历史？收藏和点赞会保留。')&&await personal('clear',{},'history',turn))mine();
 });
}
function restoreReading(article,turn){
 const route=location.hash;
 const refLink=/^#post\/[a-f0-9-]{36}\/ref\/([A-Za-z0-9_-]{1,64})\/([1-9]\d{0,9})$/.exec(route);
 const saved=history.state;
 const isCurrent=()=>turn===serial&&location.hash===route;
 window.addEventListener('pagehide',()=>{
  if(isCurrent())history.replaceState({...history.state,guideY:scrollY,guideVersion:article.versionId},'');
 },{signal:binding.signal});
 requestAnimationFrame(()=>{
  if(!isCurrent())return;
  // Back/forward takes precedence over the initial citation, including y=0.
  if(saved?.guideVersion===article.versionId&&Number.isFinite(saved?.guideY)){
   window.scrollTo(0,saved.guideY);return;
  }
  if(!refLink)return;
  const [,key,version]=refLink;
  if(version!==article.versionId)return tip('攻略已更新，已打开最新公开版。');
  const ref=article.references?.find(r=>r.key===key);
  const anchor=main.querySelector('.post .bodytext span[data-ref="'+key+'"]');
  if(!ref||!anchor||anchor.textContent!==ref.text||anchor.closest('[data-block]')?.dataset.block!==ref.blockId)return;
  anchor.classList.add('wt-cited');
  anchor.scrollIntoView({block:'center'});
 });
}
const shareButton='<button type="button" data-article-share aria-haspopup="dialog"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/></svg>分享</button>';
function shareTrack(action){
 try{window.WBTrack?.event('article_share_'+action,{});}catch{}
}
function bindShare(a,turn){
 let busy=false;
 $('.post').addEventListener('click',async e=>{
  if(busy||!e.target.closest('[data-article-share]'))return;
  busy=true;
  const buttons=main.querySelectorAll('[data-article-share]');
  buttons.forEach(b=>b.setAttribute('aria-disabled','true'));
  try{
   // The article may have expired or been withdrawn while the reader was on this page.
   const {article}=await read('post',{id:a.id});
   if(turn!==serial)return;
   if(!article||article.id!==a.id||article.versionId!==a.versionId){
    tip('攻略已变更，请核对最新内容后再分享。');
    return render();
   }
   const data=window.guideShareData(article,$('meta[name="guide-origin"]')?.content);
   const art=$('meta[name="guide-art"]')&&specs.some(s=>s.no===article.specId)?'/guides/art/'+article.specId+'.webp':'';
   await window.WBArticleShare.open({...data,url:data.url+'?from=share',art,track:shareTrack});
  }catch(error){
   if(turn!==serial)return;
   shareTrack('error');
   if(error.status===404)return render();
   tip('暂时无法分享，请稍后重试。');
  }finally{
   busy=false;
   buttons.forEach(b=>b.removeAttribute('aria-disabled'));
  }
 });
}
let received=false;
function receiveShare(article){
 if(received||publicId!==article.id||new URLSearchParams(location.search).get('from')!=='share')return;
 received=true;
 try{window.WBTrack?.event('article_share_receive',{});}catch{}
}
function post({article:a,comments}){
 const postId=id,turn=serial;
 const recommendations=()=>all().filter(b=>b.id!==postId).slice(0,2).map(b=>'<a class="action" href="#post/'+b.id+'">'+esc(b.title)+'</a>').join('');
 const back=from==='search'?link('search','返回搜索'):from==='author'?link('author/'+a.uid,'返回作者页'):from==='mine'?link('mine','返回我的阅读'):link(guideRoute.slice(1)||'guides','返回专区');
 main.innerHTML='<div class="crumb">'+back+'</div><div class="layout"><article class="post panel">'+meta(a)+'<h1>'+esc(a.title)+'</h1><div class="line muted"><span>'+date(a.publishedAt)+' 更新</span>'+shareButton+'</div><div id="metrics"></div>'+rights(a)+format(a.text,a.rich)+
 '<div class="actions" id="actions"></div><div id="picker"></div><section class="comments"><h2>讨论</h2><div id="thread"></div><form id="say"><textarea maxlength="1000" aria-label="评论" required placeholder="写下你的打法或疑问"></textarea><div class="line"><small>请围绕攻略内容友好交流</small><button class="primary">发表评论</button></div></form></section></article>'+
 '<aside class="panel side"><h2>'+(a.origin==='reprint'?'发布者':'关于作者')+'</h2>'+(a.uid?'<a class="action" href="#author/'+a.uid+'">'+esc(a.by)+' · UID '+a.uid+'</a>':esc(a.by))+'<p class="muted">'+(a.origin==='reprint'?'本篇为授权转载，原作署名见文章开头。':'作者声明为原创。')+'</p><h2>继续阅读</h2><div id="more-guides">'+recommendations()+'</div><a class="action" href="#guides">全部攻略</a></aside></div>';
 bindTip(a.references);
 bindShare(a,turn);
 restoreReading(a,turn);
 document.title=a.title+' · 职业攻略';
 async function refresh(){
  const data=await read('post',{id:postId});
  if(turn!==serial)return;
  if(a.versionId!==data.article.versionId)return render();
  a.base=data.article.base;comments=data.comments;
  $('#metrics').innerHTML=numbers(a);thread();
 }
 async function change(op,input,event){
  if(!client.actor)return login();
  if(!await personal(op,{id:postId,...input},event,turn))return;
  tab='saved';folder='';$('#picker').replaceChildren();actions();await refresh();
 }
 function actions(){
  const liked=db.likes.includes(id),fav=db.saved[id];
  $('#actions').innerHTML='<button id="like" aria-pressed="'+liked+'">'+(liked?'♥ 已赞':'♡ 点赞')+'</button><button id="save" aria-pressed="'+!!fav+'">'+(fav?'★ 已收藏 · '+esc(fav):'☆ 收藏')+'</button><a class="action" href="#mine">我的阅读</a>'+shareButton;
  normalizeLinks($('#actions'));
  $('#like').onclick=run($('#like'),()=>change(liked?'unlike':'like'));
  $('#save').onclick=()=>{
   if(!client.actor)return login();
   const picker=$('#picker');
   if(picker.innerHTML){picker.innerHTML='';return;}
   picker.innerHTML='<form class="tools" id="add"><select aria-label="选择收藏夹">'+options(db.folders,fav)+'</select><input maxlength="18" placeholder="或新建收藏夹" aria-label="新建收藏夹"><button class="primary">确定收藏</button>'+(fav?'<button type="button" id="remove">取消收藏</button>':'')+'</form>';
   $('#add').onsubmit=run($('#add button'),()=>change('move',{folder:$('#add input').value.trim()||$('#add select').value},'save'));
   if(fav)$('#remove').onclick=run($('#remove'),()=>change('remove'));
  };
 }
 function thread(){
  $('#thread').innerHTML=comments.map(c=>'<div class="line"><p><small>'+esc(c.by)+' · '+date(c.time)+'</small><br>'+esc(c.text)+'</p>'+(c.canRemove?'<button data-del="'+c.id+'">删除</button>':'')+'</div>').join('')+
   (comments.length<a.base[3]?'<button id="more">更多评论</button>':'');
  const more=$('#more');
  if(more)more.onclick=run(more,async()=>{
   const next=await read('post',{id:postId,offset:comments.length});
   if(turn===serial){comments.push(...next.comments);a.base=next.article.base;thread();}
  });
  $('#thread').querySelectorAll('[data-del]').forEach(b=>b.onclick=run(b,async()=>{
   if(confirm('删除这条评论？')){await cloudCrud('uncomment',{id:postId,commentId:b.dataset.del});await refresh();}
  }));
 }
 $('#say').onsubmit=run($('#say button'),async()=>{
  if(!client.actor)return login();
  const field=$('#say textarea'),text=field.value;
  await cloudCrud('comment',{id:postId,commentId:crypto.randomUUID(),text});
  if(text===field.value)field.value='';
  await refresh();
 });
 // Opening an article must not depend on other articles or the reader's account.
 async function loadReadingState(){
  const state=$('#reading-state');
  state.textContent='正在读取点赞和收藏…';
  try{
   const me=await read('mine');
   if(turn!==serial)return;
   db={...empty(),...me};
   $('a.admin').hidden=!db.admin;
   actions();
  }catch{
   if(turn!==serial)return;
   state.innerHTML='<button type="button">重新读取点赞和收藏</button>';
   state.firstChild.onclick=loadReadingState;
  }
 }
 $('#metrics').innerHTML=numbers(a);thread();
 if(publicId&&client.actor){
  $('#actions').innerHTML='<span class="muted" id="reading-state" role="status"></span>'+shareButton;
  loadReadingState();
 }else actions();
 if(publicId){
  catalog().then(rows=>{
   if(turn!==serial)return;
   posts=rows;catalogPending=false;
   const more=$('#more-guides');
   more.innerHTML=recommendations();normalizeLinks(more);
   const body=main.querySelector('.post .bodytext');
   if(body?.querySelector('[data-waiting-guide]')){
    GuideLinks.decorate(body);GuideMedia.hydrate(body);
   }
  }).catch(()=>{ /* Keep the generic article links and the link back to the guide list. */ });
 }
 let visitor=crypto.randomUUID();
 try{visitor=localStorage.getItem('wb.guides.visitor')||visitor;localStorage.setItem('wb.guides.visitor',visitor);}catch{}
 cloudCrud('view',{id,visitor},'read').then(({recorded})=>{
  if(turn===serial&&recorded){a.base[0]++;$('#metrics').innerHTML=numbers(a);}
 }).catch(e=>{if(turn===serial)tip(e.message);});
}
const labels={draft:'草稿',pending:'待审阅',approved:'待发布',live:'已发布',returned:'已退回',withdrawn:'已撤回'};
function controls(record,review){
 const {id,state,hasPublic,local}=record;
 const button=(key,name)=>'<button data-do="'+key+'">'+name+'</button>';
 const anchor=(to,name)=>'<a class="action" href="#'+to+'/'+esc(id)+'">'+name+'</a>';
 if(local&&!review)return '<div class="tools">'+anchor('editor','恢复本机稿')+button('discardLocal','删除本机备份')+'</div>';
 return '<div class="tools">'+(review?anchor('inspect','查看稿件'):
 (['draft','returned'].includes(state)?anchor('editor','继续编辑'):
 button('revise',['pending','approved'].includes(state)?'撤回送审并编辑':'修订')))+
 (hasPublic?(record.expired?'':anchor('post','查看公开版'))+button('withdraw',record.expired?'移除过期版本':'撤下公开版'):'')+
 (!review&&!hasPublic&&['draft','returned'].includes(state)?button('delete','删除云端草稿'):'')+'</div>';
}
function bindActions(list,review){
 main.querySelectorAll('[data-do]').forEach(b=>b.onclick=run(b,async(e,turn)=>{
  const item=list.find(v=>v.id===b.closest('[data-record]').dataset.record);
  const {id,revision}=item,op=b.dataset.do;
  if(op==='withdraw'&&!confirm('立即撤下公开版本和关联词条？'))return;
  if(op==='discardLocal'){
   if(!item.local||review||!confirm('只删除本机备份《'+(item.title||'未命名攻略')+'》？未同步的修改会丢失，云端稿件不受影响。'))return;
   if(recovery.get(id)?.updated!==item.updated)throw Error('本机备份已变化，请刷新草稿箱后再操作。');
   recovery.clear(id);
   if(recovery.get(id))throw Error('本机备份删除失败，请重试。');
   track('discardLocal');
   return render();
  }
  if(op==='delete'&&(item.local||!revision||!confirm('删除云端草稿《'+(item.title||'未命名攻略')+'》？')))return;
  if(op==='revise'&&['pending','approved'].includes(item.state)&&!confirm('撤回本次送审？修改后需要重新提交。'))return;
  await cloudCrud(op,{id,revision,review},op==='delete'?'discard':op);
  if(turn!==serial)return;
  if(op==='revise')location.hash='editor/'+id;
  else await render();
 }));
}
function workspace(rows,review=false){
 if(!review){
  for(const cached of recovery.list()){
   // Never pair a local title with a newer server revision or its destructive actions.
   const index=rows.findIndex(r=>r.id===cached.id);
   const backup={...cached,local:true,state:'draft',title:cached.doc.title};
   if(index<0)rows.unshift(backup);
   else{
    const cloud=rows[index];
    backup.note='云端第 '+cloud.revision+' 版《'+(cloud.title||'未命名攻略')+'》 · '+labels[cloud.state]+'。恢复或删除本机备份后可操作云端稿件。';
    rows[index]=backup;
   }
  }
 }else rows.sort((a,b)=>Number(!['pending','approved'].includes(a.state))-Number(!['pending','approved'].includes(b.state)));
 main.innerHTML=head(review?'审阅池':'草稿箱',review?'内容管理　/　人工审阅':'创作中心　/　我的稿件',review?link('guides','返回专区'):'<a class="action primary" href="#editor">＋ 写攻略</a>')+
 '<section class="panel works">'+(rows.map(r=>'<section class="work" data-record="'+esc(r.id)+'"><div class="line"><div><small>'+(r.expired&&r.state==='live'?'授权已到期':labels[r.state])+(r.hasPublic&&r.state!=='live'?(r.expired?' · 上一版授权到期':' · 上一版公开中'):'')+(r.local?' · 有本机备份':'')+'</small><h2>'+esc(r.title||'未命名攻略')+'</h2><span class="muted">'+(review?esc(r.by)+' · ':'')+date(r.updated)+'</span></div>'+controls(r,review)+'</div>'+(r.note?'<p class="note">'+esc(r.note)+'</p>':'')+'</section>').join('')||'<p class="blank">'+(review?'暂无送审稿件':'还没有草稿。写下第一段后，草稿会自动保存在这里。')+'</p>')+'</section>';
 bindActions(rows,review);
}
function inspect(item){
 const a={...item.doc,by:item.by},pending=item.state==='pending',approved=item.state==='approved';
 main.innerHTML=head('审阅攻略','审阅池　/　'+(item.expired&&item.state==='live'?'授权已到期':labels[item.state]),link('review','返回审阅池'))+
 '<div class="layout inspection"><article class="panel post">'+meta(a)+'<h1>'+esc(a.title)+'</h1>'+rights(a)+'<h2>列表预览</h2>'+row(a,'',true)+'<h2>正文</h2>'+format(a.text,a.rich)+'</article>'+
 '<aside class="panel side" data-record="'+item.id+'"><h2>审核记录</h2><p class="muted">第 '+item.revision+' 版 · '+date(item.updated)+'</p>'+
 (item.note?'<p class="note">'+esc(item.note)+'</p>':'')+
 (pending?['署名、原文和授权有效','职业、专精及引用准确','正文、外链和配图合规'].map(t=>'<label><input type="checkbox"> '+t+'</label>').join('')+
 '<details class="credit-ledger"><summary>作者与作品编号（仅审阅可见）</summary><small>按授权表填写，重新送审请复核。</small>'+
 [['creatorId','创作者编号'],['workId','作品编号'],['ngaId','NGA ID'],['biliId','B 站 UID']].map(([key,label])=>'<label>'+label+'<input data-credit="'+key+'" maxlength="80" value="'+esc(item.attribution?.[key]||'')+'"></label>').join('')+'</details>'+
 '<label>授权凭据索引'+(a.origin==='reprint'?'（必填）':'')+'<input id="proof" maxlength="160" placeholder="可追溯的内部编号"></label><label>授权截止时间（选填）<input id="expiry" type="datetime-local"></label><button id="approve" class="primary">审核通过</button>':
 (Object.keys(item.attribution||{}).length?'<details><summary>作者与作品编号</summary>'+[['creatorId','创作者编号'],['workId','作品编号'],['ngaId','NGA ID'],['biliId','B 站 UID']].filter(([k])=>item.attribution[k]).map(([k,v])=>'<p>'+v+'　'+esc(item.attribution[k])+'</p>').join('')+'</details>':'')+
 (item.evidence?'<p>凭据索引　'+esc(item.evidence)+'</p>':'')+(item.expiry?'<p>授权截至 '+date(item.expiry)+'</p>':'')+(approved?'<button class="primary" id="publish">发布攻略</button>':''))+
 (pending||approved?'<label>退回意见<textarea id="note" maxlength="600" rows="4"></textarea></label><button id="return">退回补充</button>':'')+
 (item.hasPublic?'<button data-do="withdraw">撤下公开版</button>':'')+'</aside></div>';
 bindTip(a.references,'guide_review');bindActions([item],true);
 for(const action of ['return','approve','publish']){
  const b=$('#'+action);if(!b)continue;
  b.onclick=run(b,async(e,turn)=>{
   const input={id:item.id,revision:item.revision,review:true};
   if(action==='return')input.note=$('#note').value;
   if(action==='approve'){
    input.checks=Array.from(main.querySelectorAll('aside input[type=checkbox]'),el=>el.checked);
    input.attribution=Object.fromEntries(Array.from(main.querySelectorAll('[data-credit]'),n=>[n.dataset.credit,n.value]));
    input.evidence=$('#proof').value.trim();
    input.expiry=$('#expiry').value?new Date($('#expiry').value).toISOString():null;
   }
   if(action==='publish'&&!confirm('确认将此审核版本公开到职业攻略？'))return;
   await cloudCrud(action,input,action==='return'?'reject':action);
   if(turn!==serial)return;
   if(action==='approve')await render();else location.hash='review';
  });
 }
}
async function getWork(key){
 const cached=recovery.get(key);
 let row;
 if(cached&&!cached.revision)return cached;
 try{row=await read('work',{id:key});}
 catch(e){
  if(cached&&[403,404].includes(e.status))return {...cached,conflict:true,unavailable:true};
  if(cached&&(!e.status||e.status>=500))return cached;
  throw e;
 }
 if(cached)return {...cached,conflict:cached.revision!==row.revision&&!(row.state==='draft'&&row.revision===cached.revision+1)};
 if(!['draft','returned'].includes(row.state))throw Error('请先在草稿箱撤回送审或开始修订。');
 return row;
}
function editor(record){
 closeEditor=GuideCompose({record,rights,declarationIssue,classes,variants,main,format,bindTip,row,esc,options,tip,brief,head});
}
async function catalog(){
 const rows=[];let batch;
 do{
  batch=(await read('catalog',{offset:rows.length})).rows;
  rows.push(...batch);
 }while(batch.length===100);
 return rows.map(a=>({...a,stamp:date(a.first)}));
}

async function render(){
 const turn=++serial;
 clearTimeout(searchTimer);closeEditor?.();closeEditor=null;
 binding?.abort();GuideEquipment.clear();GuideMedia.release();
 const prev=page;
 [page,id]=routeHash().slice(1).split('/');
 if(!['guides','post','mine','editor','drafts','search','author','review','inspect'].includes(page))page='guides';
 if(page==='post'&&prev!=='post')from=prev;
 document.body.classList.toggle('writing',page==='editor');
 const reading=publicId&&$('#public-reading');
 if(!reading)document.title='职业攻略 · 魔兽管家';
 const current=({inspect:'review',post:'guides',search:'guides',author:'guides'})[page]||page;
 document.querySelectorAll('header a').forEach(a=>{
  if(a.hash==='#'+current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 });
 $('a.admin').hidden=true;$('#login').hidden=!!client.actor;
 if(!reading)main.innerHTML='<p role="status" class="muted">正在读取…</p>';
 try{
  if(lastView!==page+'/'+(id||'')){
   lastView=page+'/'+(id||'');
   window.WBTrack?.pageView?.('index:guides');
  }
  if(!client.actor&&['mine','editor','drafts','review','inspect'].includes(page)){
   main.innerHTML=head('登录后继续','职业攻略',link('guides','返回专区'))+'<section class="panel"><p>请使用魔兽管家账号登录，继续创作或查看个人记录。</p><button class="primary" id="continue">登录魔兽管家</button></section>';
   $('#continue').onclick=login;return;
  }
  const writing=page==='editor'||page==='drafts';
  catalogPending=!!publicId;
  const [me,rows]=publicId?[null,[]]:await Promise.all([client.actor?read('mine').catch(e=>{if(!writing)throw e;}):null,
   ['drafts','review'].includes(page)?[]:catalog().catch(e=>{if(!writing)throw e;return [];})]);
  if(turn!==serial)return;
  db={...empty(),...me};posts=rows;
  $('a.admin').hidden=!db.admin;
  if(page==='editor'){
   const record=id?await getWork(id):{id:crypto.randomUUID(),revision:0,doc:{title:'',deck:'',text:'',cls:'',spec:'',origin:''}};
   if(turn!==serial)return;
   if(!id)id=record.id;
   editor(record);track('composer');
  }else if(page==='review'||page==='drafts'){
   const review=page==='review';
   let list;
   try{list=(await read(review?'queue':'drafts')).rows;}
   catch(e){
    if(review||!recovery.list().length)throw e;
    list=[];tip('云端暂不可用，仅显示待同步的本机稿。');
   }
   if(turn!==serial)return;
   workspace(list,review);track(page);
  }else if(page==='inspect'||page==='post'){
   const review=page==='inspect';
   const data=await read(review?'inspect':'post',{id});
   if(turn!==serial)return;
   if(review)inspect(data);else {post(data);track('post');receiveShare(data.article);}
  }else{
   ({guides,mine,search,author})[page]();
   if(page==='mine')track('reading');
  }
  GuideMedia.hydrate(main);
  if(!reading)window.scrollTo(0,0);
 }catch(e){
  if(turn!==serial)return;
  if(reading?.isConnected&&(!e.status||e.status>=500)){
   if(!$('#retry'))reading.insertAdjacentHTML('beforeend','<button id="retry" type="button">重新加载插图与互动</button>');
   $('#retry').onclick=render;
   return;
  }
  main.innerHTML=head('暂时无法打开','职业攻略',link('guides','返回专区'))+'<section class="panel"><p>'+esc(e.message)+'</p><button id="retry">重新读取</button> <a class="action" href="#drafts">草稿箱</a></section>';
  $('#retry').onclick=render;
 }finally{
  if(turn===serial)normalizeLinks(main);
 }
}
document.addEventListener('error',e=>{
 const el=e.target;
 if(el.tagName!=='IMG'||!el.src.includes('/guides/art/'))return;
 const spec=specs.find(v=>el.src.endsWith('/'+v.no+'.webp'));
 if(spec)el.src='/'+IconMap.specIcon(spec.cls,spec.spec);
},true);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if(navigator.serviceWorker)navigator.serviceWorker.register('/guides/offline.js',{scope:'/guides/'}).catch(()=>{});
async function reconnect(){
 if(!client.actor||page==='editor')return;
 for(const r of recovery.list()){
  if(page==='editor')break;
  try{await client.flush(r);}catch{ /* Keep mismatches visible in the draft list for the owner. */ }
 }
 if(page==='drafts')render();
}
client.init().then(()=>{
 window.addEventListener('hashchange',render);
 window.addEventListener('online',reconnect);
 render();
});
})();
