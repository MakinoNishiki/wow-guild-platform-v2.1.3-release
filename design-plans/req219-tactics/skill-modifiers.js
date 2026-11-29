(() => {
  'use strict';
  const builds = new Map();
  const previewSpecs = new Map();
  const display = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  function buildFor(spec) {
    if (!builds.has(spec)) builds.set(spec, { talents: new Set(), tree: '', gear: new Map(), triggers: new Set() });
    return builds.get(spec);
  }
  const setKey = (rule) => rule.season + '/' + (rule.setName || rule.name);
  function available(rule, build) {
    if (rule.kind === 'set') return (build.gear.get(setKey(rule)) || 0) >= rule.pieces;
    return rule.kind !== 'hero' || rule.tree === build.tree;
  }
  function learned(rule, build) {
    return available(rule, build) && (rule.kind === 'set' || build.talents.has(rule.id));
  }
  const triggerKey = (spell, trigger) => spell.id + '/' + trigger;
  function active(rule, build, spell) {
    return learned(rule, build) && (!rule.trigger || build.triggers.has(triggerKey(spell, rule.trigger)));
  }
  function calculate(base, changes) {
    if (changes.some((c) => !['set','add','multiply'].includes(c.op) || !Number.isFinite(c.value))) return null;
    if (changes.length > 1 && (!changes[0].stackGroup ||
      changes.some((c) => c.stackGroup !== changes[0].stackGroup || c.op !== changes[0].op) ||
      changes[0].op === 'set')) return null;
    return changes.reduce((n, c) => {
      if (c.op === 'add') return n + c.value;
      if (c.op === 'multiply') return n * c.value;
      return c.value;
    }, base);
  }
  function unitText(value, unit) { return display.format(value) + unit; }
  function element(tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function selectField(host, label, key, values, value, update) {
    const field = element('label', label, 'mod-field'), select = element('select');
    select.dataset[key] = '';
    for (const [v, text] of values) select.add(new Option(text, v));
    select.value = String(value);
    select.onchange = () => update(select.value, select);
    field.append(select);
    host.append(field);
  }
  function toggle(host, title, key, id, checked, disabled, update) {
    const field = element('label', undefined, 'mod-check'), input = element('input');
    input.type = 'checkbox';
    input.dataset[key] = id;
    input.checked = checked;
    input.disabled = disabled;
    input.onchange = () => update(input.checked, input);
    field.append(input, document.createTextNode(title));
    host.append(field);
  }
  function refresh(input) {
    const card = input.closest('[data-skill]');
    const attr = input.getAttributeNames().find((name) => name.startsWith('data-'));
    const value = input.getAttribute(attr);
    document.querySelectorAll('#skills .skill-modifiers').forEach((host) => {
      draw(host, TacticsAssignment.spellById.get(Number(host.closest('[data-skill]').dataset.skill)));
    });
    const next = [...card.querySelectorAll('[' + attr + ']')].find((node) => node.getAttribute(attr) === value);
    if (next && !next.disabled) next.focus({ preventScroll: true });
  }
  function draw(host, spell) {
    const data = window.TacticsModifiersData[spell.id];
    const cls = document.getElementById('skill-class').value, chosenSpec = document.getElementById('skill-spec').value;
    const defaultSpec = [...new Set(data.rules.flatMap((r) => r.specs))].sort((a, b) =>
      data.rules.filter((r) => r.specs.includes(b)).length - data.rules.filter((r) => r.specs.includes(a)).length)[0];
    const spec = chosenSpec ? cls + '·' + chosenSpec : previewSpecs.get(spell.id) || defaultSpec;
    const rules = data.rules.filter((r) => r.specs.includes(spec)), build = buildFor(spec);
    host.replaceChildren(element('h3', '强化试算'));
    const specs = [...new Set(spell.specs)];
    if (!chosenSpec && specs.length > 1) {
      selectField(host, '试算专精', 'buildSpec', specs.map((s) => [s, s]), spec, (v, input) => {
        previewSpecs.set(spell.id, v);
        refresh(input);
      });
    } else host.append(element('p', spec, 'muted'));
    if (!rules.length) { host.append(element('p', '此专精的强化资料待核实。', 'muted')); return; }
    const trees = [...new Set(rules.filter((r) => r.kind === 'hero').map((r) => r.tree))];
    if (trees.length) {
      selectField(host, '英雄路线', 'heroTree', [['', '未选择英雄路线'], ...trees.map((t) => [t,t])], build.tree, (v, input) => {
        build.tree = v;
        refresh(input);
      });
    }
    const sets = new Map(rules.filter((r) => r.kind === 'set').map((r) => [setKey(r), r]));
    for (const [key, set] of sets) {
      host.append(element('p', set.season + ' · ' + (set.setName || set.name), 'muted'));
      selectField(host, '套装件数', 'setPieces',
        [0,1,2,3,4,5].map((n) => [String(n), n + ' 件']), build.gear.get(key) || 0, (v, input) => {
          build.gear.set(key, Number(v));
          refresh(input);
        });
    }
    for (const trigger of new Set(rules.map((r) => r.trigger).filter(Boolean))) {
      const enabled = rules.some((r) => r.trigger === trigger && learned(r, build)), key = triggerKey(spell, trigger);
      if (!enabled) build.triggers.delete(key);
      toggle(host, '假设' + trigger, 'trigger', trigger, enabled && build.triggers.has(key), !enabled, (checked, input) => {
        if (checked) build.triggers.add(key); else build.triggers.delete(key);
        refresh(input);
      });
    }
    const effects = element('div', undefined, 'modifier-values');
    effects.setAttribute('aria-live', 'polite');
    const used = new Set(rules.flatMap((r) => r.changes.map((c) => c.metric)));
    for (const [key, metric] of Object.entries(data.metrics)) {
      if (!used.has(key)) continue;
      const changes = rules.filter((r) => active(r, build, spell)).flatMap((r) => r.changes.filter((c) => c.metric === key));
      const value = calculate(metric.base, changes);
      const row = element('p', metric.label + ' ' + unitText(metric.base, metric.unit), 'modifier-result');
      row.dataset.metric = key;
      if (changes.length && value === null) row.append(element('strong', '（组合效果待核实）'));
      else if (changes.length) {
        const diff = value - metric.base, deltaUnit = metric.unit === '%' ? ' 个百分点' : metric.unit;
        const delta = (diff > 0 ? '+' : '') + unitText(diff, deltaUnit);
        row.append(element('strong', '（试算 ' + unitText(value, metric.unit) + '，' + delta + '）'));
      }
      effects.append(row);
    }
    const additionalTags = new Set(rules.filter((r) => active(r, build, spell)).flatMap((r) => r.addedTags || []));
    if (additionalTags.size) {
      const names = [...additionalTags].map((id) => TacticsTags.byId.get(id).label);
      effects.append(element('p', '强化后可用 · ' + names.join('、'), 'modifier-result'));
    }
    host.append(effects);
    const sourceList = element('details'), sourceLinks = new Map();
    sourceList.append(element('summary', '正式服数据依据'));
    const shownTalents = new Set();
    let previousSet = '';
    for (const rule of rules) {
      const row = element('div', undefined, 'modifier-rule'), enabled = available(rule, build);
      if (rule.kind === 'set') {
        const heading = setKey(rule) + '/' + rule.pieces;
        if (heading !== previousSet) row.append(element('b', rule.pieces + ' 件套装效果'));
        else row.classList.add('same-bonus');
        previousSet = heading;
      }
      else if (!shownTalents.has(rule.id)) {
        shownTalents.add(rule.id);
        toggle(row, (rule.kind === 'hero' ? '英雄天赋 · ' : '天赋 · ') + rule.name, 'ruleId', rule.id,
        build.talents.has(rule.id) && enabled, !enabled, (checked, input) => {
          if (checked && rule.choiceGroup) {
            for (const entry of Object.values(window.TacticsModifiersData)) {
              for (const other of entry.rules) {
                if (other.specs.includes(spec) && other.choiceGroup === rule.choiceGroup) build.talents.delete(other.id);
              }
            }
          }
          if (checked) build.talents.add(rule.id); else build.talents.delete(rule.id);
          refresh(input);
        });
      } else row.classList.add('same-bonus');
      const note = [];
      const figures = rule.changes.map((change) => {
        const metric = data.metrics[change.metric];
        if (change.op === 'multiply') return metric.label + ' ×' + display.format(change.value);
        if (change.op === 'set') return metric.label + '为 ' + unitText(change.value, metric.unit);
        return metric.label + ' ' + (change.value > 0 ? '+' : '') +
          unitText(change.value, metric.unit === '%' ? ' 个百分点' : metric.unit);
      });
      row.append(element('small', (rule.trigger ? rule.trigger + '时，' : '') + figures.join(' · ')));
      if (rule.tree && !enabled) note.push('需选择' + rule.tree);
      if (rule.condition) note.push(rule.condition);
      if (rule.trigger && !rule.condition) note.push('仅在' + rule.trigger + '时生效');
      if (note.length) row.append(element('small', note.join('。')));
      const citation = sourceLinks.get(rule.source) || { label: (rule.kind === 'set' ? rule.pieces + ' 件 · ' : '') + rule.name, evidence: new Set() };
      for (const url of rule.evidence || []) citation.evidence.add(url);
      sourceLinks.set(rule.source, citation);
      host.append(row);
    }
    const tableNames = { SpellEffect: '效果数值', ItemSetSpell: '套装件数', SpellDuration: '持续时间', TraitSubTree: '英雄路线',
      TraitDefinition: '天赋节点', TraitNodeEntry: '天赋选项' };
    for (const [url, citation] of sourceLinks) {
      const line = element('div', undefined, 'modifier-source');
      for (const [i, link] of [url, ...citation.evidence].entries()) {
        const table = new URL(link).pathname.split('/').filter(Boolean).pop();
        const source = element('a', (i ? tableNames[table] || '关联记录' : citation.label) + ' ↗');
        source.href = link; source.target = '_blank'; source.rel = 'noopener';
        line.append(source);
      }
      sourceList.append(line);
    }
    host.append(sourceList);
  }
  function mount(card, spell) {
    if (!window.TacticsModifiersData?.[spell.id]) return;
    const host = element('section', undefined, 'skill-modifiers');
    host.setAttribute('aria-label', spell.name + '强化试算');
    host.dataset.wbSkip = '';
    card.append(host);
    draw(host, spell);
  }
  window.TacticsModifiers = { mount };
})();
