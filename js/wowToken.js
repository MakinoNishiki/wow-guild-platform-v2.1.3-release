(() => {
  'use strict';

  const minute = 60_000;
  const day = 24 * 60 * minute;
  const home = document.querySelector('#page-home .home-token');
  const menu = document.getElementById('tokenMenu');
  if (!home || !menu) return;
  const summary = menu.querySelector('summary');
  // Both views use the same card markup. Give the second copy its own accessible heading and IDs.
  const detail = home.cloneNode(true);
  detail.querySelectorAll('[id]').forEach(node => { node.id = node.id.replace('homeToken', 'topToken'); });
  detail.setAttribute('aria-labelledby', 'topTokenTitle');
  detail.append(document.getElementById('tokenTrendTemplate').content.cloneNode(true));
  menu.querySelector('.token-menu-body').append(detail);
  const views = ['homeToken', 'topToken'].map(prefix => {
    const field = name => document.getElementById(prefix + name);
    return { price: field('Price'), unit: field('Unit'), status: field('Status') };
  });
  const formatGold = new Intl.NumberFormat('zh-CN');
  const formatReadTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  let started = false;
  let timer;
  let loading = false;
  let lastQuote;
  const updateDetailedTrend = window.mountWowTokenTrend(detail.querySelector('.token-trend'), formatGold, formatReadTime);
  updateDetailedTrend([], Date.now());

  function render(quote, failed) {
    const usable = quote && Date.now() - quote.readAt < day;
    const stale = !usable || quote.stale || failed;
    const amount = usable ? formatGold.format(quote.gold) : '—';
    const message = usable
      ? (stale ? '更新暂缓，上次读取 ' : '本站读取 ') + formatReadTime.format(quote.readAt) + '（北京时间）'
      : '暂时无法取得报价，稍后自动重试';
    for (const view of views) {
      view.price.textContent = amount;
      view.unit.hidden = !usable;
      view.status.dataset.stale = String(stale);
      view.status.textContent = message;
    }
    const history = usable ? quote.samples : [];
    updateDetailedTrend(history, usable && !stale ? quote.readAt : Date.now());
  }

  async function refresh() {
    if (loading || document.hidden || !home.getClientRects().length) return;
    loading = true;
    try {
      const response = await fetch('/api/wow-token/cn', { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error('Quote unavailable');
      const quote = await response.json();
      if (!Number.isSafeInteger(quote.gold) || quote.gold <= 0 || !Number.isFinite(quote.readAt) || !Array.isArray(quote.samples)) {
        throw new Error('Invalid quote');
      }
      lastQuote = quote;
      render(quote, false);
    } catch {
      render(lastQuote, true);
    } finally {
      loading = false;
    }
  }

  function schedule() {
    clearInterval(timer);
    if (!started || document.hidden) return;
    void refresh();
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
    if (!menu.open) return;
    const width = menu.querySelector('.token-menu-body').offsetWidth;
    const left = menu.getBoundingClientRect().left;
    const offset = Math.max(8 - left, Math.min(0, document.documentElement.clientWidth - 8 - width - left));
    menu.style.setProperty('--token-offset', offset + 'px');
  }
  menu.addEventListener('toggle', () => { if (menu.open) fitDashboard(); else hoverOpen = false; });
  window.addEventListener('resize', fitDashboard);
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.stopPropagation();
      menu.open = false;
      summary.focus();
    }
  });
  window.WowToken = {
    pageChanged() {
      clearTimeout(leaveTimer);
      hoverOpen = false;
      menu.open = false;
      if (started) {
        if (!lastQuote || Date.now()-lastQuote.readAt >= minute) void refresh();
        return;
      }
      started = true;
      schedule();
    }
  };
})();
