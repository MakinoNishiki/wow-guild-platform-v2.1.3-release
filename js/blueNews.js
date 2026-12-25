(() => {
  'use strict';
  const slug = document.body.dataset.slug;
  const product = document.body.dataset.product;
  const track = (action, realm = product) => window.WBTrack?.event('blue_news_interaction', {action,product:realm});
  const readPrefix='bn.read.';
  const currentListPath=location.pathname+location.search;
  if (!slug) {
    const top = document.querySelector('.bn-top');
    if (!top) return;
    function newsEvent(name) {
      try { window.WBTrack?.event(name); } catch { /* Filtering uses normal links. */ }
    }
    if (document.body.dataset.bnEmpty === '1') newsEvent('news_archive_empty');
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-bn-filter]');
      if (!link || link.hasAttribute('aria-current') || event.defaultPrevented) return;
      switch (link.dataset.bnFilter) {
        case 'product': newsEvent('news_archive_product'); break;
        case 'source': newsEvent('news_archive_source'); break;
        case 'stage': newsEvent('news_archive_stage'); break;
        case 'days': newsEvent('news_archive_days'); break;
        case 'reset': newsEvent('news_archive_reset'); break;
        case 'page': newsEvent('news_archive_page'); break;
      }
    });
    function updateTop(){ top.hidden = scrollY < innerHeight * 0.7; }
    top.onclick = () => {window.scrollTo(0,0);document.querySelector('h1').tabIndex=-1;document.querySelector('h1').focus({preventScroll:true});};
    addEventListener('scroll',updateTop,{passive:true});updateTop();
    const seen = new Set(), timers = new Map();
    const observer = new IntersectionObserver(entries=>{
      for(const entry of entries){
        const el=entry.target;clearTimeout(timers.get(el));
        if(entry.intersectionRatio<0.5||seen.has(el))continue;
        timers.set(el,setTimeout(()=>{if(!document.hidden){seen.add(el);observer.unobserve(el);track('visible',el.dataset.product);}},1000));
      }
    },{threshold:0.5});
    for(const el of document.querySelectorAll('[data-item]')){
      const link=el.querySelector('h2 a');
      observer.observe(el);link.addEventListener('click',e=>{
        if(e.defaultPrevented)return;
        track('open',el.dataset.product);
        const origin={slug:el.dataset.item,path:currentListPath,y:scrollY};
        history.replaceState({...history.state,bnDeparture:origin},'');
        const sameTab=!(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey);
        try{sessionStorage.setItem('bn.list-return',JSON.stringify({...origin,clickedAt:sameTab?Date.now():0}));}catch{}
      });
    }
    function refreshRead(){
      for(const el of document.querySelectorAll('[data-item]')){
        let read=false;
        try{read=localStorage.getItem(readPrefix+el.dataset.item)==='1';}catch{}
        el.classList.toggle('bn-read',read);
        el.querySelector('.bn-read-label').hidden=!read;
      }
    }
    refreshRead();
    addEventListener('storage',e=>{if(!e.key||e.key.startsWith(readPrefix))refreshRead();});
    addEventListener('pageshow',event=>{
      refreshRead();
      let last;
      try{
        last=JSON.parse(sessionStorage.getItem('bn.restore-list'));
        sessionStorage.removeItem('bn.restore-list');
      }catch{}
      if(!last&&(event.persisted||performance.getEntriesByType('navigation')[0]?.type==='back_forward'))last=history.state?.bnDeparture;
      if(last?.path!==currentListPath)return;
      const link=document.querySelector('[data-item="'+CSS.escape(last.slug)+'"] h2 a');
      if(link)requestAnimationFrame(()=>{link.focus({preventScroll:true});scrollTo(0,last.y);});
    });
    // Preserve legacy bookmarks from the local reader when copied onto the public route.
    if(location.hash.length>1){
      try {
        const url=decodeURIComponent(location.hash.slice(1));
        if(/^https:\/\/(wow\.blizzard\.cn\/news\/|us\.forums\.blizzard\.com\/en\/wow\/t\/)/.test(url)){
          crypto.subtle.digest('SHA-256',new TextEncoder().encode(url)).then(bytes=>{
            const id=Array.from(new Uint8Array(bytes).slice(0,16),v=>v.toString(16).padStart(2,'0')).join('');
            location.replace('/blue-news/post/'+id+'/');
          }).catch(()=>{});
        }
      }catch{}
    }
    return;
  }
  const $ = selector => document.querySelector(selector);
  const shareTrack=action=>window.WBTrack?.event('article_share_'+action,{});
  if(new URLSearchParams(location.search).get('from')==='share')window.WBTrack?.event('article_share_receive',{});
  for(const trigger of document.querySelectorAll('[data-article-share]')){
    trigger.addEventListener('click',()=>{
      const field=name=>$('meta[property="'+name+'"]')?.content||'';
      const url=field('og:url')+'?from=share';
      if(!window.WBArticleShare){
        shareTrack('error');
        window.prompt('分享面板加载失败，请手动复制链接',url);
        return;
      }
      trigger.focus({preventScroll:true});
      window.WBArticleShare.open({
        kind:'blue',title:field('og:title'),description:field('og:description'),
        label:field('article:section'),date:$('.bn-byline time')?.textContent||'',
        url,image:field('og:image'),art:'/guides/art/251.webp',author:'魔兽管家',track:shareTrack
      });
    });
  }
  const input = $('#bnComment'), send = $('#bnSend'), heart = $('#bnLike'), status = $('#bnStatus'), hint = $('#bnDraft');
  const more = $('#bnMore'), replies = $('#bnReplies');
  try{localStorage.setItem(readPrefix+slug,'1');}catch{}
  try{
    const saved=JSON.parse(sessionStorage.getItem('bn.list-return'));
    // A privacy setting can suppress even a same-origin referrer. Accept only the
    // recently clicked article in this tab, and consume the hint on first load.
    const age=Date.now()-saved?.clickedAt;
    const justClicked=saved?.slug===slug&&age>=0&&age<60000;
    const fromList=saved&&(document.referrer===location.origin+saved.path||(!document.referrer&&justClicked));
    if(saved?.clickedAt)sessionStorage.setItem('bn.list-return',JSON.stringify({...saved,clickedAt:0}));
    const afterLogin=sessionStorage.getItem('bn.login-draft')===slug;
    const last=history.state?.bnOrigin||((fromList||afterLogin)?saved:null);
    if(last?.slug===slug&&/^\/blue-news\/(?:(?:retail|forever)\/)?(?:\?[\w=&%-]*)?$/.test(last.path)){
      history.replaceState({...history.state,bnOrigin:last},'');
      $('.bn-back').textContent='返回蓝帖列表';
      for(const back of [$('.bn-back'),document.querySelector('header nav a[href="/blue-news/"]')]){
        back.href=last.path;
        back.addEventListener('click',e=>{
          if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
          try{sessionStorage.setItem('bn.restore-list',JSON.stringify(last));}catch{}
        });
      }
    }
  }catch{}
  const sessionReady = async () => {
    const sdk = await window.CloudSync?.init();
    return (await sdk?.auth.getSession())?.data?.session || null;
  };
  const promptLogin = () => {
    try{sessionStorage.setItem('bn.login-draft',slug);}catch{}
    location.assign('/?auth=login&returnTo='+encodeURIComponent(location.pathname+'#comments'));
  };
  const classes={Druid:'德鲁伊',Hunter:'猎人',Paladin:'圣骑士',Priest:'牧师',Rogue:'潜行者',Shaman:'萨满','萨满祭司':'萨满',Warrior:'战士',Mage:'法师',Warlock:'术士',Monk:'武僧','Demon Hunter':'恶魔猎手','Death Knight':'死亡骑士',Evoker:'唤魔师'};
  for(const el of document.querySelectorAll('.bn-text :is(strong,h2,h3,h4,li,p)')){
    if(el.children.length)continue;
    const name=el.textContent.trim().replace(/[：:]$/,'');
    const color=window.IconMap?.classColor(classes[name]||name);
    if(typeof color==='string')el.style.color=color;
  }
  let draftKey, draft=null, durable=true, current=null, busy=false, loaded=0, initialized=false;
  function draftHint(){
    send.disabled=busy||!initialized||!navigator.onLine;
    const text=(navigator.onLine?'':'当前离线。')+(draft?(durable?'草稿已保存在此浏览器。':'草稿仅在此页，离开前请复制。'):'');
    if(hint.textContent!==text)hint.textContent=text;
  }
  function persist(){
    draft=input.value?{id:crypto.randomUUID(),text:input.value}:null;
    try{if(draft)localStorage.setItem(draftKey,JSON.stringify(draft));else localStorage.removeItem(draftKey);durable=true;}catch{durable=false;}
    draftHint();
  }
  function restoreDraft(userId){
    const key='bn.comment.'+(userId||'guest')+'.'+slug;
    if(key===draftKey)return;
    draftKey=key;draft=null;input.value='';
    try{
      if(userId&&sessionStorage.getItem('bn.login-draft')===slug){
        const guestKey='bn.comment.guest.'+slug, guest=localStorage.getItem(guestKey);
        if(guest&&!localStorage.getItem(key)){localStorage.setItem(key,guest);localStorage.removeItem(guestKey);}
        sessionStorage.removeItem('bn.login-draft');
      }
      draft=JSON.parse(localStorage.getItem(key)||'null');input.value=draft?.text||'';
    }catch{}
    draftHint();
  }
  async function request(action, params, session) {
    const read=action==='state';
    const url='/api/blue-news/'+action+(read?'?'+new URLSearchParams({slug,...params}):'');
    const headers=session?{Authorization:'Bearer '+session.access_token}:{};
    if(!read)headers['Content-Type']='application/json';
    const response=await fetch(url,{method:read?'GET':'POST',headers,cache:'no-store',body:read?undefined:JSON.stringify({slug,...params})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.message||'读取失败，请重试。');
    return data;
  }
  function draw(data,append=false){
    current=data;
    $('#bnViews').textContent='浏览 '+data.views;
    document.querySelectorAll('[data-comment-count]').forEach(el=>el.textContent=data.comments);
    $('[data-like-count]').textContent=data.likes;
    heart.firstElementChild.textContent=data.liked?'♥':'♡';heart.setAttribute('aria-pressed',String(data.liked));heart.disabled=busy;
    send.textContent=data.signed?'发表评论':'登录后评论';
    if(!append){replies.replaceChildren();loaded=0;}
    for(const row of data.replies){
      const li=document.createElement('li'), author=document.createElement('strong'), p=document.createElement('p');
      author.textContent=row.name;p.textContent=row.text;li.append(author,p);
      if(row.canDelete){
        const del=document.createElement('button');del.type='button';del.textContent='删除评论';
        del.onclick=()=>{if(window.confirm('确定删除这条评论吗？'))mutate('delete',{id:row.id},'delete_comment');};
        li.append(del);
      }
      replies.append(li);
    }
    loaded+=data.replies.length;more.hidden=!data.more;
  }
  async function mutate(action,values,event){
    if(busy||!navigator.onLine)return false;
    busy=true;heart.disabled=true;draftHint();
    try{
      const session=await sessionReady();
      if(!session){promptLogin();return false;}
      if(draftKey!=='bn.comment.'+session.user.id+'.'+slug){location.reload();return false;}
      const data=await request(action,values,session);
      draw(data);track(event);status.textContent=action==='comment'?'评论已发表。':'';
      return true;
    }catch(e){status.textContent=e.message||'操作失败，请稍后重试。';return false;}
    finally{busy=false;heart.disabled=!current;draftHint();}
  }
  heart.onclick=()=>mutate('like',{liked:!current?.liked},current?.liked?'unlike':'like');
  more.onclick=async()=>{
    more.disabled=true;
    try{draw(await request('state',{offset:loaded},await sessionReady()),true);}catch(e){status.textContent=e.message;}finally{more.disabled=false;}
  };
  input.oninput=persist;
  input.disabled=true;
  input.form.onsubmit=async e=>{
    e.preventDefault();
    if(!input.value.trim()){status.textContent='先写下评论再发表。';input.focus();return;}
    if(!draft||draft.text!==input.value)persist();
    const posted=draft;
    if(await mutate('comment',{id:posted.id,text:posted.text},'comment')){
      if(draft===posted){draft=null;input.value='';}
      try{if(JSON.parse(localStorage.getItem(draftKey))?.id===posted.id)localStorage.removeItem(draftKey);}catch{}
      draftHint();
    }
  };
  for(const e of ['online','offline'])addEventListener(e,draftHint);
  addEventListener('storage',async event=>{
    if(event.storageArea!==localStorage||(event.key!==null&&event.key!=='wow_raid_supabase'))return;
    let session=null;
    try{session=await sessionReady();}catch{}
    if(initialized&&draftKey!=='bn.comment.'+(session?.user.id||'guest')+'.'+slug)location.reload();
  });
  async function init(){
    let session=null;
    try{session=await sessionReady();}catch{}
    restoreDraft(session?.user.id);initialized=true;input.disabled=false;draftHint();
    try{draw(await request('view',{},session));track('read');}
    catch(err){
      try{draw(await request('state',{},session));}catch{status.textContent=err.message||'互动数据暂时无法读取。';}
    }
  }
  init().catch(()=>{status.textContent='互动数据暂时无法读取。';});
})();
