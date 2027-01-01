// REQ-242 · 本机的入口偏好只影响展示顺序，访问权限由原页面和服务端判断。
(() => {
  'use strict';
  const modules = document.getElementById('homeModules');
  const arrange = document.getElementById('wbArrange');
  const all = document.getElementById('wbAll');
  if (!modules || !arrange || !all) return;

  // Only public catalog entries. Never trust tool names, links or permissions from browser storage.
  const tools = {
    review: ['团本复盘', '登录查看史诗乌拉特克阵亡记录'],
    drops: ['副本掉落', '查掉落、套装与装备属性'],
    collection: ['幻化图鉴', '试穿装备，预览武器幻象'],
    fonts: ['字体管理器', '试读字体，检查角色名缺字'],
    token: ['时光徽章', '在本页查看国服价格走势'],
    ranks: ['排行榜', '查看团本、大秘境和 PvP 排名'],
    keystone: ['目标分数规划器', '查看大秘境冲分路线'],
    trial: ['职业与专精测试', '经历六幕冒险，探索适合的专精'],
    planner: ['战术规划器', '安排团队站位与技能分配'],
    news: ['官方蓝帖', '看公告、热修和测试服动态'],
    wishlist: ['装备心愿单', '加入公会后查看团员装备需求']
  };
  const cards = new Map(Object.keys(tools).map(key =>
    [key, modules.querySelector('[data-home-module="' + key + '"]')]).filter(([, card]) => card));
  const storageKey = 'wb:home:tools:v1';
  const valid = list => Array.isArray(list) && list.length >= 2 && list.length <= 8 &&
    list.every(key => cards.has(key)) && new Set(list).size === list.length;
  function preference() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (valid(saved)) return saved;
    } catch { /* Unavailable storage and stale values both fall back to the operator order. */ }
    return null;
  }
  // BUG-204. Keep discovery separate from the player's ordered selection (including old v1 arrays).
  const knownKey = 'wb:home:tools:known:v1';
  const mode = document.createElement('span');
  const label = document.createElement('span');
  const toggle = document.createElement('button');
  mode.className = 'wbt-mode';
  mode.hidden = true;
  toggle.type = 'button';
  toggle.id = 'wbToolsSwitch';
  mode.append(label, toggle);
  arrange.before(mode);
  function badge(text) {
    const mark = document.createElement('span');
    mark.className = 'wbt-new';
    mark.textContent = text;
    return mark;
  }
  const prompt = badge('新工具');
  prompt.hidden = true;
  arrange.append(prompt);
  const counted = new Set();
  let known, additions = [], preview = false;
  function remember(keys) {
    if (!known) {
      let list;
      try { list = JSON.parse(localStorage.getItem(knownKey)); } catch {}
      // Old preferences have no catalog history. Only the planner is a confirmed new arrival.
      known = new Set(Array.isArray(list) && list.every(key => cards.has(key))
        ? list : defaults.filter(key => key !== 'keystone'));
    } else if (keys.every(key => known.has(key))) return;
    keys.forEach(key => known.add(key));
    try { localStorage.setItem(knownKey, JSON.stringify([...known])); } catch { /* Session only. */ }
  }
  const observed = window.IntersectionObserver && new IntersectionObserver(entries => {
    if (document.hidden || prompt.hidden || entries.at(-1).intersectionRatio < .5 ||
        !document.querySelector('#page-home.active') || !additions.some(key => !counted.has(key))) return;
    additions.forEach(key => counted.add(key));
    track('home_tools_new_view');
  }, {threshold:.5});
  function header(saved) {
    const admin = !!window.MasterData?.isSuperadmin();
    if (!saved || !admin) preview = false;
    mode.hidden = !saved;
    label.textContent = preview ? '默认预览' : '个人布局';
    toggle.hidden = !admin;
    toggle.textContent = preview ? '返回个人' : '查看默认';
    arrange.hidden = preview;
    if (saved) remember(saved);
    additions = saved ? defaults.filter(key => !known.has(key)) : [];
    prompt.hidden = preview || !additions.length;
    observed?.disconnect();
    if (!prompt.hidden) observed?.observe(prompt);
  }
  function switchLayout(showDefault) {
    if (showDefault === preview || !window.MasterData?.isSuperadmin() ||
        !preference() || !document.querySelector('#page-home.active')) return;
    preview = showDefault;
    window.PortalHome.syncAccess();
    if (preview) track('home_tools_default_preview');
    else track('home_tools_personal_restore');
    toggle.focus({preventScroll:true});
  }
  toggle.onclick = () => switchLayout(!preview);
  let defaults = [];
  let temporaryToken = false;
  // The public cards work as ordinary links before the modal stack is ready.
  function enableDialogs() {
    all.disabled = typeof window.openModal !== 'function';
    arrange.disabled = all.disabled || !defaults.length;
  }
  enableDialogs();
  const ready = document.documentElement?.dataset?.wbReady;
  if (ready || document.readyState === 'loading') document.addEventListener(ready || 'DOMContentLoaded', enableDialogs, {once:true});
  function resolve(configured) {
    const keys = Array.isArray(configured) ? configured.filter(key => key !== 'replay') : [];
    if (!valid(keys)) return [];
    defaults = keys;
    enableDialogs();
    const saved = preference();
    header(saved);
    const selected = saved && !preview ? saved : defaults.slice();
    // The homepage refreshes automatically even while someone is reading a chart.
    if (temporaryToken && !selected.includes('token')) selected.push('token');
    return selected;
  }
  window.WBHomeTools = {
    resolve,
    hasPreference: () => !!preference(),
    previewDefault: () => switchLayout(true)
  };
  function track(name) {
    try { window.WBTrack?.event(name); } catch { /* Keep tools usable offline. */ }
  }

  // The price chart lives in its card. Reveal it for this visit without saving a new layout.
  function openToken() {
    const card = cards.get('token');
    const menu = card.querySelector('#tokenMenu');
    if (!menu || modules.hidden || !document.querySelector('#page-home.active')) return;
    if (card.hidden) {
      temporaryToken = true;
      // Reorder before focusing the summary. Moving it at the next refresh drops keyboard focus.
      window.PortalHome.syncAccess();
      menu.addEventListener('toggle', function restore() {
        if (menu.open) return;
        menu.removeEventListener('toggle', restore);
        temporaryToken = false;
        const inside = card.contains(document.activeElement);
        window.PortalHome.syncAccess();
        if (inside && card.hidden) all.focus({preventScroll:true});
      });
    }
    card.scrollIntoView({block:'center'});
    menu.querySelector('summary').focus({preventScroll:true});
    menu.open = true;
    track('home_tools_click');
  }
  function icon(key) {
    const img = new Image(23, 23);
    img.alt = '';
    img.src = key === 'token' ? '/assets/icons/nav/wow-token.svg' :
      cards.get(key).querySelector('.home-entry-title img').src;
    img.onerror = () => { img.style.visibility = 'hidden'; };
    return img;
  }
  function directory(panel) {
    const list = document.createElement('div');
    list.className = 'wbt-directory';
    for (const [key, card] of cards) {
      const [name, hint] = tools[key];
      const item = document.createElement(key === 'token' ? 'button' : 'a');
      item.dataset.tool = key;
      item.innerHTML = '<span>' + name + '<small>' + hint + '</small></span><i aria-hidden="true">→</i>';
      item.prepend(icon(key));
      if (key === 'token') {
        item.type = 'button';
        item.disabled = modules.hidden;
        if (item.disabled) item.querySelector('small').textContent = '首页功能卡加载后可查看';
        item.onclick = () => {
          closeModal(modalId);
          requestAnimationFrame(openToken);
        };
      } else {
        item.href = card.href;
        item.onclick = event => {
          if (event.defaultPrevented) return;
          track('home_tools_click');
          if (key === 'keystone') track('home_tools_keystone_click');
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          closeModal(modalId);
          if ((key === 'ranks' || key === 'keystone') && typeof iaSetHash === 'function') {
            event.preventDefault();
            iaSetHash(key === 'keystone' ? card.hash : '#/rankings');
            iaApplyRoute();
          }
        };
      }
      list.append(item);
    }
    panel.append(list);
  }
  function editor(panel) {
    const saved = preference();
    const start = saved || defaults;
    const marked = new Set(additions), picked = new Set();
    let draft = start.slice();
    const same = (a, b) => a.length === b.length && a.every((key, i) => b[i] === key);
    let reset = false;
    const dirty = () => !same(draft, start) || (saved !== null && reset);
    modalDirtyChecks[modalId] = dirty;
    panel.insertAdjacentHTML('beforeend', `
      <p>选择 2 至 8 项，按展示顺序排列。只保存在当前浏览器。</p>
      <div class="wbt-columns">
        <section><h3>选择工具</h3><div class="wbt-options"></div></section>
        <section><h3>展示顺序</h3><ol class="wbt-order"></ol></section>
      </div>
      <footer><button type="button" data-default>恢复默认</button><span role="status"></span>
        <button type="button" class="btn btn-sm" data-dismiss>取消</button>
        <button type="button" class="btn btn-primary" data-save>保存</button></footer>`);
    const options = panel.querySelector('.wbt-options');
    const order = panel.querySelector('.wbt-order');
    const status = panel.querySelector('[role=status]');
    const save = panel.querySelector('[data-save]');
    for (const key of cards.keys()) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = 'wbt-' + key;
      input.value = key;
      label.append(input, icon(key), tools[key][0]);
      if (marked.has(key)) label.append(badge('新'));
      options.append(label);
    }
    function render() {
      const n = draft.length;
      for (const input of options.querySelectorAll('input')) {
        input.checked = draft.includes(input.value);
        input.disabled = !input.checked && n === 8;
      }
      save.disabled = n < 2;
      status.textContent = n < 2 ? '至少选择 2 项' : n === 8 ? '已选满 8 项' : '已选 ' + n + ' / 8';
      order.innerHTML = draft.map((key, i) => `<li><span>${i+1}</span><strong>${tools[key][0]}</strong>
        <button type="button" data-move="-1" aria-label="上移${tools[key][0]}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-move="1" aria-label="下移${tools[key][0]}" ${i === n-1 ? 'disabled' : ''}>↓</button></li>`).join('');
    }
    options.onchange = ({target}) => {
      reset = false;
      if (target.checked) {
        draft.push(target.value);
        if (marked.has(target.value)) picked.add(target.value);
      } else {
        draft = draft.filter(key => key !== target.value);
        picked.delete(target.value);
      }
      render();
    };
    order.onclick = ({target}) => {
      if (!target.dataset.move || target.disabled) return;
      reset = false;
      const i = [...order.children].indexOf(target.parentElement);
      const j = i + Number(target.dataset.move);
      [draft[i],draft[j]] = [draft[j],draft[i]];
      render();
      const next = order.children[j];
      const sameButton = next.querySelector('[data-move="' + target.dataset.move + '"]');
      (sameButton.disabled ? next.querySelector('button:enabled') : sameButton).focus();
      status.textContent = tools[draft[j]][0] + '已移至第 ' + (j+1) + ' 位';
    };
    panel.querySelector('[data-default]').onclick = () => {
      draft = defaults.slice();
      picked.clear();
      reset = true;
      render();
      status.textContent = '保存后跟随网站默认顺序';
    };
    save.onclick = () => {
      if (!valid(draft)) return;
      if (!dirty()) { closeModal(modalId); return; }
      try {
        const value = reset ? null : JSON.stringify(draft);
        if (reset) localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, value);
        if (localStorage.getItem(storageKey) !== value) throw Error();
      } catch {
        status.textContent = '本机保存失败，请检查浏览器存储权限';
        return;
      }
      if (!reset) remember([...defaults,...draft]);
      window.PortalHome.syncAccess();
      if (picked.size) track('home_tools_new_add');
      if (reset) track('home_tools_reset');
      else track('home_tools_save');
      closeModal(modalId);
    };
    render();
  }

  const modalId = 'wbHomeToolsModal';
  function open(edit) {
    if (document.getElementById(modalId)) return;
    const trigger = edit ? arrange : all;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = modalId;
    overlay.innerHTML = `<div class="modal wb-tools" role="dialog" aria-modal="true" aria-labelledby="wbt-heading">
      <header><h2 id="wbt-heading">${edit ? '调整首页' : '全部工具'}</h2>
        <button type="button" aria-label="关闭" data-dismiss>×</button></header></div>`;
    const panel = overlay.firstElementChild;
    modalDirtyChecks[modalId] = () => false;
    if (edit) editor(panel);
    else directory(panel);
    // Dynamically mounted after app.js registered static overlays. Escape uses the shared stack.
    overlay.onclick = event => {
      if (event.target === overlay || event.target.closest('[data-dismiss]')) requestCloseModal(modalId);
    };
    overlay.onkeydown = event => {
      if (event.key !== 'Tab') return;
      const controls = overlay.querySelectorAll('a[href],button:enabled,input:enabled');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && event.target === first || !event.shiftKey && event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.body.append(overlay);
    openModal(modalId);
    const observer = new MutationObserver(() => {
      if (overlay.classList.contains('show')) return;
      observer.disconnect();
      overlay.remove();
      delete modalDirtyChecks[modalId];
      if (!document.querySelector('.modal-overlay.show')) trigger.focus({preventScroll:true});
    });
    observer.observe(overlay, {attributes:true, attributeFilter:['class']});
    panel.querySelector(edit ? 'input:enabled' : '[data-tool]').focus({preventScroll:true});
    if (edit) {
      track('home_tools_edit');
      if (additions.length) {
        panel.querySelector('.wbt-new')?.scrollIntoView({block:'nearest'});
        remember(additions);
        header(preference());
      }
    } else track('home_tools_open');
  }
  arrange.addEventListener('click', () => open(true));
  all.addEventListener('click', () => open(false));
})();
