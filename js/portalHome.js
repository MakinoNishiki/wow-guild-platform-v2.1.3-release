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
  // Before the router starts a native hash link already works. Acknowledge
  // that navigation without intercepting it, including when the user goes back.
  let finishEarly, plannerReady;
  function startEarlyLinks() {
    let label, status, planning=false;
    const planHash = '#/rankings/keystone/plan';
    const main = document.getElementById('mainContent');
    const home = document.getElementById('page-home');
    const ranks = document.getElementById('page-rankings');
    const title = document.getElementById('pageTitle');
    const homeTitle = title.textContent;
    const returnHome = event => {
      if (!planning || !event.target.closest('.ia-brand,[data-ia-tab="home"]')) return;
      event.preventDefault();
      event.stopPropagation();
      location.hash = '#/home';
    };
    const leave = () => {
      window.WBMythicPlanner?.leaveEarly?.();
      delete main.dataset.earlyPlan;
      planning=false;
    };
    const reset = () => {
      if (status) status.replaceWith(label);
      status = label = null;
    };
    const change = () => {
      reset();
      if (planning) {
        if (location.hash === planHash) return;
        leave();
        title.textContent = homeTitle;
        ranks.classList.remove('active');
        home.classList.add('active');
        watchPlan();
        watchCurrentBanner?.();
      }
      if (!location.hash || location.search) return;
      if (location.hash === planHash && window.CnLeaderboards && window.WBMythicPlanner && window.WBMythicPlanMath) {
        // Only the public calculator can run before authentication and the main router.
        title.textContent = ranks.querySelector('[data-page-heading]').textContent;
        main.dataset.earlyPlan = '';
        home.classList.remove('active');
        ranks.classList.add('active');
        planning=true;
        planSeen = false;
        suspend();
        window.CnLeaderboards.show(planHash, {early:true});
        return;
      }
      if (modules.hidden) return;
      const target = [...modules.querySelectorAll('a[data-home-module]:not([hidden])')]
        .find(a => a.href === location.href);
      label = target?.querySelector('.home-entry-desc');
      if (!label) return;
      status = document.createElement('div');
      status.className = 'home-entry-desc';
      status.setAttribute('role', 'status');
      label.replaceWith(status);
      status.textContent = '正在打开…';
    };
    window.addEventListener('hashchange', change);
    document.addEventListener('click', returnHome, true);
    plannerReady = () => { if (location.hash === planHash) change(); };
    // DOMContentLoaded may precede account restoration. The actual first route owns the handoff.
    finishEarly = () => {
      window.removeEventListener('hashchange', change);
      document.removeEventListener('click', returnHome, true);
      reset();
      if (planning && (!ranks.classList.contains('active') || location.hash !== planHash)) leave();
      delete main.dataset.earlyPlan;
      plannerReady = finishEarly = null;
    };
  }
  // Keep native links for modifier keys. These card actions are not top-level tab clicks.
  modules.addEventListener('click', event => {
    const card = event.target.closest('a[data-home-module]');
    if (!card || card.hidden || modules.hidden || event.defaultPrevented) return;
    const key = card.dataset.homeModule;
    if (key !== 'drops' && key !== 'ranks' && key !== 'keystone') return;
    try {
      if (key === 'drops') window.WBTrack?.event('home_drops_click');
      else if (key === 'keystone') window.WBTrack?.event('home_keystone_click');
      else window.WBTrack?.event('home_rankings_click');
    } catch { /* Tracking must not block navigation. */ }
    if (window.iaPlainClick?.(event) && typeof iaSetHash === 'function') {
      event.preventDefault();
      iaSetHash(key === 'keystone' ? card.hash : key === 'drops' ? '#/lootdrop' : '#/rankings');
      iaApplyRoute();
    }
  });
  const readingTools = document.getElementById('wbToolsLoading');
  const retryModules = document.createElement('button');
  retryModules.className = 'btn btn-sm';
  retryModules.textContent = '重新读取首页功能卡';
  retryModules.onclick = refresh;
  const headlines = document.getElementById('homeHeadlines');
  const visible = () => document.getElementById('page-home').classList.contains('active') && !document.hidden;
  // 个人排布可能移除规划器卡。观察真正渲染的卡片，每次离开首页才重置曝光。
  const planCard = modules.querySelector('a[data-home-module="keystone"]');
  let planSeen = false, planObserver, planTimer;
  function stopPlanExposure() {
    clearTimeout(planTimer);
    planObserver?.disconnect();
    planObserver = null;
  }
  function canSeePlan() {
    return !planSeen && planCard?.isConnected && !modules.hidden && !planCard.hidden && visible();
  }
  function watchPlan() {
    if (!canSeePlan()) { stopPlanExposure(); return; }
    if (planObserver || !window.IntersectionObserver) return;
    function observe(entries, source) {
      if (source !== planObserver) return;
      clearTimeout(planTimer);
      if (!canSeePlan() || entries.at(-1).intersectionRatio < .5) return;
      planTimer = setTimeout(() => {
        if (source !== planObserver || !canSeePlan()) return;
        const pending = source.takeRecords();
        if (pending.length) return observe(pending, source);
        planSeen = true;
        stopPlanExposure();
        try { window.WBTrack?.event('home_keystone_view'); } catch {}
      }, 1000);
    }
    try {
      planObserver = new IntersectionObserver(observe, {threshold:.5});
      planObserver.observe(planCard);
    } catch { stopPlanExposure(); }
  }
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
    const img = node('img'); img.alt = ''; img.fetchPriority = 'high';
    // REQ-259 · Only the homepage thumbnail changes. Keep the original for the trial and admin.
    if (banner.img === '/trial/road.png') {
      img.addEventListener('error', () => { img.src = banner.img; }, {once:true});
      img.src = '/assets/brand/home-trial-road.webp';
    } else img.src = banner.img;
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
  let currentModules, campaignGeneration = 0;
  function drawModules(configured) {
    currentModules = configured;
    configured = window.WBHomeTools?.resolve(configured) || configured;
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
    readingTools?.remove();
    retryModules.remove();
    modules.hidden = false;
    watchPlan();
    window.WowToken?.pageChanged();
  }
  async function json(path) {
    const response = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw Error('服务暂时无法连接');
    return response.json();
  }
  let initialUntil = 0;
  async function loadCampaigns(generation, initial) {
    let next = 60000;
    try {
      const config = await json('/api/portal/home');
      if (generation !== campaignGeneration) return;
      if (!Array.isArray(config.modules) || !Array.isArray(config.banners)) throw Error('首页配置无效');
      banners = config.banners;
      drawModules(config.modules);
      if (config.nextChange) next = Math.min(next, Math.max(100, Date.parse(config.nextChange) - Date.now() + 50));
    } catch {
      if (generation !== campaignGeneration) return;
      // A refresh failure must not extend the lifetime of a published placement.
      banners = []; next = 15000;
      readingTools?.remove();
      if (modules.hidden && !retryModules.isConnected) modules.before(retryModules);
    }
    if (initial && currentModules) initialUntil = Date.now() + Math.min(next, 12000);
    drawBanners();
    clearTimeout(timer);
    timer = setTimeout(() => {
      initialUntil = 0;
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
  const products = [...document.querySelectorAll('#homeNews .news-products button')];
  const ptr = document.getElementById('homeNewsPtr');
  const days = document.getElementById('homeNewsDays');
  const summary = document.getElementById('homeNewsSummary');
  const status = document.getElementById('homeNewsStatus');
  const matches = document.getElementById('homeNewsMatches');
  const reset = document.getElementById('homeNewsReset');
  const saved = history.state?.homeNews;
  const filters = {
    product: products.some(b => b.dataset.product === saved?.product) ? saved.product : '',
    ptr: saved?.ptr === true,
    days: [...days.options].some(o => o.value === saved?.days) ? saved.days : ''
  };
  let newsRequest = 0, newsUntil = 0;
  function showSelection() {
    for (const b of products) b.setAttribute('aria-pressed', String(b.dataset.product === filters.product));
    ptr.checked = filters.ptr;
    days.value = filters.days;
    summary.hidden = !filters.product && !filters.ptr && !filters.days;
  }
  function selectNews() {
    showSelection();
    try { history.replaceState({...history.state, homeNews:filters}, ''); } catch { /* Optional back-navigation state. */ }
    readNews(true);
  }
  for (const button of products) button.onclick = () => {
    if (filters.product === button.dataset.product) return;
    filters.product = button.dataset.product;
    newsEvent('news_home_product');
    selectNews();
  };
  ptr.onchange = () => {
    filters.ptr = ptr.checked;
    newsEvent('news_home_ptr');
    selectNews();
  };
  days.onchange = () => {
    filters.days = days.value;
    newsEvent('news_home_days');
    selectNews();
  };
  reset.onclick = () => {
    Object.assign(filters,{product:'',ptr:false,days:''});
    newsEvent('news_home_reset');
    selectNews();
    products[0].focus({preventScroll:true});
  };
  document.getElementById('homeNewsAll').addEventListener('click', () => newsEvent('news_home_all'));
  matches.addEventListener('click', () => newsEvent('news_home_matches'));
  headlines.addEventListener('click', e => {
    if (e.target.closest('.headline')) newsEvent('news_home_article');
  });
  function newsEvent(name) {
    try { window.WBTrack?.event(name); } catch { /* Keep the news usable offline. */ }
  }
  showSelection();
  function readNews(manual = false) {
    if (!manual && newsPending) return newsPending;
    // A new selection supersedes both a background refresh and an older manual request.
    const request = ++newsRequest;
    newsPending = loadNews(request, manual).finally(() => {
      if (request !== newsRequest) return;
      newsPending = null;
      headlines.removeAttribute('aria-busy');
      headlines.style.minHeight = '';
    });
    return newsPending;
  }
  async function loadNews(request, manual) {
    const params = new URLSearchParams();
    if (filters.ptr) params.set('stage','ptr');
    if (filters.days) params.set('days',filters.days);
    const archive = '/blue-news/' + (filters.product ? filters.product+'/' : '') + (params.size ? '?'+params : '');
    if (filters.product) params.set('product',filters.product);
    const url = '/api/blue-news/latest' + (params.size ? '?'+params : '');
    if (manual) {
      newsRender = null;
      headlines.style.minHeight = headlines.offsetHeight+'px';
      headlines.setAttribute('aria-busy','true');
      headlines.replaceChildren(node('div','正在读取蓝帖…','news-empty'));
      matches.hidden = true;
      status.textContent = '';
    }
    try {
      const data = await json(url);
      if (request !== newsRequest) return;
      const signature = JSON.stringify([url,data.total,data.items]);
      if (!Array.isArray(data.items) || (params.size && (!Number.isSafeInteger(data.total) ||
          data.items.length !== Math.min(15, data.total)))) throw Error('蓝帖列表不完整');
      // A valid response may arrive before both pageshow and the initial route.
      newsUntil = visible() ? Date.now() + 12000 : 0;
      if (signature === newsRender) return;
      const rows = data.items.map(headline);
      headlines.replaceChildren(...rows);
      matches.hidden = !params.size || !rows.length;
      if (params.size) {
        matches.href = archive;
        status.textContent = data.total > rows.length ? '共 '+data.total+' 篇，首页提供最新 '+rows.length+' 篇' : '共 '+data.total+' 篇';
      }
      if (!rows.length) {
        headlines.append(node('div',params.size ? '当前条件下暂无蓝帖，试试放宽筛选范围。' : '暂无已发布蓝帖。','news-empty'));
        if (manual && params.size) newsEvent('news_home_empty');
      }
      newsRender = signature;
    } catch {
      if (request !== newsRequest) return;
      newsUntil = 0;
      if (newsRender) return;
      const message = node('div','暂时无法读取蓝帖。','news-empty');
      const retry = node('button','重新读取','btn btn-sm');
      retry.onclick = () => {
        newsEvent('news_home_retry');
        days.focus({preventScroll:true});
        readNews(true);
      };
      message.append(retry);
      headlines.replaceChildren(message);
      if (manual) newsEvent('news_home_error');
    }
  }
  function requestCampaigns(initial = false) {
    if (!campaignsPending) {
      const generation = campaignGeneration;
      campaignsPending = loadCampaigns(generation, initial).finally(() => {
        if (generation === campaignGeneration) campaignsPending = null;
      });
    }
  }
  const publicHome = () => location.pathname === '/' && !location.search && (!location.hash || location.hash === '#/home');
  let routed = false;
  const canReadHome = () => visible() && (routed || publicHome());
  function refresh(landing = false) {
    if (!canReadHome()) return;
    // Coalesce only the first route and pageshow. Explicit reloads and editor
    // readbacks always reach the source, even just after startup.
    if (landing !== true || Date.now() >= initialUntil) requestCampaigns();
    if (landing !== true || Date.now() >= newsUntil) readNews();
    return Promise.all([campaignsPending,newsPending]);
  }
  function pageChanged() {
    routed = true;
    finishEarly?.();
    if (!document.getElementById('page-home').classList.contains('active')) planSeen = false;
    watchPlan();
    if (!visible()) { initialUntil = newsUntil = 0; stopExposure(); return; }
    if (!observer) watchCurrentBanner?.();
    refresh(true);
  }
  window.PortalHome = {refresh, pageChanged, canReadHome, plannerReady: () => plannerReady?.(), syncAccess: () => currentModules && drawModules(currentModules)};
  window.addEventListener('portal-config-updated', ({detail}) => {
    if (Array.isArray(detail?.modules)) {
      // The home tab is hidden while saving. Adopt the verified order before returning
      // and prevent a prior request (including its failure handler) from reverting it.
      initialUntil = 0;
      campaignGeneration++;
      campaignsPending = null;
      drawModules(detail.modules);
    }
    refresh();
  });
  function suspend() {
    stopExposure();
    stopPlanExposure();
  }
  function resume(event) {
    suspend();
    watchPlan();
    if (visible()) { watchCurrentBanner?.(); refresh(event?.type === 'pageshow' && !event.persisted); }
  }
  // Only start early for an unambiguous public home entry. Deep links, login
  // callbacks and previews keep the route-driven start. No second source of tools.
  if (publicHome() && document.readyState === 'loading' && visible()) {
    startEarlyLinks();
    requestCampaigns(true);
    readNews();
  } else if (location.pathname === '/' && !location.search && location.hash === '#/rankings/keystone/plan'
      && document.readyState === 'loading') {
    startEarlyLinks();
  }
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  document.addEventListener('freeze', suspend);
  document.addEventListener('resume', resume);
  document.addEventListener('visibilitychange', resume);
})();
