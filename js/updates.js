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
    'update_home_b', 'update_home_a', 'update_home_s', 'update_home_persist', 'update_home_a_persist', 'update_home_open', 'update_home_close',
    'update_home_fold', 'update_home_unfold', 'update_home_all', 'update_admin_window', 'update_admin_pin',
    'update_highlights', 'update_logs', 'update_read', 'update_related', 'update_cta',
    'update_past', 'update_version', 'update_filter', 'update_detail', 'update_retry',
    'update_admin_save', 'update_admin_publish', 'update_admin_withdraw', 'update_admin_schedule', 'update_admin_cancel',
    'update_admin_delete', 'update_admin_preview', 'update_admin_try', 'update_admin_error', 'update_admin_copy',
    'update_admin_search', 'update_admin_select', 'update_admin_open', 'update_admin_new', 'update_admin_art', 'update_admin_persist',
  ]);
  const track=key=>{
    const action='update_'+key;
    if(!isPreview&&actions.has(action))window.WBTrack?.event(action,{});
  };
  let page='',historyMode=false,rows=[],sequence=0,status='loading',lastPaint='',cachedLogs;
  const impressions=new Set();
  // Anchor elapsed time to each DB snapshot. A wrong or adjusted wall clock must
  // not end a live alert early. Preview tabs inherit the editor's snapshot clock.
  let epoch=Date.now()-performance.now(),synced=false,tickTimer;
  let compact=false,latestId='',nextAt=0;
  const clock=()=>epoch+performance.now();
  function deadline(row){
    const end=row?.displayUntil??(row?.level==='S'?row.urgentUntil:0);
    return Number.isSafeInteger(end)&&end>0&&end<=253402271999999?end:0;
  }
  // Only legacy S rows imply persistence. A deadline by itself never pins a reminder.
  const persistent=row=>row.level!=='B'&&(row.persist===true||
    (row.level==='S'&&row.displayUntil==null&&row.urgentUntil!=null&&row.persist==null));
  const beijing=ms=>new Date(ms+8*3600000).toISOString().slice(0,ms%60000?19:16).replace('T',' ');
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
    if(id==='bug202-armory'||id.startsWith('req257-'))return ['keystone'];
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
    const until=deadline(row);
    const start=row.displayStart||(row.state==='later'?row.at:0);
    const published=(preview||isPreview)&&Number.isSafeInteger(start)&&start>0&&start<=253402271999999
      ?'预约 '+beijing(start)+'（北京时间）':preview?'发布预览':date(row.at);
    const timing=until?(row.level==='B'?'角标':persistent(row)?'持续提醒':'提醒')+'至 '+beijing(until)+'（北京时间）':'';
    return '<div class="wu-meta"><span class="wu-badge">'+levels[row.level]+'</span>'+
      (row.page?'<span>'+esc(row.page.tag)+'</span>':'')+'<span>'+published+'</span>'+
      (timing?'<span>'+timing+'</span>':'')+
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
  function preview(row,now=Date.now()){
    if(!row.page||!row.page.href||!levels[row.level])return false;
    let tab;
    try{
      const id=crypto.randomUUID();
      tab=window.open('about:blank','_blank');
      if(!tab)return false;
      tab.opener=null;
      tab.sessionStorage.setItem('wb-review-'+id,JSON.stringify({...row,at:row.at||now,previewNow:now,previewWall:Date.now()}));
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
      if(Number.isFinite(draft?.previewWall)&&Number.isFinite(draft.previewNow??draft.at))
        epoch+=(draft.previewNow??draft.at)-draft.previewWall;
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
  // The compact endpoint excludes superseded notices. The archive also contains
  // old articles, so keep only timed rows and the newest publication there.
  const foldKey='wb-updates-fold-v1';
  let folded=null,lastHome=null,showAll=false,selected='',requested='',rendered='';
  function loadFold(raw){
    try{
      const memo=JSON.parse(raw);
      folded=Array.isArray(memo)?new Set(memo):null;
    }catch{folded=null}
  }
  if(!isPreview)try{loadFold(localStorage.getItem(foldKey))}catch{}
  function setFold(rowsToFold){
    folded=rowsToFold?new Set(rowsToFold.map(stamp)):null;
    showAll=false;
    if(!isPreview)try{
      if(folded)localStorage.setItem(foldKey,JSON.stringify([...folded]));
      else localStorage.removeItem(foldKey);
    }catch{}
  }
  const priority={S:0,A:1,B:2};
  function activeRows(){
    const now=clock();
    // The compact endpoint already chose the latest undated row before sorting by urgency.
    // On the archive, use the identical DB tie breaker even if two schedules start together.
    const latest=latestId||rows.reduce((best,r)=>!best||r.at>best.at?r:best,null)?.id;
    return rows.filter(r=>deadline(r)?deadline(r)>now:compact||r.id===latest)
      .sort((a,b)=>priority[a.level]-priority[b.level]||b.at-a.at);
  }
  const pinned=r=>deadline(r)>0&&persistent(r);
  const visible=r=>r.level!=='B'&&(pinned(r)||!seen.has(stamp(r)));
  const foldButton=(open,label)=>'<button type="button" class="wu-fold" aria-expanded="'+open+
    '" data-wu="'+(open?'home_fold':'home_unfold')+'">'+label+'</button>';
  function homeLine(item,multiple){
    const urgent=item.level==='S',until=deadline(item),key=esc(stamp(item));
    const svg='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+
      (urgent?'M12 3 2 21h20L12 3zM12 10v4m0 3v.1':'M3 9h5l12-5v16L8 15H3zM8 9v6m-2 0 2 6h3l-2-6')+'"/></svg>';
    const end=until?'提醒至 '+beijing(until)+'（北京时间）':'';
    const line='<a href="'+(isPreview?'#/updates':'/?notice='+encodeURIComponent(stamp(item))+'#/updates')+
      '" data-wu="home_open" data-notice="'+key+'"><b>'+svg+(urgent?'紧急提醒':multiple?'本期重点':'管家更新')+
      '</b><span title="'+esc(item.title)+'">'+esc(item.title)+'</span>'+
      (end?'<time datetime="'+new Date(until).toISOString()+'" title="'+end+'" aria-label="'+end+'">'+
        (urgent&&!multiple?end:'至 '+beijing(until).slice(5))+'</time>':'')+
      (urgent&&!multiple?'<i>查看详情 →</i>':'<b aria-hidden="true">→</b>')+'</a>'+
      (pinned(item)?(multiple?'':foldButton(true,'收起')):
        '<button type="button" aria-label="关闭提醒 · '+esc(item.title)+'" data-notice="'+key+'" data-wu="home_close">×</button>');
    return multiple?'<div class="wu-line'+(urgent?' wu-danger':'')+'">'+line+'</div>':line;
  }
  function reminder(){
    const active=activeRows(),unread=active.find(r=>!seen.has(stamp(r))),items=active.filter(visible);
    const badge=el('wbUpdateBadge');
    badge.hidden=!unread;
    badge.className=unread?'wb245-new'+(unread.level==='S'?' urgent':''):'';
    badge.textContent=unread?(unread.level==='S'?'重要':'新'):'';
    el('wbUpdateLink').classList.toggle('wb245-unread',!!unread);
    // Compare visible A/S revisions on the home page only. A regular (B) update
    // changes the badge without changing the player's collapsed state.
    if(page==='home'&&!document.hidden&&status==='ready'){
      const previous=folded||lastHome;
      if(previous){
        const fresh=r=>!previous.has(stamp(r))&&!seen.has(stamp(r));
        if(folded&&items.some(fresh))setFold(null);
        // A new featured title may otherwise be obscured by two pinned urgent ones.
        if(items.slice(2).some(fresh))showAll=true;
      }
      lastHome=new Set(items.map(stamp));
    }
    const count=items.length,group=count>1||!!folded;
    const shown=folded?[]:showAll?items:items.slice(0,2);
    const unreadCount=folded?items.filter(r=>!seen.has(stamp(r))).length:0;
    const signature=JSON.stringify([items.map(stamp),!!folded,showAll,unreadCount]);
    if(rendered!==signature){
      rendered=signature;
      const slots=[el('wbUrgent'),el('wbFeature')];
      const slot=count?slots[group||items[0].level==='S'?0:1]:null;
      for(const other of slots)if(other!==slot){other.hidden=true;other.className='';other.replaceChildren()}
      if(slot){
        const urgent=items.filter(i=>i.level==='S').length;
        if(group){
          slot.className='wb245-group'+(urgent?' has-urgent':'');
          const summary='管家更新 · '+count+' 条'+(urgent?'（'+urgent+' 条紧急）':'')+
            (unreadCount?' · '+unreadCount+' 条未读':'');
          slot.innerHTML='<div class="wu-strip"><strong>'+summary+'</strong>'+
            (!folded&&count>2?'<button type="button" data-wu="home_all" aria-expanded="'+showAll+'">'+
              (showAll?'仅看前 2 条':'查看全部 '+count+' 条')+'</button>':'')+
            foldButton(!folded,folded?'展开':'收起')+'</div>'+shown.map(r=>homeLine(r,true)).join('');
        }else{
          slot.className=urgent?'wb245-urgent':'wb245-feature';
          slot.innerHTML=homeLine(items[0],false);
        }
        slot.setAttribute('aria-label',group?'管家更新':urgent?'紧急提醒':'管家更新');
        keepContext(slot);
        slot.hidden=false;
      }
    }
    // One exposure per visible revision per document. Hidden and folded titles
    // are not impressions. B has only one badge, attributed to its current row.
    if(page==='home'&&!document.hidden){
      for(const item of unread?.level==='B'?[...shown,unread]:shown){
        const key=stamp(item);
        if(impressions.has(key))continue;
        impressions.add(key);
        track(pinned(item)?(item.level==='A'?'home_a_persist':'home_persist'):'home_'+item.level.toLowerCase());
      }
    }
  }
  function beforeDeadline(){
    const now=clock();
    return rows.reduce((next,r)=>deadline(r)>now?Math.min(next,deadline(r)-now):next,Infinity);
  }
  function wakeAtBoundary(){
    clearTimeout(tickTimer);
    const poll=!isPreview&&['home','changelog'].includes(page);
    const now=clock();
    const delay=Math.min(beforeDeadline(),poll&&nextAt>now?nextAt-now:Infinity,poll?60000-now%60000:Infinity);
    if(!Number.isFinite(delay))return;
    tickTimer=setTimeout(()=>{
      reminder();
      // Schedule the next expiry before waiting for the network.
      wakeAtBoundary();
      if(!isPreview&&!document.hidden&&!pending)refresh(true,true);
    },Math.min(Math.ceil(delay)+10,2147483000));
  }
  function chooseArticle(key){
    selected=key;
    const url=new URL(location.href);
    url.searchParams.delete('notice');
    history.replaceState({...history.state,wbNotice:key},'',url);
  }
  function paint(){
    if(page==='changelog'&&!historyMode){
      const top=selected?rows.find(row=>stamp(row)===selected):activeRows().find(r=>!seen.has(stamp(r)))||rows[0];
      if(top&&!selected)chooseArticle(stamp(top));
      const past=rows.filter(row=>row!==top);
      const signature=JSON.stringify([status,selected,rows]);
      if(lastPaint!==signature){
        const node=el('wbUpdates');
        if(status==='error')node.innerHTML='<p class="wu-empty">暂时无法读取公告。 <button type="button" data-wu="retry">重新加载</button></p>';
        else if(!top&&selected)node.innerHTML='<p class="wu-empty">这条公告已更新或撤回。<button type="button" data-wu="current">查看本期亮点</button></p>';
        else if(!top)node.innerHTML='<p class="wu-empty">'+(status==='loading'?'正在读取更新…':status==='expired'?'本次预览已结束。':'还没有发布亮点，可查看<a href="#/changelog">完整日志 →</a>')+'</p>';
        else node.innerHTML=card(top)+related(top)+(past.length?'<div class="wu-archive"><h2>其他亮点</h2><a href="#/changelog">查看完整日志 →</a></div>'+
          past.map(r=>'<article class="wu-past" data-article="'+esc(stamp(r))+'"><div>'+meta(r,false)+
            '<h3><a href="/?notice='+encodeURIComponent(stamp(r))+'#/updates" data-wu="article">'+esc(r.title)+'</a></h3><p>'+esc(r.body)+'</p>'+related(r)+'</div>'+destination(r,false,true)+'</article>').join(''):'');
        keepContext(node);
        lastPaint=signature;
      }
      if(top&&!document.hidden&&seen.get(stamp(top))!=='read'){remember(stamp(top));track('read')}
    }
    reminder();
    wakeAtBoundary();
  }
  let pending=false;
  async function refresh(force=false,background=false){
    if(isPreview||document.hidden||(!force&&pending))return;
    const seq=++sequence;
    pending=true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    let response;
    try{
      const full=page==='changelog'&&!historyMode;
      response=await fetch(full?'/api/updates':'/api/updates?active=1',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('unavailable');
      const result=await response.json();
      if(!Array.isArray(result.rows)||!Number.isSafeInteger(result.now))throw Error('invalid');
      if(seq!==sequence)return;
      // An old snapshot arriving after the deadline must not turn the clock back.
      const anchor=result.now-performance.now();
      epoch=synced?Math.max(epoch,anchor):anchor;
      synced=true;
      compact=!full;
      latestId=full?result.latestId:'';
      nextAt=Number.isSafeInteger(result.nextAt)&&result.nextAt>result.now?result.nextAt:0;
      rows=result.rows.filter(r=>r.state==='live'&&r.at<=result.now&&Object.hasOwn(levels,r.level));
      status='ready';
    }catch{
      if(seq!==sequence)return;
      // A transient outage during a periodic home check is not a withdrawal.
      // Never cache a body, override a successful empty response or reuse this on navigation.
      if(background&&page==='home'&&rows.some(row=>deadline(row)>clock())&&(!response||response.status>=500))return;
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
    if(hash==='#/updates'){
      const direct=new URLSearchParams(location.search).get('notice');
      const key=requested||direct||history.state?.wbNotice;
      selected='';
      if(key&&/^[a-f0-9-]{36}\.\d+$/i.test(key))chooseArticle(key);
    }
    requested='';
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
    const control=e.target.closest('[data-wu]');
    const key=control?.dataset.wu;
    const plain=!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey;
    if(plain&&page==='changelog'&&!historyMode&&status==='ready'&&
        (key==='article'||e.target.closest('#wbUpdateLink,#wbUpdateTabs a[aria-current=page]'))){
      const next=activeRows().find(r=>!seen.has(stamp(r)));
      const pick=key==='article'?control.closest('[data-article]').dataset.article:next&&stamp(next);
      if(pick){
        e.preventDefault();
        chooseArticle(pick);
        paint();
        const headline=el('wbUpdates').querySelector('.wu-card h2');
        if(headline){
          headline.tabIndex=-1;
          headline.focus({preventScroll:true});
          headline.scrollIntoView({block:'center'});
        }
      }
      return;
    }
    if(!key)return;
    if(key==='past'){
      const article=control.closest('[data-article]')?.dataset.article;
      if(article&&seen.get(article)!=='read'){remember(article);track('read');reminder()}
    }
    if(key!=='home_all'||!showAll)track(key);
    if(key==='home_open'&&plain){
      e.preventDefault();
      requested=control.dataset.notice;
      location.hash='#/updates';
    }
    if(key==='home_close'){
      const row=activeRows().find(r=>stamp(r)===control.dataset.notice);
      if(!row||pinned(row))return;
      remember(stamp(row),'close');
      reminder();
      (document.querySelector('[data-wu="home_open"]')||el('wbUpdateLink')).focus({preventScroll:true});
    }
    if(key==='home_fold'||key==='home_unfold'||key==='home_all'){
      if(key==='home_all')showAll=!showAll;
      else setFold(key==='home_fold'?activeRows().filter(visible):null);
      reminder();
      const selector=key==='home_all'?'[data-wu="home_all"]':'.wu-fold';
      document.querySelector(selector)?.focus({preventScroll:true});
    }
    if(key==='current'){chooseArticle('');paint()}
    if(key==='retry')refresh(true);
  });
  window.addEventListener('storage',e=>{
    if(!isPreview&&e.key===foldKey){loadFold(e.newValue);showAll=false;reminder()}
    if(!isPreview&&e.key===storageKey){restore(e.newValue);reminder()}
  });
  function resume(){
    if(document.hidden)return;
    reminder();
    if(isPreview)wakeAtBoundary();
    else refresh(true);
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  window.WBUpdates={route,logs,card,preview,track,changed,logAction:track,artwork,artUrl};
})();
