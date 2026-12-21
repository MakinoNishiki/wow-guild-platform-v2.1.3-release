// Load after iconMap.js and wbRaidSpecs.js. This entry never asks for a user session.
(() => {
 'use strict';
 const host=document.getElementById('wbHomeGuides');
 if(!host||host.shadowRoot)return;
 const compact=host.dataset.view==='compact';
 const scope=host.attachShadow({mode:'open'});
 const root=document.createElement('div');
 const css=document.createElement('link');css.rel='stylesheet';css.href=compact?'/guides/home-guide.css?v=20261222.5':'/guides/browse.css?v=20261222.5';
 scope.append(css,root);
 function fallback(failed=false){
  if(compact){root.innerHTML=failed?'<p>暂时无法读取最新攻略，请稍后再试。</p>':'<p>正在读取最新攻略…</p>';return;}
  root.innerHTML='<section class="guide-module"><div class="guide-title"><h2>职业攻略</h2><div class="entry-links"><a href="/guides/">全部攻略</a><a href="/guides/#editor">写攻略</a></div></div></section>';
 }
 fallback();
 async function init(){
  if(!window.GuideFeed)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='/guides/feed.js?v=20261222.5';script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
  let rows=[];
  const feed=GuideFeed({all:()=>rows,portal:true,artRoot:host.dataset.artRoot==='/guides/art/'?host.dataset.artRoot:''});
  async function refresh(){
   try{
    const list=[];let batch;
    do{
     const res=await fetch('/api/guides/catalog?offset='+list.length,{credentials:'omit',cache:'no-store'});
     if(!res.ok)throw Error();
     batch=(await res.json()).rows;list.push(...batch);
    }while(!compact && batch.length===100);
    rows=list.map(a=>({...a,stamp:new Date(a.first).toLocaleDateString('zh-CN')}));
    if(compact)feed.compactHome(root);else feed.homeModule(root);
   }catch{fallback(true);}
  }
  scope.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true;},true);
  await refresh();window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
 }
 init().catch(()=>fallback(true));
})();
