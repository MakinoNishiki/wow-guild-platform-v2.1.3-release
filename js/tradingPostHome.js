// REQ-231. The homepage shelf is independent of the portal, news and full 3D viewer.
(() => {
  'use strict';
  const root = document.getElementById('homeTradingPost');
  const page = document.getElementById('page-home');
  if (!root || !page) return;
  const base = '/trading-post/';
  const entry = '/library/trading-post/';
  const month = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'});
  const current = () => month.format(new Date());
  // Before routing, #page-home is active even on a deep link or sign-in callback.
  const active = () => (window.PortalHome?.canReadHome?.() ??
    (page.classList.contains('active') && !document.hidden)) &&
    document.getElementById('authOverlay')?.style.display !== 'flex';
  const hosts = new Set(['https://i.17173cdn.com','https://wow.res.netease.com','https://nie.res.netease.com']);
  const partialIds = new Set([274051,274056,262838,262843,262820,262825]);
  const label = item => item.name.replace(/^(套装|军械)：/,'');
  const keyOf = item => String(item.id || [item.shop || '常规',item.type,item.name].join('-'));
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const link = (target, path, text) => {
    const a = node('a', 'tp-'+target, text);
    a.href = entry+path;
    a.dataset.shopEntry = target;
    return a;
  };
  function track(event, props) {
    try { window.WBTrack?.event(event, props); } catch { /* Keep links usable. */ }
  }
  function click(event) {
    const a = event.target.closest('a[data-shop-entry]');
    if (!event.defaultPrevented && a && active() && a.origin === location.origin && a.pathname === entry) {
      track('shop_entry', {target:a.dataset.shopEntry});
    }
  }
  root.addEventListener('click', click);
  root.addEventListener('auxclick', event => { if (event.button === 1) click(event); });

  let seen = false, observer, exposure, wakeup, requested, displayed;
  function stopWatching() {
    clearTimeout(exposure);
    observer?.disconnect();
    observer = null;
  }
  function watch() {
    if (seen || observer || !active() || !displayed || !window.IntersectionObserver) return;
    function observe(entries, source) {
      if (source !== observer) return;
      clearTimeout(exposure);
      if (!active() || entries.at(-1).intersectionRatio < .5) return;
      exposure = setTimeout(() => {
        if (source !== observer || !active() || !root.isConnected || displayed !== current()) return;
        const pending = source.takeRecords();
        if (pending.length) return observe(pending,source);
        seen = true;
        stopWatching();
        track('shop_visible', {});
      }, 1000);
    }
    try {
      observer = new IntersectionObserver(observe, {threshold:.5});
      observer.observe(root);
    } catch { stopWatching(); }
  }

  function articleImage(url) {
    if (!url) return '';
    try {
      const src = new URL(url,location.origin+base);
      if (hosts.has(src.origin) || (src.origin === location.origin && src.pathname.startsWith(base))) return src.href;
    } catch { /* Use a local poster when possible. */ }
    return '';
  }
  // Four seasons, with lightweight original line art from the approved B proof.
  const palette=['spring','summer','autumn','winter'];
  const season=m=>Math.floor((m%12)/3+3)%4;
  const six=(step,n,shape)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+i*step+' 16 16)">'+shape+'</g>').join('');
  const bloom=six(72,5,'<path d="M16 17C10 13 7 6 13 3L16 5 18 2Q27 6 16 17" fill="#ffb3cd"/><path d="M16 16Q11 8 14 7L16 9 18 6Q21 11 16 16" fill="#f26f97"/><path d="M16 14V9" stroke="#ffe6bc" stroke-width=".9"/>')+
    '<circle cx="16" cy="16" r="3.2" fill="#ffcc66"/><circle cx="15" cy="15" r="1.7" fill="#fff5c8"/>';
  const maple='<path d="M15 25L3 26 5 23 0 16 6 17 5 11 12 16 9 5 14 7 16 0 19 7 23 4 21 16 27 10 26 17 32 15 27 23 29 26 17 25Z" fill="#ff9f32"/><path d="M16 25V2L19 10 22 6 19 19 29 16 25 21 27 24Z" fill="#ed5530"/><path d="M16 31V10M16 23L7 18M16 23L24 18" stroke="#ffe490" fill="none" stroke-width="1.5"/>';
  const ring='<circle cx="16" cy="16" r="11" fill="none" stroke="#b34339" stroke-width="9"/><circle cx="16" cy="15" r="11" fill="none" stroke="#f5f4e5" stroke-width="8"/><circle cx="16" cy="15" r="11" fill="none" stroke="#ff6c45" stroke-width="8" stroke-dasharray="8.64 8.64"/><path d="M12 4Q5 6 4 13M20 4Q24 5 26 10" fill="none" stroke="white" stroke-linecap="round" stroke-width="2"/>';
  const crystal=six(60,6,'<path d="M16 16V1M12 5L16 9 20 5M13 12L16 14 19 12" fill="none" stroke="#b3e1ff" stroke-width="1.8" stroke-linecap="round"/>')+'<circle cx="16" cy="16" r="3" fill="#fff"/>';
  const symbols=[bloom,ring,maple,crystal];
  const group=(i,x,y,scale,angle=0)=>'<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+') translate(-16 -16)">'+symbols[i]+'</g>';
  const paintings=[
    '<path d="M2 31Q16 24 33 6M16 23L14 11M20 20L33 17" stroke="#c18762" stroke-width="2" fill="none"/><path d="M13 25Q6 12 0 18Q4 25 13 25M23 19Q35 21 36 11Q29 10 23 19" fill="#81c878"/>'+group(0,27,9,.54,27)+group(0,11,14,.42,-8)+group(0,21,21,.76,14),
    '<g transform="rotate(-16 16 18)"><ellipse cx="15" cy="20" rx="15" ry="6" fill="#be6923"/><ellipse cx="15" cy="18.5" rx="15" ry="6" fill="#ffdf84"/><path d="M6 18Q5 5 13 5Q23 4 24 17Q17 22 6 18" fill="#ffb637"/><path d="M7 13Q15 16 23 11L24 16Q16 21 6 16Z" fill="#1fbc99"/><path d="M9 10Q12 5 17 7" fill="none" stroke="#fff2a9" stroke-width="2"/></g>'+group(1,27,22,.62,23),
    '<path d="M4 11Q15 21 28 11L29 17 15 23 12 31 5 29 9 20 3 18Z" fill="#bd3826"/><path d="M10 18L8 27 13 29 15 19 24 28 29 24 20 16" fill="#ff6741"/><path d="M10 22L14 24M8 25L13 27M21 24L26 20M23 26L28 22" stroke="#ffe091" stroke-width="1.8"/>'+group(2,19,11,.76,19)+group(2,5,16,.34,-45),
    '<path d="M13 21L4 16M27 21L33 16" stroke="#c4814d" stroke-width="2"/><ellipse cx="18" cy="24" rx="10" ry="8" fill="#b5d9ef"/><circle cx="17" cy="23" r="8" fill="#fbffff"/><path d="M10 17Q17 20 24 16M21 18L25 26" stroke="#ed4b39" stroke-width="3.6"/><circle cx="17" cy="12" r="7" fill="#fafbff"/><path d="M14 13L5 15 14 16" fill="#ff8b32"/><path d="M9 10Q15 -3 24 4L26 10Z" fill="#e9534b"/><path d="M10 9Q18 6 25 10" stroke="#c5edff" stroke-width="3" fill="none"/><g fill="#1c2a42"><circle cx="14" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="17" cy="23" r="1.2"/><circle cx="17" cy="27" r="1.2"/></g><circle cx="25" cy="3" r="2.6" fill="white"/>'+group(3,31,13,.34,25)
  ];
  function seasonDate(key) {
    const m=Number(key.slice(5)),i=season(m);
    const stamp=node('time','tp-month tp-script '+palette[i]);
    stamp.dateTime=key;
    stamp.innerHTML='<svg aria-hidden="true" class="tp-paint" viewBox="0 0 38 34">'+paintings[i]+'</svg>'+
      '<span></span><svg aria-hidden="true" class="tp-swash" viewBox="0 0 118 10" fill="currentColor"><path d="M0 7Q53 -2 118 4Q51 2 9 10L19 6Z"/><path d="M85 6L98 8 114 5Z"/></svg>';
    stamp.querySelector('span').textContent=key.slice(0,4)+' 年 '+m+' 月';
    return stamp;
  }
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  let shownBeforeStart=false;
  function render(key, data, assets, supplements=[]) {
    const ids = field => new Set(Array.isArray(assets?.[field]) ? assets[field].filter(Number.isSafeInteger) : []);
    const models = ids('ids'), posters = ids('posters'), clips = ids('clips'), fitting = ids('tryOn');
    const pieces = i => Array.isArray(i.pieces) ? i.pieces : [];
    const partial = i => pieces(i).length > 0 || partialIds.has(i.id);
    const hasModel = i => models.has(i.id) || pieces(i).some(p => models.has(p.itemId));
    const canTry = i => fitting.has(i.id) || (i.bundle && pieces(i).length && pieces(i).every(p => fitting.has(p.itemId)));
    const hasArtwork = i => posters.has(i.id) || clips.has(i.id);
    const {featured,shortcuts} = window.TradingPostPicks.select(data.items,{partial,hasArtwork,clips,hasModel,canTry});
    const path = '#shop/'+key;
    const detail = item => path+'/'+encodeURIComponent(keyOf(item));
    function artwork(item) {
      const frame = node('div','tp-art');
      const img = node('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.loading = 'lazy';
      const covers = [];
      if (clips.has(item.id)) covers.push([base+'models/'+item.id+'-lit.jpg']);
      const original = articleImage(item.image);
      if (original) covers.push([original]);
      const piece = pieces(item).find(p => posters.has(p.itemId));
      const poster = posters.has(item.id) ? item.id : piece?.itemId;
      if (poster) covers.push([base+(supplements.includes(poster)?'reward-art/':'')+'models/'+poster+'.jpg', partial(item)]);
      function next() {
        const cover = covers.shift();
        if (!cover) { frame.replaceChildren(node('span','tp-missing','暂无外观图')); return; }
        img.src = cover[0];
        if (cover[1]) frame.append(node('span','tp-piece','仅展示'+(piece?.slot || '部件')));
      }
      img.onerror = next;
      frame.append(img);
      next();
      return frame;
    }
    const row = node('div','tp-shelf');
    const reward = data.rewards[0], hero = link('reward',detail(reward));
    const copy = node('div','tp-copy'), gift = node('small');
    gift.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" fill="none" stroke-width="1.6"><path d="M2 8h20v5H2zM4 13v8h16v-8M12 8v13M12 8C11 1 5 1 5 5c0 2 3 3 7 3s7-1 7-3c0-4-6-4-7 3Z"/></svg>';
    gift.append('旅行者日志奖励');
    shownBeforeStart=data.startsOn>today()?data.startsOn:null;
    const note=data.provisional?'商品初录 · 国服供应待核':shownBeforeStart||data.availableFrom?.startsWith('预计')?data.availableFrom:'填满本月进度条即可领取';
    copy.append(gift,node('h3','',label(reward)),node('p','',note),node('span','',hasArtwork(reward)||reward.image?'查看外观 →':'查看详情 →'));
    hero.append(artwork(reward),copy);
    row.append(hero);
    const picks = node('div','tp-picks');
    for (const item of featured) {
      const a = link('pick',detail(item)), meta = node('small');
      if (item.status) meta.append(node('span',item.status === '返场' ? 'tp-returned' : 'tp-first',item.status));
      const price = node('span','tp-price');
      price.setAttribute('aria-label',item.price+' 枚商贩标币');
      price.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17"><path d="M12 1l9.5 5.5v11L12 23l-9.5-5.5v-11Z" fill="#573b1d" stroke="#e7ad47" stroke-width="1.6"/><path d="m12 4 6.5 4v8L12 20l-6.5-4V8z" stroke="#ba842e" fill="none"/><path d="m12 6 1.6 4.3L17 12l-3.4 1.7L12 18l-1.6-4.3L7 12l3.4-1.7z" fill="#ffda80"/></svg>';
      price.append(String(item.price));
      meta.append(price);
      a.append(artwork(item),node('strong','',label(item)),meta);
      picks.append(a);
    }
    if (featured.length) row.append(picks);
    const previews = [];
    if (shortcuts.some(([key]) => key === '3d')) previews.push(' 3D 预览');
    if (shortcuts.some(([key]) => key === 'try')) previews.push('多种族试穿');
    const heading = root.querySelector('h2');
    heading.textContent=data.provisional?'商栈初录':shownBeforeStart?'商栈预告':'本月商栈';
    const date=seasonDate(key);
    root.replaceChildren(heading,date);
    if (previews.length) root.append(node('span','tp-hint','部分商品支持'+previews.join('和')));
    root.append(link('all',path,'查看全部'),row);
    displayed = key;
  }
  async function read(path, timeout) {
    const response = await fetch(base+path,{cache:'no-cache',signal:AbortSignal.timeout(timeout)});
    if (!response.ok) throw Error('商栈资料未就绪');
    return response.json();
  }
  let retryAfter=0, lastKey;
  const lastMonth = key => {
    const [y,m]=key.split('-').map(Number);
    return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
  };
  function forecast(state) {
    const {month:key,startsOn,rewards,previous}=state;
    const reward=rewards[0];
    const art=state.art?.includes(reward.id);
    const route='#shop/'+key;
    const title=root.querySelector('h2');
    title.textContent='商栈预告';
    const row=node('div','tp-shelf');
    const hero=link('reward',route+'/'+reward.id);
    hero.classList.add('tp-teaser');
    const copy=node('div','tp-copy');
    const meta=node('small','','旅行者日志奖励 · '+reward.type);
    if(art){
      const frame=node('div','tp-art'), image=node('img');
      image.alt='';image.decoding='async';image.loading='lazy';
      image.src=base+'reward-art/models/'+reward.id+'.webp';
      image.onerror=()=>{image.onerror=()=>frame.remove();image.src=base+'reward-art/models/'+reward.id+'.jpg';};
      frame.append(image);hero.append(frame);
      const icon=node('img');icon.alt='';icon.src=base+'reward-art/icons/'+reward.id+'.webp';icon.onerror=()=>icon.remove();
      meta.prepend(icon);
    }
    copy.append(meta,node('h3','',reward.name),node('p','','完成当月旅行者日志后领取'),node('span','',art?'查看奖励外观 →':'查看奖励详情 →'));
    hero.append(copy);
    row.append(hero);
    const strip=node('div','tp-release');
    const [,m,d]=startsOn.split('-');
    strip.append(node('span','',startsOn<today()?'商品清单待核对':(state.estimated?'预计 ':'')+Number(m)+' 月 '+Number(d)+' 日更新商品'),
      link('previous','#shop/'+previous,'查看 '+Number(previous.slice(-2))+' 月商栈 →'));
    root.replaceChildren(title,seasonDate(key),link('all',route,'本期详情'),row,strip);
    displayed=key;
    shownBeforeStart=false;
  }
  function fallback(key,error=false,prev=lastMonth(key)) {
    root.querySelector('h2').textContent='本月商栈';
    root.replaceChildren(root.querySelector('h2'),node('small','tp-month',error?'清单暂时无法读取':'商品清单待公布'),link('previous','#shop/'+prev,'查看往期'));
    if(error){
      const retry=node('button','btn btn-sm','重试');retry.type='button';
      retry.onclick=()=>{if(!requested){retry.disabled=true;retryAfter=0;sync();}};
      root.append(retry);
    }
  }
  function stillCurrent(key) {
    if (requested!==key || key!==current()) return false;
    if (active()) return true;
    // The player followed a link during the request. Do not start loading artwork
    // behind the new page. Recheck the month when the player comes back.
    lastKey=null;
    retryAfter=0;
    return false;
  }
  async function load(key) {
    requested=key;
    retryAfter=Date.now()+300000;
    try {
      let state;
      if(key>'2026-12') {
        state=await read('data/current.json',5000);
        if(!stillCurrent(key))return;
        if(state.month!==key)throw Error('商栈月份不符');
        if(state.stage==='preview'){forecast(state);watch();return;}
        if(state.stage==='waiting'){fallback(key,false,state.previous);return;}
      }
      const [data, assets] = await Promise.all([read('data/'+key+'.json',8000),read('models.json',3000).catch(()=>null)]);
      if (!stillCurrent(key)) return;
      if (data?.month !== key || !data.rewards?.[0]?.name || !Array.isArray(data.items) || !data.items.length ||
          !data.items.every(i => i?.name && i.type && Number.isInteger(i.price) && i.price >= 0)) throw Error('月份或商品不完整');
      const index=assets||{};
      for(const kind of ['ids','posters'])index[kind]=[...(index[kind]||[]),...(state?.art||[])];
      render(key,data,index,state?.art);
      if(!data.provisional) retryAfter=Infinity;
      watch();
    } catch {
      if(stillCurrent(key) && !displayed)fallback(key,true);
    } finally {
      if(requested===key)requested=null;
    }
  }
  function pause() {
    clearTimeout(wakeup);
    stopWatching();
  }
  function sync() {
    clearTimeout(wakeup);
    if (!page.classList.contains('active')) seen = false;
    if (!active()) { pause(); return; }
    const key = current();
    if ((displayed && displayed !== key) || (requested && requested!==key) || (shownBeforeStart && today()>=shownBeforeStart)) {
      stopWatching();
      displayed = null;
      requested=null;retryAfter=0;shownBeforeStart=false;seen=false;
      fallback(key);
    }
    if (requested !== key && (key!==lastKey || Date.now()>=retryAfter)) {lastKey=key;load(key);}
    else watch();
    // Local clock check only. Retry missing months periodically while the homepage is visible.
    wakeup = setTimeout(sync,60000);
  }
  // The sign-in overlay is parsed after the early home widgets.
  function watchSignIn() {
    const overlay=document.getElementById('authOverlay');
    if (overlay) new MutationObserver(sync).observe(overlay,{attributes:true,attributeFilter:['style']});
    sync();
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',watchSignIn,{once:true});
  else watchSignIn();
  new MutationObserver(sync).observe(page,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('freeze',pause);
  document.addEventListener('resume',sync);
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',event => { if (event.persisted) seen = false; sync(); });
  sync();
})();
