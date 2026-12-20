'use strict';
window.GuideFeed=({all,portal=false,artRoot='',track=()=>{},filter=()=>({}),select=()=>{},currentPage=()=>''})=>{
const esc = v => String(v).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const guidePath=portal?'/guides/':'';
const groups=[[71,72,73],[65,66,70],[253,254,255],[259,260,261],[256,257,258],[250,251,252],[262,263,264],[62,63,64],[265,266,267],[268,269,270],[102,103,104,105],[577,581,1480],[1467,1468,1473]];
const specs=groups.flat().map(n=>{
 const [cls,spec]=WBRaidSpecs.byId(n).name.split('·');
 return {cls,spec,no:n,art:artRoot?artRoot+n+'.webp':'/'+IconMap.specIcon(cls,spec)};
});
const classes=[...new Set(specs.map(x=>x.cls))];
const variants=c=>specs.filter(x=>x.cls===c);
const specFor=a=>specs.find(x=>x.no===a.specId)||specs.find(x=>x.cls===a.cls&&x.spec===a.spec)||specs[0];
const options=(list,selected)=>list.map(s=>'<option '+(s===selected?'selected':'')+'>'+esc(s)+'</option>').join('');

const brief=a=>a.deck?.trim()||a.lead||(a.text||'').split(/\r?\n/).find(x=>x.trim()&&!/^(###? |\/)/.test(x))?.replace(/\*\*|^[-\u003e] /g,'').slice(0,90)||'';
const icon=a=>a.cls&&a.spec?'<img alt="" src="/'+IconMap.specIcon(a.cls,a.spec)+'">':'';
const labels=a=>(a.tags||[]).map(t=>'<span class="tag">'+esc(t)+'</span>').join('');
const meta=a=>'<div class="who">'+icon(a)+'<b style="color:'+IconMap.classColor(a.cls)+'">'+esc(a.spec)+' · '+esc(a.cls)+'</b>'+labels(a)+'<span>'+(a.origin==='reprint'?'发布者 ':'作者 ')+esc(a.by)+'</span></div>';

function numbers(a){
 const [views,likes,saved,comments]=a.base||[0,0,0,0];
 return '<span class="numbers">'+['浏览','点赞','收藏','评论'].map((name,i)=>'<span>'+name+' '+Number([views,likes,saved,comments][i])+'</span>').join('')+'</span>';
}
function cover(a,place){
 const art=specFor(a);
 const custom=/^photo-[0-9a-f-]{36}$/.test(a.cover);
 const position=Number(a.crop?.[place]??(custom?50:100));
 const vertical=Number(a.crop?.[place+'Y']??50);
 if(!custom&&!a.cls)return '<span class="cover blank-cover">待选专精</span>';
 const src=custom&&portal?'src="/api/guides/media?id='+a.cover+'"':custom?'data-photo="'+a.cover+'"':'src="'+art.art+'"';
 const frame=a.frames?.[place];
 if(frame&&[frame.x,frame.y,frame.w,frame.h].every(Number.isFinite)&&frame.w>0&&frame.h>0){
  const {x,y,w,h}=frame;
  return '<span class="cover clipped"><img alt="" '+src+' style="width:'+100/w+'%;height:'+100/h+'%;left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%"></span>';
 }
 return '<img class="cover" alt="" style="object-position:'+position+'% '+vertical+'%" '+src+'>';
}
function row(a,extra='',preview=false,place=portal?'home':currentPage()==='mine'?'mine':'guides'){
 const tag=preview?'div':'a';
 return '<'+tag+' class="entry place-'+place+'"'+(preview?'':' href="'+guidePath+'#post/'+a.id+'"')+'>'+
 '<span class="copy"><span class="byline">'+icon(a)+'<b>'+esc(a.origin==='reprint'&&a.credit?a.credit+' · 授权转载':a.by)+'</b><span>'+esc(a.stamp||'待发布')+'</span><span>'+esc([a.cls,a.spec].filter(Boolean).join(' · '))+'</span>'+labels(a)+(a.video?'<span class="video-mark">▷ 视频</span>':'')+'</span>'+
 '<strong>'+esc(a.title||'未命名攻略')+'</strong><span class="deck">'+esc(brief(a))+'</span>'+numbers(a)+(extra?'<span class="folder-tag">'+esc(extra)+'</span>':'')+
 '</span>'+cover(a,place)+'</'+tag+'>';
}

function selector(host){
 host.innerHTML='<div class="choice">职业与专精</div><div class="columns" role="group" aria-label="选择职业"></div>';
 const area=host.querySelector('.columns');
 const narrow=matchMedia('(max-width:740px)');
 area.innerHTML=classes.map(c=>'<div class="column" style="--class:'+IconMap.classColor(c)+'"><button data-class="'+c+'" aria-expanded="false"><img class="portrait" src="'+variants(c)[0].art+'" alt=""><img class="tiny" alt="" src="/'+IconMap.classIcon(c)+'"><span>'+c+'</span></button><div class="spec-strip" role="group" hidden></div></div>').join('');
 let opened=null;
 function close(){
  if(!opened)return;
  opened.classList.remove('expanded');opened.firstChild.setAttribute('aria-expanded','false');
  opened.lastChild.hidden=true;opened=null;
 }
 for(const col of area.children){
  const b=col.firstChild;
  const expand=()=>{
   if(opened===col)return;
   close();opened=col;
   col.classList.add('expanded');b.setAttribute('aria-expanded','true');col.lastChild.hidden=false;panels(col.lastChild,b.dataset.class);
  };
  col.onpointerenter=e=>{if(e.pointerType!=='touch'&&!narrow.matches)expand();};
  b.onfocus=()=>{if(b.matches(':focus-visible'))expand();};
  b.onclick=()=>{expand();track('job');};
 }
 area.onpointerleave=e=>{if(e.pointerType!=='touch'&&!narrow.matches&&!area.querySelector(':focus-visible'))close();};
 area.onfocusout=e=>{if(!area.contains(e.relatedTarget))close();};
 area.onkeydown=e=>{if(e.key==='Escape'&&opened){opened.firstChild.focus();close();}};
}
function panels(strip,activeClass){
  const list=variants(activeClass),n=list.length;
  strip.setAttribute('aria-label',activeClass+'专精');
  strip.innerHTML=list.map((s,i)=>{
   const count=all().filter(a=>specFor(a).no===s.no).length;
   const selected=filter().cls===s.cls&&filter().spec===s.spec;
   return '<a class="spec-card" style="--n:'+n+';--i:'+i+';--start:'+(i*100/n)+'%;--cut:'+(100-100/n)+'%" href="'+guidePath+'#guides/'+s.no+'" data-spec="'+s.no+'" '+(selected?'aria-current="page"':'')+' aria-label="'+s.cls+' · '+s.spec+'，'+count+' 篇攻略">'+
   '<span class="slice"><span class="pane"><img class="art" src="'+s.art+'" alt=""><span class="spec-bg"></span>'+
   '<span class="caption">'+icon(s)+'<span><b>'+s.spec+'</b><small>'+(count?count+' 篇攻略':'待收录')+'</small></span></span>'+
   '</span></span></a>';
  }).join('');
  const slices=Array.from(strip.children);
  let current=-1;
  function spread(k){
   if(current===k)return;
   current=k;
   const small=n===4?16:19;
   let start=0;
   slices.forEach((slice,i)=>{
    const w=k<0?100/n:(i===k?100-small*(n-1):small);
    slice.style.setProperty('--start',start+'%');
    slice.style.setProperty('--cut',(100-w)+'%');
    // Keep the expanded label and action inside the original pointer zone.
    slice.style.setProperty('--pad',(i===k?i*100/n-start:0)+'%');
    slice.classList.toggle('slim',k>=0&&i!==k);
    start+=w;
   });
  }
  slices.forEach((slice,i)=>{
   const a=slice;
   a.onpointerenter=e=>{if(e.pointerType!=='touch')spread(i);};
   a.onfocus=()=>{if(a.matches(':focus-visible'))spread(i);};
   a.onclick=()=>select(a.hash);
  });
  strip.onpointerleave=()=>spread(-1);
  strip.onfocusout=e=>{if(!strip.contains(e.relatedTarget))spread(-1);};
 }
function homeModule(host){
 host.innerHTML='<section class="guide-module"><div class="guide-title"><h2>职业攻略</h2><span>创作者专区</span><div class="entry-links"><a href="'+guidePath+'#search">搜索攻略</a><a href="'+guidePath+'#mine">我的阅读</a><a href="'+guidePath+'#editor">写攻略</a><a href="'+guidePath+'#guides">全部攻略</a></div></div>'+
 '<div class="chooser"></div><div class="latest"><b>最新发布</b><span>全部职业</span></div>'+
 '<div class="feed">'+all().slice(0,3).map(a=>row(a)).join('')+'</div></section>';
 selector(host.querySelector('.chooser'));
 if(!all().length)host.querySelector('.feed').textContent='暂无已发布攻略，欢迎写下你的第一篇攻略。';
}

// Homepage reads only approved projections, using the same crop as the editor.
function compactHome(host) {
 const rows=all().slice(0,3);
 host.innerHTML=rows.length?rows.map(a=>{
  const sign=a.origin==='reprint'&&a.credit?a.credit+' · 授权转载':a.by;
  return '<a class="entry" href="/guides/#post/'+esc(a.id)+'" title="'+esc(a.title+' · '+sign)+'">'+
   cover(a,'home')+'<span class="subject">'+icon(a)+esc(a.cls+' · '+a.spec)+
   (a.tags?.length?'<em>'+esc(a.tags[0])+'</em>':'')+'<small>'+esc(sign)+'</small></span>'+
   '<strong>'+esc(a.title)+'</strong></a>';
 }).join(''):'<p>还没有公开攻略。欢迎分享你的第一篇职业心得。</p>';
}
return {compactHome,specs,classes,variants,specFor,options,brief,meta,numbers,cover,row,selector,homeModule,esc};
};
