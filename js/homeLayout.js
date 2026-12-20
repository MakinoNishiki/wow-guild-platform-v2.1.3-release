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
  document.getElementById('homeTerms')?.addEventListener('click', e => {
    if (e.target.closest('a')) window.WBTrack?.event('home_terms_entry');
  });
})();
