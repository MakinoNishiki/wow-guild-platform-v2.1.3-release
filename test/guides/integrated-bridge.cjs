'use strict';
// Loaded before the real track.js. Only the offline preview server injects this module.
function install(){
  if(location.hostname!=='127.0.0.1')return;
  const key='wb.guidePreview.role';
  const landing={author:'drafts',other:'mine',staff:'review',guest:'guides'};
  const role=Object.hasOwn(landing,sessionStorage.getItem(key))?sessionStorage.getItem(key):'author';
  const pending=new Set();
  const previous=window.__wbTrackTestSink;
  function switchRole(next){
    if(!Object.hasOwn(landing,next)||role===next)return;
    const [page,id]=location.hash.slice(1).split('/');
    const guide=location.pathname.startsWith('/guides/');
    const privatePage=(next!=='staff'&&['review','inspect'].includes(page))||
      (next==='guest'&&['editor','drafts','mine'].includes(page))||(page==='editor'&&id);
    if(guide&&page==='editor'&&!confirm('切换体验身份会离开编辑器。请先确认已保存稿件。继续切换吗？'))return;
    sessionStorage.setItem(key,next);
    if(guide&&privatePage)history.replaceState(null,'','/guides/#'+landing[next]);
    location.reload();
  }
  async function read(method){
    await Promise.allSettled([...pending]);
    const response=await fetch('/__preview/events',{method,cache:'no-store',mode:'same-origin',credentials:'omit'});
    if(!response.ok)throw Error('本机事件读取失败');
    return response.json();
  }
  window.WBGuidePreview=Object.freeze({role,switchRole,events:()=>read('GET'),clearEvents:()=>read('DELETE')});
  window.__wbTrackTestSink=payload=>{
    const {event,page}=payload;
    const task=fetch('/__preview/events',{method:'POST',body:JSON.stringify({event,page,role}),
      headers:{'Content-Type':'application/json'},mode:'same-origin',credentials:'omit',keepalive:true})
      .catch(()=>{}).finally(()=>pending.delete(task));
    pending.add(task);
    if(typeof previous==='function')previous(payload);
  };
  // The actual guide login route provides an encoded relative return path. Never use a real account.
  const params=new URLSearchParams(location.search),dest=params.get('returnTo');
  if(location.pathname==='/'&&params.get('auth')==='login'&&/^\/(?:guides\/(?:#.*)?|blue-news\/post\/[0-9a-f]{32}\/(?:#.*)?)$/.test(dest)){
    sessionStorage.setItem(key,'other');
    location.replace(dest);
  }
  addEventListener('pageshow',e=>{if(e.persisted&&sessionStorage.getItem(key)&&sessionStorage.getItem(key)!==role)location.reload();});
}
module.exports='('+install.toString()+')();';
