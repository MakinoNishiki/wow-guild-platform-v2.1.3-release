// Only page links move. The collection, wardrobe and monthly asset roots stay stable.
(() => {
  'use strict';
  const entries = [
    ['collection', '幻化图鉴', 'library_collection'],
    ['loot', '副本掉落', 'library_drops'],
    ['sets', '套装一览', 'library_sets'],
    ['terms', '职业与技能', 'library_terms'],
    ['trading-post', '历期商栈', 'library_shop']
  ];
  const bars = document.querySelectorAll('[data-library-current]');
  function activate(key) {
    for (const bar of bars) {
      bar.dataset.libraryCurrent = key;
      for (const anchor of bar.querySelectorAll('[data-library-link]')) {
        if (anchor.dataset.libraryLink === key) anchor.setAttribute('aria-current', 'page');
        else anchor.removeAttribute('aria-current');
      }
    }
  }
  for (const bar of bars) {
    bar.replaceChildren(...entries.map(([key, name, metric]) => {
      const a = document.createElement('a');
      a.href = '/library/' + key + '/';
      a.dataset.libraryLink = key;
      a.textContent = name;
      a.addEventListener('click', e => {
        if (!e.defaultPrevented) window.WBTrack?.event(metric);
      });
      return a;
    }));
    activate(location.pathname === '/library/sets/' ? 'sets' : bar.dataset.libraryCurrent);
  }
  window.WBLibraryNav = {activate};
})();
