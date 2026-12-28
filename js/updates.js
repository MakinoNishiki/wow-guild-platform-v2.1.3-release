// REQ-245. Only the public API can decide that a scheduled release is live.
(() => {
  'use strict';
  // REQ-245. The 13 class images in the existing artwork index are aliases of
  // these defaults. Both HTTP validation and the player card use the same IDs.
  const artwork=[
    {key:'WARRIOR',     defaultId:73,   ids:[71,72,73]},
    {key:'PALADIN',     defaultId:65,   ids:[65,66,70]},
    {key:'HUNTER',      defaultId:255,  ids:[253,254,255]},
    {key:'ROGUE',       defaultId:259,  ids:[259,260,261]},
    {key:'PRIEST',      defaultId:256,  ids:[256,257,258]},
    {key:'DEATHKNIGHT', defaultId:250,  ids:[250,251,252]},
    {key:'SHAMAN',      defaultId:262,  ids:[262,263,264]},
    {key:'MAGE',        defaultId:62,   ids:[62,63,64]},
    {key:'WARLOCK',     defaultId:265,  ids:[265,266,267]},
    {key:'MONK',        defaultId:268,  ids:[268,269,270]},
    {key:'DRUID',       defaultId:102,  ids:[102,103,104,105]},
    {key:'DEMONHUNTER', defaultId:577,  ids:[577,581,1480]},
    {key:'EVOKER',      defaultId:1473, ids:[1467,1468,1473]}
  ];
  const hasArt=id=>artwork.some(group=>group.ids.includes(id));
  const artUrl=id=>'/guides/art/'+(hasArt(id)?id:71)+'.webp';
  if(typeof module==='object'&&module.exports){
    module.exports={artwork,hasArt,artUrl};
    return;
  }
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=ms=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric'}).format(ms);
  const levels={B:'更新',A:'本期重点',S:'紧急提醒'};
  const previewId=new URLSearchParams(location.search).get('noticePreview');
  const isPreview=/^[a-f0-9-]{36}$/.test(previewId||'');
  // The document uses <base href="/">. Preserve the tab-specific preview and local role on in-page links.
  function keepContext(scope){
    if(!isPreview&&!(location.hostname==='127.0.0.1'&&location.search.includes('role=')))return;
    scope.querySelectorAll('a[href^="#/"]').forEach(a=>a.href=location.pathname+location.search+a.hash);
  }
  keepContext(el('page-changelog'));
  keepContext(el('wbUpdateLink').parentElement);
  const storageKey='wb-updates-v1';
  const stamp=row=>row.id+'.'+row.revision;
  const actions=new Set([
    'update_home_b', 'update_home_a', 'update_home_s', 'update_home_open', 'update_home_close',
    'update_highlights', 'update_logs', 'update_read', 'update_related', 'update_cta',
    'update_past', 'update_version', 'update_filter', 'update_detail', 'update_retry',
    'update_admin_save', 'update_admin_publish', 'update_admin_withdraw', 'update_admin_schedule', 'update_admin_cancel',
    'update_admin_delete', 'update_admin_preview', 'update_admin_try', 'update_admin_error', 'update_admin_copy',
    'update_admin_search', 'update_admin_select', 'update_admin_open', 'update_admin_new', 'update_admin_art',
  ]);
  const track=key=>{
    const action='update_'+key;
    if(!isPreview&&actions.has(action))window.WBTrack?.event(action,{});
  };
  let page='',historyMode=false,rows=[],sequence=0,status='loading',lastPaint='',lastImpression='',cachedLogs;
  const hints={
    'req245-highlights':['logs'],'req245-home':['home'],'req245-focus':['logs'],'req245-admin':['logs'],
    'req238-9-pool':['loot','sets'],'bug188-season':['sets'],'req238-9-nav':['sets','loot'],
    'req200-cost-scope':['spell-100784'],'req200-cost':['spell-163201','spell-100784'],
    'req200-spell-range':['spell-100'],'req200-spell-header':['spell-109132','spell-6544'],
    'req200-spell-values':['spell-6544'],'req200-learn':['spell-109132'],
    'req250-library':['collection','terms'],'req251-home':['home']
  };
  function hintsFor(id){
    if(hints[id])return hints[id];
    for(const [re,target] of [[/^(req228|bug18[9]|bug19[012])-/,'collection'],[/^req238-/,'loot'],
        [/^req200-/,'terms'],[/^req178-/,'guide-list'],[/^req225-/,'blue-list'],[/^req244-/,'blue-list,guide-list']]){
      if(re.test(id))return target.split(',');
    }
    return [];
  }
  function logs(){
    if(!cachedLogs)cachedLogs=changelogData.filter(r=>r.id!=='req224-replay'&&r.id).map(({id,title,summary,version,date,typeLabel})=>
      ({id,title,summary,version,date,typeLabel,targets:hintsFor(id)})).sort((a,b)=>b.date.localeCompare(a.date));
    return cachedLogs;
  }
  function meta(row,preview){
    const versions=[...new Set(row.refs.map(id=>logs().find(r=>r.id===id)?.version).filter(Boolean))];
    return '<div class="wu-meta"><span class="wu-badge">'+levels[row.level]+'</span>'+
      (row.page?'<span>'+esc(row.page.tag)+'</span>':'')+'<span>'+(preview?'发布预览':date(row.at))+'</span>'+
      (versions.length?'<span>'+esc(versions.join(' · '))+'</span>':'')+'</div>';
  }
  function destination(row,preview,past=false){
    const p=row.page;
    if(!p||!/^\/(?![\\/])/.test(p.href)||p.href.includes('\\'))return '<small>'+(preview?'请先选择跳转页面':'相关页面暂不可用')+'</small>';
    return '<a class="wu-action" href="'+esc(p.href)+'" '+(preview?'target="_blank" rel="noopener"':'data-wu="'+(past?'past':'cta')+'"')+'>'+
      esc(p.label)+' <span aria-hidden="true">→</span></a>';
  }
  function card(row,{preview=false}={}){
    return '<article class="wu-card" style="--wu-art:url('+artUrl(row.art)+')"><div class="wu-copy">'+
      meta(row,preview)+'<h2>'+esc(row.title)+'</h2><p>'+esc(row.body)+'</p>'+destination(row,preview)+'</div></article>';
  }
  function related(row){
    const items=row.refs.map(id=>logs().find(r=>r.id===id)).filter(Boolean);
    if(!items.length)return '';
    return '<details class="wu-related"><summary>关联日志 · '+items.length+' 条</summary>'+items.map(x=>
      '<div><span>'+esc(x.version)+' · '+esc(x.typeLabel)+'</span><h4>'+esc(x.title)+'</h4><p>'+esc(x.summary)+'</p></div>').join('')+'</details>';
  }
  function preview(row){
    if(!row.page||!row.page.href||!levels[row.level])return false;
    let tab;
    try{
      const id=crypto.randomUUID();
      tab=window.open('about:blank','_blank');
      if(!tab)return false;
      tab.opener=null;
      tab.sessionStorage.setItem('wb-review-'+id,JSON.stringify({...row,at:Date.now()}));
      tab.location.replace('/?noticePreview='+id+'#/home');
      return true;
    }catch{tab?.close();return false;}
  }
  // Closing a banner does not count as reading it. Withdrawing a newer batch must not revive an old alert.
  let seen=new Map();
  function restore(value){
    try{seen=new Map(JSON.parse(value||'[]'))}catch{seen=new Map()}
  }
  function remember(key,action='read'){
    seen.set(key,action);
    if(!isPreview)try{localStorage.setItem(storageKey,JSON.stringify([...seen].slice(-250)))}catch{}
  }
  if(isPreview){
    try{
      const draft=JSON.parse(sessionStorage.getItem('wb-review-'+previewId));
      if(draft?.page&&levels[draft.level]&&Array.isArray(draft.refs))rows=[draft];
    }catch{}
    status=rows.length?'ready':'expired';
    const strip=document.createElement('div');
    strip.className='wu-review';
    strip.textContent=rows.length?'公告预览 · 仅本标签页可见':'预览已结束，请从公告管理重新打开';
    const exit=document.createElement('button');
    exit.textContent='退出预览';
    exit.onclick=()=>{window.close();location.replace('/#/home')};
    strip.append(exit);
    document.body.append(strip);
  }else{
    try{restore(localStorage.getItem(storageKey))}catch{}
  }
  // Only the newest batch leads, including when the previous batch is closed.
  function reminder(){
    const item=rows[0],show=item&&!seen.has(stamp(item));
    const badge=el('wbUpdateBadge');
    badge.hidden=!show;
    badge.className=show?'wb245-new'+(item.level==='S'?' urgent':''):'';
    badge.textContent=show?(item.level==='S'?'重要':'新'):'';
    el('wbUpdateLink').classList.toggle('wb245-unread',!!show);
    for(const level of ['A','S']){
      const urgent=level==='S';
      const slot=el(urgent?'wbUrgent':'wbFeature');
      if(!show||item.level!==level){
        slot.hidden=true;slot.className='';slot.replaceChildren();delete slot.dataset.row;
        continue;
      }
      if(slot.dataset.row===stamp(item))continue;
      const svg='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+
        (urgent?'M12 3 2 21h20L12 3zM12 10v4m0 3v.1':'M3 9h5l12-5v16L8 15H3zM8 9v6m-2 0 2 6h3l-2-6')+'"/></svg>';
      slot.innerHTML='<a href="#/updates" data-wu="home_open"><b>'+svg+(urgent?'紧急提醒':'管家更新')+'</b><span>'+esc(item.title)+'</span>'+
        (urgent?'<i>查看详情 →</i>':'<b aria-hidden="true">→</b>')+'</a><button type="button" aria-label="关闭本次提醒" data-wu="home_close">×</button>';
      keepContext(slot);
      slot.hidden=false;
      slot.dataset.row=stamp(item);
      slot.className=urgent?'wb245-urgent':'wb245-feature';
    }
    if(show&&page==='home'&&!document.hidden&&lastImpression!==stamp(item)){
      lastImpression=stamp(item);
      track('home_'+item.level.toLowerCase());
    }
  }
  function paint(){
    if(page==='changelog'&&!historyMode){
      const [top,...past]=rows;
      const signature=JSON.stringify([status,rows]);
      if(lastPaint!==signature){
        const node=el('wbUpdates');
        if(status==='error')node.innerHTML='<p class="wu-empty">暂时无法读取公告。 <button type="button" data-wu="retry">重新加载</button></p>';
        else if(!top)node.innerHTML='<p class="wu-empty">'+(status==='loading'?'正在读取更新…':status==='expired'?'本次预览已结束。':'还没有发布亮点，可查看<a href="#/changelog">完整日志 →</a>')+'</p>';
        else node.innerHTML=card(top)+related(top)+(past.length?'<div class="wu-archive"><h2>往期亮点</h2><a href="#/changelog">查看完整日志 →</a></div>'+
          past.map(r=>'<article class="wu-past"><div>'+meta(r,false)+'<h3>'+esc(r.title)+'</h3><p>'+esc(r.body)+'</p>'+related(r)+'</div>'+destination(r,false,true)+'</article>').join(''):'');
        keepContext(node);
        lastPaint=signature;
      }
      if(top&&seen.get(stamp(top))!=='read'){remember(stamp(top));track('read')}
    }
    reminder();
  }
  let pending=false;
  async function refresh(force=false){
    if(isPreview||document.hidden||(!force&&pending))return;
    const seq=++sequence;
    pending=true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const full=page==='changelog'&&!historyMode;
      const response=await fetch(full?'/api/updates':'/api/updates?lead=1',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('unavailable');
      const result=await response.json();
      if(!Array.isArray(result.rows))throw Error('invalid');
      if(seq!==sequence)return;
      rows=result.rows.filter(r=>r.state==='live'&&r.at<=result.now&&Object.hasOwn(levels,r.level));
      status='ready';
    }catch{
      if(seq!==sequence)return;
      rows=[];status='error';
    }finally{
      clearTimeout(timer);
      if(seq===sequence){pending=false;paint()}
    }
  }
  const channel=!isPreview&&typeof BroadcastChannel==='function'?new BroadcastChannel('wb-updates-live'):null;
  if(channel)channel.onmessage=()=>refresh(true);
  function changed(){channel?.postMessage('refresh');refresh(true)}
  function route(name,hash){
    const prev=page;
    if(!isPreview&&hash==='#/updates'&&(prev!=='changelog'||historyMode)){
      // A previously displayed announcement may have been withdrawn while this panel was hidden.
      lastPaint='';
      el('wbUpdates').textContent='正在读取更新…';
    }
    page=name;
    historyMode=hash!=='#/updates';
    if(page==='changelog'){
      el('wbUpdates').hidden=historyMode;
      el('wbUpdateLogs').hidden=!historyMode;
      el('wbUpdateTabs').querySelectorAll('a').forEach(link=>{
        if(link.hash===(historyMode?'#/changelog':'#/updates'))link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
      const pick=el('wbLogVersion');
      if(historyMode&&pick.options.length===1)
        for(const v of new Set(logs().map(r=>r.version).filter(Boolean)))pick.add(new Option(v,v));
    }
    // switchPage reports the new page synchronously after it has rendered.
    queueMicrotask(()=>{
      if(page!==name)return;
      if(page==='changelog')track(historyMode?'logs':'highlights');
      if(isPreview||page!=='changelog'||historyMode)paint();
      if(!prev||page==='home'||page==='changelog'||pending)refresh(true);
    });
  }
  el('wbLogVersion').addEventListener('change',()=>{track('version');changelogRender()});
  el('wbUpdates').addEventListener('toggle',e=>{if(e.target.open)track('related')},true);
  document.addEventListener('click',e=>{
    const key=e.target.closest('[data-wu]')?.dataset.wu;
    if(!key)return;
    track(key);
    if(key==='home_close'&&rows[0]){remember(stamp(rows[0]),'close');reminder();el('wbUpdateLink').focus({preventScroll:true})}
    if(key==='retry')refresh(true);
  });
  window.addEventListener('storage',e=>{
    if(!isPreview&&e.key===storageKey){restore(e.newValue);reminder()}
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){reminder();refresh()}});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  setInterval(()=>{if(!document.hidden&&['home','changelog'].includes(page))refresh()},60000);
  window.WBUpdates={route,logs,card,preview,track,changed,logAction:track,artwork,artUrl};
})();
