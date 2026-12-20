// 首页只负责排版和收展。蓝帖筛选、读取及失败重试由 portalHome 维护。
(() => {
  'use strict';
  const list = document.getElementById('homeHeadlines');
  const more = document.getElementById('wbExpandNews');
  if (!list || !more) return;
  function show(full) {
    const count = list.querySelectorAll('.headline').length;
    list.classList.toggle('showFull', full);
    more.hidden = count <= 5;
    more.setAttribute('aria-expanded', String(full));
    more.textContent = full ? '收起蓝帖' : '展开其余 ' + Math.max(0, count - 5) + ' 条';
  }
  function refresh() {
    for (const meta of list.querySelectorAll('.headline small')) {
      if (meta.title) continue;
      const label = meta.textContent;
      const date = label.match(/\d{2}-\d{2}$/);
      if (!date) continue;
      meta.title = label;
      meta.setAttribute('aria-label', label);
      meta.textContent = date[0];
      const row = meta.closest('.headline');
      row.title = row.querySelector('strong').textContent + ' · ' + label;
    }
    // 手动筛选有加载占位，定时刷新保留读者已展开的列表。
    show(list.classList.contains('showFull') && list.querySelectorAll('.headline').length > 5);
  }
  new MutationObserver(refresh).observe(list, {childList:true});
  refresh();
  more.addEventListener('click', () => {
    const full = !list.classList.contains('showFull');
    show(full);
    if (full) window.WBTrack?.event('home_news_expand');
    else {
      document.getElementById('homeNews').scrollIntoView({block:'start'});
      window.WBTrack?.event('home_news_collapse');
    }
  });
  const hub = document.getElementById('homeReading');
  if (!hub) return;
  const tabs = [...hub.querySelectorAll('[role="tab"]')];
  function activate(tab, manual) {
    for (const el of tabs) {
      const selected = el === tab;
      el.setAttribute('aria-selected', String(selected));
      el.tabIndex = selected ? 0 : -1;
      document.getElementById(el.getAttribute('aria-controls')).hidden = !selected;
    }
    const guides = tab.id === 'homeGuidesTab';
    document.getElementById('homeGuideLinks').hidden = !guides;
    document.getElementById('homeAllTerms').hidden = guides;
    if (!manual) return;
    try { sessionStorage.setItem('wb:home:reading',tab.id); } catch {}
    if (guides) window.WBTrack?.event('home_guides_tab');
    else window.WBTrack?.event('home_terms_tab');
  }
  try {
    const last = sessionStorage.getItem('wb:home:reading');
    if (last === 'homeTermsTab') activate(tabs[1], false);
  } catch {}
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-selected') !== 'true') activate(tab, true);
    });
    tab.addEventListener('keydown', e => {
      let next;
      if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length-1];
      else if (['ArrowRight','ArrowLeft'].includes(e.key)) next = tabs.find(el => el !== tab);
      else return;
      e.preventDefault();
      if (next !== tab) { activate(next, true); next.focus(); }
    });
  }
  // The feed is a web component. A composed click reaches this one listener.
  hub.addEventListener('click', e => {
    const a = e.composedPath().find(n => n.tagName === 'A');
    if (!a) return;
    if (a.pathname === '/guides/') {
      if (a.hash.startsWith('#post/')) window.WBTrack?.event('home_guides_post');
      else if (a.hash === '#editor') window.WBTrack?.event('home_guides_write');
      else window.WBTrack?.event('home_guides_entry');
    } else if (a.pathname.startsWith('/library/terms/')) window.WBTrack?.event('home_terms_entry');
  });
})();
