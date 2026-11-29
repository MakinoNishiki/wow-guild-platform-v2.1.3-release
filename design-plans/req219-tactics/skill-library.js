(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { groups, byId, ids } = TacticsTags;
  const selected = new Set();
  const spells = TacticsData.spells;
  const normalizedSpec = (spec) => spec.replace('战士·狂暴', '战士·狂怒');
  let bound = false;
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
      if ($('skill-tag').value) selected.add($('skill-tag').value);
      $('skill-tag').value = '';
      draw();
    };
    $('skill-library').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tag-id]');
      if (!button) return;
      const id = button.dataset.tagId;
      if (button.closest('#skill-applied') || (button.closest('#skill-definitions') && selected.has(id))) selected.delete(id);
      else selected.add(id);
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
    const rows = spells.filter((s) => {
      if (cls && !s.specs.some((p) => normalizedSpec(p).split('·')[0] === cls && (!spec || normalizedSpec(p) === cls + '·' + spec))) return false;
      if ($('skill-enhanced-only').checked && !window.TacticsModifiersData?.[s.id]?.rules.some((rule) =>
        !spec || rule.specs.includes(cls + '·' + spec))) return false;
      const tags = ids(s);
      if ([...selected].some((id) => !tags.has(id))) return false;
      return [s.id, s.name, ...(s.aliases || []), s.group, ...s.specs, ...[...tags].map((id) => byId.get(id).label)]
        .join(' ').toLowerCase().includes(q);
    });
    $('skills').classList.toggle('enhanced-cards', $('skill-enhanced-only').checked);
    if ($('skill-enhanced-only').checked) rows.sort((a, b) =>
      window.TacticsModifiersData[b.id].rules.length - window.TacticsModifiersData[a.id].rules.length);
    $('skill-applied').replaceChildren(...[...selected].map((id) => tagButton(id, true)));
    for (const button of $('skill-definitions').querySelectorAll('[data-tag-id]')) {
      button.setAttribute('aria-pressed', String(selected.has(button.dataset.tagId)));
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
  window.TacticsLibrary = { init, results, decorateCards };
})();
