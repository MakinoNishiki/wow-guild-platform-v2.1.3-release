(() => {
  'use strict';
  const campaigns = document.getElementById('homeCampaigns');
  const modules = document.getElementById('homeModules');
  // The HTML catalog is not the operator's selection. Wait for the first snapshot.
  modules.hidden = true;
  document.getElementById('iaLibraryLink')?.addEventListener('click', event => {
    if (!event.defaultPrevented) {
      try { window.WBTrack?.event('library_entry'); } catch { /* Preserve the link when tracking is offline. */ }
    }
  });
  // Keep native links for modifier keys. These card actions are not top-level tab clicks.
  modules.addEventListener('click', event => {
    const card = event.target.closest('a[data-home-module]');
    if (!card || card.hidden || modules.hidden || event.defaultPrevented) return;
    const key = card.dataset.homeModule;
    if (key !== 'drops' && key !== 'ranks') return;
    try {
      if (key === 'drops') window.WBTrack?.event('home_drops_click');
      else window.WBTrack?.event('home_rankings_click');
    } catch { /* Tracking must not block navigation. */ }
    if (window.iaPlainClick?.(event) && typeof iaSetHash === 'function') {
      event.preventDefault();
      iaSetHash(key === 'drops' ? '#/lootdrop' : '#/rankings');
      iaApplyRoute();
    }
  });
  const retryModules = document.createElement('button');
  retryModules.className = 'btn btn-sm';
  retryModules.textContent = '重新读取首页功能卡';
  retryModules.onclick = refresh;
  const headlines = document.getElementById('homeHeadlines');
  const visible = () => document.getElementById('page-home').classList.contains('active') && !document.hidden;
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  let selected, banners = [], timer, campaignsPending, newsPending, exposureTimer, observer, lastRender, newsRender;
  let watchCurrentBanner;
  const seen = new Set();
  function track(event, banner, position) {
    window.WBTrack?.event(event, {slot:banner.slot, position, campaign:banner.id, revision:banner.revision,
      destination:new URL(banner.target, location.origin).origin === location.origin ? 'internal' : 'external'});
  }
  function stopExposure() {
    clearTimeout(exposureTimer);
    observer?.disconnect();
    observer = null;
  }
  function watchExposure(link, banner, position) {
    const key = banner.id + ':' + banner.revision;
    if (!visible() || seen.has(key)) return;
    observer = new IntersectionObserver((entries, source) => {
      if (source !== observer) return;
      clearTimeout(exposureTimer);
      if (entries.at(-1).intersectionRatio < 0.5 || !visible()) return;
      exposureTimer = setTimeout(() => {
        if (!visible() || !link.isConnected || banner.end <= Date.now() || source !== observer) return;
        seen.add(key);
        track('home_banner_visible', banner, position);
        stopExposure();
      }, 1000);
    }, {threshold:0.5});
    observer.observe(link);
  }
  function drawBanners() {
    const live = banners.filter(b => b.end > Date.now());
    const banner = live.find(b => b.id === selected) || live[0];
    const signature = JSON.stringify([banner?.id, live]);
    if (signature === lastRender) return;
    lastRender = signature;
    stopExposure();
    watchCurrentBanner = null;
    campaigns.replaceChildren();
    campaigns.hidden = !banner;
    if (!banner) { selected = null; return; }
    if (selected !== banner.id) selected = null;
    const position = live.indexOf(banner) + 1;
    const target = new URL(banner.target, location.origin);
    const external = target.origin !== location.origin;
    const sponsor = banner.kind === '商务合作';
    const link = node('a', undefined, 'event-banner');
    link.href = target.href;
    if (external) { link.target = '_blank'; link.rel = sponsor ? 'sponsored noopener noreferrer' : 'noopener noreferrer'; }
    const openBanner = event => {
      if (banner.end > Date.now()) track('home_banner_click', banner, position);
      else { event.preventDefault(); drawBanners(); refresh(); }
    };
    link.onclick = openBanner;
    link.onauxclick = event => { if (event.button === 1) openBanner(event); };
    const img = node('img'); img.src = banner.img; img.alt = ''; img.fetchPriority = 'high';
    const copy = node('div', undefined, 'event-copy');
    copy.append(node('small', sponsor ? '广告 · 商务合作' : external ? '站外推荐' : '自营推荐'), node('strong', banner.name),
      node('span', external ? target.hostname + ' · 新窗口打开 ↗' : banner.target === '/trial/' ? '进入职业与专精测试 →' : '查看活动 →'));
    link.append(img, copy); campaigns.append(link);
    watchCurrentBanner = () => watchExposure(link, banner, position);
    watchCurrentBanner();
    if (live.length < 2) return;
    const tabs = node('div', undefined, 'event-selector'); tabs.setAttribute('role','group'); tabs.setAttribute('aria-label','切换首页活动');
    for (const item of live) {
      const button = node('button', item.name);
      button.type = 'button'; button.setAttribute('aria-pressed', String(item.id === banner.id));
      button.title = item.name;
      button.onclick = () => { selected = item.id; drawBanners(); campaigns.querySelector('[aria-pressed=true]')?.focus({preventScroll:true}); };
      tabs.append(button);
    }
    campaigns.append(tabs);
  }
  let currentModules;
  function drawModules(configured) {
    currentModules = configured;
    const keys = configured.filter(key => key !== 'replay');
    const planner = keys.indexOf('planner');
    if (window.MasterData?.isSuperadmin()) keys.splice(planner < 0 ? keys.length : planner + 1, 0, 'replay');
    const cards = Array.from(modules.children);
    const visibleCards = keys.map(key => cards.find(card => card.dataset.homeModule === key)).filter(Boolean);
    if (!visibleCards.length) throw Error('首页功能卡配置无效');
    for (const card of cards) card.hidden = !visibleCards.includes(card);
    // Match keyboard navigation to the displayed order without recreating cards or their listeners.
    visibleCards.forEach((card, i) => {
      if (modules.children[i] !== card) modules.insertBefore(card, modules.children[i]);
    });
    modules.style.setProperty('--entry-columns', Math.ceil(visibleCards.length / 2));
    retryModules.remove();
    modules.hidden = false;
    window.WowToken?.pageChanged();
  }
  async function json(path) {
    const response = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw Error('服务暂时无法连接');
    return response.json();
  }
  async function loadCampaigns() {
    let next = 60000;
    try {
      const config = await json('/api/portal/home');
      if (!Array.isArray(config.modules) || !Array.isArray(config.banners)) throw Error('首页配置无效');
      banners = config.banners;
      drawModules(config.modules);
      if (config.nextChange) next = Math.min(next, Math.max(100, Date.parse(config.nextChange) - Date.now() + 50));
    } catch {
      // A refresh failure must not extend the lifetime of a published placement.
      banners = []; next = 15000;
      if (modules.hidden && !retryModules.isConnected) modules.before(retryModules);
    }
    drawBanners();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!visible()) return;
      if (banners.some(b => b.end <= Date.now())) drawBanners();
      refresh();
    }, next);
  }
  const statsIcons = {
    '浏览':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    '点赞':'<path d="M12 20.5 3.7 12.4C-2 6.4 5.9-.7 12 6.2 18.1-.7 26 6.4 20.3 12.4Z"/>',
    '评论':'<path d="M20 15a3 3 0 0 1-3 3H9l-5 3v-4a3 3 0 0 1-2-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/>'
  };
  function headline(item) {
    const row = node('a', undefined, 'headline'); row.href = item.href;
    const retail = item.product === 'retail';
    row.append(node('span', retail ? '正式服' : '无限服', 'edition-pill ' + (retail ? 'retail':'forever')),
      node('strong', item.title), node('small', (item.stage === 'ptr' ? 'PTR 测试中 · ' : '') + item.source + ' · ' + (item.displayDate || item.date.slice(0,10))));
    const stats = node('span', undefined, 'news-stats');
    for (const [label, value] of [['浏览',item.views],['点赞',item.likes],['评论',item.comments]]) {
      const metric = node('span'); metric.title = label; metric.setAttribute('aria-label', label+' '+value);
      metric.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">'+statsIcons[label]+'</svg>';
      metric.append(String(value)); stats.append(metric);
    }
    row.append(stats); return row;
  }
  async function loadNews() {
    try {
      const data = await json('/api/blue-news/latest');
      const signature = JSON.stringify(data.items);
      if (signature === newsRender) return;
      newsRender = signature;
      headlines.replaceChildren(...data.items.map(headline));
      if (!data.items.length) headlines.append(node('p','暂无已发布蓝帖。'));
    } catch {
      if (!headlines.querySelector('.headline')) {
        const retry = node('button','重新读取','btn btn-sm'); retry.onclick = loadNews;
        headlines.replaceChildren(node('p','暂时无法读取蓝帖。'), retry);
      }
    }
  }
  function refresh() {
    if (!visible()) return;
    if (!campaignsPending) campaignsPending = loadCampaigns().finally(() => { campaignsPending = null; });
    if (!newsPending) newsPending = loadNews().finally(() => { newsPending = null; });
    return Promise.all([campaignsPending,newsPending]);
  }
  function pageChanged() {
    if (!visible()) { stopExposure(); return; }
    if (!observer) watchCurrentBanner?.();
    refresh();
  }
  window.PortalHome = {refresh, pageChanged, syncAccess: () => currentModules && drawModules(currentModules)};
  window.addEventListener('portal-config-updated', refresh);
  function resume() {
    stopExposure();
    if (visible()) { watchCurrentBanner?.(); refresh(); }
  }
  window.addEventListener('pagehide', stopExposure);
  window.addEventListener('pageshow', resume);
  document.addEventListener('freeze', stopExposure);
  document.addEventListener('resume', resume);
  document.addEventListener('visibilitychange', resume);
})();
