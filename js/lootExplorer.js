// BUG-160 · 同一份公开数据，列表与详情共用选档结果。
(() => {
  'use strict';
  // The public planner uses dungeon art before loot filters and upgrades load.
  // Read those dependencies only when the loot view actually mounts.
  const artwork = new Map([
    ['艾杰斯亚学院',[4742929,4742939]], ['毒牙祭坛',[7956179,7956178]],
    ['梦境裂隙',[7570502,7570500]], ['密谋小径',[7467175,7467177]],
    ['魔导师平台',[7467174,7467176]], ['虚影尖塔',[7507133,7507134]],
    ['进军奎尔丹纳斯',[7480124,7480125]], ['迈萨拉洞窟',[7478529,7478532]],
    ['纳洛拉克的洞穴',[7478530,7478533]], ['孢陨幽境',[7852030,7852011]],
    ['节点希纳斯',[7570501,7570499]], ['虚空之痕竞技场',[7479110,7479111]],
    ['夺目谷',[7478528,7478531]], ['风行者之塔',[7464937,7464939]],
    ['烈毒之渊',[8039534,8039535]], ['萨隆矿坑',[608210,608249]],
    ['诸王之眠',[2178269,2177723]], ['潮缚石窟',[8164253,8164259]],
    ['基希克斯破封',[8280898,8280897]], ['塞塔里斯神庙',[2178273,2177727]],
    ['执政团之座',[1718213,1718205]], ['红玉新生法池',[4742927,4742937]],
    ['通天峰',[1041999,1041989]]
  ]);
  const artUrl = id => '/assets/loot-art/v1/' + Number(id) + '.png';
  const scene = (name, index) => {
    const id = artwork.get(name)?.[index];
    return id ? '<img class="sketch" alt="" src="' + artUrl(id) + '">' : '';
  };
  const sources = {raid:'团队副本', dungeon:'大秘境', sets:'套装一览'};
  const unique = array => [...new Set(array)];
  function track(action) {
    try { window.WBTrack?.event('lootdrop_' + action); } catch (_) { /* 统计不可阻塞查阅 */ }
  }
  function options(el, list, title) {
    const old = el.value;
    el.replaceChildren(new Option(title, ''), ...list.map(x => typeof x === 'string'
      ? new Option(x, x) : new Option(x.name_zh, x.id)));
    if (Array.from(el.options).some(o => o.value === old)) el.value = old;
  }
  function rowsFor(state) {
    const taxonomy = window.LootTaxonomy;
    const instances = new Map([...state.raids, ...state.dungeons].map(x => [x.id, x.sort_order || 0]));
    const bosses = new Map(state.bosses.map(x => [x.id, x.boss_order || 0]));
    const season = state.seasons.find(x => x.id === state.seasonId)?.name;
    return [...state.loot, ...state.dungeonLoot].filter(x => x.season_id === state.seasonId).map(raw => {
      const unlock = taxonomy.redeemableTierPieces(state.tierPieces, taxonomy.tierTokenMatch(raw), state.seasonId)
        .map(p => ({name:p.item_name, id:p.official_item_id, ...taxonomy.tierPiecePresentation(p.official_item_id)}));
      const id = Number(raw.official_item_id) || null;
      const name = raw.item_name || '未命名装备';
      const mainHand = raw.slot === '单手' && raw.note?.startsWith('主手武器（客户端原值主手');
      const slot = mainHand ? '仅限主手' : raw.slot || '';
      const type = raw.item_type || '';
      const instance = raw.instance_name || '其他副本';
      const boss = raw.boss_name || '整体池';
      const source = raw.source;
      const key = [id, name, taxonomy.priorLootName(raw), instance, boss, type, slot, raw.slot,
        ...unlock.flatMap(p => [p.id, p.name])].join(' ').toLowerCase();
      // 行标识独立于物品编号，同一物品的不同赛季、来源可有不同数据。
      return {raw, season, id, name, slot, type, instance, boss, source, key, unlock,
        uid:source + '-' + raw.id, curse:raw.venomcurse, note:raw.note,
        icon:raw.historyIcon || taxonomy.lootIconUrl(raw.icon_id, raw.icon_name)};
    }).sort((a, b) => (instances.get(a.raw.instance_id) - instances.get(b.raw.instance_id))
      || a.instance.localeCompare(b.instance, 'zh') || (bosses.get(a.raw.boss_id) - bosses.get(b.raw.boss_id))
      || a.boss.localeCompare(b.boss, 'zh') || a.slot.localeCompare(b.slot, 'zh') || a.name.localeCompare(b.name, 'zh'));
  }

  function mount({host, state, esc, matchesFit, renderTierSets, bindTierFilters, toggleCollapse, categories, getCollapsed}) {
    const taxonomy = window.LootTaxonomy;
    const upgrades = window.WBLootUpgrades;
    const root = host.closest('#page-lootdrop');
    const $ = id => host.querySelector('#dpx-' + id);
    const link = new URLSearchParams(location.search);
    const compact = matchMedia('(max-width: 920px)');
    const narrow = matchMedia('(max-width: 560px)');
    const stats = window.WBLootRewards.create(link);
    const archive = window.WBLootArchive?.create({state, host, link, track, esc, stats, redraw: era => {
      if(era==='mid2' && !inSets){
        // A delayed supplement may not reset a chosen difficulty, 3D viewer or open upgrade controls.
        const extra=host.querySelector('[data-current-extra]'), current=filtered.find(x=>x.uid===selected);
        if(extra && current)extra.outerHTML=archive.detail(current,{to:Number(extra.dataset.level)});
      }else render();
    }});
    const backdrop = (name, index) => archive?.image(name, index) || scene(name, index);
    const itemId = Number(link.get('item'));
    const target = itemId > 0 && [...state.loot, ...state.dungeonLoot]
      .find(r => Number(r.official_item_id) === itemId && (!archive || !link.has('raid') || r.instance_name===link.get('raid')) &&
        (!archive || !link.has('era') || r.season_id === state.seasonId) && (!link.has('season') ||
        state.seasons.some(s => s.id === r.season_id && s.name === link.get('season'))));
    if (target) state.seasonId = target.season_id;
    const fromView = view => view === 'dungeon' ? 'dungeon' : 'raid';
    let source = target?.source || fromView(link.get('view'));
    let revealed = target?.id;
    const searchFolds = new Set();
    let instance = target?.instance_name || '';
    let selected = target ? source + '-' + target.id : '';
    let requestedTarget = target && link.get('target');
    let rows = [], filtered = [], inSets = !link.has('item') && (location.pathname === '/library/sets/' || link.get('view') === 'sets');
    function selectView(view) {
      inSets = view === 'sets';
      if (!inSets && source !== view) {
        source = view;
        instance = $('boss').value = '';
      }
    }
    // A shared item takes priority on entry. Once the visitor changes tabs
    // it must not override their new choice on reload or on a copied link.
    function syncView() {
      if (location.pathname !== '/library/loot/' && location.pathname !== '/library/sets/' && location.hash !== '#/lootdrop') return;
      const url = new URL(location.href);
      url.pathname = inSets ? '/library/sets/' : '/library/loot/';
      url.hash = '';
      if (!inSets && source === 'dungeon') url.searchParams.set('view', 'dungeon');
      else url.searchParams.delete('view');
      if (url.searchParams.has('item')) {
        url.searchParams.delete('item');
        url.searchParams.delete('target');
      }
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    }
    let collection;
    let searchTimer, previousSearch = '', savedTop = null, active = true;
    const icon = (url, label) => '<span class="icon">' +
      (url ? '<img alt="" src="' + esc(url) + '" loading="lazy">' : '') +
      '<small' + (url ? ' hidden' : '') + '>' + esc(label) + '</small></span>';
    const slotLabel = x => !x.type || x.type === '其它' ? x.slot :
      (x.type.includes(x.slot) || x.slot === '套装兑换物' ? x.type : x.type + ' · ' + x.slot);
    const pressed = value => ' aria-pressed="' + Boolean(value) + '"';
    const svg = d => '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">' + d + '</svg>';

    root.classList.add('dp-exploring');
    host.innerHTML = `
      <div class="dp-explorer">
        <div class="heading">
          <nav id="dpx-sources" aria-label="掉落类型"></nav>
          <select id="dpx-season" aria-label="选择赛季"></select>
        </div>
        <div id="dpx-sets" hidden>
          <div class="dp-tier-filters">
            <select aria-label="套装职业" id="dpTierClass"></select>
            <select aria-label="套装职责" id="dpTierRole"></select>
            <select aria-label="套装专精" id="dpTierSpec"></select>
          </div>
          <div class="dp-tiers" id="dpx-setList"></div>
        </div>
        <div id="dpx-query">
          <div id="dpx-instances" role="group" aria-label="选择副本"></div>
          <section class="controls" aria-label="装备筛选">
            <div class="filters">
              <div class="search">
                ${svg('<circle cx="10" cy="10" r="7"></circle><path d="m15 15 6 6"></path>')}
                <input type="search" id="dpx-search" placeholder="搜装备、物品 ID 或首领" autocomplete="off" aria-label="搜索装备、物品 ID 或首领">
              </div>
              <select id="dpx-role" aria-label="掉落职业"></select>
              <select id="dpx-spec" aria-label="掉落专精"></select>
              <select id="dpx-slot" aria-label="选择部位"></select>
              <button type="button" id="dpx-more" aria-expanded="false" aria-controls="dpx-options">
                ${svg('<path d="M3 7h9m4 0h5M3 17h5m4 0h9"></path><circle cx="14" cy="7" r="2"></circle><circle cx="10" cy="17" r="2"></circle>')}
                <span>更多筛选</span>
              </button>
              <button type="button" id="dpx-reset">重置</button>
            </div>
            <div id="dpx-options" hidden>
              <fieldset id="dpx-primary"><legend>主属性</legend></fieldset>
              <fieldset id="dpx-second"><legend>副属性</legend></fieldset>
              <label><input id="dpx-curse" type="checkbox">毒咒</label>
              <label><input id="dpx-effect" type="checkbox">有特效</label>
              <fieldset id="dpx-types"><legend>装备类型</legend></fieldset>
              <fieldset id="dpx-slots"><legend>多选部位</legend></fieldset>
              <div class="pool-choice"><select id="dpx-type" aria-label="具体装备类型"></select>
              <label><input id="dpx-pool" type="checkbox">按副本合并首领</label></div>
            </div>
            <div class="summary">
              <div id="dpx-result" role="status"></div>
              <div id="dpx-rewards" class="choices"></div>
              <select id="dpx-boss" aria-label="选择首领"></select>
            </div>
            <div id="dpx-note" hidden></div>
          </section>
          <div class="layout">
            <section id="dpx-rows" aria-label="装备列表"></section>
            <aside id="dpx-desktop" aria-label="装备详情"><div id="dpx-info"></div></aside>
          </div>
        </div>
        <div class="modal-overlay" id="dpx-sheet" role="dialog" aria-label="装备详情" aria-modal="true">
          <div class="modal"><button type="button" id="dpx-close" aria-label="关闭详情">×</button></div>
        </div>
      </div>`;
    const controls = host.querySelector('.controls');
    const sheet = $('sheet');
    const panel = $('info');
    const opened = () => sheet.classList.contains('show');
    function selectedButton() { return $('rows').querySelector('[data-uid][aria-pressed=true]'); }
    function hideSheet() {
      if (opened()) closeModal(sheet.id);
    }
    function updateAppearance() {
      const anchor = $('appearance');
      if (!anchor || !collection) return;
      const row = filtered.find(x => x.uid === selected);
      if(!row)return;
      if(archive?.appearance(anchor,collection,row))return;
      if ((row.origin !== 'journal' && row.origin !== 'estimate') || row.source !== 'raid') return;
      const item = collection.items.find(x => x.id === row.id && (x.raid || collection.raid) === row.instance && x.boss === row.boss);
      const variant = item?.variants?.find(v => v.difficulty === row.difficulty && (v.glb || v.tryOn));
      if (!Number.isSafeInteger(variant?.source) || variant.source < 1) return;
      anchor.href = '/library/collection/#/item/' + row.id + '/' + variant.source;
      anchor.hidden = false;
      anchor.onclick = () => track('appearance');
    }
    function showDetails(open = false) {
      window.LootAppearance?.clear();
      const row = filtered.find(x => x.uid === selected);
      if (!row || inSets || !compact.matches) hideSheet();
      if (!row || inSets || (compact.matches && !open && !opened())) {
        panel.replaceChildren();
        return;
      }
      (compact.matches ? sheet.querySelector('.modal') : $('desktop')).append(panel);
      panel.innerHTML = `
        <div class="cover">
          ${backdrop(row.instance, 1)}${icon(row.icon, row.slot)}
          <div><h2>${esc(row.name)}</h2><div class="sub">${esc(slotLabel(row))}</div></div>
        </div>
        <div class="content">
          <div class="id">
            <b>${row.ilvl ? esc(row.tierLabel) + ' · <span class="up-value">物品等级 ' + esc(row.ilvl) + '</span>' : archive?.heading(row) || '装等未收录'}</b>
            ${row.id ? '<button type="button" id="dpx-copy" aria-label="复制物品 ID ' + row.id + '">ID ' + row.id +
              svg('<rect x="8" y="8" width="13" height="13" rx="2"></rect><path d="M15 5V3H3v12h2"></path>') + '</button>' : ''}
          </div>
          ${compact.matches ? '<div class="choices" id="dpx-detailChoices">' + stats.picker(source, state.seasonId) + '</div>' : ''}
          ${upgrades?.render(row.upgrade, row.raidReward) || ''}
          <div id="dpx-stats">${stats.details(row)}${archive?.detail(row) || ''}</div>
          ${window.LootAppearance ? '<div id="appearance" hidden></div>' : ''}
          <a hidden id="dpx-appearance" target="_blank" rel="noopener" aria-label="在新标签页查看当前难度的装备外观">查看外观 ↗</a>
          ${row.note && !row.note.includes('库 slot') ? '<p class="hint">' + esc(row.note) + '</p>' : ''}
          ${row.unlock.length ? '<h3>可兑换套装部件</h3>' + row.unlock.map(x =>
            '<div class="unlock">' + icon(x.thumb || (x.iconId && artUrl(x.iconId)),'套装') + '<div>' + (archive?.pieceLink(x) || esc(x.name)) +
            '<div class="sub">' + esc([x.className, x.secondary?.join(' / '), 'ID ' + x.id].filter(Boolean).join(' · ')) +
            '</div></div></div>').join('') : ''}
          <div class="from"><h3>掉落来源</h3><strong>${esc(row.instance)}</strong><span class="sep">›</span>${esc(row.boss)}
            <div class="sub">${sources[row.source]} · ${esc(row.season)}</div>
          </div>
          <p class="hint" id="dpx-origin">${archive?.provenance(row) || stats.provenance(row)}</p>
        </div>`;
      upgrades?.bind($('upgrade'), row.upgrade, () => track('upgrade_open'),
        () => track('upgrade_rank'), () => track('upgrade_target'), (from,to) => {
          const view = upgrades.preview(row,from,to);
          $('stats').innerHTML = stats.details(row,view) + (archive?.detail(row,view) || '');
          $('origin').textContent = view ? '按国服客户端数据推算，不计宝石和附魔。收起升级明细可回看初始属性。' : stats.provenance(row);
        }, row.raw.id === target?.id ? requestedTarget : null);
      requestedTarget = null;
      updateAppearance();
      if (window.LootAppearance && active && !row.raw.historical) {
        $('appearance').textContent = '前往幻化图鉴 ↗';
        window.LootAppearance.mount(panel.querySelector('#appearance'), row, row.difficulty, track);
      }
      const copy = $('copy');
      if (copy) copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(String(row.id));
          copy.textContent = '已复制 ' + row.id;
          track('copy');
        } catch {
          copy.textContent = '请手动复制 ' + row.id;
        }
      };
      panel.scrollTop = 0;
      if (compact.matches && open && !opened()) {
        openModal(sheet.id);
        $('close').focus({preventScroll:true});
      }
    }
    function itemButton(x) {
      const sub = stats.inline(x.secondary, true);
      const hint = x.slot === '套装兑换物' ? '' : x.effect ? (x.effect.includes('使用：') ? '使用' : '装备特效') :
        x.archiveEffects?.length ? x.archiveEffects[0].type+'效果' : x.referenceEffect ? '特效参考' : '';
      return `<button type="button" class="loot" data-uid="${esc(x.uid)}" data-id="${x.id || ''}"${pressed(selected === x.uid)}>
        ${icon(x.icon,x.slot)}
        <span class="item-name"><strong>${esc(x.name)}</strong>
          <span class="sub">${esc(slotLabel(x))}${x.curse ? '<span class="poison">毒咒</span>' : ''}${stats.sockets(x.sockets,true)}${stats.inline(x.primary)}</span>
        </span>
        <span class="bonus">${sub || (x.unlock.length ? '可兑换 ' + x.unlock.length + ' 件' : hint)}</span>
        ${x.ilvl ? '<span class="up-level"><span class="ilvl">' + esc(x.ilvl) + '</span>' +
          (upgrades?.list(x.upgrade) || '') + '</span>' : ''}
        <span class="arrow" aria-hidden="true">›</span>
      </button>`;
    }

    function renderSets() {
      if (!inSets) return;
      if (archive) return archive.renderSets($('sets'));
      bindTierFilters();
      $('setList').innerHTML = renderTierSets();
    }
    const selectedIn = id => Array.from($(id).querySelectorAll('input:checked'), c => c.value);
    function checks(id, labels) {
      const previous = selectedIn(id);
      $(id).querySelectorAll('label').forEach(label => label.remove());
      $(id).insertAdjacentHTML('beforeend',labels.map(name =>
        '<label class="' + stats.colour(name) + '"><input type="checkbox" value="' + esc(name) + '"' +
        (previous.includes(name) ? ' checked' : '') + '>' + esc(name) + '</label>').join(''));
    }
    function updateSpecs() {
      const cls = $('role').value;
      options($('spec'), state.specs.filter(s => s.class_id === cls), narrow.matches ? '专精' : '全部专精');
      $('spec').disabled = !cls;
    }
    function reset() {
      for (const id of ['role','spec','slot','type','boss','search']) $(id).value = '';
      for (const input of $('options').querySelectorAll('input')) input.checked = false;
      previousSearch = instance = selected = '';
      searchFolds.clear();
      revealed = null;
      clearTimeout(searchTimer);
      updateSpecs();
      stats.reset();
    }
    const typeFilters = [...categories.weapon, ...categories.armor];
    function refresh() {
      archive?.prepare();
      const season = $('season');
      season.replaceChildren(...[...state.seasons].sort((a,b) => String(b.start_date).localeCompare(String(a.start_date)))
        .map(s => new Option(s.name, s.id)));
      season.value = state.seasonId;
      rows = rowsFor(state);
      archive?.enrich(rows);
      options($('role'), state.classes, '全部职业');
      updateSpecs();
      options($('slot'), unique(rows.map(x => x.slot).filter(Boolean)), '全部部位');
      options($('type'), unique(rows.map(x => x.type).filter(Boolean)), '全部具体类型');
      checks('slots', unique(rows.map(x => x.slot).filter(Boolean)));
      checks('types', typeFilters.filter(f => rows.some(x => f.match(x.raw))).map(f => f.key));
      $('curse').disabled = !rows.some(x => x.curse);
      if ($('curse').disabled) $('curse').checked = false;
      compactLabels();
      render();
    }
    function paintGroups() {
      const pool = $('pool').checked;
      const collapsed = getCollapsed();
      const groups = new Map();
      for (const row of filtered) {
        const key = pool ? row.source + ':' + row.raw.instance_id : 'boss:' + (row.raw.boss_id || row.raw.instance_id);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
      $('rows').innerHTML = [...groups].map(([key, group]) => {
        const r = group[0];
        const level = group.some(x => x.ilvl);
        const hidden = $('search').value.trim() ? searchFolds.has(key) :
          collapsed.has(key) && !group.some(x => x.raw.id === revealed);
        return `<article class="${level ? '' : 'no-level'}">
          <button type="button" class="group" data-group="${esc(key)}" aria-expanded="${!hidden}">
            <strong>${esc(pool ? r.instance : r.boss)}</strong>
            <span class="where">${pool ? group.length + ' 件' : esc(r.instance)}</span>
            ${level ? '<span class="level">装等</span>' : '<span class="pending">装等未收录</span>'}
          </button>
          <div ${hidden ? 'hidden' : ''}>${group.map(itemButton).join('')}</div>
        </article>`;
      }).join('') || '<div class="empty">没有符合条件的装备。<button type="button" id="dpx-clear">清除筛选</button></div>';
      $('desktop').hidden = !filtered.length;
      showDetails();
    }
    function render(searching = false) {
      stats.apply(rows);
      archive?.apply(rows, source, inSets);
      for (const x of rows) x.upgrade = upgrades?.resolve(x, stats.state);
      // B 批的毒咒列为物品级标签。只对本档采到对应词条的装备展示，不能把随机档的减毒效果当毒咒。
      for (const x of rows) x.curse = x.raw.venomcurse && /其他次要属性降低/.test(x.effect) ? x.raw.venomcurse : '';
      const q = $('search').value.trim().toLowerCase();
      const primary = selectedIn('primary'), secondary = selectedIn('second');
      const slots = selectedIn('slots');
      const types = selectedIn('types');
      const defs = typeFilters.filter(f => types.includes(f.key));
      const count = primary.length + secondary.length + types.length + slots.length +
        Number(Boolean($('type').value)) + ['curse','effect','pool'].filter(k => $(k).checked).length;
      $('more').querySelector('span').textContent = count ? '筛选 ' + count : narrow.matches ? '筛选' : '更多筛选';
      $('more').setAttribute('aria-label','更多筛选' + (count ? '，已选 ' + count + ' 项' : ''));
      $('more').classList.toggle('active', !!count);
      const role = $('role').value, spec = $('spec').value;
      const slot = $('slot').value, type = $('type').value;
      const effect = $('effect').checked, curse = $('curse').checked;
      const matches = rows.filter(x => {
        if (x.excludeToken) return false;
        if (q && !x.key.includes(q)) return false;
        if (role && (x.allowed ? !x.allowed.includes(role) : !matchesFit(x.raw, role, spec))) return false;
        if (slots.length ? !slots.includes(x.slot) : slot && x.slot !== slot) return false;
        if (type && type !== x.type) return false;
        if (defs.length && !defs.some(d => d.match(x.raw))) return false;
        if (!primary.every(v => x.primary.some(([k]) => k === v))) return false;
        if (!secondary.every(v => x.secondary.some(([k]) => k === v))) return false;
        if (curse && !x.curse) return false;
        return !effect || ((x.effect || x.referenceEffect || x.archiveEffects?.length) && x.slot !== '套装兑换物');
      });
      const pools = {raid:matches.filter(x => x.source === 'raid'), dungeon:matches.filter(x => x.source === 'dungeon')};
      const other = source === 'raid' ? 'dungeon' : 'raid';
      if (searching && q && !pools[source].length && pools[other].length) {
        source = other;
        syncView();
        if(archive)return render();
      }
      const pool = pools[source];
      $('sources').hidden = inSets;
      $('sources').innerHTML = Object.entries(sources).filter(([key]) => key !== 'sets').map(([key, label]) =>
        '<button type="button" data-source="' + key + '"' + pressed(key === (inSets ? 'sets' : source)) + '>' +
        label + (pools[key] ? '<small>' + pools[key].length + '</small>' : '') + '</button>').join('');
      $('sets').hidden = !inSets;
      $('query').hidden = inSets;
      archive?.sync(source,inSets);
      if (inSets) {
        if (archive) showDetails();
        return renderSets();
      }
      const areas = unique(rows.filter(x => x.source === source).map(x => x.instance));
      if (!areas.includes(instance)) instance = '';
      $('instances').classList.toggle('multi', areas.length > 3);
      $('instances').innerHTML = areas.map(name => {
        const total = pool.filter(x => x.instance === name).length;
        return '<button type="button" data-instance="' + esc(name) + '"' + pressed(instance === name) +
          (!total && instance !== name ? ' disabled' : '') + '>' + backdrop(name, 0) +
          '<strong>' + esc(name) + '</strong><span>' + total + ' 件</span></button>';
      }).join('');
      const areaItems = pool.filter(x => !instance || x.instance === instance);
      options($('boss'), unique(areaItems.map(x => x.boss)), '全部首领');
      const boss = $('boss').value;
      filtered = areaItems.filter(x => !boss || x.boss === boss);
      if (!filtered.some(x => x.uid === selected)) selected = filtered[0]?.uid;
      $('rewards').innerHTML = stats.picker(source, state.seasonId);
      $('reset').disabled = !(q || role || instance || boss || slot || count || stats.active(source, state.seasonId));
      $('result').innerHTML = (instance ? '<button type="button" id="dpx-all">全部副本</button><span class="sep">›</span>' + esc(instance) : '全部副本') +
        ' <span class="total">共 <b>' + filtered.length + '</b> 件</span>';
      const estimated = filtered.some(x => x.origin === 'estimate');
      $('note').hidden = !role && !estimated;
      $('note').textContent = (estimated ? (source === 'raid' ? '按宝库装等推算，仅比较装备，不含兑换物。具体奖励以游戏内战利品表为准。' :
        '钥石奖励的属性与特效按客户端数据推算。') : '') +
        (role ? '按护甲与已知专精条件初筛，未核实的武器和饰品保留在列表中。' : '');
      paintGroups();
    }

    const tabFocus = () => $('sources').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    function toResults() {
      const offset = $('instances').getBoundingClientRect().bottom - controls.getBoundingClientRect().top;
      if (offset < 0) window.scrollBy(0, offset);
    }
    host.addEventListener('error', event => {
      if (event.target.tagName !== 'IMG') return;
      event.target.hidden = true;
      const fallback = event.target.nextElementSibling;
      if (fallback?.tagName === 'SMALL') fallback.hidden = false;
    },true);
    $('sources').onclick = event => {
      const btn = event.target.closest('[data-source]');
      if (!btn || btn.getAttribute('aria-pressed') === 'true') return;
      selectView(btn.dataset.source);
      syncView();
      render();
      tabFocus();
      if (inSets) track('sets');
      else track('source');
    };
    $('instances').onclick = event => {
      const btn = event.target.closest('[data-instance]');
      if (!btn || btn.disabled) return;
      const name = btn.dataset.instance;
      instance = name === instance ? '' : name;
      $('boss').value = '';
      render();
      Array.from($('instances').children).find(b => b.dataset.instance === name)?.focus({preventScroll:true});
      track('instance');
    };
    $('result').onclick = event => {
      if (event.target !== $('all')) return;
      instance = $('boss').value = '';
      render();
      track('instance');
    };
    $('more').onclick = () => {
      toResults();
      $('options').hidden = !$('options').hidden;
      $('more').setAttribute('aria-expanded', String(!$('options').hidden));
    };
    $('reset').onclick = () => {
      reset();
      render();
      toResults();
      $('search').focus({preventScroll:true});
      track('filter');
    };
    $('season').onchange = event => {
      if (state.seasonId === event.target.value) return;
      state.seasonId = event.target.value;
      root.querySelector('#dpSeasonSelect').value = state.seasonId;
      reset();
      if (archive) syncView();
      refresh();
      track('season');
      archive?.trackSeason();
    };
    for (const id of ['role','spec','slot','options','boss']) $(id).onchange = event => {
      if (id === 'role') updateSpecs();
      if (id === 'slot') $('slots').querySelectorAll('input').forEach(input => input.checked = false);
      if (event.target.closest('#dpx-slots')) $('slot').value = '';
      render();
      toResults();
      track('filter');
    };
    function countSearch() {
      clearTimeout(searchTimer);
      const query = $('search').value.trim().toLowerCase();
      if (!query || previousSearch === query || inSets || !active || document.hidden) return;
      previousSearch = query;
      if (filtered.length) track('search');
      else track('empty');
    }
    $('search').oninput = event => {
      clearTimeout(searchTimer);
      if (event.isComposing) return;
      searchFolds.clear();
      revealed = null;
      instance = $('boss').value = '';
      render(true);
      toResults();
      if ($('search').value.trim()) searchTimer = setTimeout(countSearch, 450);
      else previousSearch = '';
    };
    $('search').onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) countSearch();
    };
    for (const el of [$('rewards'), panel]) el.addEventListener('change',event => {
      const choice = event.target.dataset.choice;
      if (!choice || !stats.change(event.target)) return;
      render();
      el.querySelector('[data-choice="' + choice + '"]')?.focus({preventScroll:true});
      if (choice === 'difficulty') track('difficulty');
      if (choice === 'level') track('level');
      if (choice === 'reward' || choice === 'raidReward') track('reward');
    });
    $('rows').onclick = event => {
      if (event.target === $('clear')) return $('reset').click();
      const group = event.target.closest('[data-group]');
      if (group) {
        const key = group.dataset.group;
        const hidden = !group.nextElementSibling.hidden;
        if ($('search').value.trim()) {
          if (hidden) searchFolds.add(key);
          else searchFolds.delete(key);
        } else {
          revealed = null;
          if (getCollapsed().has(key) !== hidden) toggleCollapse(key);
        }
        group.nextElementSibling.hidden = hidden;
        group.setAttribute('aria-expanded', String(!hidden));
        return;
      }
      const button = event.target.closest('[data-uid]');
      if (!button) return;
      const changed = selected !== button.dataset.uid || (compact.matches && !opened());
      selectedButton()?.setAttribute('aria-pressed','false');
      selected = button.dataset.uid;
      if(archive && changed && new URLSearchParams(location.search).has('item'))syncView();
      button.setAttribute('aria-pressed','true');
      showDetails(true);
      if (changed) track('detail');
    };
    if (!archive) $('sets').addEventListener('change', () => track('filter'));
    $('setList').onclick = event => {
      const btn = event.target.closest('[data-collapse]');
      if (btn) toggleCollapse(btn.dataset.collapse);
    };
    $('close').onclick = hideSheet;
    sheet.onclick = event => { if (event.target === sheet) hideSheet(); };
    sheet.onkeydown = event => {
      if (event.key !== 'Tab') return;
      const items = [...sheet.querySelectorAll('button,select,summary')];
      const i = items.indexOf(document.activeElement);
      if ((event.shiftKey && i === 0) || (!event.shiftKey && i === items.length - 1)) {
        event.preventDefault();
        items[event.shiftKey ? items.length - 1 : 0].focus();
      }
    };
    new MutationObserver(() => {
      if (!opened() && active && compact.matches) {
        window.LootAppearance?.clear();
        selectedButton()?.focus({preventScroll:true});
      }
    }).observe(sheet,{attributes:true,attributeFilter:['class']});
    compact.addEventListener('change', () => showDetails());
    checks('primary',['力量','敏捷','智力']);
    checks('second',['爆击','急速','精通','全能']);
    refresh();
    if (inSets) track('sets');
    if (link.has('item') && !target) {
      const warning = document.createElement('p');
      warning.className = 'dp-error-text';
      warning.setAttribute('role','status');
      warning.textContent = '没有找到链接中的装备，请核对赛季和物品编号。';
      const reset = document.createElement('a');
      reset.href = '/library/loot/';
      reset.textContent = '查看全部掉落';
      warning.append(' ',reset);
      host.prepend(warning);
    }
    // 使用已对外开放的图鉴索引。图片和模型不参与掉落查询，索引暂不可用也可查看属性。
    fetch('/collection/catalog.json').then(r => r.ok ? r.json() : null).then(catalog => {
      if (!Array.isArray(catalog?.items)) return;
      collection = catalog;
      updateAppearance();
    }).catch(() => {});
    function compactLabels() {
      for (const option of $('season').options) {
        const season = state.seasons.find(s => s.id === option.value);
        option.textContent = season.name + (narrow.matches ? '' : season.is_current ? ' · 当前赛季' : ' · 往期赛季');
      }
      archive?.label($('season'));
      for (const [k, label] of Object.entries({role:'职业',spec:'专精',slot:'部位'})) {
        if ($(k).options.length) $(k).options[0].textContent = narrow.matches ? label : '全部' + label;
      }
      if (!$('more').classList.contains('active')) $('more').querySelector('span').textContent = narrow.matches ? '筛选' : '更多筛选';
    }
    narrow.addEventListener('change', compactLabels);
    new ResizeObserver(() => {
      const height = $('options').hidden ? controls.offsetHeight : 10;
      host.querySelector('.dp-explorer').style.setProperty('--offset','calc(var(--bar) + ' + height + 'px)');
    }).observe(controls);
    if (target) {
      const selectedRow = selectedButton();
      if (root.getClientRects().length) {
        if (selectedRow?.getBoundingClientRect().bottom > innerHeight) selectedRow.scrollIntoView({block:'center'});
        if (compact.matches) showDetails(true);
      }
    }
    return {refresh, renderSets,
      leave() {
        active = false;
        window.LootAppearance?.clear();
        // 切去首页时标题栏会先收起，scrollY 已变。保留列表在视口中的位置。
        savedTop = window.scrollY ? host.getBoundingClientRect().top : null;
        clearTimeout(searchTimer);
        hideSheet();
      },
      activate() {
        if (active) return;
        active = true;
        const params = new URLSearchParams(location.search);
        const view = location.pathname === '/library/sets/' || params.get('view') === 'sets' ? 'sets' : fromView(params.get('view'));
        if (!params.has('item') && view !== (inSets ? 'sets' : source)) {
          selectView(view);
          savedTop = null;
          render();
        }
        if (window.LootAppearance) showDetails();
        requestAnimationFrame(() => {
          if (!active) return;
          if (savedTop == null) window.scrollTo(0, 0);
          else window.scrollBy(0, host.getBoundingClientRect().top - savedTop);
        });
      }
    };
  }
  window.WBLootExplorer = {mount, dungeonArt: name => artwork.has(name) ? artUrl(artwork.get(name)[0]) : null};
})();
