(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { groups, byId, ids } = TacticsTags;
  const selected = new Set();
  const spells = TacticsData.spells;
  const normalizedSpec = (spec) => spec.replace('战士·狂暴', '战士·狂怒');
  let bound = false;
  function changeTag(id, remove) {
    if (remove) { selected.delete(id); return; }
    const isTarget = id.startsWith('target.');
    const allowed = TacticsTags.targetChoices(selected);
    if (isTarget && allowed && (allowed.size === 1 || !allowed.has(id))) return;
    if (isTarget) for (const old of selected) if (old.startsWith('target.')) selected.delete(old);
    selected.add(id);
    const next = TacticsTags.targetChoices(selected);
    for (const old of selected)
      if (old.startsWith('target.') && next && (next.size === 1 || !next.has(old))) selected.delete(old);
  }
  function targetState(id) {
    const allowed = TacticsTags.targetChoices(selected);
    if (!id.startsWith('target.') || !allowed) return '';
    if (!allowed.has(id)) return 'excluded';
    return allowed.size === 1 ? 'automatic' : '';
  }
  function options(select, first, values) {
    const previous = select.value;
    select.replaceChildren(new Option(first, ''), ...values.map((s) => new Option(s, s)));
    if (values.includes(previous)) select.value = previous;
  }
  function tagButton(id, removable = false) {
    const tag = byId.get(id), button = document.createElement('button');
    const group = groups.find((entry) => entry.id === tag.group);
    button.type = 'button';
    button.dataset.tagId = id;
    button.textContent = (removable && groups.some((g) => g.id !== tag.group && g.entries.some((t) => t.label === tag.label))
      ? group.name + '·' : '') + tag.label + (removable ? ' ×' : '');
    button.setAttribute('aria-label', (removable ? '移除' : '筛选') + group.name + ' · ' + tag.label);
    button.title = tag.definition;
    button.disabled = Boolean(targetState(id));
    return button;
  }
  function dictionary() {
    $('skill-tag').replaceChildren(new Option('选择一个标签', ''));
    for (const group of groups) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.name;
      const row = document.createElement('section'), heading = document.createElement('h3'), choices = document.createElement('div');
      heading.textContent = group.name;
      row.append(heading, choices);
      for (const tag of group.entries) {
        optgroup.append(new Option(tag.label, tag.id));
        choices.append(tagButton(tag.id));
      }
      $('skill-tag').append(optgroup);
      $('skill-definitions').append(row);
    }
    function explain(event) {
      const button = event.target.closest('[data-tag-id]');
      if (!button) return;
      const tag = byId.get(button.dataset.tagId);
      $('skill-definition').textContent = tag.label + ' · ' + tag.definition;
    }
    $('skill-definitions').addEventListener('pointerover', explain);
    $('skill-definitions').addEventListener('focusin', explain);
    $('skill-definitions').addEventListener('click', explain);
  }
  function specOptions() {
    const cls = $('skill-class').value;
    const specs = cls ? [...new Set(spells.flatMap((s) => s.specs.map(normalizedSpec))
      .filter((s) => s.split('·')[0] === cls).map((s) => s.split('·')[1]))] : [];
    options($('skill-spec'), cls ? '全部专精' : '先选择职业', specs);
    $('skill-spec').disabled = !cls;
  }
  function init(draw) {
    if (bound) return;
    bound = true;
    options($('skill-class'), '全部职业', [...new Set(spells.flatMap((s) => s.specs.map((p) => p.split('·')[0])))]);
    specOptions();
    dictionary();
    $('skill-class').onchange = () => { $('skill-spec').value = ''; specOptions(); draw(); };
    $('skill-spec').onchange = draw;
    $('skill-enhanced-only').onchange = draw;
    $('skill-tag').onchange = () => {
      if ($('skill-tag').value) changeTag($('skill-tag').value, false);
      $('skill-tag').value = '';
      draw();
    };
    $('skill-library').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tag-id]');
      if (!button) return;
      const id = button.dataset.tagId;
      changeTag(id, button.closest('#skill-applied') || (button.closest('#skill-definitions') && selected.has(id)));
      draw();
      if (!button.isConnected) ($('skill-applied').querySelector('button') || $('skill-tag')).focus();
    });
    $('skill-reset').onclick = () => {
      $('skill-class').value = $('search').value = '';
      $('skill-enhanced-only').checked = false;
      specOptions();
      selected.clear();
      draw();
      $('skill-class').focus();
    };
  }
  function results() {
    const cls = $('skill-class').value, spec = $('skill-spec').value, q = $('search').value.trim().toLowerCase();
    const allowed = TacticsTags.targetChoices(selected);
    const rows = spells.filter((s) => {
      if (cls && !s.specs.some((p) => normalizedSpec(p).split('·')[0] === cls && (!spec || normalizedSpec(p) === cls + '·' + spec))) return false;
      if ($('skill-enhanced-only').checked && !window.TacticsModifiersData?.[s.id]?.rules.some((rule) =>
        !spec || rule.specs.includes(cls + '·' + spec))) return false;
      const tags = ids(s);
      if ([...selected].some((id) => !tags.has(id))) return false;
      if (allowed && ![...allowed].some(id => tags.has(id))) return false;
      return [s.id, s.name, ...(s.aliases || []), s.group, ...s.specs, ...[...tags].map((id) => byId.get(id).label)]
        .join(' ').toLowerCase().includes(q);
    });
    $('skills').classList.toggle('enhanced-cards', $('skill-enhanced-only').checked);
    if ($('skill-enhanced-only').checked) rows.sort((a, b) =>
      window.TacticsModifiersData[b.id].rules.length - window.TacticsModifiersData[a.id].rules.length);
    const applied = [...selected].map((id) => tagButton(id, true));
    if (allowed?.size === 1) {
      const target = [...allowed][0], reason = document.createElement('span');
      reason.className = 'muted'; reason.textContent = '作用对象：' + byId.get(target).label + '（随所选效果确定）';
      applied.push(reason);
    }
    $('skill-applied').replaceChildren(...applied);
    for (const option of $('skill-tag').options) option.disabled = Boolean(targetState(option.value));
    for (const button of $('skill-definitions').querySelectorAll('[data-tag-id]')) {
      const id = button.dataset.tagId, state = targetState(id);
      button.disabled = Boolean(state);
      button.setAttribute('aria-pressed', String(selected.has(id) || state === 'automatic'));
    }
    $('skill-count').textContent = '显示 ' + rows.length + ' / ' + spells.length + ' 项技能' +
      (selected.size > 1 ? ' · 同时满足已选标签' : '');
    $('skill-reset').disabled = !cls && !q && !selected.size && !$('skill-enhanced-only').checked;
    return rows;
  }
  function decorateCards(container) {
    for (const card of container.querySelectorAll('[data-skill]')) {
      const spell = TacticsAssignment.spellById.get(Number(card.dataset.skill));
      const tags = document.createElement('div');
      tags.className = 'skill-tags';
      for (const id of ids(spell)) {
        // Roles are already represented by the named tactical group on the card.
        if (!id.startsWith('role.')) tags.append(tagButton(id));
      }
      card.querySelector('.spec-family').after(tags);
      if (spell.cast?.learnedLevel || spell.cast?.talent) {
        const source = document.createElement('p');
        source.className = 'muted';
        source.textContent = spell.cast.learnedLevel
          ? spell.cast.learnedLevel + '级默认习得，按出战专精自动计入。'
          : '天赋技能，可在出战名单中确认是否已点。';
        tags.after(source);
      }
      if (spell.conditions || spell.target) {
        const more = document.createElement('details'), title = document.createElement('summary');
        title.textContent = '目标与限制';
        more.append(title);
        for (const s of [spell.target, spell.conditions].filter(Boolean)) {
          const p = document.createElement('p'); p.textContent = s; more.append(p);
        }
        card.append(more);
      }
      TacticsModifiers.mount(card, spell);
    }
  }
  const rosterGroups = {
    protection:'团队保护', recovery:'团队抬血', external:'单体外部减伤', mana:'法力支援',
    interrupt:'打断', areaControl:'群体控制', singleControl:'单体控制', personal:'自身防护与治疗', other:'其他辅助',
  };
  function rosterGroup(spell) {
    if (TacticsAssignment.raidGroups.includes(spell.group)) return 'protection';
    if (spell.group === '团队治疗') return 'recovery';
    if (spell.group === '外部减伤') return 'external';
    if (spell.group === '法力支援') return 'mana';
    if (spell.group === '打断') return 'interrupt';
    if (spell.roles.includes('控制')) return spell.area && spell.cardinality === 'many' ? 'areaControl' : 'singleControl';
    if (spell.targetSide === '友方' && spell.scope === '自身') return 'personal';
    return 'other';
  }
  const openSections = new Set();
  document.addEventListener('toggle', e => {
    const key = e.target.dataset?.memberSkillSection;
    if (!key || !e.target.isConnected) return;
    if (e.target.open) openSections.add(key); else openSections.delete(key);
  }, true);
  function rosterSkills(allowed, person, i, html, bench = false) {
    const groups = new Map();
    for (const spell of allowed) {
      const key = rosterGroup(spell);
      if (!groups.has(key)) groups.set(key, []);
      const known = TacticsData.alwaysKnown(spell, person.spec);
      const selected = person.load.find(l => l.id === spell.id);
      const attr = bench ? 'data-bench-skill' : 'data-member';
      const aura = spell.id === 31821 && selected
        ? '<label class="member-skill"><input type="checkbox" '+(bench ? 'data-bench-aura' : 'data-aura')+'="'+i+'" '+(selected.devotion?'checked':'')+'>使用虔诚光环</label>'
        : '';
      groups.get(key).push('<label class="member-skill"><input type="checkbox" aria-label="确认'+html(person.name)+'的'+spell.name+
        '" '+attr+'="'+i+'" data-spell="'+spell.id+'" '+(known?'checked disabled':selected?'checked':'')+'><span>'+spell.name+
        (known?' · 默认已学':'')+'</span></label>'+aura);
    }
    return Object.entries(rosterGroups).filter(([key])=>groups.has(key)).map(([key,label])=>{
      const content = groups.get(key).join('');
      if (key === 'personal' || key === 'other' || key === 'singleControl') {
        const section = JSON.stringify([bench,person.name,person.spec,key]);
        return '<details class="member-use" data-use="'+key+'" data-member-skill-section="'+html(section)+'" '+
          (openSections.has(section)?'open':'')+'><summary>'+label+'（'+groups.get(key).length+'）</summary>'+content+'</details>';
      }
      return '<div class="member-use" data-use="'+key+'" role="group" aria-label="'+label+'"><small>'+label+'</small>'+content+'</div>';
    }).join('');
  }
  window.TacticsLibrary = { init, results, decorateCards, rosterSkills };
})();
