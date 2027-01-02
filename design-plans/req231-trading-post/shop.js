(() => {
  'use strict';
  const id = key => document.getElementById(key);
  const live = ['/trading-post/', '/library/trading-post/'].includes(location.pathname);
  const root = live ? '/trading-post' : '';
  if (!live) {
    for (const a of document.querySelectorAll('.mast a[href="/#/home"]')) a.href='#home';
    document.querySelector('.review').textContent='国服正式服 · 本机预览';
    document.body.classList.add('shop-preview');
  }
  function track(event) {
    if (!live) return;
    try {
      if (event==='shop_month'||event==='shop_detail') window.WBTrack?.pageView('index:trading-post');
      window.WBTrack?.event(event,{});
    } catch { /* 统计故障不打断浏览或试穿 */ }
  }
  const monthlyFiles = ['2026-12','2026-09','2026-02','2025-12'];
  // Only offer verified periods. A missing annual file must not look like a month without a sale.
  const months = [];
  for (let y=2026;y>=2024;y--) for(let m=12;m>=(y===2024?8:1);m--)
    months.push(y+'-'+String(m).padStart(2,'0'));
  const archives = [...new Set(months.filter(m=>!monthlyFiles.includes(m)).map(m=>m.slice(0,4)))];
  let warnings = [];
  const current = () => new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'
  }).format(new Date());
  const title = key => key.slice(0,4)+' 年 '+Number(key.slice(5))+' 月';
  const catalog = new Map();
  const models = new Set(), supplements=new Set();
  const clips = new Set();
  const fitting = new Set(), restricted = new Set();
  const isPreview = d=>d.rewardOnly || d.month>current() || d.startsOn>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const posters = new Set();
  const icons = new Set();
  // Article ID and the matching Blizzard figure. The other parasol colours
  // share an icon but have different models. Never copy the jade image.
  const toyArt = new Map([
    [32542,[23985156,'KK0Z4HT90NK01695764748837','球中的小鬼']],
    [45063,[24022618,'1ASRH6GXDBM11698446280163','放置后的剑架']],
    [206268,[23985778,'ZYP281SC78HU1690530564119','召唤出的虚灵织幻者']],
    [212523,[24064542,'TNELXTX709D51708926725902','撑开翡翠阳伞，缓缓飘落']],
    [218112,[24102309,'RDI0QQXVHKO11716833657378','摆放后的海滩椅']]
  ]);
  const sampleNotes=new Map([
    [210883,'仅展示法衣和披风，不含盾牌。'],
    [258793,'展示其中一套搭配，腿部和手部另有备选款。'],
    ...[271450,271594,271603].map(id=>[id,'展示长裤和长靴搭配，另有头部、腿部和脚部备选款。'])
  ]);
  const partsOnly = new Map([
    [274051,'靴筒装饰'],[274056,'靴筒装饰'],[262838,'腰包'],[262843,'腰包'],
    [262820,'裙摆'],[262825,'裙摆']
  ]);
  const variants = item => models.has(item.id) ? [item] : (item.pieces||[])
    .filter(p=>models.has(p.itemId)).map(p=>({id:p.itemId,name:p.name,type:p.slot}));
  const hasModel = item => variants(item).length>0;
  const canTry = item => fitting.has(item.id)||(item.bundle&&item.pieces.every(p=>fitting.has(p.itemId)));
  const featuredId = item => item.bundle?item.pieces[0].itemId:item.id;
  const partial = item => item.pieces?.length>0||partsOnly.has(item.id);
  const mediaRoot=id=>supplements.has(id)?root+'/reward-art':root;
  const poster = item => {
    const target=posters.has(item.id)?item:variants(item).find(v=>posters.has(v.id));
    return target ? mediaRoot(target.id)+'/models/'+target.id+'.jpg' : '';
  };
  const previewName = item => partsOnly.get(item.id)||variants(item)[0]?.name||item.name;
  const hasArtwork = item => !!(item.image||poster(item)||clips.has(item.id));
  let stage,controller,archiveView;
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const symbol = (key,n=18) => `<svg width="${n}" height="${n}" aria-hidden="true"><use href="#${key}"/></svg>`;
  const out = (url,copy) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(copy)} ↗</a>`;
  const label = item => (item.clientName||item.name).replace(/^(套装|军械)：/,'');
  const isReward = item => item.price == null;
  const price = item => isReward(item) ? '<span class="bonus">日志奖励</span>' :
    `<span class="price" aria-label="${item.price} 枚商贩标币">${symbol('mark',17)}${item.price}</span>`;
  const category = item => {
    if (['坐骑','宠物','玩具','套装','军械'].includes(item.type)) return item.type;
    return /斧|剑|法杖|匕首|魔杖|战刃|盾牌|拳套|长柄|枪械|锤|副手|弓|弩/.test(item.type) ? '武器与副手' : '护甲外观';
  };
  const keyOf = item => String(item.id || [item.shop||'常规',item.type,item.name].join('-'));
  const link = (key,item) => '#shop/'+key+(item ? '/'+encodeURIComponent(keyOf(item)) : '');
  const iconPath = item => {
    const file=icons.has(item.id)?item.id:item.archiveIcon?'history-'+item.archiveIcon:'';
    return file?mediaRoot(item.id)+'/icons/'+file+'.webp':'';
  };
  const icon = item => {
    const src=iconPath(item);
    return src?`<img class="icon" loading="lazy" alt="物品图标" src="${src}">`:'';
  };
  const photo = (item,eager=false,thumbnail=false) => {
    const preview=poster(item);
    const coverId=featuredId(item);
    const cover=clips.has(coverId)?root+'/models/'+coverId+'-lit.jpg':'';
    const lit=cover&&(thumbnail||!item.image);
    const src=lit ? cover : thumbnail&&preview&&!partial(item)&&!item.use ? preview : item.image||preview;
    const fallback=lit||src===preview ? item.image : preview;
    const piece=partial(item)&&fallback===preview ? `data-piece="${esc(variants(item)[0]?.type||'部件')}"` : '';
    const alt=lit||src===preview?previewName(item)+'模型预览':label(item)+'外观';
    const alternate=fallback===preview?previewName(item)+'模型预览':label(item)+'外观';
    return `<img class="photo${lit?' lit':''}" alt="${esc(alt)}" loading="${eager?'eager':'lazy'}" src="${esc(src)}" ${piece}
      ${iconPath(item)?`data-icon="${iconPath(item)}"`:''}
      ${cover&&(!lit||preview)?`data-static="${esc(lit?preview:cover)}"`:''}
      ${fallback?`data-fallback="${esc(fallback)}" data-alt="${esc(alternate)}"`:''}>`;
  };
  const status = item => {
    const tag = item.status==='首售' ? '首次上架' : item.status;
    return tag ? `<span class="flag ${tag==='返场'?'return':tag==='待核'?'unknown':''}">${esc(tag)}</span>` : '';
  };
  const options = (list,selected) => list.map(([k,v])=>`<option value="${esc(k)}" ${k===selected?'selected':''}>${esc(v)}</option>`).join('');
  const defaults = () => ({q:'',category:'',scope:'',photos:false,sort:'default',limit:48});
  let f = defaults(),edition,previous,previousFocus,loadInProgress=false;
  const memory = new Map();
  history.scrollRestoration='manual';
  const zoom=id('photoViewer');
  id('closePhoto').onclick=()=>zoom.close();
  zoom.onclick=e=>{if (e.target===zoom) zoom.close()};
  zoom.onclose=()=>id('largePhoto').removeAttribute('src');
  function enlarge(item) {
    const image=id('flat').querySelector('.full img');
    if (!image) return;
    id('photoTitle').textContent=label(item);
    id('largePhoto').src=image.currentSrc||image.src;
    id('largePhoto').alt=image.alt;
    id('largeCaption').textContent=id('caption').textContent;
    zoom.showModal();
  }

  document.addEventListener('error',e=>{
    const img=e.target;
    if (img.classList?.contains('icon')) img.hidden=true;
    if (!img.classList?.contains('photo')) return;
    if (img.dataset.static) {
      if(img.dataset.static.endsWith('-lit.jpg')) {
        img.alt=img.dataset.alt;
        if(img.closest('.full')) id('caption').textContent='原图未能加载，现展示'+img.alt+'。';
      }
      img.src=img.dataset.static;
      delete img.dataset.static;
      return;
    }
    if (img.dataset.fallback) {
      const next=img.dataset.fallback;
      delete img.dataset.fallback;
      img.alt=img.dataset.alt;
      img.src=next;
      if(img.closest('.full')) {
        id('caption').textContent='原图未能加载，现展示'+img.alt+'。';
      } else if (next.startsWith(root+'/models/')&&img.closest('.cover-art,.shelf-art,.picks,.art')&&img.dataset.piece) {
        const badge=document.createElement('span');
        badge.className='piece-only';
        badge.textContent='仅展示'+img.dataset.piece;
        img.after(badge);
      }
      return;
    }
    const note=document.createElement('span');
    note.className='no-photo';
    note.textContent='图片暂时无法加载';
    if (img.dataset.icon) {
      const fallback=document.createElement('img');
      fallback.className='icon';
      fallback.alt='物品图标';
      fallback.src=img.dataset.icon;
      note.textContent='外观图暂时无法加载';
      note.prepend(fallback);
    }
    img.parentElement?.querySelector('.piece-only')?.remove();
    const full=img.closest('.full');
    if (full) {
      full.replaceWith(note);
      id('caption').textContent='';
    } else img.replaceWith(note);
  },true);

  // Posters stay visible until a clip actually plays. No WebGL or model
  // downloads on the list, including when hovering over a product.
  const motion=id('motion'), preference='wb.trading.cardMotion';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const visible=new Map();
  const playing=new Set();
  let observer;
  const canPreview='IntersectionObserver' in window&&!!document.createElement('video').canPlayType('video/mp4');
  function readPreference() {
    let stored;
    try {stored=localStorage.getItem(preference)} catch { /* Storage is optional. */ }
    motion.checked=!reduced.matches&&!navigator.connection?.saveData&&stored!=='off';
  }
  readPreference();
  function pauseClip(v) {
    playing.delete(v);
    v.classList.remove('playing');
    v.pause();
  }
  function updateClips() {
    const enabled=motion.checked&&!document.hidden&&!id('catalog').hidden;
    const score=v=>visible.get(v)+(v.closest('.good').matches(':focus-visible,:hover')?2:0);
    const active=enabled?[...visible.keys()].filter(v=>!v.error)
      .sort((a,b)=>score(b)-score(a)).slice(0,4):[];
    for(const v of playing) if(!active.includes(v)) pauseClip(v);
    for(const v of active) {
      if(playing.has(v)) continue;
      if(!v.src) {
        v.muted=true;
        v.onplaying=()=>{if(playing.has(v)) v.classList.add('playing')};
        v.onerror=()=>{pauseClip(v);visible.delete(v);updateClips()};
        v.src=root+'/models/'+v.dataset.clip+'.mp4';
      }
      playing.add(v);
      v.play().catch(e=>{
        if(e.name!=='AbortError') pauseClip(v);
      });
    }
  }
  function stopClips() {
    observer?.disconnect();
    observer=null;
    visible.clear();
    for(const v of playing) pauseClip(v);
    for(const v of id('items').querySelectorAll('video[src]')) {
      v.onplaying=v.onerror=null;
      v.removeAttribute('src');
      v.load();
    }
  }
  function watchClips() {
    const cards=id('items').querySelectorAll('video[data-clip]');
    id('motionOption').hidden=!cards.length||!canPreview;
    if(id('motionOption').hidden) return;
    observer=new IntersectionObserver((entries,source)=>{
      if(source!==observer) return;
      for(const {target,intersectionRatio} of entries) {
        if(intersectionRatio>=.25) visible.set(target,intersectionRatio);
        else visible.delete(target);
      }
      updateClips();
    },{threshold:[.25,.5,.75,1]});
    cards.forEach(v=>observer.observe(v));
  }
  motion.onchange=()=>{
    try {localStorage.setItem(preference,motion.checked?'on':'off')} catch { /* Keep this tab's choice. */ }
    updateClips();
  };
  reduced.addEventListener('change',()=>{readPreference();updateClips()});
  document.addEventListener('visibilitychange',updateClips);
  for(const event of ['pointerover','focusin']) id('items').addEventListener(event,e=>{
    if(e.target.closest('.good')?.querySelector('video')) updateClips();
  });
  function switchView(view) {
    if(view!=='catalog') stopClips();
    const notice=id('shopNotice');
    notice.hidden=!warnings.length||!['catalog','detail'].includes(view);
    if (!notice.hidden) notice.innerHTML=warnings.map(esc).join(' ')+' <button type="button" class="link" data-retry>重新加载</button>';
    for (const name of ['load','page-home','catalog','detail']) id(name).hidden=name!==view;
    if (view==='page-home') id('homeLink').setAttribute('aria-current','page');
    else id('homeLink').removeAttribute('aria-current');
  }
  function noMonth(key) {
    const fallback=earlier(key)||months.find(m=>catalog.has(m));
    return `<div class="empty"><h2>${key===current()?'本月清单待更新':'暂未收录这一期'}</h2>
      <p>${esc(title(key))}的商品还在核对，可以先查其他月份。</p>
      <button type="button" class="btn" data-retry>重新读取</button> ${fallback?`<a data-previous class="btn btn-secondary" href="${link(fallback)}">查看 ${title(fallback)}</a>`:''}</div>`;
  }
  function home() {
    const key=current(), data=catalog.get(key);
    const reward=data?.rewards[0];
    const items=data?.items||[];
    const {featured,shortcuts}=window.TradingPostPicks.select(items,{partial,hasArtwork,clips,hasModel,canTry});
    id('page-home').innerHTML=`<div class="home-hero">
      <svg class="home-signature" viewBox="268 329 407 352" aria-hidden="true"><use href="/assets/brand/wb-shield.svg#letters"/></svg>
      <div class="home-kicker">魔兽世界玩家的冒险手册与公会大厅</div>
      <h1 class="home-hero-title">魔兽<span class="home-hero-gold">管家</span></h1>
      <div class="home-hero-sub">进本前查掉落，休团时逛商栈，挑一身喜欢的行头。</div></div>
      <div id="homeModules" class="home-entry-grid">
        <a class="home-entry-card" target="_blank" rel="noopener" href="https://wow.ddctl.com/#/team/lootdrop"><span class="home-entry-title"><img src="/assets/icons/nav/lootdrop.svg" width="22" height="22" alt="">副本掉落<span aria-hidden="true" class="home-entry-arrow">↗</span></span><div class="home-entry-desc">查看当季团本和大秘境的装备。</div></a>
        <a class="home-entry-card" target="_blank" rel="noopener" href="https://wow.ddctl.com/#/house/decor"><span class="home-entry-title"><img src="/assets/icons/nav/decor.svg" width="22" height="22" alt="">家宅图鉴<span aria-hidden="true" class="home-entry-arrow">↗</span></span><div class="home-entry-desc">查家具外观、来源和价格。</div></a>
      </div>
      <section class="homepage-shop" aria-labelledby="shopTitle"><div class="bar"><h2 id="shopTitle">本月商栈</h2><small>${title(key)}</small>
      ${data?`<a href="${link(key)}">查看全部</a>`:''}</div>
      ${!data ? (months.includes(key) ? retry() : noMonth(key)) : `<div class="shelf">
       <a class="shelf-main" href="${link(key,reward)}"><div class="shelf-art">${photo(reward,true)}</div><div><small>${symbol('gift',17)}旅行者日志奖励</small>
       <h3>${esc(label(reward))}</h3><p>填满本月进度条即可领取</p><span>查看外观 →</span></div></a>
       ${featured.length?`<div class="picks">${featured.map(item=>`<a href="${link(key,item)}">
         <div>${photo(item,false,clips.has(item.id))}</div><strong>${esc(label(item))}</strong>
         <small>${item.status==='首售'?'<span class="flag">首售</span>':status(item)}${price(item)}</small>
       </a>`).join('')}</div>`:''}
      </div>${shortcuts.length?`<div class="shelf-links">${shortcuts.map(([filter,name])=>`<a href="${link(key)}?${filter}">${name}</a>`).join('')}</div>`:''}`}</section>
      <p class="home-note">首页局部预览 · 商栈在本机打开，副本掉落与家宅图鉴为正式站链接。</p>`;
    document.title='首页 · 商栈预览';
    switchView('page-home');
  }

  function heading(key) {
    id('heading').textContent=title(key)+'商栈';
    document.title=title(key)+'商栈 · 魔兽管家';
    id('monthCount').textContent='已收录 '+[...catalog.values()].filter(d=>!d.rewardOnly).length+' 期';
    const groups=new Map();
    for (const m of Array.from(catalog.keys()).sort().reverse()) {
      const year=m.slice(0,4);
      if(!groups.has(year)) groups.set(year,[]);
      groups.get(year).push([m,title(m)+(isPreview(catalog.get(m))?' · 预告':m===current()?' · 本月':'')]);
    }
    id('month').innerHTML=Array.from(groups,([year,rows])=>
      `<optgroup label="${year} 年 · ${rows.length} 期">${options(rows,key)}</optgroup>`).join('');
  }

  function rewardText(r,key) {
    return r.note||(key<current()?'当期旅行者日志奖励，现已结束。':'填满本期旅行者日志进度条即可领取。');
  }
  const earlier=key=>[...catalog.keys()].filter(m=>m<key && !catalog.get(m).rewardOnly).sort().pop();
  const timeText=iso=>iso?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso)):'';
  function phase(data){
    const panel=id('shopPhase'), teaser=!!data.rewardOnly;
    id('shopProducts').hidden=teaser;
    panel.hidden=!data.auto;
    panel.replaceChildren();
    if(panel.hidden)return;
    const previous=earlier(data.month);
    const checked=timeText(data.checkedAt);
    const headline=teaser?'商品清单待公布':data.provisional?'商品初录':'国服公告已收录';
    const date=teaser?data.availableFrom:data.provisional?'商品与标价来自辅助目录，国服供应待核。':'商品与标价按国服公告整理。';
    panel.className='sp-phase'+(teaser?' forecast':data.provisional?' unconfirmed':' verified');
    panel.innerHTML=`<div><strong>${headline}</strong><span>${esc(date)}</span></div>
      <div>${checked?'<small>最近核对 '+esc(checked)+'（北京时间）</small>':''}
      ${previous?'<a data-previous href="'+link(previous)+'">查看 '+title(previous)+'商栈 →</a>':''}</div>`;
    if(!teaser)return;
    id('items').replaceChildren();
    id('sourceNote').hidden=true;
    id('notes').innerHTML='<details><summary>奖励来源与更新说明</summary><p>日志奖励来自国服正式服客户端 '+esc(data.build||'')+'。商品公布后会先标明来源，再按国服公告核对。实际开放时间以游戏内为准。</p></details>';
  }
  function list(data) {
    const key=data.month;
    const timeLabel=key<current()?'往期奖励':isPreview(data)?'上架预告':'本月奖励';
    heading(key);
    id('reward').classList.toggle('reward-tiers',data.rewards.length>1);
    id('reward').innerHTML=data.rewards.map(r=>`<a class="cover${hasArtwork(r)?'':' no-art'}" href="${link(key,r)}">
       ${hasArtwork(r)?`<div class="cover-art${supplements.has(r.id)?' client-art':''}">${photo(supplements.has(r.id)?{...r,image:mediaRoot(r.id)+'/models/'+r.id+'.webp'}:r,true)}</div>`:''}
       <div class="cover-copy"><div class="kicker">${symbol('gift',19)} 旅行者日志　/　${timeLabel}</div>
       <h2>${esc(label(r))}</h2>
       <p>${esc(rewardText(r,key))}</p>
       <span class="btn btn-primary">查看${hasArtwork(r)?(r.type==='套装'?'套装外观':'奖励外观'):'奖励详情'} <span aria-hidden="true">→</span></span></div>
     </a>`).join('');
    phase(data);
    if(data.rewardOnly){switchView('catalog');return;}
    id('dates').textContent=key<current()?'该期已结束':(data.provisional?'国服供应待核 · ':'')+(data.availableFrom||'');
    const counts=new Map();
    data.items.forEach(i=>counts.set(category(i),(counts.get(category(i))||0)+1));
    id('category').innerHTML=options([['','全部分类'],...Array.from(counts,([k,v])=>[k,k+' · '+v])],f.category);
    id('notes').innerHTML=`<details><summary>标注规则与资料来源（含外部链接）</summary>
      <p>${out(data.source,title(key)+' 商栈资讯')}　${data.provisional?'首次收录于':'发布于'} ${esc(data.published)}。奖励与商品分开统计，同套商品按一口价列出。</p>
      ${key==='2026-12'?`<p>按国服客户端与${out('https://db.damijing.com/trading/2026/12','中文商栈目录')}核对价格，参考${out('https://www.wowhead.com/cn/guide/trading-post/rewards','当月分类')}。以物品编号核对返场。两顶春花之冠在不同清单中有差异，单独标明。</p>`:''}
      ${data.idSource?'<p>'+[out(data.idSource,'补充商品与价格来源'),data.wikiSource&&out(data.wikiSource,'海外月单'),data.supplement&&out(data.supplement,'特别分销记录')].filter(Boolean).join('　')+'</p>':''}
      <p>未标上架情况的商品，资料不足以区分首售和返场。外观图取自当期资讯、同一物品的往期公告或游戏模型预览。图标仅供辨认。</p></details>`;
    id('sourceNote').hidden=!data.note;
    id('sourceNote').textContent=data.note||'';
    id('search').value=f.q;
    id('sort').value=f.sort;
    id('photos').checked=f.photos;
    switchView('catalog');
    filter();
  }
  function filter(refocus=false) {
    stopClips();
    const items=catalog.get(edition).items;
    const q=f.q.trim().toLowerCase();
    const base=items.filter(i=>(!q||[i.name,i.clientName,i.type,i.alias,i.id,...(i.parts||[]),...(i.pieces||[]).flatMap(piece=>[piece.name,piece.itemId])].some(x=>x&&String(x).toLowerCase().includes(q)))&&
      (!f.category||category(i)===f.category)&&(!f.photos||hasArtwork(i)));
    const scopes=[['','全部'],['首售','首次上架'],['返场','返场'],['待核','待核'],['往期奖励','往期奖励'],['分销','特别分销'],['国服专属','国服专属'],['3d','可看 3D'],['try','可试穿']];
    const has=(i,k)=>!k||i.status===k||i.shop===k||(k==='3d'&&hasModel(i))||(k==='try'&&canTry(i));
    id('status').innerHTML=scopes.filter(([k])=>!k||items.some(i=>has(i,k))).map(([k,v])=>
      `<button data-scope="${k}" aria-pressed="${k===f.scope}">${v} <span>${base.filter(i=>has(i,k)).length}</span></button>`).join('');
    if (refocus) id('status').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    const filtered=base.filter(i=>has(i,f.scope));
    if (f.sort!=='default') filtered.sort((a,b)=>(a.price-b.price)*(f.sort==='asc'?1:-1));
    else filtered.sort((a,b)=>artOrder(b)-artOrder(a));
    id('matches').textContent='共 '+filtered.length+' 件';
    id('reset').disabled=!f.q&&!f.category&&!f.photos&&!f.scope&&f.sort==='default';
    const rows=filtered.slice(0,f.limit);
    const showPictures=f.sort==='default';
    const pics=showPictures?rows.filter(hasArtwork):[];
    const rest=showPictures?rows.filter(item=>!hasArtwork(item)):rows;
    const grid=(list,large)=>list.length?`<div class="goods ${large?'illustrated':'compact'}">${list.map((i,n)=>card(i,large,n<4)).join('')}</div>`:'';
    id('items').innerHTML=filtered.length ? grid(pics,true)+grid(rest,false)+
      (filtered.length>f.limit?`<button class="btn btn-secondary" id="more">继续查看 · 还剩 ${filtered.length-f.limit} 件</button>`:'') :
      '<div class="empty"><h3>没有符合条件的商品</h3><button type="button" class="link" id="clear">清除筛选，查看整期</button></div>';
    watchClips();
  }
  function artOrder(i) {
    if (!hasArtwork(i)) return 0;
    if ([248812,248733,248827,248912].includes(i.id)) {
      if(f.category==='武器与副手'&&clips.has(i.id)) return [248812,248733].includes(i.id)?5:4;
      return 1;
    }
    if ([284016,248994,252199,249736].includes(i.id)) return 3;
    return 2;
  }
  function gap(item) {
    if(item.use)return ['玩具','暂时没有可用的效果图，可查看使用说明。'];
    if(!item.archiveIcon&&!icons.size&&!posters.size) return ['预览资源未加载','暂时无法加载外观资源，请稍后重试。'];
    if (!item.archiveIcon&&!icons.has(item.id)) return item.id
      ? ['暂无外观图','已核对物品编号，当前没有这件商品的外观图或可用模型。']
      : ['外观待核对','还未核对到唯一的客户端物品，暂不展示相似款。'];
    if (item.type==='玩具') return ['使用效果待补','物品图标不能代表玩具使用后的效果，需另行核实。'];
    if (item.type==='军械'||item.type==='套装') return ['组合外观待核对','仍需核对组合中各件外观和显示方式。'];
    if (item.type==='坐骑'||item.type==='宠物') return ['造型待核对',item.name==='艾什阿达，晨曦使者'?'客户端有两种条件外观，尚未核实适用条件。':'还在核对该商品对应的造型和材质。'];
    if (category(item)==='武器与副手') return ['模型待核对','模型的一层贴图尚未核实，暂时只显示物品图标。'];
    return ['穿着效果待核对','还在核对这件物品在角色身上的位置和贴图。'];
  }
  function card(i,large,eager) {
    const portrait=artOrder(i)===1;
    const id=featuredId(i);
    const clip=large&&clips.has(id)?`<video data-clip="${id}" muted loop playsinline preload="none" aria-hidden="true" disablepictureinpicture></video>`:'';
    const visual=large?`<div class="art${portrait?' portrait':''}">${photo(i,eager,true)}${clip}${status(i)}${i.bundle?'<span class="piece-only">含 '+i.pieces.length+' 件</span>':''}</div>`:hasArtwork(i)?
      `<div class="thumb">${photo(i,eager,true)}</div>`:icon(i);
    const note=(i.status==='待核'?' · 请以游戏内为准':'')+(hasArtwork(i)?'':' · '+gap(i)[0]);
    return `<a class="good" href="${link(edition,i)}">${visual}<div class="info">
      <div class="name"><strong>${esc(label(i))}</strong><small>${large?'':status(i)}${esc(i.type)}${i.shop==='国服专属'?' · 国服专属':i.shop?' · 特别分销':''}${note}${hasModel(i)?`<span class="tag3d">${i.outfit?'穿着示例 3D':partial(i)?'部件 3D':'3D'}</span>`:''}${canTry(i)?'<span class="tag3d try-tag">'+(restricted.has(i.id)?'部分体型可试穿':'可试穿')+'</span>':''}</small></div>
      ${price(i)}</div></a>`;
  }
  function comparison(item) {
    if (isReward(item)) return '';
    const rows=[];
    for (const [m,data] of catalog) {
      if (m===edition) continue;
      for (const i of data.items) {
        const known=!!item.id&&!!i.id;
        if (known ? item.id!==i.id : item.name!==i.name||item.type!==i.type) continue;
        rows.push(`<a class="other" href="${link(m,i)}"><span>${title(m)} ${known?'':' · 同名参考'}</span>${price(i)}<span aria-hidden="true">→</span></a>`);
      }
    }
    return rows.length ? '<h3>其他收录月份</h3>'+rows.join('') :
      '<p class="help">已收录的其他月份中暂无对应价格。</p>';
  }
  function stopModel() {
    controller?.abort();
    controller=null;
    stage=null;
  }
  function resetView(item) {
    if(stage.isShowpiece) return stage.reset();
    stage.reset();
    if([288180,288181].includes(item.id) && supplements.has(item.id)){
      // Face the shield and keep the idol's dangling pieces visible.
      stage.rotate(item.id===288180?2.05:.04,.32);
      return stage.zoom(.82);
    }
    if (item.archiveKey&&archiveView) return archiveView(stage,item);
    if (item.type==='坐骑') {
      stage.rotate(-.46,.25);
      stage.zoom(.84);
    } else if(category(item)==='武器与副手') {
      stage.rotate(-.65,-.28);
      stage.zoom(.78);
    } else if(item.type==='头部'&&[284009,249737,249727].includes(item.id)){
      stage.rotate(.63,-.12);
      stage.zoom(.8);
    } else {
      stage.rotate(.26,.15);
      stage.zoom(.82);
    }
  }
  function scopeNote(product,model) {
    if(product.use)return '玩具使用后的外观示例，不含场景和施放过程。';
    if(product.bundle) return '当前展示「'+(model?.name||previewName(product))+'」。可在上方切换部件，逐件查看。';
    if(product.outfit) return '人类体型 '+(product.outfit.endsWith('2')?'2':'1')+' 穿着示例。'+(sampleNotes.get(product.id)||'打底衣物不随商品出售。')+
      (canTry(product)?'点「角色试穿」切换种族和体型。':'暂不支持切换体型。');
    if(fitting.has(product.id)) return '这里单独展示'+(partsOnly.get(product.id)||model?.name||previewName(product))+'。点「角色试穿」'+(category(product)==='武器与副手'?'查看手持效果。':'看上身效果。');
    if(partsOnly.has(product.id)) return '仅展示'+partsOnly.get(product.id)+'，穿着效果需结合角色查看。';
    if(product.pieces) return '仅展示'+(model?.name||previewName(product))+'，未模拟整套穿着效果。';
    return product.type==='头部'?'单件展示，未模拟各族佩戴效果。':'静态外观，不含动作和特效。';
  }
  async function toggleModel(product,item) {
    const button=id('openModel'), host=id('model'), hint=id('modelNote');
    function restore(message) {
      stopModel();
      host.hidden=true;
      id('flat').hidden=false;
      id('modelTools').hidden=true;
      hint.textContent=message;
      button.disabled=false;
      button.setAttribute('aria-pressed','false');
      button.textContent=partial(product)?'查看部件 3D':'查看 3D';
    }
    if (stage) return restore('');
    stopModel();
    controller=new AbortController();
    const {signal}=controller;
    const fail=()=>{if (!signal.aborted) restore('三维预览暂不可用，请稍后再试。')};
    button.disabled=true;
    button.textContent='正在加载…';
    hint.textContent='';
    try {
      const handheld=!item.use&&(clips.has(item.id)||(fitting.has(item.id)&&category(item)==='武器与副手'));
      if(item.archiveKey&&!handheld&&!archiveView) ({archiveView}=await import('./archive-view.js?v=20261216.240'));
      const {createViewer}=handheld?await import('./display.js?v=20261225.7'):await import('/js/decorModelViewer.js?v=20261216.240');
      if (signal.aborted) return;
      const viewer=await createViewer({host,itemId:item.id,url:mediaRoot(item.id)+'/models/'+item.id+'.glb',metadata:{name:label(item),type:item.type},signal,onError:fail});
      if (signal.aborted) return;
      stage=viewer;
      id('flat').hidden=true;
      host.hidden=false;
      id('modelTools').hidden=false;
      button.disabled=false;
      button.textContent='返回图文';
      button.setAttribute('aria-pressed','true');
      hint.textContent='拖动旋转，滚轮缩放。'+(stage.missing?'光效暂不可用，当前仅展示静态模型。':'')+scopeNote(product,item);
      requestAnimationFrame(()=>{if (!signal.aborted) resetView(item)});
      if (host.querySelector('canvas')) track('shop_model');
      host.querySelector('canvas')?.focus({preventScroll:true});
    } catch { fail() }
  }
  function detail(data,item) {
    const wearable=canTry(item);
    const r=isReward(item);
    const choices=variants(item);
    const selected=()=>choices.find(v=>v.id===Number(id('piecePicker')?.value))||choices[0];
    const caption=item.image?(item.caption||'')+([249736,252200].includes(item.id)&&item.caption?'，分别计价。':''):
      wearable&&!choices.length?'角色试穿示例 · 搭配的基础衣物不随商品出售。':'国服客户端模型预览 · '+scopeNote(item,choices[0]);
    const missing=[279429,279434].includes(item.id)?'帽子和装饰的佩戴位置尚待核对。':
      [262856,262861].includes(item.id)?'这件背心需要穿在角色身上才能显示。':gap(item)[1];
    const pieces=item.pieces?.length?item.pieces.map(i=>esc(i.slot)+' · '+esc(i.name)):
      item.parts?.map(esc);
    const origin=previous==='#home'?'#home':link(edition);
    const issues=[restricted.has(item.id)?'部分体型可试穿。灰色选项暂时无法展示这件外观。':'',isPreview(data)?'上架预告 · '+data.availableFrom:'',data.provisional?'国服供应尚待核实。':'',item.clientName?'原资料名称为「'+item.name+'」。':'',item.variant,item.note,data.note, item.status==='待核'?(data.auto?'商品编号或当期供应尚待核实，实际供应以游戏内为准。':'客户端和中文物品目录收录了此款，部分攻略未列出。当期供应情况仍待核实。'):'',
      item.alias?'其他资料中也称「'+item.alias+'」。':''].filter(Boolean);
    document.title=label(item)+' · '+title(edition)+'商栈';
    id('detail').innerHTML=`<a class="backlink" id="back" href="${origin}">← ${origin==='#home'?'返回首页':'返回 '+title(edition)+'商栈'}</a>
      <div class="showcase">
      <div class="gallery">
        ${choices.length?`<div class="modelbar"><button class="btn btn-primary" id="openModel" aria-pressed="false">${partial(item)?'查看部件 3D':'查看 3D'}</button>
        ${choices.length>1?`<select id="piecePicker" aria-label="预览套装部件">${options(choices.map(i=>[i.id,i.name]),choices[0].id)}</select>`:''}
        <div id="modelTools" hidden>
          <button class="btn" data-scale=".85" aria-label="放大">＋</button><button class="btn" data-scale="1.18" aria-label="缩小">−</button>
          <button class="btn" data-restore>复位</button></div></div><div id="model" hidden></div><span role="status" id="modelNote"></span>`:''}
        <div id="flat">
        ${hasArtwork(item)?`<button class="full" type="button" aria-label="放大查看外观">${photo(item,true)}<span>放大查看</span></button>
        <p id="caption">${esc(caption)}</p>
        ${item.use&&clips.has(item.id)?`<details class="toy-demo"><summary>观看待机动作</summary><video controls loop muted playsinline preload="none" aria-label="虚灵织幻者待机动作" src="${root}/models/${item.id}.mp4"></video></details>`:''}`:
        `<div class="unavailable">${icon(item)}<strong>${wearable?'在角色身上看外观':gap(item)[0]}</strong><span>${wearable?'打开试衣间，可切换种族和体型。':missing}</span></div>`}
        </div>
        <details class="sources"><summary>${data.rewardOnly?'奖励来源与模型说明':'资料来源（外部链接）'}</summary>
          <p>${data.rewardOnly?'国服正式服客户端 '+esc(data.build||''):out(data.source,'本期资讯')} ${data.idSource?out(data.idSource,'补充来源'):''} ${item.pictureSource?out(item.pictureSource,'配图出处'):''}</p>
          ${item.id?`<p>物品编号 ${item.id}${choices.length?'　模型来自国服正式服客户端':''}</p>`:''}
        </details>
      </div>
      <div class="facts">
        <small>${title(edition)}商栈　/　${esc(item.type)}</small>
        <h1>${supplements.has(item.id)?icon(item):''}${esc(label(item))}</h1>
        <div class="value">${price(item)}${r?'':'<span>商贩标币</span>'} ${status(item)}</div>
        ${item.use?`<p class="toy-use">使用：${esc(item.use)}</p>`:''}
        ${wearable?'<button type="button" class="btn btn-primary" id="tryOn" aria-haspopup="dialog">'+(item.bundle?'试穿所选部件':'角色试穿')+'</button><p role="status" id="tryHint"></p>':''}
        <p>${r?(item.note?'旅行者日志奖励，无需购买。':'完成该期旅行者日志活动，填满进度条后领取。无需购买。'):
        (item.shop==='国服专属'?'国服专属商栈':item.shop?'特别分销商':'常规商栈 · 暴风城、奥格瑞玛')}${edition<current()?'　该期已结束。':''}</p>
        ${issues.map(s=>`<p class="help">${esc(s)}</p>`).join('')}
        ${pieces?.length?`<h3>${item.type==='军械'?'包含物品':'套装部件'} · ${pieces.length}</h3><ul class="parts">${pieces.map(s=>'<li>'+s+'</li>').join('')}</ul>`:''}
        ${comparison(item)}
        ${data.rewardOnly&&earlier(edition)?`<a class="btn btn-secondary" data-previous href="${link(earlier(edition))}">查看 ${title(earlier(edition))} 商栈</a>`:`<a class="btn btn-secondary" href="${link(edition)}?all">${data.rewardOnly?'返回奖励预告':'查看全部'}</a>`}
      </div></div>`;
    switchView('detail');
    const demo=id('flat').querySelector('.toy-demo');
    if(demo) {
      const video=demo.querySelector('video');
      demo.ontoggle=()=>{if(!demo.open)video.pause()};
      video.addEventListener('playing',()=>track('shop_demo'),{once:true});
    }
    if(wearable) {
      const button=id('tryOn');
      button.onclick=async()=>{
        if(button.dataset.loading) return;
        button.dataset.loading='1';
        id('tryHint').textContent='正在打开试衣间…';
        try {
          const {openRoom}=await import('./wardrobe/room.js?v=20261225.7');
          if(id('tryOn')!==button||id('detail').hidden) return;
          id('tryHint').textContent='';
          if(stage) id('openModel').click();
          button.focus({preventScroll:true});
          const target=item.bundle?selected():item;
          openRoom(target.id,label(target),'商栈',new URLSearchParams(location.hash.split('?')[1]).get('look'),track);
        } catch {
          if(id('tryOn')===button) id('tryHint').textContent='试衣间暂时无法打开，请重试。';
        } finally { delete button.dataset.loading; }
      };
      if(location.hash.endsWith('?try')||new URLSearchParams(location.hash.split('?')[1]).has('look')) button.click();
    }
    id('flat').querySelector('.full')?.addEventListener('click',()=>enlarge(item));
    if (choices.length) {
      id('openModel').onclick=()=>{if(demo)demo.open=false;toggleModel(item,selected())};
      if(id('piecePicker')) id('piecePicker').onchange=()=>{
        stopModel();
        toggleModel(item,selected());
      };
      id('modelTools').onclick=event=>{
        const key=event.target.dataset;
        if (key.scale) stage?.zoom(Number(key.scale));
        if ('restore' in key && stage) resetView(selected());
      };
    }
  }
  function retry(){
    return '<div class="empty"><h2>清单读取失败</h2><p>请检查连接后重试。</p><button type="button" class="btn btn-secondary" data-retry>重新读取</button></div>';
  }
  function route(reloaded=false) {
    id('detail').querySelector('.toy-demo video')?.pause();
    id('wardrobe')?.close();
    if(zoom.open) zoom.close();
    stopModel();
    const hash=location.hash||'#shop', parts=hash.split('?')[0].split('/');
    if (previous && !id('catalog').hidden) memory.set(edition,{filter:{...f},top:window.scrollY,focus:previousFocus});
    const goHome=parts[0]==='#home';
    edition=/^20\d\d-(0[1-9]|1[0-2])$/.test(parts[1]) ? parts[1] : current();
    const data=catalog.get(edition);
    const saved=memory.get(edition);
    let toList=false, focusHref;
    if (goHome&&live) return location.replace('/#/home');
    if (goHome) home();
    else if (!data) {
      switchView('load');
      id('load').innerHTML=months.includes(edition) ? retry() : noMonth(edition);
    } else if (parts[2]) {
      const row=[...data.rewards,...data.items].find(i=>encodeURIComponent(keyOf(i))===parts[2]||(i.archiveKey&&encodeURIComponent(i.archiveKey)===parts[2]));
      if (row) { detail(data,row); if(!reloaded) track('shop_detail'); }
      else {
        switchView('load');
        const canRetry=monthlyFiles.includes(edition) && !models.size && /^\d+$/.test(parts[2]);
        id('load').innerHTML=`<div class="empty">${canRetry?'外观资料未读取完整，暂时无法定位这件商品。<button type="button" class="link" data-retry>重新加载</button>':'该期没有找到这件商品。'} <a href="${link(edition)}">返回当期清单</a></div>`;
      }
    } else {
      const returning=previous?.startsWith(link(edition)+'/')&&!hash.endsWith('?all');
      if(!reloaded) f=returning&&saved ? saved.filter : defaults();
      if(reloaded && ((f.scope==='3d'&&!data.items.some(hasModel))||(f.scope==='try'&&!data.items.some(canTry)))) f.scope='';
      if (!returning&&hash.endsWith('?return')&&data.items.some(i=>i.status==='返场')) f.scope='返场';
      if (!returning&&hash.endsWith('?3d')&&data.items.some(hasModel)) f.scope='3d';
      if (!returning&&hash.endsWith('?try')&&data.items.some(canTry)) f.scope='try';
      if (!returning&&hash.endsWith('?hands')&&data.items.some(i=>category(i)==='武器与副手')) f.category='武器与副手';
      list(data);
      if(!reloaded) {
        track('shop_month');
        if(data.rewardOnly)track('shop_preview');
        else if(data.provisional)track('shop_provisional');
        else if(data.auto)track('shop_official');
      }
      toList=returning&&saved;
      if (toList) focusHref=saved.focus;
    }
    previous=hash;
    previousFocus=null;
    id('main').focus({preventScroll:true});
    if (focusHref) Array.from(id('main').querySelectorAll('a')).find(a=>a.hash===focusHref)?.focus({preventScroll:true});
    if(!toList&&hash.endsWith('?hands')&&!id('catalog').hidden) id('tools').scrollIntoView();
    else window.scrollTo(0,toList?saved.top:0);
  }
  async function load() {
    if (loadInProgress) return;
    loadInProgress=true;
    const retryingView=!id('detail').hidden||!id('catalog').hidden;
    switchView('load');
    id('load').textContent='正在读取商栈清单…';
    warnings=[];
    const statusRequest=live ? fetch(root+'/data/current.json',{cache:'no-cache',signal:AbortSignal.timeout(4500)})
      .then(r=>r.ok?r.json():null).catch(()=>null) : null;
    const resources=fetch(root+'/models.json',{cache:'no-store',signal:AbortSignal.timeout(8500)})
      .then(r=>r.ok?r.json():null).catch(()=>null);
    // Preserve the four releases used by the pinned media index. Fetch the
    // older compact month lists by year, not one request per month.
    const fresh=live ? fetch(root+'/data/monthly.json',{cache:'no-cache',signal:AbortSignal.timeout(4000)})
      .then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>null) : [];
    const keys=[...monthlyFiles,...archives.map(year=>'archive-'+year)];
    const batches=await Promise.all(keys.map(async key=>{
      try {
        const r=await fetch(root+'/data/'+key+'.json',{cache:'no-cache',signal:AbortSignal.timeout(9000)});
        if (!r.ok) throw Error('HTTP '+r.status);
        const data=await r.json();
        const annual=key.startsWith('archive-');
        const rows=annual?data:[data];
        if(!Array.isArray(rows)||!rows.length||rows.some(d=>
          !months.includes(d.month)||
          (annual?(!d.month.startsWith(key.slice(-4)+'-')||monthlyFiles.includes(d.month)):d.month!==key)||
          !Array.isArray(d.rewards)||!d.rewards.length||!d.rewards.every(i=>i.name&&i.type)||
          !Array.isArray(d.items)||!d.items.length||
          !d.items.every(i=>i.name&&i.type&&Number.isInteger(i.price)&&i.price>=0))) throw Error('商品数据不完整');
        return rows;
      } catch (error) {console.warn('无法读取 '+key,error.message);return [];}
    }));
    const values=batches.flat();
    if (months.some(m=>!values.some(d=>d.month===m))) warnings.push('部分月份未能加载，当前仅列出已读取的月单。');
    const extra=await fresh;
    if(!Array.isArray(extra))warnings.push('新月单暂时无法读取，已保留往期。');
    else for(const d of extra)if(d?.auto===true && /^20\d\d-(0[1-9]|1[0-2])$/.test(d.month) &&
      d.month>'2026-12' && Array.isArray(d.rewards)&&d.rewards.length && Array.isArray(d.items)&&d.items.length) values.push(d);
    const state=await statusRequest;
    supplements.clear();
    for(const id of state?.art||[])if(Number.isSafeInteger(id)&&id>0)supplements.add(id);
    if(state?.month===current()){
      const active=values.find(d=>d.month===state.month);
      if(active)active.checkedAt=state.checkedAt;
      else if(state.stage==='preview' && state.rewards?.length) {
        const [,m,d]=state.startsOn.split('-');
        values.push({...state,auto:true,rewardOnly:true,items:[],
          availableFrom:state.startsOn<new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()) ?
            '商品仍待核对，实际供应以游戏内为准' : (state.estimated?'预计 ':'')+Number(m)+' 月 '+Number(d)+' 日更新，实际开放时间以游戏内为准'});
      } else if(state.stage==='official'||state.stage==='provisional')warnings.push('商栈正在更新，请重新读取。');
    }
    catalog.clear();
    restricted.clear();
    models.clear();
    clips.clear();
    fitting.clear();
    posters.clear();
    icons.clear();
    const available=await resources;
    for(const id of supplements){icons.add(id);posters.add(id);models.add(id);}
    if(!['ids','posters','clips','tryOn','icons','pastIcons','archive'].every(k=>Array.isArray(available?.[k])&&available[k].length))
      warnings.push('外观资源加载不完整，3D、动态预览或角色试穿暂时不可用。商品和价格仍可查看。');
    if (Array.isArray(available?.restricted)) for (const id of available.restricted) restricted.add(id);
    if (Array.isArray(available?.tryOn)) for (const itemId of available.tryOn) fitting.add(itemId);
    if (Array.isArray(available?.ids)) for (const itemId of available.ids) models.add(itemId);
    if (Array.isArray(available?.clips)) for (const itemId of available.clips) if(models.has(itemId)) clips.add(itemId);
    if (Array.isArray(available?.posters)) for (const itemId of available.posters) posters.add(itemId);
    if (Array.isArray(available?.icons)) for (const itemId of available.icons) icons.add(itemId);
    values.filter(Boolean).forEach(data=>catalog.set(data.month,data));
    // These are icon references only. Keep matching, prices and artwork filters unchanged.
    if(Array.isArray(available?.pastIcons)) for(const [month,index,iconId] of available.pastIcons) {
      const item=catalog.get(month)?.items[index];
      if(item&&!item.id&&!item.image&&Number.isSafeInteger(iconId)&&iconId>0) item.archiveIcon=iconId;
    }
    const uses=new Map(available?.toys||[]);
    for(const [month,index,itemId,name,clientName,price,type] of available?.matches||[]){
      const item=catalog.get(month)?.items[index];
      if(!item||item.name!==name||item.type!==type||item.price!==price||item.id&&item.id!==itemId)continue;
      item.archiveKey=keyOf(item);
      item.id=itemId;
      if(name!==clientName)item.clientName=clientName;
    }
    // The preview server checks the exact month, row, name, type and GLB before publishing this mapping.
    if(Array.isArray(available?.archive)) for(const [month,index,itemId,view,variant,clientType,pieces] of available.archive) {
      const data=catalog.get(month);
      const item=index<0?data?.rewards[-1-index]:data?.items[index];
      if(!item||item.id&&item.id!==itemId) continue;
      if(Array.isArray(pieces)&&pieces.length>1){
        if(!pieces.every(p=>models.has(p.itemId)))continue;
        item.bundle=true;
        item.pieces=pieces;
      }else if(!models.has(itemId))continue;
      item.archiveKey??=keyOf(item);
      item.id=itemId;
      if(variant) item.variant=variant;
      if(clientType) item.type=clientType;
      if(['front','back','front2'].includes(view)) item.outfit=view;
    }
    // Preserve the original hash and search terms even when the client
    // corrects the article's name or slot.
    for(const [month,index,id,name,clientName,type] of available?.clientRows||[]){
      const d=catalog.get(month);
      const item=index<0?d?.rewards[-1-index]:d?.items[index];
      if(!item||item.name!==name||(item.id&&item.id!==id))continue;
      item.archiveKey??=keyOf(item);
      item.id=id;
      if(type)item.type=type;
      if(clientName!==name)item.clientName=clientName;
    }
    // Only reuse a verified appearance by item ID, never by name or price.
    const byId=new Map();
    for(const d of catalog.values()) {
      for(const item of [...d.rewards,...d.items]) {
        if(!item.id)continue;
        const info=byId.get(item.id)||{};
        for(const k of ['pieces','outfit','bundle','variant','archiveKey'])
          if(item[k]!==undefined&&info[k]===undefined)info[k]=item[k];
        if(item.image&&!info.image) {
          info.image=item.image;
          info.caption=item.caption||(/图中|合影/.test(item.note||'')?'图片中包含多件外观。':'');
          info.pictureSource=item.pictureSource||d.source;
        }
        byId.set(item.id,info);
      }
    }
    for (const d of catalog.values()) for (const item of [...d.rewards,...d.items]) {
      // Six reviewed client exports include a human body. Reuse the existing
      // sample caption and framing only when that exact supplement is loaded.
      if(supplements.has(item.id) && [288203,270288,274628,279436,274058,288217].includes(item.id)){
        item.outfit='front';
        item.archiveKey=keyOf(item);
      }
      const info=byId.get(item.id);
      if(!info)continue;
      if(item.type==='玩具'&&uses.has(item.id)){
        item.use=uses.get(item.id);
        if(models.has(item.id))item.archiveKey??=keyOf(item);
        const art=toyArt.get(item.id);
        if(art){
          item.image='https://bnetcmsus-a.akamaihd.net/cms/content_entry_media/'+art[1]+'.png';
          item.caption='官方展示图 · '+art[2];
          item.pictureSource='https://worldofwarcraft.blizzard.com/en-us/news/'+art[0];
        }else if(info.image){
          item.image=info.image;
          item.pictureSource=info.pictureSource;
          item.caption=item.id===206347?'官方展示图 · 变身后的两种假人外观':'官方展示图 · 展示架与水枪效果';
        }
      }
      if (info.pieces&&!item.pieces) {item.pieces=info.pieces;if(info.bundle)item.bundle=true}
      if(monthlyFiles.includes(d.month))continue;
      for(const k of ['outfit','variant'])if(info[k])item[k]=info[k];
      if(info.archiveKey)item.archiveKey=keyOf(item);
      if(!item.image&&info.image){item.image=info.image;item.caption=info.caption;item.pictureSource=info.pictureSource}
    }
    loadInProgress=false;
    route(retryingView && previous===(location.hash||'#shop'));
  }
  id('month').onchange=e=>{location.hash=link(e.target.value)};
  function refresh() {
    f.q=id('search').value;
    f.photos=id('photos').checked;
    f.sort=id('sort').value;
    f.category=id('category').value;
    f.limit=48;
    filter();
  }
  for(const name of ['category','photos','sort']) id(name).onchange=()=>refresh();
  id('search').oninput=()=>refresh();
  id('main').addEventListener('click',e=>{
    const action=e.target.closest('a,button');
    if (!action) return;
    if (action.closest('[data-previous]'))track('shop_previous');
    if (action.matches('[data-retry]')) return load();
    if (action.matches('a')&&!id('catalog').hidden) previousFocus=action.hash;
    if (action.id==='reset'||action.id==='clear') {
      f=defaults();
      list(catalog.get(edition));
      id('search').focus();
    } else if (action.hasAttribute('data-scope')) {
      f.scope=action.dataset.scope;
      f.limit=48;
      filter(true);
    } else if (action.id==='more') {
      const count=f.limit;
      f.limit+=48;
      filter();
      id('items').querySelectorAll('.good')[count]?.focus();
    }
  });
  window.addEventListener('hashchange',()=>{if (!loadInProgress) route()});
  function checkMonth() {
    if (!loadInProgress&&edition!==current()&&['','#home','#shop'].includes(location.hash)) load();
  }
  window.addEventListener('pageshow',e=>{if (e.persisted) checkMonth()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) checkMonth()});
  load();
})();
