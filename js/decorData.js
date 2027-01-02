// 任务书 #51（REQ-137 一期）：家宅图鉴数据层+渲染层（双壳单一真源，禁止复制第二份）。
// 双壳机制沿袭 js/dataPublic.js（任务书 #28 WP5 定式）：
//   公开壳 = decor.html（body.data-decor-body，文件末尾自动 mount(document)，免登录可分享，WP2 落地）；
//   登录壳 = index.html #page-decor 页签，由 app.js ensureDecorMounted() 首次切入懒挂载容器根。
// 数据通道：/api/supabase-config（免登录端点）→ anon 直连 PostgREST 读 decor_catalog，只读零写入。
// 防坑（侦察实证）：PostgREST 单请求上限 1000 行——分页循环拉满（判停：返回批 < 1000），
// 拉齐后内存索引，筛选/搜索/翻页全程内存计算零请求。
// 词表唯一真源 = js/decorDict.js（本文件之前加载）；词表外 ID 渲染为「货币/物品/分类 + ID」兜底不改写。
(function () {
  'use strict';

  const D = window.DecorDict;
  const PLACEHOLDER = 'assets/decor-icons/_placeholder.png';

  // WP5 定式：root = 挂载根（公开壳 document / 登录壳 #page-decor 容器），id 查找限定 root 不越界
  let root = document;
  const $ = id => root.querySelector(`#${id}`);
  // 任务书 #58-WP1：方案单抽屉/导出/toast 挂 document.body（fixed 双壳自足），查找必须 document 级——
  // 登录壳 root=#page-decor 容器，root 作用域 $ 查不到 body 级节点（B1③ 实证打回根因）
  const $doc = id => document.getElementById(id);
  let filterBar = null, main = null;

  const state = {
    rows: [],            // 完整目录（内存索引）
    search: null,
    category: [], source: [], profession: [], expansion: [], race: [], costTier: [], env: [],
    color: [], style: [], faction: [], feature: [], ability: [],
    sort: 'default',     // 资料片主题标签与实际加入版本严格分离
    page: 1,
    pageSize: 0,         // 任务书 #51-补丁3：动态每页件数（0=未实测，首渲染前实测列数×8 行）
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- 数据管线 ----
  const SELECT = 'record_id,entry_type,name,item_id,icon_file_id,quality,size,placement_cost,' +
    'category_ids,subcategory_ids,tags,indoors,outdoors,can_customize,source_text,sources';

  const LEGACY_TTL = 5 * 60 * 1000;
  let catalogRead = null, catalogReady = false, loadedAt = 0, loadedRelease = null;
  const releaseKey = view => view?.managed ? JSON.stringify([view.id, view.generation ?? 0]) : null;

  async function loadData() {
    const resources = window.ResourceCatalog;
    const published = await resources?.load(true);
    let release = releaseKey(resources?.current() || published);
    // 托管目录随发布版本和代次更新。非托管目录没有 id，仅在再次进入时按时效更新。
    if (catalogReady && loadedRelease === release &&
        (release !== null || Date.now() - loadedAt < LEGACY_TTL)) return state.rows;

    let rows = [];
    if (release === null) {
      try {
        const response = await (window.WBPublicConfig?.() || fetch('/api/supabase-config'));
        if (!response.ok) throw new Error('无法获取图鉴配置，请重试');
        const cfg = await response.json();
        const url = (cfg.url || cfg.supabaseUrl || '').replace(/\/+$/, '');
        const anon = cfg.anonKey || cfg.supabaseAnonKey || '';
        if (!url || !anon) throw new Error('图鉴配置不完整');
        for (let offset = 0; ; offset += 1000) {
          const res = await fetch(`${url}/rest/v1/decor_catalog?select=${SELECT}&order=record_id.asc&offset=${offset}&limit=1000`, {
            headers: { apikey: anon, Authorization: `Bearer ${anon}` },
          });
          if (!res.ok) throw new Error(`读取失败（HTTP ${res.status}）`);
          const batch = await res.json();
          if (!Array.isArray(batch)) throw new Error('图鉴数据格式错误，请重试');
          rows.push(...batch);
          if (batch.length < 1000 || resources?.managed()) break;
        }
      } catch (error) {
        if (!resources?.managed()) throw error;
      }
      // 分页期间可能已发布托管目录，旧请求不得覆盖新版本。
      release = releaseKey(resources?.current());
    }
    if (release !== null) {
      rows = resources.rows('decor').map(entry => ({...entry.data, resource_archived:entry.deleted,
        name:entry.data.name + (entry.deleted ? '（已移除）' : '')}));
    }
    // 所有分页成功后才能提交，重试从头开始，原完整目录始终可用。
    state.rows = rows;
    loadedRelease = release;
    loadedAt = Date.now();
    catalogReady = true;
    return rows;
  }

  // 前置读取、作品附单、图鉴和方案单共用一次版本检查及完整分页，不挂载界面或读取个人信息。
  function readRows() {
    if (!catalogRead) catalogRead = loadData().finally(() => { catalogRead = null; });
    return catalogRead;
  }
  // REQ-256. Keep the previous filters private to this visit. In a batch,
  // “重置筛选” removes refinements while “返回原列表” restores the previous view.
  let recent;
  const inCatalog = row => !row.resource_archived && (!recent || recent.matches(row.record_id));
  function recentRecord(action) {
    switch (action) {
      case 'view': window.WBTrack?.event('decor_recent_view'); break;
      case 'open': window.WBTrack?.event('decor_recent_open'); break;
      case 'item': window.WBTrack?.event('decor_recent_item'); break;
      case 'back': window.WBTrack?.event('decor_recent_back'); break;
    }
  }
  function captureFilters() {
    return {
      query: $('dhSearch').value, page: state.page, sort: state.sort,
      open: filterBar.classList.contains('filters-open'),
      advanced: filterBar.querySelector('.dh-advanced').open,
      filters: Object.fromEntries(FILTER_KEYS.map(key => [key, state[key].slice()]))
    };
  }
  function restoreFilters(view) {
    closeDetail();
    resetFilters();
    if (view) {
      Object.assign(state, view.filters, {page:view.page, sort:view.sort, search:searchPattern(view.query)});
      $('dhSearch').value = view.query;
      $('dhSearchClear').style.display = view.query ? 'block' : 'none';
      $('dhSort').value = view.sort;
    }
    const open = Boolean(view?.open);
    filterBar.classList.toggle('filters-open', open);
    $('dhFilterToggle').setAttribute('aria-expanded', String(open));
    $('dhFilterToggle').textContent = open ? '筛选 ▴' : '筛选 ▾';
    filterBar.querySelector('.dh-advanced').open = Boolean(view?.advanced);
    const listed = state.rows.filter(inCatalog);
    for (const group of filterGroups) {
      const counts = $(group.id).querySelectorAll('.dh-chip-n');
      group.options.forEach((option,i) => { counts[i].textContent = listed.filter(option.match).length; });
    }
    refreshChips();
    render();
  }
  function setupRecent() {
    const ids = state.rows.filter(r => !r.resource_archived && r.entry_type === 1).map(r => r.record_id);
    if (recent) { recent.refresh(ids); return; }
    recent = window.WBCatalogRecent?.mount({
      key:'decor', heading:root.querySelector('[data-page-heading="decor"]'), ids, record:recentRecord,
      capture:captureFilters, restore:restoreFilters
    });
    if (recent) window.addEventListener('popstate', () => {
      if (!root.classList?.contains('active')) return;
      if (recent.pop()) return;
      if (recent.active && modalEl && !history.state?.recentDecorItem) closeDetail();
      const id = history.state?.recentDecorItem;
      if (recent.active && Number.isSafeInteger(id) && !modalEl) openDetail(state.rows.find(r => r.record_id === id && inCatalog(r)),
        main.querySelector('[data-rid="' + id + '"]'));
    });
  }
  let focusedRecord = null;
  function showFocusedRecord() {
    if (!focusedRecord || !catalogReady || !filterBar || !main || !$('dhSearch')) return;
    if (recent?.active) recent.dismiss();
    const row = state.rows.find(item => item.entry_type === 1 && item.record_id === focusedRecord);
    if (!row) { focusedRecord = null; planToast('图鉴暂未收录这件家具', true); return; }
    focusedRecord = null;
    resetFilters();
    state.search = searchPattern(row.name);
    $('dhSearch').value = row.name;
    $('dhSearchClear').style.display = 'block';
    refreshChips(); render(false);
    closeDetail();
    openDetail(row, main.querySelector(`[data-rid="${row.record_id}"]`));
  }

  // REQ-209：同组 OR、跨组 AND；仅使用目录真实标签和可核验能力。
  const FILTER_KEYS = ['category', 'source', 'profession', 'expansion', 'race', 'costTier', 'env', 'color', 'style', 'faction', 'feature', 'ability'];
  const ABILITY_LABELS = { cooking: '可烹饪', interactive: '可互动', effect: '有特效' };
  const TAG_GROUP_LABELS = {
    color: ['红色', '橙色', '黄色', '绿色', '蓝色', '紫罗兰', '紫色', '棕色', '黑色', '白色', '灰色', '粉色'],
    style: window.DecorDict.BUILD_TAG_GROUPS.find(group => group.key === 'style').tags,
    faction: ['暴风城', '联盟', '部落', '温西尔', '法夜', '格里恩', '通灵领主']
  };
  let filterGroups = [];
  function factsOf(r) { return r.entry_type === 1 ? window.DecorFacts?.get(r.record_id) || {} : {}; }
  function abilitiesOf(r) {
    const values = factsOf(r).abilities;
    return Array.isArray(values) ? values.filter(key => Object.hasOwn(ABILITY_LABELS, key)) : [];
  }
  function activeFilterCount() {
    return (state.search ? 1 : 0) + FILTER_KEYS.reduce((n, key) => n + state[key].length, 0);
  }
  function knownNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  }
  function patchParts(r) {
    const patch = factsOf(r).patch;
    return typeof patch === 'string' && /^\d+(?:\.\d+){1,3}$/.test(patch) ? patch.split('.').map(Number) : null;
  }
  function compareIntroduced(a, b, direction) {
    const ap = patchParts(a), bp = patchParts(b);
    // 未知永远置后，不用 record_id、采集时间或资料片主题猜测加入日期。
    if (!ap || !bp) return ap ? -1 : bp ? 1 : 0;
    for (let i = 0; i < Math.max(ap.length, bp.length); i++) {
      const diff = (ap[i] || 0) - (bp[i] || 0);
      if (diff) return diff * direction;
    }
    const ab = knownNumber(factsOf(a).build), bb = knownNumber(factsOf(b).build);
    return ab == null || bb == null ? (ab == null ? (bb == null ? 0 : 1) : -1) : (ab - bb) * direction;
  }
  function compareRows(a, b) {
    let diff = 0;
    if (state.sort === 'name-asc' || state.sort === 'name-desc') {
      diff = String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN', { numeric: true }) * (state.sort === 'name-desc' ? -1 : 1);
    } else if (state.sort === 'introduced-new' || state.sort === 'introduced-old') {
      diff = compareIntroduced(a, b, state.sort === 'introduced-new' ? -1 : 1);
    } else if (state.sort === 'likes' || state.sort === 'views') {
      const av = knownNumber(window.DecorEngagement?.counts(a.record_id)?.[state.sort]);
      const bv = knownNumber(window.DecorEngagement?.counts(b.record_id)?.[state.sort]);
      diff = av == null || bv == null ? (av == null ? (bv == null ? 0 : 1) : -1) : bv - av;
    } else {
      diff = (a.entry_type === 2 ? 1 : 0) - (b.entry_type === 2 ? 1 : 0);
    }
    return diff || Number(a.record_id) - Number(b.record_id);
  }
  function searchPattern(value) {
    const query = String(value || '').trim();
    if (!query) return null;
    const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(' + literal + ')', 'iu');
  }

  const sourceLinesByRow = new WeakMap();
  function matchingSource(row) {
    if (!state.search) return;
    if (!sourceLinesByRow.has(row)) {
      const structured = knownSourceLines(row);
      const lines = structured.length ? structured : rawSourceLines(row);
      sourceLinesByRow.set(row, lines.filter(line => line && line !== '来源未知'));
    }
    return sourceLinesByRow.get(row).find(line => state.search.test(line));
  }

  function highlightSearch(text) {
    if (!state.search) return esc(text);
    return String(text || '').split(state.search).map((part, i) =>
      i % 2 ? '<mark class="dh-search-hit">' + esc(part) + '</mark>' : esc(part)
    ).join('');
  }

  function filteredRows() {
    return state.rows.filter(r => {
      if (!inCatalog(r)) return false;
      if (state.search && !state.search.test(r.name || '') && !matchingSource(r)) return false;
      return filterGroups.every(group => !state[group.key].length ||
        group.options.some(option => state[group.key].includes(option.key) && option.match(r)));
    }).sort(compareRows);
  }
  function chip(label, on, count) {
    return `<button type="button" class="dh-chip${on ? ' on' : ''}">${esc(label)}${count != null ? `<span class="dh-chip-n">${count}</span>` : ''}</button>`;
  }
  function tagOptions(key) {
    const labels = new Set(state.rows.flatMap(r => r.tags && typeof r.tags === 'object' ? Object.values(r.tags) : []));
    return TAG_GROUP_LABELS[key].filter(label => labels.has(label)).map(label => ({
      key: label, label, match: r => !!r.tags && Object.values(r.tags).includes(label)
    }));
  }
  // REQ-260. Read only the direct source here. The full bill of materials
  // is loaded once, only when opening a craftable item, never on the homepage.
  const professions = ['锻造', '制皮', '裁缝', '工程学', '珠宝加工', '附魔', '炼金术', '铭文', '烹饪', '垃圾场匠技'];
  function professionOf(r) {
    if (r.entry_type !== 1) return '';
    const raw = r.sources?.find?.(s => s?.type === 'profession')?.profession;
    if (typeof raw === 'string' && raw) return professions.find(p => raw.includes(p === '炼金术' ? '炼金' : p)) || '';
    // Spell 1281348 → CraftingData → 268039. The legacy source export omitted this record.
    return r.record_id === 19231 && r.item_id === 268039 ? '附魔' : '';
  }
  function recipeSource(r) {
    return !r.sources?.length && !r.source_text && professionOf(r) ? '制造：' + professionOf(r) : '';
  }

  function sourceMatches(r, key) {
    if (key === 'none') return !r.sources?.length && !recipeSource(r);
    if (key === 'profession' && recipeSource(r)) return true;
    return Array.isArray(r.sources) && r.sources.some(source => source.type === key);
  }

  const recipeVersion = typeof document !== 'undefined' && document.currentScript?.src
    ? new URL(document.currentScript.src).searchParams.get('v') : null;
  const recipeQuery = recipeVersion ? '?v=' + encodeURIComponent(recipeVersion) : '';
  const recipeDigest = '0c75369acb6a9de6e9ad0c73214cb1147ec36daffc3f32bb8fadd23276593b7a';
  const keptReason = {variable:'产量不固定或需复核', choice:'有多种配方', cycle:'可循环转换', unresolved:'用量待核对', convert:'转换或升品'};
  const recipeIconDigest = 'd3cc0f5392a9c3084393bd01e4eb7fa6f226556dd410a25a7bea45e9b93af328';
  let bookRequest, iconRequest;
  async function checkedRecipeData(url, digest) {
    const res = await fetch(url, {signal:AbortSignal.timeout(15000)});
    if (!res.ok) throw Error('recipe response');
    const bytes = await res.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (!hash.every((b,i) => b === parseInt(digest.slice(i*2, i*2+2),16))) throw Error('recipe digest');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function recipeBook() {
    return bookRequest ||= checkedRecipeData('/js/decorRecipes.json' + recipeQuery, recipeDigest)
      .catch(error => { bookRequest = null; throw error; });
  }
  // Keep the text, quantities and disclosure usable even when the optional icons fail.
  async function showMaterialIcons(host) {
    iconRequest ||= checkedRecipeData('/js/decorRecipeIcons.json' + recipeQuery, recipeIconDigest)
      .catch(() => { iconRequest = null; return null; });
    const icons = await iconRequest;
    if (!icons || !host.isConnected) return;
    for (const img of host.querySelectorAll('img[data-material]')) {
      const item = icons[img.dataset.material];
      if (!Array.isArray(item)) continue;
      const [id, quality] = item;
      const name = img.nextElementSibling?.querySelector('.dh-material-name');
      if (name && Number.isInteger(quality) && D.QUALITY_NAMES[quality]) {
        img.dataset.itemQuality = String(quality);
        name.classList.add('dh-q' + quality);
        name.title = img.title = name.textContent + ' · ' + D.QUALITY_NAMES[quality];
      }
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      img.onerror = () => img.removeAttribute('src');
      img.src = '/decor-materials/ee336bd8add9/' + id + '.png';
    }
  }

  function recipeHtml(r, book) {
    const entry = book.recipes[r.record_id];
    if (!entry || r.item_id !== entry[0] || professionOf(r) !== book.jobs[entry[2]]) {
      return '<div class="dh-group-note">这件家具的配方还在核对中。</div>';
    }
    const [, spell, , direct, base, steps] = entry;
    const material = (id, note) => '<img data-material="' + id + '" alt="" width="20" height="20" loading="lazy" decoding="async">' +
      '<span><span class="dh-material-name">' + esc(book.materials[id]) + '</span>' + note + '</span>';
    const list = parts => '<ul class="dh-recipe-list">' + parts.map(([id,qty,why]) =>
      '<li>' + material(id, why ? '<small>' + esc(keptReason[why]) + '</small>' : '') +
      '<b>× ' + qty + '</b></li>').join('') + '</ul>';
    const allDirect = !steps.length && !base.some(part => part[2]);
    return '<div class="dh-sec-title">直接材料 · 制作一次</div>' + list(direct) +
      '<details class="dh-recipe-base"><summary>基础原料 · ' + base.length + ' 种</summary>' +
      (allDirect ? '<p>与直接材料相同。</p>' : '<p>已合并相同原料，无需再加上直接材料。标注原因的材料按成品准备。</p>' + list(base)) +
      (steps.length ? '<div class="dh-recipe-log">加工明细' + steps.map(([id,qty,times,yieldCount]) =>
        '<div>' + material(id, '需 ' + qty + ' 个，' + times + ' 次 × 每次 ' + yieldCount +
        ' 个' + (times*yieldCount > qty ? '，余 ' + (times*yieldCount-qty) + ' 个' : '')) + '</div>').join('') + '</div>' : '') +
      '<p>颜色表示物品品质。可互换的制造星级合并计算，不含可选材料和额外产出。<br>国服客户端 ' + esc(book.build) + ' · 配方法术 ID ' + spell + '</p></details>';
  }

  function mountRecipe(r, modal) {
    const host = modal.querySelector('.dh-recipe');
    if (!host) return;
    let reportedFailure = false;
    async function show() {
      host.innerHTML = '<div class="dh-group-note">正在读取制作材料…</div>';
      try {
        const book = await recipeBook();
        if (modalEl !== modal) return;
        host.innerHTML = recipeHtml(r, book);
        const details = host.querySelector('details');
        if (!details) return;
        void showMaterialIcons(host);
        window.WBTrack?.event('decor_recipe_view');
        // Native summary clicks include keyboard activation. The later toggle can
        // be coalesced or lost if the player immediately closes the dialog.
        details.querySelector('summary').onclick = event => {
          if (!details.open && !event.defaultPrevented && modalEl === modal) window.WBTrack?.event('decor_recipe_expand');
        };
      } catch (_) {
        if (modalEl !== modal) return;
        if (!reportedFailure) window.WBTrack?.event('decor_recipe_failed');
        reportedFailure = true;
        host.innerHTML = '<div class="dh-group-note">制作材料暂时无法读取。 <button type="button" class="dh-chip">重新读取</button></div>';
        host.querySelector('button').onclick = show;
      }
    }
    show();
  }

  function defineFilterGroups() {
    const tagMatch = id => r => !!r.tags && Object.hasOwn(r.tags, String(id));
    filterGroups = [
      { key: 'category', id: 'dhCatChips', label: '分类', options: D.CATEGORY_FILTER_ORDER.map(id => ({ key: id, label: D.CATEGORY_NAMES[id], match: r => Array.isArray(r.category_ids) && r.category_ids.includes(id) })) },
      { key: 'source', id: 'dhSrcChips', label: '来源', options: D.SOURCE_TYPES.map(s => ({ key: s.key, label: s.label, match: r => sourceMatches(r, s.key) })) },
      { key: 'profession', id: 'dhProfessionChips', label: '制造专业', options: professions.map(name => ({ key: name, label: name, match: r => professionOf(r) === name })) },
      { key: 'expansion', id: 'dhExpChips', label: '资料片分类', note: '按装饰的主题归类，非实际加入版本', options: D.EXPANSION_TAGS.map(t => ({ key: t.id, label: t.label, match: tagMatch(t.id) })) },
      { key: 'race', id: 'dhRaceChips', label: '种族', note: '按装饰的种族风格筛选', options: D.RACE_TAGS.map(t => ({ key: t.id, label: t.label, match: tagMatch(t.id) })) },
      ...['color', 'style', 'faction'].map((key, i) => ({ key, id: ['dhColorChips', 'dhStyleChips', 'dhFactionChips'][i], label: ['颜色', '风格', '阵营/势力'][i], options: tagOptions(key) })),
      { key: 'costTier', id: 'dhCostChips', label: '容量', options: D.COST_TIERS.map(t => ({ ...t, match: r => t.match(r.placement_cost || 0) })) },
      { key: 'env', id: 'dhEnvChips', label: '摆放环境', options: D.ENV_OPTIONS },
      { key: 'feature', id: 'dhFeatChips', label: '特性', options: [
        { key: 'model', label: '可看 3D', match: r => r.entry_type === 1 && (window.ResourceCatalog?.managed()?!!ResourceCatalog.model(r.record_id):!!window.DecorModelManifest?.[r.record_id]) },
        { key: 'pet', label: '可放宠物', match: r => Array.isArray(r.subcategory_ids) && r.subcategory_ids.includes(D.PET_SUBCATEGORY_ID) },
        { key: 'room', label: '房间/户型', match: r => r.entry_type === 2 }
      ] },
      { key: 'ability', id: 'dhAbilityChips', label: '功能', note: '有特效指国服模型含粒子或拖尾。烹饪与互动按已收录的玩家实测筛选。', options: Object.entries(ABILITY_LABELS).map(([key, label]) => ({ key, label, match: r => abilitiesOf(r).includes(key) })) }
    ];
  }
  function sortNote() {
    if (state.sort.startsWith('introduced-')) return '按已核实的实际加入版本排序，未核实置后；不使用主题标签推算。';
    if (state.sort === 'likes' || state.sort === 'views') return '仅统计本站家具详情的点赞与浏览；暂不可用的数据置后。';
    return '支持多选：同组满足任一项，不同组同时满足。';
  }
  function buildFilterBar() {
    setupRecent();
    const query = $('dhSearch')?.value || '';
    const advanced = filterBar.querySelector('.dh-advanced')?.open;
    defineFilterGroups();
    const groupHtml = group => `<div class="dh-group"><div class="dh-group-head">${esc(group.label)}<span class="dh-chip-n">（多选）</span></div>${group.note ? `<div class="dh-group-note">${esc(group.note)}</div>` : ''}<div class="dh-chips" id="${group.id}"></div></div>`;
    filterBar.innerHTML = `
      <div class="dh-top-row">
        <div class="uc-input-wrap dh-search-wrap"><input type="text" id="dhSearch" class="search-input" placeholder="搜索家具名称、商人、地区、任务等" aria-label="搜索家具名称或获取来源"><button type="button" id="dhSearchClear" class="uc-clear-btn" aria-label="清除搜索" title="清空" style="display:none">&times;</button></div>
        <label class="dh-sort-label" for="dhSort">排序</label>
        <select id="dhSort" class="form-select dh-sort"><option value="default">默认排序</option><option value="name-asc">名称升序</option><option value="name-desc">名称降序</option><option value="introduced-new">加入版本：新到旧</option><option value="introduced-old">加入版本：旧到新</option><option value="likes">站内点赞最多</option><option value="views">站内浏览最多</option></select>
        <button type="button" id="dhResetFilters" class="btn btn-secondary">重置筛选</button>
        <div class="dh-count" id="dhCount" role="status"></div>
        <button type="button" id="dhFilterToggle" aria-controls="dhFilterRows" aria-expanded="false" class="btn btn-secondary dh-filter-toggle">筛选 ▾</button>
      </div>
      <div class="dh-group-note" id="dhSortNote" role="status"></div>
      <div class="dh-filter-rows" id="dhFilterRows">
        ${filterGroups.slice(0, 2).map(groupHtml).join('')}
        <details class="dh-advanced"><summary>更多筛选<span id="dhAdvancedSummary"></span></summary>${filterGroups.slice(2).map(groupHtml).join('')}</details>
      </div>`;
    filterGroups.forEach(group => {
      const box = $(group.id);
      box.innerHTML = chip('全部', !state[group.key].length) + group.options.map(option =>
        chip(option.label, state[group.key].includes(option.key), state.rows.filter(r=>inCatalog(r)&&option.match(r)).length)).join('');
      [...box.children].forEach((button, index) => {
        button.onclick = () => {
          const selected = state[group.key], key = group.options[index - 1]?.key;
          if (group.key === 'profession' && (index || selected.length)) window.WBTrack?.event('decor_profession_filter');
          state[group.key] = index === 0 ? [] : selected.includes(key) ? selected.filter(value => value !== key) : [...selected, key];
          state.page = 1; refreshChips(); render(true);
        };
      });
    });
    $('dhSort').value = state.sort;
    $('dhSort').onchange = e => { state.sort = e.target.value; state.page = 1; refreshCount(); render(true); };
    const searchInput = $('dhSearch'), searchClear = $('dhSearchClear');
    const syncClear = () => { searchClear.style.display = searchInput.value ? 'block' : 'none'; };
    searchInput.value = query;
    syncClear();
    if (advanced) filterBar.querySelector('.dh-advanced').open = true;
    if (filterBar.classList.contains('filters-open')) {
      $('dhFilterToggle').setAttribute('aria-expanded', 'true');
      $('dhFilterToggle').textContent = '筛选 ▴';
    }
    const clearSearch = () => { searchInput.value = ''; state.search = null; state.page = 1; syncClear(); searchInput.focus(); refreshCount(); render(true); };
    searchInput.oninput = e => { state.search = searchPattern(e.target.value); state.page = 1; syncClear(); refreshCount(); render(true); };
    searchInput.onkeydown = e => { if (e.key === 'Escape' && searchInput.value) clearSearch(); };
    searchClear.onclick = clearSearch;
    $('dhResetFilters').onclick = () => { resetFilters(); refreshChips(); render(true); };
    $('dhFilterToggle').onclick = () => {
      const open = filterBar.classList.toggle('filters-open');
      $('dhFilterToggle').setAttribute('aria-expanded', open);
      $('dhFilterToggle').textContent = open ? '筛选 ▴' : '筛选 ▾';
    };
    refreshCount();
  }
  function refreshChips() {
    filterGroups.forEach(group => [...$(group.id).children].forEach((button, index) =>
      button.classList.toggle('on', index === 0 ? !state[group.key].length : state[group.key].includes(group.options[index - 1].key))));
    refreshCount();
  }
  function refreshCount() {
    const n = activeFilterCount();
    filterBar.querySelectorAll('.dh-chip').forEach(button => button.setAttribute('aria-pressed', button.classList.contains('on')));
    const selected = [...filterBar.querySelectorAll('.dh-advanced .dh-chip.on')]
      .filter(button => button !== button.parentElement.firstElementChild)
      .map(button => button.firstChild.textContent.trim());
    $('dhAdvancedSummary').textContent = selected.length ? ' · ' + selected.join('、') : '';
    $('dhCount').textContent = recent?.active ? '本批 ' + filteredRows().length + ' / ' + recent.size + ' 件' : n ? `命中 ${filteredRows().length} 件 · ${n} 项生效` : `共 ${state.rows.filter(r=>!r.resource_archived).length} 件`;
    $('dhSortNote').textContent = sortNote();
  }
  function resetFilters() {
    FILTER_KEYS.forEach(key => { state[key] = []; });
    Object.assign(state, { search: null, sort: 'default', page: 1 });
    const si = $('dhSearch'); if (si) { si.value = ''; $('dhSearchClear').style.display = 'none'; }
    if ($('dhSort')) $('dhSort').value = state.sort;
  }
  window.addEventListener('decor-engagement-change', () => {
    if (waitingForBridge()) return;
    if (filterBar && (state.sort === 'likes' || state.sort === 'views')) {
      refreshCount();
      render(false);
    } else if (main) window.DecorEngagement?.refresh?.(main);
    if (modalEl) window.DecorEngagement?.refresh?.(modalEl);
  });

  // ---- 网格渲染 ----
  function legacyIconSrc(r) {
    if (window.ResourceCatalog?.managed()) return ResourceCatalog.images(r.record_id).at(-1)?.url || PLACEHOLDER;
    const model = D.MODEL_ICON_OVERRIDES && D.MODEL_ICON_OVERRIDES[r.record_id];
    const id = r.icon_file_id != null ? r.icon_file_id : model && model.fallbackIconId;
    return id != null ? `assets/decor-icons/${id}.png` : PLACEHOLDER;
  }
  function roomFloorPreview(r) {
    if (window.ResourceCatalog?.managed()) return ResourceCatalog.images(r.record_id)[0]?.options.display === 'floor' ? ResourceCatalog.images(r.record_id)[0].url : undefined;
    if (r.entry_type === 2 && r.icon_file_id == null && !D.ROOM_ICON_OVERRIDES?.[r.record_id]) {
      return D.ROOM_FLOOR_PREVIEWS?.[r.record_id];
    }
  }
  function iconSrc(r) {
    if (window.ResourceCatalog?.managed()) return ResourceCatalog.images(r.record_id)[0]?.url || PLACEHOLDER;
    const room = r.entry_type === 2 && D.ROOM_ICON_OVERRIDES && D.ROOM_ICON_OVERRIDES[r.record_id];
    if (room && r.icon_file_id == null) return room;
    const floor = roomFloorPreview(r);
    if (floor) return floor;
    const model = D.MODEL_ICON_OVERRIDES && D.MODEL_ICON_OVERRIDES[r.record_id];
    // 官方目录新增真实图标时自动优先；网站旧物品图映射不冒充目录官方图。
    if (model && (r.icon_file_id == null || Number(r.icon_file_id) === model.fallbackIconId)) return model.src;
    return legacyIconSrc(r);
  }
  function iconFallback(r) {
    return iconSrc(r) !== legacyIconSrc(r) ? legacyIconSrc(r) : PLACEHOLDER;
  }
  // 原生懒加载在慢网络下也可能提前取完整页。先取首图和靠近视口的图，其余随滚动加载。
  const icons = typeof IntersectionObserver !== 'undefined' && new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected || !target.dataset.iconSrc) continue;
      icons.unobserve(target);
      target.src = target.dataset.iconSrc;
      delete target.dataset.iconSrc;
    }
  }, {rootMargin:'96px'});
  function catalogIconHtml(r, lazy = false, first = false) {
    const floor = roomFloorPreview(r);
    const onError = floor ? "this.alt='';this.closest('.dh-card,.dh-modal-head')?.querySelector('[data-floor-caption]')?.remove();" : '';
    const attr = lazy && !first && icons ? 'data-icon-src' : 'src';
    return `<img ${attr}="${iconSrc(r)}" data-fallback="${iconFallback(r)}" alt="${floor ? '地板俯视图' : ''}" ${first ? 'fetchpriority="high"' : lazy && !icons ? 'loading="lazy"' : ''} onerror="${onError}if(this.dataset.fallback){this.src=this.dataset.fallback;delete this.dataset.fallback}else{this.onerror=null;this.src='${PLACEHOLDER}'}">`;
  }

  // ---- 每页件数动态化（任务书 #51-补丁3 第一节：PAGE_SIZE 常量 60 → 实测列数 × 8 行） ----
  // 列数取法=网格渲染后 getComputedStyle(gridEl).gridTemplateColumns 实测，不写死断点、不复制媒体查询逻辑；
  // 探针同步三连（append→getComputedStyle 强制排版→remove，同一 JS 任务内完成，无绘制无闪烁）。
  // 首挂载先算再渲染；resize 防抖 300ms 重算，件数变化时记当前页首件 record_id 锚点重定位（不粗暴回第 1 页）；
  // 筛选/搜索/排序变化回第 1 页现逻辑不动；页码语义随窗口宽度漂移=任务书明示的已知代价。
  const ROWS_PER_PAGE = 8;
  function measureColumns() {
    if (!main) return 0;
    const probe = document.createElement('div');
    probe.className = 'dh-grid';
    probe.style.visibility = 'hidden';
    probe.innerHTML = '<div class="dh-card"></div>';
    main.appendChild(probe);
    const tracks = getComputedStyle(probe).gridTemplateColumns;
    probe.remove();
    // 隐藏态（登录壳切去他页 display:none）auto-fill 不可解析 → 原样 repeat() 串或 none，判不可测
    if (!tracks || tracks === 'none' || tracks.indexOf('repeat(') !== -1) return 0;
    return Math.max(1, tracks.split(/\s+/).filter(Boolean).length);
  }
  function currentPageSize() {
    if (!state.pageSize) {
      const cols = measureColumns();
      state.pageSize = cols ? cols * ROWS_PER_PAGE : D.PAGE_SIZE; // 隐藏态降级=词表旧常量兜底
    }
    return state.pageSize;
  }
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!renderedRows || !main) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const cols = measureColumns();
      if (!cols) return; // 隐藏态不测不动
      const newSize = cols * ROWS_PER_PAGE;
      if (newSize === state.pageSize) return;
      const rows = filteredRows();
      const anchor = rows[(state.page - 1) * state.pageSize]; // 当前页首件锚点
      state.pageSize = newSize;
      if (anchor) {
        const idx = rows.findIndex(r => r.record_id === anchor.record_id);
        state.page = idx >= 0 ? Math.floor(idx / newSize) + 1 : 1;
      }
      render();
    }, 300);
  });

  // 任务书 #51-补丁 第三节：分类路径行（主类 · 子类；多分类取第一个主类+第一个子类；
  // 子类 34/35 词表已映射父类名（杂项/房间），与主类同名时去重只显一次；房间件显示「房间」；无子类仅显主类名）
  function catPathText(r) {
    if (r.entry_type === 2) return '房间';
    const cat = Array.isArray(r.category_ids) && r.category_ids.length ? (D.CATEGORY_NAMES[r.category_ids[0]] || `分类 ${r.category_ids[0]}`) : '';
    const sub = Array.isArray(r.subcategory_ids) && r.subcategory_ids.length ? (D.SUBCATEGORY_NAMES[r.subcategory_ids[0]] || `子类 ${r.subcategory_ids[0]}`) : '';
    if (cat && sub && sub !== cat) return `${cat} · ${sub}`;
    return cat || sub || '—';
  }

  // 任务书 #51-补丁 第三节：来源摘要行——sources[0] 复用详情弹窗同款 sourceText 措辞；
  // 任务书 #51-补丁3 第二节：CSS 两行截断（-webkit-line-clamp:2 + 标准 line-clamp 回退，单行截断砍尾修复）；
  // sources 空且 source_text 非空 → 剥离控制码取首行截断 24 字+…；全无 → 「来源未知」（灰字 .dh-src-unknown，单行维持）
  function srcSummaryText(r) {
    if (recipeSource(r)) return { text:recipeSource(r), unknown:false };
    if (Array.isArray(r.sources) && r.sources.length) return { text: sourceText(r.sources[0]), unknown: false };
    const raw = stripRawText(r.source_text);
    if (raw) {
      const first = raw.split('\n')[0];
      return { text: first.length > 24 ? first.slice(0, 24) + '…' : first, unknown: false };
    }
    return { text: '来源未知', unknown: true };
  }

  function cardHtml(r, index) {
    const q = r.quality != null ? r.quality : 1;
    const badges = [];
    if (r.entry_type === 2) {
      badges.push(roomFloorPreview(r)
        ? '<span class="dh-badge dh-badge-room" data-floor-caption>地板俯视图</span>'
        : '<span class="dh-badge dh-badge-room">房间</span>');
    }
    if (Array.isArray(r.subcategory_ids) && r.subcategory_ids.includes(D.PET_SUBCATEGORY_ID)) badges.push('<span class="dh-badge dh-badge-pet">可放宠物</span>');
    // 任务书 #51-补丁3 第二节：容量徽标挪图标右上角角标（.dh-cost-badge 绝对定位），原底部容量行删除；
    // 无房间/宠物徽标时整行省略（净空高，抵来源一行变两行）
    const cost = r.placement_cost != null ? `<span class="dh-badge dh-cost-badge">容量 ${r.placement_cost}</span>` : '';
    const matched = matchingSource(r);
    const src = matched ? { text: matched, unknown: false } : srcSummaryText(r);
    const start = matched ? Math.max(0, matched.search(state.search) - 8) : 0;
    const snippet = start ? '…' + matched.slice(start) : src.text;
    // 任务书 #58-补丁：角标 ＋ 退役 → 卡片底部通栏按钮「加入方案单 / 已加入 ×N」双态
    return `<div class="dh-card" data-rid="${r.record_id}" tabindex="0" role="button" aria-label="${esc(r.name)}">
      <div class="dh-icon-wrap"${window.LootTaxonomy?.itemQualityAttr(r.quality) || ''}>${catalogIconHtml(r, true, index === 0)}${cost}</div>
      <div class="dh-name dh-q${q}">${highlightSearch(r.name)}</div>
      <div class="dh-cat">${esc(catPathText(r))}</div>
      <div class="dh-src${src.unknown ? ' dh-src-unknown' : ''}"${matched ? ' title="' + esc(matched) + '"' : ''}>${matched ? highlightSearch(snippet) : esc(snippet)}</div>
      ${badges.length ? `<div class="dh-badges">${badges.join('')}</div>` : ''}
      <div class="dh-card-metrics" data-metrics="${r.record_id}"></div>
      <div class="dh-plan-entry"><button type="button" class="dh-card-add${planQtyOf(r.record_id) ? ' added' : ''}" data-add="${r.record_id}">${planAddLabel(r.record_id)}</button>${planTargetButton(r)}</div>
    </div>`;
  }

  function pagerHtml(total, page, pages) {
    if (pages <= 1) return '';
    const nums = new Set([1, pages, page - 1, page, page + 1]);
    const list = [...nums].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    let out = `<button data-pg="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>`;
    let prev = 0;
    for (const n of list) {
      if (n - prev > 1) out += '<span class="dh-pager-info">…</span>';
      out += `<button data-pg="${n}" class="${n === page ? 'cur' : ''}">${n}</button>`;
      prev = n;
    }
    out += `<button data-pg="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button>`;
    out += `<span class="dh-pager-info">第 ${page}/${pages} 页 · 共 ${total} 件</span>`;
    return out;
  }

  function render() {
    if (icons) icons.disconnect();
    const rows = filteredRows();
    const size = currentPageSize(); // 任务书 #51-补丁3：动态每页件数=实测列数×8 行（首挂载先算再渲染）
    const pages = Math.max(1, Math.ceil(rows.length / size));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * size;
    const pageRows = rows.slice(start, start + size);

    if (!rows.length) {
      main.innerHTML = `<div class="dh-empty">
        <div class="dh-empty-title">没有符合条件的装饰</div>
        <div class="dh-empty-hint">试试放宽筛选条件或清空搜索词</div>
        <button type="button" class="btn btn-secondary" id="dhEmptyReset">重置筛选</button>
      </div>`;
      $('dhEmptyReset').onclick = () => { resetFilters(); refreshChips(); render(true); };
      return;
    }

    main.innerHTML = `<div class="dh-grid">${pageRows.map(cardHtml).join('')}</div>
      <div class="dh-pager" id="dhPager">${pagerHtml(rows.length, state.page, pages)}</div>`;

    if (icons) main.querySelectorAll('img[data-icon-src]').forEach(img => icons.observe(img));
    [...main.querySelectorAll('.dh-card')].forEach(card => {
      const open = () => openDetail(state.rows.find(r => r.record_id === +card.dataset.rid), card);
      card.onclick = e => { if (!e.target.closest('button')) open(); };
      card.onkeydown = e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } };
    });
    // 任务书 #58-补丁：卡片通栏「加入方案单」按钮（click/keydown 双 stopPropagation——焦点按钮 Enter/Space 只加单，不冒泡触发卡片开详情）
    [...main.querySelectorAll('[data-add]')].forEach(btn => {
      btn.onclick = e => { e.stopPropagation(); favoriteOrOpen(+btn.dataset.add, 'card'); };
      btn.onkeydown = e => e.stopPropagation();
    });
    bindPlanTargets(main, 'card');
    if (!waitingForBridge()) window.DecorEngagement?.refresh?.(main);
    const pager = $('dhPager');
    if (pager) [...pager.querySelectorAll('button[data-pg]')].forEach(btn => btn.onclick = () => {
      if (btn.disabled) return;
      state.page = +btn.dataset.pg;
      render();
      filterBar.scrollIntoView({ block: 'start' });
    });
  }

  // ---- 来源渲染（任务书规格表逐类写死） ----
  function priceText(price) {
    if (!Array.isArray(price) || !price.length) return '';
    return price.map(p => {
      if (p.gold != null && p.silver != null) return `${p.gold} 金 ${p.silver} 银`;
      if (p.gold != null) return `${p.gold} 金`;
      if (p.currency_id != null) return `${p.amount} × ${D.CURRENCY_NAMES[p.currency_id] || `货币 ${p.currency_id}`}`;
      if (p.item_id != null) return `${p.amount} × ${D.ITEM_NAMES[p.item_id] || `物品 ${p.item_id}`}`;
      if (p.texture != null) return `${p.amount} × ${D.TEXTURE_CURRENCY_NAMES[p.texture] || '未知货币'}`;
      return '';
    }).filter(Boolean).join(' + ');
  }

  function sourceText(s) {
    // #83补丁2：获取上下文不等于独立途径；与主来源一并展示，统一走调用方esc。
    const text = sourceBaseText(s);
    const context = Array.isArray(s.context) ? s.context
      .filter(c => c && typeof c.label === 'string' && typeof c.value === 'string')
      .map(c => `${c.label}：${c.value}`).join(' · ') : '';
    return context ? `${text} · ${context}` : text;
  }

  function sourceBaseText(s) {
    const zones = Array.isArray(s.zones) && s.zones.length ? `（${s.zones.join('、')}）` : '';
    switch (s.type) {
      case 'shop': return '商城购买';
      case 'vendor': {
        let t = `商人：${s.vendor}${zones}`;
        const p = priceText(s.price);
        if (p) t += ` · ${p}`;
        if (s.reputation) t += ` · ${s.reputation}`;
        return t;
      }
      case 'drop': return `掉落：${s.drop}${zones}`;
      case 'quest': return `${s.source_label || '任务'}：${s.quest}${zones}`;
      case 'achievement': return `成就：${s.achievement}${s.category ? `（${s.category}）` : ''}`;
      case 'profession': return `制造：${s.profession}`;
      case 'treasure': return `宝藏：${s.treasure}${zones}`;
      case 'event': return `${s.source_label || '事件'}：${s.event}${zones}`;
      case 'unlock': return `解锁：${s.unlock}`;
      case 'festival_note': return s.note || '';
      default: return '';
    }
  }

  // source_text 原文兜底剥离：|cXXXXXXXX/|r/|n/|T...|t/|H...|h/残余|h（侦察：887 件含 |H 超链接标记）
  function stripRawText(s) {
    return String(s || '')
      .replace(/\|c[0-9A-Fa-f]{8}/g, '')
      .replace(/\|r/g, '')
      .replace(/\|n/g, '\n')
      .replace(/\|T[^|]*\|t/g, '')
      .replace(/\|H[^|]*\|h/g, '')
      .replace(/\|h/g, '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  // 任务书 #79：裸 source_text 价格行货币名还原——sources=[] 时 |Hcurrency|h 与金币图标码
  // 被 stripRawText 剥离后价格只剩裸数字（「价格：350」读不出币种），按原文三种形态还原：
  // 货币链接（价格：|rN|Hcurrency:ID|h）/ 金币图标（N|T...UI-GOLDICON...|t）/ 双价并存（N×货币 + N 金）。
  // 货币名取 DecorDict.CURRENCY_NAMES 单一真源（已覆盖 824/1220/1560/1813/2003/2803/3316 全值域），
  // 未收录回退「货币 ID」不编名；render.worldofwarcraft.com 数字 fileDataID 出图不可行（REQ-155/157 已判死），
  // 图标仍走本地 assets/decor-icons 管道不动。
  function rawPriceLabel(s) {
    const parts = [];
    const cm = String(s || '').match(/价格：\|r(\d+)\|Hcurrency:(\d+)\|h/);
    if (cm) parts.push(`${cm[1]} × ${D.CURRENCY_NAMES[cm[2]] || `货币 ${cm[2]}`}`);
    const gm = String(s || '').match(/(\d+)\|T[^|]*UI-GOLDICON[^|]*\|t/);
    if (gm) parts.push(`${gm[1]} 金`);
    return parts.join(' + ');
  }

  // REQ-201: keep raw source/currency wording identical in details and exported acquisition lists.
  function rawSourceLines(r) {
    let raw = stripRawText(r.source_text);
    // 任务书 #79：价格行补货币名（剥离后的「价格：N（ N）」裸数字行整行替换为含币种完整行）
    const priceLabel = rawPriceLabel(r.source_text);
    if (priceLabel) raw = raw.replace(/价格：[\d \t]+/g, `价格：${priceLabel}`);
    return raw ? raw.split('\n').filter(Boolean) : ['来源未知'];
  }

  function knownSourceLines(r) {
    if (recipeSource(r)) return [recipeSource(r)];
    const lines = Array.isArray(r.sources) ? r.sources
      .filter(s => s && typeof s === 'object').map(sourceText).filter(Boolean) : [];
    // BUG-127: dedupe complete display lines within this item, preserving first-seen order.
    // Keep different routes/conditions; raw multi-line sources must not be deduped line by line.
    return [...new Set(lines)];
  }

  function renderSourceBlock(r) {
    const known = knownSourceLines(r);
    if (known.length) {
      return known.map(line => `<div class="dh-src-item">${esc(line)}</div>`).join('');
    }
    return `<div class="dh-src-item dh-src-raw">${rawSourceLines(r).map(esc).join('<br>')}</div>`;
  }

  // ---- 详情弹窗（只读不涉 modalDirtyChecks；document.body 单例，双壳自足） ----
  let modalEl = null, pendingDetail = null;
  let detailTrigger = null;
  let detailModelPreview = null;
  // Blizzard_HousingEventHandler.lua 的官方模型预览入口；名称/来源文本不进入命令。
  function gamePreviewCommand(r) {
    if (r.entry_type !== 1) return '';
    const numericId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
    const useItem = numericId(r.item_id);
    const id = useItem ? Number(r.item_id) : numericId(r.record_id) ? Number(r.record_id) : null;
    if (id == null) return '';
    const method = useItem ? 'PreviewHousingItem' : 'PreviewHousingDecorID';
    return `/run local h=HousingFramesUtil;if not(h and h.${method} and h.${method}(${id})) then print("预览暂不可用") end`;
  }
  function detailFactsHtml(r) {
    const facts = factsOf(r), patch = patchParts(r), abilities = abilitiesOf(r);
    const build = knownNumber(facts.build);
    return `<div class="dh-meta-row">加入版本：<b>${patch ? esc(facts.patch) : '尚待核实'}</b></div>
      ${build != null ? `<div class="dh-meta-row">构建号：<b>${build}</b></div>` : ''}
      <div class="dh-meta-row">已核实功能：<b>${abilities.length ? abilities.map(key => ABILITY_LABELS[key]).join('、') : '尚未收录'}</b></div>`;
  }
  function previewEntryHtml(r) {
    const command = gamePreviewCommand(r);
    return `<div class="dh-game-preview"><div class="dh-sec-title">游戏内预览</div>${command
      ? `<button type="button" class="btn btn-secondary dh-copy-game-preview">点击游戏内预览</button><p class="dh-game-preview-note" role="status"></p><input class="form-input dh-game-preview-command" aria-label="游戏内预览命令" readonly hidden value="${esc(command)}">`
      : `<p class="dh-group-note">${r.entry_type === 2 ? '房间/户型暂不提供家具模型预览命令。' : '缺少可用的家具编号，暂无法生成预览命令。'}</p>`}</div>`;
  }
  function closeDetail() {
    if (!modalEl) return;
    pendingDetail = null;
    detailModelPreview?.destroy();
    detailModelPreview = null;
    modalEl.classList.remove('show');
    const el = modalEl;
    modalEl = null;
    if (history.state?.recentDecorItem && recent?.active && root.classList?.contains('active')) history.back();
    setTimeout(() => el.remove(), 200);
    document.removeEventListener('keydown', onModalKey);
    detailTrigger?.focus({ preventScroll: true });
    detailTrigger = null;
  }
  function onModalKey(e) { if (e.key === 'Escape') closeDetail(); }

  function openDetail(r, trigger) {
    if (!r || modalEl) return;
    detailTrigger = trigger;
    if (recent?.active && !history.state?.recentDecorItem) {
      history.pushState({...history.state, recentDecorItem:r.record_id}, '');
      recent.detail();
    }
    const q = r.quality != null ? r.quality : 1;
    const envText = r.indoors && r.outdoors ? '均可' : r.indoors ? '室内' : r.outdoors ? '室外' : '—';
    const catText = Array.isArray(r.category_ids) && r.category_ids.length
      ? r.category_ids.map(id => D.CATEGORY_NAMES[id] || `分类 ${id}`).join('、') : '—';
    const subText = Array.isArray(r.subcategory_ids) && r.subcategory_ids.length
      ? r.subcategory_ids.map(id => D.SUBCATEGORY_NAMES[id] || `子类 ${id}`).join('、') : '—';
    const sizeText = D.SIZE_NAMES[r.size] || '—';
    const tags = r.tags && typeof r.tags === 'object' ? Object.values(r.tags) : [];

    modalEl = document.createElement('div');
    modalEl.className = 'dh-modal-overlay';
    modalEl.innerHTML = `<div class="dh-modal" role="dialog" aria-label="${esc(r.name)}">
      <div class="dh-modal-head">
        <div class="dh-modal-icon"${window.LootTaxonomy?.itemQualityAttr(r.quality) || ''}>${catalogIconHtml(r)}</div>
        <div>
          <div class="dh-modal-title dh-q${q}">${esc(r.name)}</div>
          <div class="dh-modal-sub">${esc(D.QUALITY_NAMES[q] || '')}${r.entry_type === 2 ? ' · 房间/户型' : ''}${roomFloorPreview(r) ? '<span data-floor-caption> · 地板俯视图</span>' : ''}</div>
        </div>
        <button type="button" class="dh-modal-close" aria-label="关闭">&times;</button>
      </div>
      <div class="dh-meta-rows">
        <div class="dh-meta-row">容量：<b>${r.placement_cost != null ? r.placement_cost : '—'}</b></div>
        <div class="dh-meta-row">尺寸：<b>${esc(sizeText)}</b></div>
        <div class="dh-meta-row">摆放：<b>${envText}</b></div>
        <div class="dh-meta-row">分类：<b>${esc(catText)}</b></div>
        <div class="dh-meta-row">子类：<b>${esc(subText)}</b></div>
        ${detailFactsHtml(r)}
      </div>
      <div class="dh-group-note">${abilitiesOf(r).includes('effect') ? '特效依据来自国服模型的粒子或拖尾。' : ''}功能资料仍在补充。</div>
      ${tags.length ? `<div class="dh-sec-title">标签</div><div class="dh-tags">${tags.map(t => `<span class="dh-badge">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="dh-sec-title">来源</div>
      <div class="dh-src-list">${renderSourceBlock(r)}</div>
      ${professionOf(r) ? '<div class="dh-recipe" aria-live="polite"></div>' :
        r.entry_type === 1 ? '<div class="dh-group-note">暂未收录这件家具的制造配方。</div>' : ''}
      ${previewEntryHtml(r)}
      <div class="dh-detail-add-row dh-plan-entry"><button type="button" class="btn btn-primary dh-detail-add${planQtyOf(r.record_id) ? ' added' : ''}" data-add="${r.record_id}">${planAddLabel(r.record_id)}</button>${planTargetButton(r)}</div>
    </div>`;
    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeDetail(); });
    modalEl.querySelector('.dh-modal-close').onclick = closeDetail;
    // 任务书 #58-补丁：详情弹窗底部加单主按钮（行为同卡片：加入/已加入 ×N 双态，点击 qty+1）
    modalEl.querySelector('.dh-detail-add').onclick = () => favoriteOrOpen(r.record_id, 'detail');
    bindPlanTargets(modalEl, 'detail');
    const copyPreview = modalEl.querySelector('.dh-copy-game-preview');
    if (copyPreview) {
      const currentModal = modalEl;
      copyPreview.onclick = async () => {
        const input = currentModal.querySelector('.dh-game-preview-command');
        const note = currentModal.querySelector('.dh-game-preview-note');
        try {
          await navigator.clipboard.writeText(gamePreviewCommand(r));
          input.hidden = true;
          note.dataset.state = 'success';
          note.textContent = '已复制。在游戏聊天框粘贴并按回车即可预览。';
        } catch (_) {
          note.dataset.state = 'manual';
          input.hidden = false; input.focus(); input.select();
          note.textContent = '浏览器未允许自动复制，命令已选中，请按 Ctrl+C 复制。';
        }
      };
    }
    document.body.appendChild(modalEl);
    mountRecipe(r, modalEl);
    if (waitingForBridge()) pendingDetail = r.record_id;
    else window.DecorEngagement?.mount(modalEl, r.record_id);
    if (window.DecorModelPreview) {
      const previewHost = document.createElement('div');
      modalEl.querySelector('.dh-modal-head').after(previewHost);
      detailModelPreview = window.DecorModelPreview.mount({ host: previewHost, row: r, poster: iconSrc(r) });
    }
    modalEl.querySelector('.dh-modal-close').focus({ preventScroll: true });
    document.addEventListener('keydown', onModalKey);
    requestAnimationFrame(() => modalEl && modalEl.classList.add('show'));
  }

  // ==================== 任务书 #58-WP1：方案单·组单抽屉（形态A）+ 导出文字链路 ====================
  // D2 红线实现：未登录可组单（草稿 localStorage 自动暂存）、保存才登录（公示壳恒视为未登录）、
  // 登录返回组单不丢（双壳同域同 key）。保存通道走 bridge（app.js 注入 cloudCrud 链路）；
  // 公示壳无 bridge → 恒未登录行为。抽屉非弹窗、自动暂存无丢失风险，不登记 modalDirtyChecks；
  // 导出弹窗含可编辑内容，二次确认本模块自实现（双壳自足，app 壳另登记 modalDirtyChecks 对齐规范 4.6）。
  const PLAN_DRAFT_KEY = 'wb_decor_plan_draft'; // 双壳同 key（D2 硬验收：登录跳转往返草稿不丢）
  const DECOR_PLAN_CAPACITY_REF = 2000; // 容量参考上限：游戏内实际预算随住宅等级变化，此处仅参考——超限仅标红不阻断

  const plan = {
    items: [],          // [{record_id, qty}]——当前选定方案的工作集
    plans: [],          // 任务书 #58-WP2-1：全量方案 [{id,name,updated_at,items}]（未登录恒空）
    currentId: null,    // 任务书 #58-WP2-1：当前选定方案 id（未登录恒 null → 草稿键 'anon'）
    cloudName: '我的方案单',
    notice: '',         // 一次性提示（草稿还原）
    saving: false,
    dirty: false,
    loadFailed: false,
    loading: false,
  };

  function planCount() { return plan.items.reduce((s, it) => s + it.qty, 0); }
  // 容量合计纯前端算：placement_cost 取自图鉴内存索引，零请求
  function planCapacity() {
    return plan.items.reduce((s, it) => {
      const row = state.rows.find(r => r.record_id === it.record_id);
      return s + ((row && row.placement_cost) || 0) * it.qty;
    }, 0);
  }
  // 任务书 #58-WP2-1：草稿按方案分键（{plans:{[planId|'anon']:{items,updatedAt}}}）——切方案不串单；
  // 兼容 WP1 旧形态 {items,updatedAt} → 视作 'anon' 单槽（未登录/无云端方案行为不变）
  function planOwner() { return window.CloudSync?.getCachedUser?.()?.id || 'guest'; }
  function planDraftStorageKey() { return PLAN_DRAFT_KEY + ':' + planOwner(); }
  let planOwnerId = null;
  let planLoadEpoch = 0;
  function planDraftReadAll() {
    try {
      const raw = localStorage.getItem(planDraftStorageKey());
      if (!raw) return { plans: {} };
      const d = JSON.parse(raw);
      if (d && d.plans && typeof d.plans === 'object') return d;
      if (d && Array.isArray(d.items)) return { plans: { anon: { items: d.items, updatedAt: d.updatedAt } } };
      return { plans: {} };
    } catch { return { plans: {} }; }
  }
  function planDraftKey() { return plan.currentId != null ? String(plan.currentId) : 'anon'; }
  function planDraftSave() {
    if (planOwnerId !== planOwner()) return; // late UI work cannot write a different account's draft
    try {
      const all = planDraftReadAll();
      if (plan.dirty || (!planLoggedIn() && plan.items.length)) all.plans[planDraftKey()] = { items: plan.items, updatedAt: Date.now() };
      else delete all.plans[planDraftKey()];
      if (Object.keys(all.plans).length) localStorage.setItem(planDraftStorageKey(), JSON.stringify(all));
      else localStorage.removeItem(planDraftStorageKey());
    } catch { /* localStorage 不可用（隐私模式等）静默 */ }
  }
  function planDraftLoad() {
    const d = planDraftReadAll().plans[planDraftKey()];
    return (d && Array.isArray(d.items)) ? d : null;
  }
  // 登录态认领 'anon' 槽（WP1 旧草稿 / 公示壳未登录组单）→ 一次性迁入当前方案槽，认领后不再回潮
  function planDraftAdoptAnon() {
    const all = planDraftReadAll();
    try {
      const old = JSON.parse(localStorage.getItem(PLAN_DRAFT_KEY) || '{"plans":{}}');
      if (!all.plans[planDraftKey()] && plan.plans.some(p => String(p.id) === planDraftKey()) && old.plans?.[planDraftKey()]) {
        all.plans[planDraftKey()] = old.plans[planDraftKey()];
        localStorage.setItem(planDraftStorageKey(), JSON.stringify(all));
        delete old.plans[planDraftKey()]; localStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify(old));
      }
    } catch {}
    // Only the explicitly guest-scoped draft may cross the login boundary.
    // Legacy global drafts have no proven owner and are left untouched.
    if (planOwner() !== 'guest' && !all.plans.anon) {
      try {
        const guest = JSON.parse(localStorage.getItem(PLAN_DRAFT_KEY + ':guest') || '{"plans":{}}');
        if (guest.plans?.anon && !all.plans[planDraftKey()]) {
          all.plans.anon = guest.plans.anon;
          delete guest.plans.anon;
          localStorage.setItem(planDraftStorageKey(), JSON.stringify(all));
          localStorage.setItem(PLAN_DRAFT_KEY + ':guest', JSON.stringify(guest));
        }
      } catch { /* leave unavailable draft storage untouched */ }
    }
    const legacy = all.plans.anon;
    if (!all.plans[planDraftKey()] && legacy && Array.isArray(legacy.items) && legacy.items.length) {
      all.plans[planDraftKey()] = legacy;
      delete all.plans.anon;
      try { localStorage.setItem(planDraftStorageKey(), JSON.stringify(all)); } catch { /* 静默 */ }
    }
  }

  function planBridge() { return window.DecorCatalog && window.DecorCatalog.planBridge; }
  // 主壳首屏可早于账号恢复，不能先按游客写草稿或调用尚未就绪的互动接口。独立公开壳仍用本地草稿。
  function waitingForBridge() { return root.id === 'page-decor' && !planBridge(); }
  function planLoggedIn() {
    const b = planBridge();
    return !!(b && typeof b.isLoggedIn === 'function' && b.isLoggedIn());
  }

  // 任务书 #58-WP2-1：登录态云端对齐——拉全量方案 → plans/currentId/cloudName；
  // 当前方案 items 合并三分支（草稿空→云端；云端空→草稿；皆非空→草稿优先+一次性提示）
  async function planPullCloud() {
    const owner = planOwner(), epoch = ++planLoadEpoch;
    plan.loading = true; planRender();
    let list;
    try { list = await planBridge().listPlans(); }
    catch (e) {
      // Obsolete failures must not replace a newer successful load or another account's state.
      if (owner !== planOwner() || epoch !== planLoadEpoch) return;
      throw e;
    } finally { if (owner === planOwner() && epoch === planLoadEpoch) plan.loading = false; }
    if (owner !== planOwner() || epoch !== planLoadEpoch) return;
    plan.loadFailed = false;
    plan.plans = Array.isArray(list) ? list : [];
    const bid = planBridge().currentPlanId && planBridge().currentPlanId();
    plan.currentId = bid != null ? bid : (plan.plans[0] && plan.plans[0].id) || null;
    const cur = plan.plans.find(p => String(p.id) === String(plan.currentId)) || null;
    plan.cloudName = (cur && cur.name) || '我的方案单';
    const cloudItems = cur && Array.isArray(cur.items) && cur.items.length ? cur.items : null;
    planDraftAdoptAnon(); // 先认领 anon 遗留槽，再按三分支合并
    const draft = planDraftLoad();
    plan.dirty = !!draft;
    if (draft) {
      plan.items = draft.items.map(it => ({ record_id: it.record_id | 0, qty: Math.max(1, it.qty | 0) }));
      plan.notice = '已还原你上次未保存的组单，保存后覆盖云端';
    } else {
      plan.notice = '';
      plan.items = cloudItems ? cloudItems.map(it => ({ record_id: it.record_id, qty: it.qty })) : [];
    }
  }

  // 初始化（boot 数据拉齐后调用）
  async function planInit() {
    const owner = planOwner();
    if (planOwnerId !== owner) {
      document.querySelector('.dh-plan-target-dialog[open]')?.close();
      plan.dirty = false;
      planOwnerId = owner; ++planLoadEpoch; plan.loadFailed = planLoggedIn(); plan.loading = false;
      plan.items = []; plan.plans = []; plan.currentId = null; plan.notice = ''; plan.cloudName = '我的方案单';
      planRender();
    }
    if (planLoggedIn()) {
      try { await planPullCloud(); } catch (e) {
        if (owner !== planOwner()) return;
        plan.loadFailed = true;
        plan.notice = '方案读取失败，请重新进入页面重试；未覆盖已有方案。';
        planRender(); return;
      }
      if (owner !== planOwner()) return;
    } else {
      plan.plans = [];
      plan.currentId = null;
      const draft = planDraftLoad();
      plan.items = draft ? draft.items.map(it => ({ record_id: it.record_id | 0, qty: Math.max(1, it.qty | 0) })) : [];
    }

    planRender();
  }

  // 任务书 #58-补丁：加单入口双态同源助手（卡片通栏按钮 + 详情弹窗主按钮共用）
  function planQtyOf(recordId) {
    const hit = plan.items.find(it => it.record_id === recordId);
    return hit ? hit.qty : 0;
  }
  function planAddLabel(recordId) {
    const q = planQtyOf(recordId);
    return q > 0 ? '查看方案单' : '收藏到方案单';
  }
  function planTargetButton(row) {
    return `<button type="button" class="dh-plan-target" data-plan-target="${row.record_id}" aria-haspopup="dialog" aria-label="选方案" title="选择方案或新建方案"${planLoggedIn() ? '' : ' hidden'}>选方案</button>`;
  }
  function bindPlanTargets(root, from) {
    if (waitingForBridge()) root.querySelectorAll('[data-add]').forEach(btn => { btn.disabled = true; });
    root.querySelectorAll('[data-plan-target]').forEach(btn => {
      btn.onkeydown = event => event.stopPropagation();
      btn.onclick = event => {
        event.stopPropagation();
        const row = state.rows.find(r => r.record_id === +btn.dataset.planTarget);
        if (row && planLoggedIn()) choosePlanFor(row, from);
      };
    });
  }
  function choosePlanFor(row, from) {
    if (plan.loading || plan.loadFailed || plan.saving || planOwnerId !== planOwner()) {
      planToast('请等待方案读取或保存完成；如读取失败，可重新进入图鉴。', true);
      return;
    }
    const owner = planOwner();
    const dialog = document.createElement('dialog');
    dialog.className = 'dh-plan-target-dialog';
    dialog.setAttribute('aria-labelledby', 'dhPlanTargetTitle');
    dialog.innerHTML = `<form><h3 id="dhPlanTargetTitle">加入指定方案</h3><p>${esc(row.name)}</p>
      <label>目标方案<select name="target"></select></label>
      <label>新方案名称<input name="newName" autocomplete="off"></label>
      <div class="dh-plan-target-actions"><button type="button" class="btn btn-secondary">取消</button>
      <button type="submit" class="btn btn-primary">确认加入</button></div></form>`;
    const form = dialog.querySelector('form');
    const {target, newName} = form.elements;
    for (const p of plan.plans) target.add(new Option(p.name, String(p.id), false, String(p.id) === String(plan.currentId)));
    target.add(new Option('＋ 新建私人方案', 'new'));
    function toggleName() {
      const create = target.value === 'new';
      newName.parentElement.hidden = !create;
      newName.required = create;
    }
    toggleName();
    target.onchange = () => { toggleName(); if (newName.required) newName.focus(); };
    const confirm = form.querySelector('[type=submit]');
    const cancel = form.querySelector('[type=button]');
    cancel.onclick = () => dialog.close();
    dialog.onkeydown = e => { if (e.key === 'Escape') e.stopPropagation(); };
    dialog.oncancel = e => { if (confirm.disabled) e.preventDefault(); };
    const leave = () => dialog.close();
    window.addEventListener('hashchange', leave);
    dialog.onclose = () => { window.removeEventListener('hashchange', leave); dialog.remove(); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (confirm.disabled) return;
      if (owner !== planOwner() || !planLoggedIn()) { dialog.close(); return; }
      const create = target.value === 'new';
      const name = newName.value.trim();
      if (create && !name) { newName.value = ''; newName.reportValidity(); return; }
      const previousIds = new Set(plan.plans.map(p => String(p.id)));
      let id = target.value;
      target.disabled = newName.disabled = cancel.disabled = confirm.disabled = true;
      confirm.textContent = '正在加入…';
      try {
        if (create || id !== String(plan.currentId)) {
          planDraftSave();
          if (create) await planBridge().createPlan(name);
          else await planBridge().switchPlan(id);
          if (owner !== planOwner()) return;
          if (create) id = String(planBridge().currentPlanId());
          await planPullCloud();
          if (owner !== planOwner()) return;
          if (id !== String(plan.currentId) || !plan.plans.some(p => String(p.id) === id) ||
              (create && (previousIds.has(id) || plan.cloudName !== name))) throw new Error('无法确认目标方案，请核对方案列表。');
          if (window.WBTrack) WBTrack.event(create ? 'decor_plan_create' : 'decor_plan_switch', create ? {} : { plan_count: plan.plans.length });
        }
        await planAdd(row.record_id, from);
      } catch (error) {
        if (owner === planOwner()) {
          await planInit(); // 写入可能已经成功。重新读出已有方案，再让作者决定是否重试。
          planToast('家具未加入：' + (error.message || '请检查方案后重试'), true);
        }
      } finally { dialog.close(); }
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  // 全部 [data-add] 入口（卡片 + 详情弹窗）文案/双态统一刷新——抽屉步进/移除后回到弹窗文案亦最新
  function planRefreshEntries() {
    document.querySelectorAll('[data-plan-target]').forEach(btn => { btn.hidden = !planLoggedIn(); });
    [...document.querySelectorAll('[data-add]')].forEach(btn => {
      const rid = +btn.dataset.add;
      btn.disabled = plan.loading || plan.saving || plan.loadFailed;
      btn.textContent = planAddLabel(rid);
      btn.classList.toggle('added', planQtyOf(rid) > 0);
    });
  }

  // 任务书 #58-补丁：from 区分来源（card=卡片通栏按钮 / detail=详情弹窗主按钮），默认 card
  function favoriteOrOpen(recordId, from) {
    if (planQtyOf(recordId)) {
      closeDetail();
      location.hash = '#/house/plan';
      return;
    }
    return planAdd(recordId, from);
  }
  async function planAdd(recordId, from) {
    if (plan.loading || plan.loadFailed || plan.saving || planOwnerId !== planOwner()) {
      planToast('请等待方案读取或保存完成；如读取失败，可重新进入图鉴。', true);
      return;
    }
    const hit = plan.items.find(it => it.record_id === recordId);
    if (hit && hit.qty >= 99) { planToast('此家具在当前方案中已达 99 件上限', true); return; }
    const owner = planOwner();
    const qty = hit ? hit.qty + 1 : 1;
    if (planLoggedIn()) {
      plan.saving = true;
      planRender();
      try {
        const planId = await planBridge().favorite({id: recordId, planId: plan.currentId, qty});
        if (owner !== planOwner()) return;
        plan.currentId = planId;
        planDraftAdoptAnon();
        plan.plans = window.appData.decorPlans;
        plan.cloudName = plan.plans.find(p => p.id === planId)?.name || '我的方案单';
      } catch (error) {
        planToast('收藏未确认，请重试。' + (error.message || ''), true);
        return;
      } finally {
        plan.saving = false;
        planRender();
      }
    }
    if (planLoggedIn() && !plan.dirty) {
      const saved = plan.plans.find(p => p.id === plan.currentId);
      plan.items = saved.items.map(item => ({...item}));
    } else if (hit) hit.qty = qty;
    else plan.items.push({ record_id: recordId, qty: 1 });
    if (!hit && location.hash !== '#/house/plan') planUnread(1);
    planDraftSave();
    planRender();
    if (planLoggedIn()) window.DecorEngagement?.load(true);
    const itemName = state.rows.find(row => row.record_id === recordId)?.name || '家具';
    planToast(`${itemName}已加入「${plan.cloudName}」，共 ${planQtyOf(recordId)} 件`);
    // 任务书 #56 登记事件（props ≤2KB；record_id 书载可带）
    if (window.WBTrack) WBTrack.event('decor_plan_add', { from: from || 'card', record_id: recordId });
  }
  function planSetQty(recordId, qty) {
    const hit = plan.items.find(it => it.record_id === recordId);
    if (!hit) return;
    hit.qty = Math.max(1, Math.min(99, qty));
    plan.dirty = true;
    if (planLoggedIn()) plan.notice = '数量或清单已修改，保存后同步。';
    planDraftSave();
    planRender();
  }
  function planRemove(recordId) {
    plan.items = plan.items.filter(it => it.record_id !== recordId);
    plan.dirty = true;
    if (planLoggedIn()) plan.notice = '数量或清单已修改，保存后同步。';
    planDraftSave();
    planRender();
  }

  // ---- 任务书 #58-WP2-1：批量操作（独立页批量条；单次变更一次 planDraftSave+planRender，不循环触发） ----
  function planBatchRemove(recordIds) {
    const ids = new Set(recordIds.map(Number));
    plan.items = plan.items.filter(it => !ids.has(it.record_id));
    plan.dirty = true;
    if (planLoggedIn()) plan.notice = '数量或清单已修改，保存后同步。';
    planDraftSave();
    planRender();
  }
  function planBatchInc(recordIds) {
    const ids = new Set(recordIds.map(Number));
    plan.items.forEach(it => { if (ids.has(it.record_id)) it.qty = Math.min(99, it.qty + 1); });
    plan.dirty = true;
    if (planLoggedIn()) plan.notice = '数量或清单已修改，保存后同步。';
    planDraftSave();
    planRender();
  }

  // ---- 任务书 #58-WP2-1：多方案动作（登录壳专用；写全部走 bridge→cloudCrud，完成后云端对齐重渲染） ----
  async function planActionSwitch(id) {
    if (plan.loading || plan.loadFailed) { planToast('请先重新进入方案页，成功加载后再操作', true); return; }
    if (!planLoggedIn() || String(id) === String(plan.currentId)) return;
    planDraftSave(); // 当前方案未保存编辑先入草稿（切方案不丢不串）
    try {
      await planBridge().switchPlan(id);
      await planPullCloud();
      planRender();
      // 任务书 #58-WP2-3 登记事件（切换一次一埋；plan_count=方案总数）
      if (window.WBTrack) WBTrack.event('decor_plan_switch', { plan_count: plan.plans.length });
    } catch (e) { planToast('切换方案失败：' + ((e && e.message) || '未知错误'), true); }
  }
  async function planActionCreate() {
    if (plan.loading || plan.loadFailed) { planToast('请先重新进入方案页，成功加载后再操作', true); return; }
    if (!planLoggedIn()) { planToast('新建方案需要登录，登录后组单内容不丢'); setTimeout(() => { location.href = 'index.html?auth=login'; }, 900); return; }
    planDraftSave();
    // 默认名「我的方案 N」：取未被占用的最小序号
    const used = new Set(plan.plans.map(p => p.name));
    let seq = plan.plans.length + 1;
    while (used.has(`我的方案 ${seq}`)) seq++;
    try {
      await planBridge().createPlan(`我的方案 ${seq}`);
      await planPullCloud();
      planRender();
      // 任务书 #58-WP2-3 登记事件
      if (window.WBTrack) WBTrack.event('decor_plan_create', {});
      planToast(`已创建「我的方案 ${seq}」`);
    } catch (e) { planToast('新建方案失败：' + ((e && e.message) || '未知错误'), true); }
  }
  async function planActionRename() {
    if (plan.loading || plan.loadFailed) { planToast('请先重新进入方案页，成功加载后再操作', true); return; }
    if (!planLoggedIn() || plan.currentId == null) return;
    const name = window.prompt('方案名称', plan.cloudName || '我的方案单');
    if (name == null) return; // 取消
    const trimmed = name.trim().slice(0, 40);
    if (!trimmed || trimmed === plan.cloudName) return;
    try {
      await planBridge().renamePlan(plan.currentId, trimmed);
      await planPullCloud();
      planRender();
      planToast('方案已重命名');
    } catch (e) { planToast('重命名失败：' + ((e && e.message) || '未知错误'), true); }
  }
  async function planActionDelete() {
    if (plan.loading || plan.loadFailed) { planToast('请先重新进入方案页，成功加载后再操作', true); return; }
    if (!planLoggedIn() || plan.currentId == null) return;
    if (plan.plans.length <= 1) { planToast('仅剩一个方案，禁止删除', true); return; } // 前端拦截与服务端同口径
    if (!window.confirm(`确定删除方案「${plan.cloudName}」吗？明细一并删除，不可恢复。`)) return;
    try {
      await planBridge().deletePlan(plan.currentId);
      await planPullCloud();
      planRender();
      planToast('方案已删除');
    } catch (e) { planToast('删除失败：' + ((e && e.message) || '未知错误'), true); }
  }

  // 只在用户尚未查看方案单时显示新增收藏；按账号分开存放。
  function planUnread(change = 0, clear = false) {
    const key = 'wb_plan_unseen:' + planOwner();
    let count = 0;
    try {
      count = clear ? 0 : Math.max(0, (Number(localStorage.getItem(key)) || 0) + change);
      if (change || clear) localStorage.setItem(key, String(count));
    } catch { /* 存储不可用时方案仍可使用 */ }
    const badge = $doc('dhNavPlanBadge');
    if (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.style.display = count ? '' : 'none';
      badge.setAttribute('aria-label', count + ' 件新收藏');
    }
  }
  function planRender() {
    planRefreshEntries();
    planUnread();
    if (planPageEl) planPageRender();
  }

  // 迷你 toast（公开壳无 app.js showToast，双壳自足）
  let planToastTimer = null;
  function planToast(msg, isErr) {
    let el = document.getElementById('dhPlanToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dhPlanToast';
      el.className = 'dh-plan-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.toggle('err', !!isErr);
    el.classList.add('show');
    clearTimeout(planToastTimer);
    planToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---- 保存（D2：公示壳恒视为未登录 → 提示+跳主站登录页；登录壳走 bridge cloudCrud 链路） ----
  async function planSave() {
    if (plan.loading || plan.loadFailed) { planToast('方案尚未成功加载，请重新进入页面重试', true); return; }
    if (!planLoggedIn()) {
      planToast('保存方案单需要登录，登录后组单内容不丢');
      setTimeout(() => { location.href = 'index.html?auth=login'; }, 900);
      return;
    }
    if (plan.saving) return;
    plan.saving = true;
    const owner = planOwner();
    planRender();
    try {
      await planBridge().save(plan.items, plan.cloudName || '我的方案单');
      if (owner !== planOwner()) return;
      // 保存成功清当前方案草稿槽（云端为真源；#58-WP2-1 分键草稿——其他方案草稿槽不受影响）
      plan.dirty = false;
      planDraftSave();
      await planPullCloud(); // 云端对齐（头名/明细以库为准）
      plan.notice = '';
      planRender();
      // 任务书 #56 登记事件（计数口径：总件数+容量）
      if (window.WBTrack) WBTrack.event('decor_plan_save', { items: planCount(), capacity: planCapacity() });
      planToast('方案单已保存');
    } catch (e) {
      planToast('保存失败：' + ((e && e.message) || '未知错误'), true); // 禁止静默失败
    } finally {
      plan.saving = false;
      planRender();
      window.DecorEngagement?.load(true);
    }
  }

  // ---- 导出文字链路（WP1 仅文字模式；双壳可用，不写库） ----
  function planExportText(includeSources = true) {
    const name = plan.cloudName || '我的方案单';
    const lines = [`【魔兽管家 · ${includeSources ? '家宅获取清单' : '家宅方案单'}】${name}`];
    if (includeSources) lines.push('获取信息来自图鉴；价格为单件参考，多种途径分别列出，实际以游戏为准。');
    plan.items.forEach(it => {
      const row = state.rows.find(r => r.record_id === it.record_id);
      if (!row) return;
      lines.push(`${row.name} ×${it.qty}（容量 ${row.placement_cost != null ? row.placement_cost : '—'}/件）`);
      if (includeSources) {
        const known = knownSourceLines(row);
        const sources = known.length ? known : rawSourceLines(row);
        sources.forEach(source => lines.push(`  · ${source}`));
      }
    });
    lines.push('——————————');
    lines.push(`合计 ${planCount()} 件 · 容量 ${planCapacity()}`);
    // 尾行固定挂站点链接（文本其他位置不再插链接）
    lines.push('魔兽管家 · 家宅图鉴免费组单：https://wow.ddctl.com/decor.html');
    return lines.join('\n');
  }

  let exportEl = null, exportOriginal = '';
  function planExportIsDirty() {
    const ta = exportEl && exportEl.querySelector('#dhPlanExportText');
    return !!(ta && ta.value !== exportOriginal);
  }
  function planCloseExport(force) {
    if (!exportEl) return;
    if (!force && planExportIsDirty()) {
      // 规范 4.6：含未保存编辑内容，遮罩/ESC 二次确认（双壳自足实现；app 壳另已登记 modalDirtyChecks）
      if (!window.confirm('内容未保存，确定放弃吗？')) return;
    }
    const el = exportEl;
    exportEl = null;
    el.classList.remove('show');
    setTimeout(() => el.remove(), 200);
    document.removeEventListener('keydown', onExportKey);
  }
  function onExportKey(e) { if (e.key === 'Escape') planCloseExport(false); }

  // ==================== 任务书 #58-WP2-2：导出图片模式（Canvas 零依赖手绘） + 三皮肤 + 阵营水印 ====================
  // 素材口径：三枚水印为暴雪官方美术抠图（过渡使用）——正式上线前评估简化重绘（台账在案）。
  const EXPORT_SKINS = {
    gold: { label: '默认·管家金边', color: '#C9A869', wm: 'assets/decor-brand/wm-wb-shield-v2.png' },
    alliance: { label: '联盟·狮蓝', color: '#4A7FBF', wm: 'assets/decor-brand/wm-alliance-v2.png' },
    horde: { label: '部落·战红', color: '#B03A2E', wm: 'assets/decor-brand/wm-horde-v2.png' },
  };
  const EXPORT_IMG_W = 900;      // 出图宽度 ≥900px（2 倍屏保真；预览同位图 CSS 缩放保清晰）
  const EXPORT_WM_W = 150;       // 水印绘制宽度（硬规格）
  const EXPORT_WM_MARGIN = 16;   // 水印右/下缘边距（硬规格）
  const EXPORT_WM_ALPHA = 0.18;  // 水印不透明度 18%（硬规格 0.15–0.20 区间）
  const EXPORT_BG = '#0F1115';   // 深色卡底（--bg-primary 同系）
  const EXPORT_FONT = '-apple-system, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif';

  const wmCache = {}; // skin -> HTMLImageElement | 'error'（404 优雅降级：无水印出图，console 告警，不阻断导出）
  function loadWm(skinKey, onDone) {
    const cacheKey=skinKey+':'+(window.ResourceCatalog?.current()?.id||'legacy');
    const cur = wmCache[cacheKey];
    if (cur && cur !== 'error') { onDone(cur); return; }
    if (cur === 'error') { onDone(null); return; }
    const img = new Image();
    img.onload = () => { wmCache[cacheKey] = img; onDone(img); };
    img.onerror = () => {
      wmCache[cacheKey] = 'error';
      console.warn('[decor-export] 水印素材缺失（' + EXPORT_SKINS[skinKey].wm + '），本次导出降级为无水印出图');
      onDone(null);
    };
    const slot = ({gold:'wb-shield-v2',alliance:'alliance-v2',horde:'horde-v2'})[skinKey];
    img.src = window.ResourceCatalog?.managed() ? ResourceCatalog.brand(slot)?.url || EXPORT_SKINS[skinKey].wm : EXPORT_SKINS[skinKey].wm;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 绘制规格（任务书逐条硬规格）：图层顺序 = 卡底 → 边框 → 水印（垫底）→ 标题/清单/合计/页脚文字层；
  // 卡高 = 内容自然高度（默认最小高，清单变长则变长——水印不参与尺寸计算）
  function planDrawExportImage(canvas, skinKey, wmImg) {
    const skin = EXPORT_SKINS[skinKey];
    const W = EXPORT_IMG_W, PAD = 28, ROW_H = 32;
    const name = plan.cloudName || '我的方案单';
    const n = planCount(), cap = planCapacity();
    const items = plan.items
      .map(it => ({ it, row: state.rows.find(r => r.record_id === it.record_id) }))
      .filter(x => x.row);
    const H = PAD + 44 + 14 + Math.max(1, items.length) * ROW_H + 36 + 30 + PAD;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    // 卡底圆角矩形（半径 8px）+ 3px 皮肤边框
    roundRectPath(ctx, 1.5, 1.5, W - 3, H - 3, 8);
    ctx.fillStyle = EXPORT_BG;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.color;
    ctx.stroke();
    // 水印：锚定右下角（右/下缘各 16px）、绘制宽 150px、不透明度 18%、垫于文字之下
    if (wmImg) {
      const wmH = EXPORT_WM_W * ((wmImg.naturalHeight / wmImg.naturalWidth) || 1);
      ctx.save();
      ctx.globalAlpha = EXPORT_WM_ALPHA;
      ctx.drawImage(wmImg, W - EXPORT_WM_MARGIN - EXPORT_WM_W, H - EXPORT_WM_MARGIN - wmH, EXPORT_WM_W, wmH);
      ctx.restore();
    }
    ctx.textBaseline = 'middle';
    // 标题区：方案名（皮肤色系标题色）+ 件数
    ctx.fillStyle = skin.color;
    ctx.font = '700 26px ' + EXPORT_FONT;
    ctx.fillText(name, PAD, PAD + 20, W - PAD * 2 - 220);
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '13px ' + EXPORT_FONT;
    ctx.textAlign = 'right';
    ctx.fillText(`共 ${n} 件 · 容量 ${cap.toLocaleString()}`, W - PAD, PAD + 20);
    ctx.textAlign = 'left';
    // 分隔线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD, PAD + 44); ctx.lineTo(W - PAD, PAD + 44); ctx.stroke();
    // 清单行：名称 ×qty（容量/件 小字右置），行高随内容
    let y = PAD + 44 + 14;
    items.forEach(({ it, row }) => {
      ctx.fillStyle = '#e8e8e8';
      ctx.font = '15px ' + EXPORT_FONT;
      ctx.fillText(`${row.name} ×${it.qty}`, PAD, y + ROW_H / 2, W - PAD * 2 - 240);
      ctx.fillStyle = '#9aa0a8';
      ctx.font = '12px ' + EXPORT_FONT;
      if (row.placement_cost != null) {
        ctx.textAlign = 'right';
        ctx.fillText(`容量 ${row.placement_cost}/件 · 小计 ${(row.placement_cost * it.qty).toLocaleString()}`, W - PAD, y + ROW_H / 2);
        ctx.textAlign = 'left';
      }
      y += ROW_H;
    });
    if (!items.length) {
      ctx.fillStyle = '#7a7f85';
      ctx.font = '13px ' + EXPORT_FONT;
      ctx.fillText('（空方案——去图鉴挑几件装饰加入方案单）', PAD, y + ROW_H / 2);
      y += ROW_H;
    }
    // 合计行
    ctx.fillStyle = skin.color;
    ctx.font = '600 14px ' + EXPORT_FONT;
    ctx.fillText(`合计 ${n} 件 · 容量 ${cap.toLocaleString()}`, PAD, y + 18);
    y += 36;
    // 页脚固定行
    ctx.fillStyle = '#7a7f85';
    ctx.font = '12px ' + EXPORT_FONT;
    ctx.fillText('魔兽管家 · 家宅图鉴免费组单：https://wow.ddctl.com/decor.html', PAD, y + 15);
    return { W, H };
  }

  let exportSkin = 'gold';
  function exportRedrawPreview() {
    const canvas = exportEl && exportEl.querySelector('#dhExpCanvas');
    if (!canvas) return;
    const skinAtCall = exportSkin;
    loadWm(exportSkin, img => {
      if (!exportEl || exportSkin !== skinAtCall) return; // 已关弹窗或已切皮肤，丢弃过期回调
      planDrawExportImage(canvas, skinAtCall, img);
    });
  }
  function exportImageBlob() {
    return new Promise(resolve => {
      loadWm(exportSkin, img => {
        const canvas = document.createElement('canvas');
        planDrawExportImage(canvas, exportSkin, img);
        canvas.toBlob(blob => resolve(blob), 'image/png');
      });
    });
  }
  function exportImageDownload(blob) {
    const name = (plan.cloudName || '我的方案单').replace(/[\\/:*?"<>|]/g, '_');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}-魔兽管家.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function planSaveExportImage() {
    // 任务书 #58-WP2-3 登记事件（一次导出动作一次，props 枚举口径）
    if (window.WBTrack) WBTrack.event('decor_plan_export_image', { skin: exportSkin });
    const blob = await exportImageBlob();
    if (!blob) { planToast('图片生成失败', true); return; }
    exportImageDownload(blob);
    planToast('图片已保存');
  }
  async function planCopyExportImage() {
    if (window.WBTrack) WBTrack.event('decor_plan_export_image', { skin: exportSkin });
    const blob = await exportImageBlob();
    if (!blob) { planToast('图片生成失败', true); return; }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      planToast('图片已复制到剪贴板');
    } catch {
      // 不支持/权限拒 → 自动降级为下载 PNG 并 toast 说明（台账定案口径）
      exportImageDownload(blob);
      planToast('剪贴板不可用，已降级为下载 PNG');
    }
  }

  function planOpenExport() {
    if (exportEl) return;
    exportSkin = 'gold'; // 每次打开回到默认皮肤（与 radio checked 态一致）
    exportOriginal = planExportText();
    exportEl = document.createElement('div');
    exportEl.className = 'dh-modal-overlay dh-plan-export-overlay';
    exportEl.innerHTML = `<div class="dh-modal dh-plan-export" role="dialog" aria-label="导出方案单">
      <div class="dh-plan-export-head">
        <span class="dh-plan-export-title">导出方案单</span>
        <button type="button" class="dh-modal-close" aria-label="关闭">&times;</button>
      </div>
      <div class="dh-exp-tabs" role="tablist">
        <button type="button" class="dh-exp-tab active" id="dhExpTabText" role="tab" aria-selected="true">文字预览</button>
        <button type="button" class="dh-exp-tab" id="dhExpTabImage" role="tab" aria-selected="false">生成图片</button>
      </div>
      <div id="dhExpPaneText">
        <div class="dh-plan-export-hint">改动只影响本次导出，不回写方案单数据</div>
        <label class="dh-exp-skin"><input type="checkbox" id="dhExpIncludeSources" checked> 包含获取来源（图鉴参考）</label>
        <textarea id="dhPlanExportText" class="dh-plan-export-text" spellcheck="false"></textarea>
        <div class="dh-plan-export-actions">
          <button type="button" class="btn btn-primary" id="dhPlanCopyBtn">复制文本清单</button>
        </div>
      </div>
      <div id="dhExpPaneImage" style="display:none">
        <div class="dh-exp-image-body">
          <div class="dh-exp-preview"><canvas id="dhExpCanvas"></canvas></div>
          <div class="dh-exp-ctl">
            <div class="dh-exp-ctl-title">边框皮肤</div>
            ${Object.entries(EXPORT_SKINS).map(([k, s]) =>
              `<label class="dh-exp-skin"><input type="radio" name="dhExpSkin" value="${k}" ${k === 'gold' ? 'checked' : ''}> ${s.label}</label>`).join('')}
            <button type="button" class="btn btn-primary dh-exp-save" id="dhExpSaveImg">保存图片 PNG</button>
            <button type="button" class="btn dh-exp-copy" id="dhExpCopyImg">复制图片到剪贴板</button>
          </div>
        </div>
      </div>
    </div>`;
    const ta = exportEl.querySelector('#dhPlanExportText');
    ta.value = exportOriginal;
    const includeSources = exportEl.querySelector('#dhExpIncludeSources');
    let sourcesIncluded = true;
    includeSources.onchange = () => {
      if (planExportIsDirty() && !window.confirm('切换将重新生成清单并替换本次手动修改，是否继续？')) {
        includeSources.checked = sourcesIncluded;
        return;
      }
      sourcesIncluded = includeSources.checked;
      exportOriginal = planExportText(sourcesIncluded);
      ta.value = exportOriginal;
    };
    exportEl.addEventListener('click', e => { if (e.target === exportEl) planCloseExport(false); });
    exportEl.querySelector('.dh-modal-close').onclick = () => planCloseExport(false);
    exportEl.querySelector('#dhPlanCopyBtn').onclick = planCopyExport;
    // tab 壳：文字预览（默认聚焦）/ 生成图片（次位）——文字模式 WP1 逻辑原样迁移不改造
    const tabText = exportEl.querySelector('#dhExpTabText');
    const tabImage = exportEl.querySelector('#dhExpTabImage');
    const setTab = which => {
      tabText.classList.toggle('active', which === 'text');
      tabImage.classList.toggle('active', which === 'image');
      tabText.setAttribute('aria-selected', which === 'text' ? 'true' : 'false');
      tabImage.setAttribute('aria-selected', which === 'image' ? 'true' : 'false');
      exportEl.querySelector('#dhExpPaneText').style.display = which === 'text' ? '' : 'none';
      exportEl.querySelector('#dhExpPaneImage').style.display = which === 'image' ? '' : 'none';
      if (which === 'image') exportRedrawPreview();
    };
    tabText.onclick = () => setTab('text');
    tabImage.onclick = () => setTab('image');
    [...exportEl.querySelectorAll('input[name="dhExpSkin"]')].forEach(r => {
      r.onchange = () => { exportSkin = r.value; exportRedrawPreview(); };
    });
    exportEl.querySelector('#dhExpSaveImg').onclick = planSaveExportImage;
    exportEl.querySelector('#dhExpCopyImg').onclick = planCopyExportImage;
    document.body.appendChild(exportEl);
    document.addEventListener('keydown', onExportKey);
    requestAnimationFrame(() => exportEl && exportEl.classList.add('show'));
  }

  async function planCopyExport() {
    const ta = exportEl && exportEl.querySelector('#dhPlanExportText');
    if (!ta) return;
    // 任务书 #56 登记事件（复制点击挂点，双壳可用）
    if (window.WBTrack) WBTrack.event('decor_plan_export_text', { items: planCount() });
    try {
      await navigator.clipboard.writeText(ta.value);
      planToast('文本清单已复制');
    } catch {
      // 降级：clipboard 不可用（非安全上下文/权限拒）→ 全选提示手动复制
      ta.focus();
      ta.select();
      planToast('已全选，请按 Ctrl+C 手动复制');
    }
  }

  // ==================== 任务书 #58-WP2-1：方案单独立页（形态B，应用壳专用渲染层） ====================
  // 与抽屉共享同一 plan 数据模块（增删改/步进/批量/多方案动作全复用上方函数，禁止复制第二份数据逻辑）；
  // 仅应用壳经 DecorCatalog.mountPlanPage 挂载（公示壳不挂，本段代码在公示壳惰性不触发）。
  let planPageEl = null;
  const planPageSel = new Set(); // 批量条勾选态（record_id）

  function mountPlanPage(el) {
    planPageEl = el;
    planUnread(0, true);
    planPageRender();
  }
  function activatePlanPage() {
    planUnread(0,true);
    return boot();
  }

  function planPageRowHtml(it) {
    const row = state.rows.find(r => r.record_id === it.record_id);
    if (!row) return '';
    const q = row.quality != null ? row.quality : 1;
    const src = srcSummaryText(row);
    const cost = row.placement_cost != null ? row.placement_cost : '—';
    const sub = row.placement_cost != null ? (row.placement_cost * it.qty).toLocaleString() : '—';
    return `<tr data-rid="${it.record_id}">
      <td class="dh-pp-cb"><input type="checkbox" class="dh-pp-sel" data-rid="${it.record_id}" ${planPageSel.has(it.record_id) ? 'checked' : ''} aria-label="选择 ${esc(row.name)}"></td>
      <td><span class="dh-pp-item"><img class="dh-pp-icon"${window.LootTaxonomy?.itemQualityAttr(row.quality) || ''} src="${iconSrc(row)}" data-fallback="${iconFallback(row)}" alt="" loading="lazy" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;delete this.dataset.fallback}else{this.onerror=null;this.src='${PLACEHOLDER}'}"><span class="dh-pp-name dh-q${q}" title="${esc(row.name)}">${esc(row.name)}</span></span></td>
      <td class="dh-pp-src${src.unknown ? ' dh-src-unknown' : ''}" title="${esc(src.text)}">${esc(src.text)}</td>
      <td class="dh-pp-qty"><span class="dh-plan-step">
        <button type="button" class="dh-plan-step-btn" data-step="-1" ${it.qty <= 1 ? 'disabled' : ''} aria-label="减少数量">−</button>
        <span class="dh-plan-qty">${it.qty}</span>
        <button type="button" class="dh-plan-step-btn" data-step="1" ${it.qty >= 99 ? 'disabled' : ''} aria-label="增加数量">＋</button>
      </span></td>
      <td class="dh-pp-num">${cost}</td>
      <td class="dh-pp-num">${sub}</td>
      <td class="dh-pp-op"><button type="button" class="dh-plan-rm" data-rm="1" aria-label="移除">&times;</button></td>
    </tr>`;
  }

  function planPageBatchInfo() {
    const ids = [...planPageSel];
    const sub = ids.reduce((s, rid) => {
      const it = plan.items.find(x => x.record_id === rid);
      const row = state.rows.find(r => r.record_id === rid);
      return s + (it && row && row.placement_cost ? row.placement_cost * it.qty : 0);
    }, 0);
    return `已选 ${ids.length} 件 · 小计容量 ${sub.toLocaleString()}`;
  }

  function planPageRender() {
    if (!planPageEl) return;
    // 三态：目录数据未就绪（加载中 / 失败重试）
    if (!catalogReady) {
      planPageEl.innerHTML = state.loadError
        ? `<div class="dh-error"><div class="dh-error-text">${esc(state.loadError)}</div><button type="button" class="btn btn-primary" id="dhPpRetry">重试</button></div>`
        : '<div class="dh-loading">数据加载中…</div>';
      const retry = planPageEl.querySelector('#dhPpRetry');
      if (retry) retry.onclick = () => { state.loadError = ''; planPageRender(); boot(); };
      return;
    }
    // 勾选手残清理（已移除的件不再选中）
    [...planPageSel].forEach(rid => { if (!plan.items.some(it => it.record_id === rid)) planPageSel.delete(rid); });

    const n = planCount();
    const cap = planCapacity();
    const capPct = Math.min(100, Math.round(cap / DECOR_PLAN_CAPACITY_REF * 100));
    const logged = planLoggedIn();
    const options = plan.plans.map(p =>
      `<option value="${p.id}" ${String(p.id) === String(plan.currentId) ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    const selInfo = planPageBatchInfo();

    planPageEl.innerHTML = `<div class="dh-pp">
      <div class="dh-pp-head">
        <h2 class="dh-pp-title">我的方案单</h2>
        ${logged ? `<div class="dh-pp-ctl">
          <select class="dh-pp-plan-sel" id="dhPpPlanSel" aria-label="切换方案">${options}</select>
          <button type="button" class="btn btn-sm" id="dhPpCreate">＋ 新建方案</button>
          <button type="button" class="btn btn-sm" id="dhPpRename">重命名</button>
          <button type="button" class="btn btn-sm btn-danger" id="dhPpDelete">删除</button>
        </div>` : ''}
        <button type="button" class="dh-pp-back" id="dhPpBack">← 返回图鉴</button>
      </div>
      ${plan.loading ? '<div class="dh-pp-notice">正在读取个人方案…</div>' : plan.loadFailed ? '<div class="dh-pp-notice">方案读取失败，已有内容已保留。<button class="btn btn-sm" id="dhPpRetryPersonal">重新加载</button></div>' : plan.notice ? `<div class="dh-pp-notice">${esc(plan.notice)}</div>` : ''}
      <div class="dh-pp-body">
        <div class="dh-pp-main">
          <div class="dh-pp-batch">
            <label class="dh-pp-selall"><input type="checkbox" id="dhPpSelAll"> 全选</label>
            <button type="button" class="btn btn-sm" id="dhPpBatchRm">批量移除</button>
            <button type="button" class="btn btn-sm" id="dhPpBatchInc">批量 +1</button>
            <span class="dh-pp-batch-info" id="dhPpBatchInfo">${esc(selInfo)}</span>
          </div>
          ${plan.items.length ? `<div class="dh-pp-table-wrap"><table class="dh-pp-table">
            <thead><tr><th></th><th>家具</th><th>来源</th><th>数量</th><th>容量·件</th><th>小计</th><th>操作</th></tr></thead>
            <tbody>${plan.items.map(planPageRowHtml).join('')}</tbody>
          </table></div>`
          : `<div class="dh-pp-empty">
              <div class="dh-empty-title">方案单还是空的</div>
              <div class="dh-empty-hint">去图鉴挑几件装饰加入方案单</div>
              <button type="button" class="btn btn-primary" id="dhPpGoDecor">去图鉴逛逛</button>
            </div>`}
        </div>
        <aside class="dh-pp-side">
          <div class="dh-pp-summary">
            <div class="dh-pp-sum-row">总件数 <b id="dhPpTotal">${n}</b></div>
            <div class="dh-pp-sum-row">容量合计 <b class="${cap > DECOR_PLAN_CAPACITY_REF ? 'dh-pp-over' : ''}">${cap.toLocaleString()}</b> / ${DECOR_PLAN_CAPACITY_REF.toLocaleString()}</div>
            <div class="dh-pp-progress"><div class="dh-pp-progress-bar${cap > DECOR_PLAN_CAPACITY_REF ? ' over' : ''}" style="width:${capPct}%"></div></div>
            ${cap > DECOR_PLAN_CAPACITY_REF ? '<div class="dh-pp-over-hint">已超参考上限（游戏内预算随住宅等级变化，仅提示不阻断）</div>' : ''}
            <button type="button" class="btn btn-primary dh-pp-export" id="dhPpSave"${plan.loading || plan.loadFailed || plan.saving ? ' disabled' : ''}>${plan.saving ? '保存中…' : '保存方案单'}</button>
            <button type="button" class="btn btn-secondary dh-pp-export" id="dhPpExport">导出</button>
            <div class="dh-pp-sync">${logged ? (plan.loading ? '正在读取云端方案' : plan.loadFailed ? '读取失败 · 未更新云端' : plan.notice ? '有本地草稿 · 保存后同步' : '云端已读取 · 跨设备可用') : '未登录 · 草稿本地暂存，保存时跳登录'}</div>
          </div>
        </aside>
      </div>
    </div>`;

    // ---- 事件绑定 ----
    const $p = id => planPageEl.querySelector('#' + id);
    const fromAssets = window.PersonalArchive?.fromAssets();
    if (fromAssets) $p('dhPpBack').textContent = '← 返回我的资产';
    $p('dhPpBack').onclick = () => { location.hash = fromAssets ? '#/personal/assets' : '#/house/decor'; };
    const goDecor = $p('dhPpGoDecor');
    if (goDecor) goDecor.onclick = () => { location.hash = '#/house/decor'; };
    if (logged) {
      const selEl = $p('dhPpPlanSel');
      selEl.dataset.current = String(plan.currentId); // 异步切换落地标记（verify/测试可观测）
      selEl.onchange = e => planActionSwitch(e.target.value);
      const retryPersonal = $p('dhPpRetryPersonal');
      if (retryPersonal) retryPersonal.onclick = () => planInit();
      ['dhPpCreate','dhPpRename','dhPpDelete','dhPpPlanSel','dhPpSave'].forEach(id => { const el = $p(id); if (el) el.disabled = el.disabled || plan.loading || plan.loadFailed; });
      $p('dhPpCreate').onclick = planActionCreate;
      $p('dhPpRename').onclick = planActionRename;
      $p('dhPpDelete').onclick = planActionDelete;
    }
    if (plan.saving) planPageEl.querySelectorAll('button,select,input').forEach(control => { control.disabled = true; });
    $p('dhPpSave').onclick = planSave;
    $p('dhPpExport').onclick = planOpenExport;
    // 表格行交互（复用抽屉同源函数）
    [...planPageEl.querySelectorAll('tbody tr')].forEach(tr => {
      const rid = +tr.dataset.rid;
      [...tr.querySelectorAll('[data-step]')].forEach(btn => btn.onclick = () => {
        const cur = plan.items.find(it => it.record_id === rid);
        if (cur) planSetQty(rid, cur.qty + (+btn.dataset.step));
      });
      tr.querySelector('[data-rm]').onclick = () => planRemove(rid);
      tr.querySelector('.dh-pp-sel').onchange = e => {
        if (e.target.checked) planPageSel.add(rid); else planPageSel.delete(rid);
        planPageRender();
      };
    });
    $p('dhPpSelAll').checked = plan.items.length > 0 && plan.items.every(it => planPageSel.has(it.record_id));
    $p('dhPpSelAll').onchange = e => {
      planPageSel.clear();
      if (e.target.checked) plan.items.forEach(it => planPageSel.add(it.record_id));
      planPageRender();
    };
    $p('dhPpBatchRm').onclick = () => {
      if (!planPageSel.size) { planToast('先勾选要操作的装饰', true); return; }
      planBatchRemove([...planPageSel]);
      planPageSel.clear();
    };
    $p('dhPpBatchInc').onclick = () => {
      if (!planPageSel.size) { planToast('先勾选要操作的装饰', true); return; }
      planBatchInc([...planPageSel]);
    };
  }

  // ---- 三态 ----
  function showError(msg) {
    state.loadError = msg || '数据加载失败'; // 任务书 #58-WP2-1：独立页失败重试同源消费
    main.innerHTML = `<div class="dh-error">
      <div class="dh-error-text">${esc(msg || '数据加载失败')}</div>
      <button type="button" class="btn btn-primary" id="dhRetry">重试</button>
    </div>`;
    $('dhRetry').onclick = () => { main.innerHTML = '<div class="dh-loading">数据加载中…</div>'; boot(); };
    if (planPageEl) planPageRender();
  }

  // ---- 启动 ----
  let booting = null, renderedRows = null;
  function boot(reuseRows = false) {
    if (booting) return booting;
    booting = refreshCatalog(reuseRows).finally(() => { booting = null; });
    return booting;
  }
  async function refreshCatalog(reuseRows) {
    state.loadError = '';
    try {
      const fresh = !catalogRead && catalogReady && Date.now() - loadedAt < LEGACY_TTL &&
        loadedRelease === releaseKey(window.ResourceCatalog?.current());
      await (reuseRows && fresh ? state.rows : readRows());
    } catch (e) {
      if (!renderedRows) { showError(e.message || '数据加载失败'); return; }
      planToast('目录更新失败，保留上次完整数据，请重新进入重试', true);
    }
    // 作品附单也可能先读到新版。仅在行集变化时重建，切回同一版本保留搜索、排序与分页。
    if (renderedRows !== state.rows) {
      buildFilterBar();
      render();
      renderedRows = state.rows;
    }
    showFocusedRecord();
    if (waitingForBridge()) return;
    window.DecorEngagement?.load().catch(() => {}); // 排序异步更新，统计不可用不阻断目录。
    if (pendingDetail !== null && modalEl) {
      window.DecorEngagement?.mount(modalEl, pendingDetail);
      pendingDetail = null;
    }
    // 个人方案始终独立按当前账号读取，不能随公共目录缓存，也不阻塞目录刷新。
    if (planOwnerId !== planOwner() || (!plan.loading && !plan.saving)) planInit();
    else planRender();
  }

  // 双宿主挂载入口（WP5 定式）：公开壳自动挂 document 立即启动；登录壳 tab 首切 mount(容器) 懒启动（幂等）。
  // 早期挂载和主程序接管复用原容器，主程序注入 planBridge 后仍须同步个人方案。
  window.DecorCatalog = {
    readRows,
    sourceHtml: renderSourceBlock,
    hideDetail: () => { focusedRecord = null; closeDetail(); },
    focusRecord(id) {
      if (!Number.isSafeInteger(id) || id <= 0) return;
      focusedRecord = id;
      if (!booting) showFocusedRecord();
    },
    mount(el) {
      if (!main) {
        root = el || document;
        filterBar = $('dhFilterBar');
        main = $('dhMain');
      }
      return boot(true);
    },
    activate() { return boot(); },
    syncPersonalContext() {
      planUnread();
      if (renderedRows && !waitingForBridge() && planOwnerId !== planOwner()) {
        window.DecorEngagement?.load().catch(() => {});
        planInit();
      }
    },
    // 任务书 #58-WP2-1：方案单独立页（应用壳专用；公示壳不调用，惰性不触发）
    mountPlanPage(el) { mountPlanPage(el); },
    activatePlanPage,
    // 任务书 #58-WP1：导出弹窗脏检查（app 壳登记 modalDirtyChecks 用，规范 4.6）
    planExportIsDirty() { return planExportIsDirty(); },
  };
  if (document.body.classList.contains('data-decor-body')) window.DecorCatalog.mount(document);
})();
