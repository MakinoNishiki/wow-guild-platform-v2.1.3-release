(function () {
  'use strict';
  const { journal, stages, flags, byId } = TacticsData;
  const lookup = (id) => document.getElementById(id);
  const journalSource = 'https://wago.tools/db2/JournalEncounterSection?build=12.1.7.71087&filter%5BJournalEncounterID%5D=2895';
  const parents = new Map(journal.flatMap((s) => s.children.map((id) => [id, s])));
  WBGlossary.register(Object.entries(flags).map(([key, flag]) => ({
    ...flag, id: 'journal.' + key, kind: '冒险手册标记',
  })));
  let stage = 'all', filter = 'all', selected = 1298367, mode = 'map', bound = false;

  function badges(section) {
    return '<span class="journal-marks">' + section.markers.map((key) =>
      '<span class="journal-mark" data-mark="' + key + '">' + flags[key].name + '</span>'
    ).join('') + '</span>';
  }
  function stageLabels(id) {
    return stages.filter((s) => s.spells.includes(id)).map((s) => s.label).join('、');
  }
  function matching() {
    const group = stages.find((s) => s.key === stage);
    const rows = group ? group.spells.map((id) => byId.get(id)) : journal;
    return rows.filter((s) => filter === 'all' || s.markers.includes(filter));
  }
  function suspend() {
    TacticsMotion.dispose();
    TacticsMedia.dispose();
    lookup('media-pane').replaceChildren();
    lookup('demonstration').replaceChildren();
  }
  function renderMedia(section, clipKey) {
    suspend();
    const available = TacticsMedia.available(section.id, stage);
    if (mode !== 'map' && !available[mode]) mode = 'map';
    for (const b of lookup('guide-mode').querySelectorAll('[data-mode]')) {
      b.hidden = b.dataset.mode !== 'map' && !available[b.dataset.mode];
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    }
    lookup('media-pane').hidden = mode === 'map';
    lookup('demonstration').hidden = mode !== 'map';
    if (mode === 'map') TacticsMotion.mount(lookup('demonstration'), section, { phase: stage });
    else TacticsMedia.mount(lookup('media-pane'), section.id, mode, stage, clipKey);
  }
  function renderCurrent(section) {
    const parent = parents.get(section.id);
    lookup('boss-icon').src = section.image;
    lookup('mechanic-alerts').innerHTML = '<div class="guide-current"><div><h3 data-wb-skip>' +
      section.name + '</h3><p>' + stageLabels(section.id) + (parent ? ' · ' + parent.name + '的子效果' : '') +
      '</p></div>' + badges(section) + '</div><dl class="mechanic-facts">' + section.facts.map(([label, value]) => {
        const clip = TacticsMedia.factClip(section.id, stage, label);
        return '<dt>' + label + '</dt><dd>' + value + (clip ? ' <button type="button" class="fact-film" data-clip="' +
          clip + '">看对应片段 ↗</button>' : '') + '</dd>';
      }).join('') +
      '</dl><a class="source-link" href="' + section.source + '" target="_blank" rel="noopener">核对法术 ' + section.id + ' ↗</a>';
    WBGlossary.decorate(lookup('mechanic-alerts'));
    renderMedia(section);
  }
  function render() {
    WBGlossary.hide();
    const list = matching();
    if (!list.some((s) => s.id === selected)) selected = list[0]?.id || null;
    const current = byId.get(selected);
    lookup('guide-layout').classList.toggle('short-list', list.length > 0 && list.length <= 4);
    const stageName = stages.find((s) => s.key === stage)?.name || '所有阶段';
    for (const b of lookup('guide-stages').children) b.setAttribute('aria-pressed', String(b.dataset.stage === stage));
    for (const b of lookup('journal-filters').children) b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
    lookup('journal-count').textContent = list.length + ' 项';
    lookup('journal-count').setAttribute('aria-label', stageName + '，匹配 ' + list.length + ' 项');
    lookup('encounter-journal').innerHTML = list.map((s) => {
      const parent = parents.get(s.id);
      return '<div class="journal-entry" data-section="' + s.id + '"><div class="journal-heading"><button type="button" data-mechanic="' +
        s.id + '" aria-pressed="' + (s.id === selected) + '" aria-label="' + s.name + '"><img src="' + s.image +
        '" alt=""><span>' + s.name + (parent ? '<small>' + parent.name + ' · 子效果</small>' : '') +
        '</span></button>' + badges(s) + '</div></div>';
    }).join('');
    WBGlossary.decorate(lookup('encounter-journal'));
    lookup('boss').innerHTML = list.map((s) => '<option value="' + s.id + '">' + s.name + '</option>').join('');
    lookup('boss').hidden = lookup('boss-icon').hidden = lookup('guide-mode').hidden = !current;
    if (current) {
      lookup('boss').value = String(selected);
      renderCurrent(current);
    } else {
      suspend();
      lookup('mechanic-alerts').innerHTML = '<p class="journal-empty">本阶段的已整理条目中没有这类预警。</p><button type="button" data-clear-filter>查看本阶段全部技能</button>';
    }
  }
  function select(id) {
    selected = id;
    render();
  }
  function mount() {
    if (!bound) {
      lookup('guide-stages').innerHTML = [{ key: 'all', label: '全部阶段', name: '' }, ...stages].map((s) =>
        '<button type="button" data-stage="' + s.key + '"><b>' + s.label + '</b>' +
        (s.name ? '<small>' + s.name + '</small>' : '') + '</button>').join('');
      lookup('journal-filters').innerHTML = '<button type="button" data-filter="all">全部预警</button>' +
        ['interrupt', 'tank', 'healer', 'damage', 'deadly', 'important', 'mythic'].map((key) =>
          '<button type="button" data-filter="' + key + '"><img alt="" src="../../assets/icons/terms/' +
          flags[key].icon + '.svg">' + flags[key].name + '</button>').join('');
      lookup('journal-legend').innerHTML = Object.values(flags).map((a) =>
        '<p><b>' + a.name + '</b>　' + a.detail + '</p>').join('') +
        '<a href="' + journalSource + '" target="_blank" rel="noopener">核对正式服手册 · 12.1.7 ↗</a>';
      WBGlossary.decorate(lookup('journal-legend'));
      lookup('guide-stages').onclick = (event) => {
        const b = event.target.closest('[data-stage]');
        if (b) { stage = b.dataset.stage; render(); }
      };
      lookup('journal-filters').onclick = (event) => {
        const b = event.target.closest('[data-filter]');
        if (b) { filter = b.dataset.filter; render(); }
      };
      lookup('encounter-journal').onclick = (event) => {
        const b = event.target.closest('[data-mechanic]');
        if (!b) return;
        select(Number(b.dataset.mechanic));
        lookup('encounter-journal').querySelector('[data-mechanic="' + selected + '"]').focus({preventScroll:true});
        if (matchMedia('(max-width:850px)').matches) lookup('mechanic-view').scrollIntoView({block:'start'});
      };
      lookup('mechanic-alerts').onclick = (event) => {
        const clip = event.target.closest('[data-clip]');
        if (clip) {
          mode = 'film';
          renderMedia(byId.get(selected), clip.dataset.clip);
          lookup('media-pane').scrollIntoView({ block: 'nearest' });
          return;
        }
        if (!event.target.closest('[data-clear-filter]')) return;
        filter = 'all';
        render();
        lookup('boss').focus();
      };
      lookup('boss').onchange = (event) => select(Number(event.target.value));
      lookup('guide-mode').onclick = (event) => {
        const b = event.target.closest('[data-mode]');
        if (b && b.dataset.mode !== mode) { mode = b.dataset.mode; renderMedia(byId.get(selected)); }
      };
      lookup('journal-toggle').onclick = (event) => {
        const aside = lookup('guide-handbook');
        aside.hidden = !aside.hidden;
        lookup('guide-layout').classList.toggle('reading', aside.hidden);
        event.currentTarget.textContent = aside.hidden ? '展开手册' : '收起手册';
        event.currentTarget.setAttribute('aria-expanded', String(!aside.hidden));
      };
      bound = true;
    }
    render();
  }
  function prepareMechanic(id) {
    if (!byId.has(id)) return;
    stage = filter = 'all';
    mode = 'map';
    selected = id;
  }
  function state() { return { stage, filter, selected, mode }; }
  function restore(previous) {
    if (!previous || !byId.has(previous.selected)) return;
    stage = previous.stage;
    filter = previous.filter;
    selected = previous.selected;
    mode = previous.mode;
  }
  window.TacticsGuide = { mount, suspend, badges, prepareMechanic, state, restore };
})();

