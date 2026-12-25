// 任务书 #43（2026-08-12，REQ-098 + REQ-110 定案②，= 任务书 #30 全文 + 增补合并施工）：
// 右栏悬浮筛选面板（≥1400px，fixed 四边闭合框体、独立纵向滚动、--dp-panel-top 壳级顶偏、卡片区让位
// margin-right）↔ 折叠顶栏（<1400px，复用 #dpFilterToggle/#dpFilterRows 一行装搜索+重置+命中计数+筛选▾，
// sessionStorage 记忆）两态一套 DOM 同一份渲染 JS；层级规约：面板 z=10＞hover 卡 z=5＞普通卡；
// 命中计数恒显（浏览态「共 N 件」/ 筛选态「命中 X 件 · N 项生效」）；毒咒筛选组（单选 全部/有毒咒，
// 判定=行 venomcurse 非空，词表 LootTaxonomy.VENOMCURSE_LABEL 同源）与现有维度同构（AND/计数/重置复位）。
// 任务书 #23 WP2：数据公示页（免登录公开，REQ-073）
// 任务书 #28 WP2：筛选条重构（筛选规范 v2.0）——首行搜索+重置、主/副属性多选、来源单选、
// 杂项数据层排除零渲染、「排除杂项」开关整块删除、卡片入场/筛选器展开收起动画（§7）。
// 任务书 #28 WP3-v2（方向修正版，运营 2026-08-08 裁定⑤撤回+补充裁定 G/H）：全信息装备卡——
// 卡片默认展示完整信息组（名称/meta/主属性+数值/副属性+数值/特效/来源 逐行排列），
// 主属性色板（§4.11）、副属性数值降序且唯一最大者⭐排第一（裁定 H；同值/缺值保持库内原序不加星）、
// 来源行「实例 · BOSS（· 可兑换本赛季套装）」；卡片零点击交互（v1 点击详情层已整族拆除）。
// 任务书 #28 WP3-v3（体验修订 R1–R7）：星标裁切修复（行容器 overflow 放开）；
// R2 占位行废止——只渲染有数据的行；R3 内容驱动行内等高（grid 原生 stretch，删全部固定/占位行高）；
// R4/R7 特效 hover 续文展开——未溢出卡无 … 无 hover 无展开层，溢出卡展开层续文（镜像实测切分、resize 重算）；
// R12（WP3-v5，2026-08-08 返修）展开态完整连续可见——展开层 = 特效全文（v4 隐藏前缀占位废止），
// 省略号只在折叠态，hover 后整段特效从第一个字起连续可读、续文自断点自然生长、无占位无空白行；
// R11（WP3-v4）来源行 margin-top:auto 锚定卡片底部（内容行顶部堆叠，短卡空白留在来源行之上）；
// R13（WP3-v4 / BUG-062）世界BOSS剔除——至暗之夜 type='world'（sql/24），RPC 黑名单排除（lair 巢穴归团本口径保留）。
// R5 来源组 chip 间距复用 .dp-chip-sub；R6 来源单选联动折叠对应掉落池整段。
// 任务书 #28 WP6（过滤器二期，2026-08-09）：F1 分类三级过滤组（第一组；二级 tab 单选 部位/武器/护甲、
// 切换清空三级；三级 chips 多选 OR、与其他组 AND；映射终版运营定——部位=slot 判定、武器/护甲=item_type 白名单
// （魔杖归单手、法杖归双手、远程=弓弩枪不含魔杖）、副手=slot'副手物品'、盾牌归护甲零重叠、主手 0 命中定义保留不渲染）；
// F2 来源实例级（选中团本/大秘境展开实例 chips：单选、再点取消、带计数、赛季数据驱动；浏览态另一池折叠+本池只剩该实例）；
// F3 筛选态平铺（搜索/分类/主属性/副属性任一激活 → 全局平铺无池标题无分组 + 顶部「命中 N 件」；
// 0 命中空态 + 重置引导；平铺态来源含实例退化为纯过滤不触发折叠；清空内容条件回浏览态；排序保持数据自然序）。
// 任务书 #28 WP5（2026-08-10，REQ-086 收官）：双壳嵌入——渲染层参数化为 window.DPLootDrop，
// 公开壳（data.html，body.data-public-body）自动挂载 document；登录壳（index.html #page-lootdrop tab）
// 由 app.js 首次切入时懒挂载容器根。同一渲染层/数据通道单一真源，禁止复制第二份；URL 不动。
// 更名「数据公示」→「副本掉落」。全局副作用处置（§1 审计）：toast/fxMirror 维持 document.body 单例
// （fixed/aria-hidden 屏外，按文档查找不重复）；resize 监听加可见性守卫（tab 隐藏 display:none 跳过测量，
// 回 tab 由 activate() 重测校正）；sessionStorage 折叠记忆键不变（双壳异文档，无冲突）。
// boss_loot/dungeon_loot 读取收口公开 RPC（sql/21，杂项服务端排除；sql/22 增排装饰品/幻化），难度行继续不显（tiers 无数据）。
// 读取通道：anon key 直连 PostgREST（字典表匿名读 sql/16 + 公开 RPC sql/21），不登录、不走 server.js 写代理。
// 任何加载失败给友好重试界面，不白屏；全部内容只读。
(function () {
  'use strict';

  // WP5（双壳嵌入）：root = 挂载根——公开壳为 document，登录壳 tab 为 #page-lootdrop 容器；
  // 全部 id 查找限定 root 作用域（主应用文档内还有其他页签 DOM，不得越界）；boot() 时由 mount 定 root
  let root = document;
  const $ = id => root.querySelector(`#${id}`);
  let main = null; // boot() 首行解析（此时 root 已定）
  let explorer = null;

  const state = {
    url: '', anon: '',
    seasons: [], raids: [], bosses: [], loot: [], tierSets: [],
    dungeons: [], dungeonLoot: [], classes: [], specs: [],
    seasonId: '', dungeonView: 'boss', // boss=按 BOSS（默认） / pool=整体池
    search: '',
    primaryStats: new Set(), secondaryStats: new Set(), // 主/副属性多标签筛选（AND，任务书 #23-补丁 修正项③）
    source: '', // 任务书 #28 WP2：来源单选（''=全部 / raid=团本 / dungeon=大秘境 / quest=副本任务 / profession=专业制造）
    sourceInstance: '', // WP6 F2：来源实例级（实例 id，单选再点取消；仅 source=raid/dungeon 时可选）
    catL2: '', // WP6 F1：分类二级 tab（''=未选 / slot=部位 / weapon=武器 / armor=护甲）
    catSel: new Set(), // WP6 F1：分类三级已选（当前二级类目下多选 OR，与其他组 AND；切换二级清空）
    venomOnly: false, // 任务书 #43 增补（REQ-110②）：毒咒单选（false=全部 / true=有毒咒；判定=行 venomcurse 非空）
    tierClassId: '', tierRole: '', tierSpecId: '', // 套装三维筛选（修正项②）
  };

  // ---- 来源维度（筛选规范 v2.0 §4，运营 2026-08-08 裁定②：单选四值，值域赛季数据驱动） ----
  // 归组映射（不上界面）：团本=boss_loot（game_raids→赛季归属）；大秘境=dungeon_loot（game_dungeons→赛季链路）；
  // 副本任务/专业制造=预留值——当前数据模型无此来源，当季无数据时 chip 不渲染（不写死、不置灰占位）。
  const SOURCE_DEFS = [
    { key: 'raid', label: '团本' },
    { key: 'dungeon', label: '大秘境' },
    { key: 'quest', label: '副本任务' },
    { key: 'profession', label: '专业制造' },
  ];
  // 某来源当季是否有数据（无数据 → chip 不出现）
  function sourceHasData(key) {
    if (key === 'raid') {
      const raidIds = new Set(state.raids.filter(r => r.season_id === state.seasonId).map(r => r.id));
      const bossIds = new Set(state.bosses.filter(b => raidIds.has(b.raid_id)).map(b => b.id));
      return state.loot.some(l => bossIds.has(l.boss_id));
    }
    if (key === 'dungeon') {
      const dunIds = new Set(state.dungeons.filter(d => d.season_id === state.seasonId).map(d => d.id));
      return state.dungeonLoot.some(l => dunIds.has(l.instance_id)); // WP3：RPC 行以 instance_id 携带 dungeon_id
    }
    return false; // quest/profession：数据模型暂无此来源，恒不渲染
  }

  // ---- WP6 F1：分类三级过滤组映射（终版 2026-08-09 运营定，覆盖此前全部口径） ----
  // 部位 = slot 判定；武器/护甲 = item_type 白名单制；副手 = slot'副手物品'（真副手饰物，
  // slot='副手' 全为盾牌归护甲，零重叠）；主手全库 0 命中——定义保留、当季无数据 chip 不渲染，有数据自动出现；
  // 饰品/套装兑换物无归属（选分类自然不命中，预期行为）。
  // P2（WP6 补丁）：二级 tab 增设「全部」（默认选中 = 未启用分类过滤，三级区不渲染 chips）
  const CAT_TABS = [
    { key: '', label: '全部' },
    { key: 'slot', label: '部位' },
    { key: 'weapon', label: '武器' },
    { key: 'armor', label: '护甲' },
  ];
  const CAT_CHIPS = {
    // P3（WP6 补丁）：部位增设「饰品」（slot 判定，S1 40 件）；套装兑换物维持无归属（预期行为）
    // 任务书 #31（REQ-097，D2）：词表统一改引用 js/lootTaxonomy.js（单一真源），映射定义不再本文件内联
    slot: window.LootTaxonomy.SLOT_OPTIONS
      .map(s => ({ key: s, match: l => l.slot === s })),
    weapon: [
      ...window.LootTaxonomy.WEAPON_GROUPS.map(g => ({
        key: g.key,
        match: g.types
          ? (l => g.types.includes(l.item_type))
          : (l => l.slot === g.slot)
      })),
      { key: window.LootTaxonomy.WEAPON_MAIN_HAND.key, match: l => window.LootTaxonomy.WEAPON_MAIN_HAND.match(l.slot, l.item_type) }, // 全库 0 命中：chip 保留定义不渲染
    ],
    armor: window.LootTaxonomy.ARMOR_TYPES
      .map(t => ({ key: t, match: l => l.item_type === t })),
  };
  // 当前赛季掉落池（F1 chip 数据驱动可见性 / F2 实例计数共用）
  const seasonLoot = () => [...state.loot, ...state.dungeonLoot].filter(l => l.season_id === state.seasonId);

  // 杂项判定唯一口径（任务书 #28 WP2：数据层排除零渲染，装载时过滤；「排除杂项」开关已整块删除）：slot 为「杂项」
  // 任务书 #31（REQ-097，D2）：判定函数改引用 LootTaxonomy.isMiscSlot（单一真源），口径不变
  const isMisc = l => window.LootTaxonomy.isMiscSlot(l.slot);
  // 修正项④：装备 → 套装兑换物（独立分类）→ 杂项（永远最后）；同组内按部位/名称稳定排序
  function sortLoot(items) {
    const rank = l => isMisc(l) ? 3 : l.slot === '套装兑换物' ? 2 : 1;
    return [...items].sort((a, b) =>
      rank(a) - rank(b)
      || String(a.slot || '').localeCompare(String(b.slot || ''), 'zh')
      || String(a.item_name || '').localeCompare(String(b.item_name || ''), 'zh'));
  }

  // 折叠状态页内记忆（sessionStorage，不持久；三级折叠共用同一键集）
  const COLLAPSE_KEY = 'dp23:collapsed';
  function getCollapsed() {
    try { return new Set(JSON.parse(sessionStorage.getItem(COLLAPSE_KEY) || '[]')); } catch { return new Set(); }
  }
  function toggleCollapse(id) {
    const s = getCollapsed();
    if (s.has(id)) s.delete(id); else s.add(id);
    try { sessionStorage.setItem(COLLAPSE_KEY, JSON.stringify([...s])); } catch {}
    render();
  }

  // 修正项②（任务书 #23-补丁4）：三级折叠同规格控件——24×24 热区 + 2px 描边箭头（CSS 控制旋转）
  const CARET_BTN = '<span class="dp-collapse-btn" aria-hidden="true"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function showError(msg) {
    main.innerHTML = `
      <div class="dp-error">
        <div class="dp-error-icon">⚠</div>
        <div class="dp-error-text">${esc(msg || '数据加载失败')}</div>
        <button class="btn btn-primary" onclick="location.reload()">重试</button>
      </div>`;
  }

  async function restGet(path) {
    const res = await fetch(`${state.url}/rest/v1${path}`, {
      headers: { apikey: state.anon, Authorization: `Bearer ${state.anon}` },
    });
    if (!res.ok) throw new Error(`读取失败（HTTP ${res.status}）`);
    return res.json();
  }

  // 任务书 #28 WP3：公开 RPC 通道（sql/21 get_public_loot_detail，anon 直连 PostgREST，不走 server.js 代理）
  async function restRpc(name) {
    const res = await fetch(`${state.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: state.anon, Authorization: `Bearer ${state.anon}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) throw new Error(`读取失败（HTTP ${res.status}）`);
    return res.json();
  }

  // 任务书 #39（REQ-113）：数据拉取段独立成 loadData()——boot() 首载与 activate() 脏标记重拉共用；
  // 重拉只换数据数组，筛选态（搜索/chips/来源/分类/赛季/视图）与折叠记忆（sessionStorage）全部守恒
  async function loadData() {
    const [seasons, raids, bosses, lootAll, tierSets, dungeons, classes, specs, tierPieces] = await Promise.all([
      restGet('/game_seasons?select=*'),
      restGet('/game_raids?select=*'),
      restGet('/game_bosses?select=*'),
      restRpc('get_public_loot_detail'), // WP3：boss_loot/dungeon_loot 两表收口 RPC（合并+实例/BOSS 预联查+杂项服务端排除，裁定③）
      restGet('/tier_sets?select=*'),
      restGet('/game_dungeons?select=*'),
      restGet('/game_classes?select=*'),
      restGet('/game_specs?select=*'),
      restGet('/tier_set_pieces?select=season_id,slot,item_name,official_item_id,armor_type').catch(() => []),
    ]);
    // 杂项防线（裁定③：RPC 服务端已排除，前端过滤仅作防线）；_src 取 RPC source 字段（来源单选判定依据）
    const lootRows = lootAll.filter(l => !isMisc(l));
    const loot = lootRows.filter(l => l.source === 'raid').map(l => ({ ...l, _src: 'raid' }));
    const dungeonLoot = lootRows.filter(l => l.source === 'dungeon').map(l => ({ ...l, _src: 'dungeon' }));
    Object.assign(state, { seasons, raids, bosses, loot, tierSets, dungeons, dungeonLoot, classes, specs, tierPieces });
  }

  // 赛季下拉选项重渲染（选中态守恒）：原选中赛季仍在则保留，否则回落 is_current/最新（boot 首载 state.seasonId='' 自然落默认）
  function renderSeasonOptions() {
    const seasons = [...state.seasons].sort((a, b) => String(a.start_date || '').localeCompare(String(b.start_date || '')));
    if (!seasons.some(s => s.id === state.seasonId)) {
      const current = seasons.find(s => s.is_current) || seasons[seasons.length - 1];
      state.seasonId = current ? current.id : '';
    }
    $('dpSeasonSelect').innerHTML = seasons.map(s =>
      `<option value="${s.id}" ${s.id === state.seasonId ? 'selected' : ''}>${esc(s.name)}${s.is_current ? '（当前）' : ''}</option>`).join('');
  }

  // 任务书 #39（REQ-113）：脏标记重拉段——重跑数据拉取后按新数据重建数据驱动件（赛季选项/分类/来源 chips），
  // 已选筛选 key 失效剔除由 renderCategory/renderSourceChips 自带逻辑承担；抛错由调用方兜底（保留旧数据）
  async function reloadData() {
    await loadData();
    renderSeasonOptions();
    if (explorer) return explorer.refresh();
    renderFitFilters();
    renderCategory();
    renderSourceChips();
    render();
  }

  async function boot() {
    main = $('dpMain'); // WP5：root 已由 mount 定，此处解析内容容器
    // 配置与登录页同源（/api/supabase-config 本为免登录端点）；失败给重试界面
    let cfg;
    try {
      const r = await fetch('/api/supabase-config');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      cfg = await r.json();
    } catch (e) {
      showError('无法获取服务配置，请检查网络后重试');
      return;
    }
    state.url = (cfg.url || cfg.supabaseUrl || '').replace(/\/+$/, '');
    state.anon = cfg.anonKey || cfg.supabaseAnonKey || '';
    if (!state.url || !state.anon) { showError('服务配置不完整'); return; }

    try {
      if(root!==document && !window.WBLootArchive)throw Error('赛季查询组件未加载，请重试');
      await Promise.all([loadData(), root!==document && window.WBLootArchive.load()]);
    } catch (e) {
      showError(e.message || '数据加载失败');
      return;
    }

    // 赛季下拉：默认 is_current，无 is_current 取最新
    renderSeasonOptions();
    // BUG-160 同一数据入口，查询和套装共用原词表、职业规则与折叠记忆。
    if (root !== document) {
      root.classList.add('dp-exploring');
      if (!window.WBLootExplorer || !window.WBLootRewards) return showError('掉落查询组件未加载，请重试');
      try {
        explorer = window.WBLootExplorer.mount({
          host: main, state, esc, matchesFit, renderTierSets, bindTierFilters, toggleCollapse,
          categories: CAT_CHIPS, getCollapsed
        });
        return;
      } catch (error) {
        console.warn('[lootdrop] 查询初始化失败', error);
        return showError('掉落查询初始化失败，请重试');
      }
    }
    renderFitFilters();
    $('dpSeasonSelect').onchange = e => { state.seasonId = e.target.value; resetFilters(); renderSourceChips(); render(); };

    // 筛选条（结构 = 筛选规范 v2.0 §2 布局 + 任务书 #43 两态一套 DOM：首行搜索+重置+命中计数+折叠钮 →
    // 分类组（第一组）→ 主属性组 → 副属性组 → 来源组（含实例级）→ 毒咒组（#43 增补），区头标题层级）
    renderCategory();
    renderSourceChips();
    renderVenomChips();
    // REQ-084（任务书 #23-补丁6）：搜索框清除钮——有内容才显示、点击/Esc 清空还原全集、焦点留输入框
    const searchInput = $('dpSearch'), searchClear = $('dpSearchClear');
    const syncSearchClear = () => { searchClear.style.display = searchInput.value ? 'block' : 'none'; };
    const clearSearch = () => {
      searchInput.value = ''; state.search = ''; syncSearchClear(); searchInput.focus(); render(true);
    };
    searchInput.oninput = e => { state.search = e.target.value.trim().toLowerCase(); syncSearchClear(); render(true); };
    searchInput.onkeydown = e => { if (e.key === 'Escape' && searchInput.value) clearSearch(); };
    searchClear.onclick = clearSearch;
    // 重置筛选（任务书 #28 WP2：一键清空全部筛选 + 搜索词，还原默认全集）
    $('dpResetFilters').onclick = () => { resetFilters(); render(true); };
    // 折叠顶栏态（<1400px，任务书 #43 断点自 ≤768 上调）：筛选组行折叠为「筛选 ▾」，首行恒显；
    // 展开/收起双向 + sessionStorage 记忆（dp43:filterOpen）；≥1400 面板态恒展开无折叠钮；
    // 收起走 .closing 退出动画（0.2s ease-out，仅 opacity/transform），reduced-motion 直收
    const FILTER_OPEN_KEY = 'dp43:filterOpen';
    $('dpFilterToggle').onclick = () => {
      const bar = $('dpFilterBar'), rows = $('dpFilterRows');
      const open = bar.classList.contains('filters-open');
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!open) {
        bar.classList.add('filters-open'); $('dpFilterToggle').textContent = '筛选 ▴';
        try { sessionStorage.setItem(FILTER_OPEN_KEY, '1'); } catch {}
        return;
      }
      $('dpFilterToggle').textContent = '筛选 ▾';
      try { sessionStorage.setItem(FILTER_OPEN_KEY, '0'); } catch {}
      if (reduced) { bar.classList.remove('filters-open'); return; }
      if (rows.classList.contains('closing')) return; // 收起动画中防连点
      rows.classList.add('closing');
      setTimeout(() => { rows.classList.remove('closing'); bar.classList.remove('filters-open'); }, 200);
    };
    // 折叠态记忆还原（仅折叠顶栏态生效——面板态 CSS 恒展开，类无影响）
    try {
      if (sessionStorage.getItem(FILTER_OPEN_KEY) === '1') {
        $('dpFilterBar').classList.add('filters-open');
        $('dpFilterToggle').textContent = '筛选 ▴';
      }
    } catch {}

    // 主/副属性多标签筛选（任务书 #23-补丁 修正项③：多标签 AND；
    // #23-补丁2 修正项③：筛选项为 WoW 封闭枚举固定全量——主：力量/敏捷/智力，副：爆击/急速/精通/全能，
    // 不再从已录入数据聚合；选中无匹配装备时显示空结果属正常；
    // 筛选规范 v2.0 §2 布局：主/副属性组无「全部」chip（未选中即不过滤））
    buildChips($('dpPrimaryChips'), ['力量', '敏捷', '智力'], state.primaryStats);
    buildChips($('dpSecondaryChips'), ['爆击', '急速', '精通', '全能'], state.secondaryStats);

    // P1（WP6 补丁）：resize（含浏览器缩放）防抖重算特效溢出标记与折叠态占位高
    let fxResizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(fxResizeTimer);
      // WP5：tab 隐藏（display:none）时跳过——隐藏态量得 0 宽会污染溢出标记；回 tab 由 activate() 重测校正
      fxResizeTimer = setTimeout(() => { if (main.getClientRects().length) { measureEffectCards(); syncPanelTop(); } }, 150);
    });

    syncPanelTop(); // 任务书 #43：面板顶部偏移壳级变量写入
    render();
  }

  // 任务书 #43（REQ-098）：面板顶部偏移壳级变量 ——公开壳 = .dp-header 页头高；
  // 登录壳 = topbar 56px + 赛季行高（页头高）。实测写入 --dp-panel-top（CSS 面板态 top 消费）
  function syncPanelTop() {
    let top = 0;
    if (root === document) {
      const h = document.querySelector('.dp-header');
      top = h ? h.offsetHeight : 0;
      document.body.style.setProperty('--dp-panel-top', top + 'px');
    } else {
      const s = root.querySelector('.dp-season');
      top = 56 + (s ? s.offsetHeight : 0);
      if (root.style) root.style.setProperty('--dp-panel-top', top + 'px');
    }
  }

  // chip 行选中态同步（值 chip 按 stateSet、全部 chip 仅当集合为空）
  function syncChipRow(container, stateSet) {
    container.querySelectorAll('.dp-chip').forEach(ch => {
      if (ch.classList.contains('dp-chip-all')) ch.classList.toggle('active', stateSet.size === 0);
      else ch.classList.toggle('active', stateSet.has(ch.dataset.v));
    });
  }

  function buildChips(container, values, stateSet) {
    if (!container) return;
    container.innerHTML = `<span class="dp-chip-sub">` +
      values.map(v => `<span class="dp-chip" data-v="${esc(v)}">${esc(v)}</span>`).join('') + `</span>`;
    container.querySelectorAll('.dp-chip').forEach(ch => {
      ch.onclick = () => {
        if (ch.classList.contains('dp-chip-disabled')) { chipDisabledFeedback(ch, ch.dataset.v); return; } // P4-补：置灰点击反馈
        const v = ch.dataset.v;
        if (stateSet.has(v)) stateSet.delete(v); else stateSet.add(v);
        syncChipRow(container, stateSet);
        render(true);
      };
    });
  }

  // WP6 F1：分类三级过滤组渲染——二级 tab 单选（再点已选 tab 收起），切换/收起清空三级已选；
  // 三级 chips 多选、当季有命中的才渲染（数据驱动，主手 S1 自动隐藏）
  function renderCategory() {
    const tabs = $('dpCatTabs'), chipsBox = $('dpCatChips');
    if (!tabs || !chipsBox) return;
    tabs.innerHTML = CAT_TABS.map(t =>
      `<span class="dp-chip dp-cat-tab${t.key === '' ? ' dp-chip-all' : ''}${state.catL2 === t.key ? ' active' : ''}" data-v="${t.key}">${t.label}</span>`).join('');
    tabs.querySelectorAll('.dp-cat-tab').forEach(tab => {
      tab.onclick = () => {
        state.catL2 = (state.catL2 === tab.dataset.v) ? '' : tab.dataset.v; // 切换/收起
        state.catSel.clear(); // 任务书：二级类目互斥，切换清空三级选择，避免隐性条件残留
        renderCategory();
        render(true);
      };
    });
    if (!state.catL2) { chipsBox.hidden = true; chipsBox.innerHTML = ''; return; }
    const pool = seasonLoot();
    const defs = CAT_CHIPS[state.catL2].filter(d => pool.some(d.match)); // 当季 0 命中 chip 不渲染
    // 已选 key 若因赛季切换变得无数据，剔除（防隐性条件残留）
    [...state.catSel].forEach(k => { if (!defs.some(d => d.key === k)) state.catSel.delete(k); });
    chipsBox.hidden = false;
    chipsBox.innerHTML = `<span class="dp-chip-sub">` + defs.map(d =>
      `<span class="dp-chip${state.catSel.has(d.key) ? ' active' : ''}" data-v="${esc(d.key)}">${esc(d.key)}</span>`).join('') + `</span>`;
    chipsBox.querySelectorAll('.dp-chip').forEach(ch => {
      ch.onclick = () => {
        if (ch.classList.contains('dp-chip-disabled')) { chipDisabledFeedback(ch, ch.dataset.v); return; } // P4-补：置灰点击反馈
        const v = ch.dataset.v;
        if (state.catSel.has(v)) state.catSel.delete(v); else state.catSel.add(v);
        ch.classList.toggle('active', state.catSel.has(v));
        render(true);
      };
    });
  }

  // WP6 F2：来源实例级 chips——source=raid/dungeon 时展开对应实例（当季有数据的实例，sort_order 序，带计数角标）；
  // 单选、再点取消；浏览态 = 另一池整池折叠（R6）+ 本池只剩该实例分组；平铺态退化为纯过滤
  function renderInstanceChips() {
    const box = $('dpInstanceChips');
    if (!box) return;
    if (state.source !== 'raid' && state.source !== 'dungeon') {
      state.sourceInstance = '';
      box.hidden = true; box.innerHTML = '';
      return;
    }
    const pool = seasonLoot();
    const instances = state.source === 'raid'
      ? state.raids.filter(r => r.season_id === state.seasonId && r.type !== 'world') // 世界BOSS 不进实例 chips（R13 口径）
      : state.dungeons.filter(d => d.season_id === state.seasonId);
    const list = instances
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .map(inst => ({ id: inst.id, name: inst.name, count: pool.filter(l => l.instance_id === inst.id).length }))
      .filter(x => x.count > 0); // 当季无数据实例 chip 不渲染
    if (state.sourceInstance && !list.some(x => x.id === state.sourceInstance)) state.sourceInstance = '';
    box.hidden = false;
    box.innerHTML = `<span class="dp-chip-sub">` + list.map(x =>
      `<span class="dp-chip dp-chip-inst${state.sourceInstance === x.id ? ' active' : ''}" data-v="${x.id}">${esc(x.name)}<span class="dp-count">${x.count}</span></span>`).join('') + `</span>`;
    box.querySelectorAll('.dp-chip-inst').forEach(ch => {
      ch.onclick = () => {
        if (ch.classList.contains('dp-chip-disabled')) { // P4-补：置灰点击反馈
          chipDisabledFeedback(ch, ch.childNodes[0] ? ch.childNodes[0].textContent : ch.dataset.v);
          return;
        }
        state.sourceInstance = (state.sourceInstance === ch.dataset.v) ? '' : ch.dataset.v;
        renderInstanceChips();
        render(true);
      };
    });
  }

  // 来源单选 chips（筛选规范 v2.0 §4）：「全部」+ 当季有数据的来源值；
  // 单选互斥——点已选中的值 chip 回「全部」；state.source 不在当季值域时回落 ''（赛季切换场景）
  function renderSourceChips() {
    const container = $('dpSourceChips');
    if (!container) return;
    const avail = SOURCE_DEFS.filter(d => sourceHasData(d.key));
    if (state.source && !avail.some(d => d.key === state.source)) state.source = '';
    // R5（WP3-v3）：值 chip 包 .dp-chip-sub——与主/副属性组完全同一 gap（6px）
    container.innerHTML =
      `<span class="dp-chip dp-chip-all${state.source === '' ? ' active' : ''}" data-v="">全部</span>` +
      (avail.length ? `<span class="dp-chip-divider"></span><span class="dp-chip-sub">` +
        avail.map(d =>
          `<span class="dp-chip${state.source === d.key ? ' active' : ''}" data-v="${esc(d.key)}">${esc(d.label)}</span>`).join('') +
        `</span>` : '');
    container.querySelectorAll('.dp-chip').forEach(ch => {
      ch.onclick = () => {
        const v = ch.dataset.v;
        state.source = (v && state.source !== v) ? v : '';
        renderSourceChips();
        render(true);
      };
    });
    renderInstanceChips(); // WP6 F2：来源变化联动实例行（含清空）
  }

  // 全部筛选重置为默认（赛季切换 / 「重置筛选」按钮共用；筛选规范 v2.0 §5：每组回「全部」、来源回「全部」、搜索清空）
  function resetFilters() {
    fitClassId = fitSpecId = '';
    renderFitFilters();
    state.search = '';
    state.primaryStats.clear(); state.secondaryStats.clear();
    state.source = ''; state.sourceInstance = '';
    state.catL2 = ''; state.catSel.clear();
    state.venomOnly = false; // 任务书 #43：毒咒组一并复位
    state.tierClassId = ''; state.tierRole = ''; state.tierSpecId = '';
    $('dpSearch').value = ''; $('dpSearchClear').style.display = 'none';
    syncChipRow($('dpPrimaryChips'), state.primaryStats);
    syncChipRow($('dpSecondaryChips'), state.secondaryStats);
    renderCategory();
    renderSourceChips();
    renderVenomChips();
  }

  // 任务书 #43 增补（REQ-110 定案②）：毒咒筛选组 chips——单选「全部 / 有毒咒」；
  // 词表取自 LootTaxonomy.VENOMCURSE_LABEL（与 #37 数据中心录入下拉同源，禁第三份字面量）；
  // 与现有维度同构：参与 AND 过滤、命中计数、N 项生效计数、重置复位
  function renderVenomChips() {
    const box = $('dpVenomChips');
    if (!box) return;
    const label = window.LootTaxonomy.VENOMCURSE_LABEL;
    box.innerHTML =
      `<span class="dp-chip dp-chip-all${state.venomOnly ? '' : ' active'}" data-v="">全部</span>` +
      `<span class="dp-chip-divider"></span><span class="dp-chip-sub">` +
      `<span class="dp-chip${state.venomOnly ? ' active' : ''}" data-v="1">有${esc(label)}</span>` +
      `</span>`;
    box.querySelectorAll('.dp-chip').forEach(ch => {
      ch.onclick = () => {
        state.venomOnly = ch.dataset.v === '1';
        renderVenomChips();
        render(true);
      };
    });
  }

  const hasLootFilter = () => !!(state.search || state.primaryStats.size || state.secondaryStats.size || state.source
    || state.sourceInstance || state.catSel.size || state.venomOnly);

  // 任务书 #43：生效条件计数（「N 项生效」）——搜索/来源/实例/毒咒各计 1，分类三级/主/副属性按已选 chip 逐个计
  const activeFilterCount = () => (state.search ? 1 : 0) + state.catSel.size
    + state.primaryStats.size + state.secondaryStats.size
    + (state.source ? 1 : 0) + (state.sourceInstance ? 1 : 0) + (state.venomOnly ? 1 : 0) + (fitClassId ? 1 : 0) + (fitSpecId ? 1 : 0);

  // WP6 F3：筛选态平铺——内容类条件（搜索/分类三级/主属性/副属性/毒咒）任一激活即平铺；
  // 仅选来源（含实例级）保持浏览态；分类仅打开二级 tab 未选 chip 不算激活
  const isFlatMode = () => !!(fitClassId || state.search || state.primaryStats.size || state.secondaryStats.size || state.catSel.size || state.venomOnly);

  // ---- 筛选（搜索 AND；分类三级 OR（组内）AND（跨组）；主/副属性标签 AND；来源单选+实例级等值） ----
  // P4（WP6 补丁）：matchExcept(l, skip) 供联动置灰计算「除本组外」的命中数；skip=null 即全条件
  let fitClassId = '';
  let fitSpecId = '';
  // REQ-091: only apply narrow weapon rules with explicit evidence.
  const FIT_WEAPONS = {
    '战士/武器': ['双手剑', '双手斧', '双手锤', '长柄武器', '法杖'],
    '猎人/野兽控制': ['弓', '弩', '枪械'], '猎人/射击': ['弓', '弩', '枪械'], '盗贼/刺杀': ['匕首'], '潜行者/刺杀': ['匕首']
  };
  const FIT_SHIELD_SPECS = new Set(['圣骑士/神圣', '圣骑士/防护', '战士/防护', '萨满/元素', '萨满/恢复', '萨满祭司/元素', '萨满祭司/恢复']);

  function renderFitFilters() {
    const classSelect = $('dpFitClass'), specSelect = $('dpFitSpec');
    if (!classSelect || !specSelect) return;
    if (!state.classes.some(row => row.id === fitClassId)) fitClassId = '';
    const specs = state.specs.filter(row => row.class_id === fitClassId);
    if (!specs.some(row => row.id === fitSpecId)) fitSpecId = '';
    classSelect.replaceChildren(new Option('全部职业', ''), ...state.classes.map(row => new Option(row.name_zh, row.id)));
    specSelect.replaceChildren(new Option('全部专精', ''), ...specs.map(row => new Option(row.name_zh, row.id)));
    classSelect.value = fitClassId;
    specSelect.value = fitSpecId;
    specSelect.disabled = !fitClassId;
    const spec = specs.find(row => row.id === fitSpecId);
    const cls = state.classes.find(row => row.id === fitClassId);
    $('dpFitNote').textContent = fitClassId && (!spec || !FIT_WEAPONS[cls.name_zh + '/' + spec.name_zh]) ?
      '武器类型尚未完整核实，保留可能适配的掉落' : '';
    classSelect.onchange = () => {
      fitClassId = classSelect.value;
      fitSpecId = '';
      renderFitFilters();
      render(true);
    };
    specSelect.onchange = () => {
      fitSpecId = specSelect.value;
      renderFitFilters();
      render(true);
    };
  }

  function matchesFit(item, classId = fitClassId, specId = fitSpecId) {
    if (!classId) return true;
    const cls = state.classes.find(row => row.id === classId);
    const specs = state.specs.filter(row => row.class_id === classId && (!specId || row.id === specId));
    if (!cls) return true;
    const className = { '潜行者': '盗贼', '萨满祭司': '萨满' }[cls.name_zh] || cls.name_zh;
    const armor = LootTaxonomy.CLASS_ARMOR[className];
    const token = LootTaxonomy.tierTokenMatch(item);
    if (token) return !armor || token.armor === armor;
    if (['颈部', '手指', '背部', '饰品'].includes(item.slot)) return true;
    if (item.item_type === '盾牌') return specs.some(row => FIT_SHIELD_SPECS.has(cls.name_zh + '/' + row.name_zh));
    if (['板甲', '锁甲', '皮甲', '布甲'].includes(item.item_type) && armor && item.item_type !== armor) return false;
    const weapon = LootTaxonomy.slotCategoryOf(item.slot) === '武器' && item.slot !== '副手物品';
    const primary = item.primary_stats || [];
    return !specs.length || specs.some(spec => {
      const allowed = FIT_WEAPONS[cls.name_zh + '/' + spec.name_zh];
      if (weapon && allowed &&
          LootTaxonomy.WEAPON_GROUPS.some(group => group.types?.includes(item.item_type)) &&
          !allowed.includes(item.item_type)) return false;
      const stat = typeof getPrimaryStat === 'function' ? getPrimaryStat(cls.name_zh === '盗贼' ? '潜行者' : cls.name_zh, spec.name_zh) : '';
      return !primary.length || !stat || primary.includes(stat);
    });
  }

  function matchExcept(l, skip) {
    if (!matchesFit(l)) return false;
    if (skip !== 'source') {
      if (state.source && l._src !== state.source) return false; // quest/profession 无行带此 _src，选中即空结果（当前值域不含这两值）
      if (state.sourceInstance && l.instance_id !== state.sourceInstance) return false; // WP6 F2
    }
    if (skip !== 'cat' && state.catSel.size) { // WP6 F1：当前二级类目下已选 chips 取并集
      const defs = (CAT_CHIPS[state.catL2] || []).filter(d => state.catSel.has(d.key));
      if (defs.length && !defs.some(d => d.match(l))) return false;
    }
    if (state.search && !String(l.item_name || '').toLowerCase().includes(state.search)
        && !LootTaxonomy.priorLootName(l).includes(state.search)) return false;
    // 任务书 #43 增补：毒咒单选——「有毒咒」判定 = 行 venomcurse 非空（RPC 白名单透出，客户端筛选零 schema）
    if (skip !== 'venom' && state.venomOnly && !String(l.venomcurse || '').trim()) return false;
    // 主/副属性：多标签 AND（选中标签必须全部出现在该装备对应数组中）
    if (skip !== 'primary' && state.primaryStats.size && ![...state.primaryStats].every(s => (l.primary_stats || []).includes(s))) return false;
    if (skip !== 'secondary' && state.secondaryStats.size && ![...state.secondaryStats].every(s => (l.secondary_stats || []).includes(s))) return false;
    return true;
  }
  function matchItem(l) { return matchExcept(l, null); }

  // P4-补（WP6 补丁二轮，2026-08-09）→ P4-再补①（补丁三轮）：置灰点击反馈——不得「死无反馈」：
  // chip 抖动 200ms + fixed 定位 toast 原因提示（复用主应用通知形态：不透明底+3px 左边线+投影，
  // 视口底部居中、pointer-events:none 不挡交互、2s 渐隐；旧 absolute 贴筛选条下缘浮出遮挡
  // 「命中 X 件」已废）；title 悬浮提示保留；aria-disabled 与点击守卫不变
  let chipHintTimer = null;
  function chipDisabledFeedback(ch, label) {
    ch.classList.remove('dp-chip-shake');
    void ch.offsetWidth; // 重排以重启动画（连点可重复触发）
    ch.classList.add('dp-chip-shake');
    setTimeout(() => ch.classList.remove('dp-chip-shake'), 220);
    let toast = document.getElementById('dpChipToast'); // WP5：toast 挂 document.body（root 作用域外），固定单例按文档查找
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'dpChipToast';
      toast.className = 'dp-chip-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    const causes = [];
    if (state.primaryStats.size || state.secondaryStats.size) causes.push('该类别装备均不含所选属性');
    if (state.search) causes.push('不含匹配当前搜索词的装备');
    toast.textContent = `「${label}」在当前组合下无命中${causes.length ? '：' + causes.join('，') : '装备'}`;
    toast.classList.add('show');
    clearTimeout(chipHintTimer);
    chipHintTimer = setTimeout(() => toast.classList.remove('show'), 2000);
  }

  // P4（WP6 补丁）：筛选联动置灰——未选 chip 在「其他组条件 + 搜索」下 0 命中即置灰不可点
  // （视觉降级 + 悬浮原因提示）；已选 chip 恒不置灰；禁止自动清除已选；条件变化经 render() 实时刷新。
  // 纯前端内存计算（seasonLoot 308 行），不新增接口；来源一级 chips 不做（单选 + 全部锚点语义）。
  function refreshChipAvailability() {
    const pool = seasonLoot();
    const apply = (container, skip, predOf) => {
      if (!container) return;
      container.querySelectorAll('.dp-chip').forEach(ch => {
        if (ch.classList.contains('dp-chip-all') || ch.classList.contains('dp-cat-tab')) return;
        const hit = ch.classList.contains('active') || pool.some(l => matchExcept(l, skip) && predOf(ch)(l));
        const label = ch.childNodes[0] ? ch.childNodes[0].textContent : ch.dataset.v;
        ch.classList.toggle('dp-chip-disabled', !hit);
        ch.setAttribute('aria-disabled', hit ? 'false' : 'true');
        ch.title = hit ? '' : `当前筛选组合下「${label}」无命中装备`;
      });
    };
    apply($('dpPrimaryChips'), 'primary', ch => l => (l.primary_stats || []).includes(ch.dataset.v));
    apply($('dpSecondaryChips'), 'secondary', ch => l => (l.secondary_stats || []).includes(ch.dataset.v));
    if (state.catL2) {
      const defs = CAT_CHIPS[state.catL2] || [];
      apply($('dpCatChips'), 'cat', ch => {
        const d = defs.find(x => x.key === ch.dataset.v);
        return d ? d.match : () => true;
      });
    }
    apply($('dpInstanceChips'), 'source', ch => l => l.instance_id === ch.dataset.v);
  }

  // ---- 装备卡片（任务书 #28 WP3-v3 体验修订 R1–R7） ----
  // 行序固定：名称 / meta / 主属性(如有) / 副属性(如有) / 特效(如有) / 来源——只渲染有数据的行（R2 占位行废止），
  // 卡片高度内容驱动、同一 grid 行内原生 stretch 等高、行间允许不同高（R3，零 JS 测高）。
  // 主属性：库内原序，§4.11 色板；缺数值只显属性名（裁定 E 不变）。
  // 副属性（裁定 H 不变）：数值降序，唯一最大者⭐排第一；同值并列/缺数值保原序不加星。
  // 特效（P1 WP6 补丁 / R7 / P1-补 生长防抖）：空间够用（≤2 行）整行直显——无 …、无 hover；
  // 溢出卡预览恒为全文一次性排版（无 line-clamp），容器 2 行高 overflow 纯视口裁剪（…观感由伪元素承担），
  // hover 整卡向下生长 = 容器视口扩大、文本 top 偏移恒 0（镜像实测溢出，resize 重算）。
  // 卡片零点击交互（运营 2026-08-08 方向修正）。
  // 主属性色板类映射（§4.11；未收录属性名回退 dp-tag-primary 蓝）
  const PRIMARY_TAG_CLASS = { '力量': 'dp-tag-p1', '敏捷': 'dp-tag-p2', '智力': 'dp-tag-p3' };
  // 金星变体 SVG（§4.2 已注册：右上角金色五角星，自绘；R1：行容器 overflow 放开后任何缩放完整可见）
  const STAR_SVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0l1.4 3.1L10 3.6 7.3 6l.8 3.4L5 7.6 1.9 9.4 2.7 6 0 3.6l3.6-.5z" fill="#ffd700"/></svg>';
  // Keep the list callback unary: Array.map supplies an index as its second argument.
  function itemCard(l) { return renderItemCard(l, state.tierPieces || []); }
  function renderItemCard(l, tierPieces = []) {
    const pv = l.primary_values || {};
    const sv = l.secondary_values || {};
    // 主属性行（有才渲染）：库内原序 + 色板；缺数值只显属性名（裁定 E）
    const primHtml = (l.primary_stats || []).map(s => {
      const v = pv[s];
      return `<span class="dp-tag ${PRIMARY_TAG_CLASS[s] || 'dp-tag-primary'}">${esc(s)}${v != null ? ` +${esc(v)}` : ''}</span>`;
    }).join('');
    // 副属性行（有才渲染；裁定 H）：数值降序稳定排序（同值/缺值保持库内原序，缺值沉底）；
    // 唯一最大者加⭐（≥2 个有值才参评），同值并列第一不加星
    const secEntries = (l.secondary_stats || []).map(s => {
      const raw = sv[s];
      const num = raw != null ? Number(raw) : NaN;
      return { name: s, value: Number.isNaN(num) ? null : num, raw };
    });
    const withVal = secEntries.filter(e => e.value != null);
    const maxV = withVal.length ? Math.max(...withVal.map(e => e.value)) : null;
    const starName = (maxV != null && withVal.length >= 2 && withVal.filter(e => e.value === maxV).length === 1)
      ? withVal.find(e => e.value === maxV).name : '';
    const secSorted = [...secEntries].sort((a, b) =>
      (a.value == null) - (b.value == null) || (b.value - a.value));
    const secHtml = secSorted.map(e => {
      const star = e.name === starName;
      return `<span class="dp-tag dp-tag-secondary${star ? ' dp-tag-star' : ''}">${esc(e.name)}${e.value != null ? ` +${esc(e.raw)}` : ''}${star ? STAR_SVG : ''}</span>`;
    }).join('');
    // 来源行：实例 · BOSS（空=整体池）· 套装归属并入同行末尾（确认点 C）
    const srcParts = [l.instance_name, l.boss_name || '整体池'];
    if (l.slot === '套装兑换物') srcParts.push('可兑换本赛季套装');
    const iconUrl = LootTaxonomy.lootIconUrl(l.icon_id, l.icon_name);
    const token = LootTaxonomy.tierTokenMatch(l);
    const redeemable = LootTaxonomy.redeemableTierPieces(tierPieces, token, l.season_id);
    // REQ-116（S2-装等批次）：物品等级 meta 行首 tag——ilvl 非空才渲染（RPC 白名单透出，sql/26_s2_ilvl）。
    // 【同档绑定（运营硬性前提，钉死）】装等显示档与 effect 数值必须同档——禁止「装等取 A 档、数值取 B 档」
    // 的混搭路径。当前单值结构天然满足（effect=史诗档实测文本、ilvl=史诗档静态表值）；日后若拆档
    // （多难度 ilvl_tiers），ilvl 取值档必须与 effect/tiers 取值档联动切换，单列单档语义不得走样。
    // 2026-08-16 大米对标手册档（运营终裁，sql/28_s2_dungeon_journal_ilvl）：大米 ilvl=292=冒险手册
    // 史诗显示档（勇士 1/6），数值区下方加灰色小注（.dp-item-note，source==='dungeon' 且 ilvl 非空才渲染，
    // raid/lair 卡不加、S1 大米卡无装等不带注）；团本/巢穴维持现状已同档不加注。
    // P1（WP6 补丁）：卡盒样式挂 .dp-item-inner——hover 时 inner 转 absolute 向下生长，
    // 外层 .dp-item 由 JS 预设折叠态 minHeight 占位（仅溢出卡），网格不塌、生长部分覆盖下方卡片
    return `<div class="dp-item"><div class="dp-item-inner">
      ${iconUrl ? `<img class="dp-item-icon"${LootTaxonomy.itemQualityAttr(l.quality, l.item_name)} src="${iconUrl}" loading="lazy" alt="" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">` : ''}
      <div class="dp-item-name">${esc(l.item_name)}</div>
      <div class="dp-item-meta">
        ${l.ilvl != null ? `<span class="dp-tag">物品等级 ${esc(l.ilvl)}</span>` : ''}
        ${l.slot ? `<span class="dp-tag">${esc(l.slot)}</span>` : ''}
        ${l.item_type ? `<span class="dp-tag">${esc(l.item_type)}</span>` : ''}
        ${l.venomcurse ? `<span class="dp-tag dp-tag-venom">${esc(l.venomcurse)}</span>` : ''}
      </div>
      ${primHtml ? `<div class="dp-item-stats">${primHtml}</div>` : ''}
      ${secHtml ? `<div class="dp-item-stats">${secHtml}</div>` : ''}
      ${(l.source === 'dungeon' && l.ilvl != null) ? `<div class="dp-item-note">装等/数值=冒险手册史诗显示档；实际掉落随钥石层数与宏伟宝库提升</div>` : ''}
      ${l.effect ? `<div class="dp-item-effect-wrap"><div class="dp-item-effect-preview">${esc(l.effect)}</div></div>` : ''}
      ${redeemable.length ? `<details class="dp-token-pieces"><summary>可兑换装备（${redeemable.length} 件）</summary><ul>${redeemable.map(piece => {
        const info = LootTaxonomy.tierPiecePresentation(piece.official_item_id);
        const icon = LootTaxonomy.lootIconUrl(info?.iconId);
        return `<li>${icon ? `<img${LootTaxonomy.itemQualityAttr(info ? 4 : null)} src="${icon}" width="24" height="24" loading="lazy" alt="" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">` : ''}
          <span>${esc(piece.item_name)}${info ? ` · ${esc(info.className)}<br><small>主属性 ${esc(info.primary)} · <span class="dp-item-effect-preview">${esc(info.secondary.join(' · '))}</span></small>` : ''}</span></li>`;
      }).join('')}</ul></details>` : ''}
      <div class="dp-item-src">${esc(srcParts.filter(Boolean).join(' · '))}</div>
    </div></div>`;
  }

  // P1（WP6 补丁，运营 2026-08-09 体验终审）→ P1-再补（补丁三轮，覆盖式生长）：hover 形态 = 卡片本体
  // 经 max-height 动画向下生长（§6 白名单例外已注册）：特效全文在框内展开、来源行随 flex 锚至新底部
  // 全程可见；生长部分 z-index 提升覆盖下方卡片、不推挤网格；离开动画收回。
  // 预览恒为特效全文（容器 2 行高 overflow 纯视口裁剪 + … 伪元素观感，无 line-clamp）；镜像只测溢出：
  // 未溢出 = 无 has-effect、无 hover、无生长（R7 不变量）；resize 防抖重算。
  // P1-再补：溢出卡 inner 常驻 absolute（生长/收回全程不入文档流，网格行高零变化）——
  // 故必须先在内联流态量取折叠态高度写入外层 minHeight，再加 has-effect（absolute 后外层失去内容撑高）；
  // 隐藏池（折叠 BOSS/副本 display:none）量得 0 宽 0 高无害——折叠切换走整页 render() 重测自愈。
  // BUG-067（四轮）：占位带改溢出卡专属（基础规则无 padding）——清类后所有卡即无带态，
  // preview.clientWidth 自动 = 无 padding 全宽，镜像按无带宽度排版判定：≤2 行恰好放下 = 不加带不标溢出。
  // BUG-068（四轮）：hover 展开目标值改逐卡实测全文高 --fx-full（按加带后宽度复测，260 仅兜底）——
  // 旧恒定 260 封顶使插值行程远大于可视行程（展开瞬时/收回双段）；改后双向行程对称，纯 CSS 零事件。
  let fxMirror = null;
  function measureEffectCards() {
    const cards = main.querySelectorAll('.dp-item');
    if (!cards.length) return;
    // 第一趟：清除上轮占位 minHeight 与 has-effect，全部回到内联流态，避免残留撑高/脱离文档流污染本轮测量
    cards.forEach(c => { c.style.minHeight = ''; c.classList.remove('has-effect'); });
    const wraps = main.querySelectorAll('.dp-item-effect-wrap');
    if (!wraps.length) return;
    if (!fxMirror) {
      fxMirror = document.createElement('div');
      fxMirror.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fxMirror);
    }
    const m = fxMirror;
    const grow = [];
    wraps.forEach(wrap => {
      wrap.style.removeProperty('--fx-full'); // 清上轮实测高（未溢出即不再使用）
      const card = wrap.closest('.dp-item');
      const preview = wrap.querySelector('.dp-item-effect-preview');
      const full = preview.dataset.full || preview.textContent;
      preview.dataset.full = full;
      if (preview.textContent !== full) preview.textContent = full; // 预览恒为全文
      const cs = getComputedStyle(preview);
      m.style.cssText = 'position:absolute;visibility:hidden;left:-99999px;top:0;white-space:normal;'
        + `width:${preview.clientWidth}px;font-size:${cs.fontSize};font-family:${cs.fontFamily};font-weight:${cs.fontWeight};`
        + `line-height:${cs.lineHeight};letter-spacing:${cs.letterSpacing};word-break:${cs.wordBreak};overflow-wrap:${cs.overflowWrap};`;
      const maxH = parseFloat(cs.lineHeight) * 2 + 0.5;
      m.textContent = full;
      const overflow = m.offsetHeight > maxH;
      // 内联流态下量取折叠态高度（此时 has-effect 未加、inner 未 absolute，占位高=内容高）
      if (overflow) {
        // BUG-068：按加带后宽度（占位带 18px 全态恒定）复测全文高 → --fx-full 精确展开目标（260 兜底）
        m.style.width = `${preview.clientWidth - 18}px`;
        const fxFull = Math.min(Math.ceil(m.offsetHeight), 260);
        grow.push([card, card.getBoundingClientRect().height, wrap, fxFull]);
      }
    });
    m.textContent = '';
    // 第二趟：溢出卡标 has-effect（inner 转常驻 absolute + 占位带）+ 外层预设折叠态 minHeight + 写 --fx-full——
    // 网格占位高度恒定 = 折叠态高度，hover 生长/收回全程零牵连
    grow.forEach(([c, h, wrap, fxFull]) => {
      c.classList.add('has-effect');
      c.style.minHeight = `${h}px`;
      wrap.style.setProperty('--fx-full', `${fxFull}px`);
    });
  }

  const emptyText = t => `<div class="dp-empty">${esc(t)}</div>`;

  // ---- 团本掉落池 ----
  // 折叠三级（任务书 #23-补丁4 修正项②）：区块（render()）→ 副本（本函数）→ BOSS（bossBlockHtml），
  // 各自独立、默认全展开、sessionStorage 记忆全覆盖；副本级折叠头 = 副本名 + 徽标 + 件数徽标 + 折叠控件
  function bossBlockHtml(collapseId, title, items) {
    const collapsed = getCollapsed().has(collapseId);
    return `<div class="dp-boss${collapsed ? ' collapsed' : ''}">
      <div class="dp-boss-name" data-collapse="${esc(collapseId)}">${CARET_BTN}${title}<span class="dp-count">${items.length}</span></div>
      <div class="dp-items">${sortLoot(items).map(itemCard).join('')}</div>
    </div>`;
  }

  function renderRaids() {
    const raids = state.raids.filter(r => r.season_id === state.seasonId)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    if (!raids.length) return emptyText('该赛季团本数据维护中');
    return raids.map(raid => {
      const bosses = state.bosses.filter(b => b.raid_id === raid.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0));
      let raidCount = 0;
      const bossHtml = bosses.map(boss => {
        const items = state.loot.filter(l => l.boss_id === boss.id && matchItem(l));
        if (!items.length) return '';
        raidCount += items.length;
        return bossBlockHtml('boss:' + boss.id, `${boss.boss_order}号 · ${esc(boss.name)}`, items);
      }).join('');
      if (!bossHtml) return '';
      const rid = 'raid:' + raid.id;
      const collapsed = getCollapsed().has(rid);
      return `<div class="dp-raid${collapsed ? ' collapsed' : ''}">
        <div class="dp-raid-name" data-collapse="${esc(rid)}">${CARET_BTN}${esc(raid.name)}${raid.type === 'lair' ? '<span class="dp-badge dp-badge-lair">巢穴</span>' : ''}<span class="dp-count">${raidCount}</span></div>
        <div class="dp-raid-body">${bossHtml}</div>
      </div>`;
    }).join('') || emptyText(hasLootFilter() ? '没有符合筛选条件的团本装备' : '该赛季团本数据维护中');
  }

  // ---- 大秘境掉落池（区块头在 render()，此处仅内容体；副本级折叠两种视图均生效） ----
  function renderDungeons() {
    const dungeons = state.dungeons.filter(d => d.season_id === state.seasonId)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    if (!dungeons.length) return emptyText('该赛季大秘境数据维护中');

    const body = dungeons.map(d => {
      const all = state.dungeonLoot.filter(l => l.instance_id === d.id && matchItem(l)); // WP3：RPC 行 instance_id = dungeon_id
      if (!all.length) return '';
      const did = 'dungeon:' + d.id;
      const collapsed = getCollapsed().has(did);
      const head = `<div class="dp-raid-name" data-collapse="${esc(did)}">${CARET_BTN}${esc(d.name)}${d.is_new ? '<span class="dp-badge dp-badge-new">新本</span>' : ''}<span class="dp-count">${all.length}</span></div>`;
      let inner;
      if (state.dungeonView === 'pool') {
        inner = `<div class="dp-items">${sortLoot(all).map(itemCard).join('')}</div>`;
      } else {
        // 按 BOSS：BOSS 分组 + 未归属条目归「整体池」组
        const bosses = state.bosses.filter(b => b.dungeon_id === d.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0));
        const groups = bosses.map(boss => {
          const items = all.filter(l => l.boss_id === boss.id);
          if (!items.length) return '';
          return bossBlockHtml('boss:' + boss.id, `${boss.boss_order}号 · ${esc(boss.name)}`, items);
        });
        const poolItems = all.filter(l => !l.boss_id);
        if (poolItems.length) {
          groups.push(bossBlockHtml('pool:' + d.id, '整体池', poolItems));
        }
        inner = groups.join('');
      }
      return `<div class="dp-raid${collapsed ? ' collapsed' : ''}">${head}<div class="dp-raid-body">${inner}</div></div>`;
    }).join('') || emptyText(hasLootFilter() ? '没有符合筛选条件的大秘境装备' : '该赛季大秘境数据维护中');

    return body;
  }

  // ---- 套装一览（赛季 × 职业 × 专精，职业色点缀） ----
  // 修正项①：先按职业（game_classes.class_key）再按专精（game_specs.spec_key）排序，同职业连续
  // 修正项②：职业 / 职责（由专精推导）/ 专精 三维筛选
  const ROLE_LABELS = { TANK: '坦克', HEALER: '治疗', DAMAGE: '输出' };
  // REQ-148（任务书 #64）：套装「共X件」明细——当前数据口径 = 该职业护甲族的套装兑换物（代币）行，
  // 部位由兑换物 effect 文本（「制造一件…套装头盔/护肩/胸甲/护手/护腿」）解析；职业→护甲→族词表 =
  // js/lootTaxonomy.js CLASS_ARMOR / ARMOR_TOKEN_FAMILY（单一真源）。真实套装件名待 REQ-089 展开落地后
  // 切换数据源（规则表送审中，禁止编造件名）。赛季归属链路：兑换物 boss_id → game_bosses → raid_id →
  // game_raids.season_id，与套装卡 season_id 对齐；赛季无对应族代币（如 S1 仅珍玩）→ 返回空，卡面不渲染标识。
  function tierTokenPieces(t, cls) {
    if (!window.LootTaxonomy) return [];
    const armor = LootTaxonomy.CLASS_ARMOR[(cls && cls.name_zh) || ''];
    const fam = armor && LootTaxonomy.ARMOR_TOKEN_FAMILY[armor];
    if (!fam) return [];
    const out = [];
    state.loot.filter(l => l.slot === '套装兑换物' && (l.item_name || '').startsWith(fam)).forEach(l => {
      const boss = state.bosses.find(b => b.id === l.boss_id);
      const raid = boss && state.raids.find(r => r.id === boss.raid_id);
      if (!raid || raid.season_id !== t.season_id) return;
      const match = LootTaxonomy.tierTokenMatch(l);
      if (!match) return;
      out.push({ slot: match.slot, name: l.item_name });
    });
    const order = LootTaxonomy.SLOT_OPTIONS;
    return out.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
  }

  function renderTierSets() {
    const classRank = new Map([...state.classes].sort((a, b) => (a.class_key || 0) - (b.class_key || 0)).map((c, i) => [c.id, i]));
    const specRank = new Map(state.specs.map(s => [s.id, s.spec_key != null ? s.spec_key : 999]));
    let sets = state.tierSets.filter(t => t.season_id === state.seasonId);
    if (state.tierClassId) sets = sets.filter(t => t.class_id === state.tierClassId);
    if (state.tierSpecId) sets = sets.filter(t => t.spec_id === state.tierSpecId);
    if (state.tierRole) sets = sets.filter(t => {
      const sp = state.specs.find(s => s.id === t.spec_id);
      return sp && sp.role === state.tierRole;
    });
    sets = [...sets].sort((a, b) => {
      const ca = classRank.has(a.class_id) ? classRank.get(a.class_id) : 999;
      const cb = classRank.has(b.class_id) ? classRank.get(b.class_id) : 999;
      if (ca !== cb) return ca - cb;
      const sa = specRank.has(a.spec_id) ? specRank.get(a.spec_id) : 999;
      const sb = specRank.has(b.spec_id) ? specRank.get(b.spec_id) : 999;
      return sa - sb;
    });
    const tierFiltered = !!(state.tierClassId || state.tierRole || state.tierSpecId);
    if (!sets.length) return emptyText(tierFiltered ? '没有符合筛选条件的套装' : '该赛季套装数据维护中');
    const classOf = t => state.classes.find(c => c.id === t.class_id) || {};
    const rows = sets.map(t => {
      const cls = classOf(t);
      const spec = state.specs.find(s => s.id === t.spec_id);
      const color = (window.IconMap && IconMap.classColor(cls.name_zh)) || cls.color || '#8b949e';
      const icon = (window.IconMap && IconMap.classIcon(cls.name_zh)) || cls.icon || '';
      // REQ-148（任务书 #64）：「共X件」标识 + 点击展开兑换物明细（部位·名称，按部位排序）。
      // 展开态记忆复用 dp23:collapsed 折叠集——注意语义按前缀分化：区块/副本/BOSS 级「在集合=折叠」，
      // tier: 前缀「在集合=展开」（默认收起），toggleCollapse 为纯翻面通用件，两侧解释各自承担。
      const pieces = tierTokenPieces(t, cls);
      const tid = 'tier:' + t.id;
      const expanded = getCollapsed().has(tid);
      return `<div class="dp-tier" style="--cc:${esc(color)}">
        <div class="dp-tier-head">
          ${icon ? `<img class="dp-tier-icon" src="${esc(icon)}" alt="" onerror="this.style.display='none'">` : ''}
          <span class="dp-tier-class">${esc(cls.name_zh || '')}${spec ? ' · ' + esc(spec.name_zh) : ''}</span>
          <span class="dp-tier-name">${esc(t.set_name)}</span>
          ${pieces.length ? `<button type="button" class="dp-tier-count${expanded ? ' open' : ''}" data-collapse="${esc(tid)}" aria-expanded="${expanded}">${CARET_BTN}共${pieces.length}件</button>` : ''}
        </div>
        ${t.bonus_2 ? `<div class="dp-tier-bonus"><span class="dp-tag">2 件</span><span class="dp-tier-bonus-text">${esc(t.bonus_2)}</span></div>` : ''}
        ${t.bonus_4 ? `<div class="dp-tier-bonus"><span class="dp-tag">4 件</span><span class="dp-tier-bonus-text">${esc(t.bonus_4)}</span></div>` : ''}
        ${pieces.length && expanded ? `<div class="dp-tier-pieces">${pieces.map(p =>
          `<div class="dp-tier-piece"><span class="dp-tag">${esc(p.slot)}</span><span class="dp-tier-piece-name">${esc(p.name)}</span></div>`).join('')}</div>` : ''}
      </div>`;
    }).join('');
    return rows || emptyText(tierFiltered ? '没有符合筛选条件的套装' : '该赛季套装数据维护中');
  }

  // 套装三维筛选条（渲染后重绑；专精选项随职业联动）
  function bindTierFilters() {
    const clsSel = $('dpTierClass'), roleSel = $('dpTierRole'), specSel = $('dpTierSpec');
    if (!clsSel) return;
    const clsSorted = [...state.classes].sort((a, b) => (a.class_key || 0) - (b.class_key || 0));
    clsSel.innerHTML = '<option value="">全部职业</option>' + clsSorted.map(c => `<option value="${c.id}">${esc(c.name_zh)}</option>`).join('');
    clsSel.value = state.tierClassId;
    const specPool = state.tierClassId ? state.specs.filter(s => s.class_id === state.tierClassId) : state.specs;
    if (state.tierSpecId && !specPool.some(s => s.id === state.tierSpecId)) state.tierSpecId = '';
    const specSorted = [...specPool].sort((a, b) => (a.spec_key || 0) - (b.spec_key || 0));
    specSel.innerHTML = '<option value="">全部专精</option>' + specSorted.map(s => `<option value="${s.id}">${esc(s.name_zh)}</option>`).join('');
    specSel.value = state.tierSpecId;
    roleSel.innerHTML = '<option value="">全部职责</option>' + Object.entries(ROLE_LABELS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    roleSel.value = state.tierRole;
    clsSel.onchange = e => { state.tierClassId = e.target.value; render(); };
    roleSel.onchange = e => { state.tierRole = e.target.value; render(); };
    specSel.onchange = e => { state.tierSpecId = e.target.value; render(); };
  }

  // WP6 F3：平铺态命中集——排序保持数据自然序（团本→秘境→BOSS 内序，与浏览态分组内序一致），不发明新排序
  function flatOrderedItems() {
    const out = [];
    state.raids.filter(r => r.season_id === state.seasonId && r.type !== 'world')
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .forEach(raid => {
        state.bosses.filter(b => b.raid_id === raid.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0))
          .forEach(boss => out.push(...sortLoot(state.loot.filter(l => l.boss_id === boss.id && matchItem(l)))));
      });
    state.dungeons.filter(d => d.season_id === state.seasonId)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .forEach(d => {
        const all = state.dungeonLoot.filter(l => l.instance_id === d.id && matchItem(l));
        state.bosses.filter(b => b.dungeon_id === d.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0))
          .forEach(boss => out.push(...sortLoot(all.filter(l => l.boss_id === boss.id))));
        out.push(...sortLoot(all.filter(l => !l.boss_id))); // 整体池（与浏览态 boss 视图内序一致）
      });
    return out;
  }

  // REQ-151（任务书 #62 §6）：筛选平铺态按「实例 → BOSS」两级分组——复用浏览态 dp-raid/dp-boss 结构与
  // 折叠记忆（collapse id 同源：boss:/raid:/dungeon:/pool:），空组不渲染；遍历顺序与 flatOrderedItems
  // 完全一致（团本→秘境→BOSS 内序），命中计数口径不变。与「按 BOSS 三级浏览」并存：浏览态不变，
  // 筛选态由平铺堆叠改为同构分组（最小侵入：零新组件零新类名，分组头/折叠/计数全复用）。
  function flatGroupHtml() {
    const parts = [];
    state.raids.filter(r => r.season_id === state.seasonId && r.type !== 'world')
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .forEach(raid => {
        let raidCount = 0;
        const bossHtml = state.bosses.filter(b => b.raid_id === raid.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0))
          .map(boss => {
            const items = state.loot.filter(l => l.boss_id === boss.id && matchItem(l));
            if (!items.length) return '';
            raidCount += items.length;
            return bossBlockHtml('boss:' + boss.id, `${boss.boss_order}号 · ${esc(boss.name)}`, items);
          }).join('');
        if (!bossHtml) return;
        const rid = 'raid:' + raid.id;
        parts.push(`<div class="dp-raid${getCollapsed().has(rid) ? ' collapsed' : ''}">
          <div class="dp-raid-name" data-collapse="${esc(rid)}">${CARET_BTN}${esc(raid.name)}${raid.type === 'lair' ? '<span class="dp-badge dp-badge-lair">巢穴</span>' : ''}<span class="dp-count">${raidCount}</span></div>
          <div class="dp-raid-body">${bossHtml}</div>
        </div>`);
      });
    state.dungeons.filter(d => d.season_id === state.seasonId)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .forEach(d => {
        const all = state.dungeonLoot.filter(l => l.instance_id === d.id && matchItem(l));
        if (!all.length) return;
        const groups = state.bosses.filter(b => b.dungeon_id === d.id).sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0))
          .map(boss => {
            const items = all.filter(l => l.boss_id === boss.id);
            if (!items.length) return '';
            return bossBlockHtml('boss:' + boss.id, `${boss.boss_order}号 · ${esc(boss.name)}`, items);
          });
        const poolItems = all.filter(l => !l.boss_id);
        if (poolItems.length) groups.push(bossBlockHtml('pool:' + d.id, '整体池', poolItems));
        const did = 'dungeon:' + d.id;
        parts.push(`<div class="dp-raid${getCollapsed().has(did) ? ' collapsed' : ''}">
          <div class="dp-raid-name" data-collapse="${esc(did)}">${CARET_BTN}${esc(d.name)}${d.is_new ? '<span class="dp-badge dp-badge-new">新本</span>' : ''}<span class="dp-count">${all.length}</span></div>
          <div class="dp-raid-body">${groups.join('')}</div>
        </div>`);
      });
    return parts.join('');
  }

  // Browse selection is local to this view and independent of catalog filters.
  let bossBrowserOpen = true;
  let browseInstance = '';
  let browseBoss = '';

  function bossBrowserHtml() {
    const items = seasonLoot().filter(matchItem);
    const instances = [...state.raids, ...state.dungeons]
      .filter(instance => instance.season_id === state.seasonId &&
        items.some(item => item.instance_id === instance.id));
    if (!instances.length) return emptyText('该赛季掉落数据维护中');
    const instance = instances.find(row => row.id === browseInstance) || instances[0];
    browseInstance = instance.id;
    const pool = items.filter(item => item.instance_id === instance.id);
    const bosses = state.bosses.filter(boss => pool.some(item => item.boss_id === boss.id))
      .sort((a, b) => (a.boss_order || 0) - (b.boss_order || 0));
    if (pool.some(item => !item.boss_id)) bosses.push({ id: '', name: '整体池' });
    const boss = bosses.find(row => row.id === browseBoss) || bosses[0];
    if (!boss) return emptyText('该副本首领数据维护中');
    browseBoss = boss.id;
    const drops = pool.filter(item => (item.boss_id || '') === browseBoss);
    return `<div class="dp-browse-layout">
      <aside class="dp-browse-nav">
        <label for="dpBrowseInstance">选择副本</label>
        <select id="dpBrowseInstance" class="form-select">${instances.map(row =>
          `<option value="${esc(row.id)}"${row.id === browseInstance ? ' selected' : ''}>${esc(row.name)}</option>`).join('')}</select>
        <div class="dp-browse-bosses" role="group" aria-label="选择首领">${bosses.map(row =>
          `<button type="button" class="dp-browse-boss" data-browse-boss="${esc(row.id)}" aria-pressed="${row.id === browseBoss}">${esc(row.name)}</button>`).join('')}</div>
      </aside>
      <section class="dp-browse-drops" aria-label="首领掉落">
        <h3>${esc(boss.name)} <span class="dp-count" aria-live="polite">${drops.length} 件</span></h3>
        <div class="dp-items">${sortLoot(drops).map(itemCard).join('')}</div>
      </section>
    </div>`;
  }

  function render(enterAnim) {
    if (explorer) return explorer.renderSets();
    // 一级区块级折叠（团本/大秘境两大区块，默认展开，sessionStorage 记忆）
    const collapsed = getCollapsed();
    const flat = isFlatMode(); // WP6 F3：内容类筛选任一激活 → 全局平铺（无池标题无分组）
    const secHead = (id, title, extra) => `<div class="dp-section-head dp-section-collapser${collapsed.has(id) ? ' collapsed' : ''}" data-collapse="${id}">
      <div class="dp-section-title">${CARET_BTN}${title}</div>${extra || ''}</div>`;
    // REQ-085（任务书 #23-补丁6）：套装一览升级同构折叠头（sec:tiers，区块级，记忆同补丁4 口径）；
    // 三维筛选留在头内常驻，折叠时筛选状态保留、展开结果不变（平铺/浏览双态均常驻）
    const tiersBody = collapsed.has('sec:tiers') ? '' : `<div class="dp-tiers">${renderTierSets()}</div>`;
    const tierFiltersHtml = `<div class="dp-tier-filters">
            <select id="dpTierClass" class="form-select"></select>
            <select id="dpTierRole" class="form-select"></select>
            <select id="dpTierSpec" class="form-select"></select>
          </div>`;
    const tiersSection = `<section class="dp-section">
        ${secHead('sec:tiers', '套装一览', tierFiltersHtml)}
        ${tiersBody}
      </section>`;
    // 任务书 #43（REQ-098）：命中计数恒显——浏览态「共 N 件」/ 筛选态「命中 X 件 · N 项生效」（两态同行首行内）
    const flatHead = $('dpFlatHead');
    if (flat) {
      // 平铺态：命中卡片按「实例 → BOSS」两级分组铺满（REQ-151，任务书 #62 §6）；0 命中空态 + 重置引导；
      // 来源（含实例级）退化为纯过滤（matchItem 已收口，不触发折叠/分组）
      const items = flatOrderedItems();
      flatHead.innerHTML = `命中 <span class="dp-count">${items.length}</span> 件 · ${activeFilterCount()} 项生效`;
      main.innerHTML = `<section class="dp-section">
        ${items.length
          ? flatGroupHtml()
          : `<div class="dp-empty">无符合条件装备<div class="dp-empty-actions"><button type="button" class="btn btn-secondary" id="dpEmptyReset">重置筛选</button></div></div>`}
      </section>` + tiersSection;
      const emptyReset = $('dpEmptyReset');
      if (emptyReset) emptyReset.onclick = () => { resetFilters(); render(true); };
    } else {
      flatHead.innerHTML = `共 <span class="dp-count">${seasonLoot().length}</span> 件`;
      // 浏览态：双池堆叠 + 实例/BOSS 分组 + R6 来源联动折叠（F2 实例级经 matchItem 收口，
      // 未选中实例的分组零命中自然不渲染 = 本池只剩该实例分组）
      const showRaids = state.source !== 'dungeon';
      const showDungeons = state.source !== 'raid';
      const raidsBody = collapsed.has('sec:raids') ? '' : renderRaids();
      const mplusToggle = `<div class="dp-view-toggle">
          <button class="dp-toggle${state.dungeonView === 'boss' ? ' active' : ''}" data-view="boss">按 BOSS</button>
          <button class="dp-toggle${state.dungeonView === 'pool' ? ' active' : ''}" data-view="pool">整体池</button>
        </div>`;
      const mplusBody = collapsed.has('sec:dungeons') ? '' : renderDungeons();
      const browseHeader = `<div class="dp-browse-banner">
        <span>浏览方式</span>
        <button type="button" id="dpBrowseToggle" class="btn btn-secondary" aria-pressed="${bossBrowserOpen}">${bossBrowserOpen ? '返回分组列表' : '按首领浏览'}</button>
      </div>`;
      main.innerHTML = browseHeader + (bossBrowserOpen ? bossBrowserHtml() : `
        ${showRaids ? `<section class="dp-section">
          ${secHead('sec:raids', '团本掉落池')}
          ${raidsBody}
        </section>` : ''}
        ${showDungeons ? `<section class="dp-section">
          ${secHead('sec:dungeons', '大秘境掉落池', mplusToggle)}
          ${mplusBody}
        </section>` : ''}`) + tiersSection;
    }
    const browseToggle = $('dpBrowseToggle');
    if (browseToggle) browseToggle.onclick = () => {
      bossBrowserOpen = !bossBrowserOpen;
      render();
      $('dpBrowseToggle').focus();
    };
    const browseSelect = $('dpBrowseInstance');
    if (browseSelect) browseSelect.onchange = () => {
      browseInstance = browseSelect.value;
      browseBoss = '';
      render();
      $('dpBrowseInstance').focus();
    };
    main.querySelectorAll('[data-browse-boss]').forEach(button => {
      button.onclick = () => {
        browseBoss = button.dataset.browseBoss;
        render();
        main.querySelector('[data-browse-boss][aria-pressed="true"]')?.focus();
      };
    });
    // 大秘境视图切换（事件委托，渲染后重绑）
    main.querySelectorAll('.dp-toggle').forEach(btn => {
      btn.onclick = () => { state.dungeonView = btn.dataset.view; render(); };
    });
    // 折叠（区块/副本/BOSS 三级，事件委托；视图切换按钮与套装三维筛选下拉不触发折叠）
    main.querySelectorAll('[data-collapse]').forEach(el => {
      el.onclick = ev => { if (ev.target.closest('.dp-toggle') || ev.target.closest('.dp-tier-filters')) return; toggleCollapse(el.dataset.collapse); };
    });
    bindTierFilters();
    // P1（WP6 补丁）：特效行溢出实测——预览恒为全文、CSS line-clamp 视觉截断；溢出卡标 has-effect
    // + 预设折叠态 minHeight（hover 整卡生长不塌网格）；未溢出卡无 hover（R7）
    measureEffectCards();
    // P4（WP6 补丁）：筛选联动置灰——未选 chip 在其他组条件+搜索下 0 命中即置灰不可点（已选恒不置灰）
    refreshChipAvailability();
    // 任务书 #28 WP2（筛选规范 v2.0 §7）：筛选动作触发的重渲染给卡片入场 fade（0.2s ease-out，
    // 仅 opacity/transform，reduced-motion 由 CSS 降级）；视图切换/折叠/套装筛选走默认 render() 无入场动画
    if (enterAnim) main.querySelectorAll('.dp-item').forEach(c => c.classList.add('dp-enter'));
  }

  // WP5：双宿主挂载入口——公开壳（data.html，body.data-public-body）自动挂 document 立即启动；
  // 登录壳 tab（index.html #page-lootdrop）由 app.js 首次切入时 mount(容器) 懒启动（每文档仅一次，幂等）；
  // activate() 供 tab 再次切入时：①有脏标记（数据中心写成功置 window.__dpLootDirty，任务书 #39 REQ-113）
  // → 重拉数据并重渲染（筛选态守恒；失败保留旧数据+toast，标记留待下次重试，不白屏）；②无脏标记 → 只重测
  // 特效溢出（隐藏期间 resize 被可见性守卫跳过，归来校正），零额外请求。
  // 公开壳无编辑入口、整页刷新即 boot，不在脏标记链路内。
  let started = false;
  let reloading = false; // 重拉防重入（进行中的 activate 不再叠加请求）
  window.DPLootDrop = {
    // REQ-196: allocation details reuse the public card without mounting its page or filters.
    renderItemCard,
    mount(el) {
      if (started) return;
      started = true;
      root = el || document;
      boot();
    },
    activate() {
      if (!started || !main || !main.getClientRects().length) return;
      explorer?.activate();
      if (window.__dpLootDirty) {
        if (reloading) return;
        reloading = true;
        reloadData()
          .then(() => { window.__dpLootDirty = false; })
          .catch(e => {
            console.warn('[diag] DPLootDrop 脏标记重拉失败，保留旧数据:', e && e.message);
            if (typeof showToast === 'function') showToast('副本掉落数据刷新失败，已保留原数据', 'warning'); // 公开壳无 showToast，天然跳过
          })
          .finally(() => { reloading = false; });
        return;
      }
      if (!explorer) measureEffectCards();
    },
    leave() { explorer?.leave(); },
  };
  if (document.body.classList.contains('data-public-body')) window.DPLootDrop.mount(document);
})();
