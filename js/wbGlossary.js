(function () {
  'use strict';
  const base = new URL('../assets/icons/terms/', document.currentScript.src);
  const prefsKey = 'wb:glossary:enabled';
  const entries = new Map();
  const schools = [
    ['自然伤害', 'nature', '自然系法术造成的伤害。毒素、风暴等技能可能造成自然伤害，能否驱散要看具体效果。'],
    ['奥术伤害', 'arcane', '由奥术系法术造成的伤害。伤害系别和技能消耗的资源分别记录。'],
    ['火焰伤害', 'fire', '由火焰系技能造成的伤害，可以是直接命中，也可以持续造成伤害。'],
    ['冰霜伤害', 'frost', '由冰霜系技能造成的伤害。减速或冻结须以具体技能说明为准。'],
    ['暗影伤害', 'shadow', '由暗影系技能造成的伤害，具体防护和移除条件见技能条目。'],
    ['神圣伤害', 'holy', '由神圣系技能造成的伤害。治疗量另外计算。'],
    ['物理伤害', 'physical', '物理系攻击或技能造成的伤害，护甲的适用情况取决于具体技能。'],
  ];
  const terms = schools.map(([name, icon, detail]) => ({
    id: 'school.' + icon,
    name,
    icon,
    detail,
    kind: '伤害系别',
  }));
  terms.push(
    {
      id: 'effect.bleed',
      name: '流血伤害',
      aliases: ['流血效果', '流血'],
      icon: 'bleed',
      kind: '持续效果',
      detail: '伤口持续造成伤害。流血描述一种效果，具体伤害系别、移除方式以技能记录为准。',
    },
    {
      id: 'ability.cooldown',
      name: '冷却时间',
      aliases: ['基础冷却'],
      icon: 'cooldown',
      kind: '技能属性',
      detail: '技能再次可用所需的时间。天赋修正、充能和实战施法时刻都会影响下一次可用时间。',
    },
    {
      id: 'assignment.external',
      name: '外部减伤',
      icon: 'shield',
      kind: '团队分工',
      detail: '队友给目标施加的伤害保护。检查作用对象、持续时间、距离与施法者的使用代价。',
    },
  );
  let enabled = true,
    tip,
    active,
    hideTimer,
    pattern;
  try {
    enabled = localStorage.getItem(prefsKey) !== 'off';
  } catch {}
  function register(items) {
    for (const item of items)
      for (const keyword of [item.name, ...(item.aliases || [])]) entries.set(keyword, item);
    pattern = new RegExp(
      [...entries.keys()]
        .sort((a, b) => b.length - a.length)
        .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'),
      'gu',
    );
  }
  register(terms);
  function decorate(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    for (const node of nodes) {
      if (
        node.parentElement.closest(
          'a,button,label,select,input,textarea,script,style,svg,[contenteditable],[data-wb-skip],.wb-term,[role=tooltip]',
        )
      )
        continue;
      const t = node.nodeValue,
        matches = [...t.matchAll(pattern)];
      if (!matches.length) continue;
      const f = document.createDocumentFragment();
      let pos = 0;
      for (const m of matches) {
        f.append(t.slice(pos, m.index));
        const e = entries.get(m[0]),
          span = document.createElement(e.href ? 'a' : 'span');
        span.className = 'wb-term';
        span.dataset.term = m[0];
        span.dataset.termId = e.id;
        if (e.classColor) span.style.setProperty('--wb-spell-color', e.classColor);
        if (e.href) {
          span.href = e.href;
          span.setAttribute('aria-label', e.name + '，查看机制演示');
        } else span.tabIndex = enabled ? 0 : -1;
        if (!node.parentElement.closest('[data-wb-icon-present]')) {
          const img = document.createElement('img');
          img.alt = '';
          img.src = e.image || new URL(e.icon + '.svg', base).href;
          span.append(img);
        }
        span.append(m[0]);
        f.append(span);
        pos = m.index + m[0].length;
      }
      f.append(t.slice(pos));
      node.replaceWith(f);
    }
  }
  function hide() {
    clearTimeout(hideTimer);
    active?.removeAttribute('aria-describedby');
    active = null;
    if (tip) tip.hidden = true;
  }
  function tooltipLine(left, right, className) {
    const line = document.createElement('div');
    line.className = 'wb-tip-line ' + className;
    for (const value of [left, right]) {
      const cell = document.createElement('span');
      cell.textContent = value || '';
      line.append(cell);
    }
    return line;
  }
  function show(el) {
    clearTimeout(hideTimer);
    if (!enabled || !el) return;
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'wb-term-tip';
      tip.id = 'wb-term-tip';
      tip.setAttribute('role', 'tooltip');
      document.body.append(tip);
      tip.onmouseenter = () => clearTimeout(hideTimer);
      tip.onmouseleave = () => hide();
    }
    active?.removeAttribute('aria-describedby');
    active = el;
    const e = entries.get(el.dataset.term);
    const spell = e.ability;
    const title = tooltipLine(e.name, spell ? (spell.cast.talent ? '天赋' : '') : e.kind, 'wb-tip-title');
    tip.style.setProperty('--wb-spell-color', e.classColor || '#ffffff');
    tip.replaceChildren(title);
    tip.classList.toggle('wb-journal-tip', Boolean(e.facts));
    if (e.facts) {
      const icon = document.createElement('img');
      icon.src = e.image;
      icon.alt = '';
      title.firstElementChild.prepend(icon);
      if (e.markers.length) {
        const marks = document.createElement('div');
        marks.className = 'wb-tip-marks';
        for (const mark of e.markers) {
          const badge = document.createElement('span');
          const image = document.createElement('img');
          image.src = new URL(mark.icon + '.svg', base).href;
          image.alt = '';
          badge.append(image, mark.name);
          marks.append(badge);
        }
        tip.append(marks);
      }
      const facts = document.createElement('dl');
      for (const [label, value] of e.facts) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        facts.append(dt, dd);
      }
      tip.append(facts);
      if (e.href) {
        const action = document.createElement('div');
        action.className = 'wb-tip-action';
        action.textContent = '点击词条，查看机制演示 →';
        tip.append(action);
      }
    }
    if (spell) {
      const { mana, range, method } = spell.cast;
      if (mana || range)
        tip.append(
          tooltipLine(mana ? mana + '% 法力值' : '', range ? range + ' 码范围' : '', 'wb-tip-stats'),
        );
      const cd = spell.cd >= 60 && spell.cd % 30 === 0 ? spell.cd / 60 + ' 分钟' : spell.cd + ' 秒';
      tip.append(tooltipLine(method, spell.cd ? cd + '冷却' : '无独立冷却', 'wb-tip-stats'));
    }
    if (!e.facts) {
      const effect = document.createElement('p');
      effect.textContent = spell ? spell.detail + (spell.duration > 0 ? '持续 ' + spell.duration + ' 秒。' : '') : e.detail;
      tip.append(effect);
    }
    if (spell) {
      const owner = document.createElement('div');
      owner.className = 'wb-tip-owner';
      owner.textContent =
        spell.specs[0].split('·')[0] + ' · ' + spell.specs.map((spec) => spec.split('·')[1]).join(' / ');
      tip.append(owner);
    }
    el.setAttribute('aria-describedby', tip.id);
    tip.hidden = false;
    position(el);
  }
  function position(el) {
    const r = el.getBoundingClientRect(),
      gap = 7;
    tip.style.left = Math.max(gap, Math.min(r.left, innerWidth - tip.offsetWidth - gap)) + 'px';
    tip.style.top =
      (r.bottom + gap + tip.offsetHeight < innerHeight
        ? r.bottom + gap
        : Math.max(gap, r.top - tip.offsetHeight - gap)) + 'px';
  }
  function setEnabled(on, save = true) {
    enabled = on;
    hide();
    if (save)
      try {
        localStorage.setItem(prefsKey, on ? 'on' : 'off');
      } catch {}
    document.documentElement.classList.toggle('wb-tips-off', !on);
    document.querySelectorAll('.wb-term:not(a)').forEach((t) => (t.tabIndex = on ? 0 : -1));
    document.querySelectorAll('[data-wb-glossary-toggle]').forEach((c) => (c.checked = on));
  }
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('.wb-term');
    if (el && el !== active) show(el);
    else if (el) clearTimeout(hideTimer);
  });
  document.addEventListener('pointerout', (e) => {
    if (active?.contains(e.target) && !active.contains(e.relatedTarget)) hideTimer = setTimeout(hide, 140);
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('.wb-term');
    if (el) show(el);
    else hide();
  });
  document.addEventListener('focusout', (e) => {
    if (active === e.target) hide();
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.wb-term');
    if (el) show(el);
    else if (!tip?.contains(e.target)) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-wb-glossary-toggle]')) setEnabled(e.target.checked);
  });
  addEventListener('storage', (e) => {
    if (e.key === prefsKey || e.key === null) setEnabled(e.newValue !== 'off', false);
  });
  addEventListener('resize', hide);
  addEventListener(
    'scroll',
    () => {
      if (active && (active === document.activeElement || active.matches(':hover') || tip.matches(':hover'))) {
        const r = active.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) {
          position(active);
          return;
        }
      }
      hide();
    },
    true,
  );
  setEnabled(enabled, false);
  window.WBGlossary = { register, decorate, hide, terms };
})();
