// REQ-231. The homepage shelf is independent of the portal, news and full 3D viewer.
(() => {
  'use strict';
  const root = document.getElementById('homeTradingPost');
  const page = document.getElementById('page-home');
  if (!root || !page) return;
  const base = '/trading-post/';
  const month = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'});
  const current = () => month.format(new Date());
  const active = () => page.classList.contains('active') && !document.hidden;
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
    a.href = base+path;
    a.dataset.shopEntry = target;
    return a;
  };
  function track(event, props) {
    try { window.WBTrack?.event(event, props); } catch { /* Keep links usable. */ }
  }
  function click(event) {
    const a = event.target.closest('a[data-shop-entry]');
    if (!event.defaultPrevented && a && active() && a.origin === location.origin && a.pathname === base) {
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
  function render(key, data, assets) {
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
      if (poster) covers.push([base+'models/'+poster+'.jpg', partial(item)]);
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
    copy.append(gift,node('h3','',label(reward)),node('p','','填满本月进度条即可领取'),node('span','','查看外观 →'));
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
    const date = node('small','tp-month',key.slice(0,4)+' 年 '+Number(key.slice(5))+' 月');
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
  function fallback() {
    root.replaceChildren(root.querySelector('h2'),node('small','tp-month','本月清单待更新'),link('all','','查看往期'));
  }
  async function load(key) {
    requested = key;
    try {
      const [data, assets] = await Promise.all([read('data/'+key+'.json',8000),read('models.json',3000).catch(()=>null)]);
      if (requested !== key || key !== current()) return;
      if (data?.month !== key || !data.rewards?.[0]?.name || !Array.isArray(data.items) ||
          !data.items.every(i => i?.name && i.type && Number.isInteger(i.price) && i.price >= 0)) throw Error('月份或商品不完整');
      render(key,data,assets);
      watch();
    } catch {
      if (requested === key) fallback();
    } finally {
      if (requested === key) requested = null;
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
    if (displayed && displayed !== key) {
      stopWatching();
      displayed = null;
      fallback();
    }
    if (!displayed && requested !== key) load(key);
    else watch();
    // Local clock check only. Retry missing months periodically while the homepage is visible.
    wakeup = setTimeout(sync,displayed ? 60000 : 300000);
  }
  new MutationObserver(sync).observe(page,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('freeze',pause);
  document.addEventListener('resume',sync);
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',event => { if (event.persisted) seen = false; sync(); });
  sync();
})();
