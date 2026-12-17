(() => {
  'use strict';

  const minute = 60_000;
  const retail = 'wow_mainline';
  const home = document.querySelector('#page-home .home-token');
  const menu = document.getElementById('tokenMenu');
  if (!home || !menu) return;
  const summary = menu.querySelector('summary');
  // Both views use the same card markup. Give the second copy its own accessible heading and IDs.
  const detail = home.cloneNode(true);
  detail.querySelectorAll('[id]').forEach(node => { node.id = node.id.replace('homeToken', 'topToken'); });
  detail.setAttribute('aria-labelledby', 'topTokenTitle');
  detail.append(document.getElementById('tokenTrendTemplate').content.cloneNode(true));
  const body = menu.querySelector('.token-menu-body');
  body.prepend(detail);
  function closePanel() {
    menu.open = false;
    summary.focus({ preventScroll:true });
  }
  body.querySelector('.token-sheet-close').addEventListener('click', closePanel);
  function fields(prefix, node) {
    const field = name => document.getElementById(prefix + name);
    return { price:field('Price'), unit:field('Unit'), status:field('Status'), source:node.querySelector('.home-token-meta a'),
      delay:node.querySelector('.token-delay'), time:node.querySelector('.token-time') };
  }
  const main = fields('homeToken', home), panel = fields('topToken', detail);
  const formatGold = new Intl.NumberFormat('zh-CN');
  const formatTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const trend = window.mountWowTokenTrend(detail.querySelector('.token-trend'), formatGold, formatTime, (period, count) => {
    hours = period;
    fitDashboard();
    if (current && count) track('period');
  });
  const markets = detail.querySelectorAll('[data-market]');
  // Only the home picker sets the default. The chart tabs are for temporary comparisons.
  const preferenceKey = 'wb:token:homeMarket';
  const picker = document.createElement('select');
  picker.id = 'homeTokenMarket';
  picker.setAttribute('aria-label','首页时光徽章默认服');
  picker.title = '选择首页默认服，自动记在此浏览器';
  for (const btn of markets) picker.add(new Option('国服' + btn.textContent, btn.dataset.market));
  let homeMarket = retail;
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (Array.from(picker.options).some(opt => opt.value === saved)) homeMarket = saved;
  } catch { /* Browser storage may be disabled. */ }
  picker.value = homeMarket;
  const pickerWrap = home.querySelector('h2 small');
  pickerWrap.className = 'token-market-picker';
  pickerWrap.replaceChildren(picker);
  const notice = document.createElement('div');
  notice.className = 'home-token-meta';
  notice.setAttribute('role','status');
  notice.hidden = true;
  main.status.after(notice);
  const cache = new Map(), pending = new Map();
  let market = homeMarket, hours = 6, timer, revision = 0, current, lastMainCheck = 0;
  const visible = () => !document.hidden && home.getClientRects().length > 0;
  const validGold = n => Number.isSafeInteger(n) && n > 0;

  function render(view, quote, failed = false) {
    const backup = quote?.source === 'wowdata';
    const at = backup ? quote.readAt : quote?.sourceAt;
    const age = Date.now() - at;
    const usable = validGold(quote?.gold) && Number.isFinite(at) && age < (backup ? 15 : 30) * minute;
    const stale = failed || quote?.stale || (!backup && age >= 15 * minute);
    view.price.textContent = usable ? formatGold.format(quote.gold) : '—';
    view.unit.hidden = !usable;
    view.source.hidden = !usable;
    view.source.textContent = backup ? '备用 · 魔兽大数据' : '官方更新';
    view.source.href = backup ? 'https://wowdata.top/wowtoken_retail' : 'https://wow.blizzard.cn/status/#/';
    view.source.title = (backup ? '查看魔兽大数据报价' : '在国服官网查看报价') + '（新标签页）';
    view.source.onclick = usable ? () => track('source', { market:quote.market, source:quote.source }) : null;
    view.status.dataset.stale = String(!!stale);
    view.delay.textContent = usable && stale ? '更新暂缓 · ' : '';
    view.time.textContent = usable
      ? (backup ? '本站读取 ' : '') + formatTime.format(at) + '（北京时间）'
      : (quote || failed ? '暂时无法取得报价，稍后自动重试' : '正在读取报价…');
    return usable && !stale;
  }

  // The card only needs the latest quotation. Fetch longer history on demand.
  function request(key, full) {
    const id = key + (full ? ':history' : ':card');
    if (pending.has(id)) return pending.get(id);
    const url = '/api/wow-token/cn?market=' + key + '&hours=' + (full ? 720 : 1);
    const task = fetch(url, {cache:'no-store', signal:AbortSignal.timeout(12000)}).then(async response => {
      if (!response.ok) throw Error('行情暂不可用');
      const q = await response.json();
      const official = q.source === 'official' && Number.isFinite(q.sourceAt);
      const backup = key === retail && q.source === 'wowdata' && Number.isFinite(q.readAt);
      if (q.market !== key || !Array.isArray(q.samples) ||
          !(q.gold === null && q.source === null || validGold(q.gold) && (official || backup)) ||
          !q.samples.every((r,i) => Number.isFinite(r.at) && validGold(r.gold) && (!i || r.at > q.samples[i-1].at))) {
        throw Error('无效行情');
      }
      if (full) cache.set(key, {quote:q, checked:Date.now()});
      return q;
    }).finally(() => pending.delete(id));
    pending.set(id, task);
    return task;
  }

  let lastMain, mainRevision = 0, userSwitch = false;
  function displayCard(q, failed) {
    if (q) lastMain = q;
    const fresh = render(main, lastMain, failed);
    if (userSwitch && fresh && visible()) track('card_market', { market:homeMarket });
    userSwitch = false;
  }
  async function refreshCard() {
    if (!visible()) return;
    const ticket = ++mainRevision, key = homeMarket;
    lastMainCheck = Date.now();
    try {
      const q = await request(key, false);
      if (ticket !== mainRevision) return;
      const saved = cache.get(key)?.quote;
      if (saved && (saved.source !== q.source || saved.gold !== q.gold || saved.sourceAt !== q.sourceAt ||
          saved.stale !== q.stale || (q.source === 'wowdata' && saved.readAt !== q.readAt))) cache.delete(key);
      displayCard(q, false);
    } catch { if (ticket === mainRevision) displayCard(null, true); }
  }
  picker.addEventListener('change', () => {
    if (!picker.value || picker.value === homeMarket) return;
    menu.open = false;
    homeMarket = picker.value;
    try {
      localStorage.setItem(preferenceKey, homeMarket);
      notice.hidden = true;
    } catch {
      notice.textContent = '浏览器未允许保存，仅本次打开有效。';
      notice.hidden = false;
    }
    lastMain = null;
    userSwitch = true;
    render(main, null);
    refreshCard();
  });

  function track(name, props = {market, hours}) {
    try { window.WBTrack?.event('wow_token_' + name, props); } catch { /* Optional analytics. */ }
  }
  function draw(quote, failed) {
    const fresh = render(panel, quote, failed);
    const live = fresh && quote.source === 'official';
    trend(quote?.samples || [], live ? quote.sourceAt : Date.now(), {
      loading:!quote && !failed, live, backup:quote?.source === 'wowdata', market
    });
    current = fresh ? quote : null;
    fitDashboard();
  }
  async function showMarket(onReady) {
    const ticket = ++revision, key = market;
    const saved = cache.get(key);
    if (onReady && (!saved || Date.now() - saved.checked >= minute)) draw(null, false);
    let q = saved?.quote, failed = false;
    if (!saved || Date.now() - saved.checked >= minute) {
      try { q = await request(key, true); }
      catch { failed = true; }
    }
    if (ticket !== revision || !menu.open || !visible()) return;
    if (key === homeMarket) {
      ++mainRevision;
      displayCard(failed ? null : q, failed);
    }
    draw(q, failed);
    if (current) onReady?.();
  }
  function selectTab(key) {
    market = key;
    for (const b of markets) {
      const selected = b.dataset.market === key;
      b.setAttribute('aria-pressed', String(selected));
      if (selected) detail.querySelector('h2 small').textContent = '国服' + b.textContent;
    }
  }
  for (const btn of markets) btn.onclick = () => {
    if (market === btn.dataset.market) return;
    selectTab(btn.dataset.market);
    showMarket(() => track('market'));
  };

  function refresh() {
    if (!visible()) return;
    if (menu.open && !pending.has(market + ':history')) showMarket();
    if ((!menu.open || market !== homeMarket) && !pending.has(homeMarket + ':card')) refreshCard();
  }
  function schedule() {
    clearInterval(timer);
    if (!visible()) return;
    refresh();
    timer = setInterval(refresh, minute);
  }

  document.addEventListener('visibilitychange', schedule);
  let hoverOpen = false, leaveTimer;
  menu.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(leaveTimer);
    if (!menu.open) { menu.open = true; hoverOpen = true; }
  });
  menu.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    leaveTimer = setTimeout(() => {
      if (hoverOpen && !menu.querySelector(':focus-visible')) menu.open = false;
    }, 150);
  });
  summary.addEventListener('click', event => {
    if (hoverOpen && menu.open) { event.preventDefault(); hoverOpen = false; }
  });
  function fitDashboard() {
    if (!menu.open || !visible()) return;
    const top = 64;
    const bottom = window.innerHeight - (document.querySelector('.bottom-nav')?.offsetHeight || 0) - 8;
    if (window.matchMedia('(max-width:465px)').matches) {
      menu.classList.remove('token-above','token-left','token-right');
      menu.style.setProperty('--token-space', Math.max(100, bottom - top - 44) + 'px');
      return;
    }
    const rect = summary.getBoundingClientRect();
    const width = body.offsetWidth;
    const maxLeft = document.documentElement.clientWidth - width - 8;
    const above = rect.top - top, below = bottom - rect.bottom;
    const room = Math.max(above, below);
    // Use the side of the trigger on short desktops. Padding keeps a continuous hover target.
    const side = room < 550 && (rect.right <= maxLeft || rect.left >= width + 8);
    const right = rect.right <= maxLeft;
    const flip = !side && below < detail.scrollHeight + 10 && above > below;
    const left = side ? (right ? rect.right : rect.left - width) : Math.max(8, Math.min(rect.left, maxLeft));
    menu.classList.toggle('token-above', flip);
    menu.classList.toggle('token-right', side && right);
    menu.classList.toggle('token-left', side && !right);
    menu.style.setProperty('--token-offset', (left - menu.getBoundingClientRect().left) + 'px');
    menu.style.setProperty('--token-space', Math.max(140, (side ? bottom - top : flip ? above : below) - 8) + 'px');
    if (side) {
      const y = Math.max(top, Math.min(rect.top - 16, bottom - body.offsetHeight));
      menu.style.setProperty('--token-y', (y - menu.getBoundingClientRect().top) + 'px');
    }
  }
  menu.addEventListener('toggle', () => {
    if (menu.open) {
      selectTab(homeMarket);
      fitDashboard();
      showMarket(() => track('open'));
    } else {
      ++revision;
      current = null;
      hoverOpen = false;
    }
  });
  window.addEventListener('resize', fitDashboard);
  window.addEventListener('scroll', fitDashboard, {capture:true, passive:true});
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.stopPropagation();
      closePanel();
    }
  });
  window.WowToken = {
    pageChanged() {
      // Portal configuration is polled even while a player is reading the chart.
      if (!visible()) {
        clearTimeout(leaveTimer);
        clearInterval(timer);
        timer = null;
        menu.open = false;
      } else if (!timer || (!menu.open && Date.now() - lastMainCheck >= minute)) schedule();
    }
  };
})();
