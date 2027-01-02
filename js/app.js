// ==================== 数据管理 ====================
const STORAGE_KEY = 'wow_raid_attendance_data';

// 每次正式发版按发布标签新增一组，保留旧组供历史公告引用。
const releaseNov27 = { version: 'v3.2.0', date: '2026-11-27' };
const releaseNov28 = { version: 'v3.3.0', date: '2026-11-28' };
const releaseNov30 = { version: 'v3.4.0', date: '2026-11-30' };
const releaseFeedback3 = { version: 'v3.4.1', date: '2026-11-30' };
const releaseRoster = { version: 'v3.4.2', date: '2026-11-30' };
const releaseStages = { version: 'v3.5.0', date: '2026-12-01' };
const releaseFonts = { version: 'v3.5.1', date: '2026-12-01' };
const releaseSearchIntro = { version: 'v3.5.2', date: '2026-12-01' };
const releaseFontSlots = { version: 'v3.5.3', date: '2026-12-02' };
const releaseFontPreview = { version: 'v3.5.4', date: '2026-12-03' };
const releaseTraffic = { version: 'v3.5.5', date: '2026-12-03' };
const releaseResources = { version: 'v3.5.6', date: '2026-12-03' };
const releaseItemIcons = { version: 'v3.5.7', date: '2026-12-03' };
const releaseResourceAdmin = { version: 'v3.5.8', date: '2026-12-04' };
const releaseTrial = { version: 'v3.6.0', date: '2026-12-04' };
const releaseRosterInspect = { version: 'v3.6.1', date: '2026-12-04' };
const releaseMistJourney = { version: 'v3.7.0', date: '2026-12-05' };
const releasePortal = { version: 'v3.8.0', date: '2026-12-05' };
const releasePortalPatch = { version: 'v3.8.1', date: '2026-12-06' };
const releasePtrAndLibrary = { version: 'v3.8.2', date: '2026-12-06' };
const releaseHomeLanding = { version: 'v3.8.3', date: '2026-12-06' };
const releaseNewsCoverage = { version: 'v3.8.4', date: '2026-12-06' };
const releaseBannerMetrics = { version: 'v3.8.5', date: '2026-12-06' };
const releaseHousingReview = { version: 'v3.8.6', date: '2026-12-13' };
const releaseNotificationFix = { version: 'v3.8.7', date: '2026-12-13' };
const releaseRaidReview = { version: 'v3.9.0', date: '2026-12-14' };
const releaseRaidPause = { version: 'v3.9.1', date: '2026-12-14' };
const releaseCardOrder = { version: 'v3.9.2', date: '2026-12-14' };
const releaseReviewRounds = { version: 'v3.9.3', date: '2026-12-15' };
const releaseTradingPost = { version: 'v3.10.0', date: '2026-12-15' };
const releaseTradingFix = { version: 'v3.10.1', date: '2026-12-15' };
const releaseShopHeading = { version: 'v3.10.2', date: '2026-12-15' };
const releaseShopArchive = { version: 'v3.10.3', date: '2026-12-16' };
const releaseTokenMarkets = { version: 'v3.11.0', date: '2026-12-18' };
const releaseCollection = { version: 'v3.12.0', date: '2026-12-19' };
const releaseDec19Fixes = { version: 'v3.12.1', date: '2026-12-19' };
const releaseLootReview = { version: 'v3.12.2', date: '2026-12-19' };
const releaseBlueRecovery = { version: 'v3.12.3', date: '2026-12-20' };
const releaseLootUpgrades = { version: 'v3.14.0', date: '2026-12-20' };
const releaseHomeCards = { version: 'v3.14.1', date: '2026-12-20' };
const releaseGallery = { version: 'v3.14.2', date: '2026-12-20' };
const releaseGalleryLight = { version: 'v3.14.3', date: '2026-12-20' };
const releaseHomeLayout = { version: 'v3.15.0', date: '2026-12-21' };
const releaseClassTerms = { version:'v3.17.0', date:'2026-12-22' };
const releaseGuides = { version:'v3.16.0', date:'2026-12-21' };
const releaseSpellCosts = {version:'v3.17.1',date:'2026-12-22'};
const releaseArticleShare = {version:'v3.18.0',date:'2026-12-25'};
const releaseNine = {version:'v3.19.0',date:'2026-12-25'};
const releaseLooksNine = {version:'v3.19.1',date:'2026-12-27'};
const releaseLooksCheck = {version:'v3.19.2',date:'2026-12-27'};
const releaseUpdates = {version:'v3.20.0',date:'2026-12-27'};
const releaseCatalogFix = {version:'v3.20.1',date:'2026-12-28'};
const releaseDecorMotion = {version:'v3.20.5',date:'2026-12-28'};
const releaseUpdateArt = {version:'v3.20.7',date:'2026-12-28'};
const releaseUrgent = {version:'v3.20.8',date:'2026-12-29'};

let appData = {
  members: [],
  activities: [],
  loots: [],
  wishlist: [],
  lootDrops: [] // 任务书 #75-Day2：拾取记录（loot_drops，懒加载，不落 localStorage 缓存——流水量体不适合缓存）
};

// 暴露 appData 到 window 供 cloud.js 使用
window.appData = appData;

let editingMemberId = null;
let editingActivityId = null;
let currentActivityId = null;
let reportRange = 7;
let calendarDate = new Date();
// REQ-011：考勤默认列表视图，日历为用户自选；记住用户上次选择
// BUG-023：视图偏好按「账号+公会」记忆。根因：旧 key 'wow_raid_attendance_view' 无用户/公会维度，
// 同浏览器所有账号、所有公会共用一份，切换后互相覆盖。
// 本文件顶部执行时还没有用户/公会上下文，故用时惰性计算 key；切公会后渲染链路自然读到新 key，无需额外钩子。
// 旧 key 不迁移，自然废弃。
function getAttendanceViewStorageKey() {
  const user = window.CloudSync && window.CloudSync.getCachedUser && window.CloudSync.getCachedUser();
  const guild = window.CloudSync && window.CloudSync.getCurrentGuild && window.CloudSync.getCurrentGuild();
  return `attendanceView:${(user && user.id) || 'anonymous'}:${(guild && guild.id) || 'noguild'}`;
}
function getAttendanceView() {
  return localStorage.getItem(getAttendanceViewStorageKey()) === 'calendar' ? 'calendar' : 'list';
}

// 职业映射
const classMap = {
  '战士': 'warrior', '法师': 'mage', '牧师': 'priest', '盗贼': 'rogue',
  '猎人': 'hunter', '圣骑士': 'paladin', '萨满': 'shaman', '德鲁伊': 'druid',
  '术士': 'warlock', '武僧': 'monk', '恶魔猎手': 'dh', '死亡骑士': 'dk',
  '唤魔师': 'evoker'
};

// REQ-023：英文类名（游戏宏输出）→ 中文职业映射
const wowClassEnToCn = {
  'WARRIOR': '战士', 'PALADIN': '圣骑士', 'HUNTER': '猎人', 'ROGUE': '盗贼',
  'PRIEST': '牧师', 'DEATHKNIGHT': '死亡骑士', 'SHAMAN': '萨满', 'MAGE': '法师',
  'WARLOCK': '术士', 'MONK': '武僧', 'DRUID': '德鲁伊', 'DEMONHUNTER': '恶魔猎手',
  'EVOKER': '唤魔师'
};

// REQ-023：解析单行名单为 {name, cls, server}，无法识别返回 null。
// 支持：宏输出（名字-服务器,英文类名）、名字,职业、名字-职业、名字 职业、纯名字（cls 为空）
// REQ-095（任务书 #45）：宏格式与「名字-服务器」形态拆出 server（此前宏格式丢弃、无职业形态整行并入 name）
function parseMemberRosterLine(line) {
  const raw = (line || '').trim();
  if (!raw) return null;
  // 任务书 #9：剥离聊天复制带来的时间戳前缀（[12:34] / [12:34:56] / 12:34 / 12:34:56，前后可带空格）
  const text = raw.replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*/, '').trim();
  if (!text) return null;
  const isCnClass = s => Object.prototype.hasOwnProperty.call(classMap, s);
  const isEnClass = s => Object.prototype.hasOwnProperty.call(wowClassEnToCn, (s || '').toUpperCase());

  // ① 逗号格式：末段是职业（英文类名或中文职业）
  if (text.indexOf(',') !== -1 || text.indexOf('，') !== -1) {
    const parts = text.split(/[,，]/).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    const last = parts[parts.length - 1];
    let name = parts.slice(0, -1).join(',');
    if (isEnClass(last)) {
      // 宏格式：名字-服务器，拆出 server（REQ-095，不再丢弃）
      let server = '';
      if (name.indexOf('-') !== -1) {
        const sIdx = name.lastIndexOf('-');
        server = name.slice(sIdx + 1).trim();
        name = name.slice(0, sIdx).trim();
      }
      return name ? { name, cls: wowClassEnToCn[last.toUpperCase()], server } : null;
    }
    if (isCnClass(last)) return name ? { name, cls: last } : null;
    return null;
  }

  // ② 无逗号含 '-' 且末段是中文职业：名字-职业
  if (text.indexOf('-') !== -1) {
    const idx = text.lastIndexOf('-');
    const tail = text.slice(idx + 1).trim();
    if (isCnClass(tail)) {
      const name = text.slice(0, idx).trim();
      return name ? { name, cls: tail } : null;
    }
    // ③ '-' 后非职业（如 名字-服务器）：拆出 name+server（REQ-095，不再整行并入 name）；
    // 名字段为空（如 "-白银之手"）则整行按纯名字保留，预览页人工修正
    const nm = text.slice(0, idx).trim();
    return nm ? { name: nm, cls: '', server: tail } : { name: text, cls: '' };
  }

  // ④ 空白分隔（含全角空格）：尾段是中文职业 → 名字 职业
  const m = text.match(/^(.+?)[\s　]+([^\s　]+)$/);
  if (m && isCnClass(m[2])) return { name: m[1].trim(), cls: m[2] };

  // ⑤ 纯名字
  return { name: text, cls: '' };
}

// BUG-037（任务书 #12 补丁4）：兼容历史英文状态 'inactive'
function isDepartedStatus(s) { return s === '离队' || s === 'inactive'; }

// REQ-095（任务书 #45）：同名匹配统一口径（导入查重/WCL 对照/撞离队查找共用，替代旧
// isDupMemberName(WithServer)/findDepartedByName(WithServer) 的"名字-服务器"前缀形态匹配）。
// 候选集合先按 name 精确过滤：恰好 1 个候选 → 视为匹配（宽松，兼容存量成员 server 全空 +
// WCL/导入带服务器的常态）；≥2 个同名候选 → 必须 (name, server) 精确相等才匹配，否则不匹配
// （走未匹配/添加为成员流）。名字与 server 均先 trim 再比对（与 DB 唯一键 COALESCE(server,'') 口径对齐）。
function matchMemberByNameServer(members, name, server) {
  const n = (name || '').trim();
  const s = (server || '').trim();
  if (!n) return null;
  const sameName = (members || []).filter(m => (m.name || '').trim() === n);
  if (sameName.length === 1) return sameName[0];
  if (sameName.length > 1) return sameName.find(m => (m.server || '').trim() === s) || null;
  return null;
}

// REQ-002（软删除）：撞「已离队」成员查找——与 matchMemberByNameServer 同口径（候选=离队成员）。
// 撞活跃成员判重；撞离队成员不判重、走恢复链路（恢复优先于新建）。
function findDepartedByNameServer(name, server) {
  return matchMemberByNameServer(appData.members.filter(m => isDepartedStatus(m.status)), name, server);
}

// REQ-095（任务书 #45）：同名消歧显示——活跃成员中存在同名（同名键 = name 相同，不限 server）
// 的其他成员时返回「名字（服务器）」；server 空或无同名并存时返回裸名。纯展示层纯函数，不改数据。
function memberDisplayName(m) {
  if (!m) return '';
  const name = m.name || '';
  const server = (m.server || '').trim();
  if (!server) return name;
  const hasNameClash = (appData.members || []).some(x =>
    x.id !== m.id && !isDepartedStatus(x.status) && (x.name || '') === name);
  return hasNameClash ? `${name}（${server}）` : name;
}

// 职业-专精映射
const classSpecMap = {
  '战士': ['防护', '武器', '狂怒'],
  '盗贼': ['刺杀', '狂徒', '敏锐'],
  '圣骑士': ['防护', '神圣', '惩戒'],
  '法师': ['冰霜', '火焰', '奥术'],
  '术士': ['恶魔学识', '毁灭', '痛苦'],
  '猎人': ['野兽控制', '射击', '生存'],
  '恶魔猎手': ['复仇', '浩劫', '噬灭'],
  '死亡骑士': ['鲜血', '冰霜', '邪恶'],
  '萨满': ['恢复', '增强', '元素'],
  '德鲁伊': ['守护', '野性', '平衡', '恢复'],
  '唤魔师': ['湮灭', '恩护', '增辉'],
  '武僧': ['酒仙', '踏风', '织雾'],
  '牧师': ['戒律', '神圣', '暗影']
};

// 职责-类型映射
const roleTypeMap = {
  '坦克': 'tank',
  '治疗': 'healer',
  '输出': 'dps'
};

// 任务书 #13 §6：职业/职责本地 SVG 图标（assets/icons，单色职业色，16 枚）。
// 图标+文字并用，不替换文字；加载失败（如图标缺失）自动隐藏不影响布局。
function classIconHtml(cnClass) {
  // 任务书 #22 WP2：优先官方 PNG（js/iconMap.js 集中映射），映射缺失回退旧 SVG；加载失败隐藏图标保留文字（不裂图）
  const png = window.IconMap && window.IconMap.classIcon(cnClass);
  const key = classMap[cnClass];
  const src = png || (key ? `assets/icons/${key}.svg` : '');
  if (!src) return '';
  return `<img class="class-icon" src="${src}" alt="" onerror="this.style.display='none'">`;
}
function roleIconHtml(cnRole) {
  const png = window.IconMap && window.IconMap.roleIcon(cnRole);
  const key = roleTypeMap[cnRole];
  const src = png || (key ? `assets/icons/${key}.svg` : '');
  if (!src) return '';
  return `<img class="class-icon" src="${src}" alt="" onerror="this.style.display='none'">`;
}
// 任务书 #22 WP2：专精图标（无图返回空串，文字常驻即回退；不出现裂图）
function specIconHtml(cnClass, cnSpec) {
  const src = window.IconMap && window.IconMap.specIcon(cnClass, cnSpec);
  if (!src) return '';
  return `<img class="class-icon" src="${src}" alt="" onerror="this.style.display='none'">`;
}
// 任务书 #22 WP2：职业徽标换装——图标+文字+职业色点缀（底色/描边，非整片色块）；
// IconMap 未加载时回退旧 class-bg 色块徽标
// 任务书 #22-补丁：wowChipHtml 上升为全站统一职业色 tag 渲染组件
// （成员管理职业列/专精列、心愿单、装备分配共用，禁止各写一份；色值一律取 IconMap 官方色）
function wowChipHtml(color, iconHtml, text, extraClass) {
  if (!color) return `<span>${text}</span>`;
  return `<span class="wow-class-chip${extraClass ? ' ' + extraClass : ''}" style="--cc:${color}">${iconHtml || ''}${text}</span>`;
}
function classChipHtml(cnClass) {
  const cls = classMap[cnClass] || '';
  const cc = window.IconMap && window.IconMap.classColor(cnClass);
  if (cc && window.IconMap.classIcon(cnClass)) {
    return wowChipHtml(cc, classIconHtml(cnClass), cnClass);
  }
  return `<span class="badge class-bg-${cls}" style="color:var(--${cls === 'priest' ? 'text-primary' : cls})">${classIconHtml(cnClass)}${cnClass}</span>`;
}
// 任务书 #22-补丁 修正项④：专精职业色 tag（tag 底色/描边取职业官方色 + 专精图标 + 专精文字，与职业列视觉同源）
function specChipHtml(cnClass, cnSpec, extraClass) {
  const cc = window.IconMap && window.IconMap.classColor(cnClass);
  return wowChipHtml(cc, specIconHtml(cnClass, cnSpec), cnSpec, extraClass);
}
// 任务书 #22-补丁 修正项②③：成员职业色 tag（tag 内仅职业图标+成员名；
// 「未认领/认领人」小字不进 tag，由调用方在 tag 外拼接）
function memberChipHtml(member, fallbackName) {
  if (!member) return `<span>${fallbackName || '-'}</span>`;
  const cc = window.IconMap && window.IconMap.classColor(member.class);
  // REQ-095：tag 内名字走同名消歧显示（同名并存时「名字（服务器）」）
  return wowChipHtml(cc, classIconHtml(member.class), memberDisplayName(member));
}

// REQ-009：专精 → 职责推导表（未列出的专精一律视为输出）
const specRoleMap = {
  '防护': '坦克', '鲜血': '坦克', '复仇': '坦克', '酒仙': '坦克', '守护': '坦克',
  '神圣': '治疗', '戒律': '治疗', '恢复': '治疗', '织雾': '治疗', '恩护': '治疗'
};

// REQ-009：按主专精+副专精推导成员全部职责（主专精优先，去重，保持首次出现顺序）
function deriveMemberRoles(m) {
  const specs = [m.main_spec || m.spec || ''].concat(m.off_specs || (m.off_spec ? [m.off_spec] : []));
  const roles = [];
  specs.forEach(s => {
    if (!s || s === '待补充') return; // REQ-023：导入占位专精不参与职责推导
    const role = specRoleMap[s] || '输出';
    if (!roles.includes(role)) roles.push(role);
  });
  return roles;
}

// 团本-BOSS映射
const raidBossMap = {
  '虚影尖塔': ['元首阿福扎恩', '弗拉希乌斯', '陨落之王萨哈达尔', '威厄高尔和艾佐拉克', '光盲先锋', '宇宙之冕'],
  '梦境裂隙': ['奇美鲁斯（未梦之神）'],
  '进军奎尔丹纳斯': ['贝洛朗（奥的子嗣）', '至暗之夜降临'],
  '孢陨幽境': ['腐沼']
};

// REQ-029：团本名称候选清单（activityRaidName 的 datalist 建议，仍可手输兜底）。
// 主数据层 V2.2 上线后切换为数据库驱动（REQ-003/004）
const RAID_NAME_OPTIONS = ['尼鲁巴尔王宫', ...Object.keys(raidBossMap)];

// ==================== 任务书 #14：游戏字典统一访问层 ====================
// 主数据（MasterData）已加载 → 读数据库；未加载/快照模式 → 回退上方常量（快照=常量固化）。
function getGameRaidNames() {
  if (window.MasterData && MasterData.isLoaded()) {
    const names = MasterData.getRaids().map(r => r.name);
    if (names.length) return names;
  }
  return RAID_NAME_OPTIONS;
}
function getGameBossNames(raidName) {
  if (window.MasterData && MasterData.isLoaded()) {
    const raid = MasterData.getRaidByName(raidName);
    return raid ? MasterData.getBosses(raid.id).map(b => b.name) : [];
  }
  return raidBossMap[raidName] || [];
}
function getGameSpecs(cls) {
  if (window.MasterData && MasterData.isLoaded()) {
    const specs = MasterData.getSpecsByClassName(cls).map(s => s.name_zh);
    if (specs.length) return specs;
  }
  return classSpecMap[cls] || [];
}
// 巢穴类型查询（任务书 #14 第七节：lair 15-25 弹性标识）
function getGameRaidType(raidName) {
  if (window.MasterData && MasterData.isLoaded()) {
    const raid = MasterData.getRaidByName(raidName);
    return raid ? raid.type : null;
  }
  return null;
}
// REQ-018（V2.2 覆盖）：当前赛季起点统一读 game_seasons.is_current，禁止再读代码常量
function getGameCurrentSeasonStart() {
  if (window.MasterData && MasterData.isLoaded()) {
    const cur = MasterData.getCurrentSeason();
    if (cur && cur.start_date) return cur.start_date;
  }
  return null;
}

// 任务书 #64-补丁②③：团本赛季分组助手（手动表单「所属团本」+ picker 下拉共用，禁第三份映射）。
// 赛季归属 = raid.season_id → game_seasons；当前赛季 = is_current（MasterData.getCurrentSeason）。
// 偏差申报：话术要求读 game_seasons.season_key，schema（sql/10）无此列，赛季标签读 season.name（'S1'/'S2' 现值口径）。
function seasonOfRaidName(raidName) {
  try {
    if (!window.MasterData || !MasterData.isLoaded()) return null;
    const raid = MasterData.getRaidByName(raidName);
    if (!raid || !raid.season_id) return null;
    return (MasterData.getSeasons() || []).find(s => s.id === raid.season_id) || null;
  } catch (e) { return null; }
}
// 手动表单「所属团本」默认值 = 当前赛季首个团本；主数据未载/无当前赛季回退原默认「虚影尖塔」
function getDefaultRaidName() {
  try {
    if (window.MasterData && MasterData.isLoaded()) {
      const cur = MasterData.getCurrentSeason();
      if (cur) {
        const raids = MasterData.getRaids(cur.id);
        if (raids.length) return raids[0].name;
      }
    }
  } catch (e) {}
  return '虚影尖塔';
}
// 团本下拉选项 HTML：当前赛季 optgroup 置顶 + 历史赛季 optgroup 收尾（保留全量团本——编辑历史赛季记录不丢值）。
// is_current 缺失/主数据未载/当前赛季组为空（快照态团本无 season_id，任务书 #66 1.2 补防） → 回退平面全量（既有行为）。
// appendOther 追加「其他」（手动表单用）。
function buildRaidSeasonOptions(selectedRaid = '', appendOther = false, raidList = null) {
  const raids = raidList || getGameRaidNames();
  const opt = r => `<option value="${r}" ${r === selectedRaid ? 'selected' : ''}>${r}</option>`;
  const tail = appendOther ? `<option value="其他" ${selectedRaid === '其他' ? 'selected' : ''}>其他</option>` : '';
  const cur = (window.MasterData && MasterData.isLoaded() && MasterData.getCurrentSeason) ? MasterData.getCurrentSeason() : null;
  if (!cur) return raids.map(opt).join('') + tail;
  const current = raids.filter(r => { const s = seasonOfRaidName(r); return s && s.id === cur.id; });
  if (!current.length) return raids.map(opt).join('') + tail; // 当前赛季组空（快照兜底态）不出空 optgroup
  const history = raids.filter(r => !current.includes(r));
  let html = `<optgroup label="当前赛季（${cur.name}）">${current.map(opt).join('')}</optgroup>`;
  if (history.length) {
    const histNames = [...new Set(history.map(r => { const s = seasonOfRaidName(r); return s ? s.name : ''; }).filter(Boolean))];
    html += `<optgroup label="${histNames.length ? `历史赛季（${histNames.join('/')}）` : '历史赛季'}">${history.map(opt).join('')}</optgroup>`;
  }
  return html + tail;
}

// REQ-029：「最近使用」团本，按公会记忆最近 3 个
function getRecentRaidNamesKey() {
  const guild = window.CloudSync && window.CloudSync.getCurrentGuild && window.CloudSync.getCurrentGuild();
  return `recentRaidNames:${(guild && guild.id) || 'local'}`;
}
function getRecentRaidNames() {
  try { return JSON.parse(localStorage.getItem(getRecentRaidNamesKey())) || []; } catch { return []; }
}
// 保存活动成功后调用：置顶去重，最多保留 3 个
function rememberRecentRaidName(name) {
  if (!name) return;
  const list = [name, ...getRecentRaidNames().filter(n => n !== name)].slice(0, 3);
  localStorage.setItem(getRecentRaidNamesKey(), JSON.stringify(list));
}
// BUG-027（任务书 #13）：团本自定义下拉组件（替代原生 datalist）。
// 暗色浮层面板（ui设计参考 §4 材质层级：比底层亮一档+柔和阴影）、输入实时过滤、
// 最近使用置顶（按公会记忆 3 个，REQ-029 逻辑不变）、"其他（手动输入）"兜底、键盘 ↑↓/Enter/Esc 可用。
let raidSelectActiveIdx = -1;
let raidSelectOptions = []; // 当前面板可选项 [{label, tag}]

function raidSelectRender() {
  const input = document.getElementById('activityRaidName');
  const panel = document.getElementById('raidSelectPanel');
  if (!input || !panel) return;
  const q = input.value.trim();
  const recent = getRecentRaidNames().filter(n => !q || n.includes(q));
  // 任务书 #14：团本清单读主数据（巢穴类型带标识）；未加载时回退内置常量
  const rest = getGameRaidNames().filter(n => !getRecentRaidNames().includes(n) && (!q || n.includes(q)));
  raidSelectOptions = [
    ...recent.map(n => ({ label: n, tag: '最近' })),
    ...rest.map(n => ({ label: n, tag: getGameRaidType(n) === 'lair' ? '巢穴 15-25' : '' })),
  ];
  const otherLabel = q ? `其他（手动输入）："${q}"` : '其他（手动输入）';
  let html = raidSelectOptions.map((o, i) =>
    `<div class="raid-select-item${i === raidSelectActiveIdx ? ' active' : ''}" data-idx="${i}" onmousedown="raidSelectPick(${i})">
       <span>${o.label}</span>${o.tag ? `<span class="raid-select-tag">${o.tag}</span>` : ''}
     </div>`).join('');
  // 兜底项 idx = raidSelectOptions.length
  html += `<div class="raid-select-item raid-select-other${raidSelectActiveIdx === raidSelectOptions.length ? ' active' : ''}" data-idx="${raidSelectOptions.length}" onmousedown="raidSelectPick(${raidSelectOptions.length})">${otherLabel}</div>`;
  panel.innerHTML = html;
}

function raidSelectOpen() {
  const panel = document.getElementById('raidSelectPanel');
  if (!panel) return;
  raidSelectActiveIdx = -1;
  raidSelectRender();
  panel.style.display = 'block';
  raidSelectSyncClear();
}

// REQ-050（任务书 #13-补丁）：清空按钮显隐（有内容才显示）
function raidSelectSyncClear() {
  const btn = document.getElementById('raidSelectClear');
  const input = document.getElementById('activityRaidName');
  if (btn && input) btn.style.display = input.value ? '' : 'none';
}

// REQ-050：清空文本框并重新展开下拉面板（不清空"最近使用"记忆）
function raidSelectClearInput(e) {
  if (e) e.stopPropagation();
  const input = document.getElementById('activityRaidName');
  if (!input) return;
  input.value = '';
  raidSelectSyncClear();
  raidSelectOpen(); // 重新展开全量面板供重选
  input.focus();
}

function raidSelectClose() {
  const panel = document.getElementById('raidSelectPanel');
  if (panel) panel.style.display = 'none';
  raidSelectActiveIdx = -1;
  raidSelectSyncClear(); // REQ-050：弹窗打开/面板收起时同步清空按钮显隐
}

function raidSelectFilter() {
  raidSelectActiveIdx = -1;
  raidSelectSyncClear();
  raidSelectOpen();
}

function raidSelectPick(idx) {
  const input = document.getElementById('activityRaidName');
  if (!input) return;
  // 兜底项"其他（手动输入）"：保留已输入文本，仅关闭面板
  if (idx >= 0 && idx < raidSelectOptions.length) {
    input.value = raidSelectOptions[idx].label;
  }
  raidSelectClose();
  // 注意：不要 input.focus()——onfocus 会重新展开面板
}

function raidSelectKey(e) {
  const panel = document.getElementById('raidSelectPanel');
  const isOpen = panel && panel.style.display !== 'none';
  const total = raidSelectOptions.length + 1; // 含兜底项
  if (e.key === 'Escape' && isOpen) {
    // 面板打开时 Esc 只关面板，不触发弹窗栈关闭（modalStack 体系）
    e.stopPropagation();
    e.preventDefault();
    raidSelectClose();
    return;
  }
  if (!isOpen) {
    if (e.key === 'ArrowDown') { raidSelectOpen(); e.preventDefault(); }
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    raidSelectActiveIdx = e.key === 'ArrowDown'
      ? (raidSelectActiveIdx + 1) % total
      : (raidSelectActiveIdx - 1 + total) % total;
    raidSelectRender();
    const activeEl = panel.querySelector('.raid-select-item.active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && raidSelectActiveIdx >= 0) {
    e.preventDefault();
    raidSelectPick(raidSelectActiveIdx);
  }
}

// 点击组件外部关闭面板（onmousedown 先于此触发，选项点击不受影响）
document.addEventListener('click', (e) => {
  if (!e.target.closest('#raidSelect')) raidSelectClose();
});

// REQ-028：活动时间段归一化为 [start, end) 分钟区间；结束 <= 开始视为跨天（+24h），与 REQ-012 时长口径一致。
// 缺起止时间返回 null（不参与冲突判定）。
function activityTimeRangeMinutes(a) {
  if (!a.start_time || !a.end_time) return null;
  const [sh, sm] = a.start_time.split(':').map(Number);
  const [eh, em] = a.end_time.split(':').map(Number);
  if ([sh, sm, eh, em].some(isNaN)) return null;
  const s = sh * 60 + sm;
  let e = eh * 60 + em;
  if (e <= s) e += 24 * 60; // 跨天：结束时间为次日
  return [s, e];
}

// REQ-028：时间冲突检测。规则：同日 + 同团号（双方都空视为同组）+ 时间段交叉。
// REQ-064（任务书 #14-补丁4）：旧「团队标签」team_tag 已并入「团号」team_label（值已迁移），分组键同步切换。
// 交叉判定：半开区间 s1 < e2 && s2 < e1（首尾相接不算冲突）；跨天已按 +24h 归一。
// 已取消的活动不占用时间，不参与冲突判定；编辑时由 excludeId 排除自身。
function findActivityConflicts(candidate, excludeId) {
  if (!candidate || !candidate.date) return [];
  const range = activityTimeRangeMinutes(candidate);
  if (!range) return [];
  const label = (candidate.team_label || '').trim();
  return appData.activities.filter(a => {
    if (a.id === excludeId) return false;
    if (a.status === 'cancelled') return false;
    if (a.date !== candidate.date) return false;
    if ((a.team_label || '').trim() !== label) return false;
    const r = activityTimeRangeMinutes(a);
    if (!r) return false;
    return range[0] < r[1] && r[0] < range[1];
  });
}

// REQ-028：活动弹窗内冲突警告条（黄色，仅提示不阻断保存）
function updateActivityConflictWarning() {
  const el = document.getElementById('activityConflictWarning');
  if (!el) return;
  const conflicts = findActivityConflicts({
    date: document.getElementById('activityDate').value,
    team_label: document.getElementById('activityTeamLabel').value,
    start_time: document.getElementById('activityStartTime').value,
    end_time: document.getElementById('activityEndTime').value
  }, editingActivityId);
  if (!conflicts.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
  el.innerHTML = conflicts.map(c =>
    `⚠ 与活动《${c.raid_name || '未命名活动'}》（${c.start_time || '--:--'}-${c.end_time || '--:--'}）时间冲突`
  ).join('<br>');
  el.style.display = '';
}

// 当前弹窗中选中的职责
let modalSelectedRoles = [];
let modalCurrentOffSpecs = [];

// 加载数据
function loadData() {
  // 云端模式下，数据由 CloudSync.loadCloudData() 加载到 appData，不需要从 localStorage 读取
  if (window.CloudSync && window.CloudSync.isCloudMode()) {
    // 确保 appData 结构完整
    if (!appData.loots) appData.loots = [];
    if (!appData.wishlist) appData.wishlist = [];
    return;
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const cached = JSON.parse(saved);
      if (!cached || typeof cached !== 'object' || Array.isArray(cached)) return;
      // cloud.js publishes the database readback on window.appData.
      window.appData = appData = cached;
      // 确保loots字段存在
      if (!appData.loots) appData.loots = [];
      // 确保wishlist字段存在
      if (!appData.wishlist) appData.wishlist = [];
      // 数据迁移：旧版 spec 字段 -> main_spec / off_spec
      // 旧成员没有 role 字段的，默认为空数组
      // off_spec 字符串 -> off_specs 数组迁移
      if (appData.members && appData.members.length) {
        appData.members = appData.members.map(m => {
          const migrated = { ...m };
          // spec -> main_spec 迁移
          if (migrated.spec !== undefined && migrated.main_spec === undefined) {
            migrated.main_spec = migrated.spec;
          }
          if (migrated.off_spec === undefined) {
            migrated.off_spec = '';
          }
          // off_spec 字符串 -> off_specs 数组迁移
          if (migrated.off_specs === undefined) {
            if (migrated.off_spec && typeof migrated.off_spec === 'string') {
              migrated.off_specs = [migrated.off_spec];
            } else if (Array.isArray(migrated.off_spec)) {
              migrated.off_specs = migrated.off_spec;
            } else {
              migrated.off_specs = [];
            }
          }
          // role 默认空数组
          if (migrated.role === undefined) {
            migrated.role = [];
          }
          return migrated;
        });
      }
    }
  } catch (e) {
    console.error('加载数据失败', e);
  }
}

// ==================== 用户中心功能 ====================

// 打开用户中心
async function openUserCenter(tabName = 'profile', accountOnly = false) {
  Workspaces.restorePanel();
  const modal = document.getElementById('userCenterModal');
  modal.classList.toggle('account-only', accountOnly);
  modal.querySelector('h2').textContent = accountOnly ? '账号设置' : '用户中心';
  openModal('userCenterModal');
  const tabReady = switchUserTab(tabName);
  await window.CloudSync.ensureTagNum(); // REQ-094：玩家ID 数字段确保已分配（幂等）
  await loadUserProfile();
  await tabReady;
  // REQ-094：异步回填完成后重拍快照——openModal 时字段尚为空，
  // 不补拍则防误关把数据回填误判为「未保存编辑」（误拦关闭）
  snapshotModalForm('userCenterModal');
}

// 切换用户中心标签页
function switchUserTab(tabName) {
  if (['claims','characters'].includes(tabName) && Workspaces.inlinePanelActive()) {
    iaGoKey(tabName);
    return;
  }
  document.querySelectorAll('#userCenterModal .uc-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#userCenterModal .uc-tab-content').forEach(c => c.style.display = 'none');
  
  const tab = document.querySelector(`.uc-tab[data-tab="${tabName}"]`);
  const content = document.getElementById(`tab-${tabName}`);
  
  if (tab) tab.classList.add('active');
  if (content) content.style.display = 'block';
  
  if (tabName === 'notifications') {
    return loadNotifications();
  }
  if (tabName === 'characters') return Promise.all([loadWclAccount(), loadUserCharacters()]);
  if (tabName === 'claims') {
    return loadMyClaims();
  }
}

// 任务书 #18 WP2 R2/R3：用户中心「我的认领」——跨公会列出我认领的 raid_members，
// 逐条展示角色名/职业专精/公会/区服/在队状态并提供解绑；本公会部分附 R2 聚合行。
let myClaimsEpoch = 0;
async function loadMyClaims() {
  const epoch = ++myClaimsEpoch;
  loadWclGuildPanel();
  const listEl = document.getElementById('myClaimsList');
  const sumEl = document.getElementById('myClaimsSummary');
  if (!listEl) return;
  const me = window.CloudSync.getCachedUser();
  if (!me) { listEl.innerHTML = '<p class="uc-empty">未登录</p>'; return; }
  const client = window.CloudSync.getClient();
  if (!client) { listEl.innerHTML = '<p class="uc-empty">云端未连接</p>'; return; }

  const current = () => epoch === myClaimsEpoch && me.id === window.CloudSync.getCachedUser()?.id;
  const { data: rows, error } = await client.from('raid_members').select('*').eq('user_id', me.id);
  if (!current()) return;
  if (error) {
    console.error('我的认领加载失败:', error);
    listEl.innerHTML = '<p class="uc-empty">加载失败</p>';
    return;
  }
  if (!rows || rows.length === 0) {
    if (sumEl) sumEl.textContent = '';
    listEl.innerHTML = '<p class="uc-empty">暂无认领的角色（认领入口：成员管理 → 成员行「待认领」）</p>';
    return;
  }

  const guildIds = [...new Set(rows.map(r => r.guild_id))];
  const { data: guilds } = await client.from('guilds').select('id,name,server_region,server_name').in('id', guildIds);
  if (!current()) return;
  const gMap = new Map((guilds || []).map(g => [g.id, g]));
  const currentGuild = window.CloudSync.getCurrentGuild();

  listEl.innerHTML = rows.map(r => {
    const g = gMap.get(r.guild_id) || {};
    const region = [g.server_region, g.server_name].filter(Boolean).join(' - ') || '未设置';
    const specText = [r.class, r.spec].filter(Boolean).join(' / ') || '-';
    return `
      <div class="uc-character-card">
        <div class="uc-character-header">
          <div>
            <span class="uc-character-name">${r.name}</span>
            <span class="uc-character-server">${g.name || '未知公会'}</span>
            <span class="uc-character-region">${region}</span>
          </div>
        </div>
        <div class="uc-character-details">
          <div class="uc-character-detail">职业/专精：<span>${classIconHtml(r.class)}${specText}</span></div>
          <div class="uc-character-detail">在队状态：<span>${r.status || '正式'}</span></div>
        </div>
        <div class="uc-character-actions">
          <button class="uc-btn uc-btn-danger" onclick="unclaimFromCenter('${r.id}', '${(r.name || '').replace(/'/g, '')}')">解除认领</button>
        </div>
      </div>
    `;
  }).join('');

  // R2 个人视角聚合（本公会口径：appData 即当前公会数据）
  if (sumEl) {
    const mineHere = rows.filter(r => currentGuild && r.guild_id === currentGuild.id);
    if (!mineHere.length) {
      sumEl.textContent = '当前公会内无认领角色';
    } else {
      const ids = new Set(mineHere.map(r => r.id));
      const names = new Set(mineHere.map(r => r.name));
      let present = 0, total = 0;
      const attendancePeople=new Set();
      mineHere.forEach(r => {
        const key=personMode()==='person'?(appData.members.find(m=>m.id===r.id)?.person_id||r.id):r.id;if(attendancePeople.has(key))return;attendancePeople.add(key);
        const s = getAttendanceStats(r.id, appData.activities);
        present += s.present;
        total += s.total;
      });
      const lootCount = (appData.loots || []).filter(l =>
        (l.character_id && ids.has(l.character_id)) || (l.assignedTo && names.has(l.assignedTo))).length;
      const wishCount = (appData.wishlist || []).filter(w => ids.has(w.memberId)).length;
      const rate = total > 0 ? Math.round((present / total) * 100) : 0;
      sumEl.textContent = `本公会认领 ${mineHere.length} 个角色 · ${personMode()==='person'?'团员':'历史角色'}出勤率 ${rate}%（出勤 ${present}/应到 ${total}） · 装备 ${lootCount} 件 · 心愿 ${wishCount} 条`;
    }
  }
}

// 任务书 #18 WP2 R3：从用户中心解除认领（只能解自己的；confirmed 后清空该成员 user_id）
async function unclaimFromCenter(memberId, memberName) {
  if (!confirm(`确定解除对「${memberName || '该角色'}」的认领吗？`)) return;
  try {
    await window.CloudSync.unclaimRaidMember(memberId);
    // 若是当前公会的成员，同步刷新 appData 与列表
    const currentGuild = window.CloudSync.getCurrentGuild();
    const inAppData = (appData.members || []).some(m => m.id === memberId);
    if (currentGuild && inAppData) {
      await window.CloudSync.reloadData('members');
      saveData();
      renderCurrentPage();
    }
    showToast('已解除认领', 'success');
  } catch (e) {
    console.error('解除认领失败:', e);
    showToast('解除认领失败: ' + (e.message || '未知错误'), 'error');
  }
  await loadMyClaims();
}

// REQ-103（任务书 #36 WP1）：用户中心公会卡渲染——名称复用 guildDisplayName 真源（BUG-073），
// 我的角色徽标复用 roleLabels/着色；两按钮复用现有 guildSettingsModal/guildSwitcherModal（modalStack 叠开置顶为既有机制）
function renderUcGuildCard() {
  const card = document.getElementById('ucGuildCard');
  if (!card) return;
  const guild = window.CloudSync && window.CloudSync.getCurrentGuild ? window.CloudSync.getCurrentGuild() : null;
  const membership = window.CloudSync && window.CloudSync.getCurrentMembership ? window.CloudSync.getCurrentMembership() : null;
  if (!guild) { card.style.display = 'none'; return; }
  card.style.display = '';
  document.getElementById('ucGuildCardName').textContent = guildDisplayName(guild);
  const roleEl = document.getElementById('ucGuildCardRole');
  if (roleEl && membership) {
    const roleLabels = { owner: '会长', editor: '编辑', viewer: '浏览' };
    roleEl.innerHTML = GuildRoles.ready() ? GuildRoles.badgeFor(window.CloudSync.getCachedUser()?.id) : (roleLabels[membership.role] || '团员');
    roleEl.className = `role-badge role-${membership.role}`;
    roleEl.style.display = '';
  }
}

// 加载用户资料
async function loadUserProfile() {
  try {
    const user = await window.CloudSync.getCurrentUser();
    if (!user) return;
    
    document.getElementById('ucEmail').value = user.email || '';
    
    const profile = await window.CloudSync.getUserProfile();
    // 任务书 #21 WP1-④：显示名唯一真源 = user_metadata.display_name；
    // user_profiles.display_name 仅为存量数据回退展示（不再写入）
    const metaName = user.user_metadata && user.user_metadata.display_name;
    document.getElementById('ucDisplayName').value = metaName || (profile && profile.display_name) || '';

    // REQ-103（任务书 #36 WP1）：用户中心公会卡（置顶，唯一入口）
    renderUcGuildCard();

    // REQ-094（任务书 #29 WP1）：玩家ID 顶部卡片（名字部分跟随改名、数字段恒定）
    const pid = window.CloudSync.getPlayerId ? window.CloudSync.getPlayerId() : '';
    const pidCard = document.getElementById('ucPlayerIdCard');
    if (pidCard) {
      pidCard.style.display = pid ? '' : 'none';
      if (pid) document.getElementById('ucPlayerIdText').textContent = pid;
    }
  } catch (e) {
    console.error('加载用户资料失败:', e);
  }
}

// REQ-094（任务书 #29 WP1）：复制完整玩家ID（昵称#12345）到剪贴板
async function copyPlayerId() {
  const text = (window.CloudSync.getPlayerId && window.CloudSync.getPlayerId()) || '';
  if (!text) { showToast('玩家ID 尚未生成，请稍后重试', 'error'); return; }
  try {
    await navigator.clipboard.writeText(text);
    showToast(`已复制 ${text}`, 'success');
  } catch (e) {
    // 剪贴板 API 不可用（非安全上下文等）时回退 execCommand
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(`已复制 ${text}`, 'success');
    } catch (e2) {
      showToast('复制失败，请手动选择复制', 'error');
    }
    ta.remove();
  }
}

// ==================== REQ-104（任务书 #34 WP1）：密码校验失败抖动 ====================
// 一处实现两处复用（注册页 regPassword / 用户中心 ucPw*）；红字提示保留，抖动为增量感知。
// 可重复触发：移除类 → 强制 reflow → 再添加；reduced-motion 降级在 CSS 层（animation:none）。
function shakePwField(el) {
  if (!el) return;
  el.classList.remove('pw-shake');
  void el.offsetWidth; // 强制 reflow，保证连续失败也能重新播放
  el.classList.add('pw-shake');
}
// 服务端 422 weak_password 判定（supabase AuthApiError：status=422 / code=weak_password）
function isWeakPassword422(e) {
  return !!(e && (e.status === 422 || /weak_password/i.test(String(e.code || '')) || /weak_password/i.test(String(e.message || ''))));
}
// blur 补位触发面：两表单均有 REQ-094 提交门（非空不合规禁用提交），弱密码下提交路径不可达——
// 字段失焦且内容不合规时抖动一次（空值不抖：未输入不算校验失败），B1/B2 验收路径由此可达。
(function bindPwShakeOnBlur() {
  const regPw = document.getElementById('regPassword');
  if (regPw) regPw.addEventListener('blur', () => { if (regPw.value && passwordRuleError(regPw.value)) shakePwField(regPw); });
  const ucNew = document.getElementById('ucPwNew');
  if (ucNew) ucNew.addEventListener('blur', () => { if (ucNew.value && passwordRuleError(ucNew.value)) shakePwField(ucNew); });
  const ucCf = document.getElementById('ucPwConfirm');
  if (ucCf) ucCf.addEventListener('blur', () => { if (ucCf.value && ucCf.value !== ucNew.value) shakePwField(ucCf); });
})();

// REQ-094（任务书 #29 WP1）：修改密码——当前密码服务端校验 + 强度规则同注册
// REQ-096（2026-08-11 验收修复小包，口径变更推翻任务书 #29 WP1「会话保持」裁定）：改密成功 → 提示 → 强制登出回登录页
async function changePassword() {
  if (window.AuthEmailUI?.enabled()) return window.AuthEmailUI.changePassword();
  const cur = document.getElementById('ucPwCurrent').value;
  const nw = document.getElementById('ucPwNew').value;
  const cf = document.getElementById('ucPwConfirm').value;
  const hint = document.getElementById('ucPwHint');
  const showHint = (msg, ok) => {
    hint.textContent = msg || '';
    hint.style.display = msg ? '' : 'none';
    hint.style.color = ok ? 'var(--success)' : 'var(--danger)';
  };
  if (!cur) { showHint('请输入当前密码'); return; }
  const ruleErr = passwordRuleError(nw);
  // REQ-104：前端校验失败抖动——目标 = 不符字段本身（新密码不合规→新密码框；两次不一致→确认框）
  if (ruleErr) { showHint(ruleErr); shakePwField(document.getElementById('ucPwNew')); return; }
  if (nw === cur) { showHint('新密码不能与当前密码相同'); shakePwField(document.getElementById('ucPwNew')); return; }
  if (nw !== cf) { showHint('两次输入的新密码不一致'); shakePwField(document.getElementById('ucPwConfirm')); return; }

  const btn = document.getElementById('ucPwSubmitBtn');
  try {
    btn.disabled = true;
    btn.textContent = '修改中...';
    // 当前密码服务端校验（独立 token 端点，不触碰当前会话）
    const curOk = await window.CloudSync.verifyCurrentPassword(cur);
    if (!curOk) { showHint('当前密码错误'); return; }
    await window.CloudSync.updatePassword(nw);
    // REQ-096：改密成功 → toast/登录页提示「密码已修改，请重新登录」→ 强制登出，旧会话即刻失效。
    // 登出走全站唯一 logout 路径 handleSignOut（清会话/公会态 + 全弹窗出栈 + 回登录页 + 按钮状态机复位）。
    document.getElementById('ucPwCurrent').value = '';
    document.getElementById('ucPwNew').value = '';
    document.getElementById('ucPwConfirm').value = '';
    updatePwStrength('uc');
    showHint('');
    showToast('密码已修改，请重新登录', 'success');
    await handleSignOut();
    showLoginForm(); // showAuthView 只显遮罩，表单停留在上次状态——强制回登录表单
    // toast 容器在应用视图内、登出后随之隐藏，登录页落持久提示（绿色语义）
    showAuthNotice('密码已修改，请重新登录');
  } catch (e) {
    console.error('修改密码失败:', e);
    showHint('修改失败：' + (e.message || '未知错误'));
    if (isWeakPassword422(e)) shakePwField(document.getElementById('ucPwNew')); // REQ-104：服务端 422 → 新密码框
  } finally {
    btn.disabled = false;
    btn.textContent = '确认修改';
    updatePwGate('uc');
  }
}

// 保存用户资料
async function saveUserProfile() {
  const displayName = document.getElementById('ucDisplayName').value.trim();
  try {
    await window.CloudSync.saveUserProfile({ display_name: displayName });
    // 任务书 #21 WP1-④：改名后右上角立即生效，不依赖重新登录
    // BUG-072（2026-08-11 验收修复小包）：改名刷新链断在 render 环——玩家ID卡/页内昵称只在
    // 进入用户中心时渲染。补环（禁整页 reload）：loadUserProfile 重读服务端用户刷用户中心
    // 顶部玩家ID卡与页内昵称输入；updateCloudUI 刷 topbar 昵称/头像 + 头像菜单头（昵称+玩家ID）
    await loadUserProfile();
    updateCloudUI();
    // 任务书 #22 WP3-④：同步本人所有公会 guild_members.display_name 快照（他人视角显示新名）
    let syncWarn = '';
    try {
      await window.CloudSync.syncMyGuildDisplayName(displayName);
      claimerNames.guildId = null; // 认领人名单缓存失效，下次渲染重取
      renderMembers();
    } catch (e2) {
      console.error('公会快照同步失败:', e2);
      syncWarn = '（但公会内名字快照同步失败：' + (e2.message || '未知错误') + '）';
    }
    alert('资料已保存' + syncWarn);
  } catch (e) {
    alert('保存失败：' + e.message);
  }
}

// 加载用户角色列表
let personalCharacterEpoch=0;
let personalDisplayBusy=false;
async function loadUserCharacters() {
  const container=document.getElementById('characterList');if(!container)return;
  const uid=CloudSync.getCachedUser()?.id,epoch=++personalCharacterEpoch;
  const current=()=>uid===CloudSync.getCachedUser()?.id&&epoch===personalCharacterEpoch;
  container.textContent='正在读取个人角色…';
  try {
    const data=await CloudSync.wclAccount('characters');if(!current())return;
    const characters=data.characters||[],selected=data.displayCharacterId;
    const shown=characters.find(c=>c.id===selected);
    const preview=shown?'当前展示：'+shown.character_name+' · '+shown.server_name+' · '+(shown.class||'职业未填写'):'当前不对外展示任何角色';
    const labels={verified:'WCL 已验证',review:'待重新验证',revoked:'WCL 已解绑'};
    container.innerHTML='<div class="personal-display-setting"><label for="personalDisplayCharacter">对外展示角色</label><select class="uc-select" id="personalDisplayCharacter" onchange="savePersonalDisplay(this.value)"><option value="">不展示任何角色（默认）</option>'+characters.map(c=>'<option value="'+wclEscapeHtml(c.id)+'" '+(c.id===selected?'selected':'')+'>'+wclEscapeHtml(c.character_name+' · '+c.server_name)+'</option>').join('')+'</select><p role="status">'+wclEscapeHtml(preview)+'</p><p>仅允许展示所选角色的名称、服务器、地区和职业；其余角色仅自己可见。不影响公会认领。个人主页尚未开放。</p></div>'+
      (characters.length?characters.map(c=>'<div class="uc-character-card"><div class="uc-character-header"><div class="personal-character-title">'+(c.class?classIconHtml(c.class):'')+'<strong>'+wclEscapeHtml(c.character_name)+'</strong><span>'+wclEscapeHtml(c.server_name)+' · '+wclEscapeHtml(c.server_region)+'</span></div></div><div class="uc-character-details"><span>'+wclEscapeHtml(c.class||'职业未填写')+(c.spec?' · '+wclEscapeHtml(c.spec):'')+'</span><span>'+wclEscapeHtml(c.source==='wcl'?(labels[c.wcl_verification]||'待验证'):'手动添加 · 未验证归属')+'</span></div>'+personalCharacterDetails(c)+'<div class="uc-character-actions"><button class="uc-btn uc-btn-danger" onclick="deleteCharacter(\''+wclEscapeHtml(c.id)+'\')">删除</button></div></div>').join(''):'<p class="uc-empty">暂无角色。可关联 WCL 同步，或手动添加。</p>');
  } catch(e){if(current()){container.textContent='加载个人角色失败：'+e.message;const b=document.createElement('button');b.className='btn btn-secondary';b.textContent='重新加载';b.onclick=loadUserCharacters;container.appendChild(b);}}
}
function personalCharacterDetails(c) {
  const labels={race:'种族',faction:'阵营',level:'等级',item_level:'装等',guild_name:'公会'};
  let html='<div class="uc-character-details">'+Object.keys(labels).filter(k=>c[k]).map(k=>'<span>'+labels[k]+'：'+wclEscapeHtml(c[k])+'</span>').join('')+'</div>';
  if(c.armory_url && /^https?:\/\//i.test(c.armory_url))html+='<div class="uc-character-armory"><a href="'+wclEscapeHtml(c.armory_url)+'" target="_blank" rel="noopener">查看英雄榜 →</a></div>';
  return html;
}
async function savePersonalDisplay(characterId) {
  if(personalDisplayBusy)return;
  const uid=CloudSync.getCachedUser()?.id;personalDisplayBusy=true;
  const select=document.getElementById('personalDisplayCharacter');if(select)select.disabled=true;
  try {
    // 开发规范1.2.2：服务端验证本人角色后写展示选择，重新读取DB再渲染。
    await CloudSync.wclAccount('display',{characterId:characterId||null});
    if(uid===CloudSync.getCachedUser()?.id)showToast(characterId?'展示角色已保存':'已关闭角色展示','success');
  }catch(e){if(uid===CloudSync.getCachedUser()?.id)showToast(e.message,'error');}
  finally{personalDisplayBusy=false;if(uid===CloudSync.getCachedUser()?.id)await loadUserCharacters();}
}

// 打开添加角色模态框
function openAddCharacterModal() {
  document.getElementById('charArmoryUrl').value = '';
  document.getElementById('charName').value = '';
  document.getElementById('charServer').value = '';
  document.getElementById('charRegion').value = 'CN';
  document.getElementById('charFaction').value = '';
  document.getElementById('charClass').value = '';
  document.getElementById('charSpec').value = '';
  document.getElementById('charLevel').value = '';
  document.getElementById('charItemLevel').value = '';
  document.getElementById('charRace').value = '';
  document.getElementById('charGuild').value = '';
  lastArmoryWarnValue = '';
  updateCharArmoryClearBtn();
  onCharClassChange(); // 重置专精候选为空
  openModal('addCharacterModal');
}

// 任务书 #24-补丁①：英雄榜 slug → 国服中文服务器名映射（保守收录常见服务器；
// 清单权威源为 cloud.js WOW_SERVERS，映射不到时保留原值并提示可手改）
const ARMORY_SERVER_SLUGS = {
  'the-golden-plains': '金色平原',
  'silver-hand': '白银之手',
  'deathwing': '死亡之翼',
  'burning-blade': '燃烧之刃',
  'ronin': '罗宁',
  'arthas': '阿尔萨斯',
  'illidan': '伊利丹',
  'khadgar': '卡德加',
  'proudmoore': '普罗德摩',
  'frostmourne': '霜之哀伤',
  'tyrande': '泰兰德',
  'draenor': '德拉诺',
  'stormscale': '风暴之鳞',
  'howling-fjord': '嚎风峡湾',
  'valley-of-kings': '国王之谷',
  'doomhammer': '毁灭之锤',
  'shadow-moon': '暗影之月'
};

// 服务器名归一化：已是中文且在国服清单内→原样；英文 slug 命中映射→中文；否则保留原值
function mapArmoryServerName(serverName) {
  if (!serverName) return { name: '', known: false };
  const all = (window.CloudSync && window.CloudSync.getAllWowServers) ? window.CloudSync.getAllWowServers() : [];
  if (all.some(s => s.server === serverName)) return { name: serverName, known: true };
  const mapped = ARMORY_SERVER_SLUGS[serverName.toLowerCase()];
  if (mapped) return { name: mapped, known: true };
  return { name: serverName, known: false };
}

// 解析成功后字段短暂高亮
function flashParsedFields(ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('uc-flash');
    void el.offsetWidth; // 重启动画
    el.classList.add('uc-flash');
    setTimeout(() => el.classList.remove('uc-flash'), 900);
  });
}

// 英雄榜输入框清空按钮显隐
function updateCharArmoryClearBtn() {
  const input = document.getElementById('charArmoryUrl');
  const btn = document.getElementById('charArmoryUrlClear');
  if (input && btn) btn.style.display = input.value ? 'block' : 'none';
}

// 清空英雄榜链接
function clearCharArmoryUrl() {
  const input = document.getElementById('charArmoryUrl');
  if (input) input.value = '';
  updateCharArmoryClearBtn();
}

let lastArmoryWarnValue = ''; // 同一未识别值只提示一次，避免打字过程刷屏
// 解析英雄榜 URL 输入
function parseArmoryUrlInput() {
  const url = document.getElementById('charArmoryUrl').value.trim();
  updateCharArmoryClearBtn();
  if (!url) { lastArmoryWarnValue = ''; return; }

  const parsed = parseArmoryUrl(url);
  if (!parsed || !parsed.characterName) {
    // 仅对看似完整的链接提示一次，输入中间态不打扰
    if (url.startsWith('http') && url.length >= 25 && lastArmoryWarnValue !== url) {
      lastArmoryWarnValue = url;
      showToast('未识别链接格式，请手动输入', 'warning');
    }
    return;
  }
  lastArmoryWarnValue = '';

  if (parsed.characterName) document.getElementById('charName').value = parsed.characterName;
  if (parsed.region) document.getElementById('charRegion').value = parsed.region;
  let serverDisplay = '';
  let serverKnown = true;
  if (parsed.serverName) {
    const mapped = mapArmoryServerName(parsed.serverName);
    serverDisplay = mapped.name;
    serverKnown = mapped.known;
    document.getElementById('charServer').value = mapped.name;
  }
  flashParsedFields(['charName', 'charServer']);
  if (parsed.serverName && !serverKnown) {
    showToast(`已解析：${parsed.characterName} · ${serverDisplay}（服务器未收录，已保留原值，请手动核对）`, 'warning');
  } else {
    showToast(`已解析：${parsed.characterName} · ${serverDisplay || '未知服务器'}`, 'success');
  }
}

// 任务书 #24-补丁2①：专精改站内标准下拉——未选职业禁用+占位；选职业后填充全量专精（getGameSpecs）；换职业重建即清空旧值
function onCharClassChange() {
  const cls = document.getElementById('charClass').value;
  const specSel = document.getElementById('charSpec');
  if (!specSel) return;
  const specs = cls ? getGameSpecs(cls) : [];
  specSel.innerHTML = cls
    ? '<option value="">请选择专精</option>' + specs.map(s => `<option value="${s}">${s}</option>`).join('')
    : '<option value="">请先选择职业</option>';
  specSel.disabled = !cls;
}

// 任务书 #24-补丁2②：从插件导出文件（游戏内 /wjdc me → character.json）导入角色档案
// 字段口径以 scripts/wjdc_convert.py 的 character.json 产物为准，禁止自造字段名；只填表单不写库，保存链路不变
function importCharacterJson(input) {
  const file = input.files && input.files[0];
  input.value = ''; // 复位，允许重复选择同一文件
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(reader.result);
    } catch (e) {
      showToast('文件不是有效的 JSON，请使用插件 /wjdc me 导出的 character.json', 'error');
      return;
    }
    if (!data || typeof data !== 'object' || !data.character_name || !data.server_name) {
      showToast('文件格式不正确：缺少 character_name / server_name 字段（应为 /wjdc me 导出的 character.json），可手动填写', 'error');
      return;
    }
    // 区域：插件导出 CN/US/EU/KR/TW → 表单三档
    const regionMap = { CN: 'CN', KR: 'Asia', TW: 'Asia', Asia: 'Asia', US: 'US-EU', EU: 'US-EU', 'US-EU': 'US-EU' };
    // 阵营：插件导出本地化「联盟/部落」→ 表单 Alliance/Horde
    const factionMap = { '联盟': 'Alliance', '部落': 'Horde', Alliance: 'Alliance', Horde: 'Horde' };
    document.getElementById('charArmoryUrl').value = ''; // armory_url 恒空（#26 约定），清空防误带旧链接
    updateCharArmoryClearBtn();
    document.getElementById('charName').value = data.character_name || '';
    document.getElementById('charServer').value = data.server_name || '';
    document.getElementById('charRegion').value = regionMap[data.server_region] || 'CN';
    document.getElementById('charFaction').value = factionMap[data.faction] || '';
    // 职业：命中下拉选项才带入，否则留空手选
    const classSel = document.getElementById('charClass');
    const classOk = [...classSel.options].some(o => o.value && o.value === data.class);
    classSel.value = classOk ? data.class : '';
    onCharClassChange(); // 重建专精下拉（含清空）
    // 专精：合法值带入，非法值清空并提示（提示延后到成功 toast 之后，避免被覆盖）
    let specWarn = '';
    if (classOk && data.spec) {
      if (getGameSpecs(data.class).includes(data.spec)) {
        document.getElementById('charSpec').value = data.spec;
      } else {
        specWarn = `专精「${data.spec}」不在「${data.class}」专精列表中，已清空请手选`;
      }
    }
    document.getElementById('charLevel').value = data.level || '';
    document.getElementById('charItemLevel').value = data.item_level || '';
    document.getElementById('charRace').value = data.race || '';
    document.getElementById('charGuild').value = data.guild_name || '';
    flashParsedFields(['charName', 'charServer', 'charRegion', 'charFaction', 'charClass', 'charSpec', 'charLevel', 'charItemLevel', 'charRace', 'charGuild']);
    showToast(`已导入：${data.character_name} · ${data.server_name}`, 'success');
    if (specWarn) showToast(specWarn, 'warning');
  };
  reader.onerror = () => showToast('文件读取失败，请重试', 'error');
  reader.readAsText(file, 'utf-8');
}

// 解析英雄榜 URL
function parseArmoryUrl(url) {
  if (!url) return null;
  
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();
    
    // 判断区域
    let region = 'CN';
    if (hostname.includes('.blizzard.cn') || hostname.includes('battlenet.com.cn')) {
      region = 'CN';
    } else if (hostname.includes('.blizzard.com')) {
      region = 'US-EU';
    }
    
    // 获取路径和 hash
    let path = urlObj.pathname;
    const hash = urlObj.hash ? urlObj.hash.substring(1) : '';
    
    // 合并路径和 hash 进行处理
    const fullPath = hash ? path + '/' + hash : path;
    const pathParts = fullPath.split('/').filter(p => p);
    
    // 支持多种 URL 格式：
    // 1. /character-profile/服务器/角色名
    // 2. /character/#服务器/角色名
    // 3. /character-profile/区域/服务器/角色名
    
    let serverName = '';
    let characterName = '';
    
    // 查找 character 或 character-profile 关键字
    const charIndex = pathParts.findIndex(p => p === 'character' || p === 'character-profile');
    
    if (charIndex !== -1) {
      const remaining = pathParts.slice(charIndex + 1);
      
      // 移除可能的区域标识
      let startIdx = 0;
      if (remaining[0] && ['us', 'eu', 'kr', 'tw', 'cn'].includes(remaining[0].toLowerCase())) {
        startIdx = 1;
      }
      
      // 提取服务器和角色名
      if (remaining.length >= startIdx + 2) {
        serverName = decodeURIComponent(remaining[startIdx]);
        characterName = decodeURIComponent(remaining[startIdx + 1]);
      } else if (remaining.length === startIdx + 1) {
        characterName = decodeURIComponent(remaining[startIdx]);
      }
    }
    
    if (!serverName && !characterName) return null;
    
    return { region, serverName, characterName };
  } catch (e) {
    return null;
  }
}

// 保存角色
let personalCharacterSaving = false;
let personalCharacterSaveOwner = null;
const personalCharacterDeleting = new Set();
async function saveCharacter() {
  const ownerId = CloudSync.getCachedUser()?.id;
  if (personalCharacterSaving && personalCharacterSaveOwner === ownerId) return;
  if (!ownerId) { showToast('请先登录后管理个人角色', 'warning'); return; }
  const current = () => CloudSync.getCachedUser()?.id === ownerId;
  personalCharacterSaving = true; personalCharacterSaveOwner = ownerId;
  const button = document.querySelector('#addCharacterModal [onclick="saveCharacter()"]');
  if (button) { button.disabled = true; button.textContent = '保存中…'; }
  try {
  const characterData = {
    character_name: document.getElementById('charName').value.trim(),
    server_name: document.getElementById('charServer').value.trim(),
    server_region: document.getElementById('charRegion').value,
    armory_url: document.getElementById('charArmoryUrl').value.trim(),
    faction: document.getElementById('charFaction').value,
    class: document.getElementById('charClass').value,
    spec: document.getElementById('charSpec').value.trim(),
    level: parseInt(document.getElementById('charLevel').value) || null,
    item_level: parseInt(document.getElementById('charItemLevel').value) || null,
    race: document.getElementById('charRace').value.trim(),
    guild_name: document.getElementById('charGuild').value.trim()
  };
  
  if (!characterData.character_name || !characterData.server_name) {
    showToast('请填写角色名称和服务器', 'warning');
    return;
  }

  // REQ-002②：同一服务器内角色名唯一，不同服务器允许重名
  try {
    const existingChars = await window.CloudSync.getUserCharacters();
    const dup = (existingChars || []).some(c =>
      c.server_name === characterData.server_name && c.character_name === characterData.character_name
    );
    if (dup) {
      showToast(`服务器「${characterData.server_name}」已存在同名角色「${characterData.character_name}」`, 'warning');
      return;
    }
  } catch (e) {
    console.error('角色查重失败:', e);
    // 查重失败不阻断保存，由数据库唯一索引兜底
  }

  try {
    if (!current()) return;
    await window.CloudSync.saveUserCharacter(characterData);
    if (!current()) return;
    closeModal('addCharacterModal');
    await loadUserCharacters();
  } catch (e) {
    if (current()) showToast('保存失败：' + e.message, 'error');
  }
  } finally {
    if (personalCharacterSaveOwner === ownerId) { personalCharacterSaving = false; personalCharacterSaveOwner = null; }
    if (current() && button) { button.disabled = false; button.textContent = '保存角色'; }
  }
}

// 删除角色
async function deleteCharacter(characterId) {
  const ownerId = CloudSync.getCachedUser()?.id;
  if (!ownerId) { showToast('请先登录后管理个人角色', 'warning'); return; }
  const key = ownerId + ':' + characterId;
  if (personalCharacterDeleting.has(key)) return;
  if (!confirm('仅从你的个人角色列表移除该角色，不会解除公会认领，也不会删除团队考勤或装备记录。确定移除吗？')) return;
  personalCharacterDeleting.add(key);
  try {
    await window.CloudSync.deleteUserCharacter(characterId);
    if (CloudSync.getCachedUser()?.id === ownerId) await loadUserCharacters();
  } catch (e) {
    if (CloudSync.getCachedUser()?.id === ownerId) showToast('删除失败：' + e.message, 'error');
  } finally { personalCharacterDeleting.delete(key); }
}

// BUG-149：列表和未读数各自只采纳最近一次请求。换号时立即清掉上个账号的内容。
let notificationListVersion = 0;
let notificationBadgeVersion = 0;
function renderNotificationBadge(count) {
  const dot = document.getElementById('navNotifDot');
  if (dot) {
    dot.classList.toggle('show', count > 0);
    dot.title = count ? '有 ' + count + ' 条未读通知' : '';
  }
  const badge = document.getElementById('notifBadge');
  if (badge) {
    badge.textContent = String(count);
    badge.style.display = count ? 'inline-block' : 'none';
  }
}

function resetNotificationInbox() {
  notificationListVersion++;
  notificationBadgeVersion++;
  if (document.querySelector('#userCenterModal.show .uc-tab.active[data-tab="notifications"]')) {
    closeModal('userCenterModal');
  }
  document.getElementById('notificationList')?.replaceChildren();
  renderNotificationBadge(0);
}

async function refreshNotificationBadge() {
  const version = ++notificationBadgeVersion;
  const ownerId = window.CloudSync?.getCachedUser()?.id;
  if (!ownerId) return renderNotificationBadge(0);
  try {
    const count = await CloudSync.getUnreadNotificationCount();
    if (version === notificationBadgeVersion && ownerId === CloudSync.getCachedUser()?.id) {
      renderNotificationBadge(count);
    }
  } catch (e) {
    console.warn('未能更新通知数量', e);
  }
}

// 加载通知列表
async function loadNotifications() {
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const container = document.getElementById('notificationList');
  if (!container) return;
  const ownerId = window.CloudSync?.getCachedUser()?.id;
  if (!ownerId) return resetNotificationInbox();
  const version = ++notificationListVersion;
  const badgeVersion = ++notificationBadgeVersion;
  const current = () => version === notificationListVersion && ownerId === CloudSync.getCachedUser()?.id;
  try {
    const limit = 50;
    const notifications = await window.CloudSync.getNotifications(limit);
    if (!current()) return;
    // 公会最多返回 50 条、家宅最多 100 条。可能截断时才另查总数。
    if (badgeVersion === notificationBadgeVersion) {
      if (notifications.length >= limit) refreshNotificationBadge();
      else renderNotificationBadge(notifications.filter(n => !n.is_read).length);
    }
    if (notifications.length === 0) {
      container.innerHTML = '<p class="uc-empty">暂无通知</p>';
      return;
    }
    
    const typeIcons = {
      'member_join': '👋',
      'member_leave': '👋',
      'role_change': '🔑',
      'guild_invite': '✉️'
    };
    
    container.innerHTML = notifications.map(n => {
      const timeStr = new Date(n.created_at).toLocaleString('zh-CN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      const pendingInvite = n.type === 'guild_invite' && !n.is_read;
      const readAction = n.is_read || pendingInvite ? '' : `onclick="markNotificationRead('${n.id}')"`;
      return `
        <div class="uc-notification-item ${n.is_read ? 'read' : 'unread'}" ${readAction}>
          <div class="uc-notification-header">
            <span class="uc-notification-title">${typeIcons[n.type] || '📢'} ${escapeHtml(n.title)}</span>
            <span class="uc-notification-time">${timeStr}</span>
          </div>
          <div class="uc-notification-message">${escapeHtml(n.message)}</div>
          ${pendingInvite ? `
            <div class="uc-notification-actions">
              <button class="uc-btn uc-btn-primary" onclick="acceptGuildInvite('${n.guild_id}', '${n.id}')">接受邀请</button>
              <button class="uc-btn uc-btn-secondary" onclick="declineGuildInvite('${n.id}')">拒绝</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  } catch (e) {
    if (!current()) return;
    console.error('加载通知失败:', e);
    container.innerHTML = '<div class="uc-empty"><p role="status">通知暂时无法加载</p>' +
      '<button class="uc-btn uc-btn-secondary" type="button" onclick="loadNotifications()">重新加载</button></div>';
  }
}

// 公会邀请仍由接受/拒绝流程处理，全部已读不包含待处理邀请。
async function updateNotificationRead(write) {
  const ownerId = CloudSync.getCachedUser()?.id;
  if (!ownerId) return;
  try {
    if (!await write()) throw new Error('已读状态未确认');
  } catch (e) {
    if (ownerId !== CloudSync.getCachedUser()?.id) return;
    console.error('标记已读失败:', e);
    showToast('未能确认已读状态，请重试', 'error');
  }
  if (ownerId === CloudSync.getCachedUser()?.id) await loadNotifications();
}

function markNotificationRead(notificationId) {
  return updateNotificationRead(() => CloudSync.markNotificationRead(notificationId));
}

function markAllNotificationsRead() {
  return updateNotificationRead(() => CloudSync.markAllNotificationsRead());
}

// 接受公会邀请
async function acceptGuildInvite(guildId, notificationId) {
  try {
    await window.CloudSync.joinGuildById(guildId, notificationId);
    await loadNotifications();
    showAppView();
    // 任务书 #59 WP1：接受邀请入会成功落仪表盘（同建会/邀请码入会见衔）
    iaSyncTopRight();
    iaSetHash('#/team/dashboard');
    iaApplyRoute();
    // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
    if (window.WBTrack) WBTrack.event('guild_join');
  } catch (e) {
    alert('加入失败：' + e.message);
  }
}

// 拒绝公会邀请
async function declineGuildInvite(notificationId) {
  try {
    await markNotificationRead(notificationId);
  } catch (e) {
    console.error('操作失败:', e);
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
  // 云端同步 - 异步不阻塞
  if (window.CloudSync && window.CloudSync.isCloudMode()) {
    // 延迟同步，避免频繁写入
    clearTimeout(window._cloudSyncTimer);
    window._cloudSyncTimer = setTimeout(() => {
      syncAllToCloud();
    }, 500);
  }
}

// 全量同步到云端（用于批量操作后）
async function syncAllToCloud() {
  if (!window.CloudSync || !window.CloudSync.isCloudMode()) return;
  try {
    // V2.1 修复：不再直接重新加载云端数据覆盖本地，避免刚保存的本地数据被旧云端数据覆盖
    // 单个编辑操作已通过 cloudCrud 实时同步到云端
    // 如需拉取其他会话的最新数据，请刷新页面或切换公会
    console.log('全量同步跳过，避免覆盖本地未同步完成的数据');
  } catch (e) {
    console.error('全量同步失败', e);
  }
}

// V2.1 数据架构稳定修复：统一 CRUD 严格数据流
// Supabase 是唯一主数据源；localStorage 仅作缓存；JSON 仅作备份/迁移。
// 流程：写入 DB -> 重新读取 DB -> 更新 appData -> 渲染
async function cloudCrud(dataType, operation, payload, options = {}) {
  const { renderFn, onSuccess, onError, reloadTypes, silentError = false } = options;
  const perfT0 = performance.now(); // 任务书 #10：写路径前端计时

  try {
    // 1. 写入主数据源（Supabase）
    await window.CloudSync.saveCloudData(dataType, operation, payload);
    const perfWrite = performance.now();

    // 2. 重新读取数据库最新状态并更新 appData
    const refreshed = await window.CloudSync.reloadData(dataType, payload);
    if (dataType === 'resourceAdmin' || dataType === 'portalAdmin') return {success:true,row:refreshed};
    // 战报由管理端逐条回读核对，不缓存私有草稿或预览凭据。
    if (dataType === 'guildBattleReport' || dataType === 'guildRecruitment' || dataType === 'guildRoles') return { success: true, row: refreshed };
    // 作者的原始蓝图仅用于本次编辑，单条云端回读后返回，不写进公会缓存。
    if (dataType === 'housingBuild' || dataType === 'housingBuildSupply' || dataType === 'decorEngagement' || dataType === 'housingCommunity') return { success: true, row: refreshed };
    const typesToReload = reloadTypes || [];
    for (const t of typesToReload) {
      await window.CloudSync.reloadData(t);
    }

    // 3. 缓存到 localStorage（仅作为缓存）
    saveData();

    // 3.5 BUG-080 哨兵（任务书 #47 WP4，运营裁定 b 先行）：写后自检——reload 后缓存必须已含新值，
    // 不满足自动二次 reload + console 告警（verify 断言触发/不触发两态）；二次仍不一致升级 error
    if (!cloudCrudSentinelCheck(dataType, operation, payload)) {
      console.warn(`[BUG-080 哨兵] cloudCrud ${dataType}/${operation} 写后缓存未含新值，自动二次 reload`);
      await window.CloudSync.reloadData(dataType);
      saveData();
      if (!cloudCrudSentinelCheck(dataType, operation, payload)) {
        console.error(`[BUG-080 哨兵] ${dataType}/${operation} 二次 reload 后缓存仍不一致（id=${payload && payload.id}）`);
      }
    }
    const perfReload = performance.now();

    // 4. 渲染当前模块
    if (typeof renderFn === 'function') renderFn();
    if (typeof onSuccess === 'function') onSuccess();
    const perfEnd = performance.now();
    console.debug(`[perf] cloudCrud ${dataType}/${operation} write=${Math.round(perfWrite - perfT0)}ms reload=${Math.round(perfReload - perfWrite)}ms render=${Math.round(perfEnd - perfReload)}ms total=${Math.round(perfEnd - perfT0)}ms`);
    return { success: true };
  } catch (e) {
    console.error(`cloudCrud 失败 [${dataType}/${operation}]:`, e);
    if (!silentError) showToast('保存失败: ' + (e.message || '未知错误'), 'error');
    if (typeof onError === 'function') onError(e);
    throw e;
  }
}

// V2.1 数据持久化稳定性（兼容旧调用，已委托给 cloudCrud）
async function syncToCloudAndReload(dataType, operation, item, extra, renderFn) {
  return cloudCrud(dataType, operation, item, { renderFn });
}

// ---- BUG-080 哨兵校验函数（任务书 #47 WP4）----
// 校验口径（宁稳勿误报）：add=新 id 在集合；delete=id 已消失；update=id 在集合且 payload 中与行
// 同名的标量键值逐一相等（对象/数组键如 attendees/off_specs/item_stats 因前后端结构映射差异不比对，
// payload 缺 id 或未知数据类型不校验）。appData 集合映射：members/loots/wishlist(s)/activities。
function cloudCrudSentinelCheck(dataType, operation, payload) {
  if(dataType==='people')return operation==='ensure'?appData.members.filter(m=>!isDepartedStatus(m.status)).every(m=>m.person_id):!!payload.result?.id&&payload.memberIds.every(id=>appData.members.find(m=>m.id===id)?.person_id===payload.result.id);
  if(dataType==='personAttendance')return payload.rows.every(row=>appData.activities.find(a=>a.id===payload.activityId)?.person_attendees?.some(a=>a.person_id===row.person_id&&a.status===row.status&&JSON.stringify((a.characters||[]).map(c=>c.id).sort())===JSON.stringify([...new Set(row.character_ids||[])].sort())));
  if(operation==='batchAllocate')return Array.isArray(payload.result?.results)&&payload.result.results.filter(r=>r.ok).every(r=>appData.loots.some(l=>l.id===r.id&&l.source_drop_id===r.sourceDropId));
  if(operation==='batchReview')return Array.isArray(payload.result?.results)&&payload.result.results.filter(r=>r.ok).every(r=>appData.lootDrops.some(l=>l.id===r.sourceDropId&&l.review_status==='confirmed'));
  const coll = dataType === 'members' ? appData.members
    : dataType === 'loots' ? appData.loots
    : (dataType === 'wishlist' || dataType === 'wishlists') ? appData.wishlist
    : dataType === 'activities' ? appData.activities
    : dataType === 'lootDrops' ? appData.lootDrops : null;
  if (dataType === 'lootDrops' && operation === 'submit') {
    const ids = payload.result?.ids;
    if (!Array.isArray(coll) || !Array.isArray(ids) || ids.length !== payload.rows.length) return false;
    const visible = new Set(coll.map(row => row.id));
    return ids.every(id => typeof id === 'string' && visible.has(id));
  }
  if (!Array.isArray(coll)) return true;
  const id = payload && payload.id;
  if (!id) return true;
  const row = coll.find(r => r.id === id);
  if (operation === 'delete') return !row;
  if (!row) return false;
  if (operation === 'add') return true;
  if (operation !== 'update') return true;
  for (const k of Object.keys(payload)) {
    if (k === 'id') continue;
    const v = payload[k];
    if (v === undefined || v === null || typeof v === 'object') continue;
    if (k in row && row[k] !== v) return false;
  }
  return true;
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function formatDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ==================== 认证与公会管理 ====================

// 显示认证错误
function showAuthError(msg) {
  const el = document.getElementById('authError');
  if (el) { el.textContent = msg; el.style.color = ''; } // 颜色复位，避免盖过 REQ-096 成功级提示的覆写
}

// REQ-096：登录页成功级提示（改密强制重新登录等场景），复用 authError 元素、绿色语义
function showAuthNotice(msg) {
  const el = document.getElementById('authError');
  if (el) { el.textContent = msg; el.style.color = 'var(--success)'; }
}

// BUG-009：Supabase Auth 英文错误 → 中文提示映射
function mapAuthError(e) {
  if (window.AuthEmailUI?.enabled()) return window.AuthEmailUI.message(e);
  const msg = (e && (e.message || e.error_description || e.msg)) || '';
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) return '邮箱或密码错误';
  if (lower.includes('user already registered')) return '该邮箱已注册，请直接登录';
  if (lower.includes('email not confirmed')) return '邮箱尚未验证，请先完成邮箱验证';
  if (lower.includes('password') && (lower.includes('at least') || lower.includes('too short') || lower.includes('weak'))) return '密码不符合要求（至少 8 位）'; // BUG-075：对齐 gotrue GOTRUE_PASSWORD_MIN_LENGTH=8
  if (lower.includes('unable to validate email') || lower.includes('invalid email') || lower.includes('email address') && lower.includes('invalid')) return '邮箱格式不正确';
  if (lower.includes('signups not allowed') || lower.includes('signup') && lower.includes('disabled')) return '当前未开放注册，请联系管理员';
  if (lower.includes('for security purposes') || lower.includes('rate limit') || lower.includes('too many requests')) return '操作过于频繁，请稍后再试';
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('load failed')) return '网络连接失败，请检查网络后重试';
  return msg || '操作失败，请重试';
}

// 显示登录表单
function showLoginForm() {
  window.AuthEmailUI?.navigate().catch(() => {});
  document.getElementById('authLoginForm').style.display = '';
  document.getElementById('authRegisterForm').style.display = 'none';
  document.getElementById('authGuildForm').style.display = 'none';
  resetAuthButtons(); // BUG-044：回登录表单统一复位按钮与提示
}

// 显示注册表单
function showRegisterForm() {
  window.AuthEmailUI?.navigate().catch(() => {});
  document.getElementById('authLoginForm').style.display = 'none';
  document.getElementById('authRegisterForm').style.display = '';
  document.getElementById('authGuildForm').style.display = 'none';
  showAuthError('');
}

// 显示公会选择表单
function showGuildForm() {
  resetAuthButtons(); // BUG-044：退出公会等路径落到公会表单时，登录/注册按钮一并复位
  // 确保认证遮罩层显示
  const authOverlay = document.getElementById('authOverlay');
  if (authOverlay) authOverlay.style.display = 'flex';
  // 隐藏登录/注册表单，显示公会表单
  const loginForm = document.getElementById('authLoginForm');
  const registerForm = document.getElementById('authRegisterForm');
  const guildForm = document.getElementById('authGuildForm');
  if (loginForm) loginForm.style.display = 'none';
  if (registerForm) registerForm.style.display = 'none';
  if (guildForm) guildForm.style.display = '';
  showAuthError('');
}

// BUG-044（任务书 #13-补丁2）：登录/注册按钮状态机——任何路径不得把按钮卡在"登录中..."
function authSetBusy(form, busy) {
  const btn = document.getElementById(form === 'register' ? 'authRegisterBtn' : 'authLoginBtn');
  if (!btn) return;
  if (busy) {
    btn.dataset.originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = form === 'register' ? '注册中...' : '登录中...';
  } else {
    btn.disabled = false;
    btn.textContent = btn.dataset.originalText || (form === 'register' ? '注册' : '登录');
  }
}
// 回到登录页/切换表单时统一复位（退出公会、退出登录、表单切换均覆盖）
function resetAuthButtons() {
  authSetBusy('login', false);
  authSetBusy('register', false);
  if (typeof updatePwGate === 'function') updatePwGate('reg'); // REQ-094：复位后按强度规则重估注册提交门
  showAuthError('');
}
window.resetAuthButtons = resetAuthButtons; // cloud.js showAuthView 回登录页时调用

// ==================== REQ-094（任务书 #29 WP1）：密码强度 ====================
// 规则：≥8 位、必须同时含字母与数字、拦截 top-20 常见弱密码。
// 同一套校验 + 三档强度条组件复用注册（reg）与修改密码（uc）两表单。
const WEAK_PASSWORDS = [
  '12345678', '123456789', '1234567890', 'password', 'password1', 'qwerty123', 'abc12345', 'abcd1234',
  'qq123456', '11111111', '00000000', 'iloveyou', '123123123', 'admin123', 'letmein123', 'wow123456',
  'a12345678', '87654321', '66668888', '52013145'
];
// 返回 '' = 合规可提交；否则为就地中文提示文案
function passwordRuleError(pw) {
  if (!pw) return '请输入密码';
  if (pw.length < 8) return '密码至少 8 位';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return '密码需同时包含字母和数字';
  if (WEAK_PASSWORDS.includes(pw.toLowerCase())) return '该密码过于常见，请更换更安全的密码';
  return '';
}
// 三档：1=弱（不合规）2=中（合规）3=强（合规且 ≥10 位且大小写混合或含符号）
function passwordStrengthLevel(pw) {
  if (!pw) return 0;
  if (passwordRuleError(pw)) return 1;
  const mixedCase = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  return (pw.length >= 10 && (mixedCase || hasSymbol)) ? 3 : 2;
}
function updatePwStrength(scope) {
  const input = document.getElementById(scope === 'reg' ? 'regPassword' : 'ucPwNew');
  const box = document.getElementById(scope + 'PwStrength');
  const fill = document.getElementById(scope + 'PwStrengthFill');
  const text = document.getElementById(scope + 'PwStrengthText');
  if (!input || !box || !fill || !text) return;
  const pw = input.value;
  if (!pw) {
    box.style.display = 'none';
    updatePwGate(scope);
    return;
  }
  box.style.display = '';
  const lv = passwordStrengthLevel(pw);
  const styles = {
    1: ['弱', 'var(--danger)', '33%'],
    2: ['中', 'var(--warning)', '66%'],
    3: ['强', 'var(--success)', '100%']
  };
  const [label, color, width] = styles[lv];
  fill.style.width = width;
  fill.style.backgroundColor = color;
  const ruleErr = passwordRuleError(pw);
  text.textContent = lv === 1 ? `强度：弱（${ruleErr}）` : `强度：${label}`;
  text.style.color = color;
  updatePwGate(scope);
}
// 提交门：密码非空且不合规时禁用提交（空密码保留原点击报错路径）
function updatePwGate(scope) {
  if (scope === 'reg') {
    const btn = document.getElementById('authRegisterBtn');
    const pw = document.getElementById('regPassword');
    if (btn && pw) btn.disabled = !!pw.value && !!passwordRuleError(pw.value);
  } else {
    const btn = document.getElementById('ucPwSubmitBtn');
    const pw = document.getElementById('ucPwNew');
    if (btn && pw) btn.disabled = !!pw.value && !!passwordRuleError(pw.value);
  }
}

// 登录
async function handleLogin() {
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!email || !password) { showAuthError('请填写邮箱和密码'); return; }

  try {
    authSetBusy('login', true); // 防重复提交
    showAuthError('');
    await window.CloudSync.signIn(email, password);
    // BUG-045（任务书 #13-补丁3）：登录等待期间用户可能已走退出流程（如弹窗内退出登录），
    // 迟到的 showAppView 会把登录页盖回"已退出的公会页"——落地视图前校验会话仍在
    const token = await window.CloudSync.getAccessToken();
    if (!token) {
      authSetBusy('login', false);
      window.CloudSync.showAuthView();
      return;
    }
    // 检查是否有公会
    const guilds = window.CloudSync.getUserGuilds();
    showAuthError(''); // 成功路径清除瞬时状态，视图随后切换
    if (returnToPublicEntry()) return;
    if (guilds.length === 0) {
      // 任务书 #59 WP1：登录无公会不再强制公会表单——进登录态壳，团队 tab 落引导卡；
      // 当前 hash 有效则尊重（D2 组单登录往返），无 hash 默认 '#/home'
      iaEnterShell();
      updateCloudUI();
      updatePermissionUI();
      loadData();
      iaSyncTopRight();
      iaApplyRoute();
    } else {
      // 恢复公会上下文后，按当前地址打开首页或指定页面。
      showAppView();
      iaSyncTopRight();
      iaApplyRoute();
    }
    authSetBusy('login', false); // 复位，供下次回到登录页时处于初始态
  } catch (e) {
    authSetBusy('login', false); // 失败复位 + 错误提示
    showAuthError(mapAuthError(e) || '登录失败');
  }
}

// 注册
async function handleRegister() {
  if (window.AuthEmailUI?.enabled()) return window.AuthEmailUI.register();
  const displayName = document.getElementById('regDisplayName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!email || !password) { showAuthError('请填写邮箱和密码'); return; }
  // REQ-094（任务书 #29 WP1）：强度规则兜底校验（与实时门禁同一口径，防绕过禁用态直点）
  // REQ-104（任务书 #34 WP1）：前端校验失败 → 注册密码框抖动
  const pwRuleErr = passwordRuleError(password);
  if (pwRuleErr) { showAuthError(pwRuleErr); shakePwField(document.getElementById('regPassword')); return; }

  try {
    authSetBusy('register', true); // 防重复提交
    showAuthError('');
    await window.CloudSync.signUp(email, password, displayName);
    // BUG-045：同 handleLogin，注册等待期间会话若已失效则不落视图
    const regToken = await window.CloudSync.getAccessToken();
    if (!regToken) {
      authSetBusy('register', false);
      window.CloudSync.showAuthView();
      return;
    }
    // 注册后一定没有公会——任务书 #59 WP2（D4/REQ-134① 注册解耦）：不再强制建会/入会，
    // 直落导航页（与 handleLogin 无公会分支同套动作；建会/入会入口收进团队管理引导卡）
    showAuthError('');
    // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
    if (window.WBTrack) WBTrack.event('user_register');
    if (returnToPublicEntry()) return;
    iaEnterShell();
    updateCloudUI();
    updatePermissionUI();
    loadData();
    iaSyncTopRight();
    if (!RaidReview.matches(location.hash)) iaSetHash('#/home');
    iaApplyRoute();
    authSetBusy('register', false);
    updatePwGate('reg'); // REQ-094：复位后按强度规则重估提交门
  } catch (e) {
    authSetBusy('register', false);
    updatePwGate('reg'); // REQ-094：同上
    showAuthError(mapAuthError(e) || '注册失败');
    if (isWeakPassword422(e)) shakePwField(document.getElementById('regPassword')); // REQ-104：服务端 422 → 密码框
  }
}

// 服务器搜索（全区域）
function getAllServers() {
  const servers = window.CloudSync.getWowServers();
  const all = [];
  for (const region in servers) {
    if (servers[region]) {
      servers[region].forEach(name => all.push({ name, region }));
    }
  }
  return all;
}

function searchAllServers(query) {
  const filter = query.trim().toLowerCase();
  if (!filter) return getAllServers();
  return getAllServers().filter(s => s.name.toLowerCase().includes(filter));
}

function showServerDropdown() {
  const dropdown = document.getElementById('serverDropdown');
  if (dropdown) {
    filterServerList();
    dropdown.style.display = 'block';
  }
}

function hideServerDropdown() {
  setTimeout(() => {
    const dropdown = document.getElementById('serverDropdown');
    if (dropdown) dropdown.style.display = 'none';
  }, 200);
}

function filterServerList() {
  const input = document.getElementById('serverNameInput');
  const dropdown = document.getElementById('serverDropdown');
  if (!input || !dropdown) return;
  const filter = input.value.trim().toLowerCase();
  dropdown.innerHTML = '';
  
  const results = searchAllServers(filter);
  
  // 如果只有一个精确匹配，自动关联区域
  const exactMatches = results.filter(s => s.name.toLowerCase() === filter);
  if (exactMatches.length === 1) {
    const match = exactMatches[0];
    const regionSelect = document.getElementById('serverRegion');
    if (regionSelect && regionSelect.value !== match.region) {
      regionSelect.value = match.region;
    }
  }
  
  if (results.length === 0) {
    if (filter) {
      const item = document.createElement('div');
      item.className = 'autocomplete-item';
      item.textContent = '使用：' + input.value.trim();
      item.style.color = '#f0c060';
      item.onclick = () => { dropdown.style.display = 'none'; };
      dropdown.appendChild(item);
    } else {
      dropdown.innerHTML = '<div class="autocomplete-item disabled">输入服务器名称搜索</div>';
    }
    return;
  }
  
  results.forEach(({ name, region }) => {
    const item = document.createElement('div');
    item.className = 'autocomplete-item';
    item.innerHTML = '<span>' + name + '</span><span style="color:#6e7681;font-size:11px;margin-left:8px;">' + region + '</span>';
    item.onclick = () => {
      input.value = name;
      const regionSelect = document.getElementById('serverRegion');
      if (regionSelect) regionSelect.value = region;
      dropdown.style.display = 'none';
    };
    dropdown.appendChild(item);
  });
  
  // 添加自定义输入选项
  if (filter && results.every(r => r.name.toLowerCase() !== filter)) {
    const item = document.createElement('div');
    item.className = 'autocomplete-item';
    item.textContent = '使用：' + input.value.trim();
    item.style.color = '#f0c060';
    item.onclick = () => { dropdown.style.display = 'none'; };
    dropdown.appendChild(item);
  }
}

function toggleManualServer() {}

// 创建公会
async function handleCreateGuild() {
  const nameEl = document.getElementById('newGuildName');
  const name = nameEl ? nameEl.value.trim() : '';
  if (!name) { showAuthError('请输入公会名称'); return; }

  const serverInput = document.getElementById('serverNameInput');
  const regionSelect = document.getElementById('serverRegion');
  const serverName = serverInput ? serverInput.value.trim() : '';
  const serverRegion = regionSelect ? regionSelect.value : '';

  try {
    showAuthError('创建中...');
    await window.CloudSync.createGuild(name, serverName, serverRegion);
    showAppView();
    // 任务书 #59 WP1：建会成功从引导卡/公会表单落仪表盘（无此步会滞留 team-guide）
    iaSyncTopRight();
    iaSetHash('#/team/dashboard');
    iaApplyRoute();
    // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
    if (window.WBTrack) WBTrack.event('guild_create');
  } catch (e) {
    showAuthError('创建失败：' + (e.message || '未知错误'));
  }
}

// 加入公会（任务书 #59 WP2：接受可选 codeOverride——遮罩表单按钮照旧无参调读 #joinInviteCode；
// 引导卡按钮传 iaGuideInviteCode 值。引导卡场景遮罩未开、showAuthError 不可见，提示口径 = showToast）
async function handleJoinGuild(codeOverride, returnToClaims = false) {
  const fromGuide = typeof codeOverride === 'string';
  const code = (fromGuide ? codeOverride : document.getElementById('joinInviteCode').value).trim().toUpperCase();
  if (!code) {
    if (fromGuide) showToast('请输入邀请码', 'warning'); else showAuthError('请输入邀请码');
    return;
  }

  const guideBtn = fromGuide ? document.getElementById('iaGuideJoinBtn') : null;
  try {
    if (fromGuide) { if (guideBtn) { guideBtn.disabled = true; guideBtn.textContent = '加入中...'; } }
    else showAuthError('加入中...');
    await window.CloudSync.joinGuild(code);
    showAppView();
    // 任务书 #59 WP1：入会成功从引导卡/公会表单落仪表盘
    iaSyncTopRight();
    iaSetHash(returnToClaims ? '#/personal/claims' : '#/team/dashboard');
    iaApplyRoute();
    // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
    if (window.WBTrack) WBTrack.event('guild_join');
    return true;
  } catch (e) {
    if (fromGuide) showToast(e.message || '加入失败', 'error');
    else showAuthError(e.message || '加入失败');
  } finally {
    if (guideBtn) { guideBtn.disabled = false; guideBtn.textContent = '加入公会'; }
  }
}

// 账号入口与导航共用资料页。
function openGuildSettings() {
  if (document.getElementById('userCenterModal').classList.contains('show')) {
    requestCloseModal('userCenterModal');
    if (document.getElementById('userCenterModal').classList.contains('show')) return;
  }
  iaGoKey('guild-settings');
}

// 加载公会成员列表
async function loadGuildMembers() {
  return GuildRoles.refreshMembers();
}

// 移除成员
async function handleRemoveMember(membershipId, name) {
  if (!confirm(`确定要移除成员 "${name}" 吗？`)) return;
  try {
    await window.CloudSync.removeGuildMember(membershipId);
    showToast('已移除', 'success');
    await loadGuildMembers();
  } catch (e) {
    showToast('移除失败: ' + e.message, 'error');
  }
}

// 复制邀请码
function copyInviteCode() {
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return;
  navigator.clipboard.writeText(guild.invite_code).then(() => {
    showToast('邀请码已复制', 'success');
  }).catch(() => {
    showToast('复制失败，请手动复制', 'error');
  });
}

// 退出公会（BUG-015：非 owner 入口；退出后不登出，清除公会上下文并回公会入口页）
async function handleLeaveGuild() {
  const membership = window.CloudSync.getCurrentMembership();
  if (!membership) return;
  // owner 退出 = 解散/转让，属另一需求，此处双保险拦截（按钮本就不对 owner 显示）
  if (window.CloudSync.isOwner()) { showToast('会长不能直接退出公会', 'warning'); return; }
  if (!confirm('确定要退出此公会吗？退出后需要重新获得邀请码才能加入。')) return;
  if (!confirm('再次确认：真的要退出吗？')) return;
  try {
    await window.CloudSync.leaveGuild(membership.id);
    // 清除本地会话中的公会上下文
    window.CloudSync.clearCurrentGuild();
    // 重新加载公会列表：仍有其他公会则切到第一个，否则回"创建/加入公会"页
    const guilds = await window.CloudSync.loadUserGuilds();
    if (guilds.length > 0) {
      await window.CloudSync.selectGuild(guilds[0].id);
      // BUG-080 同族实锤（任务书 #47 WP2-#1）：自愈切换公会后必须重渲——selectGuild 已全量换 appData，
      // 不 render 则当前页停留旧公会数据，此时编辑/删除会以新公会 id 走代理（脏操作）
      updateCloudUI();
      updatePermissionUI();
      renderCurrentPage();
      showToast('已退出公会', 'success');
    } else {
      // 任务书 #59 WP1：退出最后一个公会不再盖公会表单遮罩——回登录态壳落 #/home，
      // 团队 tab 落 team-guide 引导卡（其上按钮可再开公会表单）
      iaEnterShell();
      updateCloudUI();
      updatePermissionUI();
      iaSyncTopRight();
      iaSetHash(location.hash === '#/personal/claims' ? '#/personal/claims' : '#/home');
      iaApplyRoute();
      showToast('已退出公会', 'success');
    }
  } catch (e) {
    showToast('退出失败: ' + e.message, 'error');
  }
}

// 打开公会切换器
async function openGuildSwitcher() {
  const guilds = window.CloudSync.getUserGuilds();
  const currentGuild = window.CloudSync.getCurrentGuild();
  const container = document.getElementById('guildSwitcherList');
  if (!container) return;

  const roleLabels = { owner: '会长', editor: '编辑', viewer: '浏览' };

  container.innerHTML = guilds.map(g => {
    let serverInfo = '';
    if (g.server_name) {
      serverInfo = `<div style="font-size:11px;color:var(--text-muted);margin-top:2px">${g.server_region || ''}${g.server_region && g.server_name ? ' - ' : ''}${g.server_name}</div>`;
    }
    return `
    <div class="guild-member-item" style="cursor:pointer;${g.id === currentGuild?.id ? 'background:rgba(240,192,96,0.08);border-color:var(--gold)' : ''}" onclick="handleSwitchGuild('${g.id}')">
      <div class="guild-member-info">
        <div>
          <div class="guild-member-name">${g.name}${g.id === currentGuild?.id ? ' ✓' : ''}</div>
          ${serverInfo}
        </div>
      </div>
      <span class="guild-member-role role-${g.my_role}">${roleLabels[g.my_role] || g.my_role}</span>
    </div>
  `;
  }).join('');

  // 添加退出登录按钮
  container.innerHTML += `
    <div style="padding:16px;border-top:1px solid var(--border-color);margin-top:8px">
      <button class="btn" style="width:100%" onclick="handleSignOut()">退出登录</button>
    </div>
  `;

  openModal('guildSwitcherModal');
}

// 切换公会
async function handleSwitchGuild(guildId) {
  if (guildId !== CloudSync.getCurrentGuild()?.id && !Workspaces.canLeaveProfile()) return;
  try {
    await window.CloudSync.selectGuild(guildId);
    closeModal('guildSwitcherModal');
    renderCurrentPage();
    showToast('已切换公会', 'success');
  } catch (e) {
    showToast('切换失败: ' + e.message, 'error');
  }
}

// 退出登录（全站唯一 logout 路径：头像菜单 / 切换公会弹窗 都走这里）
async function handleSignOut() {
  if (!Workspaces.canLeaveProfile()) return;
  window.__wbUid = null; // REQ-141（任务书 #54 WP1）授权行②：退出清空埋点 uid
  try {
    await window.CloudSync.signOut(); // ①清理登录态（supabase 会话）与公会态（SIGNED_OUT 清空上下文）
  } catch (e) {
    // 接口异常时 supabase-js 仍已清本地会话；此处兜底再保一道
    console.error('退出登录接口异常:', e);
    try { localStorage.removeItem('wow_raid_supabase'); } catch { /* 忽略 */ }
    window.CloudSync.clearCurrentGuild();
  }
  // ②清空 modalStack 所有弹窗（不止切换公会弹窗——任何入口叠开的弹窗一律出栈）
  modalStack.slice().forEach(id => closeModal(id));
  // ③落地视图：任务书 #59 WP1 起汇聚 iaOnSignedOut（游客壳 #/home）；兜底幂等
  // （SIGNED_OUT 事件通常已触发同函数，重复调用无副作用）
  if (typeof window.iaOnSignedOut === 'function') {
    window.iaOnSignedOut();
  } else {
    window.CloudSync.showAuthView();
  }
  // ④按 FIXED-023 状态机复位登录按钮（iaOnSignedOut 内已调，显式再保一道）
  if (typeof resetAuthButtons === 'function') resetAuthButtons();
}

// 显示应用视图（登录后）
function showAppView() {
  if (typeof wclResultCode !== 'undefined' && wclResultCode) setTimeout(async () => { await openUserCenter(); switchUserTab('characters'); }, 0);
  // REQ-141（任务书 #54 WP1）授权行①：会话建立（登录/注册/会话恢复共同落点）写埋点 uid
  window.__wbUid = (window.CloudSync && window.CloudSync.getCachedUser()?.id) || null;
  const authOverlay = document.getElementById('authOverlay');
  const appContainer = document.querySelector('.app-container');
  if (authOverlay) authOverlay.style.display = 'none';
  if (appContainer) appContainer.style.display = '';

  // 更新 UI
  updateCloudUI();
  updatePermissionUI();
  loadData();
  renderCurrentPage();
  // 任务书 #14：登录后加载主数据（并行拉取 + 5s 超时 + 快照兜底，不阻塞界面）
  if (window.MasterData) MasterData.init();
  // 任务书 #42：登录/切公会后加载用户偏好（导航排序/日历密度，不阻塞界面）
  loadUserPreferences();
}

function applyGuildGrantStyles() {
  const grants = GuildRoles.ownRoleInfo()?.permissions || {};
  document.body.dataset.guildGrants = Object.keys(grants).filter(key => grants[key]).join(' ');
  window.GuildBattleEditor?.syncContext();
}

function updatePermissionUI() {
  GuildRoles.scopeChanged();
  applyGuildGrantStyles();
  if (window.CloudSync?.getCurrentGuild() && !GuildRoles.ready()) GuildRoles.load().catch(() => {});
}

window.addEventListener('guild-roles-ready', () => {
  applyGuildGrantStyles();
  const page = document.querySelector('.page.active')?.id;
  if (page === 'page-guild-settings') Workspaces.refreshProfilePermissions();
  else if (['page-guild','page-members','page-attendance','page-loot','page-wishlist','page-reports','page-dashboard'].includes(page)) renderCurrentPage();
  renderUcGuildCard();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && window.CloudSync?.getCurrentGuild()) GuildRoles.load(true).catch(() => {});
});

// BUG-073（任务书 #35 WP2）：公会名称行单一拼接真源——server_name 空回退裸名（不出空括号）。
// #guildName 的全部写入点（本文件 updateCloudUI + cloud.js updateGuildUI）统一走它，
// 任何路径最后写入的都是同口径完整名，消除「裸名/完整名」双路径竞态。
// REQ-103（任务书 #36 WP1）：用户中心公会卡名称同走此真源。
function guildDisplayName(g) {
  if (!g) return '';
  return g.name + (g.server_name ? ` (${g.server_name})` : '');
}

// 更新云端模式 UI
// REQ-103（任务书 #36）：侧栏公会行（guildBar）与头像菜单头部（userMenuHead）已移除——
// 本函数不再写 #guildBar/#guildBarName/#guildRole/#userMenuHead*（元素不存在，零残留）
function updateCloudUI() {
  const userMenu = document.getElementById('userMenu');
  const guildName = document.getElementById('guildName');

  if (window.CloudSync && window.CloudSync.isCloudMode()) {
    const guild = window.CloudSync.getCurrentGuild();
    const user = window.CloudSync.getCachedUser ? window.CloudSync.getCachedUser() : null;

    // REQ-044（任务书 #13）：头像菜单（昵称取显示名，缺省用邮箱前缀；头像=昵称首字圆形底）
    if (userMenu) {
      userMenu.style.display = '';
      const nickname = (user && user.user_metadata && user.user_metadata.display_name)
        || (user && user.email ? user.email.split('@')[0] : '用户');
      const nickEl = document.getElementById('userNickname');
      const avatarEl = document.getElementById('userAvatar');
      if (nickEl) nickEl.textContent = nickname;
      if (avatarEl) avatarEl.textContent = (nickname || '用').slice(0, 1);
    }
    if (guild && guildName) {
      // BUG-073：统一走 guildDisplayName 单一拼接真源（含服务器名，空回退裸名）
      guildName.textContent = guildDisplayName(guild);
    }
    const cloudSyncStatus = document.getElementById('cloudSyncStatus');
    if (cloudSyncStatus) cloudSyncStatus.textContent = '数据已云端同步';
    // 任务书 #14：数据中心 tab 仅超管可见（非超管不渲染）
    const navDc = document.getElementById('navDatacenter');
    const isSuper = !!(window.MasterData && MasterData.isSuperadmin());
    if (navDc) navDc.style.display = isSuper ? '' : 'none';
    // 任务书 #59 WP1：二级导航数据中心 pill 显隐与 #navDatacenter 同源同步
    const iaPillDc = document.getElementById('iaPillDatacenter');
    if (iaPillDc) iaPillDc.style.display = isSuper ? '' : 'none';
  } else {
    if (userMenu) userMenu.style.display = 'none';
  }
}

// ==================== REQ-044（任务书 #13）：头像菜单 ====================
function userMenuToggle(e) {
  if (e) e.stopPropagation();
  const dd = document.getElementById('userMenuDropdown');
  if (!dd) return;
  dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
  document.getElementById('userMenuTrigger').setAttribute('aria-expanded', String(dd.style.display === 'block'));
  if (dd.style.display === 'block') {
    const email = CloudSync.getCachedUser()?.email || '';
    document.getElementById('accountEmailHint').textContent = email.replace(/^(.).*(@.*)$/, '$1•••$2');
    dd.querySelector('button').focus();
  }
}

function userMenuClose() {
  const dd = document.getElementById('userMenuDropdown');
  if (dd) dd.style.display = 'none';
  document.getElementById('userMenuTrigger')?.setAttribute('aria-expanded','false');
}

function userMenuAction(action) {
  userMenuClose();
  if (action === 'logout') handleSignOut();
  else if (action === 'profile' || action === 'notifications') openUserCenter(action, true);
}
document.getElementById('userMenu').addEventListener('focusout', event => {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) userMenuClose();
});

// 点击外部关闭菜单
document.addEventListener('click', (e) => {
  if (!e.target.closest('#userMenu')) userMenuClose();
});

// Esc 关闭菜单（capture 阶段优先于弹窗栈 ESC：菜单打开时先关菜单，不触发弹窗关闭）
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const reportActions = document.getElementById('attendanceWclActions');
  if (reportActions?.open && modalStack[modalStack.length - 1] === 'attendanceDetailModal') {
    e.preventDefault();
    e.stopImmediatePropagation();
    reportActions.open = false;
    reportActions.querySelector('summary').focus();
    return;
  }
  const dd = document.getElementById('userMenuDropdown');
  if (dd && dd.style.display !== 'none') {
    e.stopImmediatePropagation();
    userMenuClose();
    document.getElementById('userMenuTrigger').focus();
  }
}, true);

// 渲染当前页面
function renderCurrentPage() {
  const workspace = document.querySelector('.page.active')?.id.slice(5);
  if (Workspaces.owns(workspace)) { iaApplyRoute(); return; }
  const activePage = document.querySelector('.nav-item.active');
  const page = activePage ? activePage.getAttribute('data-page') : 'dashboard';
  switch (page) {
    case 'dashboard': renderDashboard(); break;
    case 'members': renderMembers(); break;
    case 'attendance': renderAttendance(); break;
    case 'loot':
      lootRender(); // BUG-034：修正未定义函数名（原 renderLoot 不存在，ReferenceError）
      // BUG-125: dictionary completion refresh now lives in lootRender, including direct route entry.
      break;
    case 'wishlist':
      wishlistRender(); // 同上（原 renderWishlist）
      // 任务书 #80：同 loot 的图标补齐重渲钩子
      if (window.MasterData && !MasterData.isLoaded()) {
        MasterData.init().then(() => {
          if (document.querySelector('.nav-item.active')?.getAttribute('data-page') === 'wishlist') wishlistRender();
        });
      }
      break;
    case 'reports': renderReports(); break;
    case 'data': renderDataPage(); break;
  }
}

// ==================== REQ-100（任务书 #32 F2）：dashboard 最近活动点击 → 考勤 tab 定位高亮 ====================
// 决策①（运营放行）：跳转当次自动勾选「含已取消」+ 清空其余筛选，只动当次筛选态（不写任何存储）；
//   跳转成功不弹 toast；「该活动已被删除」toast 严格限定 appData 真不存在的场景。
// 决策②（运营放行）：当次强制列表视图渲染定位——不落记忆键、不改写用户视图偏好（BUG-023 记忆逻辑零改动），
//   用户事后手动切日历视图行为与现状完全一致。
function gotoActivityInAttendance(activityId) {
  const exists = appData.activities.some(a => a.id === activityId);
  switchPage('attendance');
  if (!exists) {
    // 真删除：落 tab 顶部 + toast（严格限定此场景）
    const main = document.getElementById('mainContent');
    if (main) main.scrollTop = 0;
    showToast('该活动已被删除', 'warning');
    return;
  }
  // 决策①：当次筛选态复位 + 含已取消（DOM 与 attFilter 对象经 attFilterChange 同步，保证目标卡片必渲染）
  document.getElementById('attFilterMember').value = '';
  document.querySelectorAll('#attFilterStatuses input').forEach(cb => { cb.checked = false; });
  document.getElementById('attFilterRange').value = 'all';
  document.getElementById('attFilterFrom').value = '';
  document.getElementById('attFilterTo').value = '';
  document.getElementById('attFilterIncludeCancelled').checked = true;
  attFilterChange(); // 内部重读 DOM → 同步 attFilter → renderActivityList
  // 决策②：当次强制列表视图（手动同步 tab/容器显隐，不碰 getAttendanceView 记忆键）
  // 任务书 #75-Day2：作用域收窄 #page-attendance——装备分配页新增 .view-tab 子标签后，
  // 全局 '.view-tab' 会误伤 loot/数据中心 tab 激活态（mdTabs 被考勤视图切换剥 active 系由此发现的存量隐患）
  document.querySelectorAll('#page-attendance .view-tab').forEach((tab, i) => {
    tab.classList.toggle('active', i === 1); // i=1 为列表视图 tab
  });
  document.getElementById('calendarView').style.display = 'none';
  document.getElementById('listView').style.display = 'block';
  // 定位 + 高亮 1.8s（卡片标识 = data-activity-id，renderActivityList 渲染）
  const card = document.querySelector(`#activityList .activity-item[data-activity-id="${activityId}"]`);
  if (!card) { console.warn('[REQ-100] 活动存在但卡片未渲染（异常兜底，静默）:', activityId); return; }
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('activity-jump-highlight');
  setTimeout(() => card.classList.remove('activity-jump-highlight'), 1800);
}

// ==================== 提示消息 ====================
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-100%)'; // 任务书 #19 WP2：顶部居中后向上滑出
    toast.style.transition = 'all 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// BUG-030（任务书 #12 补丁）：数据模块加载失败的页面可见提示（cloud.js loadCloudData 调用）
window.showLoadFailureBanner = function (failedTables) {
  const banner = document.getElementById('loadFailureBanner');
  const text = document.getElementById('loadFailureText');
  if (!banner || !text) return;
  const names = { members: '成员', activities: '考勤活动', loots: '装备', wishlists: '心愿单' };
  const label = (failedTables || []).map(t => names[t] || t).join('、');
  text.textContent = `⚠ 部分数据加载失败（${label}），显示的可能不是最新数据。`;
  banner.style.display = 'flex';
};

// ==================== 页面切换 ====================
const pageTitles = {
  guild: '公会战报', 'guild-settings': '公会资料', 'guild-permissions': '成员权限', personal: '个人档案', characters: '我的角色', claims: '公会与认领', privacy: '展示与隐私', assets: '我的资产',
  dashboard: '仪表盘',
  members: '成员管理',
  attendance: '考勤记录',
  loot: '装备分配',
  wishlist: '心愿单',
  reports: '统计报表',
  data: '数据管理',
  changelog: '管家更新',
  rankings: '排行榜',
  'raid-review': '团本复盘',
  datacenter: '数据中心',
  analytics: '访问统计',
  resources: '资源管理',
  'site-admin': '网站管理',
  lootdrop: '副本掉落', // 任务书 #28 WP5（REQ-086）：原「数据公示」更名 + 双壳嵌入
  decor: '家宅图鉴', // 任务书 #51（REQ-137 一期）：双壳登录壳页签，只读
  'decor-plan': '我的方案单', // 任务书 #58-WP2-1：方案单独立页（形态B，「家宅」组内增量）
  home: '首页', // 任务书 #59 WP1：门户导航页
  community: '家宅分享',
  'team-guide': '团队管理' // 任务书 #59 WP1：游客/无公会引导卡（WP2 换装完整版）
};

// ==================== 任务书 #42（REQ-105/107）：用户偏好包 ====================
// 服务端持久化（user_profiles.preferences jsonb 单列，sql/27），跨设备同步；
// 键：nav_order（侧栏导航顺序，页签 key 数组）/ calendar_density（日历密度 compact=紧凑默认 / comfortable=舒适）。
// 登录/切公会后加载偏好入内存并按偏好重排导航 + 刷日历密度（不阻塞界面，同 MasterData.init 先例）
async function loadUserPreferences() {
  if (!window.CloudSync || !CloudSync.loadPreferences) return;
  await CloudSync.loadPreferences();
  applyNavOrder();
  paintCalendarDensity(getCalendarDensity());
}

// ---- WP2：REQ-105 侧栏导航拖拽排序（零依赖原生 HTML5 DnD） ----
// nav key = data-page（页签项）；「用户中心」无 data-page，以 data-navkey="usercenter" 参与；
// 「问题反馈」按钮与版本号区在 .sidebar-footer，非 .nav-menu .nav-item，不参与排序。
// 默认序 = DOM 原序（无偏好时）；nav_order 数组外残留 key 忽略、缺失 key 追加尾部（防版本演进键对不上卡死）。
// BUG-078（任务书 #44 WP1）：DOM 原序须在任何重排前快照——「无偏好=当前 DOM 序」在拖拽重排后已失真
// （DOM 残留上一账号的序，同浏览器换号登录被当成默认序，即导航串号病灶）；无偏好时回快照默认序。
let defaultNavOrder = null;
function navKeyOf(item) { return item.dataset.page || item.dataset.navkey || ''; }
function currentNavOrder() {
  return [...document.querySelectorAll('.nav-menu .nav-item')].map(navKeyOf).filter(Boolean);
}
function applyNavOrder(forced) {
  const menu = document.querySelector('.nav-menu');
  if (!menu) return;
  const pref = forced || (window.CloudSync && CloudSync.getPreference ? CloudSync.getPreference('nav_order', null) : null);
  // 无偏好 → 回默认序快照（不再早退：DOM 可能残留上一账号的序，BUG-078）
  const order = (Array.isArray(pref) && pref.length) ? pref : defaultNavOrder;
  if (!Array.isArray(order) || !order.length) return;
  const items = [...menu.querySelectorAll('.nav-item')];
  const byKey = {};
  items.forEach(it => { const k = navKeyOf(it); if (k && !byKey[k]) byKey[k] = it; });
  const used = new Set();
  order.forEach(k => { // 数组外残留 key（已下线页签）忽略
    if (byKey[k] && !used.has(k)) { menu.appendChild(byKey[k]); used.add(k); }
  });
  items.forEach(it => { const k = navKeyOf(it); if (!used.has(k)) menu.appendChild(it); }); // 缺失 key 按原序追加尾部
  // 任务书 #52 WP1（顾问闸授权最小适配）：组头/预留位随组重定位——二者均非 .nav-item、无 key、不入 nav_order，
  // 上方 appendChild 重排只移动 .nav-item，组头会滞留原位错位，故重排完成后把组头插回该组首个项之前、
  // 预留位（#navPets）紧跟家宅图鉴项之后；组归属=静态 data-nav-group 属性，跨组拖拽时组头随组走
  menu.querySelectorAll('.nav-group-label[data-nav-group]').forEach(label => {
    const first = menu.querySelector(`.nav-item[data-nav-group="${label.dataset.navGroup}"]`);
    if (first) menu.insertBefore(label, first);
  });
  const petsSlot = document.getElementById('navPets');
  const decorNavItem = menu.querySelector('.nav-item[data-page="decor"]');
  if (petsSlot && decorNavItem) decorNavItem.after(petsSlot);
}
let navDragEl = null;
let navOrderBeforeDrag = null;
function refreshNavDraggable() {
  // 移动端/触屏（<768px 或 hover 不可用）禁用拖拽，仅桌面
  const desktop = window.innerWidth > 768 && !(window.matchMedia && window.matchMedia('(hover: none)').matches);
  document.querySelectorAll('.nav-menu .nav-item').forEach(it => { it.draggable = desktop; });
  // 任务书 #52 WP1：组头/预留位 draggable 永 false（本无 .nav-item 类不会被上方赋值，防御性钉死）
  document.querySelectorAll('.nav-menu .nav-group-label, .nav-menu .nav-item-disabled').forEach(el => { el.draggable = false; });
}
function initNavDragSort() {
  const menu = document.querySelector('.nav-menu');
  if (!menu) return;
  defaultNavOrder = currentNavOrder(); // BUG-078：任何重排前快照 DOM 原序（本函数在脚本末尾执行，早于一切登录/拖拽）
  refreshNavDraggable();
  window.addEventListener('resize', refreshNavDraggable);
  menu.addEventListener('dragstart', (e) => {
    const item = e.target.closest && e.target.closest('.nav-item');
    if (!item || !item.draggable) { e.preventDefault(); return; }
    navDragEl = item;
    navOrderBeforeDrag = currentNavOrder(); // 写库失败回滚用
    item.classList.add('nav-dragging'); // 半透明占位
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', navKeyOf(item)); } catch {}
  });
  menu.addEventListener('dragover', (e) => {
    if (!navDragEl) return;
    e.preventDefault(); // 允许 drop
    e.dataTransfer.dropEffect = 'move';
    const after = [...menu.querySelectorAll('.nav-item:not(.nav-dragging)')].find(it => {
      const r = it.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    // 拖动中实时插入位重排（指示 = 半透占位 + 实时位移，零额外指示元素）
    if (after) menu.insertBefore(navDragEl, after); else menu.appendChild(navDragEl);
  });
  menu.addEventListener('drop', (e) => { if (navDragEl) e.preventDefault(); });
  menu.addEventListener('dragend', () => {
    if (!navDragEl) return;
    navDragEl.classList.remove('nav-dragging');
    navDragEl = null;
    // 任务书 #52 WP1：落定后先按当前序重定位组头/预留位（forced=当前序，项序本身不变），
    // 使拖拽跨组后组头即时归位（否则要等下次 applyNavOrder 触发才归位）；nav_order 写库/回滚链路零变更
    applyNavOrder(currentNavOrder());
    persistNavOrder(); // 防抖口径：落定一次写，拖拽过程零打库
  });
}
async function persistNavOrder() {
  const order = currentNavOrder();
  try {
    await CloudSync.savePreference('nav_order', order);
  } catch (e) {
    console.error('导航顺序保存失败:', e);
    showToast('导航顺序保存失败，已还原', 'error');
    applyNavOrder(navOrderBeforeDrag); // 界面回滚到拖拽前序（禁假成功）
  }
}

// ---- WP3：REQ-107 考勤日历密度切换（紧凑=默认 / 舒适=现状方形格原样） ----
function getCalendarDensity() {
  const v = window.CloudSync && CloudSync.getPreference ? CloudSync.getPreference('calendar_density', 'compact') : 'compact';
  return v === 'comfortable' ? 'comfortable' : 'compact';
}
function paintCalendarDensity(d) {
  const days = document.getElementById('calendarDays');
  if (days) days.classList.toggle('cal-compact', d === 'compact');
  document.querySelectorAll('.cal-density-btn').forEach(b => b.classList.toggle('active', b.dataset.density === d));
}
async function setCalendarDensity(d) {
  const prev = getCalendarDensity();
  if (d === prev) return;
  paintCalendarDensity(d); // 切换即时生效免刷新（列表视图不受影响）
  try {
    await CloudSync.savePreference('calendar_density', d);
  } catch (e) {
    console.error('日历密度保存失败:', e);
    paintCalendarDensity(prev); // 写失败界面回滚旧值（禁假成功）
    showToast('日历密度保存失败，已还原', 'error');
  }
}

function changeHeadingTag(element, tag) {
  const heading = document.createElement(tag);
  for (const {name, value} of element.attributes) heading.setAttribute(name, value);
  heading.append(...element.childNodes);
  element.replaceWith(heading);
}

function updatePageHeading(activePage, title) {
  const topTitle = document.getElementById('pageTitle');
  topTitle.textContent = title;
  const heading = activePage.querySelector('[data-page-heading]') || topTitle;
  const previous = document.querySelector('h1[data-page-heading], h1#pageTitle');
  if (previous === heading) return;
  if (previous) changeHeadingTag(previous, previous === topTitle ? 'div' : 'h2');
  changeHeadingTag(heading, 'h1');
}

function switchPage(pageName, routeHash) {
  if (pageName !== 'lootdrop' && document.getElementById('page-lootdrop')?.classList.contains('active')) window.DPLootDrop?.leave?.();
  if (pageName === 'site-admin' && !window.MasterData?.isSuperadmin()) pageName = 'home';
  if (pageName !== 'site-admin' && document.getElementById('page-site-admin').classList.contains('active')) window.PortalAdmin?.unmount();
  if (pageName === 'resources' && !window.ResourceAdmin?.canView()) pageName = 'home';
  if (pageName === 'analytics' && !anxCanView()) pageName = 'home';
  Workspaces.show(pageName);
  if (pageName !== 'decor') window.DecorCatalog?.hideDetail();
  // 切换导航激活状态
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === pageName);
  });
  
  // 切换页面内容
  document.querySelectorAll('.page').forEach(page => {
    page.classList.remove('active');
  });
  const activePage = document.getElementById(`page-${pageName}`);
  activePage.classList.add('active');
  window.WowToken?.pageChanged();
  window.PortalHome?.pageChanged();
  if (pageName === 'raid-review') RaidReview.show(routeHash, window.CloudSync?.getCachedUser?.()?.id);
  else RaidReview.leave();
  if (pageName === 'site-admin') {
    document.getElementById('page-site-admin').dataset.route = routeHash || '#/admin';
    window.PortalAdmin.mount((routeHash || '').split('/')[2] || 'banners');
  }
  
  // 更新标题
  if (pageName === 'lootdrop') activePage.querySelector('.library-heading').textContent = iaLootEntry().label;
  updatePageHeading(activePage, pageName === 'lootdrop' ? iaLootEntry().label : pageTitles[pageName]);
  
  // 渲染对应页面
  if (pageName === 'attendance') {
    // REQ-011：进入考勤页时按上次选择同步视图（默认列表）
    syncAttendanceViewUI();
  }
  if (pageName === 'loot') {
    lootRender();
  }
  if (pageName === 'wishlist') {
    wishlistRender();
  }
  window.WBUpdates?.route(pageName,routeHash);
  if (pageName === 'changelog' && routeHash !== '#/updates') {
    changelogRender();
  }
  if (pageName === 'analytics') renderAnalytics(document.getElementById('analyticsPanel'));
  if (pageName === 'resources') window.ResourceAdmin.mount();
  // 任务书 #14：数据中心仅超管可进（非超管即使绕过 tab 隐藏也被拦回）
  if (pageName === 'datacenter') {
    if (!window.MasterData || !MasterData.isSuperadmin()) {
      showToast('数据中心仅产品超管可用', 'warning');
      switchPage('dashboard');
      return;
    }
    renderDatacenter();
  }
  
  // 任务书 #28 WP5：副本掉落 tab——首次切入懒挂载渲染层（DPLootDrop.mount 挂 page-lootdrop 容器），
  // 此后切入 activate() 重测特效溢出（tab 隐藏期间 resize 被可见性守卫跳过，归来校正）
  if (pageName === 'lootdrop') {
    ensureLootdropMounted();
  }

  // 任务书 #51：家宅图鉴 tab——首次切入懒挂载渲染层（DecorCatalog.mount 挂 page-decor 容器）
  if (pageName === 'decor') {
    ensureDecorMounted();
  }

  // 任务书 #58-WP2-1：方案单独立页 tab——懒挂载（DecorCatalog.mountPlanPage 挂 page-decor-plan 容器）
  if (pageName === 'decor-plan') {
    ensureDecorPlanPageMounted();
  }
  if (pageName === 'community') HousingBuilds.show(routeHash || '#/house/community');
  if (pageName === 'rankings') CnLeaderboards.show(routeHash || '#/rankings');

  // 移动端关闭侧边栏
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('show');
  }
  
  // 渲染对应页面
  switch(pageName) {
    case 'dashboard': renderDashboard(); break;
    case 'members': renderMembers(); break;
    case 'attendance': renderAttendance(); break;
    case 'reports': renderReports(); break;
    case 'data': renderDataPage(); break;
  }

  // 任务书 #59 WP1：直调 switchPage（底部导航/仪表盘入口卡/数据中心拦回递归等）同步 hash 与 IA 导航态。
  // team-guide 不写 hash——路由守卫落引导卡时保留用户目标 hash 不改写（如 '#/team/members'）；
  // 与 iaApplyRoute 间经 iaLastHash 防环（hash 相同则不触发二次路由）。
  if (typeof iaSetHash === 'function' && pageName !== 'team-guide') {
    iaSetHash(['community','decor','personal','rankings','site-admin','raid-review','changelog'].includes(pageName) && routeHash ? routeHash : iaKeyToHash(pageName));
    iaPaintRoute(pageName, iaTabOfPage(pageName));
  }
}

// 任务书 #28 WP5：副本掉落 tab 懒挂载（双壳之登录壳；渲染层 js/dataPublic.js 与公开页 data.html 同源单一真源）
let lootdropMounted = false;
function ensureLootdropMounted() {
  if (!window.DPLootDrop) {
    const area = document.getElementById('dpMain');
    area.innerHTML = '<div class="dp-error" role="alert">掉落查询组件没有加载。<button type="button" class="btn btn-primary">重试</button></div>';
    area.querySelector('button').onclick = () => location.reload();
    return;
  }
  if (!lootdropMounted) {
    lootdropMounted = true;
    DPLootDrop.mount(document.getElementById('page-lootdrop'));
  } else {
    DPLootDrop.activate();
  }
}

// 任务书 #51（REQ-137 一期）：家宅图鉴 tab 懒挂载（双壳之登录壳；渲染层 js/decorData.js 与公开页
// decor.html（WP2）同源单一真源；activate 为对称占位——只读目录无脏标记链路，重切零请求）
let decorMounted = false;
function ensureDecorMounted() {
  if (!window.DecorCatalog) return;
  // 任务书 #58-WP1：方案单保存通道注入（公示壳无 bridge → 恒未登录行为；登录壳走 cloudCrud 全流程）
  DecorCatalog.planBridge = {
    isLoggedIn: () => !!(window.CloudSync && window.CloudSync.getCachedUser && window.CloudSync.getCachedUser()),
    loadCloud: async () => {
      await window.CloudSync.reloadData('decorPlan');
      return window.appData.decorPlan || null;
    },
    save: (items, name) => saveDecorPlan(items, name),
    // 任务书 #58-WP2-1：多方案操作（写走 cloudCrud 统一入口；switch 仅切 localStorage 不写库）
    listPlans: async () => {
      await window.CloudSync.reloadData('decorPlan');
      return window.appData.decorPlans || [];
    },
    currentPlanId: () => (window.appData.decorPlan && window.appData.decorPlan.id) || null,
    favorite: async payload => {
      const result = await cloudCrud('decorPlan', 'favorite', payload, {renderFn: () => {}, silentError: true});
      if (!result.success || !window.appData.decorPlans?.some(p => p.id === payload.savedPlanId &&
          p.items.some(i => i.record_id === payload.id && i.qty >= payload.qty))) throw new Error('未确认收藏，请重试');
      return payload.savedPlanId;
    },
    createPlan: name => cloudCrud('decorPlan', 'create', { name }, { renderFn: () => {} }),
    renamePlan: (id, name) => cloudCrud('decorPlan', 'rename', { id, name }, { renderFn: () => {} }),
    deletePlan: id => cloudCrud('decorPlan', 'delete', { id }, { renderFn: () => {} }),
    switchPlan: id => cloudCrud('decorPlan', 'switch', { id }, { renderFn: () => {} }),
  };
  if (!decorMounted) {
    decorMounted = true;
    DecorCatalog.mount(document.getElementById('page-decor'));
  } else {
    DecorCatalog.activate();
  }
}

// 任务书 #58-WP2-1：方案单独立页懒挂载（渲染层 decorData.js 与抽屉同源单一真源；
// 先 ensureDecorMounted 保证 bridge 注入与目录数据启动——挂载幂等，图鉴未访问过也能直进本页）
let decorPlanPageMounted = false;
function ensureDecorPlanPageMounted() {
  if (!window.DecorCatalog || !DecorCatalog.mountPlanPage) return;
  ensureDecorMounted();
  if (!decorPlanPageMounted) {
    decorPlanPageMounted = true;
    DecorCatalog.mountPlanPage(document.getElementById('page-decor-plan'));
  } else {
    DecorCatalog.activatePlanPage();
  }
}

// 任务书 #58-WP1：方案单保存（严格 DB-first：cloudCrud('decorPlan','save') → reload → 缓存）；
// 保存成功清空草稿由 decorData 抽屉侧执行（云端为真源）。失败 cloudCrud 内部已 toast，此处抛错供抽屉提示。
async function saveDecorPlan(items, name) {
  const res = await cloudCrud('decorPlan', 'save', { items, name }, { renderFn: () => {} });
  if (!res || !res.success) throw new Error((res && res.error && res.error.message) || '保存失败');
  return window.appData.decorPlan;
}

// ==================== 任务书 #59 WP1：门户化 IA——hash 路由 + 一级 tab + 二级导航 ====================
// 路由表：#/home 导航页（游客与登录均可见）；#/house/decor|plan|community 家宅系（全免登录可读，组单保存登录墙维持 #58 现状）；
// #/team/<key> 团队系——需登录+公会（游客/无公会落 team-guide 引导卡，hash 不改写）。
// 埋点 tab_click 仅此两处挂点（iaSwitchTab level:1 / iaGoKey level:2），WBTrack.event 直调不 await（track.js 自带静默兜底）。
const IA_TEAM_KEYS = ['guild-settings', 'guild-permissions', 'guild', 'dashboard', 'members', 'attendance', 'loot', 'wishlist', 'reports', 'data', 'datacenter'];
let iaLastHash = ''; // 防环锚点：本模块写过的最后一个 hash（hashchange 回火时比对跳过）

const iaPublicEntries = [PublicSearchPages.decor, PublicSearchPages.rankings, PublicSearchPages.lootdrop, PublicSearchPages.sets];
function iaLootEntry() {
  const p = new URLSearchParams(location.search);
  return !p.has('item') && (location.pathname === PublicSearchPages.sets.path || p.get('view') === 'sets')
    ? PublicSearchPages.sets : PublicSearchPages.lootdrop;
}
function iaLocationRoute() {
  return location.hash || iaPublicEntries.find(entry => entry.path === location.pathname)?.route || '';
}
function iaPlainClick(event) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
function iaSetHash(h) {
  iaLastHash = h;
  const leavingLoot = (iaLocationRoute() === '#/lootdrop' || iaPublicEntries.some(p => p.route === '#/lootdrop' && p.path === location.pathname)) && h !== '#/lootdrop';
  // Native hash navigation still notifies existing dialogs and records a history entry.
  if (iaLocationRoute() !== h) location.hash = h;
  const publicEntry = h === '#/lootdrop' ? iaLootEntry() : iaPublicEntries.find(entry => entry.route === h);
  if (leavingLoot || h === '#/lootdrop') {
    const next = new URL(location.href);
    next.searchParams.delete('lootView');
    if (leavingLoot) {
      for (const key of ['view','item','target','season','difficulty']) next.searchParams.delete(key);
    } else {
      if (publicEntry === PublicSearchPages.sets || next.searchParams.get('view') !== 'dungeon') next.searchParams.delete('view');
      window.WBLibraryNav?.activate(publicEntry === PublicSearchPages.sets ? 'sets' : 'loot');
    }
    if (next.href !== location.href) history.replaceState(history.state, '', next);
  }
  if (/^https?:$/.test(location.protocol) && (publicEntry || iaPublicEntries.some(entry => entry.path === location.pathname))) {
    const url = publicEntry ? publicEntry.path + location.search : '/' + location.search + h;
    if (location.pathname + location.search + location.hash !== url) history.replaceState(history.state, '', url);
  }
}

function iaKeyToHash(key) {
  if (key === 'raid-review') return '#/raid-review';
  if (key === 'site-admin') return '#/admin';
  if (key === 'resources') return '#/resources';
  if (key === 'analytics') return '#/analytics';
  if (key === 'rankings' || key === 'personal') return '#/' + key;
  if (['characters','claims','privacy','assets'].includes(key)) return '#/personal/' + key;
  if (key === 'home' || key === 'changelog' || key === 'lootdrop') return '#/' + key;
  if (key === 'decor') return '#/house/decor';
  if (key === 'decor-plan') return '#/house/plan';
  if (key === 'community') return '#/house/community';
  if (key === 'team-guide') return '#/team';
  return '#/team/' + key;
}

function iaTabOfPage(page) {
  if (page === 'raid-review') return null;
  if (['personal','characters','claims','privacy','assets'].includes(page)) return 'personal';
  if (page === 'decor' || page === 'decor-plan' || page === 'community') return 'house';
  if (page === 'home') return null;
  if (['changelog', 'lootdrop', 'rankings', 'analytics','resources','site-admin'].includes(page)) return page;
  return 'team'; // 团队系 + team-guide
}

function iaIsLoggedIn() {
  return !!(window.CloudSync && CloudSync.getCachedUser && CloudSync.getCachedUser());
}
function iaHasGuild() {
  const membership = window.CloudSync?.getCurrentMembership();
  return !!membership && membership.guild_id === CloudSync.getCurrentGuild()?.id &&
    membership.user_id === CloudSync.getCachedUser()?.id;
}

// 访客显示登录入口，已登录用户使用头像菜单。
function iaSyncTopRight() {
  window.PortalHome?.syncAccess?.();
  document.getElementById('attendanceReplay').hidden = !window.MasterData?.isSuperadmin();
  document.getElementById('portalAdminEntry').hidden = !window.MasterData?.isSuperadmin();
  if (document.getElementById('page-site-admin').classList.contains('active') && !window.MasterData?.isSuperadmin()) {
    iaSetHash('#/home'); iaApplyRoute();
  }
  window.ResourceAdmin?.syncAccess();
  anxSyncAccess();
  window.DecorCatalog?.syncPersonalContext?.();
  const loggedIn = iaIsLoggedIn();
  const loginBtn = document.getElementById('iaLoginBtn');
  const userMenu = document.getElementById('userMenu');
  if (loginBtn) loginBtn.style.display = loggedIn ? 'none' : '';
  if (loggedIn) {
    const user = CloudSync.getCachedUser();
    const name = user.user_metadata?.display_name || user.email?.split('@')[0] || '用户';
    document.getElementById('userNickname').textContent = name;
    document.getElementById('userAvatar').textContent = name.slice(0,1);
  }
  if (userMenu) userMenu.style.display = loggedIn ? '' : 'none';
  if (loggedIn) refreshNotificationBadge();
  else resetNotificationInbox();
}

// team-guide 引导卡按登录态控制（任务书 #59 WP2 正式版）：
// 游客 = 登录行显 + 主卡/创建禁用（路径可预览，动作边界在登录）；登录无公会 = 登录行隐 + 主卡可用
function iaRenderTeamGuide() {
  const loggedIn = iaIsLoggedIn();
  const guestRow = document.getElementById('iaGuideGuestRow');
  if (guestRow) guestRow.style.display = loggedIn ? 'none' : '';
  const code = document.getElementById('iaGuideInviteCode');
  const joinBtn = document.getElementById('iaGuideJoinBtn');
  const createBtn = document.getElementById('iaGuideCreateBtn');
  [[code, '登录后可加入'], [joinBtn, '登录后可加入'], [createBtn, '登录后可创建']].forEach(([el, tip]) => {
    if (!el) return;
    el.disabled = !loggedIn;
    if (loggedIn) el.removeAttribute('title'); else el.title = tip;
  });
}

// IA 导航态绘制：一级 tab active / 二级导航显隐 / pill active / QQ 悬浮钮（仅导航页）
function iaPaintRoute(page, tab, activeKey) {
  userMenuClose();
  const searchPage = page === 'lootdrop' ? iaLootEntry() : PublicSearchPages[page] || PublicSearchPages.home;
  document.title = page === 'raid-review' ? '团本复盘 · 魔兽管家' : searchPage.title;
  document.querySelector('meta[name="description"]').content = searchPage.description;
  document.querySelector('link[rel="canonical"]').href = 'https://wow.ddctl.com' + searchPage.path;
  // 任务书 #62 §1（BUG-109）：# 首页门户态（tab=null）高亮「首页」tab；无公会态 tab=null 其余逻辑不变
  const effTab = page === 'home' ? 'home' : page === 'lootdrop' ? 'library' : tab;
  document.getElementById('mainContent').dataset.workspace = tab || '';
  document.getElementById('mainContent').dataset.page = page;
  document.getElementById('iaSubnavPersonal').style.display = tab === 'personal' && iaIsLoggedIn() ? '' : 'none';
  document.querySelectorAll('.ia-tab,.portal-service[data-ia-tab]').forEach(button => {
    const active = button.dataset.iaTab === effTab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
  const subTeam = document.getElementById('iaSubnavTeam');
  const subHouse = document.getElementById('iaSubnavHouse');
  if (subTeam) subTeam.style.display = tab === 'team' ? '' : 'none';
  if (subHouse) subHouse.style.display = tab === 'house' ? '' : 'none';
  const pillKey = activeKey || page;
  document.querySelectorAll('.ia-pill').forEach(button => {
    const active = button.dataset.iaKey === pillKey;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (page === 'team-guide') iaRenderTeamGuide();
}

// 旧格式兼容：'#page-xxx' → 新 hash（location.replace 改写，避免历史栈污染）
function iaLegacyRedirect(hash) {
  if (hash === '#/resources' || hash === '#page-resources') return '#/admin/library';
  const m = hash.match(/^#page-([a-z-]+)$/);
  if (!m) return null;
  const key = m[1];
  if (key === 'decor') return '#/house/decor';
  if (key === 'decor-plan') return '#/house/plan';
  if (key === 'home' || key === 'changelog' || key === 'lootdrop') return '#/' + key;
  if (key === 'community') return '#/house/community';
  if (IA_TEAM_KEYS.includes(key)) return '#/team/' + key;
  return null;
}

// 路由应用：解析 → 守卫 → IA 导航态 → switchPage（PV 由 track.js 包装自动发，新 key 均过既有 regex）
function iaApplyRoute() {
  let h = iaLocationRoute();
  const adminRoute = document.querySelector('#page-site-admin.active')?.dataset.route;
  if (adminRoute && h !== adminRoute && window.MasterData?.isSuperadmin() && window.PortalAdmin?.canLeave?.() === false) {
    iaLastHash = adminRoute;
    history.replaceState(null, '', '/' + location.search + adminRoute);
    return;
  }
  iaLastHash = h;
  const legacy = ['#/team/changelog', '#/team/lootdrop'].includes(h) ? h.replace('/team/', '/') : iaLegacyRedirect(h);
  if (legacy) {
    iaLastHash = legacy;
    history.replaceState(history.state, '', location.pathname + location.search + legacy);
    h = legacy;
  }
  const hasGuild = iaIsLoggedIn() && iaHasGuild();
  const defaultHash = '#/home';
  if (!h || h === '#' || h === '#/') {
    iaLastHash = defaultHash;
    // BUG-179：base 指向 /，直接 replace('#/home') 会重载并丢掉尚未校验的登录返回地址。
    history.replaceState(history.state, '', new URL(defaultHash, location.href));
    h = defaultHash;
  }

  let page = null, tab = null, activeKey = null;
  if (h === '#/home') {
    page = 'home'; tab = null;
  } else if (RaidReview.matches(h)) {
    page = 'raid-review';
  } else if (['#/personal','#/personal/characters','#/personal/claims','#/personal/privacy','#/personal/assets'].includes(h)) {
    page = iaIsLoggedIn() ? h.split('/').at(-1) : 'personal'; tab = 'personal';
  } else if (['#/rankings', '#/rankings/hall-cn', '#/rankings/keystone', '#/rankings/keystone/plan'].includes(h) || /^#\/rankings\/pvp\/(2v2|3v3|battlegrounds|shuffle|blitz)$/.test(h)) {
    page = 'rankings'; tab = page;
  } else if (/^#\/admin(?:\/(?:banners|modules|updates|shop|reports|analytics|library|data))?$/.test(h) && window.MasterData?.isSuperadmin()) {
    page = 'site-admin'; tab = page;
  } else if (h === '#/analytics' && anxCanView()) {
    page = 'analytics'; tab = page;
  } else if (h === '#/updates') {
    page = tab = 'changelog';
  } else if (h === '#/changelog' || h === '#/lootdrop') {
    page = h.slice(2); tab = page;
  } else if (h === '#/house' || h === '#/house/') {
    iaLastHash = '#/house/decor'; location.replace('#/house/decor');
    page = 'decor'; tab = 'house';
  } else if (h === '#/house/decor' || /^#\/house\/decor\/item\/[1-9]\d{0,9}$/.test(h)) {
    page = 'decor'; tab = 'house';
  } else if (h === '#/house/plan') {
    page = 'decor-plan'; tab = 'house';
  } else if (h === '#/house/community' || /^#\/house\/community\/(?:mine|[a-f\d-]{36})$/i.test(h)) {
    page = 'community'; tab = 'house';
  } else if (h === '#/team' || h === '#/team/') {
    if (hasGuild) {
      iaLastHash = '#/team/guild-settings'; location.replace(iaLastHash);
      page = 'guild-settings'; tab = 'team';
    } else {
      page = 'team-guide'; tab = 'team'; // 游客/无公会：引导卡（WP1 占位）
    }
  } else if (h.indexOf('#/team/') === 0) {
    const key = h.slice('#/team/'.length);
    tab = 'team';
    if (IA_TEAM_KEYS.includes(key)) {
      activeKey = key;
      if (hasGuild || (key === 'datacenter' && window.MasterData?.isSuperadmin())) {
        page = key;
      } else {
        page = 'team-guide'; // 守卫：落引导卡，hash 保持不变不强行改写（pill 高亮目标 key）
      }
    } // 未知 key 落下方默认分支
  }
  if (!page) { // 无法识别的地址与主站入口共用首页兜底。
    iaLastHash = defaultHash;
    location.replace(defaultHash);
    page = 'home';
    tab = null;
  }

  if (page !== 'guild-settings' && !Workspaces.canLeaveProfile()) {
    iaLastHash = '#/team/guild-settings';
    history.replaceState(null,'',iaLastHash);
    return;
  }
  iaPaintRoute(page, tab, activeKey);
  switchPage(page, h);
  if (page === 'decor' && /^#\/house\/decor\/item\/[1-9]\d{0,9}$/.test(h)) {
    window.DecorCatalog?.focusRecord(Number(h.split('/').pop()));
  }
}

function iaRestoreRoute() {
  if (iaLocationRoute() !== iaLastHash) iaApplyRoute();
}
window.addEventListener('hashchange', iaRestoreRoute);
window.addEventListener('popstate', iaRestoreRoute);

// 一级 tab 点击（埋点 level:1；导航内联不转调 iaGoKey，避免一次点击双事件）
function iaSwitchTab(tab) {
  if (tab === 'resources' && !window.ResourceAdmin?.canView()) return;
  if (tab === 'analytics' && !anxCanView()) return;
  if (window.WBTrack && !['analytics','resources'].includes(tab)) WBTrack.event('tab_click', { level: 1, key: tab });
  if (tab === 'home') {
    iaSetHash('#/home'); // 任务书 #62 §1（BUG-109）：首页 tab / 品牌区回门户
  } else if (['changelog', 'lootdrop', 'personal', 'rankings', 'analytics','resources'].includes(tab)) {
    iaSetHash('#/' + tab);
  } else if (tab === 'house') {
    iaSetHash('#/house/decor');
  } else if (iaHasGuild()) {
    iaSetHash('#/team/guild-settings');
  } else {
    iaSetHash('#/team'); // 游客/无公会 → 引导卡
  }
  iaApplyRoute();
}

// 二级 pill 点击（埋点 level:2）
function iaGoKey(key) {
  if (window.WBTrack) WBTrack.event('tab_click', { level: 2, key: key });
  iaSetHash(iaKeyToHash(key));
  iaApplyRoute();
}

// 游客壳：遮罩保持隐藏、应用壳直开（免登录页游客可用；零云端请求——不调 loadData/MasterData.init/偏好）
function iaEnterShell() {
  const authOverlay = document.getElementById('authOverlay');
  const appContainer = document.querySelector('.app-container');
  if (authOverlay) authOverlay.style.display = 'none';
  if (appContainer) appContainer.style.display = '';
}

// 打开认证遮罩（登录表单；登录/注册成功路径在 handleLogin/handleRegister 收口）
function iaOpenAuth() {
  const authOverlay = document.getElementById('authOverlay');
  if (authOverlay) authOverlay.style.display = 'flex';
  showLoginForm();
}

// 任务书 #59 WP2 需求 5：?auth=login 唤醒参数（方案单未登录保存/新建跳主站，decorData.js 跳出点带参）——
// 游客自动弹登录浮层、已登录忽略；处理后 history.replaceState 抹掉 query（保留 hash），避免刷新反复弹
// 只接受本站的已知文章、专区和编辑路径，不解析任意跳转地址。
function validPublicReturn(path) {
  if (typeof path !== 'string' || path.length > 190 || /[\s\\%]/.test(path)) return false;
  if (/^\/blue-news\/post\/[a-f0-9]{32}\/(?:#comments)?$/.test(path)) return true;
  if (!path.startsWith('/guides/')) return false;
  const target = path.slice('/guides/'.length);
  if (/^(?:#(?:editor|mine|drafts|guides(?:\/(?:c-)?[1-9]\d{0,3})?|search|review|author\/[1-9]\d{0,14}))?$/.test(target)) return true;
  return /^#(?:post|editor|inspect)\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(target) ||
    /^#post\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/ref\/[A-Za-z0-9_-]{1,64}\/[1-9]\d{0,9}$/.test(target);
}
let publicEntryReturn = null;
function returnToPublicEntry() {
  if (!publicEntryReturn) return false;
  const path = publicEntryReturn;
  publicEntryReturn = null;
  location.replace(path);
  return true;
}
function iaAuthWakeCheck() {
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('auth') !== 'login') return;
    const path = params.get('returnTo');
    publicEntryReturn = validPublicReturn(path) ? path : null;
    if (iaIsLoggedIn() && returnToPublicEntry()) return;
    if (!iaIsLoggedIn()) iaOpenAuth();
    history.replaceState(null, '', location.pathname + location.hash);
  } catch (e) { /* 静默 */ }
}

// 登出落地（cloud.js onUserSignedOut 与 app.js handleSignOut 双出口汇聚于此，幂等）：
// 不盖登录遮罩——转游客壳落 #/home（门户化后浏览边界零登录墙）
function iaOnSignedOut() {
  window.GuildBattleEditor?.syncContext();
  window.DecorCatalog?.syncPersonalContext?.();
  window.__wbUid = null; // REQ-141 授权行②同口径：登出清空埋点 uid
  iaEnterShell();
  iaSyncTopRight();
  if (typeof resetAuthButtons === 'function') resetAuthButtons();
  iaSetHash('#/home');
  iaApplyRoute();
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (window.innerWidth <= 768) {
    sidebar.classList.toggle('show');
  } else {
    sidebar.classList.toggle('collapsed');
    document.getElementById('mainContent').classList.toggle('full');
  }
}

// ==================== 弹窗控制 ====================
// 弹窗防误关（任务书 #9，开发规范第四章第 6 条）：
// 含未保存编辑内容的弹窗，点击遮罩/按 ESC 时不直接关闭，二次确认后才放弃；
// 无编辑内容或未登记的弹窗维持现状。新弹窗必须在 modalDirtyChecks 登记判定函数。
const modalFormSnapshots = {};

// 打开时快照表单值（input/select/textarea，按元素 id 记录）
function snapshotModalForm(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  const snap = {};
  modal.querySelectorAll('input, select, textarea').forEach(el => {
    if (el.id) snap[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  });
  modalFormSnapshots[modalId] = snap;
}

// 当前表单值与快照比对，任一字段不同即视为有未保存编辑
function isModalFormDirty(modalId) {
  const snap = modalFormSnapshots[modalId];
  const modal = document.getElementById(modalId);
  if (!snap || !modal) return false;
  let dirty = false;
  modal.querySelectorAll('input, select, textarea').forEach(el => {
    if (!el.id || !(el.id in snap)) return;
    const cur = el.type === 'checkbox' ? el.checked : el.value;
    if (cur !== snap[el.id]) dirty = true;
  });
  return dirty;
}

// 各弹窗"有未保存内容"判定；未登记的弹窗遮罩点击/ESC 直接关闭（维持现状）
const modalDirtyChecks = {
  calendarSeasonModal: () => false, // REQ-254 只读，沿用统一关闭与弹窗栈
  'dpx-sheet': () => false, // 只读掉落详情，选档即时生效
  portalCampaignModal: () => !!window.PortalAdmin?.isDirty(),
  resourceEditorModal: () => !!window.ResourceAdmin?.isDirty(),
  guildRolesModal: () => GuildRoles.dirty(),
  guildBattleModal: () => GuildBattleEditor.isDirty(),
  housingBuildEditor: () => isModalFormDirty('housingBuildEditor') || HousingBuilds.photosChanged() || HousingBuildTags.changed(),
  // 任务书 #58-WP1：方案单导出弹窗（decorData 双壳自足渲染，textarea 改动=未保存内容，规范 4.6 登记）
  decorPlanExport: () => !!(window.DecorCatalog && window.DecorCatalog.planExportIsDirty && window.DecorCatalog.planExportIsDirty()),
  importMembersModal: () => isModalFormDirty('importMembersModal') || importPreviewRows.length > 0,
  // REQ-048：聚合确认弹窗——改动过勾选（与默认全选快照不一致）才算未保存内容
  importRestoreModal: () => isModalFormDirty('importRestoreModal'),
  // REQ-033：同步预览弹窗内改过状态/忽略过角色即视为有未确认数据
  wclSyncModal: () => wclSyncDirty || isModalFormDirty('wclSyncModal'),
  memberModal: () => isModalFormDirty('memberModal'),
  // 任务书 #27 WP2：彻底删除确认弹窗——输名输入框有内容即算未保存
  memberHardDeleteModal: () => isModalFormDirty('memberHardDeleteModal'),
  // 任务书 #35 WP1（BUG-074）：批量彻底删除确认弹窗——确认词输入框有内容即算未保存
  memberBatchHardDeleteModal: () => isModalFormDirty('memberBatchHardDeleteModal'),
  activityModal: () => isModalFormDirty('activityModal'),
  // 任务书 #65 WP3.2：套装模式下的职业/专精（select 走快照比对）与部位胶囊选择（tierSlotSel）同样算未保存内容
  lootModal: () => isModalFormDirty('lootModal') || tierSlotSel.loot !== '',
  wishlistModal: () => isModalFormDirty('wishlistModal') || tierSlotSel.wishlist !== '',
  // REQ-094（任务书 #29 WP1）：用户中心含可编辑字段（显示名/修改密码表单），纳入防误关
  userCenterModal: () => isModalFormDirty('userCenterModal'),

};

// 遮罩点击/ESC 的统一关闭入口：有未保存内容时二次确认
function requestCloseModal(id) {
  if (id === 'portalCampaignModal' && window.PortalAdmin?.isSaving()) return;
  if (id === 'guildRolesModal' && GuildRoles.isSaving()) return;
  if (id === 'guildBattleModal' && GuildBattleEditor.isSaving()) return;
  if (id === 'housingBuildEditor' && HousingBuilds.isSaving()) return;
  if(id==='lootBatchModal'&&window.LootWorkflow?.isBusy()){showToast('正在保存本批分配，请稍候','warning');return;}
  if(id==='lootDropImportModal'&&lootDropImportSaving){showToast('正在提交，请等待结果后关闭','warning');return;}
  if(id==='lootDropReviewModal'&&lootDropDeleting.size){showToast('正在保存核对结果，请稍候','warning');return;}
  if(id==='lootAllocationModal'&&lootAllocationBusy){showToast('正在保存分配，请稍候','warning');return;}
  const check = modalDirtyChecks[id];
  if (check && check() && !confirm('内容未保存，确定放弃吗？')) return;
  closeModal(id);
}

function openModal(id) {
  const el = document.getElementById(id);
  el.classList.add('show');
  // BUG-033：压栈并置顶（重复打开同弹窗先出栈再压栈，保持唯一）
  const si = modalStack.indexOf(id);
  if (si !== -1) modalStack.splice(si, 1);
  modalStack.push(id);
  modalApplyStacking();
  snapshotModalForm(id);
}

function closeModal(id) {
  if (id === 'portalCampaignModal') window.PortalAdmin?.closeEditor();
  if (id === 'guildRolesModal') GuildRoles.close();
  if (id === 'resourceEditorModal') window.ResourceAdmin?.closeEditor();
  if (id === 'guildBattleModal') {
    GuildBattleEditor.clear();
    delete modalFormSnapshots[id];
  }
  if (id === 'housingBuildEditor') {
    HousingBuilds.clearEditor();
    delete modalFormSnapshots[id];
  }
  const el = document.getElementById(id);
  el.classList.remove('show');
  el.style.zIndex = '';
  const si = modalStack.indexOf(id);
  if (si !== -1) modalStack.splice(si, 1);
  const page = document.querySelector('.page.active')?.id.slice(5);
  if ((id === 'userCenterModal' && iaTabOfPage(page) === 'personal') ||
      (id === 'guildBattleModal' && page === 'guild')) Workspaces.show(page);
}

// BUG-033（任务书 #12 补丁3）：弹窗栈统一管理——任何 openModal 都把弹窗置顶，
// z-index 按打开顺序递增（基数 1000 同 CSS，步进 2；上限远低于 toast 的 2000）。
// 全站弹窗一律走 openModal/closeModal，禁止个别弹窗写死 z-index。
const modalStack = [];
// REQ-259 · 接管首屏已经打开的只读日历，沿用原来的焦点和滚动位置。
if (document.getElementById('calendarSeasonModal')?.classList.contains('show')) openModal('calendarSeasonModal');

function modalApplyStacking() {
  modalStack.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (el) el.style.zIndex = String(1000 + (idx + 1) * 2);
  });
}

// 点击遮罩关闭弹窗（防误关：走 requestCloseModal 二次确认）
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      requestCloseModal(overlay.id);
    }
  });
});

// ESC 关闭最上层弹窗（BUG-033：以弹窗栈栈顶为准，同样走二次确认）
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!modalStack.length) return;
  requestCloseModal(modalStack[modalStack.length - 1]);
});
document.addEventListener('click', (e) => {
  const actions = document.getElementById('attendanceWclActions');
  if (actions?.open && (!actions.contains(e.target) || e.target.closest('.attendance-wcl-actions .btn'))) actions.open = false;
});

// ==================== 仪表盘 ====================
function renderDashboard() {
  window.GuildBattleEditor?.syncContext();
  personStatsControl('page-dashboard');
  const members = appData.members.filter(m => m.status !== '离队');
  const activities = appData.activities.filter(a=>(a.attendance_mode==='person')===(personMode()==='person'));
  const today = formatDate(new Date());
  
  // 本月活动数
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthActivities = activities.filter(a => new Date(a.date) >= monthStart);
  
  // 今日出勤（与考勤模块口径一致：出席+替补+迟到）
  const todayActivity = activities.find(a => a.date === today);
  const todayAttendance = todayActivity ? 
    attendanceRows(todayActivity).filter(a => a.status === '出席' || a.status === '替补' || a.status === '迟到').length : 0;
  
  // 平均出勤率
  const avgRate = calculateAvgAttendanceRate(activities);
  
  // 统计卡片
  // REQ-108（任务书 #34 WP3）：看板细分——团员卡细分「正式/替补/试用/离队」（0 段不显示，分隔符随显示段动态拼接）；
  // 本月活动卡追加「取消 X 个」（0 不显示）。数据源与既有看板同链（appData 现算），无新增缓存。
  const normMemberStatus = m => {
    const s = (m.status || '').trim();
    return s === 'active' ? '正式' : s === 'inactive' ? '离队' : s; // 兼容存量英文状态（与成员列表徽标同口径）
  };
  const memberSegText = ['正式', '替补', '试用', '离队']
    .map(s => ({ s, n: appData.members.filter(m => normMemberStatus(m) === s).length }))
    .filter(x => x.n > 0)
    .map(x => `${x.s} ${x.n}`).join(' · ');
  const monthCancelled = monthActivities.filter(a => a.status === 'cancelled').length;
  document.getElementById('statsGrid').innerHTML = `
    <div class="stat-card">
      <div class="stat-icon">👥</div>
      <div class="stat-value">${members.length}</div>
      <div class="stat-label">团员总数</div>
      ${memberSegText ? `<div class="stat-sub" id="statSubMembers">${memberSegText}</div>` : ''}
    </div>
    <div class="stat-card">
      <div class="stat-icon">📅</div>
      <div class="stat-value">${monthActivities.length}</div>
      <div class="stat-label">本月活动次数</div>
      ${monthCancelled > 0 ? `<div class="stat-sub" id="statSubCancelled">取消 ${monthCancelled} 个</div>` : ''}
    </div>
    <div class="stat-card">
      <div class="stat-icon">📊</div>
      <div class="stat-value">${avgRate}%</div>
      <div class="stat-label">平均出勤率</div>
    </div>
    <div class="stat-card">
      <div class="stat-icon">⚔</div>
      <div class="stat-value">${todayAttendance}</div>
      <div class="stat-label">今日出勤</div>
    </div>
  `;
  
  // 最近活动（与考勤模块口径一致：出席+替补+迟到）
  const recent = [...activities].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const recentHtml = recent.length ? recent.map(a => {
    const presentCount = attendanceRows(a).filter(att => att.status === '出席' || att.status === '替补' || att.status === '迟到').length;
    // REQ-100（任务书 #32 F1）：状态徽标一级可见——判定来源 = 既有 activities.status（REQ-020），禁新造语义；
    // 已取消条目整体灰化降饱和 + 「已取消」高对比实色徽标
    const isCancelled = a.status === 'cancelled';
    // REQ-100（任务书 #32 F2）：区域纯预览——条目无操作按钮，点击跳转考勤 tab 定位高亮（不再开考勤详情弹窗）
    return `
      <div class="recent-item${isCancelled ? ' recent-cancelled' : ''}" onclick="gotoActivityInAttendance('${a.id}')">
        <div>
          <div class="recent-date">${a.date} <span class="tag ${isCancelled ? 'recent-status-cancelled' : 'tag-green'}">${isCancelled ? '已取消' : '正常'}</span></div>
          <div class="recent-raid">${a.raid_name}</div>
        </div>
        <div class="recent-count">${presentCount} 人</div>
      </div>
    `;
  }).join('') : `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-text">暂无活动记录</div></div>`;
  document.getElementById('recentList').innerHTML = recentHtml;
  
  // Top5 排行（BUG-014：用全量活动，与成员列表/报表同算法）
  renderRankList('rankListTop5', 5, appData.activities);
}

// BUG-014：全站出勤率唯一算法源（成员列表 / Top5 / 统计报表 / 仪表盘平均必须同源）。
// 统一口径：出勤率 = 出勤次数 ÷ 应到次数
//   出勤 = 出席 + 迟到 + 替补（替补按出勤计）
//   应到 = 该成员有考勤记录（任意状态）的活动数；无记录的活动不计入应到
//   请假 / 缺席：计入应到，不计入出勤
// REQ-020：已取消活动（status === 'cancelled'）的考勤不计入应到与出勤；
// 只过滤统计不过滤数据，DB 记录保留，活动恢复正常即重新计入。
function getAttendanceStatsCore(activities, matchFn) {
  let present = 0, absent = 0, late = 0, sub = 0, leave = 0, total = 0;
  (activities || []).forEach(act => {
    if (act.status === 'cancelled') return; // REQ-020：已取消活动不参与统计
    const attendee = (act.attendees || []).find(matchFn);
    if (!attendee) return; // 未标记：不计入应到
    total++;
    switch (attendee.status) {
      case '出席': present++; break;
      case '缺席': absent++; break;
      case '迟到': late++; present++; break; // 迟到算出勤
      case '替补': sub++; present++; break;  // 替补按出勤计
      case '请假': leave++; break;           // 请假计入应到，不计入出勤
    }
  });
  const rate = total > 0 ? Math.round((present / total) * 100) : 0;
  return { present, absent, late, sub, leave, total, rate };
}

// 任务书 #27 WP2：已删除成员的考勤记录保留——考勤详情按 member_name 快照灰显「已删除」展示不篡改；
// BUG-107 补丁（任务书 #62 终审裁定）起各统计排行同口径剔除已删除成员，原伪行聚合函数随裁定移除
function getAttendanceStats(memberId, activities) {
  return personStats(memberId, activities);
}


function calculateAvgAttendanceRate(activities) {
  // BUG-014：与成员级口径同源 = 全成员（非离队）出勤率的平均
  const members = statisticsMembers(activities);
  if (!members.length || !activities.length) return 0;
  const sum = members.reduce((acc, m) => acc + getAttendanceStats(m.id, activities).rate, 0);
  return Math.round(sum / members.length);
}

function renderRankList(containerId, limit, activities) {
  const rankings = getAttendanceRankings(activities);
  const top = rankings.slice(0, limit);
  
  const html = top.length ? top.map((item, i) => `
    <div class="rank-item">
      <div class="rank-num">${i + 1}</div>
      <div class="rank-name class-${classMap[item.member.class] || ''}">${memberDisplayName(item.member)}</div>
      <div class="rank-rate">${item.rate}%</div>
    </div>
  `).join('') : `<div class="empty-state"><div class="empty-icon">📊</div><div class="empty-text">暂无数据</div></div>`;
  
  document.getElementById(containerId).innerHTML = html;
}

// BUG-014：活动集由调用方显式传入（仪表盘 Top5 传全量；统计报表传用户自选范围），
// 不再隐式依赖报表页的 reportRange，算法统一走 getAttendanceStats。
// BUG-107 补丁（任务书 #62 终审裁定）：已删除成员不再聚合成伪行——各排行统一只含在册（非离队）成员
function getAttendanceRankings(activities) {
  const members = statisticsMembers(activities);

  const rows = members.map(member => {
    const stats = getAttendanceStats(member.id, activities);
    return { member, ...stats };
  });
  return rows.sort((a, b) => b.rate - a.rate || b.present - a.present);
}

function getFilteredActivities() {
  if (reportRange === 0) return appData.activities;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - reportRange);
  return appData.activities.filter(a => new Date(a.date) >= cutoff);
}

// ==================== 成员管理 ====================
// REQ-042（软删除）：成员列表默认隐藏已离队成员（开关状态存模块变量，不持久化）
let showDepartedMembers = false;
function memberToggleShowDeparted(checked) {
  showDepartedMembers = checked;
  renderMembers();
}

// 任务书 #18 WP2：认领人显示名缓存（user_id → display_name，来源 guild_members）
// 心愿单/装备列表的认领人标签与成员编辑弹窗的认领人下拉共用；按公会缓存，切公会自动重取。
const claimerNames = { guildId: null, map: null, loading: false };

// 异步版：确保当前公会的认领人名单已加载（渲染链路用，完成后重渲染当前页）
function ensureClaimerNames() {
  const g = window.CloudSync.getCurrentGuild();
  if (!g || claimerNames.loading || claimerNames.guildId === g.id) return;
  claimerNames.loading = true;
  window.CloudSync.getGuildMembers()
    .then(ms => {
      claimerNames.guildId = g.id;
      claimerNames.map = new Map((ms || []).map(m => [m.user_id, m.display_name || '']));
    })
    .catch(e => console.error('认领人名单加载失败:', e))
    .finally(() => {
      claimerNames.loading = false;
      try { renderCurrentPage(); } catch (e) { /* 页面已切换时忽略 */ }
    });
}

// 同步版：await 到名单就绪（编辑弹窗打开前用，避免下拉缺项误清认领人）
async function ensureClaimerNamesAsync() {
  const g = window.CloudSync.getCurrentGuild();
  if (!g || claimerNames.guildId === g.id) return;
  if (claimerNames.loading) {
    for (let i = 0; i < 50 && claimerNames.loading; i++) await new Promise(r => setTimeout(r, 100));
    return;
  }
  claimerNames.loading = true;
  try {
    const ms = await window.CloudSync.getGuildMembers();
    claimerNames.guildId = g.id;
    claimerNames.map = new Map((ms || []).map(m => [m.user_id, m.display_name || '']));
  } catch (e) {
    console.error('认领人名单加载失败:', e);
  } finally {
    claimerNames.loading = false;
  }
}

// ==================== 任务书 #21 WP2：认领治理三档 ====================

// 当前公会认领方式（claim_mode 列未迁移时按 free，不改变现状）
function getClaimMode() {
  const g = window.CloudSync.getCurrentGuild();
  return (g && g.claim_mode) || 'free';
}

// 我的 pending 认领申请（approval 模式下成员行显示「认领审核中」）；按公会缓存
const myClaimRequests = { guildId: null, memberIds: new Set(), loading: false };

function ensureMyClaimRequests() {
  const g = window.CloudSync.getCurrentGuild();
  if (!g || getClaimMode() !== 'approval') return;
  if (myClaimRequests.loading || myClaimRequests.guildId === g.id) return;
  myClaimRequests.loading = true;
  window.CloudSync.getMyPendingClaimRequests()
    .then(rows => {
      // 切公会竞态：以当前公会为准
      const cur = window.CloudSync.getCurrentGuild();
      if (!cur || cur.id !== g.id) return;
      myClaimRequests.guildId = g.id;
      myClaimRequests.memberIds = new Set((rows || []).map(r => r.member_id));
    })
    .catch(e => console.error('我的认领申请加载失败:', e))
    .finally(() => {
      myClaimRequests.loading = false;
      renderMembers();
    });
}

// owner/editor 审批列表缓存（approval 模式下成员管理顶部审核区块）
const guildClaimRequests = { guildId: null, rows: null, loading: false };

function ensureGuildClaimRequests() {
  const g = window.CloudSync.getCurrentGuild();
  if (!g || getClaimMode() !== 'approval' || !GuildRoles.can('assign-claim')) return;
  if (guildClaimRequests.loading || guildClaimRequests.guildId === g.id) return;
  guildClaimRequests.loading = true;
  window.CloudSync.getGuildPendingClaimRequests()
    .then(rows => {
      const cur = window.CloudSync.getCurrentGuild();
      if (!cur || cur.id !== g.id) return;
      guildClaimRequests.guildId = g.id;
      guildClaimRequests.rows = rows || [];
    })
    .catch(e => console.error('认领审核列表加载失败:', e))
    .finally(() => {
      guildClaimRequests.loading = false;
      renderClaimReviewBlock();
    });
}

// 审批/申请动作后统一刷新：审批列表 + 我的申请 + 成员表 + 审核区块
async function reloadClaimGovernance() {
  const g = window.CloudSync.getCurrentGuild();
  if (!g) return;
  guildClaimRequests.guildId = null;
  myClaimRequests.guildId = null;
  try {
    if (GuildRoles.can('assign-claim')) {
      guildClaimRequests.rows = await window.CloudSync.getGuildPendingClaimRequests();
      guildClaimRequests.guildId = g.id;
    }
    const mine = await window.CloudSync.getMyPendingClaimRequests();
    myClaimRequests.memberIds = new Set((mine || []).map(r => r.member_id));
    myClaimRequests.guildId = g.id;
  } catch (e) {
    console.error('认领治理状态刷新失败:', e);
  }
  renderClaimReviewBlock();
  renderMembers();
}

// 认领审核区块（仅 approval 模式 + owner/editor + 有待审申请时显示）
function renderClaimReviewBlock() {
  const el = document.getElementById('claimReviewBlock');
  if (!el) return;
  const rows = (getClaimMode() === 'approval' && GuildRoles.can('assign-claim') && guildClaimRequests.rows) || [];
  if (!rows.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
  ensureClaimerNames();
  el.style.display = '';
  el.innerHTML = `
    <div class="claim-review-head">认领审核 <span class="tag tag-yellow">${rows.length} 待审</span></div>
    ${rows.map(r => {
      const m = (appData.members || []).find(x => x.id === r.member_id);
      const applicant = (claimerNames.map && claimerNames.map.get(r.user_id)) || '（已退会用户）';
      return `<div class="claim-review-row">
        <span class="claim-review-text"><b>${applicant}</b> 申请认领 <b>${m ? memberDisplayName(m) : '（成员已删除）'}</b></span>
        <span class="claim-review-actions">
          <button class="btn btn-sm btn-primary" onclick="approveClaimRequest('${r.id}')">批准</button>
          <button class="btn btn-sm btn-danger" onclick="rejectClaimRequest('${r.id}')">拒绝</button>
        </span>
      </div>`;
    }).join('')}`;
}

// 批准认领：并发护栏——批准前重查成员最新认领态，已被抢则明确报错不覆盖
async function approveClaimRequest(requestId) {
  const r = (guildClaimRequests.rows || []).find(x => x.id === requestId);
  if (!r) return;
  const g = window.CloudSync.getCurrentGuild();
  try {
    const fresh = await window.CloudSync.getRaidMemberClaimState(r.member_id);
    if (fresh && fresh.user_id) {
      showToast('批准失败：该角色刚已被认领，未覆盖。请核实后处理该申请', 'error');
      await reloadClaimGovernance();
      return;
    }
    await window.CloudSync.setRaidMemberClaim(r.member_id, r.user_id);
    await window.CloudSync.resolveClaimRequest(requestId, 'approved');
    const m = (appData.members || []).find(x => x.id === r.member_id);
    await window.CloudSync.createClaimResultNotification(g.id, r.user_id, m ? m.name : '该角色', true);
    await window.CloudSync.reloadData('members');
    saveData();
    await reloadClaimGovernance();
    showToast(`已批准：${m ? m.name : '该角色'} 的认领`, 'success');
  } catch (e) {
    console.error('批准认领失败:', e);
    showToast('批准失败: ' + (e.message || '未知错误'), 'error');
  }
}

// 拒绝认领申请
async function rejectClaimRequest(requestId) {
  const r = (guildClaimRequests.rows || []).find(x => x.id === requestId);
  if (!r) return;
  const g = window.CloudSync.getCurrentGuild();
  try {
    await window.CloudSync.resolveClaimRequest(requestId, 'rejected');
    const m = (appData.members || []).find(x => x.id === r.member_id);
    await window.CloudSync.createClaimResultNotification(g.id, r.user_id, m ? m.name : '该角色', false);
    await reloadClaimGovernance();
    showToast('已拒绝该认领申请', 'success');
  } catch (e) {
    console.error('拒绝认领失败:', e);
    showToast('拒绝失败: ' + (e.message || '未知错误'), 'error');
  }
}

// 任务书 #18 WP2 R4：认领人小字标签（公会开关 show_claimer_label 关闭时不渲染；
// 成员找不到时不渲染——历史装备的成员可能已被彻底删除，无法判定认领态）
function claimerLabelHtml(member) {
  if (!member) return '';
  const g = window.CloudSync.getCurrentGuild();
  if (!g || g.show_claimer_label === false) return '';
  ensureClaimerNames();
  const uid = member.user_id;
  // 任务书 #21-补丁 B：认领人灰色小字第二行不折行（成员管理名称单元格/心愿单/装备分配共用）
  const text = uid ? `认领人：${(claimerNames.map && claimerNames.map.get(uid)) || '（已退会用户）'}` : '未认领';
  return `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;white-space:nowrap">${text}</div>`;
}


function renderMembers() {
  personStatsControl('page-members');
  GuildRoles.load().catch(() => {});
  const search = document.getElementById('memberSearch').value.toLowerCase();
  const classFilter = document.getElementById('classFilter').value;
  // 任务书 #18 WP2：认领/解除认领按钮按当前用户判定
  const currentUserId = (window.CloudSync.getCachedUser() || {}).id || null;
  // 任务书 #21 WP2：认领治理三档——approval 模式加载申请状态（我的申请 + 审批列表）
  const claimMode = getClaimMode();
  if (claimMode === 'approval') {
    ensureMyClaimRequests();
    ensureGuildClaimRequests();
  }
  const canEditMembers = GuildRoles.can('assign-claim');
  
  // 职责过滤：获取所有勾选的职责
  const roleCheckboxes = document.querySelectorAll('#roleFilter input[type="checkbox"]:checked');
  const roleFilter = Array.from(roleCheckboxes).map(cb => cb.value);
  
  let filtered = appData.members.filter(m => {
    const mainSpec = m.main_spec || '';
    const offSpecs = m.off_specs || (m.off_spec ? [m.off_spec] : []);
    const offSpecText = offSpecs.join('、');
    // BUG-034：坏数据（如 name 为空）不能拖垮整表渲染——整表 innerHTML 一次性赋值，
    // 任何一行抛错都会让表格停留在上一次渲染（表现为"出勤率列全是旧值"）
    const mname = m.name || '';
    const matchSearch = !search || mname.toLowerCase().includes(search) || (m.class || '').includes(search) || mainSpec.toLowerCase().includes(search) || offSpecText.toLowerCase().includes(search);
    const matchClass = !classFilter || m.class === classFilter;
    // 职责匹配：成员职责 = 按主/副专精推导的职责集合（REQ-009 deriveMemberRoles，可有多职责），
    // 多选为 AND 语义——成员职责集合 ⊇ 选中集合才被筛出（任务书 #23-补丁2 修正项②：不再读存档 role 字段）；未勾选则不过滤
    const memberRoles = deriveMemberRoles(m);
    const matchRole = roleFilter.length === 0 || roleFilter.every(r => memberRoles.includes(r));
    return matchSearch && matchClass && matchRole;
  });

  // REQ-042（软删除）：默认隐藏已离队成员；
  // REQ-049（任务书 #13）：开启「显示已离队」时活跃成员区在上、离队成员集中底部（分隔标题行），关闭时整组隐藏
  const activeMembers = filtered.filter(m => m.status !== '离队');
  const departedMembers = showDepartedMembers ? filtered.filter(m => m.status === '离队') : [];
  const displayList = departedMembers.length
    ? [...activeMembers, { __divider: true }, ...departedMembers]
    : activeMembers;

  const tbody = document.getElementById('membersTableBody');

  if (!displayList.length) {
    tbody.innerHTML = `<tr><td colspan="12"><div class="empty-state"><div class="empty-icon">👥</div><div class="empty-text">暂无成员数据</div><button class="btn btn-primary" onclick="showMemberModal()">+ 添加第一个成员</button></div></td></tr>`;
    memberUpdateBatchToolbar();
    return;
  }

  tbody.innerHTML = displayList.map((m, i) => {
    // REQ-049：离队分组分隔标题行
    if (m.__divider) return '<tr class="member-divider-row"><td colspan="12">—— 已离队成员 ——</td></tr>';
    // BUG-034：行级防御——单行异常降级为提示行，不拖垮整表（否则整表停在旧渲染，出勤率列全是旧值）
    try {
    const cls = classMap[m.class] || '';
    const rate = getMemberAttendanceRate(m.id);
    const mainSpec = m.main_spec || '';
    const offSpecs = m.off_specs || (m.off_spec ? [m.off_spec] : []);
    const offSpecText = offSpecs.join('、');
    
    // REQ-009：职责列 = 按主/副专精推导的全部职责，tag 尺寸与职业 tag 一致（.badge）
    const derivedRoles = deriveMemberRoles(m);
    const roleTagsHtml = derivedRoles.length > 0
      ? derivedRoles.map(r => `<span class="badge badge-role-${roleTypeMap[r] || 'dps'}">${roleIconHtml(r)}${r}</span>`).join(' ')
      : '<span style="color:var(--text-muted)">—</span>';
    
    // 专精显示（任务书 #22-补丁 修正项④：职业色 tag 底 + 专精图标 + 专精文字；
    // 副专精多个同行依次排列不折行，与职业 tag 风格统一）
    const specHtml = mainSpec 
      ? `<span class="spec-chip-row">${specChipHtml(m.class, mainSpec)}${offSpecs.map(s => specChipHtml(m.class, s, 'chip-off')).join('')}</span>` 
      : '-';
    
    return `
      <tr${m.status === '离队' ? ' class="member-row-departed"' : ''}>
        <td><input type="checkbox" class="member-row-checkbox" value="${m.id}" ${memberSelectedIds.has(m.id) ? 'checked' : ''} onchange="memberToggleSelect('${m.id}', this.checked)"></td>
        <td class="num">${i + 1}</td>
        <td class="class-${cls}">
          <div style="font-weight:500">${memberDisplayName(m)}</div>
          ${m.user_id ? claimerLabelHtml(m) : ''}
          ${personMemberLabel(m)}
        </td>
        <td class="gr-character-identity" data-gr-user="${wclEscapeHtml(m.user_id || '')}">${GuildRoles.badgeFor(m.user_id)}</td>
        <td style="color:var(--text-secondary)">${(m.server || '').trim() || '—'}</td>
        <td>
          ${classChipHtml(m.class)}
        </td>
        <td style="color:var(--text-secondary)">${specHtml}</td>
        <td>${roleTagsHtml}</td>
        <td class="center"><span class="badge ${m.status === '正式' || m.status?.trim() === 'active' ? 'badge-present' : m.status === '替补' ? 'badge-sub' : m.status === '试用' ? 'badge-late' : 'badge-inactive'}">${(function(){ const s = (m.status || '').trim(); if (s === 'inactive') return '离队'; if (s === 'active') return '正式'; return m.status || '-'; })()}</span></td>
        <td style="color:var(--text-secondary)">${m.join_date || '-'}</td>
        <td class="num"><span style="color:${rate >= 80 ? 'var(--success)' : rate >= 60 ? 'var(--warning)' : 'var(--danger)'};font-weight:600">${rate}%</span></td>
        <td class="center">
          <!-- 任务书 #22-补丁 修正项⑤：操作列整行元素压缩进同一行（.op-cell 不换行，窄屏走横滚兜底） -->
          <div class="op-cell">
            <div class="action-btns">
              <button class="icon-btn" onclick="editMember('${m.id}')" title="编辑">✏️</button>
              ${m.status === '离队'
                ? `<button class="icon-btn" onclick="restoreMember('${m.id}', this)" title="恢复">♻️</button>`
                : `<button class="icon-btn" onclick="deleteMember('${m.id}')" title="离队">🚪</button>`}
              <button class="icon-btn danger" onclick="hardDeleteMember('${m.id}')" title="彻底删除（历史保全，进垃圾桶）">🗑</button>
            </div>
            <div class="claim-btns">
              ${!m.user_id
                ? (claimMode === 'approval' && myClaimRequests.memberIds.has(m.id)
                  ? '<span class="tag tag-yellow">认领审核中</span>'
                  : (!canEditMembers && (claimMode === 'assign' || !GuildRoles.can('claim'))
                    ? '<span class="tag tag-grey" title="本公会由管理者统一分配认领">待认领</span>'
                    : `<button class="tag tag-grey claim-pending-btn" onclick="claimMember('${m.id}')">待认领</button>`))
                : (currentUserId && m.user_id === currentUserId
                  ? `<button class="icon-btn" onclick="unclaimMember('${m.id}')" title="解除认领">🔓</button>`
                  : '')}
            </div>
          </div>
        </td>
      </tr>
    `;
    } catch (err) {
      console.error('成员行渲染失败（已降级为提示行）:', m && m.id, err);
      return `<tr><td colspan="12" style="color:var(--danger)">该行数据异常，渲染失败（${(m && (m.name || m.id)) || '未知成员'}），请检查数据</td></tr>`;
    }
  }).join('');

  // REQ-042：剔除已不存在的选中项，同步全选框与批量工具条
  memberSelectedIds.forEach(id => { if (!appData.members.some(m => m.id === id)) memberSelectedIds.delete(id); });
  const selectAllEl = document.getElementById('memberSelectAll');
  if (selectAllEl) {
    // REQ-049 口径对齐（任务书 #35 WP1 附加，行为零变）：全选实际覆盖全部渲染行——活跃区 +
    // 「显示已离队」开启时的离队组行（memberToggleSelectAll 无差别勾选所有渲染行，运营 19 行离队成员即此路径）。
    // 原 checked 判定按活跃区计算与真实行为不符，对齐为全部渲染行。
    const visibleIds = displayList.filter(m => !m.__divider).map(m => m.id);
    selectAllEl.checked = visibleIds.length > 0 && visibleIds.every(id => memberSelectedIds.has(id));
  }
  memberUpdateBatchToolbar();
}

// ==================== REQ-042：成员批量删除 ====================
let memberSelectedIds = new Set();

function memberToggleSelect(id, checked) {
  if (checked) memberSelectedIds.add(id);
  else memberSelectedIds.delete(id);
  memberUpdateBatchToolbar();
}

function memberToggleSelectAll(checked) {
  // REQ-049 口径对齐（任务书 #35 WP1 附加）：覆盖全部渲染行（活跃区 + 可见的离队组行），与工具条双功能配套
  document.querySelectorAll('.member-row-checkbox').forEach(cb => {
    cb.checked = checked;
    if (checked) memberSelectedIds.add(cb.value);
    else memberSelectedIds.delete(cb.value);
  });
  memberUpdateBatchToolbar();
}

function memberClearSelection() {
  memberSelectedIds.clear();
  memberUpdateBatchToolbar();
  renderMembers();
}

function memberUpdateBatchToolbar() {
  const toolbar = document.getElementById('memberBatchToolbar');
  const countEl = document.getElementById('memberBatchCount');
  if (!toolbar) return;
  toolbar.style.display = memberSelectedIds.size > 0 ? 'flex' : 'none';
  if (countEl) countEl.textContent = `已选择 ${memberSelectedIds.size} 人`;
}

// BUG-074（任务书 #35 WP1）：批量离队——REQ-042 软删语义改名归位（status 置「离队」，历史保留可恢复）。
// 仅对选中中的活跃行生效；已离队行跳过并在结果 toast 注明。
function memberBatchDepart() {
  const selected = appData.members.filter(m => memberSelectedIds.has(m.id));
  if (!selected.length) { showToast('未选择任何成员', 'warning'); return; }
  const isDeparted = m => { const s = (m.status || '').trim(); return s === '离队' || s === 'inactive'; };
  const active = selected.filter(m => !isDeparted(m));
  const skipped = selected.length - active.length;
  if (!active.length) { showToast('选中成员均已离队，无需操作', 'warning'); return; }
  openBatchDeleteModal({
    title: `批量离队（${active.length}）`,
    lines: active.map(m => `${memberDisplayName(m)}（${m.class}）`),
    warning: '成员将标记为「离队」（编辑成员可恢复），其历史考勤/装备记录将保留并标记为已离队',
    confirmLabel: '确认离队',
    busyLabel: '离队中...',
    onConfirm: async () => {
      // 规范 1.2.2 批处理例外：并发写库，完成后统一 reload 一次 + 单次 render
      try {
        const results = await Promise.allSettled(
          active.map(m => window.CloudSync.saveCloudData('members', 'update', { ...m, status: '离队', id: m.id }))
        );
        const ok = results.filter(r => r.status === 'fulfilled').length;
        const fail = results.length - ok;
        results.forEach((r, i) => { if (r.status === 'rejected') console.error('批量离队失败:', active[i].name, r.reason); });
        await window.CloudSync.reloadData('members');
        saveData();
        memberSelectedIds.clear();
        closeModal('batchDeleteModal');
        renderMembers();
        const skipNote = skipped ? `，跳过 ${skipped} 名已离队成员` : '';
        if (fail) showToast(`离队完成：成功 ${ok} 人，失败 ${fail} 人${skipNote}`, 'warning');
        else showToast(`已将 ${ok} 个成员标记为离队${skipNote}`, 'success');
      } catch (e) {
        console.error('批量离队后刷新失败:', e);
        showToast('操作可能已提交，但刷新数据失败：' + (e.message || '请手动刷新页面'), 'error');
      }
    }
  });
}

// BUG-074（任务书 #35 WP1）：批量删除（真删）——选中行活跃+离队皆可，走 hardDelete 同链路：
// 考勤/装备 member_id 置 NULL 快照灰显「已删除」、心愿单级联、逐行进垃圾桶（含 history_counts）。
// 确认交互：可滚动名单（名字+职业+状态）+ 历史合计 + 红字警示 + 输「彻底删除」四字解锁。
let pendingBatchHardDelete = null; // { rows: [{ member, counts }] }

async function memberBatchHardDelete() {
  const selected = appData.members.filter(m => memberSelectedIds.has(m.id));
  if (!selected.length) { showToast('未选择任何成员', 'warning'); return; }
  const client = window.CloudSync.getClient();
  if (!client) { showToast('云端未连接，无法校验历史记录', 'error'); return; }
  // 逐行历史计数（与单个 hardDeleteMember 同口径三路 count：考勤按 member_id、心愿按 member_id、
  // 装备按 character_id 或 item_stats->>assignedTo 名字；逐行并发查询）
  let rows;
  try {
    rows = await Promise.all(selected.map(async m => {
      const nameFilter = String(m.name || '').replace(/"/g, '\\"');
      const [att, wish, loot] = await Promise.all([
        client.from('activity_attendance').select('id', { count: 'exact', head: true }).eq('member_id', m.id),
        client.from('wishlists').select('id', { count: 'exact', head: true }).eq('member_id', m.id),
        client.from('loot_records').select('id', { count: 'exact', head: true })
          .or(`character_id.eq.${m.id},item_stats->>assignedTo.eq."${nameFilter}"`),
      ]);
      if (att.error || wish.error || loot.error) throw (att.error || wish.error || loot.error);
      return { member: m, counts: { attendance: att.count || 0, wishlist: wish.count || 0, loot: loot.count || 0 } };
    }));
  } catch (e) {
    console.error('批量历史计数失败:', e);
    showToast('历史记录校验失败，已取消删除（安全起见请稍后重试）', 'error');
    return;
  }
  pendingBatchHardDelete = { rows };
  document.getElementById('batchHardDeleteTitle').textContent = `批量彻底删除成员（${rows.length}）`;
  document.getElementById('batchHardDeleteList').innerHTML = rows.map(({ member: m, counts }) => {
    const s = (m.status || '').trim();
    const statusText = s === 'inactive' ? '离队' : (s || '—');
    return `<div class="batch-delete-item">${memberDisplayName(m)}（${m.class || '—'} · ${statusText}）—— 考勤 ${counts.attendance} / 装备 ${counts.loot} / 心愿 ${counts.wishlist}</div>`;
  }).join('');
  const totals = rows.reduce((acc, r) => ({
    attendance: acc.attendance + r.counts.attendance,
    wishlist: acc.wishlist + r.counts.wishlist,
    loot: acc.loot + r.counts.loot,
  }), { attendance: 0, wishlist: 0, loot: 0 });
  document.getElementById('batchHardDeleteWarnText').textContent =
    `⚠ 合计：考勤 ${totals.attendance} 条 / 装备记录 ${totals.loot} 条 / 心愿 ${totals.wishlist} 条。` +
    '彻底删除后：心愿单随人删除，考勤与装备记录将保留并灰色显示「已删除」，成员数据进垃圾桶可查。此操作不可恢复。';
  const input = document.getElementById('batchHardDeleteConfirmText');
  input.value = '';
  document.getElementById('batchHardDeleteConfirmBtn').disabled = true;
  openModal('memberBatchHardDeleteModal');
}

function batchHardDeleteTextInput() {
  const input = document.getElementById('batchHardDeleteConfirmText');
  document.getElementById('batchHardDeleteConfirmBtn').disabled = input.value.trim() !== '彻底删除';
}

async function confirmBatchHardDelete() {
  if (!pendingBatchHardDelete) return;
  const input = document.getElementById('batchHardDeleteConfirmText');
  if (input.value.trim() !== '彻底删除') return;
  const btn = document.getElementById('batchHardDeleteConfirmBtn');
  btn.disabled = true; btn.textContent = '删除中...';
  try {
    const rows = pendingBatchHardDelete.rows;
    // 规范 1.2.2 批处理例外：Promise.allSettled 并发逐行（垃圾桶写入 + 删行两段同行原子），完成后统一 reload 一次
    const results = await Promise.allSettled(rows.map(r => window.CloudSync.hardDeleteRaidMember(r.member, r.counts)));
    const ok = results.filter(r => r.status === 'fulfilled').length;
    const fail = results.length - ok;
    results.forEach((r, i) => { if (r.status === 'rejected') console.error('批量彻底删除失败:', rows[i].member.name, r.reason); });
    await window.CloudSync.reloadData('members');
    await window.CloudSync.reloadData('activities');
    await window.CloudSync.reloadData('wishlists');
    await window.CloudSync.reloadData('loots');
    saveData();
    memberSelectedIds.clear();
    pendingBatchHardDelete = null;
    closeModal('memberBatchHardDeleteModal');
    renderMembers();
    if (fail) showToast(`彻底删除完成：成功 ${ok} 人，失败 ${fail} 人`, 'warning');
    else showToast(`已彻底删除 ${ok} 个成员，历史记录已保全`, 'success');
  } catch (e) {
    console.error('批量彻底删除后刷新失败:', e);
    showToast('删除可能已提交，但刷新数据失败：' + (e.message || '请手动刷新页面'), 'error');
  } finally {
    btn.disabled = false; btn.textContent = '彻底删除';
  }
}

function getMemberAttendanceRate(memberId) {
  // BUG-014：与 Top5/统计报表/仪表盘同源同算法（全量活动）
  return getAttendanceStats(memberId, appData.activities).rate;
}

function showMemberModal(member = null) {
  editingMemberId = member ? member.id : null;
  document.getElementById('memberModalTitle').textContent = member ? '编辑成员' : '添加成员';
  document.getElementById('memberName').value = member ? member.name : '';
  document.getElementById('memberServer').value = member ? (member.server || '') : ''; // REQ-095：服务器回填/清空
  document.getElementById('memberClass').value = member ? member.class : '';
  document.getElementById('memberStatus').value = member ? member.status : '正式';
  document.getElementById('memberJoinDate').value = member ? member.join_date || '' : formatDate(new Date());
  document.getElementById('memberNotes').value = member ? member.notes || '' : '';
  
  // 初始化职责选中状态
  modalSelectedRoles = member && member.role ? [...member.role] : [];
  updateRoleTagsUI();
  
  // 先初始化专精下拉框（职业→专精映射）
  onMemberClassChange();
  
  // 初始化副专精选中状态（数组）——必须在onMemberClassChange之后，否则会被清空
  if (member && member.off_specs && Array.isArray(member.off_specs)) {
    modalCurrentOffSpecs = [...member.off_specs];
  } else if (member && member.off_spec) {
    // 兼容旧数据：字符串转数组
    modalCurrentOffSpecs = [member.off_spec];
  } else {
    modalCurrentOffSpecs = [];
  }
  
  // 设置主专精值
  const mainSpec = member ? (member.main_spec || member.spec || '') : '';
  
  // 显示专精字段（主专精单选 + 副专精多选）
  updateSpecFieldsDisplay();
  
  if (document.getElementById('memberMainSpec')) {
    document.getElementById('memberMainSpec').value = mainSpec;
    // 设置完主专精后重新刷新副专精（排除主专精）
    if (mainSpec) {
      modalCurrentOffSpecs = modalCurrentOffSpecs.filter(s => s !== mainSpec);
      updateSpecFieldsDisplay();
    }
  }

  // 任务书 #18 WP2 R1：认领人指定/调整（仅编辑已有成员且 owner/editor 可见）
  const claimGroup = document.getElementById('memberClaimGroup');
  const claimSel = document.getElementById('memberClaimUser');
  if (claimGroup && claimSel) {
    if (member && GuildRoles.can('assign-claim')) {
      const opts = ['<option value="">未认领</option>'];
      if (claimerNames.map) {
        for (const [uid, dn] of claimerNames.map) {
          opts.push(`<option value="${uid}">${dn || uid}</option>`);
        }
      }
      // 认领人已退出公会（不在 guild_members 名单）时保留原值占位
      if (member.user_id && !(claimerNames.map && claimerNames.map.has(member.user_id))) {
        opts.push(`<option value="${member.user_id}">（已退会用户）</option>`);
      }
      claimSel.innerHTML = opts.join('');
      claimSel.value = member.user_id || '';
      claimGroup.style.display = '';
    } else {
      claimGroup.style.display = 'none';
    }
  }

  openModal('memberModal');
}

// 职业变更时更新专精下拉选项
function onMemberClassChange() {
  const cls = document.getElementById('memberClass').value;
  const specs = getGameSpecs(cls); // 任务书 #14：专精读主数据，未加载回退常量
  
  // 保存当前主专精值
  const mainSelect = document.getElementById('memberMainSpec');
  const currentMain = mainSelect ? mainSelect.value : '';
  
  // 职业变更时清空副专精选中（不同职业专精不同）
  modalCurrentOffSpecs = [];
  
  // 重新渲染专精字段
  updateSpecFieldsDisplay();
  
  // 恢复主专精选中值（如果新职业也有这个专精）
  const newMainSelect = document.getElementById('memberMainSpec');
  if (newMainSelect && specs.includes(currentMain)) {
    newMainSelect.value = currentMain;
  }
}

// 切换职责选中状态
function toggleMemberRole(role) {
  const index = modalSelectedRoles.indexOf(role);
  if (index === -1) {
    modalSelectedRoles.push(role);
  } else {
    modalSelectedRoles.splice(index, 1);
  }
  updateRoleTagsUI();
  updateSpecFieldsDisplay();
}

// 更新职责标签UI
function updateRoleTagsUI() {
  document.querySelectorAll('#memberRoleTags .role-tag').forEach(tag => {
    const r = tag.dataset.role;
    tag.classList.toggle('active', modalSelectedRoles.includes(r));
  });
}

// 根据职责数量更新专精字段显示（主专精单选 + 副专精多选）
function updateSpecFieldsDisplay() {
  const container = document.getElementById('specFieldsContainer');
  const label = document.getElementById('specFieldLabel');
  if (!container) return;
  
  const cls = document.getElementById('memberClass').value;
  const specs = getGameSpecs(cls); // 任务书 #14：专精读主数据，未加载回退常量
  
  // 保存当前选中的值
  const currentMain = document.getElementById('memberMainSpec') ? document.getElementById('memberMainSpec').value : '';
  // 副专精当前选中值（数组）
  let currentOffSpecs = [];
  const offCheckboxes = document.querySelectorAll('input[name="memberOffSpec"]:checked');
  offCheckboxes.forEach(cb => currentOffSpecs.push(cb.value));
  // 如果checkbox还没渲染（第一次加载），从全局变量或成员数据取
  if (currentOffSpecs.length === 0 && modalCurrentOffSpecs) {
    currentOffSpecs = modalCurrentOffSpecs;
  }
  
  label.textContent = '专精';
  
  // 主专精选项
  const mainOptionsHtml = specs.length 
    ? `<option value="">请选择主专精</option>` + specs.map(s => `<option value="${s}">${s}</option>`).join('')
    : `<option value="">请先选择职业</option>`;
  
  // 副专精checkbox选项（排除主专精）
  const offSpecsAvailable = specs.filter(s => s !== currentMain);
  const offSpecCheckboxesHtml = offSpecsAvailable.length > 0
    ? offSpecsAvailable.map(s => `
        <label class="off-spec-checkbox">
          <input type="checkbox" name="memberOffSpec" value="${s}" ${currentOffSpecs.includes(s) ? 'checked' : ''} onchange="onOffSpecChange()">
          <span>${s}</span>
        </label>
      `).join('')
    : `<span style="color:var(--text-muted);font-size:12px">${specs.length ? '请先选择主专精' : '请先选择职业'}</span>`;
  
  container.innerHTML = `
    <div class="spec-group">
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">主专精 <span style="color:var(--text-muted)">(单选)</span></div>
      <select class="form-select" id="memberMainSpec" onchange="onMainSpecChange()">
        ${mainOptionsHtml}
      </select>
    </div>
    <div class="spec-group" style="margin-top:12px">
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">副专精 <span style="color:var(--text-muted)">(可多选)</span></div>
      <div class="off-spec-checkboxes" id="offSpecCheckboxes">
        ${offSpecCheckboxesHtml}
      </div>
    </div>
  `;
  
  // 设置主专精选中值
  if (specs.includes(currentMain)) {
    document.getElementById('memberMainSpec').value = currentMain;
  }
}

// 主专精变更时刷新副专精选项
function onMainSpecChange() {
  // 保留当前副专精选中状态（过滤掉和新主专精相同的）
  const newMain = document.getElementById('memberMainSpec').value;
  modalCurrentOffSpecs = modalCurrentOffSpecs.filter(s => s !== newMain);
  updateSpecFieldsDisplay();
}

// 副专精选中状态变更
function onOffSpecChange() {
  const checked = [];
  document.querySelectorAll('input[name="memberOffSpec"]:checked').forEach(cb => {
    checked.push(cb.value);
  });
  modalCurrentOffSpecs = checked;
}

function editMember(id) {
  const member = appData.members.find(m => m.id === id);
  if (!member) return;
  // 任务书 #18 WP2 R1：owner/editor 编辑时认领人下拉需先就绪名单，避免缺项误清
  if (GuildRoles.can('assign-claim')) {
    ensureClaimerNamesAsync().then(() => showMemberModal(member));
    return;
  }
  showMemberModal(member);
}

// 防重复提交标志
let memberSaving = false;

async function saveMember() {
  // 防重复提交
  if (memberSaving) return;
  memberSaving = true;
  const saveBtn = document.getElementById('memberSaveBtn');
  if (saveBtn) { saveBtn.dataset.originalText = saveBtn.textContent; saveBtn.disabled = true; saveBtn.textContent = '保存中...'; }

  const name = document.getElementById('memberName').value.trim();
  const server = (document.getElementById('memberServer').value || '').trim(); // REQ-095：服务器（可空，空存 ''）
  const cls = document.getElementById('memberClass').value;

  if (!name) { showToast('请输入角色名', 'error'); memberSaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; } return; }
  if (!cls) { showToast('请选择职业', 'error'); memberSaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; } return; }

  // REQ-002① + REQ-095（任务书 #45）：唯一口径升级为 (name, server) 双键——同服同名拦、跨服同名放行，
  // 与 DB 唯一索引 (guild_id, name, COALESCE(server,'')) 活跃 partial 对齐；编辑时排除自身。
  // 软删除后查重只针对活跃成员；撞「离队」成员走下方恢复链路（同 (name,server) 键无法新建同名行）
  const nameClash = appData.members.find(m => m.name === name && (m.server || '') === server && m.id !== editingMemberId);
  if (nameClash && !isDepartedStatus(nameClash.status)) { showToast(`同服务器已存在同名角色「${name}」（跨服同名请填写服务器区分）`, 'error'); memberSaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; } return; }

  const mainSpec = document.getElementById('memberMainSpec') ? document.getElementById('memberMainSpec').value : '';
  // 副专精从全局变量取（多选数组）
  const offSpecs = modalCurrentOffSpecs || [];

  const memberData = {
    name,
    server, // REQ-095：服务器（可空，空存 ''）
    class: cls,
    main_spec: mainSpec,
    off_spec: offSpecs.length > 0 ? offSpecs[0] : '', // 兼容：第一个副专精
    off_specs: offSpecs,
    role: [...modalSelectedRoles],
    // 向后兼容：保留 spec 字段
    spec: mainSpec,
    status: document.getElementById('memberStatus').value,
    join_date: document.getElementById('memberJoinDate').value || formatDate(new Date()),
    notes: document.getElementById('memberNotes').value.trim()
  };

  // 任务书 #18 WP2 R1：编辑时认领人随表单保存（新增成员不入列，默认未认领；
  // 下拉隐藏/非编辑场景不带 user_id，syncMember 不会触碰认领人）
  const claimGroupEl = document.getElementById('memberClaimGroup');
  if (editingMemberId && claimGroupEl && claimGroupEl.style.display !== 'none') {
    memberData.user_id = document.getElementById('memberClaimUser').value || null;
  }

  // REQ-002（软删除）：新增时撞同 (name,server) 已离队成员 → 不判重、不新建，确认后恢复优先于新建
  // （恢复 = status 改回「正式」，顺带更新本次输入的职业/专精/职责/服务器等字段，加入日期保留原值）
  if (!editingMemberId && nameClash && isDepartedStatus(nameClash.status)) {
    if (!confirm(`存在同名已离队成员「${name}」，是否恢复？\n确认后不新建成员，该成员将恢复为「正式」并更新为本次输入的职业/专精等信息。`)) {
      memberSaving = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
      return;
    }
    try {
      const payload = { ...nameClash, ...memberData, id: nameClash.id, status: '正式', join_date: nameClash.join_date || memberData.join_date };
      await cloudCrud('members', 'update', payload, { renderFn: renderMembers });
      closeModal('memberModal');
      showToast('已恢复同名离队成员', 'success');
    } catch (e) {
      // 弹窗保持打开，便于用户重试
    } finally {
      memberSaving = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
    }
    return;
  }
  // 编辑改名撞上已离队同 (name,server) 成员：唯一索引同样会拦，提前给出明确提示
  if (editingMemberId && nameClash && isDepartedStatus(nameClash.status)) {
    showToast(`已存在同名已离队成员「${name}」，请先恢复该成员或改用其他名字`, 'error');
    memberSaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
    return;
  }

  // V2.1 数据架构稳定修复：严格遵循 Save DB -> Load DB -> Update State -> Render
  try {
    const payload = { ...memberData, id: editingMemberId || undefined };
    const operation = editingMemberId ? 'update' : 'add';
    await cloudCrud('members', operation, payload, { renderFn: renderMembers });
    closeModal('memberModal');
    showToast(editingMemberId ? '成员已更新' : '成员已添加', 'success');
  } catch (e) {
    // 弹窗保持打开，便于用户重试
  } finally {
    memberSaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
  }
}

// REQ-042（软删除）：离队 = status 置「离队」，不 DELETE 行
// （activity_attendance.member_id 外键 ON DELETE CASCADE，真删会连带清空历史考勤）
async function deleteMember(id) {
  if (!confirm('确定将该成员标记为离队吗？离队后保留其全部历史记录，移出正式名单。')) return;

  const member = appData.members.find(m => m.id === id);
  if (!member) return;

  // 严格 DB-first
  try {
    await cloudCrud('members', 'update', { ...member, status: '离队', id: member.id }, { renderFn: renderMembers });
    showToast('成员已标记为离队（编辑成员可改回正式）', 'success');
  } catch (e) {
    // 错误已在 cloudCrud 中提示
  }
}

// 任务书 #27 WP2：彻底删除放开——删除就是删除，不再受历史有无限制，历史保全：
// 考勤/装备 member_id 由 DB 置 NULL（member_name / assignedTo 快照保留，灰色「已删除」展示，
// 统计口径不变）；心愿单为成员私有随人走（DB 级联删除）；原行进垃圾桶 deleted_raid_members（含 history_counts）。
// 有历史时需输入成员名确认（重复角色场景下必须输名才能区分）。
async function hardDeleteMember(id) {
  const member = appData.members.find(m => m.id === id);
  if (!member) return;

  const client = window.CloudSync.getClient();
  if (!client) { showToast('云端未连接，无法校验历史记录', 'error'); return; }

  // 历史计数（沿用原护栏口径：考勤按 member_id；装备按 character_id 或 item_stats->>assignedTo 名字；心愿按 member_id）
  let counts;
  try {
    const nameFilter = String(member.name || '').replace(/"/g, '\\"');
    const [att, wish, loot] = await Promise.all([
      client.from('activity_attendance').select('id', { count: 'exact', head: true }).eq('member_id', id),
      client.from('wishlists').select('id', { count: 'exact', head: true }).eq('member_id', id),
      client.from('loot_records').select('id', { count: 'exact', head: true })
        .or(`character_id.eq.${id},item_stats->>assignedTo.eq."${nameFilter}"`),
    ]);
    if (att.error || wish.error || loot.error) throw (att.error || wish.error || loot.error);
    counts = { attendance: att.count || 0, wishlist: wish.count || 0, loot: loot.count || 0 };
  } catch (e) {
    console.error('成员历史计数失败:', e);
    showToast('历史记录校验失败，已取消删除（安全起见请稍后重试）', 'error');
    return;
  }

  if (counts.attendance + counts.wishlist + counts.loot === 0) {
    // 0 历史：现文案不变
    if (!confirm(`将彻底删除成员「${member.name}」，不可恢复。确定删除吗？`)) return;
    await execHardDelete(member, counts);
    return;
  }
  openHardDeleteModal(member, counts);
}

let pendingHardDelete = null;

function openHardDeleteModal(member, counts) {
  pendingHardDelete = { memberId: member.id, counts };
  document.getElementById('hardDeleteWarnText').textContent =
    `该成员有考勤 ${counts.attendance} 条 / 装备记录 ${counts.loot} 条 / 心愿 ${counts.wishlist} 条。` +
    '彻底删除后：考勤与装备记录将保留并灰色显示「已删除」，心愿单将一并删除，成员数据进入垃圾桶可查。';
  document.getElementById('hardDeleteNameHint').textContent = member.name;
  const input = document.getElementById('hardDeleteConfirmName');
  input.value = '';
  document.getElementById('hardDeleteConfirmBtn').disabled = true;
  openModal('memberHardDeleteModal');
}

function hardDeleteNameInput() {
  const member = appData.members.find(m => m.id === (pendingHardDelete || {}).memberId);
  const input = document.getElementById('hardDeleteConfirmName');
  document.getElementById('hardDeleteConfirmBtn').disabled = !member || input.value.trim() !== member.name;
}

async function confirmHardDelete() {
  if (!pendingHardDelete) return;
  const member = appData.members.find(m => m.id === pendingHardDelete.memberId);
  const input = document.getElementById('hardDeleteConfirmName');
  if (!member || input.value.trim() !== member.name) return;
  const btn = document.getElementById('hardDeleteConfirmBtn');
  btn.disabled = true; btn.textContent = '删除中...';
  try {
    await execHardDelete(member, pendingHardDelete.counts);
    closeModal('memberHardDeleteModal');
    pendingHardDelete = null;
  } finally {
    btn.disabled = false; btn.textContent = '彻底删除';
  }
}

async function execHardDelete(member, counts) {
  // 顺序（任务书 #27 WP2）：写垃圾桶行 → 删 raid_members 行（wishlists 级联自动；
  // 考勤/装备 member_id 被 SET NULL，member_name / assignedTo 快照保留）
  try {
    await window.CloudSync.hardDeleteRaidMember(member, counts);
    await window.CloudSync.reloadData('members');
    await window.CloudSync.reloadData('activities');
    await window.CloudSync.reloadData('wishlists');
    await window.CloudSync.reloadData('loots');
    renderMembers();
    showToast(`成员「${member.name}」已彻底删除，历史记录已保全`, 'success');
  } catch (e) {
    console.error('彻底删除失败:', e);
    showToast('彻底删除失败：' + (e.message || '未知错误'), 'error');
  }
}

// BUG-031（任务书 #12 补丁）：离队成员操作列「恢复」按钮（复用 REQ-042 恢复链路：status 改回正式）
async function restoreMember(id, btn) {
  const member = appData.members.find(m => m.id === id);
  if (!member) return;
  if (btn) { btn.disabled = true; }
  try {
    await cloudCrud('members', 'update', { ...member, status: '正式', id: member.id }, { renderFn: renderMembers });
    showToast(`已恢复 ${member.name} 为正式成员`, 'success');
  } catch (e) {
    // 错误已在 cloudCrud 中提示
    if (btn) { btn.disabled = false; }
  }
}

// 任务书 #18 WP2 R1：认领为我的角色（先到先得；每个成员仍只能被一个用户认领）
// 任务书 #19 WP1：改走窄通道（PATCH 体只含 user_id），viewer 亦可自助认领
// 任务书 #21 WP1-①：点击「待认领」不再立即生效，先弹二次确认弹窗（含用途说明），确认才提交
let pendingClaimMemberId = null;

function claimMember(id) {
  if (!GuildRoles.can('claim') && !GuildRoles.can('assign-claim')) return;
  const member = appData.members.find(m => m.id === id);
  const me = window.CloudSync.getCachedUser();
  if (!member || !me) return;
  if (member.user_id) { showToast('该角色已被认领', 'error'); return; }
  // 任务书 #21 WP2：assign 模式 viewer 无认领入口（按钮已隐藏，此处为兜底守卫）
  const mode = getClaimMode();
  if (mode === 'assign' && !GuildRoles.can('assign-claim')) {
    showToast('本公会由管理者统一分配认领', 'error');
    return;
  }
  pendingClaimMemberId = id;
  document.getElementById('claimConfirmName').textContent = member.name;
  // approval 模式：viewer 确认即提交申请；任务书 #21-补丁 A——owner/editor 无需审核，与 free 同款二次确认直接认领
  const needApproval = mode === 'approval' && !GuildRoles.can('assign-claim');
  const approvalNote = document.getElementById('claimConfirmApprovalNote');
  if (approvalNote) approvalNote.style.display = needApproval ? '' : 'none';
  document.getElementById('claimConfirmBtn').textContent = needApproval ? '提交认领申请' : '确认认领';
  openModal('claimConfirmModal');
}

// 认领确认弹窗「确认认领/提交认领申请」：free 直接认领；approval 下 viewer 生成申请、管理者直接认领（#21-补丁 A）
async function confirmClaimMember() {
  if (!GuildRoles.can('claim') && !GuildRoles.can('assign-claim')) return;
  const id = pendingClaimMemberId;
  const member = appData.members.find(m => m.id === id);
  const me = window.CloudSync.getCachedUser();
  if (!member || !me) { closeModal('claimConfirmModal'); return; }
  const btn = document.getElementById('claimConfirmBtn');
  if (btn) btn.disabled = true;
  try {
    if (getClaimMode() === 'approval' && !GuildRoles.can('assign-claim')) {
      // 任务书 #21 WP2：approval 不直写 raid_members，生成申请（server.js 窄例外）
      const g = window.CloudSync.getCurrentGuild();
      await window.CloudSync.insertClaimRequest(g.id, id, me.id);
      closeModal('claimConfirmModal');
      await reloadClaimGovernance();
      showToast(`认领申请已提交：${member.name}，等待管理审核`, 'success');
      return;
    }
    await window.CloudSync.setRaidMemberClaim(id, me.id);
    await window.CloudSync.reloadData('members');
    saveData();
    renderMembers();
    closeModal('claimConfirmModal');
    showToast(`已认领：${member.name}`, 'success');
  } catch (e) {
    // 任务书 #19 WP2：失败透传后端具体原因（被抢/无权限等）
    showToast('认领失败: ' + (e.message || '未知错误'), 'error');
  } finally {
    if (btn) btn.disabled = false;
    if (location.hash === '#/personal/claims') Workspaces.show('claims');
  }
}

// 任务书 #18 WP2 R1 / #19 WP1：解除认领（成员列表内，仅本人认领的行显示该按钮）
async function unclaimMember(id) {
  const member = appData.members.find(m => m.id === id);
  const me = window.CloudSync.getCachedUser();
  if (!member || !me) return;
  if (member.user_id !== me.id) { showToast('只能解除自己的认领', 'error'); return; }
  if (!confirm(`确定解除对「${member.name}」的认领吗？`)) return;
  try {
    await window.CloudSync.setRaidMemberClaim(id, null);
    await window.CloudSync.reloadData('members');
    saveData();
    renderMembers();
    showToast('已解除认领', 'success');
  } catch (e) {
    showToast('解除认领失败: ' + (e.message || '未知错误'), 'error');
  }
}

// REQ-023：智能导入预览行 {name, cls, include, status: 'ok'|'dup'|'bad'}
// REQ-032：WCL 来源的行额外带 server 字段（参与同服唯一查重，REQ-002）
let importPreviewRows = [];
// REQ-032：当前导入来源（'paste' 粘贴名单 / 'wcl' WCL 链接），WCL 来源时记录报告标题
let importSource = 'paste';
let importWclTitle = '';

function showImportMembersModal() {
  document.getElementById('importMembersText').value = '';
  document.getElementById('importWclUrl').value = '';
  importPreviewRows = [];
  importWclTitle = '';
  switchImportTab('wcl');
  openModal('importMembersModal');
}

// REQ-032：切换"粘贴名单 / 从 WCL 链接导入"标签页（在预览页点标签 = 退出预览回到该步）
function switchImportTab(tab) {
  importSource = tab;
  document.getElementById('importTabPaste').classList.toggle('active', tab === 'paste');
  document.getElementById('importTabWcl').classList.toggle('active', tab === 'wcl');
  document.getElementById('importPasteStep').style.display = tab === 'paste' ? '' : 'none';
  document.getElementById('importWclStep').style.display = tab === 'wcl' ? '' : 'none';
  document.getElementById('importPreviewStep').style.display = 'none';
  document.getElementById('importParseBtn').style.display = tab === 'paste' ? '' : 'none';
  document.getElementById('importConfirmBtn').style.display = 'none';
  document.getElementById('importBackBtn').style.display = 'none';
}

// 进入预览确认步（粘贴解析与 WCL 解析共用）
function showImportPreviewStep() {
  document.getElementById('importPasteStep').style.display = 'none';
  document.getElementById('importWclStep').style.display = 'none';
  document.getElementById('importPreviewStep').style.display = '';
  document.getElementById('importParseBtn').style.display = 'none';
  document.getElementById('importConfirmBtn').style.display = '';
  document.getElementById('importBackBtn').style.display = '';
  renderImportPreview();
}

// REQ-032：解析 WCL 报告链接 → 玩家列表转预览行 → 复用现有预览确认全链路
async function importParseWcl() {
  const parsed = parseWclUrl(document.getElementById('importWclUrl').value);
  if (!parsed || !parsed.code) { showToast('WCL 链接格式不正确，请输入 warcraftlogs.com 的报告链接', 'error'); return; }
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) { showToast('请先选择公会', 'error'); return; }
  const btn = document.getElementById('importWclParseBtn');
  btn.disabled = true;
  btn.textContent = '解析中...';
  try {
    const data = await wclApiPost('/api/wcl/report-summary', { reportCode: parsed.code, guildId: guild.id });
    const players = data.players || [];
    if (!players.length) { showToast('该报告中未找到玩家名单', 'error'); return; }
    importWclTitle = data.title || '';
    // REQ-002（软删除）：dup 判定只针对活跃成员；撞已离队成员不判重，确认导入时走恢复链路
    // REQ-095：查重走 matchMemberByNameServer 统一口径（server 参与同服查重）
    const activeMembers = appData.members.filter(m => !isDepartedStatus(m.status));
    importPreviewRows = players.map(p => {
      const cls = wowClassEnToCn[(p.subType || '').toUpperCase()] || '';
      // 未识别职业按现有 bad 状态处理（预览页可人工修正）
      const dup = cls ? !!matchMemberByNameServer(activeMembers, p.name, p.server || '') : false;
      const status = !cls ? 'bad' : (dup ? 'dup' : 'ok');
      return { name: p.name, cls, server: p.server || '', ...wclImportSpecs(cls, p), include: status === 'ok', status };
    });
    showImportPreviewStep();
  } catch (e) {
    console.error('WCL 名单解析失败:', e);
    showToast(e.message || 'WCL 报告解析失败', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '读取名单并预览';
  }
}


function importParseRoster() {
  const text = document.getElementById('importMembersText').value;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) { showToast('请先粘贴名单', 'error'); return; }
  // REQ-002（软删除）：dup 判定只针对活跃成员；撞已离队成员不判重，确认导入时走恢复链路
  // REQ-095：查重走 matchMemberByNameServer 统一口径（单候选宽松匹配，多候选须 (name,server) 精确相等）
  const activeMembers = appData.members.filter(m => !isDepartedStatus(m.status));
  importPreviewRows = lines.map(line => {
    const parsed = parseMemberRosterLine(line);
    if (!parsed) return { name: line, cls: '', server: '', include: false, status: 'bad' };
    const dup = !!matchMemberByNameServer(activeMembers, parsed.name, parsed.server);
    const status = !parsed.cls ? 'bad' : (dup ? 'dup' : 'ok');
    return { name: parsed.name, cls: parsed.cls, server: parsed.server || '', include: status === 'ok', status };
  });
  showImportPreviewStep();
}

function importBackToPaste() {
  // REQ-032：按来源返回对应步（粘贴名单 / WCL 链接）
  switchImportTab(importSource);
}

// REQ-182: report observations become editable main/off specs for new members only.
function wclImportSpecs(cls, player) {
  const valid = getGameSpecs(cls);
  const specs = [...new Set((player.specs || []).map(entry => {
    const mapped = window.IconMap?.specNameFromKey(cls, entry.name);
    if (!mapped) return '';
    return valid.find(name => name === mapped ||
      window.IconMap.specIcon(cls, name) === window.IconMap.specIcon(cls, mapped)) || '';
  }).filter(Boolean))];
  return { mainSpec: specs[0] || '', reportSpecs: specs };
}

function importSpecFields(row) {
  const valid = getGameSpecs(row.cls);
  const main = valid.includes(row.mainSpec) ? row.mainSpec : '待补充';
  const off = (row.reportSpecs || []).filter(name => valid.includes(name) && name !== main);
  const fields = { main_spec: main, spec: main, off_spec: off[0] || '', off_specs: off };
  return { ...fields, role: deriveMemberRoles(fields) };
}

function importSpecCell(row, index) {
  const valid = getGameSpecs(row.cls);
  const off = (row.reportSpecs || []).filter(name => valid.includes(name) && name !== row.mainSpec);
  return `${specIconHtml(row.cls, row.mainSpec)}<select class="form-select" aria-label="主专精" style="height:28px;padding:2px 6px" onchange="importUpdateRow(${index},'mainSpec',this.value)">
    <option value="">待补充</option>${valid.map(name => `<option value="${name}" ${row.mainSpec === name ? 'selected' : ''}>${name}</option>`).join('')}</select>
    ${off.length ? `<div style="font-size:12px;color:var(--text-secondary)">副：${off.join('、')}</div>` : ''}`;
}

function renderImportPreview() {
  const classOptions = sel => '<option value="">（选职业）</option>' +
    Object.keys(classMap).map(c => `<option value="${c}" ${sel === c ? 'selected' : ''}>${c}</option>`).join('');
  // REQ-048：departed-skip = 同名已离队未恢复（聚合确认中未勾选，跳过导入）
  // BUG-036（任务书 #12 补丁4）：文案精简为"离队未恢复"（原"已离队同名，未恢复"在状态列竖排换行）
  const statusText = { ok: '新成员', dup: '已存在', bad: '需修正', 'departed-skip': '离队未恢复' };
  // REQ-032：WCL 来源时在预览步顶部注明报告标题
  const srcEl = document.getElementById('importPreviewSource');
  if (importSource === 'wcl' && importWclTitle) {
    srcEl.textContent = `来自 WCL 报告：${importWclTitle}`;
    srcEl.style.display = '';
  } else {
    srcEl.style.display = 'none';
  }
  document.getElementById('importPreviewBody').innerHTML = importPreviewRows.map((r, i) => {
    const color = r.status === 'bad' ? 'var(--danger)' : (r.status === 'dup' || r.status === 'departed-skip' ? 'var(--warning)' : '');
    const nameCell = r.status === 'bad'
      ? `<input class="form-input" style="height:28px;padding:2px 6px" value="${r.name.replace(/"/g, '&quot;')}" oninput="importUpdateRow(${i},'name',this.value)">`
      : r.name;
    return `<tr${color ? ` style="color:${color}"` : ''}>
      <td class="center"><input type="checkbox" ${r.include ? 'checked' : ''} onchange="importUpdateRow(${i},'include',this.checked)"></td>
      <td>${nameCell}</td>
      <td style="white-space:nowrap"><span id="importClsIcon${i}">${classIconHtml(r.cls)}</span><select class="form-select" style="height:28px;padding:2px 6px" onchange="importUpdateRow(${i},'cls',this.value)">${classOptions(r.cls)}</select></td>
      <td style="font-size:12px;white-space:nowrap">${r.server || '—'}</td>
      <td id="importSpecCell${i}" style="white-space:nowrap">${importSpecCell(r, i)}</td>
      <td class="center" style="white-space:nowrap">${statusText[r.status]}</td>
      <td class="center"><button type="button" class="btn btn-sm btn-danger" onclick="importRemoveRow(${i})">剔除</button></td>
    </tr>`;
  }).join('');
}

function importUpdateRow(i, field, value) {
  const r = importPreviewRows[i];
  if (!r) return;
  r[field] = value;
  if (field === 'cls') {
    r.mainSpec = ''; r.reportSpecs = [];
    const icon = document.getElementById(`importClsIcon${i}`);
    if (icon) icon.innerHTML = classIconHtml(value);
  }
  if (field === 'cls' || field === 'mainSpec') {
    const cell = document.getElementById(`importSpecCell${i}`);
    if (cell) cell.innerHTML = importSpecCell(r, i);
  }
  // 不整表重绘（避免输入框失焦），状态在确认导入时最终校验
}

function importRemoveRow(i) {
  importPreviewRows.splice(i, 1);
  renderImportPreview();
}

// 规范 1.2.2 批处理例外：智能导入循环写入，完成后统一 reload 一次
let importConfirming = false; // BUG-024：防重复点击
let importRestorePending = null; // REQ-048：聚合确认上下文 { picked, collisions }

async function importConfirmRoster() {
  if (importConfirming) return;
  const picked = importPreviewRows.filter(r => r.include && r.name.trim() && r.cls);
  if (!picked.length) { showToast('没有可导入的成员（需勾选且名字、职业齐全）', 'error'); return; }

  // REQ-048（任务书 #12 补丁3）：撞已离队同名成员的行聚合确认——一次弹窗列全、默认全选恢复，
  // 替代原逐个浏览器 confirm。未勾选的跳过不导入，预览页标"已离队同名，未恢复"。
  // （恢复优先于新建：DB (guild_id,name,COALESCE(server,'')) 唯一索引下不恢复则无法新建同键成员）
  const collisions = [];
  for (const r of picked) {
    // REQ-095：两种来源同一口径——撞离队查找统一走 matchMemberByNameServer（候选=离队成员）
    const departed = findDepartedByNameServer(r.name.trim(), r.server || '');
    if (departed) collisions.push({ row: r, departed });
  }
  if (collisions.length) {
    importRestorePending = { picked, collisions };
    showImportRestoreModal(collisions);
    return;
  }
  await importExecute(picked, [], []);
}

// REQ-048：聚合确认弹窗
function showImportRestoreModal(collisions) {
  document.getElementById('importRestoreHint').textContent =
    `以下 ${collisions.length} 名成员同名已离队，勾选将恢复为正式成员（不新建）；未勾选的跳过导入。`;
  document.getElementById('importRestoreList').innerHTML = collisions.map((c, i) => `
    <label style="display:flex;align-items:center;gap:8px;padding:8px 4px;border-bottom:1px solid var(--border-color, #333);cursor:pointer">
      <input type="checkbox" id="importRestoreCb${i}" checked>
      <span style="font-weight:500">${c.row.name}</span>
      <span style="color:var(--text-muted);font-size:12px">${c.row.cls}${c.row.server ? ' · ' + c.row.server : ''}</span>
      <span style="margin-left:auto;font-size:12px;color:var(--warning)">已离队</span>
    </label>`).join('');
  openModal('importRestoreModal');
}

// REQ-048：返回导入预览，不做任何写入
function importRestoreCancel() {
  importRestorePending = null;
  closeModal('importRestoreModal');
}

// REQ-048：聚合确认——勾选的恢复、未勾选的跳过（预览页标出）、其余正常新建
async function importRestoreConfirm() {
  const pending = importRestorePending;
  if (!pending) return;
  const checkedIdx = [];
  pending.collisions.forEach((c, i) => {
    if (document.getElementById(`importRestoreCb${i}`).checked) checkedIdx.push(i);
  });
  const toRestore = checkedIdx.map(i => pending.collisions[i]);
  const skipped = pending.collisions.filter((c, i) => !checkedIdx.includes(i)).map(c => c.row);
  const collidingRows = new Set(pending.collisions.map(c => c.row));
  const toAdd = pending.picked.filter(r => !collidingRows.has(r));
  importRestorePending = null;
  closeModal('importRestoreModal');
  // BUG-035（任务书 #12 补丁4）：确认后立即更新预览行状态——未勾选恢复的行即时取消勾选
  // 并标黄"离队未恢复"，不等写库完成（此前要等整个导入执行完才更新，等待期误导用户）
  skipped.forEach(r => { r.status = 'departed-skip'; r.include = false; });
  renderImportPreview();
  await importExecute(toAdd, toRestore, skipped);
}

// REQ-048：导入执行体（原 importConfirmRoster 写路径）。
// skipped：同名离队未恢复的行——不导入，预览页标"已离队同名，未恢复"并停留预览页
async function importExecute(toAdd, toRestore, skipped) {
  const btn = document.getElementById('importConfirmBtn');
  importConfirming = true;
  btn.disabled = true;
  btn.dataset.originalText = btn.textContent;
  btn.textContent = '导入中...';
  try {
    // BUG-037（任务书 #12 补丁4）：逐行容错——单行写失败不拖死整批、不让已成功的行停在未刷新状态。
    // 23505（唯一约束冲突）给具体中文提示，其他错误走通用文案（用户提示分层）。
    const failReason = (e) => (e && e.code === '23505') ? '同名成员已存在或与已离队成员重名' : ((e && e.message) || '未知错误');
    const failedRows = [];
    for (const r of toAdd) {
      try {
        await window.CloudSync.saveCloudData('members', 'add', {
          name: r.name.trim(),
          server: r.server || '', // REQ-095：服务器随导入写库（此前解析出但丢弃）
          class: r.cls,
          ...importSpecFields(r),
          status: '正式',
          join_date: formatDate(new Date()),
          notes: ''
        });
      } catch (e) {
        console.error('导入成员失败:', r.name, e);
        failedRows.push({ name: r.name.trim(), reason: failReason(e) });
      }
    }
    for (const t of toRestore) {
      try {
        await window.CloudSync.saveCloudData('members', 'update', {
          ...t.departed,
          class: t.row.cls || t.departed.class, // 顺带更新本次输入的职业，其余字段保留原值
          server: t.row.server || '', // REQ-095：恢复顺带写入本次输入的服务器（与 saveMember 恢复链路同口径）
          status: '正式',
          id: t.departed.id
        });
      } catch (e) {
        console.error('恢复离队成员失败:', t.row.name, e);
        failedRows.push({ name: t.row.name.trim(), reason: failReason(e) });
      }
    }
    const addedOk = toAdd.length - failedRows.filter(f => toAdd.some(r => r.name.trim() === f.name)).length;
    const restoredOk = toRestore.length - failedRows.filter(f => toRestore.some(t => t.row.name.trim() === f.name)).length;
    if (addedOk > 0 || restoredOk > 0) {
      await window.CloudSync.reloadData('members');
      saveData();
      renderMembers();
      // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
      // ——有成功行才埋（纪律 3 禁失败也埋）；rows=新增+恢复行数，import_type=来源标签页枚举
      if (window.WBTrack) WBTrack.event('smart_import', { import_type: importSource, rows: addedOk + restoredOk });
    }
    const failedMsg = failedRows.length
      ? `，失败 ${failedRows.length} 个（${failedRows.slice(0, 3).map(f => `${f.name}：${f.reason}`).join('；')}${failedRows.length > 3 ? ' 等' : ''}）`
      : '';
    if (skipped.length) {
      // 有跳过行：停留预览页标出，由用户剔除或重新勾选后再导入
      renderImportPreview();
      showToast(`导入 ${addedOk} 个、恢复 ${restoredOk} 个，跳过 ${skipped.length} 个（同名离队未恢复）${failedMsg}`, failedRows.length ? 'error' : 'warning');
    } else if (failedRows.length && addedOk === 0 && restoredOk === 0) {
      showToast(`导入失败${failedMsg.replace('，失败', '：')}`, 'error');
    } else {
      if (!failedRows.length) closeModal('importMembersModal');
      else renderImportPreview();
      const restoredMsg = restoredOk ? `，恢复 ${restoredOk} 个已离队成员` : '';
      showToast(`成功导入 ${addedOk} 个成员${restoredMsg}${failedMsg}`, failedRows.length ? 'warning' : 'success');
    }
    // BUG-026（任务书 #12 补丁）：从 WCL 同步预览跳转过来的"添加为成员"，
    // 导入成功后回到同步预览弹窗，不阻塞后续考勤写入
    // BUG-032（任务书 #12 补丁2）：reload 后用新名单对 _pendingAdd 行重跑对照匹配，
    // 命中则移入①自动出席/②部分参战分区（随「确认写入考勤」一并写入），不再滞留③区
    if ((toAdd.length || toRestore.length) &&
        typeof wclSyncRows !== 'undefined' && wclSyncRows.some(r => r._pendingAdd)) {
      const activeMembers = appData.members.filter(m => m.status !== '离队');
      wclSyncRows.forEach(r => {
        if (!r._pendingAdd) return;
        r._pendingAdd = false;
        const member = wclMatchRosterMember(activeMembers, r); // REQ-180：跨服同名不得误回填
        if (member) {
          r.memberId = member.id;
          r.zone = r.bossFights >= (wclSyncMeta ? wclSyncMeta.bossFightTotal : 0) ? 'full' : 'partial';
          r.status = '出席';
          r.added = false;
        } else {
          r.added = true; // 兜底：reload 后仍未匹配到（异常），维持补丁1 的「已添加」灰显
        }
      });
      if (wclSyncMeta) {
        renderWclSyncPreview();
        openModal('wclSyncModal');
      }
    }
  } catch (e) {
    console.error('成员智能导入失败:', e);
    showToast('导入失败：云端同步出错', 'error');
  } finally {
    importConfirming = false;
    btn.disabled = false;
    btn.textContent = btn.dataset.originalText || '确认导入';
  }
}

// ==================== 考勤记录 ====================
function renderAttendance() {
  wclRenderNewReportsBanner();
  if (getAttendanceView() === 'calendar') {
    renderCalendar();
  } else {
    renderActivityList();
  }
}

function switchAttendanceView(view) {
  // REQ-011 + BUG-023：按「账号+公会」记住用户上次选择
  localStorage.setItem(getAttendanceViewStorageKey(), view);
  syncAttendanceViewUI();
}

// REQ-011：按当前视图偏好同步 tab 高亮与视图容器显隐（页面初始化/切页时也要调）
function syncAttendanceViewUI() {
  const view = getAttendanceView();
  // 任务书 #75-Day2：作用域收窄 #page-attendance（同 gotoActivityInAttendance，理由见其注释）
  document.querySelectorAll('#page-attendance .view-tab').forEach((tab, i) => {
    tab.classList.toggle('active', (view === 'calendar' && i === 0) || (view === 'list' && i === 1));
  });
  document.getElementById('calendarView').style.display = view === 'calendar' ? 'block' : 'none';
  document.getElementById('listView').style.display = view === 'list' ? 'block' : 'none';
  // 任务书 #70：已绑定 WCL 公会才显示「同步 WCL 报告」入口（viewer 由 edit-only 类隐藏）
  const wclSyncBtn = document.getElementById('wclReportsSyncBtn');
  if (wclSyncBtn) {
    const g = window.CloudSync && window.CloudSync.getCurrentGuild();
    wclSyncBtn.style.display = (g && g.wcl_guild_id) ? '' : 'none';
  }
  renderAttendance();
}

// 日历
function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  
  document.getElementById('calendarMonth').textContent = `${year}年 ${month + 1}月`;
  
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = formatDate(new Date());
  
  // 当月活动映射
  const activityMap = {};
  appData.activities.forEach(a => {
    const d = new Date(a.date);
    if (d.getFullYear() === year && d.getMonth() === month) {
      if (!activityMap[a.date]) activityMap[a.date] = [];
      activityMap[a.date].push(a);
    }
  });
  
  let html = '';
  
  // 空白格子
  for (let i = 0; i < firstDay; i++) {
    html += `<div class="calendar-day empty"></div>`;
  }
  
  // 日期格子
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isToday = dateStr === today;
    const hasActivity = activityMap[dateStr] && activityMap[dateStr].length > 0;
    const count = hasActivity ? activityMap[dateStr].length : 0;
    
    html += `
      <div class="calendar-day ${isToday ? 'today' : ''} ${hasActivity ? 'has-activity' : ''}" 
           onclick="${hasActivity ? `openDayActivities('${dateStr}')` : `createActivityOnDate('${dateStr}')`}">
        <div>${day}</div>
        ${hasActivity ? `<div class="day-count">${count}场</div>` : ''}
      </div>
    `;
  }
  
  document.getElementById('calendarDays').innerHTML = html;
}

function changeMonth(delta) {
  calendarDate.setMonth(calendarDate.getMonth() + delta);
  renderCalendar();
}

function goToToday() {
  calendarDate = new Date();
  renderCalendar();
}

function openDayActivities(dateStr) {
  const dayActivities = appData.activities.filter(a => a.date === dateStr);
  if (dayActivities.length === 1) {
    openAttendanceDetail(dayActivities[0].id);
  } else if (dayActivities.length > 1) {
    // 多个活动时，打开第一个，后续可优化为选择列表
    openAttendanceDetail(dayActivities[0].id);
  }
}

function createActivityOnDate(dateStr) {
  // BUG-012：viewer 无创建权限（CSS 无法覆盖日历格子的动态 onclick，此处 JS 守卫）
  if (window.CloudSync && window.CloudSync.isCloudMode() && !GuildRoles.can('attendance')) {
    showToast('当前为只读权限，无法创建活动', 'warning');
    return;
  }
  editingActivityId = null;
  document.getElementById('activityModalTitle').textContent = '创建活动';
  document.getElementById('activityDate').value = dateStr;
  document.getElementById('activityRaidName').value = '';
  document.getElementById('activityStartTime').value = '20:00';
  document.getElementById('activityEndTime').value = '23:00';
  document.getElementById('activityNotes').value = '';
  document.getElementById('activityWclUrl').value = '';
  // REQ-064：旧 team_tag 输入框已移除；此处一并清空团号（原补丁3漏清，日历格子连点会串值）
  document.getElementById('activityTeamLabel').value = '';
  raidSelectClose(); // BUG-027：自定义下拉，打开弹窗时确保面板收起
  updateActivityDuration();
  updateActivityConflictWarning();
  openModal('activityModal');
}

// ==================== REQ-018：考勤筛选 ====================
// 筛选状态存模块变量即可（不持久化）。
// 「本赛季」口径（V2.2 覆盖）：统一读 game_seasons.is_current 起点，未设当前赛季回退最近 90 天。
const ATT_FILTER_SEASON_DAYS = 90;
const attFilter = { memberId: '', statuses: new Set(), range: 'all', from: '', to: '', includeCancelled: false };

function attFilterChange() {
  attFilter.memberId = document.getElementById('attFilterMember').value;
  attFilter.statuses = new Set(Array.from(document.querySelectorAll('#attFilterStatuses input:checked')).map(cb => cb.value));
  attFilter.range = document.getElementById('attFilterRange').value;
  attFilter.from = document.getElementById('attFilterFrom').value;
  attFilter.to = document.getElementById('attFilterTo').value;
  attFilter.includeCancelled = document.getElementById('attFilterIncludeCancelled').checked;
  const isCustom = attFilter.range === 'custom';
  document.getElementById('attFilterFrom').style.display = isCustom ? '' : 'none';
  document.getElementById('attFilterTo').style.display = isCustom ? '' : 'none';
  renderActivityList();
}

function attFilterReset() {
  document.getElementById('attFilterMember').value = '';
  document.querySelectorAll('#attFilterStatuses input').forEach(cb => { cb.checked = false; });
  document.getElementById('attFilterRange').value = 'all';
  document.getElementById('attFilterFrom').value = '';
  document.getElementById('attFilterTo').value = '';
  document.getElementById('attFilterIncludeCancelled').checked = false;
  attFilterChange();
}

function getAttFilteredActivities() {
  let list = [...appData.activities];
  // 含已取消开关：默认关，关掉时已取消活动不进列表
  if (!attFilter.includeCancelled) list = list.filter(a => a.status !== 'cancelled');
  // 时间范围
  if (attFilter.range !== 'all') {
    let from = null;
    const to = attFilter.range === 'custom' ? (attFilter.to || null) : null;
    if (attFilter.range === 'custom') {
      from = attFilter.from || null;
    } else if (attFilter.range === 'season') {
      // REQ-018（V2.2 覆盖）：本赛季起点统一读 game_seasons.is_current；
      // 主数据未加载/未设当前赛季时回退最近 90 天
      from = getGameCurrentSeasonStart();
      if (!from) {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - ATT_FILTER_SEASON_DAYS);
        from = formatDate(cutoff);
      }
    } else {
      const days = parseInt(attFilter.range, 10);
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      from = formatDate(cutoff);
    }
    if (from) list = list.filter(a => a.date >= from);
    if (to) list = list.filter(a => a.date <= to);
  }
  // 成员：该活动有此成员的考勤记录
  if (attFilter.memberId) {
    list = list.filter(a => attendanceRows(a).some(att => att.member_id === attFilter.memberId || att.person_id === appData.members.find(m=>m.id===attFilter.memberId)?.person_id));
  }
  // 状态多选：选中具体成员时按其状态匹配；全部成员时任一成员状态命中即保留
  if (attFilter.statuses.size > 0) {
    list = list.filter(a => attendanceRows(a).some(att =>
      (!attFilter.memberId || att.member_id === attFilter.memberId || att.person_id === appData.members.find(m=>m.id===attFilter.memberId)?.person_id) && attFilter.statuses.has(att.status)));
  }
  return list;
}

// 出勤率小计：复用全站唯一算法源 getAttendanceStats，对筛选后的活动集聚合
// （getAttendanceStats 内部跳过已取消活动，与全站统计口径一致）
function attRenderFilterSubtotal(activities) {
  const el = document.getElementById('attFilterSubtotal');
  if (!el) return;
  const targets = attFilter.memberId
    ? appData.members.filter(m => m.id === attFilter.memberId)
    : statisticsMembers();
  let present = 0, total = 0;
  targets.forEach(m => {
    const s = getAttendanceStats(m.id, activities);
    present += s.present;
    total += s.total;
  });
  const rate = total > 0 ? Math.round((present / total) * 100) : 0;
  el.textContent = `小计（${personMode()==='person'?'团员':'历史角色'}）：出勤率 ${rate}%（出勤 ${present}/应到 ${total}）`;
}

// ==================== REQ-017-B：活动批量删除 ====================
let activitySelectedIds = new Set();

function activityToggleSelect(id, checked) {
  if (checked) activitySelectedIds.add(id);
  else activitySelectedIds.delete(id);
  activityUpdateBatchToolbar();
}

function activityClearSelection() {
  activitySelectedIds.clear();
  activityUpdateBatchToolbar();
  renderActivityList();
}

function activityUpdateBatchToolbar() {
  const toolbar = document.getElementById('activityBatchToolbar');
  const countEl = document.getElementById('activityBatchCount');
  if (!toolbar) return;
  toolbar.style.display = activitySelectedIds.size > 0 ? 'flex' : 'none';
  if (countEl) countEl.textContent = `已选择 ${activitySelectedIds.size} 个活动`;
  const btn = document.getElementById('activityBatchDeleteBtn');
  if (btn) btn.textContent = `批量删除（${activitySelectedIds.size}）`;
}

// ==================== 通用批量删除二次确认弹窗（REQ-017-B 活动 / REQ-042 成员共用） ====================
let batchDeleteBusy = false;
let batchDeleteOnConfirm = null;
// BUG-077（任务书 #38 WP1）：确认/忙碌按钮文案按入口参数化——批量离队=「确认离队/离队中...」，
// 批量删除（活动/默认）=「确认删除/删除中...」；不传参维持默认删除语义。
let batchDeleteLabels = { confirm: '确认删除', busy: '删除中...' };

function openBatchDeleteModal({ title, lines, warning, onConfirm, confirmLabel, busyLabel }) {
  document.getElementById('batchDeleteTitle').textContent = title;
  document.getElementById('batchDeleteList').innerHTML =
    lines.map(l => `<div class="batch-delete-item">${l}</div>`).join('');
  document.getElementById('batchDeleteWarning').textContent = warning;
  batchDeleteOnConfirm = onConfirm;
  batchDeleteLabels = { confirm: confirmLabel || '确认删除', busy: busyLabel || '删除中...' };
  const btn = document.getElementById('batchDeleteConfirmBtn');
  btn.disabled = false;
  btn.textContent = batchDeleteLabels.confirm;
  openModal('batchDeleteModal');
}

async function confirmBatchDelete() {
  if (batchDeleteBusy || !batchDeleteOnConfirm) return; // 防重复点击
  batchDeleteBusy = true;
  const btn = document.getElementById('batchDeleteConfirmBtn');
  btn.disabled = true;
  btn.textContent = batchDeleteLabels.busy;
  try {
    await batchDeleteOnConfirm();
  } finally {
    batchDeleteBusy = false;
    batchDeleteOnConfirm = null;
    btn.disabled = false;
    btn.textContent = batchDeleteLabels.confirm;
  }
}

function activityBatchDelete() {
  const acts = appData.activities.filter(a => activitySelectedIds.has(a.id));
  if (!acts.length) { showToast('未选择任何活动', 'warning'); return; }
  openBatchDeleteModal({
    title: `批量删除活动（${acts.length}）`,
    lines: [...acts].sort((a, b) => a.date.localeCompare(b.date))
      .map(a => `${a.raid_name || '未命名活动'} — 📅 ${a.date}`),
    warning: '⚠ 删除后不可恢复，活动的考勤记录将一并删除',
    onConfirm: async () => {
      // 规范 1.2.2 批处理例外：并发写库，完成后统一 reload 一次 + 单次 render
      // （DB 外键 ON DELETE CASCADE 级联删考勤，无需显式删考勤）
      // BUG-029（任务书 #12 补丁）：串行改并发——代理冷缓存下单个 DELETE 可达 2-4.6s，
      // 串行 N 次等待过长；且 reloadData 失败时必须报错误而不是成功 toast
      try {
        const results = await Promise.allSettled(
          acts.map(a => window.CloudSync.saveCloudData('activities', 'delete', { id: a.id }))
        );
        const ok = results.filter(r => r.status === 'fulfilled').length;
        const fail = results.length - ok;
        results.forEach((r, i) => { if (r.status === 'rejected') console.error('批量删除活动失败:', acts[i].id, r.reason); });
        await window.CloudSync.reloadData('activities');
        saveData();
        activitySelectedIds.clear();
        closeModal('batchDeleteModal');
        renderAttendance();
        if (fail) showToast(`删除完成：成功 ${ok} 个，失败 ${fail} 个`, 'warning');
        else showToast(`已删除 ${ok} 个活动`, 'success');
      } catch (e) {
        console.error('批量删除活动后刷新失败:', e);
        showToast('删除可能已提交，但刷新数据失败：' + (e.message || '请手动刷新页面'), 'error');
      }
    }
  });
}

// 列表视图
function renderActivityList() {
  const activities = getAttFilteredActivities().sort((a, b) => new Date(b.date) - new Date(a.date));
  const container = document.getElementById('activityList');

  // REQ-018：成员下拉跟随成员名单刷新（保留当前选择；成员被删则回落"全部成员"）
  const memberSel = document.getElementById('attFilterMember');
  if (memberSel) {
    const cur = memberSel.value;
    memberSel.innerHTML = '<option value="">全部成员</option>' +
      appData.members.filter(m => m.status !== '离队').map(m => `<option value="${m.id}">${memberDisplayName(m)}</option>`).join('');
    memberSel.value = cur;
    if (memberSel.value !== cur) { attFilter.memberId = ''; }
  }

  if (!activities.length) {
    const hasAny = appData.activities.length > 0;
    container.innerHTML = hasAny
      ? `<div class="empty-state"><div class="empty-icon">🔍</div><div class="empty-text">无符合筛选条件的活动</div></div>`
      : `<div class="empty-state"><div class="empty-icon">📅</div><div class="empty-text">暂无活动记录</div><button class="btn btn-primary" onclick="showActivityModal()">+ 创建第一个活动</button></div>`;
    activityUpdateBatchToolbar();
    attRenderFilterSubtotal(activities);
    return;
  }
  
  container.innerHTML = activities.map(a => {
    // BUG-107（任务书 #62 §3）：统计剔除已删除成员考勤行——判定口径同 #27-补丁2（id 优先、状态回退）：
    // id 命中成员表（含离队）= 在案；id 定位不到 / id 为空（硬删除 DB 置 NULL，member_name 快照保留）= 已删除。
    // 只改统计口径，考勤记录与明细灰显「已删除」不动。
    const attActive = a.attendance_mode==='person' ? attendanceRows(a) : a.attendees.filter(att => att.member_id && appData.members.some(m => m.id === att.member_id));
    const present = attActive.filter(att => att.status === '出席' || att.status === '替补' || att.status === '迟到').length;
    const absent = attActive.filter(att => att.status === '缺席').length;
    const total = a.attendance_mode==='person' ? attendanceRows(a).length : appData.members.filter(m => m.status !== '离队').length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    // REQ-020：已取消活动灰显 + 徽标
    const isCancelled = a.status === 'cancelled';
    // REQ-028：同标签同日时间交叉的活动黄色左边条 + ⚠（双向：本活动看别人与别人看自己规则相同）
    const conflicts = findActivityConflicts(a, a.id);
    const conflictTitle = conflicts.length
      ? `时间冲突：${conflicts.map(c => `《${c.raid_name || '未命名活动'}》（${c.start_time || '--:--'}-${c.end_time || '--:--'}）`).join('、')}`
      : '';

    return `
      <div class="activity-item${isCancelled ? ' activity-cancelled' : ''}${conflicts.length ? ' activity-conflict' : ''}" data-activity-id="${a.id}"${conflictTitle ? ` title="${conflictTitle}"` : ''} onclick="openAttendanceDetail('${a.id}')">
        <input type="checkbox" class="activity-select-checkbox" title="选择" ${activitySelectedIds.has(a.id) ? 'checked' : ''}
               onclick="event.stopPropagation()" onchange="activityToggleSelect('${a.id}', this.checked)">
        <div class="activity-info">
          <h4>${conflicts.length ? '<span class="conflict-icon">⚠</span> ' : ''}${a.raid_name || '未命名活动'}${isCancelled ? ' <span class="badge badge-inactive">已取消</span>' : ''}</h4>
          <div class="activity-meta">
            <span>📅 ${a.date}</span>
            <span>⏰ ${a.start_time || '--:--'} - ${a.end_time || '--:--'}</span>
            ${a.team_label ? `<span class="tag tag-gold" title="团号">${/^\d+$/.test((a.team_label || '').trim()) ? `${(a.team_label || '').trim()} 团` : `团号：${a.team_label}`}</span>` : ''}
            <span>👥 ${attendanceRows(a).length} ${a.attendance_mode==='person'?'团员':'角色（历史口径）'}登记</span>
            ${a.wcl_snapshot ? '<span class="tag tag-blue" title="已核对 WCL 报告并保存快照；已有考勤标记保留">WCL 已核对</span>' : ''}
          </div>
          ${conflicts.length ? `<div class="activity-conflict-line">⚠ 与 ${conflicts.map(c => `《${c.raid_name || '未命名活动'}》${c.start_time || '--:--'}-${c.end_time || '--:--'}`).join('、')} 冲突</div>` : ''}
        </div>
        <div class="activity-stats">
          <div class="activity-stat">
            <div class="activity-stat-num" style="color:var(--success)">${present}</div>
            <div class="activity-stat-label">出勤</div>
          </div>
          <div class="activity-stat">
            <div class="activity-stat-num" style="color:var(--danger)">${absent}</div>
            <div class="activity-stat-label">缺席</div>
          </div>
          <div class="activity-stat">
            <div class="activity-stat-num">${rate}%</div>
            <div class="activity-stat-label">出勤率</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // REQ-017-B：剔除已不存在的选中项（如被他人删除），并同步工具条；REQ-018：刷新小计
  activitySelectedIds.forEach(id => { if (!appData.activities.some(a => a.id === id)) activitySelectedIds.delete(id); });
  activityUpdateBatchToolbar();
  attRenderFilterSubtotal(activities);
}

function editAttendanceReport() {
  const activity = appData.activities.find(row => row.id === currentActivityId);
  if (!activity || !GuildRoles.can('attendance') || activity.status === 'cancelled') return;
  if (attendanceHasUnsavedMarks(activity)) { showToast('考勤有未保存修改，请先保存考勤再编辑日志。', 'warning'); return; }
  showActivityModal(activity);
  document.getElementById('activityWclUrl').focus();
}

function showActivityModal(activity = null) {
  if (activitySaving) return;
  activityModalEpoch++;
  activityCreateId = activity ? null : crypto.randomUUID();
  editingActivityId = activity ? activity.id : null;
  document.getElementById('activityModalTitle').textContent = activity ? '编辑活动' : '创建活动';
  document.getElementById('activityDate').value = activity ? activity.date : formatDate(new Date());
  document.getElementById('activityRaidName').value = activity ? activity.raid_name : '';
  document.getElementById('activityStartTime').value = activity ? activity.start_time : '20:00';
  document.getElementById('activityEndTime').value = activity ? activity.end_time : '23:00';
  document.getElementById('activityNotes').value = activity ? activity.notes || '' : '';
  // REQ-014：回填 WCL 链接
  document.getElementById('activityWclUrl').value = activity ? (activity.wcl_url || '') : '';
  // REQ-062：回填团号
  document.getElementById('activityTeamLabel').value = activity ? (activity.team_label || '') : '';
  raidSelectClose(); // BUG-027：自定义下拉，打开弹窗时确保面板收起
  updateActivityDuration();
  updateActivityConflictWarning();
  openModal('activityModal');
}

// REQ-012：活动时长实时显示（结束早于开始按跨天计算并提示）
function updateActivityDuration() {
  const el = document.getElementById('activityDuration');
  if (!el) return;
  const start = document.getElementById('activityStartTime').value;
  const end = document.getElementById('activityEndTime').value;
  if (!start || !end) { el.textContent = ''; return; }
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  let crossDay = false;
  if (diff < 0) { diff += 24 * 60; crossDay = true; }
  if (diff === 0) { el.textContent = '⚠️ 起止时间相同，请确认'; el.style.color = 'var(--warning)'; return; }
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  el.textContent = `⏱ 时长：${h > 0 ? h + ' 小时 ' : ''}${m > 0 ? m + ' 分钟' : ''}${crossDay ? '（跨天，结束时间为次日）' : ''}`.trim();
  el.style.color = crossDay ? 'var(--warning)' : 'var(--text-muted)';
}

// 防重复提交标志
let activitySaving = false;
let activityCreateId = null;
let activityModalEpoch = 0;

// REQ-183: compare independently reloaded data, never cached state after a failed read.
function activitySaveMatches(row, payload) {
  return ['date', 'raid_name', 'notes', 'wcl_url', 'wcl_report_code', 'team_label'].every(key =>
    (row[key] || '') === (payload[key] || '')) &&
    ['start_time', 'end_time'].every(key => (row[key] || '').slice(0,5) === (payload[key] || '').slice(0,5));
}

// REQ-014：校验 WCL 链接并解析报告编号
// 返回 { url, code }；空输入返回 { url:'', code:'' }；非 warcraftlogs.com 域名返回 null
function parseWclUrl(input) {
  const url = (input || '').trim();
  if (!url) return { url: '', code: '' };
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== 'warcraftlogs.com' && !host.endsWith('.warcraftlogs.com')) return null;
  const m = parsed.pathname.match(/\/reports\/([A-Za-z0-9]+)/);
  return m ? { url, code: m[1] } : null;
}

async function saveActivity() {
  if (activitySaving) return;
  if (!GuildRoles.can('attendance')) return;
  if (editingActivityId && appData.activities.find(a => a.id === editingActivityId)?.status === 'cancelled') {
    showToast('请先恢复活动再编辑', 'warning'); return;
  }
  activitySaving = true;
  const saveGuildId = window.CloudSync.getCurrentGuild()?.id;
  const saveEpoch = activityModalEpoch;
  let attemptedPayload = null;
  const isNewActivity = !editingActivityId;
  const stillCurrent = () => window.CloudSync.getCurrentGuild()?.id === saveGuildId &&
    activityModalEpoch === saveEpoch && document.getElementById('activityModal').classList.contains('show');
  const saveBtn = document.getElementById('activitySaveBtn');
  if (saveBtn) { saveBtn.dataset.originalText = saveBtn.textContent; saveBtn.disabled = true; saveBtn.textContent = '保存中...'; }

  const date = document.getElementById('activityDate').value;
  const raidName = document.getElementById('activityRaidName').value.trim();
  
  if (!date) { showToast('请选择日期', 'error'); activitySaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; } return; }
  if (!raidName) { showToast('请输入团本名称', 'error'); activitySaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; } return; }

  // REQ-014：WCL 链接校验（域名必须是 warcraftlogs.com），并解析报告编号
  const wclParsed = parseWclUrl(document.getElementById('activityWclUrl').value);
  if (wclParsed === null) {
    showToast('WCL 链接格式不正确，请输入 warcraftlogs.com 的链接', 'error');
    activitySaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
    return;
  }
  
  const activityData = {
    date,
    raid_name: raidName,
    start_time: document.getElementById('activityStartTime').value,
    end_time: document.getElementById('activityEndTime').value,
    notes: document.getElementById('activityNotes').value.trim(),
    wcl_url: wclParsed.url,
    wcl_report_code: wclParsed.code,
    // REQ-062：团号（trim；空串不显示徽章）。REQ-064：旧 team_tag 已并入本字段，不再读写
    team_label: document.getElementById('activityTeamLabel').value.trim()
  };
  if (wclParsed.code && appData.activities.some(row => row.id !== (editingActivityId || activityCreateId) &&
      (row.wcl_report_code || parseWclUrl(row.wcl_url)?.code) === wclParsed.code)) {
    showToast('这份 WCL 报告已关联其他活动，请先核对。', 'error');
    activitySaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
    return;
  }
  // REQ-028：时间冲突仅弹窗内黄色警告条提示（updateActivityConflictWarning 实时刷新），不阻断保存

  // 严格 DB-first
  try {
    // BUG-019：保存后把日历切到活动所在月份，保证新活动即时可见
    // （否则在“翻到其他月份后用创建按钮”的入口下，活动落在当月之外，看似未刷新）
    calendarDate = new Date(date + 'T00:00:00');
    if (editingActivityId) {
      const activity = appData.activities.find(a => a.id === editingActivityId);
      if (!activity) return;
      const previousCode = activity.wcl_report_code || parseWclUrl(activity.wcl_url)?.code || '';
      if (activity.wcl_snapshot && previousCode !== activityData.wcl_report_code) {
        if (!activityData.wcl_report_code) {
          showToast('此活动已有同步快照，请更换为有效报告；旧考勤不会自动清除。', 'warning');
          return;
        }
        const guild = window.CloudSync.getCurrentGuild();
        if (!GuildRoles.can('attendance') || activity.status === 'cancelled' || !guild) return;
        const data = await wclApiPost('/api/wcl/report-summary', { reportCode: activityData.wcl_report_code, guildId: guild.id });
        if (window.CloudSync.getCurrentGuild()?.id !== guild.id || editingActivityId !== activity.id || !document.getElementById('activityModal').classList.contains('show')) return;
        buildWclSyncPreview(activity, activityData.wcl_report_code, data, activityData);
        openModal('wclSyncModal');
        return;
      }
      // Editing activity metadata must not rewrite existing attendance rows.
      const payload = { ...activityData, boss: activity.boss, id: editingActivityId };
      attemptedPayload = payload;
      await cloudCrud('activities', 'update', payload, { renderFn: renderAttendance, silentError: true });
      if (!stillCurrent()) return;
      wclBoardCache.clear();
      if (currentActivityId === payload.id && document.getElementById('attendanceDetailModal').classList.contains('show')) {
        const refreshed = appData.activities.find(row => row.id === payload.id);
        if (refreshed) {
          renderAttendanceReportActions(refreshed);
          renderWclRaidBoard(refreshed);
        }
      }
      rememberRecentRaidName(raidName); // REQ-029：真实写库成功才记最近使用
      // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
      if (window.WBTrack) WBTrack.event('attendance_save', { marked: appData.members.filter(m => m.status !== '离队').length });
      showToast('活动已更新', 'success');
    } else {
      // Fresh read before a new linked activity; a previous window may have saved it.
      if (activityData.wcl_report_code) {
        await window.CloudSync.reloadData('activities');
        if (!stillCurrent()) return;
        if (appData.activities.some(a => a.id !== activityCreateId &&
            (a.wcl_report_code || parseWclUrl(a.wcl_url)?.code) === activityData.wcl_report_code)) {
          renderAttendance();
          showToast('这份报告已有关联活动，请打开已有活动继续处理，无需重新创建。', 'warning');
          return;
        }
      }
      if(!appData.peopleReady)throw Error(appData.peopleError||'团员资料尚未加载完成，请稍后重试创建活动');
      await cloudCrud('people','ensure',{}, {renderFn:()=>{},silentError:true});
      const attendees = appData.peopleReady ? [] : appData.members.filter(m => m.status !== '离队').map(m => ({
        member_id: m.id, status: '缺席', notes: ''
      }));
      const payload = { ...activityData, id: activityCreateId, status: 'normal', attendees };
      attemptedPayload = payload;
      await cloudCrud('activities', 'add', payload, { renderFn: renderAttendance, silentError: true });
      if (!stillCurrent()) return;
      rememberRecentRaidName(raidName); // REQ-029
      // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
      if (window.WBTrack) WBTrack.event('attendance_save', { marked: attendees.length });
      showToast('活动已创建', 'success');
    }
    closeModal('activityModal'); // BUG-080 同族（任务书 #47 WP2-#3）：成功才关弹窗——失败保弹窗留输入便于重试（与 saveMember 口径对齐）
  } catch (e) {
    console.error('活动保存失败:', e);
    if (!stillCurrent()) return;
    if (attemptedPayload?.id) {
      if (saveBtn) saveBtn.textContent = '正在核对保存结果...';
      try {
        await window.CloudSync.reloadData('activities');
        if (!stillCurrent()) return;
        const saved = appData.activities.find(a => a.id === attemptedPayload.id);
        saveData();
        renderAttendance();
        if (saved) {
          // Future manual saves edit this row; never restart creation or rewrite attendance.
          editingActivityId = saved.id;
          document.getElementById('activityModalTitle').textContent = '编辑活动';
          if (!activitySaveMatches(saved, attemptedPayload)) {
            showToast('已找到活动，但资料与此次输入不同。输入已保留，请核对后保存；不会重复创建。', 'warning');
            return;
          }
          const missing = (attemptedPayload.attendees || []).filter(a =>
            !(saved.attendees || []).some(existing => existing.member_id === a.member_id));
          closeModal('activityModal');
          if (isNewActivity && missing.length) {
            openAttendanceDetail(saved.id);
            showToast(`已核实活动已创建，${missing.length} 人的初始考勤尚未保存。请在此活动同步或保存考勤，无需重建。`, 'warning');
          } else {
            showToast('已核实活动保存成功，无需重复操作。', 'success');
          }
          return;
        }
        showToast('暂未查到保存记录，输入已保留。可重试保存，本次重试不会重复创建活动。', 'warning');
      } catch (readError) {
        if (stillCurrent()) showToast('网络异常，暂时无法确认保存结果。请保留此窗口稍后重试，不要另建同一活动。', 'warning');
      }
    } else {
      showToast(e.message || '读取活动失败，尚未提交保存，请稍后重试', 'error');
    }
  } finally {
    activitySaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存'; }
  }
}

function renderAttendanceReportActions(activity) {
  const reportActions = document.getElementById('attendanceWclActions');
  reportActions.open = false;
  const reportLink = document.getElementById('attendanceWclBtn');
  const report = parseWclUrl(activity.wcl_url);
  document.getElementById('attendanceReplay').href = 'replay.html' + (report?.code ? '#' + encodeURIComponent(report.url) : '');
  reportLink.hidden = !report?.code;
  reportLink.href = report?.code ? report.url : '#';
  const hasReport = !!(activity.wcl_report_code || report?.code);
  document.getElementById('attendanceWclSyncBtn').hidden = !hasReport || activity.status === 'cancelled';
  const editReport = document.getElementById('attendanceWclEditBtn');
  editReport.hidden = activity.status === 'cancelled';
  editReport.textContent = hasReport ? '编辑活动与链接' : '添加 WCL 链接';
  const battleButton = document.getElementById('guildBattleOpen');
  battleButton.hidden = !activity.id || !window.CloudSync.getCurrentGuild() || !GuildBattleEditor.canOpen();
  reportActions.hidden = !report?.code && battleButton.hidden && (editReport.hidden || !GuildRoles.can('attendance'));
}

function openAttendanceDetail(activityId) {
  currentActivityId = activityId;
  const activity = appData.activities.find(a => a.id === activityId);
  if (!activity) return;
  
  document.getElementById('attendanceDetailTitle').textContent = activity.raid_name;
  document.getElementById('attendanceDetailSubtitle').textContent = 
    `📅 ${activity.date} | ⏰ ${activity.start_time || '--:--'} - ${activity.end_time || '--:--'}`;
  
  renderAttendanceReportActions(activity);

  // REQ-020：已取消活动——顶部横幅、取消/恢复按钮文案、状态标记控件禁用
  const isCancelled = activity.status === 'cancelled';
  const cancelledBanner = document.getElementById('attendanceCancelledBanner');
  if (cancelledBanner) cancelledBanner.style.display = isCancelled ? '' : 'none';
  const cancelBtn = document.getElementById('activityCancelBtn');
  if (cancelBtn) cancelBtn.textContent = isCancelled ? '恢复活动' : '取消活动';
  document.querySelectorAll('#attendanceBulkBar button').forEach(b => { b.disabled = isCancelled; });
  // REQ-017-A：已取消活动时勾选批量条同样禁用（跟随上方批量四键的禁用逻辑）
  document.querySelectorAll('#attendancePickBar button').forEach(b => { b.disabled = isCancelled; });
  // REQ-017-A：每次打开详情清空勾选状态
  attPickedIds.clear();

  renderAttendanceMembers(activity);
  updateWclImportedBanner(activity); // REQ-037
  renderWclRaidBoard(activity); // 任务书 #70：团本速览看板（有 WCL 报告才渲染）
  openModal('attendanceDetailModal');
}

// ==================== REQ-017-A：考勤区勾选批量标记 ====================
// 只改 UI 状态（各行 status select 的值），保存仍走「保存考勤」按钮（saveAttendance 整表收集）
let attPickedIds = new Set();

function attPickToggle(memberId, checked) {
  if (checked) attPickedIds.add(memberId);
  else attPickedIds.delete(memberId);
  attUpdatePickBar();
}

function attUpdatePickBar() {
  const bar = document.getElementById('attendancePickBar');
  const countEl = document.getElementById('attendancePickCount');
  if (!bar) return;
  bar.style.display = attPickedIds.size > 0 ? 'flex' : 'none';
  if (countEl) countEl.textContent = `已选 ${attPickedIds.size} 人`;
}

// 批量标记：仅作用于勾选成员，与 setAllAttendance 同口径（select 值 + 出勤 checkbox 联动）
function attPickMark(status) {
  attPickedIds.forEach(memberId => {
    const sel = document.querySelector(`.attend-status-select[data-member="${memberId}"]`);
    if (!sel || sel.disabled) return;
    sel.value = status;
    const checkbox = document.querySelector(`.attend-checkbox[data-member="${memberId}"]`);
    if (checkbox) checkbox.checked = status === '出席' || status === '替补' || status === '迟到';
  });
  updateAttendanceStatsLine(); // REQ-055
}

function attPickClear() {
  attPickedIds.clear();
  document.querySelectorAll('.attend-pick-checkbox').forEach(cb => { cb.checked = false; });
  attUpdatePickBar();
}

// ==================== REQ-037：WCL 已导入提示条 ====================
// 显示条件：活动有 wcl_snapshot 且并非全员已标记；隐藏口径（与 REQ-033「已标记」一致）：
// 全部非离队成员都有考勤行且状态非占位「缺席」。N 优先取快照 imported（新快照），旧快照回退为已标记人数。
function updateWclImportedBanner(activity) {
  const banner = document.getElementById('attendanceWclBanner');
  if (!banner) return;
  const snap = activity.wcl_snapshot;
  if(activity.attendance_mode==='person'){banner.textContent=snap?'WCL按团员合并：同一人的参战角色只计一次出席。未参战团员请人工核对。':'';banner.style.display=snap?'':'none';return;}
  if (!snap) { banner.style.display = 'none'; return; }
  const members = appData.members.filter(m => m.status !== '离队');
  const marked = members.filter(m => {
    const att = activity.attendees.find(a => a.member_id === m.id);
    return att && att.status && att.status !== '缺席';
  }).length;
  if (members.length > 0 && marked >= members.length) { banner.style.display = 'none'; return; }
  const n = (typeof snap.imported === 'number') ? snap.imported : marked;
  banner.textContent = `上次 WCL 确认写入 ${n} 条考勤，已有状态保留。日志以外的成员请手动核对（请假/替补），未标记的默认缺席。`;
  banner.style.display = '';
}

function renderAttendanceMembers(activity) {
  if(activity.attendance_mode==='person'){renderPersonAttendance(activity);return;}
  // REQ-042（软删除）：活跃成员全量展示；已离队成员若在该活动有考勤行（历史记录）也展示，
  // 名字后加灰色「已离队」标记，状态仍可编辑（其考勤行随 saveAttendance 整表收集而保留）
  const members = appData.members.filter(m =>
    m.status !== '离队' || activity.attendees.some(a => a.member_id === m.id));
  const container = document.getElementById('attendanceMembersList');
  const isCancelled = activity.status === 'cancelled'; // REQ-020：已取消活动禁用状态标记控件

  const membersHtml = members.map(m => {
    const attendee = activity.attendees.find(a => a.member_id === m.id);
    const status = attendee ? attendee.status : '缺席';
    const cls = classMap[m.class] || '';
    const checked = status === '出席' || status === '替补' || status === '迟到';
    const departed = m.status === '离队';
    const mainSpec = m.main_spec || m.spec || '';
    const roles = m.role || [];
    const roleTagsHtml = roles.length > 0 ? roles.map(r => {
      const type = roleTypeMap[r] || 'dps';
      return `<span class="member-role-tag ${type}">${r}</span>`;
    }).join(' ') : '';

    return `
      <div class="attend-member-row${departed ? ' member-row-departed' : ''}">
        <input type="checkbox" class="attend-pick-checkbox" data-member="${m.id}" title="选中以批量标记"
               ${attPickedIds.has(m.id) ? 'checked' : ''} ${isCancelled ? 'disabled' : ''}
               onchange="attPickToggle('${m.id}', this.checked)">
        <input type="checkbox" class="attend-checkbox" data-member="${m.id}"
               ${checked ? 'checked' : ''} ${isCancelled ? 'disabled' : ''}
               onchange="toggleAttendStatus(this, '${m.id}')">
        <div class="attend-name">
          <span class="class-${cls}" style="font-weight:500">${memberDisplayName(m)}</span>${departed ? ' <span class="member-departed">（已离队）</span>' : ''}
          <span style="color:var(--text-muted);font-size:11px;margin-left:8px">${classIconHtml(m.class)}${m.class}${mainSpec ? '·' + mainSpec : ''}</span>
          ${roleTagsHtml ? `<span style="margin-left:6px">${roleTagsHtml}</span>` : ''}
        </div>
        <select class="attend-status-select" data-member="${m.id}" ${isCancelled ? 'disabled' : ''} onchange="updateAttendCheckbox(this)">
          <option value="出席" ${status === '出席' ? 'selected' : ''}>出席</option>
          <option value="缺席" ${status === '缺席' ? 'selected' : ''}>缺席</option>
          <option value="迟到" ${status === '迟到' ? 'selected' : ''}>迟到</option>
          <option value="替补" ${status === '替补' ? 'selected' : ''}>替补</option>
          <option value="请假" ${status === '请假' ? 'selected' : ''}>请假</option>
        </select>
      </div>
    `;
  }).join('');

  // 任务书 #27 WP2：已删除成员的考勤行（member_id 为空）按 member_name 快照展示——
  // 灰色黯淡 + 「已删除」徽标，状态只读（不再可编辑）；saveAttendance 整表收集时按原状保留
  const deletedHtml = (activity.attendees || []).filter(a => !a.member_id && a.member_name).map(a => `
    <div class="attend-member-row member-row-departed">
      <span class="attend-deleted-spacer"></span>
      <span class="attend-deleted-spacer"></span>
      <div class="attend-name">
        <span class="member-departed" style="font-weight:500">${a.member_name}</span> <span class="tag tag-grey">已删除</span>
      </div>
      <span class="attend-status-readonly">${a.status}</span>
    </div>
  `).join('');
  container.innerHTML = membersHtml + deletedHtml;

  // REQ-017-A：重绘后剔除已不在名单中的勾选（如 WCL 同步刷新），并同步批量条显隐
  const renderedIds = new Set(members.map(m => m.id));
  attPickedIds.forEach(id => { if (!renderedIds.has(id)) attPickedIds.delete(id); });
  attUpdatePickBar();
  updateAttendanceStatsLine(); // REQ-055：渲染后同步统计行
}

// REQ-055：考勤编辑弹窗实时统计行——从 DOM 下拉当前值聚合（0 项灰显不隐藏，位置稳定）
function updateAttendanceStatsLine() {
  personSyncSelections();
  const el = document.getElementById('attendanceStatsLine');
  if (!el) return;
  const counts = { '出席': 0, '替补': 0, '请假': 0, '缺席': 0, '迟到': 0 };
  let total = 0;
  document.querySelectorAll('.attend-status-select').forEach(sel => {
    total++;
    if (counts[sel.value] !== undefined) counts[sel.value]++;
  });
  el.innerHTML = `已登记 ${total} 人：` + Object.entries(counts).map(([k, n]) =>
    `<span class="${n === 0 ? 'att-stat-zero' : ''}">${k} ${n}</span>`).join(' · ');
}

// REQ-020：取消/恢复活动。仅改 activities.status，不删任何考勤记录；
// 统计侧由 getAttendanceStats 过滤 cancelled，恢复正常即重新计入。
let activityCancelling = false;
async function toggleActivityCancelled() {
  if (activityCancelling) return;
  const activity = appData.activities.find(a => a.id === currentActivityId);
  if (!activity) return;
  const cancelling = activity.status !== 'cancelled';
  activityCancelling = true;
  const btn = document.getElementById('activityCancelBtn');
  if (btn) { btn.disabled = true; btn.textContent = '处理中...'; }

  // 严格 DB-first
  try {
    const payload = { ...activity, status: cancelling ? 'cancelled' : 'normal', id: activity.id };
    await cloudCrud('activities', 'update', payload, { renderFn: renderAttendance });
    showToast(cancelling ? '活动已取消，其考勤不再计入出勤率' : '活动已恢复正常', 'success');
    // REQ-047（任务书 #12 补丁2）：成功后自动关闭弹窗，列表灰显/徽标即为可视反馈；
    // 失败时 cloudCrud 已弹错误 toast，弹窗保持打开便于重试
    closeModal('attendanceDetailModal');
  } catch (e) {
    console.error('活动状态变更失败:', e);
  } finally {
    activityCancelling = false;
    if (btn) {
      btn.disabled = false;
      const cur = appData.activities.find(a => a.id === currentActivityId);
      btn.textContent = cur && cur.status === 'cancelled' ? '恢复活动' : '取消活动';
    }
  }
}

function toggleAttendStatus(checkbox, memberId) {
  const select = document.querySelector(`.attend-status-select[data-member="${memberId}"]`);
  if (checkbox.checked) {
    if (select.value === '缺席' || select.value === '请假') {
      select.value = '出席';
    }
  } else {
    select.value = '缺席';
  }
  updateAttendanceStatsLine(); // REQ-055
}

function updateAttendCheckbox(select) {
  const memberId = select.dataset.member;
  const checkbox = document.querySelector(`.attend-checkbox[data-member="${memberId}"]`);
  const status = select.value;
  checkbox.checked = status === '出席' || status === '替补' || status === '迟到';
  if(['缺席','请假'].includes(status))document.querySelectorAll(`.person-character[data-person="${memberId}"]`).forEach(c=>c.checked=false);
  updateAttendanceStatsLine(); // REQ-055
}

function setAllAttendance(status) {
  document.querySelectorAll('.attend-status-select').forEach(sel => {
    sel.value = status;
    const memberId = sel.dataset.member;
    const checkbox = document.querySelector(`.attend-checkbox[data-member="${memberId}"]`);
    checkbox.checked = status === '出席' || status === '替补' || status === '迟到';
  });
  updateAttendanceStatsLine(); // REQ-055
}

// 防重复提交标志
let attendanceSaving = false;

async function saveAttendance() {
  const personActivity=appData.activities.find(a=>a.id===currentActivityId);
  if(personActivity?.attendance_mode==='person')return savePersonAttendance(personActivity);
  if (attendanceSaving) return;
  attendanceSaving = true;
  const saveBtn = document.getElementById('attendanceSaveBtn');
  if (saveBtn) { saveBtn.dataset.originalText = saveBtn.textContent; saveBtn.disabled = true; saveBtn.textContent = '保存中...'; }

  const activity = appData.activities.find(a => a.id === currentActivityId);
  if (!activity) { attendanceSaving = false; if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存考勤'; } return; }
  
  const attendees = [];
  document.querySelectorAll('.attend-status-select').forEach(sel => {
    attendees.push({
      member_id: sel.dataset.member,
      status: sel.value,
      notes: ''
    });
  });
  // BUG-038（任务书 #12 补丁4）：整表重写必须逐行保留已有状态——DOM 名单里没有
  // 但 DB 已有考勤行的成员（如离队历史行），按原状态并入，缺席占位只用于新成员
  const collectedIds = new Set(attendees.map(a => a.member_id));
  (activity.attendees || []).forEach(a => {
    if (!collectedIds.has(a.member_id)) {
      // 任务书 #27 WP2：member_name 快照随保留行原样携带（含已删除成员的 member_id 空行）
      attendees.push({ member_id: a.member_id, member_name: a.member_name || '', status: a.status, notes: a.notes || '' });
    }
  });
  
  // 严格 DB-first
  try {
    const payload = { ...activity, attendees, id: activity.id };
    await cloudCrud('activities', 'update', payload, { renderFn: renderAttendance });
    showToast('考勤已保存', 'success');
    closeModal('attendanceDetailModal'); // 任务书 #47 WP2-#3：成功才关弹窗（失败保弹窗便于重试）
  } catch (e) {
    console.error('考勤保存失败:', e);
  } finally {
    attendanceSaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '保存考勤'; }
  }
}

let activityDeleting = false;

async function deleteCurrentActivity() {
  if (activityDeleting) return; // 任务书 #10：防重复点击
  if (!confirm('确定要删除这个活动吗？此操作不可撤销。')) return;
  const activity = appData.activities.find(a => a.id === currentActivityId);
  activityDeleting = true;
  const delBtn = document.getElementById('activityDeleteBtn');
  if (delBtn) { delBtn.dataset.originalText = delBtn.textContent; delBtn.disabled = true; delBtn.textContent = '删除中...'; }

  // 严格 DB-first
  try {
    if (activity) {
      await cloudCrud('activities', 'delete', { id: activity.id }, { renderFn: renderAttendance });
    }
    showToast('活动已删除', 'success');
    closeModal('attendanceDetailModal'); // 任务书 #47 WP2-#3：成功才关弹窗（失败保弹窗便于重试）
  } catch (e) {
    console.error('活动删除失败:', e);
  } finally {
    activityDeleting = false;
    if (delBtn) { delBtn.disabled = false; delBtn.textContent = delBtn.dataset.originalText || '删除活动'; }
  }
}

// ==================== REQ-033：WCL 同步考勤（任务书 #11） ====================

// 调 server.js 的 WCL 代理端点（与 cloud.js 代理写同一途径取 JWT；后端中文 message 直接透出）
async function wclApiPost(path, body) {
  const token = await window.CloudSync.getAccessToken();
  if (!token) throw new Error('未登录，请先登录');
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let data = null;
  try { data = await resp.json(); } catch { data = null; }
  if (!resp.ok) throw new Error((data && data.message) || `WCL 请求失败 (${resp.status})`);
  return data;
}

// ==================== 任务书 #70：WCL 公会绑定与报告同步（WP1 方案A + 共用功能） ====================
// 绑定走 server.js 专用端点（/api/wcl/bind-* 等，服务端鉴权 owner/editor + 核实公会名后落库）；
// 本区只调端点不直写库，不触发 cloudCrud——绑定状态刷新用 CloudSync.selectGuild 重载公会。
// 方案 C（OAuth）为 WP2，前端仅占位。

// 本区新增 DOM 一律经此转义（WCL 返回的公会/首领名为外部数据）
function wcl70Esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function wclApiGet(path, params) {
  const token = await window.CloudSync.getAccessToken();
  if (!token) throw new Error('未登录，请先登录');
  const qs = new URLSearchParams(params || {}).toString();
  const resp = await fetch(path + (qs ? `?${qs}` : ''), {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  let data = null;
  try { data = await resp.json(); } catch { data = null; }
  if (!resp.ok) throw new Error((data && data.message) || `WCL 请求失败 (${resp.status})`);
  return data;
}

// 解析用户粘贴的 WCL 公会链接 / 纯数字 ID → {id} 或 {region, server, name}
function wclParseGuildInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  let m = s.match(/warcraftlogs\.com\/guild\/id\/(\d+)/i);
  if (m) return { id: m[1] };
  m = s.match(/warcraftlogs\.com\/guild\/([^/]+)\/([^/]+)\/([^/?#]+)/i);
  if (m) return { region: decodeURIComponent(m[1]), server: decodeURIComponent(m[2]), name: decodeURIComponent(m[3]) };
  if (/^\d+$/.test(s)) return { id: s };
  return null;
}

let wclPendingLookup = null; // 检测成功待确认的公会 {id,name,serverName,region}
let wclBindBusy = false;

// 公会设置弹窗打开时回填绑定卡（在 openGuildSettings 中调用）
function renderWclBindCard() {
  const guild = window.CloudSync.getCurrentGuild();
  const bound = document.getElementById('wclBindBound');
  const unbound = document.getElementById('wclBindUnbound');
  if (!bound || !unbound) return;
  wclPendingLookup = null;
  const result = document.getElementById('wclLookupResult');
  if (result) result.style.display = 'none';
  const input = document.getElementById('wclGuildInput');
  if (input) input.value = '';
  if (guild && guild.wcl_guild_id) {
    bound.style.display = '';
    unbound.style.display = 'none';
    document.getElementById('gpWclEmpty').hidden = true;
    document.getElementById('wclUnbindBtn').hidden = !GuildRoles.can('wcl');
    document.getElementById('gpWclLink').href = 'https://www.warcraftlogs.com/guild/id/' + encodeURIComponent(guild.wcl_guild_id);
    document.getElementById('wclBoundName').textContent = `${guild.wcl_guild_name || ''} - ${guild.wcl_server_name || ''}`;
    const methodText = guild.wcl_bind_method === 'oauth' ? '账号授权' : '粘贴绑定';
    const boundAt = guild.wcl_bound_at ? formatDate(new Date(guild.wcl_bound_at)) : '';
    document.getElementById('wclBoundMeta').textContent = `（${methodText}${boundAt ? ' · ' + boundAt : ''}）`;
  } else {
    bound.style.display = 'none';
    unbound.style.display = GuildRoles.can('wcl') ? '' : 'none';
    document.getElementById('gpWclEmpty').hidden = !!GuildRoles.can('wcl');
  }
}

async function wclLookupGuild() {
  if (wclBindBusy) return;
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return;
  const parsed = wclParseGuildInput(document.getElementById('wclGuildInput').value);
  if (!parsed) { showToast('无法识别的 WCL 公会链接，支持 guild/id/数字 或 guild/cn/服务器/公会名 格式', 'error'); return; }
  wclBindBusy = true;
  const btn = document.getElementById('wclLookupBtn');
  if (btn) { btn.disabled = true; btn.textContent = '检测中...'; }
  try {
    const params = { guildId: guild.id };
    if (parsed.id) params.id = parsed.id;
    else { params.name = parsed.name; params.server = parsed.server; params.region = parsed.region || 'cn'; }
    const info = await wclApiGet('/api/wcl/guild-lookup', params);
    if (guild.id !== CloudSync.getCurrentGuild()?.id || !document.getElementById('page-guild-settings').classList.contains('active')) return;
    wclPendingLookup = info;
    document.getElementById('wclLookupText').textContent = `检测到公会：${info.name} - ${info.serverName}（ID: ${info.id}）`;
    document.getElementById('wclLookupResult').style.display = '';
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    wclBindBusy = false;
    if (btn) { btn.disabled = false; btn.textContent = '检测公会'; }
  }
}

function wclCancelLookup() {
  wclPendingLookup = null;
  document.getElementById('wclLookupResult').style.display = 'none';
}

async function wclConfirmBind() {
  if (wclBindBusy || !wclPendingLookup) return;
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return;
  const target = wclPendingLookup;
  wclBindBusy = true;
  try {
    await wclApiPost('/api/wcl/bind-guild-paste', { guildId: guild.id, wclGuildId: target.id });
    if (guild.id !== CloudSync.getCurrentGuild()?.id) return;
    showToast(`已绑定 WCL 公会：${target.name}`, 'success');
    wclPendingLookup = null;
    await window.CloudSync.selectGuild(guild.id); // 重载公会行拿最新绑定字段
    renderWclBindCard();
    syncAttendanceViewUI(); // 同步按钮显隐联动
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    wclBindBusy = false;
  }
}

async function wclUnbind() {
  if (wclBindBusy) return;
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild || !guild.wcl_guild_id) return;
  if (!confirm(`确定解绑 WCL 公会「${guild.wcl_guild_name || ''}」吗？\n已关联到活动的报告链接会保留。`)) return;
  wclBindBusy = true;
  try {
    await wclApiPost('/api/wcl/unbind-guild', { guildId: guild.id });
    if (guild.id !== CloudSync.getCurrentGuild()?.id) return;
    showToast('已解绑 WCL 公会', 'success');
    await window.CloudSync.selectGuild(guild.id);
    renderWclBindCard();
    syncAttendanceViewUI();
    const banner = document.getElementById('wclNewReportsBanner');
    if (banner) banner.style.display = 'none';
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    wclBindBusy = false;
  }
}

// ==================== 任务书 #72：WCL 团本中文映射 ====================
// WCL API 的 zone 名为英文且无本地化；前端显示层统一走 getZoneName 转中文。
// 口径说明：任务书原案按 zone.id 键控，但 zone.id 需改 server.js 查询才下发（本批红线不改 server.js），
// 故改按英文 zone name 键控（WCL zone 名稳定唯一，效果等价），id 留在注释备查。
// 字典英文键实测自 worldData.expansions.zones（2026-10-14），中文 12.x 取项目实证译名
// （虚影尖塔/梦境裂隙/进军奎尔丹纳斯/孢陨幽境/烈毒之渊/潮缚石窟），历史团本取国服官方译名。
const WCL_ZONE_NAMES = {
  // 12.x Midnight（实测 zone id：46/50/53/57）
  'VS / DR / MQD': '虚影尖塔·梦境裂隙·进军奎尔丹纳斯', // id 46（三团本合并区）
  'Sporefall': '孢陨幽境', // id 50
  'The Venomous Abyss': '烈毒之渊', // id 53
  'The Tidebound Grotto': '潮缚石窟', // id 57
  // 11.x The War Within
  'Nerub-ar Palace': '尼鲁巴尔王宫', // id 38
  'Blackrock Depths': '黑石深渊', // id 40
  'Liberation of Undermine': '解放安德麦', // id 42
  'Manaforge Omega': '法力熔炉：欧米伽', // id 44
  // 10.x Dragonflight
  'Vault of the Incarnates': '化身巨龙牢窟', // id 31
  'Aberrus, the Shadowed Crucible': '亚贝鲁斯，焰影熔炉', // id 33
  'Amirdrassil, the Dream\'s Hope': '阿梅达希尔，梦境之愿', // id 35
  // 9.x Shadowlands
  'Castle Nathria': '纳斯利亚堡', // id 26
  'Sanctum of Domination': '统御圣所', // id 28
  'Sepulcher of the First Ones': '初诞者圣墓', // id 29
  // 8.x Battle for Azeroth
  'Uldir': '奥迪尔', // id 19
  'Battle of Dazar\'alor': '达萨罗之战', // id 21
  'Crucible of Storms': '风暴熔炉', // id 22
  'The Eternal Palace': '永恒王宫', // id 23
  'Ny\'alotha': '尼奥罗萨', // id 24
  // 7.x Legion
  'Emerald Nightmare': '翡翠梦魇', // id 10
  'Trial of Valor': '勇气试炼', // id 12
  'The Nighthold': '暗夜要塞', // id 11
  'Tomb of Sargeras': '萨格拉斯之墓', // id 13
  'Antorus, The Burning Throne': '安托鲁斯，燃烧王座', // id 17
  // 6.x Warlords of Draenor
  'Highmaul': '悬槌堡', // id 6
  'Blackrock Foundry': '黑石铸造厂', // id 7
  'Hellfire Citadel': '地狱火堡垒', // id 8
  // 5.x Mists of Pandaria
  'Throne of Thunder': '雷电王座', // id 4
  'Siege of Orgrimmar': '决战奥格瑞玛', // id 5
};

// 统一取中文团本名；字典未收录时回退英文原名（兜底），再空则「未知团本」
function getZoneName(zoneNameEn, fallback) {
  return WCL_ZONE_NAMES[zoneNameEn] || zoneNameEn || fallback || '未知团本';
}

// ==================== 任务书 #72-补丁①：WCL 首领中文映射 ====================
// WCL fights.name 为英文原名。字典键实测自 WCL worldData expansion(id:7) zones 46/50/53 的
// encounters 官方英文名（2026-10-14 抓取，与真实报告 fights.name 逐字符一致——已用公会报告实测
// 「Chimaerus, the Undreamt God」等吻合）；中文名=项目主数据 game_bosses（插件 EJ 游戏内采集=
// 国服官方译名）同本逐对音义核对；Kith'ix 为 12.1.5 新首领（DB 未收录），译名取暴雪官方中文站
// 新闻口径「基希克斯」。键含单引号/空格/逗号，必须与 WCL 返回完全匹配；未收录回退英文原名。
const WCL_BOSS_NAMES = {
  // 虚影尖塔（WCL 合并区 VS / DR / MQD）
  'Imperator Averzian': '元首阿福扎恩',
  'Vorasius': '弗拉希乌斯',
  'Fallen-King Salhadaar': '陨落之王萨哈达尔',
  'Vaelgor & Ezzorak': '威厄高尔和艾佐拉克',
  'Lightblinded Vanguard': '光盲先锋军',
  'Crown of the Cosmos': '宇宙之冕',
  // 梦境裂隙
  'Chimaerus, the Undreamt God': '奇美鲁斯，未梦之神',
  // 进军奎尔丹纳斯
  'Belo\'ren, Child of Al\'ar': '贝洛朗，奥的子嗣',
  'Midnight Falls': '至暗之夜降临',
  // 孢陨幽境
  'Rotmire': '腐沼',
  // 烈毒之渊（WCL zone 53 同时覆盖潮缚石窟与 12.1.5 新首领）
  'Nek\'zali the Soulcoiler': '盘魂者内克扎莉',
  'Entombed Sentinels': '陵寝哨兵',
  'Vashnik the Malignant': '万毒邪祟者瓦什尼克',
  'The Lost Explorers': '迷失的探险者',
  'Sszorak': '斯索拉克',
  'The Twin Fangs': '双子毒牙',
  'The Coiled Altar': '盘卷祭坛',
  'Ula\'tek': '乌拉特克',
  'Nymrissa Wavecaller': '尼姆瑞莎·唤波者', // 潮缚石窟首领（WCL 并入 zone 53）
  'Kith\'ix': '基希克斯', // 12.1.5 单首领团本「基希克斯破封」，暴雪官方中文站译名
};

function getBossName(enName) {
  return WCL_BOSS_NAMES[enName] || enName;
}

// 任务书 #72-补丁②：难度映射（WCL fights.difficulty 实测值：1=随机 3=普通 4=英雄 5=史诗，
// 2 为部分旧本普通档兼容位）。注意：一份报告可混含多难度（实测同报告 4/5 并存），故难度按 fight 粒度取。
const WCL_DIFFICULTY = { 1: '随机', 2: '普通', 3: '普通', 4: '英雄', 5: '史诗' };

function getDifficultyText(difficultyId) {
  return WCL_DIFFICULTY[difficultyId] || '未知';
}

// ---- 活动页：同步 WCL 报告 + 新报告 banner ----
let wclReportsBusy = false;
let wclReportCache = []; // 最近一次同步的完整列表（忽略操作后本地重渲染用）
let wclReportGuildId = null;
const wclReportChecks = new Map(); // guild + report；仅本次发现会话，不作为团队归属结论

// REQ-180：沿用统一匹配，但两端服务器都已填写且不一致时禁止宽松同名命中。
function wclMatchRosterMember(members, player) {
  const member = matchMemberByNameServer(members, player.name, player.server || '');
  if (member?.server && player.server && member.server.trim() !== player.server.trim()) return null;
  return member;
}

function wclCheckSummaryHtml(data) {
  const members = appData.members.filter(m => !isDepartedStatus(m.status));
  const players = (data.players || []).filter(p => p.bossFights > 0);
  const matched = players.filter(p => wclMatchRosterMember(members, p));
  const unmatched = players.filter(p => !wclMatchRosterMember(members, p));
  const uncertain = matched.filter(p => !p.server || !wclMatchRosterMember(members, p).server);
  const names = list => list.map(p => wcl70Esc(p.name + (p.server ? ' · ' + p.server : ' · 服务器未知'))).join('、') || '无';
  return `<p>首领战 ${Number(data.bossFightTotal) || 0} 场 · 参战 ${players.length} 人 · 名单匹配 ${matched.length} 人 · 未匹配团队名单 ${unmatched.length} 人（默认不计入考勤）</p>` +
    (!data.bossFightTotal || !players.length ? '<p>未发现可用于考勤的首领参战记录，请勿据此判断出勤。</p>' : '') +
    `<details><summary>查看名单对照</summary><p>匹配：${names(matched)}</p><p>未匹配团队名单（默认不计入考勤，无需逐个忽略）：${names(unmatched)}</p>` +
    (uncertain.length ? `<p>服务器资料不全，仅按唯一同名匹配：${names(uncertain)}</p>` : '') +
    '</details><p>匹配数仅供核对，不代表这一定是本团队活动；请结合日期、副本与团号确认。</p>';
}

async function wclInspectReport(code, button) {
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild || guild.id !== wclReportGuildId || !GuildRoles.can('find-wcl')) return;
  const target = button.closest('.wcl-report-candidate').querySelector('.wcl-report-check');
  button.disabled = true;
  button.textContent = '核对中…';
  target.textContent = '正在读取参战名单…';
  try {
    const key = guild.id + ':' + code;
    const data = wclReportChecks.get(key) || await wclApiPost('/api/wcl/report-summary', { reportCode: code, guildId: guild.id });
    if (window.CloudSync.getCurrentGuild()?.id !== guild.id) return;
    wclReportChecks.set(key, data);
    target.innerHTML = wclCheckSummaryHtml(data);
  } catch (e) {
    target.textContent = '核对失败：' + (e.message || '请稍后重试');
  } finally {
    button.disabled = false;
    button.textContent = '核对参战名单';
  }
}

function wclDismissedSet() {
  const guild = window.CloudSync.getCurrentGuild();
  try {
    return new Set(JSON.parse(localStorage.getItem(`wcl70:dismissed:${guild ? guild.id : ''}`) || '[]'));
  } catch { return new Set(); }
}
function wclDismissReport(code) {
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return;
  const set = wclDismissedSet();
  set.add(code);
  localStorage.setItem(`wcl70:dismissed:${guild.id}`, JSON.stringify([...set]));
  wclRenderNewReportsBanner();
}

function wclFormatDuration(startTime, endTime) {
  const ms = (endTime || 0) - (startTime || 0);
  if (ms <= 0) return '';
  const min = Math.round(ms / 60000);
  return min >= 60 ? `${Math.floor(min / 60)}小时${min % 60}分` : `${min}分钟`;
}

// 依据缓存重渲染 banner（同步后与忽略后共用）
function wclRenderNewReportsBanner() {
  const banner = document.getElementById('wclNewReportsBanner');
  if (!banner) return;
  const dismissed = wclDismissedSet();
  if (!GuildRoles.can('find-wcl') || window.CloudSync.getCurrentGuild()?.id !== wclReportGuildId) { banner.style.display = 'none'; return; }
  const fresh = wclReportCache.filter(r => !r.is_linked && !dismissed.has(r.code) &&
    !appData.activities.some(a => (a.wcl_report_code || parseWclUrl(a.wcl_url)?.code) === r.code));
  if (!fresh.length) { banner.style.display = 'none'; return; }
  banner.innerHTML = '<div style="font-weight:600">📋 待确认的 WCL 报告</div><p>请核对是否为本团队活动，再关联或创建。野团误传可忽略。</p>' + fresh.map(r => {
    const d = new Date(r.startTime);
    const label = `${d.getMonth() + 1}月${d.getDate()}日 ${getZoneName(r.zoneName, r.title)}`; // 任务书 #72：中文团本名
    const dur = wclFormatDuration(r.startTime, r.endTime);
    return `<div class="wcl-report-candidate"><div class="wcl-report-actions">` +
      `<span style="flex:1;min-width:200px">「${wcl70Esc(label)}」${dur ? ' — ' + dur : ''}</span>` +
      `<button class="btn btn-sm" onclick="wclInspectReport('${wcl70Esc(r.code)}', this)">核对参战名单</button>` +
      `<button class="btn btn-sm" onclick="wclLinkExistingReport('${wcl70Esc(r.code)}', this)">关联已有活动</button>` +
      `<button class="btn btn-sm btn-primary" onclick="wclCreateActivityFromReport('${wcl70Esc(r.code)}')">创建活动并关联</button>` +
      `<button class="btn btn-sm" onclick="wclDismissReport('${wcl70Esc(r.code)}')">忽略</button>` +
      `</div><div class="wcl-report-check" aria-live="polite"></div></div>`;
  }).join('');
  banner.style.display = 'flex';
}

async function wclSyncReports() {
  if (wclReportsBusy) return;
  if (!GuildRoles.can('find-wcl')) return;
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return;
  if (!guild.wcl_guild_id) { showToast('尚未绑定 WCL 公会，请先在「公会资料」中绑定', 'warning'); return; }
  wclReportsBusy = true;
  const btn = document.getElementById('wclReportsSyncBtn');
  if (btn) { btn.disabled = true; btn.textContent = '🔄 同步中...'; }
  const statusLine = document.getElementById('wclSyncStatusLine');
  if (statusLine) { statusLine.style.display = ''; statusLine.dataset.state = 'loading'; statusLine.textContent = '正在检查 WCL 报告…'; }
  try {
    const data = await wclApiGet('/api/wcl/reports', { guildId: guild.id });
    if (window.CloudSync.getCurrentGuild()?.id !== guild.id) return;
    const previousCodes = new Set(wclReportGuildId === guild.id ? wclReportCache.map(r => r.code) : []);
    wclReportGuildId = guild.id;
    wclReportChecks.clear();
    wclReportCache = data.reports || [];
    wclRenderNewReportsBanner();
    const dismissed = wclDismissedSet();
    const isLinked = r => r.is_linked || appData.activities.some(a => (a.wcl_report_code || parseWclUrl(a.wcl_url)?.code) === r.code);
    const fresh = wclReportCache.filter(r => !isLinked(r) && !dismissed.has(r.code));
    const newCount = fresh.filter(r => !previousCodes.has(r.code)).length;
    const linkedCount = wclReportCache.filter(isLinked).length;
    const ignoredCount = wclReportCache.filter(r => !isLinked(r) && dismissed.has(r.code)).length;
    const message = newCount ? `发现 ${newCount} 份新报告，共 ${fresh.length} 份待确认` :
      fresh.length ? `没有新增报告，仍有 ${fresh.length} 份待确认` : '没有待确认的新报告';
    if (statusLine) {
      statusLine.dataset.state = newCount ? 'success' : 'empty';
      const t = new Date();
      const hhmm = [t.getHours(), t.getMinutes(), t.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
      statusLine.textContent = `检查完成 ${hhmm}｜${message} · 已关联 ${linkedCount} · 已忽略 ${ignoredCount}`;
      statusLine.style.display = '';
    }
    showToast(message, 'info');
  } catch (e) {
    if (statusLine) { statusLine.dataset.state = 'error'; statusLine.textContent = '检查失败：' + (e.message || '请重试'); }
    showToast(e.message, 'error');
  } finally {
    wclReportsBusy = false;
    if (btn) { btn.disabled = false; btn.textContent = '查找新报告'; }
  }
}

function wclLinkExistingReport(code, button) {
  if (!GuildRoles.can('attendance') || window.CloudSync.getCurrentGuild()?.id !== wclReportGuildId || !wclReportCache.some(report => report.code === code)) return;
  const candidates = appData.activities.filter(activity => activity.status !== 'cancelled' &&
    !activity.wcl_report_code && !activity.wcl_url && !activity.wcl_snapshot);
  if (!candidates.length) {
    showToast('没有可关联的无日志活动，可先创建活动。', 'info');
    return;
  }
  const select = document.createElement('select');
  select.className = 'form-select';
  select.setAttribute('aria-label', '选择要关联的活动');
  candidates.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  select.add(new Option('选择已有活动…', ''));
  for (const activity of candidates) {
    select.add(new Option([activity.date, activity.raid_name, activity.team_label, activity.start_time].filter(Boolean).join(' · '), activity.id));
  }
  select.onchange = () => {
    const activity = candidates.find(row => String(row.id) === select.value);
    if (!activity) return;
    select.value = '';
    showActivityModal(activity);
    document.getElementById('activityWclUrl').value = `https://www.warcraftlogs.com/reports/${code}`;
  };
  button.replaceWith(select);
  select.focus();
}

// 从 banner 创建活动：打开活动弹窗并预填 日期/团本/WCL 链接
function wclCreateActivityFromReport(code) {
  if (!GuildRoles.can('attendance') || window.CloudSync.getCurrentGuild()?.id !== wclReportGuildId) return;
  const r = wclReportCache.find(x => x.code === code);
  if (!r) return;
  showActivityModal(null);
  const d = new Date(r.startTime);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  document.getElementById('activityDate').value = day;
  document.getElementById('activityRaidName').value = getZoneName(r.zoneName, ''); // 任务书 #72：预填中文团本名
  document.getElementById('activityWclUrl').value = `https://www.warcraftlogs.com/reports/${r.code}`;
  showToast('已按 WCL 报告预填，确认后保存', 'info');
}

// ---- 活动详情：团本速览看板（首领级聚合；viewer 可看，无玩家个人数据） ----
const wclBoardCache = new Map(); // activityId → html 渲染数据（本次会话内）

async function renderWclRaidBoard(activity) {
  const board = document.getElementById('wclRaidBoard');
  if (!board) return;
  const code = activity.wcl_report_code || ((parseWclUrl(activity.wcl_url) || {}).code);
  if (!code) { board.style.display = 'none'; return; }
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) { board.style.display = 'none'; return; }
  board.style.display = '';
  const cacheKey = `${guild.id}:${activity.id}:${code}`;
  const cached = wclBoardCache.get(cacheKey);
  if (cached) { board.innerHTML = cached; return; }
  board.innerHTML = '<div style="font-size:13px;color:var(--text-muted);padding:8px">📊 团本速览加载中...</div>';
  try {
    const data = await wclApiGet('/api/wcl/report-fights', { guildId: guild.id, code });
    // 任务书 #72-补丁②：难度按 fight 粒度聚合（一份报告可混难度，实测同报告 4/5 并存）；
    // server.js 查询未选 difficulty 时 f.difficulty 为 undefined → 聚合键退化纯首领名、难度列整体不渲染（零回归）
    const hasDifficulty = (data.fights || []).some(f => typeof f.difficulty === 'number');
    const byBoss = new Map();
    for (const f of (data.fights || [])) {
      const key = hasDifficulty ? `${f.name}|${f.difficulty || 0}` : f.name;
      let b = byBoss.get(key);
      if (!b) { b = { name: f.name, difficulty: f.difficulty, attempts: 0, kill: false, bestPct: null }; byBoss.set(key, b); }
      b.attempts++;
      if (f.kill) b.kill = true;
      else if (typeof f.fightPercentage === 'number') {
        b.bestPct = b.bestPct === null ? f.fightPercentage : Math.min(b.bestPct, f.fightPercentage);
      }
    }
    const bosses = [...byBoss.values()];
    const kills = bosses.filter(b => b.kill).length;
    const dur = wclFormatDuration(data.startTime, data.endTime);
    const rows = bosses.map(b => {
      const best = b.kill ? '100%' : (b.bestPct === null ? '—' : `剩余 ${Math.round(b.bestPct)}%`);
      // 任务书 #72-补丁①：首领名走中文映射（未收录回退英文原名）
      return `<tr><td>${wcl70Esc(getBossName(b.name))}</td>${hasDifficulty ? `<td>${getDifficultyText(b.difficulty)}</td>` : ''}<td>${b.kill ? '✅' : '❌'}</td><td>${b.attempts}</td><td>${best}</td></tr>`;
    }).join('');
    const wclUrl = activity.wcl_url || `https://www.warcraftlogs.com/reports/${code}`;
    // 任务书 #72：看板标题用 日期+中文团本名（报告原标题挪副行保留）
    const bd = activity.date ? activity.date.slice(5).replace('-', '月') + '日' : '';
    const zoneCN = getZoneName(activity.raid_name, '');
    const html = `<div style="border:1px solid var(--border-color);border-radius:6px;padding:12px">` +
      `<div style="font-weight:600;margin-bottom:6px">📊 团本速览 — ${wcl70Esc((bd ? bd + ' ' : '') + zoneCN)}</div>` +
      `<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">${dur ? `总用时：${dur}　` : ''}尝试首领：${bosses.length}　击杀：${kills}/${bosses.length}${data.title ? `　报告：${wcl70Esc(data.title)}` : ''}</div>` +
      (bosses.length ? `<table style="width:100%;font-size:13px;border-collapse:collapse"><thead><tr style="color:var(--text-muted);text-align:left"><th style="padding:4px">首领</th>${hasDifficulty ? '<th style="padding:4px">难度</th>' : ''}<th style="padding:4px">击杀</th><th style="padding:4px">尝试</th><th style="padding:4px">最佳进度</th></tr></thead><tbody>${rows}</tbody></table>` : '<div style="font-size:12px;color:var(--text-muted)">该报告无首领战斗记录</div>') +
      `<div style="margin-top:8px"><a href="${wcl70Esc(wclUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--blue-highlight)">去 WCL 看详细数据 →</a></div>` +
      `</div>`;
    wclBoardCache.set(cacheKey, html);
    const current = appData.activities.find(a => a.id === currentActivityId);
    if (current?.id === activity.id && (current.wcl_report_code || parseWclUrl(current.wcl_url)?.code) === code && window.CloudSync.getCurrentGuild()?.id === guild.id) board.innerHTML = html;
  } catch (e) {
    if (currentActivityId === activity.id && window.CloudSync.getCurrentGuild()?.id === guild.id) board.innerHTML = `<div style="font-size:13px;color:var(--text-muted);padding:8px">📊 团本速览加载失败：${wcl70Esc(e.message)}</div>`;
  }
}

// activity_attendance 直写 server.js 代理（与 cloud.js syncActivity 内批量插入同一途径）
async function wclAttendanceWrite(method, body, query, token) {
  const resp = await fetch('/api/db/rest/v1/activity_attendance' + (query ? `?${query}` : ''), {
    method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const text = await resp.text();
    let msg = text;
    try { msg = JSON.parse(text).message || text; } catch { /* 保留原文 */ }
    throw new Error(msg);
  }
}

// 考勤状态中文 → DB 英文（与 cloud.js mapStatusToDb 同口径）
const wclAttStatusToDb = { '出席': 'present', '缺席': 'absent', '迟到': 'late', '替补': 'backup', '请假': 'leave' };

// 同步预览行：{name, server, subType, cls, bossFights, zone:'full'|'partial'|'unmatched', memberId, status, ignored}
let wclSyncRows = [];
let wclSyncMeta = null; // { activityId, reportCode, title, bossFightTotal, preservedCount }
let wclSyncDirty = false; // 弹窗防误关：忽略过角色即视为有未确认数据（状态改动由 isModalFormDirty 捕获）
let wclSyncing = false;

function attendanceHasUnsavedMarks(activity) {
  if(activity.attendance_mode==='person'&&currentActivityId===activity.id&&document.getElementById('attendanceDetailModal').classList.contains('show'))return personAttendanceForm()!==personAttendanceSnapshot;
  if (currentActivityId !== activity.id || !document.getElementById('attendanceDetailModal').classList.contains('show')) return false;
  return [...document.querySelectorAll('#attendanceDetailModal .attend-status-select')].some(el =>
    el.value !== (attendanceRows(activity).find(a => String(a.person_id||a.member_id) === el.dataset.member)?.status || '缺席'));
}

async function syncAttendanceFromWcl() {
  if (wclSyncing || !GuildRoles.can('attendance')) return; // 防重复点击
  const activity = appData.activities.find(a => a.id === currentActivityId);
  if (!activity || activity.status === 'cancelled') return;
  if (attendanceHasUnsavedMarks(activity)) { showToast('考勤有未保存修改，请先保存考勤再同步。', 'warning'); return; }
  // reportCode 优先取活动的 wcl_report_code，fallback 从 wcl_url 正则提取
  const reportCode = activity.wcl_report_code || ((parseWclUrl(activity.wcl_url) || {}).code);
  if (!reportCode) { showToast('该活动的 WCL 链接缺少报告编号，请编辑活动重新保存链接', 'error'); return; }
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) { showToast('请先选择公会', 'error'); return; }
  const btn = document.getElementById('attendanceWclSyncBtn');
  wclSyncing = true;
  if (btn) { btn.disabled = true; btn.textContent = '同步中...'; }
  try {
    const data = await wclApiPost('/api/wcl/report-summary', { reportCode, guildId: guild.id });
    if (window.CloudSync.getCurrentGuild()?.id !== guild.id || currentActivityId !== activity.id) return;
    buildWclSyncPreview(activity, reportCode, data);
    openModal('wclSyncModal');
  } catch (e) {
    console.error('WCL 同步考勤失败:', e);
    showToast(e.message || 'WCL 报告解析失败', 'error');
  } finally {
    wclSyncing = false;
    if (btn) { btn.disabled = false; btn.textContent = '预览并同步考勤'; }
  }
}

// 与成员管理名单对照，构建三分区预览数据
function buildWclSyncPreview(activity, reportCode, data, replacement = null) {
  const bossFightTotal = data.bossFightTotal || 0;
  // "已手动标记"口径：创建活动时会给全员预置"缺席"占位行（saveActivity），
  // 真正手动标过的状态（出席/迟到/替补/请假）一律不动、计入保留数
  // REQ-046（任务书 #13）：保留名单同时存明细（成员名：状态），预览页悬浮展开
  const preservedList = attendanceRows(activity)
    .filter(a => a.status && (replacement || a.status !== '缺席'))
    .map(a => {
      const m = appData.members.find(mm => mm.id === a.member_id);
      return { name: a.person_name || (m ? m.name : '（名单外成员）'), status: a.status };
    });
  const preservedCount = preservedList.length;
  const members = appData.members.filter(m => !isDepartedStatus(m.status));
  wclSyncRows = (data.players || []).filter(p => p.bossFights > 0).map(p => {
    const cls = wowClassEnToCn[(p.subType || '').toUpperCase()] || '';
    const base = {
      name: p.name, server: p.server || '', subType: p.subType || '', cls, specs: p.specs || [],
      bossFights: p.bossFights || 0, memberId: null, status: '出席', ignored: false
    };
    // 按角色名逐一匹配（REQ-095 统一口径：单候选宽松、多候选须 (name,server) 精确相等），
    // 角色匹配保留证据；按人活动写入时聚合所属团员。
    const member = wclMatchRosterMember(members, p);
    if (!member) return { ...base, zone: 'unmatched' };
    // 已有标记（非占位"缺席"）的成员不进预览，同步一律不动
    const att = activity.attendance_mode==='person' ? activity.person_attendees?.find(a=>a.person_id===personIdForActivity(activity,member)) : activity.attendees.find(a => a.member_id === member.id);
    if (att && att.status && (replacement || att.status !== '缺席') && !(activity.attendance_mode==='person'&&att.source==='wcl'&&att.status==='出席'&&!replacement)) return null;
    return { ...base, memberId: member.id, zone: base.bossFights >= bossFightTotal ? 'full' : 'partial' };
  }).filter(Boolean);
  const oldPlayers = activity.wcl_snapshot?.players || [];
  const newPlayers = (data.players || []).filter(p => p.bossFights > 0);
  const key = p => `${(p.name || '').trim()}\u0000${(p.server || '').trim()}`;
  const oldKeys = new Set(oldPlayers.map(key)), newKeys = new Set(newPlayers.map(key));
  wclSyncMeta = { activityId: activity.id, guildId: window.CloudSync.getCurrentGuild()?.id,
    reportCode, title: data.title || '', bossFightTotal, preservedCount, preservedList, replacement,
    originalReportCode: activity.wcl_report_code || parseWclUrl(activity.wcl_url)?.code || '',
    players: newPlayers,
    joined: newPlayers.filter(p => !oldKeys.has(key(p))), left: oldPlayers.filter(p => !newKeys.has(key(p))) };
  wclSyncDirty = false;
  wclPreservedOpen = false; // REQ-046：展开状态不记住，每次打开预览默认收起
  renderWclSyncPreview();
}

function renderWclSyncPreview() {
  const meta = wclSyncMeta;
  if (!meta) return;
  const full = wclSyncRows.filter(r => r.zone === 'full');
  const partial = wclSyncRows.filter(r => r.zone === 'partial');
  const unmatched = wclSyncRows.filter(r => r.zone === 'unmatched');
  document.getElementById('wclSyncSubtitle').textContent = meta.title ? `📊 ${meta.title}（BOSS 战共 ${meta.bossFightTotal} 场）` : '';
  document.getElementById('wclSyncStats').innerHTML =
    `自动出席 <strong style="color:var(--success)">${full.length}</strong> · ` +
    `部分参战 <strong style="color:var(--warning)">${partial.length}</strong> · ` +
    `未匹配 <strong style="color:var(--danger)">${unmatched.filter(r => !r.ignored).length}</strong>`;
  const change = document.getElementById('wclSyncChanges');
  const listNames = list => list.map(p => wcl70Esc(p.name + (p.server ? ' · ' + p.server : ''))).join('、') || '无';
  change.hidden = !meta.replacement && !appData.activities.find(a => a.id === meta.activityId)?.wcl_snapshot;
  change.innerHTML = `<strong>${meta.replacement ? '更换报告前核对' : '本次报告变化'}</strong>` +
    `<p>新增参战：${listNames(meta.joined)}</p><p>未再出现：${listNames(meta.left)}</p>` +
    `<p>${meta.replacement ? '更换仅补入没有考勤记录的角色，已有状态（包括缺席）全部保留。' : '已有非缺席标记保留，仅补充未标记角色。'}未再出现不等于缺席，请在考勤详情人工核对。旧快照可能不完整，名单变化仅供参考。</p>`;
  document.getElementById('wclSyncConfirmBtn').textContent = meta.replacement ? '确认更换并保留已有考勤' : '确认写入考勤';
  document.getElementById('wclSyncConfirmBtn').disabled = !meta.bossFightTotal;

  const byPerson=appData.activities.find(a=>a.id===meta.activityId)?.attendance_mode==='person';
  if(byPerson){const activity=appData.activities.find(a=>a.id===meta.activityId),ids=new Set([...full,...partial].map(r=>{const member=appData.members.find(m=>m.id===r.memberId);return member?personIdForActivity(activity,member):r.memberId;}));document.getElementById('wclSyncStats').textContent=`匹配 ${full.length+partial.length} 个参战角色，合并为 ${ids.size} 名团员正常出席；未上场小号不记缺席。未关联角色先独立记录，归属请在成员管理核对。`;}
  const statusSelect = (r, i, opts) => byPerson ? '<span class="tag">正常出席（按团员合并）</span>' :
    `<select class="form-select" id="wclSyncStatus${i}" style="height:26px;padding:2px 6px;width:76px" onchange="wclSyncSetStatus(${i},this.value)">` +
    opts.map(o => `<option value="${o}" ${r.status === o ? 'selected' : ''}>${o}</option>`).join('') + '</select>';
  const rowShell = (i, cls, inner) =>
    `<div class="wcl-sync-row ${cls}">${inner}</div>`;
  const nameHtml = r =>
    `<span style="font-weight:500">${wcl70Esc(r.name)}</span>` +
    `<span style="color:var(--text-muted);font-size:11px;margin-left:8px">${wcl70Esc(r.cls || r.subType || '未知职业')}${r.server ? ' · ' + wcl70Esc(r.server) : ''}</span>`;

  let html = '';
  // ① 自动出席（绿）：同名且参战场次 = BOSS 总场次，默认出席，可改替补/缺席
  if (full.length) {
    html += `<div class="wcl-sync-zone"><div class="wcl-sync-zone-title" style="color:var(--success)">① 自动出席（${full.length}）</div>`;
    html += full.map(r => {
      const i = wclSyncRows.indexOf(r);
      return rowShell(i, 'wcl-sync-full', `${nameHtml(r)}
        <span style="color:var(--text-muted);font-size:11px;margin-left:8px">参战 ${r.bossFights}/${meta.bossFightTotal} 场</span>
        <span style="margin-left:auto">${statusSelect(r, i, ['出席', '替补', '缺席'])}</span>`);
    }).join('') + '</div>';
  }
  // ② 部分参战（黄）：同名但参战场次 < BOSS 总场次，默认出席，可改替补
  if (partial.length) {
    html += `<div class="wcl-sync-zone"><div class="wcl-sync-zone-title" style="color:var(--warning)">② 部分参战（${partial.length}）</div>`;
    html += partial.map(r => {
      const i = wclSyncRows.indexOf(r);
      return rowShell(i, 'wcl-sync-partial', `${nameHtml(r)}
        <span style="color:var(--warning);font-size:11px;margin-left:8px">参加 ${r.bossFights}/${meta.bossFightTotal} 场 BOSS 战${byPerson?'，换号仍算团员正常出席':'，可改为替补'}</span>
        <span style="margin-left:auto">${statusSelect(r, i, ['出席', '替补'])}</span>`);
    }).join('') + '</div>';
  }
  // ③ 未匹配（红）：log 有、成员管理没有，不写入考勤；可添加为成员 / 忽略
  if (unmatched.length) {
    html += `<div class="wcl-sync-zone"><div class="wcl-sync-zone-title" style="color:var(--danger)">③ 未匹配团队名单（${unmatched.length}，默认不计入考勤）</div><p style="color:var(--text-secondary)">这些角色不会自动加入成员或写入考勤，无需逐个忽略；确认确属团队成员时再手动添加。</p>`;
    html += unmatched.map(r => {
      const i = wclSyncRows.indexOf(r);
      // BUG-026：已成功添加为成员的行标「已添加」灰显，不再可操作
      if (r.added) {
        return rowShell(i, 'wcl-sync-unmatched', `<span style="color:var(--text-muted)">${r.name}</span>
          <span style="color:var(--success);font-size:11px;margin-left:8px">✓ 已添加到成员管理</span>`);
      }
      if (r.ignored) {
        return rowShell(i, 'wcl-sync-unmatched', `<span style="color:var(--text-muted);text-decoration:line-through">${r.name}</span>
          <span style="color:var(--text-muted);font-size:11px;margin-left:8px">已忽略</span>
          <span style="margin-left:auto"><button type="button" class="btn btn-sm" onclick="wclSyncIgnoreRow(${i})">恢复</button></span>`);
      }
      return rowShell(i, 'wcl-sync-unmatched', `${nameHtml(r)}
        <span style="color:var(--danger);font-size:11px;margin-left:8px">该角色不在成员管理名单中</span>
        <span style="margin-left:auto;display:flex;gap:6px">
          <button type="button" class="btn btn-sm btn-primary" onclick="wclSyncAddAsMember(${i})">添加为成员</button>
          <button type="button" class="btn btn-sm" onclick="wclSyncIgnoreRow(${i})">忽略</button>
        </span>`);
    }).join('') + '</div>';
  }
  if (!html) {
    html = '<div style="color:var(--text-muted);font-size:13px;padding:12px 0">没有需要同步的考勤（成员管理中的角色均已有标记，或报告中无匹配角色）。</div>';
  }
  // REQ-046 方案变更（任务书 #13-补丁2）：第四区「已手动标记」折叠区——默认收起，
  // 点击就地展开完整列表（替代悬浮浮层：弹窗堆叠中空间不可控、19 条必然截断，已废弃）
  if (meta.preservedCount > 0) {
    html += `<div class="wcl-sync-zone wcl-preserved-zone">
      <div class="wcl-sync-zone-title wcl-preserved-header" onclick="wclPreservedToggle()">
        已有标记（${meta.preservedCount}），将被保留 <span class="wcl-preserved-caret">${wclPreservedOpen ? '▾' : '▸'}</span>
      </div>
      <div class="wcl-preserved-body" style="display:${wclPreservedOpen ? '' : 'none'}">
        ${(meta.preservedList || []).map(p =>
          `<div class="wcl-preserved-line"><span>${wcl70Esc(p.name)}</span><span>${wcl70Esc(p.status)}</span></div>`).join('')}
      </div>
    </div>`;
  }
  document.getElementById('wclSyncPreviewList').innerHTML = html;
}

// REQ-046 方案变更：折叠区展开/收起（展开状态不记住，每次打开预览默认收起，见 buildWclSyncPreview）
let wclPreservedOpen = false;
function wclPreservedToggle() {
  wclPreservedOpen = !wclPreservedOpen;
  renderWclSyncPreview();
}

function wclSyncSetStatus(i, value) {
  const r = wclSyncRows[i];
  if (!r) return;
  r.status = value; // 脏标记由 isModalFormDirty（select 带 id）捕获
}

function wclSyncIgnoreRow(i) {
  const r = wclSyncRows[i];
  if (!r) return;
  r.ignored = !r.ignored;
  wclSyncDirty = true;
  renderWclSyncPreview();
}

// ③ 区"添加为成员"：预填进智能导入预览页（复用 REQ-032 预览/查重/入库全链路）
// BUG-026（任务书 #12 补丁）：先关同步弹窗再开导入弹窗——两个 .modal-overlay 同 z-index
// 按 DOM 序后者在上，wclSyncModal 在 importMembersModal 之后，不关闭会把导入弹窗完全压住，
// 表现为"点击无任何反应"。导入成功后由 importConfirmRoster 对 _pendingAdd 行重跑对照匹配
// （BUG-032：命中新成员即移入①/②分区），并重开同步预览。
function wclSyncAddAsMember(i) {
  const r = wclSyncRows[i];
  if (!r || r.added || r._pendingAdd) return; // 防重复点击
  try {
    // REQ-002（软删除）：dup 判定只针对活跃成员；撞已离队成员不判重，确认导入时走恢复链路
    // REQ-095：查重走 matchMemberByNameServer 统一口径
    const activeMembers = appData.members.filter(m => !isDepartedStatus(m.status));
    const dup = r.cls ? !!matchMemberByNameServer(activeMembers, r.name, r.server) : false;
    const status = !r.cls ? 'bad' : (dup ? 'dup' : 'ok');
    importPreviewRows = [{ name: r.name, cls: r.cls, server: r.server, ...wclImportSpecs(r.cls, r), include: status === 'ok', status }];
    importSource = 'wcl';
    importWclTitle = wclSyncMeta ? wclSyncMeta.title : '';
    document.getElementById('importTabPaste').classList.remove('active');
    document.getElementById('importTabWcl').classList.add('active');
    showImportPreviewStep();
    r._pendingAdd = true;
    closeModal('wclSyncModal');
    openModal('importMembersModal');
  } catch (e) {
    console.error('WCL 添加为成员失败:', e);
    showToast('添加失败：' + (e.message || '未知错误'), 'error');
  }
}

// 防重复提交标志
let wclSyncWriting = false;

async function wclSyncConfirm() {
  if (wclSyncWriting || !GuildRoles.can('attendance')) return;
  const meta = wclSyncMeta;
  if (!meta) return;
  let activity = appData.activities.find(a => a.id === meta.activityId);
  if (!activity) { showToast('活动不存在，请刷新后重试', 'error'); return; }
  const rows = wclSyncRows.filter(r => r.zone !== 'unmatched'); // ③ 未匹配角色一律不写考勤
  if (!meta.bossFightTotal) { showToast('报告没有首领战，不能同步考勤', 'warning'); return; }
  if (!rows.length && !meta.replacement) { showToast('没有可写入的考勤记录，已有标记保持不变', 'info'); return; }
  const btn = document.getElementById('wclSyncConfirmBtn');
  const writingHint = document.getElementById('wclSyncWritingHint');
  wclSyncWriting = true;
  btn.disabled = true;
  btn.textContent = '写入中...';
  if (writingHint) writingHint.style.display = ''; // REQ-038：写入期间常驻提示
  try {
    if (window.CloudSync.getCurrentGuild()?.id !== meta.guildId) throw Error('公会已切换，请重新打开预览');
    await window.CloudSync.reloadData('activities');
    if (window.CloudSync.getCurrentGuild()?.id !== meta.guildId) throw Error('公会已切换，请重新打开预览');
    activity = appData.activities.find(a => a.id === meta.activityId);
    if (!activity || activity.status === 'cancelled') throw Error('活动已取消或不存在，请重新打开');
    if ((activity.wcl_report_code || parseWclUrl(activity.wcl_url)?.code || '') !== meta.originalReportCode) throw Error('活动关联报告已变化，请重新核对');
    if (appData.activities.some(a => a.id !== activity.id && (a.wcl_report_code || parseWclUrl(a.wcl_url)?.code) === meta.reportCode)) throw Error('该报告已关联其他活动');
    const token = await window.CloudSync.getAccessToken();
    if (!token) throw new Error('未登录，请先登录');
    let added = 0, kept = 0;
    // 规范 1.2.2 批处理例外：循环写入 activity_attendance（代理），完成后统一 reload 一次
    if(activity.attendance_mode==='person')added=await personWclSave(activity,rows,meta.replacement);
    for (const r of activity.attendance_mode==='person'?[]:rows) {
      if (window.CloudSync.getCurrentGuild()?.id !== meta.guildId) throw Error('公会已切换，同步已停止');
      // 幂等：写前再查已有考勤，已有标记（非占位"缺席"）的一律不动；重复点同步不产生重复记录
      const att = activity.attendees.find(a => a.member_id === r.memberId);
      if (att && att.status && (meta.replacement || att.status !== '缺席')) { kept++; continue; }
      const dbStatus = wclAttStatusToDb[r.status] || 'present';
      if (att) {
        // 占位"缺席"行 → 更新为同步状态
        await wclAttendanceWrite('PATCH', { status: dbStatus }, `activity_id=eq.${meta.activityId}&member_id=eq.${r.memberId}`, token);
      } else {
        await wclAttendanceWrite('POST', { activity_id: meta.activityId, member_id: r.memberId, status: dbStatus }, '', token);
      }
      added++;
    }

    // 写入成功后把参战名单快照存入 activities.wcl_snapshot（JSONB，WCL 免费日志约 2 年过期，快照保永久）
    // 走 cloudCrud 更新活动；payload 不带 attendees，syncActivity 不会整表重写考勤
    let snapshotOk = true;
    try {
      if (window.CloudSync.getCurrentGuild()?.id !== meta.guildId) throw Error('公会已切换，请回原公会重新核对');
      const oldSnapshot = activity.wcl_snapshot;
      const { history: oldHistory = [], ...oldRecord } = oldSnapshot || {};
      await cloudCrud('activities', 'update', {
        id: activity.id,
        date: activity.date,
        raid_name: activity.raid_name,
        start_time: activity.start_time,
        end_time: activity.end_time,
        notes: activity.notes || '',
        boss: activity.boss || '',
        wcl_url: activity.wcl_url || '',
        wcl_report_code: activity.wcl_report_code || '',
        team_label: activity.team_label || '',
        ...(meta.replacement || {}),
        wcl_snapshot: {
          report_code: meta.reportCode,
          title: meta.title,
          synced_at: new Date().toISOString(),
          boss_fight_total: meta.bossFightTotal,
          imported: added, // REQ-037：本次实际写入人数（提示条 N 的持久来源，刷新页面后仍准确）
          players: meta.players.map(r => ({ name: r.name, server: r.server, subType: r.subType, bossFights: r.bossFights })),
          history: meta.replacement && oldSnapshot ? [...oldHistory, oldRecord] : oldHistory
        }
      }, { renderFn: renderAttendance });
    } catch (e) {
      snapshotOk = false;
      showToast('考勤写入后，报告信息保存失败：' + (e.message || '请重试；已有考勤会保留'), 'error');
      if (/wcl_snapshot|column/i.test((e && e.message) || '')) {
        showToast('考勤已写入，但快照保存失败：请先在数据库执行 sql/07 增量（activities 表加 wcl_snapshot 列）', 'error');
      }
      // 快照失败不影响已写入的考勤，手动 reload 一次保证界面是最新
      await window.CloudSync.reloadData('activities');
      saveData();
      renderAttendance();
    }

    if (!snapshotOk) return; // 保留预览与更换表单，允许重试；不假报更换成功
    wclSyncDirty = false;
    closeModal('wclSyncModal');
    if (meta.replacement) closeModal('activityModal');
    // 考勤详情弹窗在下层仍开着，同步刷新成员状态列表
    const act = appData.activities.find(a => a.id === meta.activityId);
    if (act) {
      renderAttendanceMembers(act); updateWclImportedBanner(act);
      renderAttendanceReportActions(act);
      wclBoardCache.clear();
      renderWclRaidBoard(act);
    }
    if (snapshotOk) {
      showToast(`${meta.replacement ? '报告已更换' : '同步完成'}：写入 ${added} 条考勤，已有标记保留`, 'success');
    }
  } catch (e) {
    console.error('WCL 同步考勤写入失败:', e);
    showToast('同步失败：' + (e.message || '云端同步出错'), 'error');
    // 任务书 #47 WP2-#4：循环写中途抛错 = 前 N-1 行已落库的部分写——必须 reload 让界面与库一致，
    // 否则考勤详情停留旧状态（同族「写成功（部分）但 UI 不刷新」）
    try {
      await window.CloudSync.reloadData('activities');
      saveData();
      renderAttendance();
    } catch (e2) { console.error('同步失败后 reload 失败:', e2); }
  } finally {
    wclSyncWriting = false;
    btn.disabled = false;
    btn.textContent = meta.replacement ? '确认更换并保留已有考勤' : '确认写入考勤';
    if (writingHint) writingHint.style.display = 'none'; // REQ-038：完成/失败后消失
  }
}

// ==================== 统计报表 ====================
function setReportRange(days) {
  reportRange = days;
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.range) === days);
  });
  renderReports();
}

function renderReports() {
  if (!GuildRoles.can('stats')) return;
  personStatsControl('page-reports');
  // BUG-014：报表页尊重用户自选时间范围，算法与仪表盘/成员列表同源
  // BUG-107 补丁（任务书 #62 终审裁定）：主排名表同步剔除已删除成员——与活动卡/缺席榜同口径；
  // 考勤明细灰显「已删除」保留不篡改（#27 WP2「报表含伪行」口径自此收口）
  const rankings = getAttendanceRankings(getFilteredActivities());
  
  // 排名表格
  const tbody = document.getElementById('rankTableBody');
  if (!rankings.length) {
    // 任务书 #59 WP4 空态填充：补对应入口钮（报表无数据 → 前往考勤记录；导航动作全角色可用不加 edit-only）
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">📊</div><div class="empty-text">暂无数据</div><button class="btn" onclick="switchPage('attendance')">前往考勤记录</button></div></td></tr>`;
  } else {
    tbody.innerHTML = rankings.map((item, i) => {
      const cls = classMap[item.member.class] || '';
      const nameHtml = `<span style="font-weight:500">${memberDisplayName(item.member)}</span>`;
      return `
        <tr>
          <td><div class="rank-num" style="margin:auto">${i + 1}</div></td>
          <td class="class-${cls}">${nameHtml}</td>
          <td>${item.member.class || '—'}</td>
          <td style="color:var(--success)">${item.present}</td>
          <td style="color:var(--info)">${item.sub}</td>
          <td style="color:var(--danger)">${item.absent}</td>
          <td style="color:var(--warning)">${item.late}</td>
          <td style="color:var(--text-muted)">${item.leave}</td>
          <td><span style="color:${item.rate >= 80 ? 'var(--success)' : item.rate >= 60 ? 'var(--warning)' : 'var(--danger)'};font-weight:600">${item.rate}%</span></td>
        </tr>
      `;
    }).join('');
  }
  
  // 缺席榜
  // BUG-107（任务书 #62 §3 + 补丁终审裁定）：已删除成员不计缺席——排行/主排名表同口径剔除
  const absentRank = [...rankings].sort((a, b) => b.absent - a.absent).slice(0, 5);
  const absentHtml = absentRank.filter(r => r.absent > 0).map((item, i) => `
    <div class="rank-item">
      <div class="rank-num" style="background:rgba(248,81,73,0.3);color:var(--danger)">${i + 1}</div>
      <div class="rank-name class-${classMap[item.member.class] || ''}">${memberDisplayName(item.member)}</div>
      <div class="rank-rate" style="color:var(--danger)">${item.absent} 次</div>
    </div>
  `).join('');
  document.getElementById('absentRankList').innerHTML = absentHtml || '<div class="empty-state" style="padding:20px 0"><div class="empty-text" style="font-size:12px">暂无缺席记录</div></div>';
  
  // 绘制图表
  setTimeout(() => {
    drawBarChart(rankings.slice(0, 10));
    drawLineChart();
  }, 50);
}

// 柱状图
function drawBarChart(data) {
  const canvas = document.getElementById('barChart');
  const ctx = canvas.getContext('2d');
  
  // 设置实际像素尺寸
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * 2;
  canvas.height = rect.height * 2;
  ctx.scale(2, 2);
  
  const w = rect.width;
  const h = rect.height;
  const padding = { top: 20, right: 20, bottom: 40, left: 50 };
  let chartW = w - padding.left - padding.right;
  let chartH = h - padding.top - padding.bottom;
  
  // 清空
  ctx.clearRect(0, 0, w, h);
  
  if (!data.length) {
    ctx.fillStyle = '#6e7681';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w / 2, h / 2);
    return;
  }
  
  const barWidth = Math.min(40, (chartW / data.length) - 8);
  const gap = (chartW - barWidth * data.length) / (data.length + 1);
  // BUG-043（任务书 #13-补丁2）：成员名超过约 6 个时 X 轴标签旋转 45°，柱宽/间距随数量自适应；
  // 长名截断加省略号，完整名单由下方排名表提供，canvas title 兜底全名悬浮
  const rotateLabels = data.length > 6;
  if (rotateLabels) {
    padding.bottom = 64;
    chartW = w - padding.left - padding.right;
    chartH = h - padding.top - padding.bottom;
  }
  canvas.title = data.map(d => d.member.name).join('、');
  
  // 绘制网格线
  ctx.strokeStyle = 'rgba(48, 54, 61, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    
    // Y轴标签
    ctx.fillStyle = '#8b949e';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${100 - i * 25}%`, padding.left - 8, y + 4);
  }
  
  // 绘制柱子
  data.forEach((item, i) => {
    const x = padding.left + gap + i * (barWidth + gap);
    const barHeight = (item.rate / 100) * chartH;
    const y = padding.top + chartH - barHeight;
    
    // 渐变填充
    const gradient = ctx.createLinearGradient(0, y, 0, padding.top + chartH);
    gradient.addColorStop(0, '#f0c060');
    gradient.addColorStop(1, '#b8860b');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, [3, 3, 0, 0]);
    ctx.fill();
    
    // 数值标签
    ctx.fillStyle = '#f0c060';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${item.rate}%`, x + barWidth / 2, y - 5);
    
    // X轴标签（BUG-043：超 6 个旋转 45°，长名 6 字截断加省略号，canvas title 悬浮全名）
    ctx.fillStyle = '#8b949e';
    ctx.font = '10px sans-serif';
    const name = item.member.name.length > 6 ? item.member.name.slice(0, 6) + '…' : item.member.name;
    if (rotateLabels) {
      ctx.save();
      ctx.translate(x + barWidth / 2, padding.top + chartH + 6);
      ctx.rotate(-Math.PI / 4);
      ctx.textAlign = 'right';
      ctx.fillText(name, 0, 10);
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(name, x + barWidth / 2, padding.top + chartH + 18);
    }
  });
  
  // Y轴
  ctx.strokeStyle = '#30363d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, padding.top + chartH);
  ctx.stroke();
}

// 折线图
function drawLineChart() {
  const canvas = document.getElementById('lineChart');
  const ctx = canvas.getContext('2d');
  
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * 2;
  canvas.height = rect.height * 2;
  ctx.scale(2, 2);
  
  const w = rect.width;
  const h = rect.height;
  const padding = { top: 20, right: 20, bottom: 40, left: 50 };
  const chartW = w - padding.left - padding.right;
  const chartH = h - padding.top - padding.bottom;
  
  ctx.clearRect(0, 0, w, h);
  
  // 获取最近10次活动（REQ-020：已取消活动无真实出勤，不进出勤趋势图）
  const recent = [...appData.activities].filter(a => a.status !== 'cancelled' && (a.attendance_mode==='person')===(personMode()==='person')).sort((a, b) => new Date(a.date) - new Date(b.date)).slice(-10);
  
  if (!recent.length) {
    ctx.fillStyle = '#6e7681';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w / 2, h / 2);
    return;
  }
  
  const totalMembers = statisticsMembers().length;
  
  // 计算每次活动的出勤率
  const rates = recent.map(a => {
    const present = attendanceRows(a).filter(att => att.status === '出席' || att.status === '替补' || att.status === '迟到').length;
    const denominator=a.attendance_mode==='person'?attendanceRows(a).length:totalMembers;
    return denominator > 0 ? (present / denominator) * 100 : 0;
  });
  
  // 网格线
  ctx.strokeStyle = 'rgba(48, 54, 61, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    
    ctx.fillStyle = '#8b949e';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${100 - i * 25}%`, padding.left - 8, y + 4);
  }
  
  // 绘制折线
  const pointGap = chartW / (rates.length > 1 ? rates.length - 1 : 1);
  
  // 区域填充
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top + chartH);
  rates.forEach((rate, i) => {
    const x = padding.left + i * pointGap;
    const y = padding.top + chartH - (rate / 100) * chartH;
    if (i === 0) ctx.lineTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(padding.left + (rates.length - 1) * pointGap, padding.top + chartH);
  ctx.closePath();
  
  const areaGradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartH);
  areaGradient.addColorStop(0, 'rgba(88, 166, 255, 0.3)');
  areaGradient.addColorStop(1, 'rgba(88, 166, 255, 0.02)');
  ctx.fillStyle = areaGradient;
  ctx.fill();
  
  // 折线
  ctx.beginPath();
  ctx.strokeStyle = '#58a6ff';
  ctx.lineWidth = 2;
  rates.forEach((rate, i) => {
    const x = padding.left + i * pointGap;
    const y = padding.top + chartH - (rate / 100) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  
  // 数据点
  rates.forEach((rate, i) => {
    const x = padding.left + i * pointGap;
    const y = padding.top + chartH - (rate / 100) * chartH;
    
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#58a6ff';
    ctx.fill();
    ctx.strokeStyle = '#161b22';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // X轴标签
    ctx.fillStyle = '#8b949e';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    const dateLabel = recent[i].date.slice(5); // MM-DD
    ctx.fillText(dateLabel, x, padding.top + chartH + 18);
  });
  
  // Y轴
  ctx.strokeStyle = '#30363d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, padding.top + chartH);
  ctx.stroke();
}

// ==================== 数据管理 ====================
function renderDataPage() {
  const memberCount = appData.members.length;
  const activityCount = appData.activities.length;
  const totalAttendances = appData.activities.filter(a=>(a.attendance_mode==='person')===(personMode()==='person')).reduce((sum, a) => sum + attendanceRows(a).length, 0);
  
  // 计算数据大小
  const dataSize = new Blob([JSON.stringify(appData)]).size;
  const sizeStr = dataSize < 1024 ? `${dataSize} B` : dataSize < 1024 * 1024 ? `${(dataSize / 1024).toFixed(1)} KB` : `${(dataSize / 1024 / 1024).toFixed(2)} MB`;
  
  const lootCount = (appData.loots || []).length;
  const wishlistCount = (appData.wishlist || []).length;
  
  document.getElementById('dataStatsGrid').innerHTML = `
    <div class="data-stat-item">
      <div class="data-stat-value">${memberCount}</div>
      <div class="data-stat-label">团队成员</div>
    </div>
    <div class="data-stat-item">
      <div class="data-stat-value">${activityCount}</div>
      <div class="data-stat-label">活动次数</div>
    </div>
    <div class="data-stat-item">
      <div class="data-stat-value">${totalAttendances}</div>
      <div class="data-stat-label">考勤记录</div>
    </div>
    <div class="data-stat-item">
      <div class="data-stat-value">${lootCount}</div>
      <div class="data-stat-label">装备记录</div>
    </div>
    <div class="data-stat-item">
      <div class="data-stat-value">${wishlistCount}</div>
      <div class="data-stat-label">心愿单</div>
    </div>
    <div class="data-stat-item">
      <div class="data-stat-value">${sizeStr}</div>
      <div class="data-stat-label">数据大小</div>
    </div>
  `;
}

function exportData() {
  const dataStr = JSON.stringify(appData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `wow_attendance_${formatDate(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  showToast('数据已导出', 'success');
}

// REQ195: the legacy JSON restorer cannot rebuild person/character identities.
// Reject before any writes, including before a destructive overwrite of a new-model guild.
function personBackupImportError(data, current, overwrite = false) {
  if (current.peopleReady === false || current.peopleError) return '当前团员与考勤数据尚未完整读取，暂不能导入备份。请完成配置或刷新重试，原数据未改动。';
  const hasPeople = value => !!((value.people || []).length ||
    (value.members || []).some(m => m.person_id) ||
    (value.activities || []).some(a => a.attendance_mode === 'person' || (a.person_attendees || []).length));
  if (hasPeople(data)) return '此备份含团员关系或按团员考勤，当前导入器尚不支持恢复。未导入或删除数据，请保留备份。';
  if (current.peopleReady && (data.activities || []).length) return '旧考勤备份不能直接导入团员考勤模式，需先适配历史恢复。未导入或删除数据，请保留备份。';
  if (overwrite && hasPeople(current)) return '当前公会已有团员关系或按团员考勤，不能用旧备份覆盖。未删除任何数据。';
  return '';
}

function handleImportFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const data = JSON.parse(e.target.result);
      
      if (!data.members && !data.activities) {
        showToast('文件格式不正确', 'error');
        return;
      }
      const importError = personBackupImportError(data, appData);
      if (importError) { showToast(importError, 'error'); return; }
      
      const mode = confirm('点击"确定"合并数据，点击"取消"覆盖现有数据。\n\n合并：保留现有数据，添加新数据\n覆盖：删除所有现有数据，替换为导入的数据');
      const overwriteError = personBackupImportError(data, appData, !mode);
      if (overwriteError) { showToast(overwriteError, 'error'); return; }
      
      // 规范 1.2.2 批处理例外：JSON 导入属于备份/迁移的批量写入，
      // 循环 saveCloudData 写入，全部完成后统一 reload 一次再渲染（与 importMembers 同款写法）
      try {
        if (!mode) {
          // 覆盖：先清空云端现有数据（按依赖顺序：心愿单/装备/活动/成员）
          for (const w of (appData.wishlist || [])) {
            await window.CloudSync.saveCloudData('wishlists', 'delete', { id: w.id });
          }
          for (const l of (appData.loots || [])) {
            await window.CloudSync.saveCloudData('loots', 'delete', { id: l.id });
          }
          for (const a of appData.activities) {
            await window.CloudSync.saveCloudData('activities', 'delete', { id: a.id });
          }
          for (const m of appData.members) {
            await window.CloudSync.saveCloudData('members', 'delete', { id: m.id });
          }
        }

        // 成员：数据库会生成新 id，建立 旧id -> 新id 映射，供考勤/心愿单关联修复
        const memberIdMap = {};
        if (data.members && Array.isArray(data.members)) {
          for (const m of data.members) {
            if (mode) {
              // 合并模式按名字去重，已存在的成员沿用其现有 id
              const existing = appData.members.find(ex => ex.name === m.name);
              if (existing) {
                if (m.id) memberIdMap[m.id] = existing.id;
                continue;
              }
            }
            const oldId = m.id;
            const row = { ...m };
            delete row.id;
            await window.CloudSync.saveCloudData('members', 'add', row);
            if (oldId && row.id) memberIdMap[oldId] = row.id;
          }
        }
        if (data.activities && Array.isArray(data.activities)) {
          for (const a of data.activities) {
            const row = { ...a };
            delete row.id;
            if (Array.isArray(row.attendees)) {
              row.attendees = row.attendees.map(att => ({
                ...att,
                member_id: memberIdMap[att.member_id] || att.member_id
              }));
            }
            await window.CloudSync.saveCloudData('activities', 'add', row);
          }
        }
        if (data.loots && Array.isArray(data.loots)) {
          for (const l of data.loots) {
            const row = { ...l };
            delete row.id;
            await window.CloudSync.saveCloudData('loots', 'add', row);
          }
        }
        if (data.wishlist && Array.isArray(data.wishlist)) {
          for (const w of data.wishlist) {
            const row = { ...w, id: genId() };
            if (row.memberId && memberIdMap[row.memberId]) row.memberId = memberIdMap[row.memberId];
            if (row.member_id && memberIdMap[row.member_id]) row.member_id = memberIdMap[row.member_id];
            await window.CloudSync.saveCloudData('wishlists', 'add', row);
          }
        }

        // 统一 reload + 缓存 + 渲染
        await window.CloudSync.reloadData('members');
        await window.CloudSync.reloadData('activities');
        await window.CloudSync.reloadData('loots');
        await window.CloudSync.reloadData('wishlists');
        saveData();
        renderDataPage();
        showToast(mode ? '数据已合并导入' : '数据已覆盖导入', 'success');
      } catch (cloudErr) {
        console.error('JSON 导入失败:', cloudErr);
        showToast('导入失败：云端同步出错', 'error');
      }
    } catch (err) {
      showToast('文件解析失败', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

async function confirmClearAll() {
  if (!confirm('⚠️ 警告：此操作将删除所有成员、考勤、装备和心愿单数据，且无法恢复！\n\n确定要清空所有数据吗？')) return;
  if (!confirm('再次确认：真的要清空所有数据吗？')) return;
  
  // 规范 1.2.2 批处理例外：清空属于批量删除，循环 saveCloudData 删除后统一 reload 一次
  try {
    for (const w of (appData.wishlist || [])) {
      await window.CloudSync.saveCloudData('wishlists', 'delete', { id: w.id });
    }
    for (const l of (appData.loots || [])) {
      await window.CloudSync.saveCloudData('loots', 'delete', { id: l.id });
    }
    for (const a of appData.activities) {
      await window.CloudSync.saveCloudData('activities', 'delete', { id: a.id });
    }
    for (const m of appData.members) {
      await window.CloudSync.saveCloudData('members', 'delete', { id: m.id });
    }
    await window.CloudSync.reloadData('members');
    await window.CloudSync.reloadData('activities');
    await window.CloudSync.reloadData('loots');
    await window.CloudSync.reloadData('wishlists');
    saveData();
    renderDataPage();
    showToast('所有数据已清空', 'warning');
  } catch (e) {
    console.error('清空数据失败:', e);
    showToast('清空失败：云端同步出错', 'error');
  }
}




// ==================== 装备分配模块 ====================

// 装备部位映射
const lootSlotMap = {
  '武器': ['单手锤', '单手剑', '单手斧', '匕首', '战刃', '拳套', '双手锤', '双手剑', '双手斧', '法杖', '长柄', '盾牌', '副手物品', '枪械', '弓', '弩'],
  '防具': ['头部', '胸部', '肩部', '腕部', '手部', '腰部', '腿部', '脚部', '背部'],
  '首饰': ['颈部', '手指'],
  '饰品': ['饰品']
};

// ==================== 任务书 #65 WP3.2：套装快捷录入（lootModal / wishlistModal 同源逻辑） ====================
// 部位后缀表（任务书 3.2 原文）；胶囊单选——原文「单选/多选」未定，按线框图单选实现（一次添加一件），待运营确认点。
// 数据源 = tier_sets 在线表（MasterData 直读，不依赖 sql/37 的 tier_set_pieces）；保存链路零改动（走既有 lootSave/wishlistSave）。
const TIER_SLOT_SUFFIX = { '头部': '头盔', '肩部': '肩甲', '胸部': '胸甲', '手部': '护手', '腿部': '腿甲' };

// 任务书 #65-补丁 WP1.1：主属性按「职业+专精」联动映射（'*' = 职业级默认兜底；与 WP2 插件端 Lua 常量必须完全一致）
const CLASS_SPEC_PRIMARY_STAT = {
  '死亡骑士': { '*': '力量' },
  '恶魔猎手': { '浩劫': '敏捷', '复仇': '敏捷', '噬灭': '智力' },
  '德鲁伊':   { '平衡': '智力', '恢复': '智力', '野性': '敏捷', '守护': '敏捷' },
  '唤魔师':   { '*': '智力' },
  '猎人':     { '*': '敏捷' },
  '法师':     { '*': '智力' },
  '武僧':     { '织雾': '智力', '*': '敏捷' },
  '圣骑士':   { '神圣': '智力', '*': '力量' },
  '牧师':     { '*': '智力' },
  '潜行者':   { '*': '敏捷' },
  '萨满':     { '元素': '智力', '恢复': '智力', '*': '敏捷' },
  '术士':     { '*': '智力' },
  '战士':     { '*': '力量' },
};

function getPrimaryStat(className, specName) {
  const classMap = CLASS_SPEC_PRIMARY_STAT[className];
  if (!classMap) return '力量'; // 兜底
  return classMap[specName] || classMap['*'] || '力量';
}
// 模式与选中部位按弹窗作用域分持；弹窗每次打开由 tierSetReset 复位 normal
const tierModeState = { loot: 'normal', wishlist: 'normal' };
const tierSlotSel = { loot: '', wishlist: '' };

// 作用域 → 既有表单控件映射（两弹窗同源逻辑的唯一差异点）
// WP1：bossIds=首领控件（含自定义输入形态）、bossHintId=首领禁用提示、primaryId=主属性下拉（心愿单无此字段为 ''）、secHintId=副属性占位提示
function tierScopeMap(scope) {
  return scope === 'loot'
    ? { pfx: 'lootTier', nameId: 'lootName', catId: 'lootCategory', slotUpdate: lootUpdateSlotOptions,
        bossIds: ['lootBoss', 'lootBossCustom'], bossHintId: 'lootTierBossHint', primaryId: 'lootPrimaryStat', secHintId: 'lootTierSecHint' }
    : { pfx: 'wishlistTier', nameId: 'wishlistItemName', catId: 'wishlistCategory', slotUpdate: wishlistUpdateSlotOptions,
        bossIds: ['wishlistBoss', 'wishlistBossText'], bossHintId: 'wishlistTierBossHint', primaryId: '', secHintId: '' };
}

// 当前赛季 + 选中职业/专精 → tier_sets 行（未加载/未选全/未命中返回 null）
function tierCurrentSet(scope) {
  const m = tierScopeMap(scope);
  const clsName = (document.getElementById(`${m.pfx}Class`) || {}).value || '';
  const specName = (document.getElementById(`${m.pfx}Spec`) || {}).value || '';
  if (!clsName || !specName || !window.MasterData || !MasterData.isLoaded()) return null;
  const cls = MasterData.getClasses().find(c => c.name_zh === clsName);
  if (!cls) return null;
  const spec = MasterData.getSpecs(cls.id).find(s => s.name_zh === specName);
  if (!spec) return null;
  const cur = MasterData.getCurrentSeason();
  if (!cur) return null;
  return MasterData.getTierSets(cur.id).find(t => t.class_id === cls.id && t.spec_id === spec.id) || null;
}

// 部位胶囊渲染（激活态 + 无套装记录时禁用）
function tierSlotCapsRender(scope) {
  const m = tierScopeMap(scope);
  const box = document.getElementById(`${m.pfx}Slots`);
  if (!box) return;
  const t = tierCurrentSet(scope);
  const enabled = !!(t && t.set_name);
  box.innerHTML = Object.keys(TIER_SLOT_SUFFIX).map(slot =>
    `<span class="tier-slot-cap${tierSlotSel[scope] === slot ? ' active' : ''}${enabled ? '' : ' disabled'}" onclick="tierSetSlotPick('${scope}','${slot}')">${slot}</span>`
  ).join('');
}

// 套装名称只读行：命中显示 set_name；未命中灰字提示且胶囊禁用
function tierSetNameRender(scope) {
  const m = tierScopeMap(scope);
  const el = document.getElementById(`${m.pfx}SetName`);
  if (!el) return;
  const t = tierCurrentSet(scope);
  if (t && t.set_name) {
    el.textContent = t.set_name;
    el.classList.remove('tier-set-empty');
  } else {
    const clsName = (document.getElementById(`${m.pfx}Class`) || {}).value || '';
    const specName = (document.getElementById(`${m.pfx}Spec`) || {}).value || '';
    el.textContent = (clsName && specName) ? '该职业专精当前赛季无套装记录' : '—';
    el.classList.add('tier-set-empty');
  }
  tierSlotCapsRender(scope);
}

function tierSetSlotReset(scope) {
  tierSlotSel[scope] = '';
  tierSlotCapsRender(scope);
}

// 专精下拉联动：未选职业禁用占位；换职业清空重填（先例 getGameSpecs :265/:1033/:3691）
function tierSetSpecReset(scope) {
  const m = tierScopeMap(scope);
  const specSel = document.getElementById(`${m.pfx}Spec`);
  if (!specSel) return;
  const clsName = document.getElementById(`${m.pfx}Class`).value;
  if (!clsName) {
    specSel.innerHTML = '<option value="">请先选择职业</option>';
    specSel.disabled = true;
  } else {
    const specs = getGameSpecs(clsName); // 访问层：MasterData 优先，classSpecMap 常量回退
    specSel.innerHTML = '<option value="">请选择专精</option>' + specs.map(s => `<option value="${s}">${s}</option>`).join('');
    specSel.disabled = false;
  }
}

function tierSetClassChange(scope) {
  tierSetSpecReset(scope);
  tierSetNameRender(scope);
  tierSetSlotReset(scope);
  // 套装上下文已变——清掉旧自动拼接名（任务书：名称仅在重新选部位/专精时重写，此外不覆盖用户手改）
  document.getElementById(tierScopeMap(scope).nameId).value = '';
}

function tierSetSpecChange(scope) {
  tierSetNameRender(scope);
  tierSetSlotReset(scope);
  document.getElementById(tierScopeMap(scope).nameId).value = '';
  tierPrimaryStatSync(scope); // WP1.1：选定专精即联动主属性（任务书：选职业不动、选专精才更新）
}

// WP1.1：主属性联动——职业+专精选全才更新（选职业阶段不动，等专精）；心愿单弹窗无主属性字段天然跳过
function tierPrimaryStatSync(scope) {
  const m = tierScopeMap(scope);
  if (!m.primaryId) return;
  const p = document.getElementById(m.primaryId);
  if (!p) return;
  const clsName = (document.getElementById(`${m.pfx}Class`) || {}).value || '';
  const specName = (document.getElementById(`${m.pfx}Spec`) || {}).value || '';
  if (!clsName || !specName) return;
  p.value = getPrimaryStat(clsName, specName);
}

// WP1.2/1.3：套装模式字段锁——首领控件禁用+清空+提示（套装由兑换物兑换，首领映射待 WP2 插件导出）；
// 装备分配弹窗另锁主属性下拉（禁手改，值由 tierPrimaryStatSync 联动）+ 显示副属性占位提示
function tierFieldLock(scope, lock) {
  const m = tierScopeMap(scope);
  for (const id of m.bossIds) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.disabled = lock;
    if (lock) el.value = ''; // 防锁定态残留固定值（如默认首 BOSS）随保存入库
  }
  const bossHint = document.getElementById(m.bossHintId);
  if (bossHint) bossHint.style.display = lock ? '' : 'none';
  if (m.primaryId) {
    const p = document.getElementById(m.primaryId);
    if (p) p.disabled = lock;
  }
  if (m.secHintId) {
    const s = document.getElementById(m.secHintId);
    if (s) s.style.display = lock ? '' : 'none';
  }
}

// WP1.2 后援：套装模式下团本切换会重建 BOSS 控件（下拉首项自动选中回填脏值），重建后保持锁定与清空
function tierBossRearm(scope) {
  if (tierModeState[scope] !== 'tier') return;
  tierFieldLock(scope, true);
}

function tierSetSlotPick(scope, slot) {
  const t = tierCurrentSet(scope);
  if (!t || !t.set_name) return; // 无套装记录时胶囊视觉禁用，此处双保险
  tierSlotSel[scope] = slot;
  tierSlotCapsRender(scope);
  const m = tierScopeMap(scope);
  // 自动拼接装备名称：setName + 部位后缀（名称框保持可编辑，本函数之外不覆写）
  document.getElementById(m.nameId).value = `${t.set_name} ${TIER_SLOT_SUFFIX[slot]}`;
  // 同步既有表单 大类/部位：胶囊文字与 lootSlotMap「防具」下选项值一致（头部/肩部/胸部/手部/腿部），
  // 直接置值无需映射；任务书线框写「护甲」属示意，实际大类选项值为「防具」
  document.getElementById(m.catId).value = '防具';
  m.slotUpdate(slot);
}

// 模式切换：普通=既有表单零变化；套装=显示套装块并按最新主数据重建职业下拉
function tierSetMode(scope, mode) {
  tierModeState[scope] = mode === 'tier' ? 'tier' : 'normal';
  const isTier = tierModeState[scope] === 'tier';
  const btnN = document.getElementById(`${scope}ModeNormal`);
  const btnT = document.getElementById(`${scope}ModeTier`);
  if (btnN) btnN.classList.toggle('btn-primary', !isTier);
  if (btnT) btnT.classList.toggle('btn-primary', isTier);
  const m = tierScopeMap(scope);
  const block = document.getElementById(`${m.pfx}Block`);
  if (block) block.style.display = isTier ? '' : 'none';
  tierFieldLock(scope, isTier); // WP1.2/1.3：进套装模式锁首领/主属性+提示，回普通模式全解锁
  if (!isTier) return; // 切回普通：仅隐藏套装块，名称/大类等表单值保留（用户可见可改，不静默清空）
  const clsSel = document.getElementById(`${m.pfx}Class`);
  // 职业清单：MasterData.getClasses() name_zh 全量；未加载回退 classSpecMap 键
  const names = (window.MasterData && MasterData.isLoaded())
    ? MasterData.getClasses().map(c => c.name_zh)
    : Object.keys(classSpecMap);
  clsSel.innerHTML = '<option value="">请选择职业</option>' + names.map(n => `<option value="${n}">${n}</option>`).join('');
  tierSetSpecReset(scope);
  tierSetNameRender(scope);
  tierSetSlotReset(scope);
}

// 弹窗每次打开复位 normal 模式 + 清空套装块状态（lootShowModal/wishlistShowModal openModal 前调用）
function tierSetReset(scope) {
  tierModeState[scope] = 'normal';
  tierSlotSel[scope] = '';
  const m = tierScopeMap(scope);
  const btnN = document.getElementById(`${scope}ModeNormal`);
  const btnT = document.getElementById(`${scope}ModeTier`);
  if (btnN) btnN.classList.add('btn-primary');
  if (btnT) btnT.classList.remove('btn-primary');
  const block = document.getElementById(`${m.pfx}Block`);
  if (block) block.style.display = 'none';
  const clsSel = document.getElementById(`${m.pfx}Class`);
  if (clsSel) clsSel.innerHTML = '<option value="">请选择职业</option>';
  const specSel = document.getElementById(`${m.pfx}Spec`);
  if (specSel) { specSel.innerHTML = '<option value="">请先选择职业</option>'; specSel.disabled = true; }
  const nameEl = document.getElementById(`${m.pfx}SetName`);
  if (nameEl) { nameEl.textContent = '—'; nameEl.classList.add('tier-set-empty'); }
  tierSlotCapsRender(scope);
  tierFieldLock(scope, false); // WP1：复位普通模式时确保字段锁全解除（弹窗复开不残留禁用态）
}

// ==================== 任务书 #75-Day2：拾取记录视图 + 插件导入（loot_drops，REQ-163） ====================
// 数据链：插件 WoWButlerCollector → /wbc export 弹窗剪贴板 JSON（#75-补丁1 起）→ 本页粘贴导入 → loot_drops。
// #75-补丁1：SavedVariables→JSON 本地转换脚本废弃删除，INVTYPE→中文部位映射由本页解析器承接。
// 视图形态：装备分配页内 .view-tab 子标签（复用数据中心既有组件族，非新组件，§10 评审闸不触发）。
// 迁移门禁：sql/42 未执行时（表 42P01/404）中文提示不白屏（任务书 #65 WP2.3 先例）。

let lootViewMode = 'assign';      // 'assign' 分配记录 | 'drops' 拾取记录（会话内记忆，不落盘）
let lootDropsLoadedFor = null;    // 懒加载锚：已加载的公会 id（切公会/导入成功后重置）
let lootDropsLoadError = '';      // 加载失败原因（门禁/网络），渲染层据此给中文提示
const lootDropDeleting = new Set(); // BUG-119：每条删除在回读完成前不重复提交

async function lootDropDelete(id) {
  return lootDropReviewAction(id, 'ignore');
}

async function lootDropReviewAction(id, action, targetId) {
  const cloud=window.CloudSync, guildId=cloud.getCurrentGuild()?.id;
  if(!guildId||!GuildRoles.can('review')||lootDropDeleting.has(id))return;
  const row=(appData.lootDrops||[]).find(r=>r.id===id&&r.guild_id===guildId);
  if(!row)return;
  const message=action==='activity'?'更正这条拾取及其采集来源的所属活动？记录会重新进入待核对。':action==='ignore'?'忽略这条误录？保留来源证据，重复提交不会恢复；不删除装备分配或考勤。':action==='merge'?'确认这是同一件实际掉落？归并来源，不增加件数。请勿合并两件真实装备。':'确认已核对这条拾取？这不会自动生成分配记录，也不代表拾取人就是最终获得者。';
  if(!confirm(message))return;
  lootDropDeleting.add(id);lootDropsRenderTable();
  try {
    await cloudCrud('lootDrops','review',{id,action,targetId},{silentError:true});
    if(cloud.getCurrentGuild()?.id!==guildId)return;
    const current=(appData.lootDrops||[]).find(r=>r.id===id);
    const expected={confirm:'confirmed',ignore:'ignored',merge:'merged',activity:'needs_review'}[action];
    if(current?.review_status!==expected)throw new Error('回读尚未确认，请刷新核对');
    closeModal('lootDropReviewModal');showToast('核对结果已保存','success');
    return true;
  }catch(e){showToast('核对结果未确认：'+e.message,'error');}
  finally{lootDropDeleting.delete(id);if(cloud.getCurrentGuild()?.id===guildId)lootDropsRenderTable();}
}

async function lootDropReviewOpen(id) {
  const row=(appData.lootDrops||[]).find(r=>r.id===id);
  if(!row||!GuildRoles.can('review'))return;
  const box=document.getElementById('lootDropReviewBody');
  box.textContent='来源加载中…';openModal('lootDropReviewModal');
  const guildId=window.CloudSync.getCurrentGuild()?.id;
  const {data,error}=await window.CloudSync.getClient().from('loot_drop_observations')
    .select('received_at,payload').eq('guild_id',guildId).eq('canonical_drop_id',id).order('received_at').limit(100);
  if(window.CloudSync.getCurrentGuild()?.id!==guildId)return;
  const peers=(appData.lootDrops||[]).filter(d=>d.id!==id&&!['ignored','merged'].includes(d.review_status)&&d.official_item_id===row.official_item_id&&d.player_name===row.player_name&&d.player_server===row.player_server&&d.activity_id===row.activity_id&&d.difficulty_id===row.difficulty_id&&d.quantity===row.quantity);
  box.innerHTML=`<p class="form-group"><strong>${dropEsc(row.item_name)}</strong> × ${row.quantity||1} · ${dropEsc(row.player_name)} ${dropEsc(row.player_server)}</p>
    <p class="form-group">${dropEsc(row.review_reason||'历史记录，请核对来源')}；拾取时间 ${dropEsc(new Date(row.timestamp).toLocaleString('zh-CN'))}</p>
    <p class="form-group">记录拾取事实，最终分配需另行确认。${row.boss_name?'':'首领未采集，可在分配时补充；不影响核对这件拾取。'}</p>
    ${error?'<p>来源读取失败，请关闭后重试。</p>':`<div class="table-container"><table class="data-table"><thead><tr><th>采集时间</th><th>服务器 / 难度</th><th>装等 / 数量</th></tr></thead><tbody>${(data||[]).map(o=>`<tr><td>${dropEsc(new Date(o.payload.timestamp).toLocaleString('zh-CN'))}</td><td>${dropEsc(o.payload.player_server||'未提供')} / ${dropEsc(o.payload.difficulty)}</td><td>${o.payload.ilvl||'—'} / ${o.payload.quantity}</td></tr>`).join('')||'<tr><td colspan="3">旧记录没有采集来源</td></tr>'}</tbody></table></div>`}
    <div class="form-group" style="margin-top:16px"><label class="form-label" for="lootDropMergeTarget">确认属于同一次拾取时，可合并到已有记录</label>
    <select class="form-select" id="lootDropMergeTarget"><option value="">请选择，保留两件时无需合并</option>${peers.map(d=>`<option value="${dropEsc(d.id)}">${dropEsc(new Date(d.timestamp).toLocaleString('zh-CN'))} · ${dropEsc(d.item_name)} × ${d.quantity||1}</option>`).join('')}</select></div>
    <div class="form-group"><label class="form-label" for="lootDropReviewActivity">更正所属活动</label><select class="form-select" id="lootDropReviewActivity"><option value="">选择正确活动</option>${(appData.activities||[]).filter(a=>a.status!=='cancelled').map(a=>`<option value="${dropEsc(a.id)}">${dropEsc(a.date||a.activity_date)} · ${dropEsc(a.name||a.raid_name||a.raid||'未命名活动')}</option>`).join('')}</select><button type="button" class="btn btn-secondary btn-sm" data-review-activity>更正活动</button></div>
    <div class="toolbar"><button type="button" class="btn btn-secondary" data-review-confirm ${error?'disabled':''}>确认拾取</button>${row.quantity===1?`<button type="button" class="btn btn-primary" data-review-allocate ${error?'disabled':''}>确认并填写分配</button>`:''}<button type="button" class="btn btn-secondary" data-review-merge>合并重复</button><button type="button" class="btn btn-danger" data-review-ignore>忽略误录</button></div>`;
  box.querySelector('[data-review-allocate]')?.addEventListener('click',async()=>{
    const buttons=[...box.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    try{
      const confirmed=await lootDropReviewAction(id,'confirm');
      if(confirmed&&window.CloudSync.getCurrentGuild()?.id===guildId)await lootAllocationOpen(id);
    }finally{buttons.forEach(b=>b.disabled=false);}
  });
  for(const [selector,action] of [['[data-review-confirm]','confirm'],['[data-review-merge]','merge'],['[data-review-ignore]','ignore'],['[data-review-activity]','activity']]) {
    box.querySelector(selector).onclick=async event=>{
      const targetId=document.getElementById(action==='activity'?'lootDropReviewActivity':'lootDropMergeTarget').value;
      if(['merge','activity'].includes(action)&&!targetId){showToast('请先选择目标','warning');return;}
      const buttons=box.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
      try{await lootDropReviewAction(id,action,targetId);}finally{buttons.forEach(b=>b.disabled=false);}
    };
  }
}
modalDirtyChecks.lootDropReviewModal=()=>lootDropDeleting.size>0||!!document.getElementById('lootDropMergeTarget')?.value||!!document.getElementById('lootDropReviewActivity')?.value;

// 本区块局部转义器（拾取记录字段来自插件/外部 JSON，不走 app.js 历史裸插口径）
const dropEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function lootSwitchView(view) {
  lootViewMode = view === 'drops' ? 'drops' : 'assign';
  document.querySelectorAll('#lootViewTabs .view-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.lootview === lootViewMode));
  const assign = document.getElementById('lootViewAssign');
  const drops = document.getElementById('lootViewDrops');
  if (assign) assign.style.display = lootViewMode === 'assign' ? '' : 'none';
  if (drops) drops.style.display = lootViewMode === 'drops' ? '' : 'none';
  if (lootViewMode === 'drops') lootDropsRender();
}

// 懒加载：每公会首次切到拾取记录才拉表（登录初始加载零膨胀）
async function lootDropsEnsureLoaded() {
  const guild = window.CloudSync.getCurrentGuild();
  if (!guild) return false;
  if (lootDropsLoadedFor === guild.id) return true;
  lootDropsLoadError = '';
  try {
    await window.CloudSync.reloadData('lootDrops');
    lootDropsLoadedFor = guild.id;
    return true;
  } catch (e) {
    const msg = String((e && e.message) || (e && e.code) || '');
    lootDropsLoadError = /loot_drops|42P01|PGRST|404/.test(msg)
      ? '拾取记录表未就绪（sql/42 待运营执行）'
      : ('拾取记录加载失败：' + msg);
    return false;
  }
}

function lootDropsRender() {
  const tbody = document.getElementById('lootDropsTableBody');
  if (!tbody) return;
  if (lootDropsLoadedFor !== ((window.CloudSync.getCurrentGuild() || {}).id) && !lootDropsLoadError) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state"><div class="empty-text">拾取记录加载中...</div></div></td></tr>';
    lootDropsEnsureLoaded().then(() => lootDropsRenderTable());
    return;
  }
  lootDropsRenderTable();
}

function lootDropsRenderTable() {
  if(window.LootWorkflow)LootWorkflow.syncGuild();
  const tbody = document.getElementById('lootDropsTableBody');
  if (!tbody) return;
  if (lootDropsLoadError) {
    // 迁移门禁/加载失败：中文提示 + 重试入口，不白屏
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">${dropEsc(lootDropsLoadError)}</div><button class="btn btn-secondary" onclick="lootDropsRender()">重试</button></div></td></tr>`;
    return;
  }
  // 副本筛选项动态构建（数据驱动，保留当前选择）
  const instSel = document.getElementById('lootDropsInstanceFilter');
  if (instSel) {
    const cur = instSel.value;
    const insts = [...new Set((appData.lootDrops || []).map(d => d.instance_name).filter(Boolean))].sort();
    instSel.innerHTML = '<option value="">全部副本</option>' + insts.map(n => `<option value="${dropEsc(n)}">${dropEsc(n)}</option>`).join('');
    instSel.value = cur;
  }

  let rows = (appData.lootDrops || []).filter(d=>d.review_status!=='merged'&&(document.getElementById('lootDropsShowIgnored')?.checked||d.review_status!=='ignored'));
  const kw = (document.getElementById('lootDropsSearch')?.value || '').trim().toLowerCase();
  if (kw) rows = rows.filter(d => (d.player_name || '').toLowerCase().includes(kw) || (d.item_name || '').toLowerCase().includes(kw));
  const inst = document.getElementById('lootDropsInstanceFilter')?.value || '';
  if (inst) rows = rows.filter(d => d.instance_name === inst);
  const day = document.getElementById('lootDropsDateFilter')?.value || '';
  if (day) rows = rows.filter(d => d.timestamp && String(d.timestamp).slice(0, 10) === day);

  if(window.LootWorkflow)LootWorkflow.visible(rows);
  if (!(appData.lootDrops || []).length) {
    // §4.9 空态：文案 + 引导动作（导入钮 viewer 由 edit-only 门控）
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">🎁</div><div class="empty-text">暂无拾取记录，用插件 WoWButlerCollector 采集后点击「导入拾取」入库</div><button class="btn btn-primary" onclick="lootDropImportOpen()">📥 导入拾取</button></div></td></tr>`;
    return;
  }
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state"><div class="empty-text">当前筛选无匹配的拾取记录</div></div></td></tr>';
    return;
  }
  const fmtTs = ts => {
    const d = new Date(ts);
    if (isNaN(d)) return '—';
    return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  tbody.innerHTML = rows.map(d => {
    const allocation=(appData.loots||[]).find(l=>l.source_drop_id===d.id);
    // REQ-222：统一使用本站图标缓存，保留失败占位。
    const iconUrl=LootTaxonomy.lootIconUrl(d.icon_id);
    const icon = iconUrl
      ? `<img class="loot-item-icon"${LootTaxonomy.itemQualityAttr(d.quality, d.item_name)} src="${iconUrl}" loading="lazy" alt="" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">`
      : '';
    return `<tr>
      <td>${fmtTs(d.timestamp)}</td>
      <td>${dropEsc(d.player_name || '—')}<br><small>${dropEsc(d.player_server||'服务器未提供')}</small></td>
      <td>${window.LootWorkflow?LootWorkflow.checkbox(d):''}<span class="loot-name">${icon}${dropEsc(d.item_name || '—')}</span> × ${d.quantity||1}<br><span class="tag">${dropEsc(({pending:'待确认',needs_review:'待核对',confirmed:'已核对',ignored:'已忽略',legacy:'旧记录'})[d.review_status]||'旧记录')}</span> <small>${d.observation_count||0} 份来源</small></td>
      <td class="num">${d.ilvl != null ? d.ilvl : '—'}</td>
      <td>${dropEsc(d.slot_cn || LOOT_DROP_INVTYPE_ZH[d.slot] || d.slot || '—')}</td>
      <td class="center">${dropEsc(d.difficulty || '—')}</td>
      <td>${dropEsc(d.boss_name || '未采集')}</td>
      <td>${dropEsc(d.instance_name || '—')}</td>
      <td class="center"><div class="toolbar">${allocation?`<button type="button" class="btn btn-secondary btn-sm" data-drop-allocate="${dropEsc(d.id)}">查看分配 · ${dropEsc(allocation.status)}</button>`:`<button type="button" class="btn btn-secondary btn-sm edit-only" data-drop-review="${dropEsc(d.id)}" ${lootDropDeleting.has(d.id)?'disabled':''}>核对</button> ${d.review_status==='confirmed'&&d.quantity===1?`<button type="button" class="btn btn-primary btn-sm edit-only" data-drop-allocate="${dropEsc(d.id)}">转分配</button>`:''}<button type="button" class="btn btn-danger btn-sm edit-only" data-drop-delete="${dropEsc(d.id)}" ${lootDropDeleting.has(d.id)||d.review_status==='ignored'?'disabled':''}>${lootDropDeleting.has(d.id)?'保存中…':'忽略'}</button>`}</div>${!allocation&&d.review_status!=='confirmed'&&d.review_status!=='ignored'?'<small class="loot-next-step">先核对，再分配</small>':''}${d.quantity>1?'<small>多件记录需先核实每件去向</small>':''}</td>
    </tr>`;
  }).join('');
  tbody.querySelectorAll('[data-drop-review]').forEach(button=>button.addEventListener('click',()=>lootDropReviewOpen(button.dataset.dropReview)));
  tbody.querySelectorAll('[data-drop-allocate]').forEach(button=>button.addEventListener('click',()=>lootAllocationOpen(button.dataset.dropAllocate)));
  tbody.querySelectorAll('[data-drop-delete]').forEach(button => {
    button.addEventListener('click', () => lootDropDelete(button.dataset.dropDelete));
  });
}

// REQ-193: one source -> one allocation; forms never assume pickup means final ownership.
let lootAllocationContext=null,lootAllocationBusy=false,lootAllocationOpenSequence=0;
const lootAllocationFields=['Status','Member','Activity','Boss','Method','Roll','Note'];
function lootAllocationFormSnapshot(){return JSON.stringify(lootAllocationFields.map(k=>document.getElementById('lootAllocation'+k).value));}
modalDirtyChecks.lootAllocationModal=()=>lootAllocationBusy||!!lootAllocationContext&&lootAllocationFormSnapshot()!==lootAllocationContext.snapshot;
function lootAllocationStatusChanged(clearError=false){
  if(clearError)document.getElementById('lootAllocationError').textContent='';
  const member=document.getElementById('lootAllocationMember');
  const status=document.getElementById('lootAllocationStatus').value;
  const pending=status!=='已分配';
  document.getElementById('lootAllocationStatusHint').textContent=status==='无人需求'?'已确认无人需要，无需指定获得者；之后仍可重新分配。':'';
  if(pending)member.value='';
  if(member.options[0])member.options[0].textContent=status==='无人需求'?'无需指定获得者':'尚未确定';
  member.disabled=pending||!GuildRoles.can('allocate');
  lootAllocationMemberChanged();
}
function lootAllocationMemberChanged(){
  const select=document.getElementById('lootAllocationMember');
  for(const cls of [...select.classList])if(cls.startsWith('class-'))select.classList.remove(cls);
  const member=(appData.members||[]).find(m=>m.id===select.value);
  if(classMap[member?.class])select.classList.add('class-'+classMap[member.class]);
  select.style.color=window.IconMap?.classColor(member?.class)||'var(--text-primary)';
}
function lootPickupIcon(source,name){
  const id=Number(source?.icon_id);
  return Number.isSafeInteger(id)&&id>0?`<img class="loot-item-icon"${LootTaxonomy.itemQualityAttr(source.quality,name)} src="${LootTaxonomy.lootIconUrl(id)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">`:'';
}
async function lootAllocationOpen(sourceDropId){
  if(lootAllocationBusy)return;
  const seq=++lootAllocationOpenSequence,guildId=window.CloudSync.getCurrentGuild()?.id;
  if(!guildId)return;
  const triggers=[...document.querySelectorAll('[data-drop-allocate]')].filter(b=>b.dataset.dropAllocate===sourceDropId);
  const labels=triggers.map(b=>b.textContent);
  triggers.forEach(b=>{b.disabled=true;b.textContent='读取中…';});
  try{
    await Promise.all([window.CloudSync.reloadData('loots'),window.CloudSync.reloadData('lootDrops'),window.CloudSync.reloadData('activities'),window.CloudSync.reloadData('members')]);
    if(seq!==lootAllocationOpenSequence||window.CloudSync.getCurrentGuild()?.id!==guildId)return;
    const drop=(appData.lootDrops||[]).find(d=>d.id===sourceDropId);
    const record=(appData.loots||[]).find(l=>l.source_drop_id===sourceDropId);
    if(!drop)throw new Error('拾取不存在，请刷新列表');
    if(drop.review_status!=='confirmed'||drop.quantity!==1)throw new Error('请先核对为单件拾取，再转分配');
    if(!record&&!GuildRoles.can('allocate'))throw new Error('仅管理者可创建分配');
    lootAllocationContext={guildId,sourceDropId,id:record?.id||null,snapshot:null};
    const summary=document.getElementById('lootAllocationSummary');
    summary.innerHTML=`<p><strong>${lootPickupIcon(drop,drop.item_name)}${dropEsc(drop.item_name)}</strong> · 装等 ${drop.ilvl||'未提供'} · ${dropEsc(drop.difficulty||'未提供')} · ${dropEsc(drop.slot_cn||LOOT_DROP_INVTYPE_ZH[drop.slot]||drop.slot||'')}</p><p>拾取人：${dropEsc(drop.player_name)} · ${dropEsc(drop.player_server||'服务器未提供')}<br>原始来源：${dropEsc(drop.instance_name||'未提供')} · ${dropEsc(drop.boss_name||'首领未采集')}<br>拾取时间：${dropEsc(new Date(drop.timestamp).toLocaleString('zh-CN'))}</p>`;
    document.getElementById('lootAllocationHint').textContent=record?'已关联一条分配记录。修改后保存，不会新增第二条。':'装备资料已带入。拾取人可能代拿；请明确选择最终获得者，或保存为待分配、无人需求。';
    document.getElementById('lootAllocationStatus').value=record?.status||'待分配';
    const members=(appData.members||[]).filter(m=>!['离队','inactive'].includes(m.status));
    document.getElementById('lootAllocationMember').innerHTML='<option value="">尚未确定</option>'+members.map(m=>`<option class="${classMap[m.class]?'class-'+classMap[m.class]:''}" style="color:${window.IconMap?.classColor(m.class)||'var(--text-primary)'}" value="${dropEsc(m.id)}">${dropEsc(m.name)} · ${dropEsc(m.server||'服务器未提供')} · ${dropEsc(m.class||'')}</option>`).join('');
    const memberId=record?.character_id||'';
    if(memberId&&!members.some(m=>m.id===memberId))document.getElementById('lootAllocationMember').insertAdjacentHTML('beforeend',`<option value="${dropEsc(memberId)}">${dropEsc(record.assignedTo||'原获得者')}（已离队，请重新选择）</option>`);
    document.getElementById('lootAllocationMember').value=memberId;
    document.getElementById('lootAllocationActivity').innerHTML='<option value="">暂不关联活动</option>'+(appData.activities||[]).filter(a=>a.status!=='cancelled').map(a=>`<option value="${dropEsc(a.id)}">${dropEsc(a.date||a.activity_date)} · ${dropEsc(a.name||a.raid_name||a.raidName||a.raid||'未命名活动')}</option>`).join('');
    document.getElementById('lootAllocationActivity').value=(record?record.allocation_activity_id:drop.activity_id)||'';
    if(!document.getElementById('lootAllocationActivity').value)document.getElementById('lootAllocationActivity').value='';
    document.getElementById('lootAllocationBoss').value=record?record.boss:drop.boss_name||'';
    const methodSelect=document.getElementById('lootAllocationMethod');
    methodSelect.innerHTML=Object.entries(LOOT_DISTRIBUTION_LABELS).map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
    methodSelect.value=record?.distribution_method||'custom';
    document.getElementById('lootAllocationRoll').value=record?.roll_value||'';
    document.getElementById('lootAllocationNote').value=record?.note||'';
    document.getElementById('lootAllocationError').textContent='';
    lootAllocationFields.forEach(k=>document.getElementById('lootAllocation'+k).disabled=!GuildRoles.can('allocate'));
    lootAllocationStatusChanged();
    document.getElementById('lootAllocationSave').disabled=!GuildRoles.can('allocate');
    lootAllocationContext.snapshot=lootAllocationFormSnapshot();
    openModal('lootAllocationModal');
    if(window.LootWorkflow)LootWorkflow.showTrades(drop,guildId,summary);
  }catch(e){showToast(e.message||'分配资料加载失败，请重试','error');}
  finally{triggers.forEach((b,i)=>{b.disabled=false;b.textContent=labels[i];});}
}
async function lootAllocationSave(){
  const ctx=lootAllocationContext,cloud=window.CloudSync;
  if(lootAllocationBusy||!ctx||!GuildRoles.can('allocate'))return;
  const err=document.getElementById('lootAllocationError');err.textContent='';
  if(cloud.getCurrentGuild()?.id!==ctx.guildId){err.textContent='公会已切换，请关闭后重新打开';return;}
  const status=document.getElementById('lootAllocationStatus').value,memberId=document.getElementById('lootAllocationMember').value;
  if(status==='已分配'&&!memberId){err.textContent='请选择最终获得者；拾取人不会自动作为获得者。';document.getElementById('lootAllocationMember').focus();return;}
  const roll=document.getElementById('lootAllocationRoll').value;
  if(roll&&(!Number.isInteger(Number(roll))||Number(roll)<1||Number(roll)>100)){err.textContent='Roll点须为1至100';return;}
  const payload={id:ctx.id,source_drop_id:ctx.sourceDropId,character_id:memberId||null,status,
    allocation_activity_id:document.getElementById('lootAllocationActivity').value||null,boss:document.getElementById('lootAllocationBoss').value.trim(),
    distribution_method:document.getElementById('lootAllocationMethod').value,roll_value:roll?Number(roll):null,note:document.getElementById('lootAllocationNote').value.trim()};
  const oldLoot=(appData.loots||[]).find(l=>l.id===ctx.id);
  lootAllocationBusy=true;
  const btn=document.getElementById('lootAllocationSave');btn.disabled=true;btn.textContent='保存中…';
  lootAllocationFields.forEach(k=>document.getElementById('lootAllocation'+k).disabled=true);
  try{
    await cloudCrud('loots','allocate',payload,{silentError:true,renderFn:()=>{lootRender();lootDropsRenderTable();}});
    if(cloud.getCurrentGuild()?.id!==ctx.guildId)throw new Error('公会已切换，请在原公会核对保存结果');
    const saved=(appData.loots||[]).find(l=>l.id===payload.id&&l.source_drop_id===ctx.sourceDropId);
    if(!saved)throw new Error('回读尚未确认保存结果，请保留表单重试');
    ctx.id=saved.id;
    // Re-read authoritative allocation even on a lost-response retry; wishlist sync is idempotent.
    await syncWishlistLinkages(saved,oldLoot);
    if(window.WBTrack&&!payload.repeated)WBTrack.event('loot_assign',{count:1});
    ctx.snapshot=lootAllocationFormSnapshot();
    closeModal('lootAllocationModal');
    lootSwitchView('assign');
    showToast(payload.repeated?'该拾取已有分配记录，已打开分配列表':`已保存为${saved.status}，可在分配记录中继续编辑`,'success');
  }catch(e){err.textContent=e.message||'保存未确认，请保留表单重试';}
  finally{lootAllocationBusy=false;btn.disabled=!GuildRoles.can('allocate');btn.textContent='保存分配记录';lootAllocationFields.forEach(k=>document.getElementById('lootAllocation'+k).disabled=!GuildRoles.can('allocate'));lootAllocationStatusChanged();}
}

// ---- 导入弹窗 ----
let lootDropImportRows = []; // 解析后的待入库行（含 checked/dup/valid 标记）
let lootDropParsedText = null;
let lootDropEvidence=[];
function lootDropInvalidatePreview() {
  lootDropImportRows=[];lootDropParsedText=null;lootDropEvidence=[];
  const pv=document.getElementById('lootDropImportPreview');
  if(pv){pv.style.display='none';pv.innerHTML='';}
  const btn=document.getElementById('lootDropImportConfirmBtn');
  if(btn){btn.disabled=true;btn.textContent='请先解析预览';}
}

let lootDropImportOpening=false;
async function lootDropImportOpen() {
  if (!GuildRoles.can('submit')) return;
  if(lootDropImportSaving||lootDropImportOpening)return;
  const guildId=window.CloudSync.getCurrentGuild()?.id;
  if(!guildId)return;
  lootDropImportOpening=true;
  try{await window.CloudSync.reloadData('activities');}
  catch(e){showToast('活动读取失败，请重试：'+e.message,'error');return;}
  finally{lootDropImportOpening=false;}
  if(window.CloudSync.getCurrentGuild()?.id!==guildId)return;
  lootDropImportRows = [];lootDropEvidence=[];
  const select=document.getElementById('lootDropActivity');
  select.innerHTML='<option value="">暂不关联，提交后待核对</option>'+(appData.activities||[]).filter(a=>a.status!=='cancelled').map(a=>`<option value="${dropEsc(a.id)}">${dropEsc(a.date||a.activity_date)} · ${dropEsc(a.name||a.raid_name||a.raid||'未命名活动')} ${dropEsc(a.team_label||'')}</option>`).join('');
  const ta = document.getElementById('lootDropImportText');
  lootDropParsedText=null;
  if (ta) {ta.value = '';ta.oninput=lootDropInvalidatePreview;}
  const pv = document.getElementById('lootDropImportPreview');
  if (pv) { pv.style.display = 'none'; pv.innerHTML = ''; }
  const btn = document.getElementById('lootDropImportConfirmBtn');
  if (btn) { btn.disabled = true; btn.textContent = '确认入库'; }
  lootDropBindZone();
  openModal('lootDropImportModal');
}

function lootDropImportFile(input) {
  const f = input.files && input.files[0];
  if (f) lootDropReadFile(f);
  input.value = ''; // 允许重复选同一文件
}

let lootDropZoneBound = false;
function lootDropBindZone() {
  if (lootDropZoneBound) return;
  const zone = document.getElementById('lootDropZone');
  if (!zone) return;
  lootDropZoneBound = true;
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('dragover');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) lootDropReadFile(f);
  });
}

function lootDropReadFile(f) {
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById('lootDropImportText').value = String(reader.result || '');
    lootDropImportParse();
  };
  reader.onerror = () => showToast('文件读取失败', 'error');
  reader.readAsText(f);
}

// INVTYPE → 中文部位（任务书 #75-补丁1：转换脚本删除后前端承接槽位中文化；
// 词表口径与原转换脚本一致，与 js/lootTaxonomy.js 对齐）
const LOOT_DROP_INVTYPE_ZH = {
  INVTYPE_HEAD: '头部', INVTYPE_SHOULDER: '肩部', INVTYPE_CHEST: '胸部', INVTYPE_ROBE: '胸部',
  INVTYPE_WRIST: '腕部', INVTYPE_HAND: '手部', INVTYPE_WAIST: '腰部', INVTYPE_LEGS: '腿部',
  INVTYPE_FEET: '脚部', INVTYPE_CLOAK: '背部', INVTYPE_NECK: '颈部', INVTYPE_FINGER: '手指',
  INVTYPE_TRINKET: '饰品',
  INVTYPE_WEAPON: '武器', INVTYPE_2HWEAPON: '武器', INVTYPE_WEAPONMAINHAND: '武器',
  INVTYPE_WEAPONOFFHAND: '武器', INVTYPE_RANGED: '武器', INVTYPE_RANGEDRIGHT: '武器',
  INVTYPE_SHIELD: '副手', INVTYPE_HOLDABLE: '副手',
};

// REQ-194: human labels only at display boundaries; preserve stored enum values.
const LOOT_DISTRIBUTION_LABELS = {
  roll:'掷骰分配', roll_rule:'按规则掷骰', cl:'团队议会分配', master_loot:'团长分配',
  dkp:'团本积分分配', epgp:'贡献／装备积分分配', gkp:'金币竞拍', custom:'自定义'
};

function lootDropImportParse() {
  lootDropInvalidatePreview(); // Invalid or replaced text must never retain old writable rows.
  const raw = (document.getElementById('lootDropImportText').value || '').trim();
  if (!raw) { showToast('请先拖入 JSON 文件或粘贴 JSON 文本', 'error'); return; }
  let data;
  try { data = JSON.parse(raw); } catch (e) { showToast('JSON 解析失败：' + e.message, 'error'); return; }
  if(data?.schemaVersion===2){
    const validEvidence=Array.isArray(data.evidence)&&data.evidence.length<=500&&data.evidence.every(e=>e&&typeof e==='object'&&!Array.isArray(e)&&['drop','trade'].includes(e.kind)&&['collectorSourceID','sourceEventID','observationKey','itemName','itemLink','instanceName'].every(k=>typeof e[k]==='string'&&e[k].length>0&&e[k].length<=2048)&&Number.isSafeInteger(e.quantity)&&e.quantity>0&&e.quantity<=100&&Number.isSafeInteger(e.sequence)&&e.sequence>0);
    if(!Array.isArray(data.rows)||!validEvidence){showToast('插件观察证据格式无效，请重新导出，原文已保留。','error');return;}
    lootDropEvidence=data.evidence;data=data.rows;
  }
  if (!Array.isArray(data) || (!data.length&&!lootDropEvidence.length)) { showToast('JSON 内容不是拾取数组或有效的插件导出包', 'error'); return; }

  if(data.length>2000){showToast('每次最多提交2000条，请分次导出','error');return;}
  const seen=new Set();
  lootDropImportRows=data.map(raw=>{
    const r=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    const numericDate=typeof r.timestamp==='number'?new Date(r.timestamp*1000):null;
    const ts=typeof r.timestampISO==='string'?r.timestampISO:(numericDate&&!isNaN(numericDate)?numericDate.toISOString():null);
    const key=JSON.stringify(r); // Only skip identical copies; conflicting source IDs reach the transactional validator.
    const dup=seen.has(key);seen.add(key);
    const valid=!!(r.playerName&&r.itemName&&Number.isSafeInteger(r.itemID)&&ts&&!isNaN(Date.parse(ts)));
    return {raw:r,player_name:r.playerName,item_name:r.itemName,official_item_id:r.itemID,ilvl:Number.isSafeInteger(r.ilvl)?r.ilvl:null,slot:r.slot,slot_cn:r.slotCN||LOOT_DROP_INVTYPE_ZH[r.slot]||'',instance_name:r.instanceName,boss_name:r.bossName,timestamp:ts,dup,valid,checked:valid&&!dup};
  });
  lootDropParsedText=raw;
  lootDropImportRenderPreview();
}

function lootDropImportRenderPreview() {
  const pv = document.getElementById('lootDropImportPreview');
  const btn = document.getElementById('lootDropImportConfirmBtn');
  const total = lootDropImportRows.length;
  const dupN = lootDropImportRows.filter(r => r.dup).length;
  const invalidN = lootDropImportRows.filter(r => !r.valid).length;
  const readyN = lootDropImportRows.filter(r => r.valid && !r.dup).length;
  const checkedN = lootDropImportRows.filter(r => r.checked && r.valid && !r.dup).length;
  pv.style.display = '';
  pv.innerHTML = `
    ${window.LootWorkflow?LootWorkflow.preview(lootDropImportRows.filter(r=>r.checked&&r.valid&&!r.dup).map(r=>r.raw),lootDropEvidence):''}
    <div style="font-size:12px;color:var(--text-muted);margin:10px 0 6px">
      共 ${total} 条 · 可入库 ${readyN} 条 · 本批重复 ${dupN} 条 · 缺字段 ${invalidN} 条
      ${readyN ? `<span class="quick-action" style="margin-left:10px;cursor:pointer;color:var(--blue-highlight)" onclick="lootDropImportToggleAll(true)">全选</span> <span style="color:var(--text-muted)">|</span> <span class="quick-action" style="cursor:pointer;color:var(--blue-highlight)" onclick="lootDropImportToggleAll(false)">清空</span>` : ''}
    </div>
    <div class="drop-import-preview-wrap">
      <table class="data-table">
        <thead><tr><th class="center"></th><th>玩家</th><th>装备</th><th class="num">装等</th><th>部位</th><th>来源</th><th>时间</th><th class="center">状态</th></tr></thead>
        <tbody>
          ${lootDropImportRows.map((r, i) => `<tr${r.dup || !r.valid ? ' style="opacity:.55"' : ''}>
            <td class="center"><input type="checkbox" data-dropidx="${i}" ${r.checked ? 'checked' : ''} ${(!r.valid || r.dup) ? 'disabled' : ''} onchange="lootDropImportToggle(${i}, this.checked)"></td>
            <td>${dropEsc(r.player_name)}</td>
            <td>${dropEsc(r.item_name)}</td>
            <td class="num">${r.ilvl != null ? r.ilvl : '—'}</td>
            <td>${dropEsc(r.slot_cn || r.slot || '—')}</td>
            <td>${dropEsc([r.instance_name, r.boss_name].filter(Boolean).join(' · ') || '—')}</td>
            <td>${dropEsc(r.timestamp ? r.timestamp.slice(0, 10) : '—')}</td>
            <td class="center">${r.dup ? '<span class="tag">本批重复</span>' : (!r.valid ? '<span class="tag" style="color:var(--danger)">缺字段</span>' : '<span class="tag tag-gold">待匹配</span>')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  btn.disabled = checkedN === 0 && !lootDropEvidence.length;
  btn.textContent = checkedN ? `提交并匹配（${checkedN} 条）` : '提交并匹配';
}

function lootDropImportToggle(i, checked) {
  if (lootDropImportRows[i]) lootDropImportRows[i].checked = !!checked;
  lootDropImportRenderPreview();
}

function lootDropImportToggleAll(checked) {
  lootDropImportRows.forEach(r => { if (r.valid && !r.dup) r.checked = !!checked; });
  lootDropImportRenderPreview();
}

let lootDropImportSaving = false;
async function lootDropImportConfirm() {
  if(lootDropImportSaving)return;
  if(lootDropParsedText!==(document.getElementById('lootDropImportText').value||'').trim()){
    lootDropInvalidatePreview();showToast('原文已更新，请先解析预览，再提交当前记录。','error');return;
  }
  const rows=lootDropImportRows.filter(r=>r.checked&&r.valid&&!r.dup).map(r=>r.raw);
  if(!rows.length&&!lootDropEvidence.length)return;
  const guildId=window.CloudSync.getCurrentGuild()?.id;
  if(!guildId)return;
  const activityId=document.getElementById('lootDropActivity').value||null;
  const btn=document.getElementById('lootDropImportConfirmBtn');
  lootDropImportSaving=true;btn.disabled=true;
  const controls=[...document.querySelectorAll('#lootDropImportModal input, #lootDropImportModal textarea, #lootDropImportModal select, #lootDropImportModal button')].map(el=>({el,disabled:el.disabled}));
  controls.forEach(({el})=>el.disabled=true);
  const totals={created:0,merged:0,repeated:0,ignored:0};
  try {
    for(let offset=0;offset<Math.max(rows.length,1);offset+=200){
      if(window.CloudSync.getCurrentGuild()?.id!==guildId)throw new Error('公会已切换，请回原公会核对');
      btn.textContent=`匹配中 ${offset}/${rows.length}…`;
      const payload={activityId,rows:rows.slice(offset,offset+200),...(lootDropEvidence.length?{evidence:lootDropEvidence}:{})};
      await cloudCrud('lootDrops','submit',payload,{silentError:true});
      if(!cloudCrudSentinelCheck('lootDrops','submit',payload))throw new Error('拾取列表暂未读到完整的提交结果');
      for(const key of Object.keys(totals))totals[key]+=payload.result[key]||0;
    }
    lootDropsLoadedFor=guildId;lootDropImportRows=[];closeModal('lootDropImportModal');
    showToast(`提交完成：新增 ${totals.created} · 归并 ${totals.merged} · 重复 ${totals.repeated} · 已忽略 ${totals.ignored}。不会自动分配装备。`,'success');
    lootSwitchView('drops');
  }catch(e){showToast('提交未全部确认：'+e.message+'。保留原文可重试，已成功的记录不会重复计数。','error');}
  finally{lootDropImportSaving=false;controls.forEach(({el,disabled})=>el.disabled=disabled);btn.disabled=false;btn.textContent='提交并匹配';}
}

// 规范 4.6 登记：导入弹窗——粘贴文本有内容或已解析待入库行即算未保存内容
modalDirtyChecks.lootDropImportModal = () => lootDropImportSaving || isModalFormDirty('lootDropImportModal') || lootDropImportRows.length > 0;

// 状态标签映射
const lootStatusBadgeMap = {
  '待分配': 'badge-loot-pending',
  '已分配': 'badge-loot-assigned',
  '无人需求': 'badge-loot-disenchant',
  '分解': 'badge-loot-disenchant',
  '销毁': 'badge-loot-destroyed'
};

// 优先级标签映射
const lootPriorityBadgeMap = {
  'P0': 'badge-priority-p0',
  'P1': 'badge-priority-p1',
  'P2': 'badge-priority-p2',
  'P3': 'badge-priority-p3'
};

let lootEditingId = null;
let lootSelectedSecondaryStats = [];

// 根据大类更新部位下拉选项
function lootUpdateSlotOptions(selectedSlot = '') {
  const category = document.getElementById('lootCategory').value;
  const slots = lootSlotMap[category] || [];
  const select = document.getElementById('lootSlot');
  select.innerHTML = slots.map(s => `<option value="${s}" ${s === selectedSlot ? 'selected' : ''}>${s}</option>`).join('');
}

// 大类变化时更新部位
function lootOnCategoryChange() {
  lootUpdateSlotOptions();
}

// 初始化团本下拉选项（任务书 #64-补丁②：按赛季 optgroup 分组，默认当前赛季首个团本）
function lootInitRaidSelect(selectedRaid = '', selectedBoss = '') {
  const raidSelect = document.getElementById('lootRaid');
  if (!raidSelect) return;
  if (!selectedRaid) selectedRaid = getDefaultRaidName();
  raidSelect.innerHTML = buildRaidSeasonOptions(selectedRaid, true);

  // 更新BOSS下拉
  lootUpdateBossOptions(selectedBoss);
}

// 团本变化时更新BOSS下拉
function lootOnRaidChange() {
  lootUpdateBossOptions();
}

// 更新BOSS下拉选项
function lootUpdateBossOptions(selectedBoss = '') {
  const raid = document.getElementById('lootRaid')?.value || '';
  const bossSelect = document.getElementById('lootBoss');
  if (!bossSelect) return;
  
  const bosses = getGameBossNames(raid); // 任务书 #14：BOSS 清单读主数据
  
  if (raid === '其他' || bosses.length === 0) {
    // 自定义团本，改成文本输入
    bossSelect.innerHTML = '';
    // 用input替代select的方式：保留select但加一个自定义选项并允许编辑
    bossSelect.innerHTML = `<option value="${selectedBoss || '自定义BOSS'}">${selectedBoss || '请在下方输入BOSS名'}</option>`;
    // 简单处理：直接改成可自定义输入的模式
    if (!bossSelect.dataset.hasCustomInput) {
      bossSelect.innerHTML = '';
      bossSelect.style.display = 'none';
      // 创建一个文本输入框
      if (!document.getElementById('lootBossCustom')) {
        const input = document.createElement('input');
        input.type = 'text';
        input.id = 'lootBossCustom';
        input.className = 'form-input';
        input.placeholder = '请输入BOSS名称';
        bossSelect.parentNode.insertBefore(input, bossSelect.nextSibling);
      }
      document.getElementById('lootBossCustom').style.display = 'block';
      document.getElementById('lootBossCustom').value = selectedBoss || '';
      bossSelect.dataset.hasCustomInput = 'true';
    }
  } else {
    // 正常团本，用下拉
    const customInput = document.getElementById('lootBossCustom');
    if (customInput) {
      customInput.style.display = 'none';
    }
    bossSelect.style.display = '';
    bossSelect.innerHTML = bosses.map(b =>
      `<option value="${b}" ${b === selectedBoss ? 'selected' : ''}>${b}</option>`
    ).join('');
  }
  tierBossRearm('loot'); // WP1.2：套装模式下重建后保持首领锁定+清空
}

// 获取BOSS值（兼容下拉和自定义输入）
function lootGetBossValue() {
  const customInput = document.getElementById('lootBossCustom');
  if (customInput && customInput.style.display !== 'none') {
    return customInput.value.trim();
  }
  return document.getElementById('lootBoss')?.value || '';
}

// 切换副属性标签
function lootToggleSecondaryStat(stat) {
  const idx = lootSelectedSecondaryStats.indexOf(stat);
  if (idx > -1) {
    lootSelectedSecondaryStats.splice(idx, 1);
  } else {
    lootSelectedSecondaryStats.push(stat);
  }
  document.querySelectorAll('#lootSecondaryStats .secondary-stat-tag').forEach(tag => {
    tag.classList.toggle('active', lootSelectedSecondaryStats.includes(tag.dataset.stat));
  });
}

// REQ-022：Roll 值循环步进（1↓→100，100↑→1），空值时 ↑=1、↓=100
function rollStep(delta) {
  const input = document.getElementById('lootRollValue');
  if (!input) return;
  let v = parseInt(input.value, 10);
  if (isNaN(v)) {
    input.value = delta > 0 ? 1 : 100;
    return;
  }
  v += delta;
  if (v > 100) v = 1;
  if (v < 1) v = 100;
  input.value = v;
}

// REQ-022：键盘上下箭头同样走循环逻辑
function rollKeyStep(event) {
  if (event.key === 'ArrowUp') { event.preventDefault(); rollStep(1); }
  else if (event.key === 'ArrowDown') { event.preventDefault(); rollStep(-1); }
}

// REQ-022：手动输入时锁定范围 1-100（空值允许，表示未 Roll）
function rollClamp() {
  const input = document.getElementById('lootRollValue');
  if (!input || input.value === '') return;
  let v = parseInt(input.value, 10);
  if (isNaN(v)) { input.value = ''; return; }
  input.value = Math.min(100, Math.max(1, v));
}

// 渲染装备列表
// REQ-150（任务书 #62 §5）：装备名 → icon_id 查找（数据源 = boss_loot 主数据，与 #46 掉落卡片同规则路径
// assets/icons/items/{icon_id}.png；命中优先级 = 名字+团本+BOSS 复合 → 全库唯一同名；查不到/同名多图标 → 不渲染）
let itemIconIdxCache = null;
function getItemIconId(name, raid, boss) {
  if (!name || !window.MasterData || !MasterData.isLoaded()) return null;
  if (!itemIconIdxCache) {
    itemIconIdxCache = { full: new Map(), byName: new Map() };
    MasterData.getRaids().forEach(r => {
      MasterData.getBosses(r.id).forEach(b => {
        MasterData.getLoot(b.id).forEach(l => {
          if (l.icon_id == null || !/^\d+$/.test(String(l.icon_id))) return;
          const id = String(l.icon_id);
          for (const label of [l.item_name, LootTaxonomy.priorLootName(l)]) {
            if (!label) continue;
            const full = `${label}|${r.name}|${b.name}`;
            for (const [map, key] of [[itemIconIdxCache.full, full], [itemIconIdxCache.byName, label]]) {
              if (!map.has(key)) map.set(key, id);
              else if (map.get(key) !== id) map.set(key, '');
            }
          }
        });
      });
    });
  }
  const full = itemIconIdxCache.full.get(`${name}|${raid || ''}|${boss || ''}`);
  if (full) return full;
  return itemIconIdxCache.byName.get(name) || null;
}
// REQ-222：图标地址统一交给 LootTaxonomy，本站缓存回源；空值不渲染、lazy/占位保留。
function itemIconImgHtml(name, raid, boss) {
  const id = getItemIconId(name, raid, boss);
  return id ? `<img class="loot-item-icon"${LootTaxonomy.itemQualityAttr(null, name)} src="${LootTaxonomy.lootIconUrl(id)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">` : '';
}

// 任务书 #65 WP3.3：装备分配列表套装标识——装备名以任一 tier_sets.set_name 开头即视为套装件。
// MasterData 未加载/无命中返回 ''（不阻塞渲染）；仅装备分配列表使用（任务书 3.3 未点名心愿单列表，勿扩）。
function tierSetBadgeHtml(name) {
  if (!name || !window.MasterData || !MasterData.isLoaded || !MasterData.isLoaded()) return '';
  const hit = MasterData.getSeasons().some(s =>
    MasterData.getTierSets(s.id).some(t => t.set_name && name.startsWith(t.set_name)));
  return hit ? ' <span class="tag tag-gold" title="套装装备">🏷️套装</span>' : '';
}

let lootDictionaryRefresh = null;
function lootRender() {
  window.LootDetails?.close();
  if (window.MasterData && !MasterData.isLoaded() && !lootDictionaryRefresh) {
    lootDictionaryRefresh = MasterData.init().then(() => {
      if (MasterData.isLoaded() && document.getElementById('page-loot')?.getClientRects().length) lootRender();
    }).catch(() => showToast('装备图鉴暂时无法加载，属性可稍后重试', 'warning'))
      .finally(() => { lootDictionaryRefresh = null; });
  }
  const tbody = document.getElementById('lootTableBody');
  if (!tbody) return;

  // 任务书 #62 §2（BUG-106）：团本筛选项动态构建——主数据团本清单（含当前赛季团本，随字典刷新联动）
  // + 记录内出现的名单外自定义名（历史数据可筛），保留当前选择
  const raidSel = document.getElementById('lootRaidFilter');
  if (raidSel) {
    const curRaid = raidSel.value;
    const names = getGameRaidNames();
    const extras = [...new Set((appData.loots || []).map(l => l.raid).filter(r => r && !names.includes(r)))].sort();
    raidSel.innerHTML = '<option value="">全部团本</option>' +
      names.map(n => `<option value="${n}">${n}</option>`).join('') +
      extras.map(n => `<option value="${n}">${n}</option>`).join('');
    raidSel.value = curRaid;
  }
  // 任务书 #62 §4（REQ-147）：成员筛选下拉动态构建（数据源与 lootInitMemberSelect 一致=全员含离队按名排序，
  // 显示名 memberDisplayName 消歧、value=id 同名按 id 区分），保留当前选择
  const memberSel = document.getElementById('lootMemberFilter');
  if (memberSel) {
    const curMember = memberSel.value;
    const sorted = [...(appData.members || [])].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    memberSel.innerHTML = '<option value="">全部成员</option>' +
      sorted.map(m => `<option value="${m.id}">${memberDisplayName(m)}</option>`).join('');
    memberSel.value = curMember;
  }

  let loots = [...(appData.loots || [])];
  
  // 搜索过滤
  const searchKw = (document.getElementById('lootSearch')?.value || '').toLowerCase();
  if (searchKw) {
    loots = loots.filter(l => l.name.toLowerCase().includes(searchKw));
  }
  
  // 团本筛选
  const raidFilter = document.getElementById('lootRaidFilter')?.value || '';
  if (raidFilter) {
    loots = loots.filter(l => l.raid === raidFilter);
  }

  // 任务书 #62 §4（REQ-147）：成员筛选（id 精确，与既有条件叠加）+ 成员搜索（分配人名字快照模糊匹配，存量无 id 行可搜）
  const memberFilter = document.getElementById('lootMemberFilter')?.value || '';
  if (memberFilter) {
    loots = loots.filter(l => l.character_id === memberFilter);
  }
  const memberKw = (document.getElementById('lootMemberSearch')?.value || '').trim().toLowerCase();
  if (memberKw) {
    loots = loots.filter(l => (l.assignedTo || '').toLowerCase().includes(memberKw));
  }
  
  // 难度筛选
  const diffFilter = document.getElementById('lootDifficultyFilter')?.value || '';
  if (diffFilter) {
    loots = loots.filter(l => l.difficulty === diffFilter);
  }
  
  // 大类筛选
  const catFilter = document.getElementById('lootCategoryFilter')?.value || '';
  if (catFilter) {
    loots = loots.filter(l => l.category === catFilter);
  }
  
  // 状态筛选
  const statusFilter = document.getElementById('lootStatusFilter')?.value || '';
  if (statusFilter) {
    loots = loots.filter(l => l.status === statusFilter);
  }
  
  // 优先级筛选
  const priorityFilter = document.getElementById('lootPriorityFilter')?.value || '';
  if (priorityFilter) {
    loots = loots.filter(l => l.priority === priorityFilter);
  }
  
  if (loots.length === 0) {
    // 任务书 #59 WP4 空态填充：文案承诺的「添加装备」落成真实入口钮（viewer 由 edit-only 门控隐藏）
    tbody.innerHTML = `
      <tr>
        <td colspan="15">
          <div class="empty-state">
            <div class="empty-icon">⚔️</div>
            <div class="empty-text">暂无装备记录，点击「添加装备」开始记录</div>
            <button class="btn btn-primary edit-only" onclick="lootShowModal()">+ 添加装备</button>
          </div>
        </td>
      </tr>
    `;
    return;
  }
  
  // 按日期倒序排列
  loots.sort((a, b) => {
    if (a.date && b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  
  const readAttributes = window.LootDetails?.attributeReader();
  tbody.innerHTML = loots.map(loot => {
    const statusBadge = lootStatusBadgeMap[loot.status] || '';
    const priorityBadge = lootPriorityBadgeMap[loot.priority] || '';
    const attributes = readAttributes ? readAttributes(loot) : {primary:loot.primaryStat || '', secondary:loot.secondaryStats || []};
    const pickupLabel = [loot.pickup_source?.player_name, loot.pickup_source?.player_server].filter(Boolean).join(' · ') || '未记录';
    const primaryStatsHtml = attributes.primary.split(/\s*[/、,，]\s*/).filter(Boolean)
      .map(s => `<span class="dp-tag ${{'力量':'dp-tag-p1','敏捷':'dp-tag-p2','智力':'dp-tag-p3'}[s] || 'dp-tag-primary'}">${dropEsc(s)}</span>`).join('');
    const secondaryStatsHtml = attributes.secondary
      .map(s => `<span class="loot-stat-tag">${dropEsc(s)}</span>`).join('');
    
    const distMethodText = LOOT_DISTRIBUTION_LABELS[loot.distribution_method] || loot.distribution_method || '—';
    const rollText = ['roll','roll_rule'].includes(loot.distribution_method)
      ? `${loot.player_action === 'need' ? '需求' : loot.player_action === 'greed' ? '贪婪' : loot.player_action === 'pass' ? '放弃' : ''} ${loot.roll_value || ''}`.trim() || '-'
      : '-';
    // REQ-008："心愿"独立成列，非心愿装备显示 —
    const wishlistBadge = loot.is_wishlist ? '<span class="badge" style="background:#f0c060;color:#0d1117">心愿</span>' : '<span style="color:var(--text-muted)">—</span>';
    // REQ-042（软删除）+ 任务书 #27 WP2：assignedTo 为名字快照（member_name 优先）。
    // BUG-059（任务书 #27-补丁2，方案 C 运营拍板）：分配人解析 id 优先、名字回退——
    // A：character_id 非空按 id 在成员表（含离队）精确定位，同名零碰撞；id 定位不到 = 已彻底删除 →「已删除」；
    // B：id 为空的存量行按名字匹配（放行离队命中、按真实状态显示）→ 垃圾桶名单 →「已删除」→ 兜底「已离队」。
    // 已知限制（在案不追求两全）：同名一删一留的存量 NULL 行，显示方向以在册成员为准
    const deletedNames = appData.deletedMemberNames || new Set();
    let assignedMember = null;
    let assignedMark = ''; // ''=在队（职业色 chip）/ 'departed'=已离队 / 'deleted'=已删除
    if (loot.character_id) {
      assignedMember = appData.members.find(m => m.id === loot.character_id) || null;
      assignedMark = assignedMember ? (assignedMember.status === '离队' ? 'departed' : '') : 'deleted';
    } else if (loot.assignedTo) {
      assignedMember = appData.members.find(m => m.name === loot.assignedTo) || null;
      assignedMark = assignedMember
        ? (assignedMember.status === '离队' ? 'departed' : '')
        : (deletedNames.has(loot.assignedTo) ? 'deleted' : 'departed');
    }
    const assignedToHtml = !loot.assignedTo
      ? '-'
      : assignedMark === ''
        ? memberChipHtml(assignedMember)
        : `<span class="member-departed">${loot.assignedTo}（${assignedMark === 'deleted' ? '已删除' : '已离队'}）</span>`;
    
    return `
      <tr>
        <td><button type="button" class="loot-name loot-detail-trigger" data-loot-detail="${dropEsc(loot.id)}" aria-expanded="false" aria-controls="lootDetailPopover" aria-label="查看${dropEsc(loot.name)}装备详情">${loot.pickup_source?lootPickupIcon(loot.pickup_source,loot.name):itemIconImgHtml(loot.name, loot.raid, loot.boss)}<span class="loot-detail-name" title="${dropEsc(loot.name)}">${dropEsc(loot.name)}</span>${tierSetBadgeHtml(loot.name)}</button>${loot.source_drop_id||loot.pickup_source?`<div class="loot-pickup-person">拾取人：${dropEsc(pickupLabel)}</div>`:''}${loot.effect ? `<div class="loot-effect-green" style="font-size:11px;margin-top:2px" title="${loot.effect.replace(/"/g, '&quot;')}">${loot.effect.length > 30 ? loot.effect.slice(0, 30) + '…' : loot.effect}</div>` : ''}</td>
        <td class="num loot-item-level">${Number(loot.item_level)>0?dropEsc(loot.item_level):'—'}</td>
        <td class="center">${wishlistBadge}</td>
        <td><span class="wishlist-raid-tag">${dropEsc(loot.raid || '-')}</span></td>
        <td>${dropEsc(loot.difficulty || '—')}</td>
        <td>${dropEsc(loot.boss || '')}</td>
        <td>${dropEsc(LOOT_DROP_INVTYPE_ZH[loot.slot] || loot.slot || '—')}</td>
        <td${attributes.primaryReference ? ' title="属性名称来自副本图鉴；参考数值可悬浮装备查看"' : ''}><div class="loot-primary-stats">${primaryStatsHtml || '—'}</div></td>
        <td${attributes.secondaryReference ? ' title="属性名称来自副本图鉴；参考数值可悬浮装备查看"' : ''}><div class="loot-secondary-stats">${secondaryStatsHtml || '—'}</div></td>
        <td>${assignedToHtml}${claimerLabelHtml(assignedMark === '' ? assignedMember : null)}</td>
        <td class="center"><span class="badge ${statusBadge}">${loot.status || '待分配'}</span></td>
        <td>${dropEsc(distMethodText)}</td>
        <td class="num">${rollText}</td>
        <td>${loot.date || '-'}</td>
        <td class="center">
          <div class="action-btns">
            <button class="icon-btn" onclick="lootEdit('${loot.id}')" title="编辑">✏️</button>
            <button class="icon-btn danger" onclick="lootDelete('${loot.id}')" title="删除">🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // 任务书 #75-Day2：子标签视图同步——切页/写后重渲时保持当前视图（drops 态触发其渲染）
  lootSwitchView(lootViewMode);
}

// 初始化装备分配-成员下拉选择
// REQ-095（任务书 #45 WP5）：option value = 成员 id（同名歧义根治），显示文本走 memberDisplayName 消歧；
// 名单外自定义名仍允许（无 id，value 原样存名字）——selectedId 为成员 id，customName 为无 id 的存量/手输名
function lootInitMemberSelect(selectedId = '', customName = '') {
  const select = document.getElementById('lootAssignedTo');
  if (!select) return;

  const classColors = {
    '战士': '#C79C6E', '法师': '#69CCF0', '牧师': '#FFFFFF',
    '盗贼': '#FFF569', '猎人': '#ABD473', '圣骑士': '#F58CBA',
    '萨满': '#0070DE', '德鲁伊': '#FF7D0A', '术士': '#9482C9',
    '武僧': '#00FF96', '恶魔猎手': '#A330C9', '死亡骑士': '#C41E3A',
    '唤魔师': '#33937F'
  };

  const members = appData.members || [];
  // 按名字排序
  const sortedMembers = [...members].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

  let optionsHtml = '<option value="">请选择成员</option>';
  sortedMembers.forEach(m => {
    const mainSpec = m.main_spec || m.spec || '';
    const dispName = memberDisplayName(m);
    const displayText = mainSpec ? `${dispName} · ${m.class} · ${mainSpec}` : `${dispName} · ${m.class}`;
    const selected = selectedId && m.id === selectedId ? 'selected' : '';
    const color = classColors[m.class] || 'var(--text-primary)';
    optionsHtml += `<option value="${m.id}" ${selected} style="color:${color}">${displayText}</option>`;
  });

  // 如果有自定义输入的名字（不在成员列表中 / 无 id 的存量行），也加上
  if (customName && !members.find(m => m.id === selectedId)) {
    optionsHtml += `<option value="${customName}" selected>${customName} · （自定义）</option>`;
  }

  select.innerHTML = optionsHtml;

  // 设置选中项的文字颜色（职业色）
  const selMember = selectedId ? members.find(m => m.id === selectedId) : null;
  if (selMember && classColors[selMember.class]) {
    select.style.color = classColors[selMember.class];
  } else {
    select.style.color = 'var(--text-primary)';
  }
}

// 更新装备分配-成员信息展示
function lootUpdateMemberInfo() {
  const select = document.getElementById('lootAssignedTo');
  const infoDiv = document.getElementById('lootMemberInfo');
  if (!select || !infoDiv) return;
  
  // REQ-095（WP5）：下拉值 = 成员 id（名单内）或自定义名（名单外）
  const selectVal = select.value;
  
  const classColors = {
    '战士': '#C79C6E', '法师': '#69CCF0', '牧师': '#FFFFFF',
    '盗贼': '#FFF569', '猎人': '#ABD473', '圣骑士': '#F58CBA',
    '萨满': '#0070DE', '德鲁伊': '#FF7D0A', '术士': '#9482C9',
    '武僧': '#00FF96', '恶魔猎手': '#A330C9', '死亡骑士': '#C41E3A',
    '唤魔师': '#33937F'
  };
  
  // 更新select选中项的文字颜色
  if (!selectVal) {
    infoDiv.style.display = 'none';
    select.style.color = 'var(--text-primary)';
    return;
  }

  const member = (appData.members || []).find(m => m.id === selectVal);
  if (member && classColors[member.class]) {
    select.style.color = classColors[member.class];
  } else {
    select.style.color = 'var(--text-primary)';
  }
  
  // 自定义输入的成员，不展示详细信息
  if (!member) {
    infoDiv.style.display = 'none';
    return;
  }
  
  const classColor = classColors[member.class] || 'var(--text-muted)';
  const mainSpec = member.main_spec || member.spec || '';
  const offSpecs = member.off_specs || (member.off_spec ? [member.off_spec] : []);
  const roles = member.role || [];
  
  const roleMap = { '坦克': 'tank', '输出': 'dps', '治疗': 'healer' };
  const roleTags = roles.map(r => 
    `<span class="lmi-role-tag ${roleMap[r] || ''}">${r}</span>`
  ).join('');
  
  const offSpecText = offSpecs.length > 0 
    ? `<span class="lmi-label">副专精</span><span class="lmi-value">${offSpecs.join(' / ')}</span>` 
    : '';
  
  infoDiv.innerHTML = `
    <div class="lmi-class-bar" style="background:${classColor}"></div>
    <div class="lmi-content">
      <div class="lmi-row">
        <span class="lmi-name" style="color:${classColor}">${memberDisplayName(member)}</span>
        <span class="lmi-value">${member.class}</span>
        ${roleTags}
      </div>
      <div class="lmi-row">
        <span class="lmi-label">主专精</span>
        <span class="lmi-value">${mainSpec || '未设置'}</span>
        ${offSpecText}
      </div>
    </div>
  `;
  infoDiv.style.display = 'flex';
  
  // 同步更新心愿单匹配
  if (typeof lootUpdateWishlistMatches === 'function') {
    lootUpdateWishlistMatches();
  }
}

// 根据分配方式切换字段显示
function lootOnDistributionMethodChange() {
  const method = document.getElementById('lootDistributionMethod').value;
  const playerActionRow = document.getElementById('lootPlayerActionRow');
  const ruleNoteRow = document.getElementById('lootRuleNoteRow');
  const decisionNoteRow = document.getElementById('lootDecisionNoteRow');
  
  if (!playerActionRow || !ruleNoteRow || !decisionNoteRow) return;
  
  // 重置显示
  playerActionRow.style.display = 'none';
  ruleNoteRow.style.display = 'none';
  decisionNoteRow.style.display = 'none';
  
  switch (method) {
    case 'roll':
      playerActionRow.style.display = 'flex';
      ruleNoteRow.style.display = 'block';
      break;
    case 'cl':
    case 'master_loot':
      decisionNoteRow.style.display = 'block';
      break;
    case 'custom':
      ruleNoteRow.style.display = 'block';
      break;
  }
}

// 显示添加/编辑装备弹窗
async function lootShowModal(lootId = null) {
  // 任务书 #66（1.2）：渲染前等待主数据就绪——未加载完成时 buildRaidSeasonOptions 会走 !cur 平面回退；
  // init() 内部失败已快照兜底不拒绝，此处 await 不阻塞用户操作
  if (window.MasterData && !MasterData.isLoaded()) await MasterData.init();
  lootEditingId = lootId;
  lootSelectedSecondaryStats = [];
  
  if (lootId) {
    document.getElementById('lootModalTitle').textContent = '编辑装备';
    const loot = (appData.loots || []).find(l => l.id === lootId);
    if (loot) {
      document.getElementById('lootName').value = loot.name || '';
      // 初始化团本下拉
      lootInitRaidSelect(loot.raid || '', loot.boss || '');
      document.getElementById('lootDifficulty').value = loot.difficulty || '普通';
      document.getElementById('lootCategory').value = loot.category || '武器';
      lootUpdateSlotOptions(loot.slot || '');
      document.getElementById('lootPrimaryStat').value = loot.primaryStat || '力量';
      lootSelectedSecondaryStats = [...(loot.secondaryStats || [])];
      document.querySelectorAll('#lootSecondaryStats .secondary-stat-tag').forEach(tag => {
        tag.classList.toggle('active', lootSelectedSecondaryStats.includes(tag.dataset.stat));
      });
      document.getElementById('lootSpecialEffect').value = loot.specialEffect || '';
      // 初始化成员下拉并选中（REQ-095/WP5：character_id 优先；无 id 存量行走自定义名兜底）
      lootInitMemberSelect(loot.character_id || '', loot.assignedTo || '');
      document.getElementById('lootStatus').value = loot.status || '待分配';
      document.getElementById('lootPriority').value = loot.priority || 'P2';
      document.getElementById('lootDate').value = loot.date || '';
      document.getElementById('lootNote').value = loot.note || '';
      document.getElementById('lootDistributionMethod').value = loot.distribution_method || 'custom';
      document.getElementById('lootSeason').value = loot.season || '';
      document.getElementById('lootPlayerAction').value = loot.player_action || 'none';
      document.getElementById('lootRollValue').value = loot.roll_value || '';
      document.getElementById('lootRuleNote').value = loot.rule_note || '';
      document.getElementById('lootDecisionNote').value = loot.decision_note || '';
      document.getElementById('lootIsWishlist').checked = !!loot.is_wishlist;
    }
  } else {
    document.getElementById('lootModalTitle').textContent = '添加装备';
    document.getElementById('lootName').value = '';
    lootInitRaidSelect(); // 任务书 #64-补丁②：默认当前赛季首个团本（原写死 S1「虚影尖塔」）
    document.getElementById('lootDifficulty').value = '普通';
    document.getElementById('lootCategory').value = '武器';
    lootUpdateSlotOptions();
    document.getElementById('lootPrimaryStat').value = '力量';
    lootSelectedSecondaryStats = [];
    document.querySelectorAll('#lootSecondaryStats .secondary-stat-tag').forEach(tag => {
      tag.classList.remove('active');
    });
    document.getElementById('lootSpecialEffect').value = '';
    // 初始化成员下拉
    lootInitMemberSelect();
    document.getElementById('lootStatus').value = '待分配';
    document.getElementById('lootPriority').value = 'P2';
    document.getElementById('lootDate').value = formatDate(new Date());
    document.getElementById('lootNote').value = '';
    document.getElementById('lootDistributionMethod').value = 'custom';
    document.getElementById('lootSeason').value = '';
    document.getElementById('lootPlayerAction').value = 'none';
    document.getElementById('lootRollValue').value = '';
    // REQ-025：新建装备时自动带入公会分配规则说明（仅预填，不回写公会设置）
    const guildProfile = window.CloudSync.getCurrentGuild() || {};
    document.getElementById('lootRuleNote').value = guildProfile.loot_rule_text || '';
    document.getElementById('lootDecisionNote').value = '';
    document.getElementById('lootIsWishlist').checked = false;
  }

  // 回显成员信息及无人需求状态
  lootManualStatusChanged();
  
  // 更新心愿单匹配
  lootUpdateWishlistMatches();

  // 根据分配方式切换字段显示
  lootOnDistributionMethodChange();

  // 任务书 #65 WP3.2：套装快捷录入——每次打开复位普通模式
  tierSetReset('loot');

  openModal('lootModal');
}

// REQ-198: no-demand is a decision without an assignee, independent of the pickup source.
function lootManualStatusChanged(){
  const member=document.getElementById('lootAssignedTo');
  const noDemand=document.getElementById('lootStatus').value==='无人需求';
  if(noDemand)member.value='';
  if(member.options[0])member.options[0].textContent=noDemand?'无需指定获得者':'请选择成员';
  member.disabled=noDemand||!GuildRoles.can('allocate');
  lootUpdateMemberInfo();
}

// 编辑装备
function lootEdit(lootId) {
  const record=(appData.loots||[]).find(l=>l.id===lootId);
  if(record?.source_drop_id)return lootAllocationOpen(record.source_drop_id);
  lootShowModal(lootId);
}

// 保存装备
let lootSaving = false;
async function lootSave() {
  if (lootSaving) return;
  const name = document.getElementById('lootName').value.trim();
  if (!name) {
    showToast('请输入装备名称', 'error');
    return;
  }

  // 防重复提交
  const saveBtn = document.getElementById('lootSaveBtn');
  lootSaving = true;
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.dataset.originalText = saveBtn.textContent;
    saveBtn.textContent = '保存中...';
  }

  // REQ-095（任务书 #45 WP5）：分配人下拉 value = 成员 id（名单内）或自定义名（名单外，无 id）。
  // 是 id 则 character_id=id + assignedTo=该成员裸名（名字快照语义不变）；自定义名则 character_id=null。
  const assignedVal = document.getElementById('lootStatus').value==='无人需求'?'':document.getElementById('lootAssignedTo').value.trim();
  const assignedMemberRow = assignedVal
    ? (appData.members || []).find(m => m.id === assignedVal)
    : null;
  const lootCharacterId = assignedMemberRow ? assignedMemberRow.id : null;

  const lootData = {
    name: name,
    raid: document.getElementById('lootRaid').value,
    difficulty: document.getElementById('lootDifficulty').value,
    boss: lootGetBossValue(),
    category: document.getElementById('lootCategory').value,
    slot: document.getElementById('lootSlot').value,
    primaryStat: document.getElementById('lootPrimaryStat').value,
    secondaryStats: [...lootSelectedSecondaryStats],
    specialEffect: document.getElementById('lootSpecialEffect').value.trim(),
    assignedTo: assignedMemberRow ? assignedMemberRow.name : assignedVal,
    status: document.getElementById('lootStatus').value,
    priority: document.getElementById('lootPriority').value,
    date: document.getElementById('lootDate').value,
    note: document.getElementById('lootNote').value.trim(),
    distribution_method: document.getElementById('lootDistributionMethod').value || 'custom',
    season: document.getElementById('lootSeason').value.trim(),
    player_action: document.getElementById('lootPlayerAction').value || 'none',
    roll_value: document.getElementById('lootRollValue').value ? parseInt(document.getElementById('lootRollValue').value, 10) : null,
    rule_note: document.getElementById('lootRuleNote').value.trim(),
    decision_note: document.getElementById('lootDecisionNote').value.trim(),
    is_wishlist: document.getElementById('lootIsWishlist').checked
  };

  const isEdit = !!lootEditingId;
  const oldLoot = isEdit ? (appData.loots || []).find(l => l.id === lootEditingId) : null;

  // 严格 DB-first（Save DB -> Load DB -> Update State -> Render）
  try {
    const payload = { ...lootData, character_id: lootCharacterId, id: lootEditingId || undefined };
    await cloudCrud('loots', isEdit ? 'update' : 'add', payload, { renderFn: lootRender });

    // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
    if (window.WBTrack) WBTrack.event('loot_assign', { count: 1 });

    // 联动心愿单：将分配状态变化同步到数据库（REQ-095/WP5：携 character_id，联动按 id 优先匹配）
    await syncWishlistLinkages({ ...lootData, character_id: lootCharacterId }, oldLoot);

    closeModal('lootModal');
    showToast(isEdit ? '装备已更新' : '装备已添加', 'success');
  } catch (e) {
    console.error('[lootSave] 保存失败:', e);
    // 弹窗保持打开，便于用户重试
  } finally {
    lootSaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '确认'; }
  }
}

// 根据装备分配状态变化，同步更新心愿单获取状态到数据库
async function syncWishlistLinkages(newLoot, oldLoot, options = {}) {
  if (!window.CloudSync || !window.CloudSync.isCloudMode()) return;

  const wasAssigned = oldLoot && oldLoot.status === '已分配' && oldLoot.assignedTo;
  const isAssigned = newLoot.status === '已分配' && newLoot.assignedTo;
  let hasChanges = false;

  // REQ-095（任务书 #45 WP5）：心愿行匹配——有 character_id 按 id 匹配 memberId（同名零碰撞）；
  // 无 id 的存量/自定义名行保留按名回退
  const wishMemberMatch = (w, loot) =>
    loot.character_id ? w.memberId === loot.character_id : w.memberName === loot.assignedTo;

  try {
    // 1. 从已分配变为非已分配：取消对应心愿单的已获取标记
    // REQ-193: correcting the recipient/item must also release the previous wishlist match.
    // Another saved allocation of the same item to that member still proves ownership.
    const changedAssignment=wasAssigned&&isAssigned&&(oldLoot.name!==newLoot.name||
      (oldLoot.character_id||oldLoot.assignedTo)!==(newLoot.character_id||newLoot.assignedTo));
    const oldStillOwned=wasAssigned&&(appData.loots||[]).some(l=>l.status==='已分配'&&
      l.name.toLowerCase()===oldLoot.name.toLowerCase()&&
      (oldLoot.character_id?l.character_id===oldLoot.character_id:l.assignedTo===oldLoot.assignedTo));
    if (wasAssigned && (!isAssigned||changedAssignment) && !oldStillOwned) {
      await window.CloudSync.reloadData('wishlists');
      const toUnmark = (appData.wishlist || []).filter(w =>
        w.obtained &&
        w.itemName.toLowerCase() === oldLoot.name.toLowerCase() &&
        wishMemberMatch(w, oldLoot)
      );
      for (const w of toUnmark) {
        await cloudCrud('wishlists', 'update', {
          ...w,
          obtained: false,
          obtainedDate: '',
          updatedAt: Date.now()
        }, { renderFn: () => {} });
      }
      if (toUnmark.length > 0) {
        hasChanges = true;
        showToast(`已取消 ${toUnmark.length} 条心愿单的已获取标记`, 'info');
      }
    }

    // 2. 变为已分配：标记对应心愿单为已获取
    if (isAssigned) {
      await window.CloudSync.reloadData('wishlists');
      const obtainInfo = `${newLoot.date || formatDate(new Date())}，${newLoot.difficulty ? newLoot.difficulty + '难度 ' : ''}${newLoot.raid ? newLoot.raid + ' ' : ''}${newLoot.boss ? newLoot.boss + ' ' : ''}获得该装备`;
      const toMark = (appData.wishlist || []).filter(w =>
        !w.obtained &&
        w.itemName.toLowerCase() === newLoot.name.toLowerCase() &&
        wishMemberMatch(w, newLoot)
      );
      for (const w of toMark) {
        const note = w.note ? w.note + '\n' + obtainInfo : obtainInfo;
        await cloudCrud('wishlists', 'update', {
          ...w,
          obtained: true,
          obtainedDate: newLoot.date || formatDate(new Date()),
          note: note,
          updatedAt: Date.now()
        }, { renderFn: () => {} });
      }
      if (toMark.length > 0) {
        hasChanges = true;
        showToast(`已自动标记 ${toMark.length} 条心愿单为已获取`, 'success');
      }

      // REQ-007：勾选"心愿单装备"且该成员心愿单中无此装备记录 → 自动创建并直接标记已获取
      // （优先级取默认值 P2，来源备注"装备分配联动"；规范 1.2.2：写入后统一 reload）
      if (newLoot.is_wishlist) {
        const existsAny = (appData.wishlist || []).some(w =>
          w.itemName.toLowerCase() === newLoot.name.toLowerCase() &&
          wishMemberMatch(w, newLoot)
        );
        if (!existsAny) {
          // REQ-095（WP5）：有 character_id 按 id 定位成员，无 id（自定义名）按名回退
          const member = newLoot.character_id
            ? appData.members.find(m => m.id === newLoot.character_id)
            : appData.members.find(m => m.name === newLoot.assignedTo);
          if (member) {
            await cloudCrud('wishlists', 'add', {
              id: genId(),
              memberId: member.id,
              memberName: member.name,
              itemName: newLoot.name,
              raid: newLoot.raid || '',
              boss: newLoot.boss || '',
              category: newLoot.category || '',
              slot: newLoot.slot || '',
              priority: 'P2',
              spec: 'main',
              specName: member.main_spec || member.spec || '',
              obtained: true,
              obtainedDate: newLoot.date || formatDate(new Date()),
              note: '装备分配联动',
              createdAt: Date.now(),
              updatedAt: Date.now()
            }, { renderFn: () => {} });
            hasChanges = true;
            showToast('已自动创建心愿单记录并标记已获取', 'success');
          } else {
            console.warn('REQ-007 联动跳过：未找到成员', newLoot.assignedTo);
          }
        }
      }
    }

    // 统一刷新
    if (hasChanges) {
      await window.CloudSync.reloadData('wishlists');
      saveData();
      if (typeof wishlistRender === 'function') wishlistRender();
    }
  } catch (e) {
    // 任务书 #47 WP2-#5：联动失败禁止静默（规范 §4.5）——主对象（装备）确已保存，
    // 联动可能半同步（部分心愿行已更新、收尾 reload 被跳过）；warning 级明示 + 尝试兜底刷新心愿缓存
    console.error('心愿单联动同步失败:', e);
    showToast('装备已保存，但心愿单联动同步失败——请核对心愿单「已获取」状态', 'warning');
    try {
      await window.CloudSync.reloadData('wishlists');
      saveData();
      if (typeof wishlistRender === 'function') wishlistRender();
    } catch (e2) { console.error('联动失败后 reload 失败:', e2); }
    if(options.throwOnError)throw e;
  }
}

// 删除装备
async function lootDelete(lootId) {
  if (!confirm('确定要删除这条装备记录吗？')) return;

  const loot = appData.loots ? appData.loots.find(l => l.id === lootId) : null;
  if (!loot) return;

  // 严格 DB-first
  try {
    await cloudCrud('loots', 'delete', { id: loot.id }, { renderFn: lootRender });

    // 联动：删除已分配装备后，取消对应心愿单已获取标记
    if (loot.status === '已分配' && loot.assignedTo) {
      await syncWishlistLinkages({ status: '', assignedTo: '' }, loot);
    }

    showToast('装备已删除', 'success');
  } catch (e) {
    // 错误已在 cloudCrud 中提示
  }
}



// ==================== 心愿单模块 ====================

let wishlistEditingId = null;

// 心愿单状态标签映射
const wishlistStatusBadgeMap = {
  'pending': 'badge-wish-pending',
  'obtained': 'badge-wish-obtained'
};

// 专精类型标签映射
const wishlistSpecBadgeMap = {
  'main': 'badge-spec-main',
  'off': 'badge-spec-off',
  'both': 'badge-spec-both'
};

// 专精类型显示文本
const wishlistSpecTextMap = {
  'main': '主专精',
  'off': '副专精',
  'both': '双修'
};

// 根据大类更新部位下拉选项
function wishlistUpdateSlotOptions(selectedSlot = '') {
  const category = document.getElementById('wishlistCategory').value;
  const slots = lootSlotMap[category] || [];
  const select = document.getElementById('wishlistSlot');
  select.innerHTML = slots.map(s => `<option value="${s}" ${s === selectedSlot ? 'selected' : ''}>${s}</option>`).join('');
}

// 大类变化时更新部位
function wishlistOnCategoryChange() {
  wishlistUpdateSlotOptions();
}

// 团本变化时更新BOSS下拉
function wishlistOnRaidChange() {
  const raid = document.getElementById('wishlistRaid').value;
  const bossSelect = document.getElementById('wishlistBoss');
  const bossText = document.getElementById('wishlistBossText');

  if (raid === '其他' || raid === '__custom__') {
    // 自定义团本，显示文本输入
    bossSelect.style.display = 'none';
    bossText.style.display = 'block';
  } else {
    // 预设团本，显示下拉
    bossSelect.style.display = 'block';
    bossText.style.display = 'none';

    const bosses = getGameBossNames(raid); // 任务书 #14：BOSS 清单读主数据
    if (bosses.length > 0) {
      bossSelect.innerHTML = '<option value="">请选择BOSS</option>' +
        bosses.map(b => `<option value="${b}">${b}</option>`).join('');
    } else {
      bossSelect.innerHTML = '<option value="">暂无BOSS数据</option>';
    }
  }
  tierBossRearm('wishlist'); // WP1.2：套装模式下重建后保持首领锁定+清空
}

// 切换已获取日期显示
function wishlistToggleObtainedDate() {
  const obtained = document.getElementById('wishlistObtained').checked;
  const dateGroup = document.getElementById('wishlistObtainedDateGroup');
  if (obtained) {
    dateGroup.style.display = 'block';
    if (!document.getElementById('wishlistObtainedDate').value) {
      document.getElementById('wishlistObtainedDate').value = formatDate(new Date());
    }
  } else {
    dateGroup.style.display = 'none';
  }
}

// 渲染心愿单列表
function wishlistRender() {
  const tbody = document.getElementById('wishlistTableBody');
  if (!tbody) return;

  // 更新成员筛选下拉
  const memberFilter = document.getElementById('wishlistMemberFilter');
  if (memberFilter && memberFilter.options.length <= 1) {
    const currentVal = memberFilter.value;
    memberFilter.innerHTML = '<option value="">全部成员</option>' +
      appData.members.map(m => `<option value="${m.id}">${memberDisplayName(m)}</option>`).join('');
    memberFilter.value = currentVal;
  }

  let wishlist = [...(appData.wishlist || [])];

  // 搜索过滤
  const searchKw = (document.getElementById('wishlistSearch')?.value || '').toLowerCase();
  if (searchKw) {
    wishlist = wishlist.filter(w => w.itemName.toLowerCase().includes(searchKw));
  }

  // 成员筛选
  const memberFilterVal = document.getElementById('wishlistMemberFilter')?.value || '';
  if (memberFilterVal) {
    wishlist = wishlist.filter(w => w.memberId === memberFilterVal);
  }

  // 优先级筛选
  const priorityFilter = document.getElementById('wishlistPriorityFilter')?.value || '';
  if (priorityFilter) {
    wishlist = wishlist.filter(w => w.priority === priorityFilter);
  }

  // 大类筛选
  const catFilter = document.getElementById('wishlistCategoryFilter')?.value || '';
  if (catFilter) {
    wishlist = wishlist.filter(w => w.category === catFilter);
  }

  // 状态筛选
  const statusFilter = document.getElementById('wishlistStatusFilter')?.value || '';
  if (statusFilter) {
    if (statusFilter === 'pending') {
      wishlist = wishlist.filter(w => !w.obtained);
    } else if (statusFilter === 'obtained') {
      wishlist = wishlist.filter(w => w.obtained);
    }
  }

  // 专精筛选
  const specFilter = document.getElementById('wishlistSpecFilter')?.value || '';
  if (specFilter) {
    if (specFilter === 'main') {
      wishlist = wishlist.filter(w => w.spec === 'main' || w.spec === 'both');
    } else if (specFilter === 'off') {
      wishlist = wishlist.filter(w => w.spec === 'off' || w.spec === 'both');
    }
  }

  if (wishlist.length === 0) {
    // 任务书 #59 WP4 空态填充：文案承诺的「添加心愿」落成真实入口钮（viewer 由 edit-only 门控隐藏）
    tbody.innerHTML = `
      <tr>
        <td colspan="10">
          <div class="empty-state">
            <div class="empty-icon">🎯</div>
            <div class="empty-text">暂无心愿记录，点击「添加心愿」开始记录</div>
            <button class="btn btn-primary edit-only" onclick="wishlistShowModal()">+ 添加心愿</button>
          </div>
        </td>
      </tr>
    `;
    wishlistUpdateBatchToolbar();
    return;
  }

  // 按优先级排序（P0 > P1 > P2），再按是否获取排序
  const priorityOrder = { 'P0': 0, 'P1': 1, 'P2': 2 };
  wishlist.sort((a, b) => {
    if (a.obtained !== b.obtained) return a.obtained ? 1 : -1; // 未获取的在前
    const pa = priorityOrder[a.priority] ?? 99;
    const pb = priorityOrder[b.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    return b.createdAt - a.createdAt;
  });

  tbody.innerHTML = wishlist.map(w => {
    const statusBadge = w.obtained ? 'badge-wish-obtained' : 'badge-wish-pending';
    const statusText = w.obtained ? '已获取' : '未获取';
    const priorityBadge = lootPriorityBadgeMap[w.priority] || '';
    const specBadge = wishlistSpecBadgeMap[w.spec] || '';
    const specText = wishlistSpecTextMap[w.spec] || w.spec;
    const member = appData.members.find(m => m.id === w.memberId);
    const memberName = member ? member.name : w.memberName;

    return `
      <tr>
        <td><input type="checkbox" class="wishlist-row-checkbox" value="${w.id}" onchange="wishlistOnRowCheckboxChange()" ${wishlistSelectedIds.has(w.id) ? 'checked' : ''}></td>
        <td><span class="wishlist-item-name">${itemIconImgHtml(w.itemName, w.raid, w.boss)}${w.itemName}</span></td>
        <td><span class="wishlist-raid-tag">${w.raid || '-'}</span></td>
        <td>${w.boss || '-'}</td>
        <td>${w.slot || '-'}</td>
        <td>${memberChipHtml(member, memberName)}${claimerLabelHtml(member)}</td>
        <td class="center"><span class="badge ${priorityBadge}">${w.priority || 'P2'}</span></td>
        <td><span class="badge ${specBadge}">${specText}</span>${w.specName ? ` ${specChipHtml(member ? member.class : '', w.specName)}` : ''}</td>
        <td class="center">
          <span class="badge ${statusBadge}">${statusText}</span>
          ${w.obtained && w.obtainedDate ? `<div style="font-size:10px;color:var(--text-muted);margin-top:2px">${w.obtainedDate}</div>` : ''}
        </td>
        <td class="center">
          <div class="action-btns">
            <button class="icon-btn" onclick="wishlistCopyTo('${w.id}')" title="复制给其他人">📋</button>
            <button class="icon-btn" onclick="wishlistToggleObtained('${w.id}')" title="${w.obtained ? '标记未获取' : '标记已获取'}">
              ${w.obtained ? '↩️' : '✅'}
            </button>
            <button class="icon-btn" onclick="wishlistEdit('${w.id}')" title="编辑">✏️</button>
            <button class="icon-btn danger" onclick="wishlistDelete('${w.id}')" title="删除">🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  wishlistUpdateBatchToolbar();
}

// ==================== 心愿单批量操作 ====================
let wishlistSelectedIds = new Set();

function wishlistToggleSelectAll(checked) {
  const boxes = document.querySelectorAll('.wishlist-row-checkbox');
  boxes.forEach(cb => {
    cb.checked = checked;
    if (checked) wishlistSelectedIds.add(cb.value);
    else wishlistSelectedIds.delete(cb.value);
  });
  wishlistUpdateBatchToolbar();
}

function wishlistOnRowCheckboxChange() {
  const boxes = document.querySelectorAll('.wishlist-row-checkbox');
  boxes.forEach(cb => {
    if (cb.checked) wishlistSelectedIds.add(cb.value);
    else wishlistSelectedIds.delete(cb.value);
  });
  const allBoxes = document.querySelectorAll('.wishlist-row-checkbox');
  const selectAllEl = document.getElementById('wishlistSelectAll');
  if (selectAllEl) {
    selectAllEl.checked = allBoxes.length > 0 && Array.from(allBoxes).every(cb => cb.checked);
  }
  wishlistUpdateBatchToolbar();
}

function wishlistClearSelection() {
  wishlistSelectedIds.clear();
  const boxes = document.querySelectorAll('.wishlist-row-checkbox');
  boxes.forEach(cb => cb.checked = false);
  const selectAllEl = document.getElementById('wishlistSelectAll');
  if (selectAllEl) selectAllEl.checked = false;
  wishlistUpdateBatchToolbar();
}

function wishlistUpdateBatchToolbar() {
  const toolbar = document.getElementById('wishlistBatchToolbar');
  const countEl = document.getElementById('wishlistBatchCount');
  const n = wishlistSelectedIds.size;
  if (toolbar) toolbar.style.display = n > 0 ? 'flex' : 'none';
  if (countEl) countEl.textContent = `已选择 ${n} 条`;
}

async function wishlistBatchDelete() {
  const ids = Array.from(wishlistSelectedIds);
  if (ids.length === 0) {
    showToast('未选择任何记录', 'warning');
    return;
  }
  if (!confirm(`确定要删除选中的 ${ids.length} 条心愿记录吗？此操作不可恢复。`)) return;

  let successCount = 0;
  let failCount = 0;

  for (const wishId of ids) {
    const wish = (appData.wishlist || []).find(w => w.id === wishId);
    if (!wish) continue;
    try {
      await cloudCrud('wishlists', 'delete', { id: wishId }, { renderFn: () => {} });
      successCount++;
    } catch (e) {
      console.error('批量删除失败:', wishId, e);
      failCount++;
    }
  }

  await window.CloudSync.reloadData('wishlists');
  saveData();
  wishlistSelectedIds.clear();
  wishlistRender();

  if (failCount > 0) {
    showToast(`删除完成：成功 ${successCount} 条，失败 ${failCount} 条`, 'warning');
  } else {
    showToast(`已删除 ${successCount} 条心愿记录`, 'success');
  }
}

// 显示添加/编辑心愿弹窗
async function wishlistShowModal(wishId = null, presetData = null) {
  // 任务书 #66（1.2）：渲染前等待主数据就绪（同 lootShowModal 口径）
  if (window.MasterData && !MasterData.isLoaded()) await MasterData.init();
  wishlistEditingId = wishId;
  const isEdit = !!wishId;

  // 填充成员下拉（编辑模式用）
  const memberSelect = document.getElementById('wishlistMember');
  memberSelect.innerHTML = '<option value="">请选择成员</option>' +
    appData.members.map(m => `<option value="${m.id}">${memberDisplayName(m)} (${m.class})</option>`).join('');

  // 渲染成员多选列表（添加模式用）
  wishlistRenderMemberCheckboxes();

  // 切换成员选择方式
  document.getElementById('wishlistMemberMulti').style.display = isEdit ? 'none' : 'block';
  memberSelect.style.display = isEdit ? 'block' : 'none';

  // 填充团本下拉（任务书 #64-补丁②：按赛季 optgroup 分组，主数据清单 + 其他）
  const raidSelect = document.getElementById('wishlistRaid');
  raidSelect.innerHTML = buildRaidSeasonOptions('', true);

  if (isEdit) {
    document.getElementById('wishlistModalTitle').textContent = '编辑心愿';
    const wish = (appData.wishlist || []).find(w => w.id === wishId);
    if (wish) {
      document.getElementById('wishlistMember').value = wish.memberId || '';
      document.getElementById('wishlistItemName').value = wish.itemName || '';

      // 设置团本
      const raidVal = wish.raid || getDefaultRaidName();
      if (getGameRaidNames().includes(raidVal)) {
        raidSelect.value = raidVal;
      } else {
        raidSelect.value = '其他';
      }
      // 触发BOSS下拉更新
      wishlistOnRaidChange();

      // 设置BOSS值
      if (getGameRaidNames().includes(raidVal)) {
        document.getElementById('wishlistBoss').value = wish.boss || '';
      } else {
        document.getElementById('wishlistBossText').value = wish.boss || '';
      }

      document.getElementById('wishlistCategory').value = wish.category || '武器';
      wishlistUpdateSlotOptions(wish.slot || '');
      document.getElementById('wishlistPriority').value = wish.priority || 'P2';
      document.getElementById('wishlistSpec').value = wish.spec || 'main';
      document.getElementById('wishlistObtained').checked = wish.obtained || false;
      document.getElementById('wishlistObtainedDate').value = wish.obtainedDate || '';
      wishlistToggleObtainedDate();
      document.getElementById('wishlistNote').value = wish.note || '';
    }
  } else {
    document.getElementById('wishlistModalTitle').textContent = presetData ? '复制心愿' : '添加心愿';
    // 添加模式：清空成员选择
    wishlistSelectAllMembers(false);
    
    // 如果有预设数据（复制场景），填进去
    if (presetData) {
      document.getElementById('wishlistItemName').value = presetData.itemName || '';
      
      const raidVal = presetData.raid || getDefaultRaidName();
      if (getGameRaidNames().includes(raidVal)) {
        raidSelect.value = raidVal;
      } else {
        raidSelect.value = '其他';
      }
      wishlistOnRaidChange();
      
      if (getGameRaidNames().includes(raidVal)) {
        document.getElementById('wishlistBoss').value = presetData.boss || '';
      } else {
        document.getElementById('wishlistBossText').value = presetData.boss || '';
      }
      
      document.getElementById('wishlistCategory').value = presetData.category || '武器';
      wishlistUpdateSlotOptions(presetData.slot || '');
      document.getElementById('wishlistPriority').value = presetData.priority || 'P2';
      document.getElementById('wishlistSpec').value = presetData.spec || 'main';
      document.getElementById('wishlistObtained').checked = false;
      document.getElementById('wishlistObtainedDate').value = '';
      wishlistToggleObtainedDate();
      document.getElementById('wishlistNote').value = '';
    } else {
      document.getElementById('wishlistItemName').value = '';
      // 默认选当前赛季首个团本（任务书 #64-补丁②）
      const firstRaid = getDefaultRaidName();
      raidSelect.value = firstRaid;
      wishlistOnRaidChange();
      document.getElementById('wishlistCategory').value = '武器';
      wishlistUpdateSlotOptions();
      document.getElementById('wishlistPriority').value = 'P2';
      document.getElementById('wishlistSpec').value = 'main';
      document.getElementById('wishlistObtained').checked = false;
      document.getElementById('wishlistObtainedDate').value = '';
      wishlistToggleObtainedDate();
      document.getElementById('wishlistNote').value = '';
    }
  }

  // 任务书 #65 WP3.2：套装快捷录入——每次打开复位普通模式
  tierSetReset('wishlist');

  openModal('wishlistModal');
}

// 渲染成员多选checkbox列表
function wishlistRenderMemberCheckboxes() {
  const container = document.getElementById('wishlistMemberCheckboxes');
  if (!container) return;
  
  const classColors = {
    '战士': '#C79C6E', '法师': '#69CCF0', '牧师': '#FFFFFF',
    '盗贼': '#FFF569', '猎人': '#ABD473', '圣骑士': '#F58CBA',
    '萨满': '#0070DE', '德鲁伊': '#FF7D0A', '术士': '#9482C9',
    '武僧': '#00FF96', '恶魔猎手': '#A330C9', '死亡骑士': '#C41E3A',
    '唤魔师': '#33937F'
  };
  
  container.innerHTML = appData.members.map(m => {
    const cls = classMap[m.class] || '';
    const roles = (m.role || []).join(',');
    const mainSpec = m.main_spec || '';
    const offSpecs = m.off_specs || (m.off_spec ? [m.off_spec] : []);
    const memberRoles = m.role || [];
    const classColor = classColors[m.class] || 'var(--text-primary)';
    
    // 职责标签
    const roleTags = memberRoles.map(r => {
      const type = roleTypeMap[r] || 'dps';
      return `<span class="wm-role-tag ${type}">${r}</span>`;
    }).join('');
    
    // 副专精文本
    const offSpecHtml = offSpecs.length > 0 
      ? `<div class="wm-offspec">副专精：${offSpecs.join('、')}</div>` 
      : '';
    
    return `
      <label class="wishlist-member-checkbox" data-name="${m.name.toLowerCase()}" data-roles="${roles}" 
             style="--class-color: ${classColor}" 
             title="${memberDisplayName(m)} · ${m.class}${mainSpec ? ' · ' + mainSpec : ''}${offSpecs.length ? ' · 副：' + offSpecs.join('、') : ''}">
        <input type="checkbox" value="${m.id}" onchange="wishlistUpdateMemberCount()">
        <div class="wm-content">
          <div class="wm-name ${cls ? 'class-' + cls : ''}">${memberDisplayName(m)}</div>
          <div class="wm-spec">
            ${roleTags}
            <span>${mainSpec || m.class}</span>
          </div>
          ${offSpecHtml}
        </div>
      </label>
    `;
  }).join('');
  
  wishlistUpdateMemberCount();
}

// 搜索筛选成员
function wishlistFilterMembers() {
  const keyword = document.getElementById('wishlistMemberSearch').value.toLowerCase().trim();
  const items = document.querySelectorAll('#wishlistMemberCheckboxes .wishlist-member-checkbox');
  items.forEach(item => {
    const name = item.dataset.name || '';
    item.style.display = (!keyword || name.includes(keyword)) ? '' : 'none';
  });
}

// 按职责快速选择
function wishlistSelectByRole(role) {
  // 先找出该职责的所有成员ID（转字符串统一类型）
  const memberIds = appData.members
    .filter(m => m.role && m.role.includes(role))
    .map(m => String(m.id));
  
  const checkboxes = document.querySelectorAll('#wishlistMemberCheckboxes input[type="checkbox"]');
  checkboxes.forEach(cb => {
    // 只勾选可见的
    const item = cb.closest('.wishlist-member-checkbox');
    if (item && item.style.display === 'none') return;
    if (memberIds.includes(cb.value)) {
      cb.checked = true;
    }
  });
  wishlistUpdateMemberCount();
}

// 全选/清空成员
function wishlistSelectAllMembers(selectAll) {
  const items = document.querySelectorAll('#wishlistMemberCheckboxes .wishlist-member-checkbox');
  items.forEach(item => {
    if (item.style.display === 'none') return;
    const checkbox = item.querySelector('input[type="checkbox"]');
    checkbox.checked = selectAll;
  });
  wishlistUpdateMemberCount();
}

// 更新已选成员计数
function wishlistUpdateMemberCount() {
  const items = document.querySelectorAll('#wishlistMemberCheckboxes .wishlist-member-checkbox');
  let count = 0;
  items.forEach(item => {
    if (item.style.display === 'none') return;
    const checkbox = item.querySelector('input[type="checkbox"]');
    if (checkbox.checked) count++;
  });
  const countEl = document.getElementById('wishlistMemberCount');
  if (countEl) countEl.textContent = `已选 ${count} 人`;
}

// 编辑心愿
function wishlistEdit(wishId) {
  wishlistShowModal(wishId);
}

// 复制心愿给其他人
function wishlistCopyTo(wishId) {
  const wish = (appData.wishlist || []).find(w => w.id === wishId);
  if (!wish) return;
  
  // 打开添加弹窗，预填装备信息
  const presetData = {
    itemName: wish.itemName,
    raid: wish.raid,
    boss: wish.boss,
    category: wish.category,
    slot: wish.slot,
    priority: wish.priority,
    spec: wish.spec
  };
  
  wishlistShowModal(null, presetData);
}

// 保存心愿
let wishlistSaving = false;
async function wishlistSave() {
  if (wishlistSaving) return;
  const itemName = document.getElementById('wishlistItemName').value.trim();
  const isEdit = !!wishlistEditingId;

  if (!itemName) {
    showToast('请输入装备名称', 'error');
    return;
  }

  // 防重复提交：按钮进入 loading 状态
  const saveBtn = document.getElementById('wishlistSaveBtn');
  wishlistSaving = true;
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.dataset.originalText = saveBtn.textContent;
    saveBtn.textContent = '保存中...';
  }

  // 获取BOSS值（根据团本类型决定从下拉还是文本框取值）
  const raid = document.getElementById('wishlistRaid').value;
  let boss = '';
  if (raid === '其他') {
    boss = document.getElementById('wishlistBossText').value.trim();
  } else {
    boss = document.getElementById('wishlistBoss').value;
  }

  const obtained = document.getElementById('wishlistObtained').checked;
  const category = document.getElementById('wishlistCategory').value;
  const slot = document.getElementById('wishlistSlot').value;
  const priority = document.getElementById('wishlistPriority').value;
  const spec = document.getElementById('wishlistSpec').value;
  const note = document.getElementById('wishlistNote').value.trim();
  const obtainedDate = obtained ? document.getElementById('wishlistObtainedDate').value : '';

  // 计算specName的工具函数
  function calcSpecName(member, specType) {
    if (!member) return '';
    const mainSpec = member.main_spec || member.spec || '';
    const offSpecs = member.off_specs || (member.off_spec ? [member.off_spec] : []);
    const offSpecText = offSpecs.join('、');
    if (specType === 'main') return mainSpec;
    if (specType === 'off') return offSpecText;
    if (specType === 'both') return mainSpec && offSpecText ? `${mainSpec}/${offSpecText}` : mainSpec || offSpecText;
    return '';
  }

  // 严格 DB-first
  try {
    if (isEdit) {
      const memberId = document.getElementById('wishlistMember').value;
      if (!memberId) {
        showToast('请选择成员', 'error');
        return;
      }
      const member = appData.members.find(m => m.id === memberId);
      const targetWish = (appData.wishlist || []).find(w => w.id === wishlistEditingId);
      const wishData = {
        id: targetWish ? targetWish.id : undefined,
        memberId, memberName: member ? member.name : '', itemName, raid, boss, category, slot,
        priority, spec, specName: calcSpecName(member, spec), obtained, obtainedDate, note,
        updatedAt: Date.now()
      };
      await cloudCrud('wishlists', 'update', wishData, { renderFn: wishlistRender });
      closeModal('wishlistModal');
      showToast('心愿已更新', 'success');
    } else {
      const checkedBoxes = document.querySelectorAll('#wishlistMemberCheckboxes input[type="checkbox"]:checked');
      const selectedMemberIds = Array.from(checkedBoxes).map(cb => cb.value);
      if (selectedMemberIds.length === 0) {
        showToast('请至少选择一个成员', 'error');
        return;
      }

      const pendingWishes = [];
      let skipCount = 0;
      selectedMemberIds.forEach(memberId => {
        const member = appData.members.find(m => m.id === memberId);
        if (!member) return;
        const exists = (appData.wishlist || []).some(w =>
          !w.obtained && w.memberId === memberId && w.itemName.toLowerCase() === itemName.toLowerCase()
        );
        if (exists) {
          skipCount++;
          return;
        }
        pendingWishes.push({
          id: genId(), memberId, memberName: member.name, itemName, raid, boss, category, slot,
          priority, spec, specName: calcSpecName(member, spec), obtained, obtainedDate, note,
          createdAt: Date.now(), updatedAt: Date.now()
        });
      });

      if (pendingWishes.length === 0) {
        showToast(skipCount > 0 ? '全部重复，已跳过' : '未选择有效成员', 'warning');
        return;
      }

      // 批量写入 DB，成功后统一 reload
      for (const item of pendingWishes) {
        await cloudCrud('wishlists', 'add', item, { renderFn: () => {} });
      }
      await window.CloudSync.reloadData('wishlists');
      saveData();
      wishlistRender();
      closeModal('wishlistModal');
      // 任务书 #56：REQ-141 WP3 埋点（事件名见 docs/开发规范.md 埋点纪律章）
      // ——批量添加属一次用户动作埋一次（纪律 3）；登记表 props={} 无数量键，按表不附（纪律 4 省略精神）
      if (window.WBTrack) WBTrack.event('wishlist_add');
      const msg = skipCount > 0
        ? `已添加 ${pendingWishes.length} 条心愿，跳过 ${skipCount} 条重复`
        : `已为 ${pendingWishes.length} 人添加心愿`;
      showToast(msg, 'success');
    }
  } catch (e) {
    // 错误已在 cloudCrud / saveCloudData 中提示
  } finally {
    wishlistSaving = false;
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveBtn.dataset.originalText || '确定'; }
  }
}

// 删除心愿
async function wishlistDelete(wishId) {
  if (!confirm('确定要删除这条心愿记录吗？')) return;

  const wish = appData.wishlist ? appData.wishlist.find(w => w.id === wishId) : null;
  if (!wish) return;

  // 严格 DB-first
  try {
    await cloudCrud('wishlists', 'delete', { id: wish.id }, { renderFn: wishlistRender });
    showToast('心愿已删除', 'success');
  } catch (e) {
    // 错误已在 cloudCrud 中提示
  }
}

// 切换已获取状态
async function wishlistToggleObtained(wishId) {
  const wish = (appData.wishlist || []).find(w => w.id === wishId);
  if (!wish) return;

  const newObtained = !wish.obtained;
  const newObtainedDate = newObtained ? formatDate(new Date()) : '';

  // 严格 DB-first
  try {
    await cloudCrud('wishlists', 'update', {
      ...wish,
      obtained: newObtained,
      obtainedDate: newObtainedDate,
      updatedAt: Date.now()
    }, { renderFn: wishlistRender });
    showToast(newObtained ? '已标记为已获取 🎉' : '已标记为未获取', newObtained ? 'success' : 'info');
  } catch (e) {
    // 错误已在 cloudCrud 中提示
  }
}


// 装备分配弹窗中更新心愿单匹配
function lootUpdateWishlistMatches() {
  const itemName = document.getElementById('lootName')?.value.trim() || '';
  const matchSection = document.getElementById('lootWishlistMatches');
  const matchList = document.getElementById('lootWishlistMatchList');

  if (!itemName || !matchSection || !matchList) {
    if (matchSection) matchSection.style.display = 'none';
    return;
  }

  // 查找未获取的匹配心愿单
  const matches = (appData.wishlist || [])
    .filter(w => !w.obtained && w.itemName.toLowerCase().includes(itemName.toLowerCase()))
    .sort((a, b) => {
      const priorityOrder = { 'P0': 0, 'P1': 1, 'P2': 2 };
      return (priorityOrder[a.priority] ?? 99) - (priorityOrder[b.priority] ?? 99);
    });

  if (matches.length === 0) {
    matchSection.style.display = 'none';
    return;
  }

  matchSection.style.display = 'block';
  matchList.innerHTML = matches.map(w => {
    const specText = wishlistSpecTextMap[w.spec] || w.spec;
    const member = appData.members.find(m => m.id === w.memberId);
    // REQ-095（WP5）：点击按成员 id 填充下拉（同名零碰撞）；成员已删（伪行）回退按名填自定义项
    const memberName = member ? memberDisplayName(member) : w.memberName;
    return `
      <span class="wish-match-member" onclick="lootFillAssignedTo('${member ? member.id : w.memberName}')">
        <span class="match-priority">${w.priority}</span>
        <span>${memberName}</span>
        <span style="font-size:10px;opacity:0.7">(${specText})</span>
      </span>
    `;
  }).join('');
}

// 自动填充分配给谁（REQ-095/WP5：入参为成员 id 或名单外自定义名——下拉 option value 已 id 化，
// id 直接命中既有选项；自定义名按旧逻辑追加「（自定义）」兜底项，随后走既有 change 逻辑）
function lootFillAssignedTo(idOrName) {
  const select = document.getElementById('lootAssignedTo');
  if (select) {
    // 检查下拉中是否有这个选项
    const optionExists = Array.from(select.options).some(o => o.value === idOrName);
    if (!optionExists) {
      // 没有则添加
      const opt = document.createElement('option');
      opt.value = idOrName;
      opt.textContent = idOrName + ' · （自定义）';
      select.appendChild(opt);
    }
    select.value = idOrName;
    lootUpdateMemberInfo();
  }
  lootUpdateWishlistMatches();
}


// ==================== 初始化 ====================
// ==================== 更新日志 ====================
const changelogData = [
  {id:'bug218-short-visit',version:'v3.22.26',date:'2027-01-03',type:'fix',typeLabel:'修复BUG',title:'减少弱网下短暂浏览的漏记',summary:'七天访问观察可以随网页读取观察时间。首页内容在前台显示后，即使只看一眼就离开，也能更及时地记入「仅打开」。',details:[]},
  {id:'req260-decor-icons',version:'v3.22.25',date:'2027-01-02',type:'improve',typeLabel:'功能优化',title:'家具配方显示材料图标和品质',summary:'直接材料、基础原料和加工明细都能按图标和颜色辨认。鼠标移到材料上可查看品质名称。',details:[]},
  {id:'req216-window',version:'v3.22.24',date:'2027-01-02',type:'feature',typeLabel:'新增功能',title:'访问统计增加七天对照',summary:'网站管理可区分有操作、仅停留和仅打开的访问，同时查看只浏览首页的访客。原统计保留。',details:[]},
  {id:'bug214-nav-targets',version:'v3.22.24',date:'2027-01-02',type:'fix',typeLabel:'修复BUG',title:'修正导航点击排行',summary:'访问统计按实际点击的一级、二级导航目标归类，无法确认目标的历史点击单独列出。',details:[]},
  {id:'req260-decor-recipes',version:'v3.22.23',date:'2027-01-02',type:'feature',typeLabel:'新增功能',title:'家宅图鉴可按制造专业查用料',summary:'在更多筛选里选择制造专业。打开可制作的家具，查看制作一次的直接材料，展开基础原料即可看到合并用量和加工步骤。无法确定产量的材料会保留成品并注明原因。',details:[]},
  {id:'req231-jan27',version:'v3.22.23',date:'2027-01-02',type:'improve',typeLabel:'功能优化',title:'1 月商栈可查看商品和外观',summary:'收录 28 件商品和旅行者日志奖励雷霆原始剑龙。已核对客户端标价，国服供应以游戏内为准。',details:[]},
  {id:'bug216-home-calendar',version:'v3.22.23',date:'2027-01-02',type:'fix',typeLabel:'修复BUG',title:'首页两块横幅上下对齐',summary:'并排显示时保留原有宽度比例，倒计时与内框留出间距，活动日历与右侧标志不再重叠。',details:[]},
  {id:'bug215-loot-preview',version:'v3.22.21',date:'2027-01-02',type:'fix',typeLabel:'修复BUG',title:'修复副本掉落中部分护甲无法预览的问题',summary:'从副本掉落查看外观时，侵蚀巨怪罩帽、具象恐惧护胸等 4 件护甲的不同难度配色可正常加载。',details:[]},
  {id:'req259-preview-look',version:'v3.22.20',date:'2027-01-02',type:'improve',typeLabel:'功能优化',title:'幻化图鉴优先加载正在看的装备',summary:'弱网下先显示可见的外观图，模型和特效一起加载。切换护甲时可复用已加载的角色体型。首页和图鉴的部分脚本也缩小了下载体积。',details:[]},
  {id:'req259-gallery-skin',version:'v3.22.19',date:'2027-01-02',type:'improve',typeLabel:'功能优化',title:'幻化图鉴更快显示装备预览',summary:'打开护甲外观时，优先加载这件装备和角色所需的动作数据。切换体型和完整动作仍可进入试衣间查看。',details:[]},
  {id:'req259-decor-pace',version:'v3.22.18',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'家宅图鉴更快打开',summary:'优先加载家具列表。短时间内返回图鉴时，沿用刚读完的目录，保留搜索和筛选条件。',details:[]},
  {id:'req259-home-priority',version:'v3.22.15',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'弱网下优先加载首页内容',summary:'首次进入首页时，常用工具、蓝帖和商栈图片优先加载。直接打开其他页面或开始操作时，立即加载对应功能。',details:[]},
  {id:'req259-first-content',version:'v3.22.8',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'首页工具和蓝帖更早可用',summary:'进入首页时同步读取工具与蓝帖，减少首次打开的重复请求。完整样式到达前即可开始查看首页、试算目标分数。',details:[]},
  {id:'req259-home-style',version:'v3.22.5',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'首页优先显示常用工具',summary:'优先加载首页主样式，减少弱网首次打开时等待其他模块的时间。工具卡片载入时，蓝帖和攻略的位置更稳定。',details:[]},
  {id:'req257-early-plan',version:'v3.22.4',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'打开目标分数规划器就能先试算',summary:'从首页进入规划器时，八个副本、冲分路线和角色查询可提前使用。登录状态恢复前的查询不写入最近记录。',details:[]},
  {id:'req259-first',version:'v3.22.3',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'弱网打开首页时少下载几张大图',summary:'职业测试推荐改用适合首页尺寸的图片，点开问题反馈时再加载群二维码。试炼内仍保留原画。',details:[]},
  {id:'req259-tools',version:'v3.22.3',date:'2027-01-01',type:'fix',typeLabel:'修复BUG',title:'打开首页时直接显示配置好的常用工具',summary:'提前读取工具顺序并应用你的个人选择，避免网络较慢时短暂看到未选中的功能。',details:[]},
  {id:'req259-return',version:'v3.22.3',date:'2027-01-01',type:'refactor',typeLabel:'模块调整',title:'短时间内重返首页可复用同版本资源',summary:'同版本的脚本和样式可在五分钟内复用。首页内容、登录状态和公告仍按原规则读取。',details:[]},
  {id:'req231-preview',version:'v3.22.1',date:'2027-01-01',type:'feature',typeLabel:'新增功能',title:'商栈可提前查看日志奖励',summary:'当月商品公布前，先从首页或历期商栈查看已核实的旅行者日志奖励和外观。',details:[]},
  {id:'req231-previous',version:'v3.22.1',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'从预告直接回到上一期',summary:'浏览新月奖励时，点击上期月份就能查阅最近一期商品。',details:[]},
  {id:'req231-wait',version:'v3.22.1',date:'2027-01-01',type:'fix',typeLabel:'修复BUG',title:'修正月初清单未公布时重复加载的问题',summary:'等待新一期时不再反复请求缺失的清单，读取失败可以重试。',details:[]},
  {id:'req231-monitor',version:'v3.22.1',date:'2027-01-01',type:'refactor',typeLabel:'模块调整',title:'分开标注奖励预告、商品初录和公告核对结果',summary:'网站管理增加商栈监测，单独提醒采集异常、逾期缺单和待核对项。',details:[]},
  {id:'req254-season',version:'v3.22.0',date:'2027-01-01',type:'feature',typeLabel:'新增功能',title:'首页显示国服版本倒计时',summary:'点击首页倒计时，或在活动日历打开「赛季与版本」，查看开赛日期、版本计划和国服公告。未公布的赛季日期单独标注。',details:[]},
  {id:'req254-month',version:'v3.22.0',date:'2027-01-01',type:'improve',typeLabel:'功能优化',title:'查完赛季可回到原来浏览的月份',summary:'从日历进入赛季详情后，点「查看活动日历」可接着浏览。也可直接去规划大秘境冲分。',details:[]},
  {id:'req254-banner',version:'v3.22.0',date:'2027-01-01',type:'fix',typeLabel:'修复BUG',title:'修正部分窗口宽度下的日历遮挡',summary:'调整节日文字与徽标间距，避免首页日历与标语、徽标重叠。',details:[]},
  {id:'req254-stats',version:'v3.22.0',date:'2027-01-01',type:'refactor',typeLabel:'模块调整',title:'访问统计单列活动日历',summary:'分开查看横幅与日历两处入口的打开次数，以及公告、返回日历和冲分规划的点击次数。',details:[]},
  {id:'bug204-home-tools',version:'v3.21.5',date:'2026-12-31',type:'feature',typeLabel:'新增功能',title:'个人首页有新工具提醒',summary:'调整过首页的玩家可以在「调整首页」查看新工具，自行选择是否添加。管理员可临时查看默认首页，保留自己的顺序。',details:[]},
  {id:'bug185-thread',version:'v3.21.5',date:'2026-12-31',type:'improve',typeLabel:'功能优化',title:'蓝帖续采按楼层标识核对',summary:'主题内有楼层隐藏或重排时，继续检查尚未读取的回复。',details:[]},
  {id:'bug179-186-204-return',version:'v3.21.5',date:'2026-12-31',type:'fix',typeLabel:'修复BUG',title:'修正首页排序和攻略注册回跳',summary:'保存默认工具后，较早加载的配置不会再覆盖新顺序。从攻略完成邮箱注册可回到原文或编辑器。统一邮件模板换行，避免校验失败。',details:[]},
  {id:'bug199-deploy',version:'v3.21.5',date:'2026-12-31',type:'refactor',typeLabel:'模块调整',title:'发布前先检查新版页面和资源',summary:'切换前检查页面、脚本、样式和接口，保留上一版首页引用的脚本与样式，降低更新时打开页面失败的风险。',details:[]},
  {id:'bug203-current-release',version:'v3.21.4',date:'2026-12-31',type:'fix',typeLabel:'修复BUG',title:'管家更新显示正确的当前版本',summary:'页面顶部的当前版本与最新一条正式更新保持一致。切换历史日志时，仍可看到当前版本。',details:[]},
  {id:'req245-display-window',version:'v3.21.3',date:'2026-12-31',type:'feature',typeLabel:'新增功能',title:'首页可同时展示多条公告',summary:'紧急提醒排在前面。超过两条时，点击查看全部，即可逐条打开。',details:[]},
  {id:'req245-fold',version:'v3.21.3',date:'2026-12-31',type:'improve',typeLabel:'功能优化',title:'记住首页公告的折叠状态',summary:'收起后可查看未读数量。新重点或紧急公告到达时自动展开一次，普通更新只标新。',details:[]},
  {id:'req245-same-time',version:'v3.21.3',date:'2026-12-31',type:'fix',typeLabel:'修复BUG',title:'修正同时生效时漏掉提醒的问题',summary:'同一时刻发布的限时紧急公告和最新一期重点公告都能显示，点击标题可直接查看对应内容。',details:[]},
  {id:'req245-editor',version:'v3.21.3',date:'2026-12-31',type:'refactor',typeLabel:'模块调整',title:'公告展示时间与读后行为分开设置',summary:'重点和紧急公告可设置读后仍展示。到期后首页停止提醒，仍可在管家更新里回看。',details:[]},
  {id:'req257-directory',version:'v3.21.2',date:'2026-12-31',type:'feature',typeLabel:'新增功能',title:'输入角色名，跨服查找大秘境成绩',summary:'可按职业筛选本赛季国服榜单已收录的角色。同名时查看职业与服务器，未收录可补填服务器或粘贴英雄榜链接。',details:[]},
  {id:'req257-goals',version:'v3.21.2',date:'2026-12-31',type:'improve',typeLabel:'功能优化',title:'参考前 1% 和前 0.1% 设置目标',summary:'点地区分数线直接试算，头衔参考单独列出。最近查询可在本机记住 5 个角色，支持删除或关闭。',details:[]},
  {id:'req257-name-conflict',version:'v3.21.2',date:'2026-12-31',type:'fix',typeLabel:'修复BUG',title:'避免同名异服选错角色',summary:'选中候选后再次核对角色信息。切换输入时，旧请求不会覆盖当前选择。',details:[]},
  {id:'req257-realm-picker',version:'v3.21.2',date:'2026-12-31',type:'refactor',typeLabel:'模块调整',title:'按拼音首字母选服',summary:'服务器列表改为限高分组，可输入中文或使用键盘选服。跨服搜索会显示榜单覆盖与更新进度。',details:[]},
  {id:'req257-by-name',version:'v3.21.1',date:'2026-12-30',type:'feature',typeLabel:'新增功能',title:'按服务器和角色名查大秘境成绩',summary:'在目标分数规划器中选择国服服务器，输入角色名即可查询。也可继续使用英雄榜链接或手填成绩。',details:[]},
  {id:'req257-query-switch',version:'v3.21.1',date:'2026-12-30',type:'improve',typeLabel:'功能优化',title:'切换查询方式时保留输入',summary:'来回切换查名和英雄榜时，未提交的内容仍在。成功读取后清空输入。',details:[]},
  {id:'req257-query-late',version:'v3.21.1',date:'2026-12-30',type:'fix',typeLabel:'修复BUG',title:'避免旧查询覆盖当前方案',summary:'修改输入或切换查询方式后，晚到的旧请求不会再替换当前角色的成绩。',details:[]},
  {id:'req257-realm-list',version:'v3.21.1',date:'2026-12-30',type:'refactor',typeLabel:'模块调整',title:'规划器与榜单共用国服服务器列表',summary:'打开选服查询时加载官网名单。若读取失败，可重试、用链接或手填成绩。',details:[]},
  {id:'bug202-armory',version:'v3.21.0',date:'2026-12-30',type:'fix',typeLabel:'修复BUG',title:'识别国服新版英雄榜链接',summary:'可直接粘贴官网角色页分享的网址，支持中文和浏览器复制的编码形式。',details:[]},
  {id:'req257-plan',version:'v3.21.0',date:'2026-12-30',type:'feature',typeLabel:'新增功能',title:'大秘境目标分数规划器',summary:'从首页或排行榜进入，按赛季输入目标或导入英雄榜，比较稳妥与效率路线，查看每个副本建议层数和预估提升。',details:[]},
  {id:'req256-recent',version:'v3.21.0',date:'2026-12-30',type:'improve',typeLabel:'功能优化',title:'按新收录批次逛图鉴',summary:'家宅和幻化图鉴标出本批日期与数量，点击可只看这批，返回时保留原筛选。',details:[]},
  {id:'req257-board',version:'v3.21.0',date:'2026-12-30',type:'refactor',typeLabel:'模块调整',title:'史诗钥石地下城增加规划入口',summary:'国服队伍榜仍可照常查询。分数规划单独列出各区头衔预估线、更新时间和区域榜链接。',details:[]},
  {id:'req245-persistent',...releaseUrgent,type:'feature',typeLabel:'新增功能',title:'紧急公告可以持续展示',summary:'重要服务通知可在首页保留到指定时间。读过后仍能看到提醒。',details:[]},
  {id:'req245-deadline',...releaseUrgent,type:'improve',typeLabel:'功能优化',title:'查看提醒截止时间',summary:'持续提醒标出北京时间，到期自动隐藏。公告正文仍可从管家更新回看。',details:[]},
  {id:'req245-order',...releaseUrgent,type:'refactor',typeLabel:'模块调整',title:'优先展示有效的持续紧急公告',summary:'在提醒到期前，新发布的普通更新不会提前挤掉紧急通知。',details:[]},
  {id:'req245-art',...releaseUpdateArt,type:'feature',typeLabel:'新增功能',title:'公告背景可按职业选图',summary:'本期亮点新增专精插画，覆盖 13 个职业、40 个专精。',details:[]},
  {id:'req245-art-preview',...releaseUpdateArt,type:'improve',typeLabel:'功能优化',title:'选图时直接预览公告效果',summary:'选择职业后可比较专精缩略图，点选后查看标题和插画的搭配。',details:[]},
  {id:'req245-art-compat',...releaseUpdateArt,type:'refactor',typeLabel:'模块调整',title:'既有公告保留原图',summary:'职业默认图已在对应专精下标明。只切换职业不会修改已选插画。',details:[]},
  {id:'req240-fx',...releaseDecorMotion,type:'feature',typeLabel:'新增功能',title:'23 件家具支持特效预览',summary:'打开 3D 预览，查看水流、烛火等站内近似效果。火炮和龙蛋可点击触发演示。',details:[]},
  {id:'req200-values',...releaseDecorMotion,type:'improve',typeLabel:'功能优化',title:'补充职业技能的基础数值和计算过程',summary:'34 条补齐，37 条补充部分数值。奥术充能、操控时间等可直接查看层数、增益和时长。',details:[]},
  {id:'req200-descriptions',...releaseDecorMotion,type:'fix',typeLabel:'修复BUG',title:'修正聚凝痛楚与生机图腾的说明',summary:'去除缺少参数时容易误解的描述，保留有依据的机制。',details:[]},
  {id:'req248-caveats',...releaseDecorMotion,type:'refactor',typeLabel:'模块调整',title:'未核实的数值逐项说明原因',summary:'技能详情标明缺失的触发条件、随机范围、精通和法力换算依据。',details:[]},
  {id:'req240-furniture',...releaseCatalogFix,type:'feature',typeLabel:'新增功能',title:'家宅图鉴新增 86 件家具',summary:'查看奇闻之境、紊乱时间流和冬幕节家具，切换图片和 3D 模型。限时商品以当期轮换为准。',details:[]},
  {id:'req248-base',...releaseCatalogFix,type:'improve',typeLabel:'功能优化',title:'更多技能可展开查看计算过程',summary:'冲锋、割裂等技能补充数值和推导。受随机浮动影响的部分技能标明基础系数。',details:[]},
  {id:'bug175-blossom',...releaseCatalogFix,type:'fix',typeLabel:'修复BUG',title:'翡翠之花按专精区分冷却和消耗',summary:'恩护习得强化翡翠之花后、增辉选取春晖梦晓后均无独立冷却。详情和悬浮提示同步说明条件。',details:[]},
  {id:'req240-patch',...releaseCatalogFix,type:'refactor',typeLabel:'模块调整',title:'新家具纳入加入版本排序',summary:'选择按加入版本从新到旧，集中浏览本批家具，区分缚银和时空扭曲徽章。',details:[]},
  {id:'req245-highlights',...releaseUpdates,type:'feature',typeLabel:'新增功能',title:'管家更新上线本期亮点',summary:'点顶栏「管家更新」查看本期和往期亮点，从公告直接打开相关功能。',details:[]},
  {id:'req245-home',...releaseUpdates,type:'improve',typeLabel:'功能优化',title:'首页按重要程度提醒更新',summary:'普通更新只标新，重点消息放在常用工具旁，紧急提醒显示在横幅上方。关闭后仍能从顶栏回看。',details:[]},
  {id:'req245-focus',...releaseUpdates,type:'fix',typeLabel:'修复BUG',title:'编辑公告时保留输入内容',summary:'刷新公告列表或预约到时时保留当前输入。标题回车进入说明，发布需点击按钮。',details:[]},
  {id:'req245-admin',...releaseUpdates,type:'refactor',typeLabel:'模块调整',title:'公告与完整日志分别维护',summary:'完整日志仍可按分类和版本查询。网站管理可以选择日志、核对跳转页面、预览首页和分批发布。',details:[]},
    {id:'bug192-look-glow',...releaseLooksCheck,type:'fix',typeLabel:'修复BUG',title:'修复灭世者的喷口等装备的光效闪烁',summary:'旋转、放大或试穿时，肩甲尖端、头盔和腰带上的发光纹理保持稳定，火焰照常流动。',details:[]},
    {id:'bug191-look-layers',...releaseLooksCheck,type:'improve',typeLabel:'功能优化',title:'更多副本装备可以查看动态光效',summary:'根据装备配色和角色体型补上附加流光、粒子与拖尾，试穿时可开关光效查看差别。',details:[]},
    {id:'bug191-look-parts',...releaseLooksCheck,type:'fix',typeLabel:'修复BUG',title:'修复侏儒试穿投币式束腰缺件',summary:'恢复侏儒与机械侏儒体型一的腰带，修正同组胸甲、手铠和腿铠显示了其他部位的问题。',details:[]},
    {id:'bug190-collection-trims',...releaseLooksNine,type:'fix',typeLabel:'修复BUG',title:'发带和挂饰自然垂落',summary:'调整幻化图鉴中 38 件装备的发带、辫子、流苏和武器挂件。试穿时它们随角色姿势调整方向，发光部分也跟着移动。',details:[]},
    {id:'req228-nine-looks',...releaseLooksNine,type:'feature',typeLabel:'新增功能',title:'试穿九个赛季的副本装备',summary:'从巨龙时代第一赛季到至暗之夜第二赛季，按赛季和副本查看武器、护甲与职业套装，切换配色和角色体型。',details:[]},
    {id:'req228-nine-sources',...releaseLooksNine,type:'improve',typeLabel:'功能优化',title:'同款装备的不同来源可一起看',summary:'同一件装备在多个赛季或团本掉落时，可以展开查看对应的首领与套装兑换物。',details:[]},
    {id:'req228-nine-links',...releaseLooksNine,type:'fix',typeLabel:'修复BUG',title:'查看外观时保留团本难度',summary:'从副本掉落打开图鉴时定位到对应配色，旧收藏也能打开。部分体型缺素材时会显示说明。',details:[]},
    {id:'bug189-collection-light',...releaseLooksNine,type:'fix',typeLabel:'修复BUG',title:'幻化图鉴显示完整的发光武器',summary:'调整武器预览取景，让法力熔炉系列的发光刃身完整入画，补上悟拳凝视的眼部微光。',details:[]},
    {id:'req228-nine-nav',...releaseLooksNine,type:'refactor',typeLabel:'模块调整',title:'从套装部件直接查看外观',summary:'展开套装部件可以进入对应装备的试衣间。切换图鉴、副本掉落和套装一览时保留赛季。',details:[]},
    {id:'req238-9-pool',...releaseNine,type:'feature',typeLabel:'新增功能',title:'查阅九个赛季的副本掉落与职业套装',summary:'从巨龙时代第一赛季到至暗之夜第二赛季，按团本或大秘境查看装备。套装按专精展示两件套和四件套效果。',details:[]},
    {id:'req238-9-attrs',...releaseNine,type:'improve',typeLabel:'功能优化',title:'按当季装等对照装备面板',summary:'对照主副属性、护甲、武器面板和饰品机制。历史换算值和实际掉落范围分开标注。',details:[]},
    {id:'bug188-season',...releaseNine,type:'fix',typeLabel:'修复BUG',title:'校正至暗之夜两个赛季的套装说明',summary:'分别核对每季的专精法术和套装部件，补齐第一赛季兑换物的掉落来源。',details:[]},
    {id:'req238-9-nav',...releaseNine,type:'refactor',typeLabel:'模块调整',title:'切换掉落和套装时保留赛季',summary:'从部件展开兑换物，查看对应副本和首领，也可从兑换物返回套装。',details:[]},
  {id:'req250-library',...releaseArticleShare,type:'refactor',typeLabel:'模块调整',title:'资料库五个栏目统一导航',summary:'首页直接展示职业攻略，职业与技能从资料库查看。幻化、掉落、套装、技能和商栈之间可以直接切换。',details:[]},
  {id:'req251-home',...releaseArticleShare,type:'improve',typeLabel:'功能优化',title:'各工具页左侧可直接回首页',summary:'在页首找到带左箭头的首页入口。返回列表仍可回到当前模块。',details:[]},
  {id:'bug178-appearance',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'从团本掉落查看同难度外观',summary:'修复图鉴扩充多个副本后，装备详情缺少查看外观入口的问题。',details:[]},
  {id:'req251-old',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'旧收藏直接打开对应资料',summary:'旧图鉴、商栈和掉落收藏会打开现行页面。掉落页加载失败可原地重试。',details:[]},
  {id:'bug177-loot-view',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'刷新后保留正在看的掉落栏目',summary:'在团队副本、大秘境和套装一览之间切换后，刷新或复制地址会打开当前栏目。',details:[]},
  {id:'bug176-library',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'全部词条打开就能浏览',summary:'打开全部词条或重置筛选时，默认列出首个职业的技能。直接输入仍可跨职业搜索。查看副本掉落或套装一览时，顶栏会标出所属的资料库。',details:[]},
  {id:'bug174-execute',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'斩杀按专精说明冷却条件',summary:'武器可查看强化斩杀的天赋条件，防护可查看取消独立冷却的习得等级，狂怒保留自己的冷却说明。',details:[]},
  {id:'bug182-backup',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'分清攻略的本机备份和云端草稿',summary:'两份草稿有差异时分别显示标题。删除本机备份不会删除另一台设备更新过的云端草稿。',details:[]},
  {id:'bug183-recover',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'原稿无法访问时可以另存',summary:'云端原稿已删除或失去编辑权限时，原账号仍能打开本机保存的内容，并另存为新草稿。',details:[]},
  {id:'req248-source',...releaseArticleShare,type:'improve',typeLabel:'功能优化',title:'技能公式可以查来源',summary:'660 条技能可展开查看客户端版本、效果来源和具体计算过程。引用蓝帖的套装效果可直接查看对应版本的暴雪原文。',details:[]},
  {id:'req244-share',...releaseArticleShare,type:'feature',typeLabel:'新增功能',title:'分享蓝帖和职业攻略',summary:'在公开文章的标题旁或文末点击分享，可以复制标题和链接、仅复制链接，或保存带二维码的海报。',details:[]},
  {id:'req244-preview',...releaseArticleShare,type:'improve',typeLabel:'功能优化',title:'给链接预览提供更多信息',summary:'公开文章提供标题、摘要和魔兽管家站标。聊天软件的实际显示方式可能不同。',details:[]},
  {id:'req244-url',...releaseArticleShare,type:'fix',typeLabel:'修复BUG',title:'分享链接直接打开正文',summary:'打开蓝帖或职业攻略链接即可阅读。攻略推荐或个人记录加载失败时，也能继续看正文。之前的攻略链接仍可用。',details:[]},
  {id:'req244-report',...releaseArticleShare,type:'refactor',typeLabel:'模块调整',title:'分开统计分享操作和链接访问',summary:'网站管理可按蓝帖和职业攻略查看复制、海报下载请求和分享链接打开次数。',details:[]},
  {id:'req200-cost',...releaseSpellCosts,type:'feature',typeLabel:'新增功能',title:'查技能时可以看资源消耗',summary:'434 个主动技能显示施放消耗。斩杀需要多少怒气，幻灭踢需要几点真气，都能在词条里查到。',details:[]},
  {id:'req200-cost-scope',...releaseSpellCosts,type:'improve',typeLabel:'功能优化',title:'按专精查看常态消耗',summary:'幻灭踢标出踏风 17 级前后的真气差异，天赋触发、免费和返还另列。',details:[]},
  {id:'req200-cost-links',...releaseSpellCosts,type:'fix',typeLabel:'修复BUG',title:'补齐引用技能时缺少的消耗信息',summary:'从关联词条或攻略悬停查看技能时，可以核对对应的资源消耗。',details:[]},
  {id:'req200-cost-layout',...releaseSpellCosts,type:'refactor',typeLabel:'模块调整',title:'技能参数按资源类型区分',summary:'用图标、名称和颜色一起标示资源，多种资源与持续消耗分开查看。',details:[]},
  {id:'req200-learn',...releaseClassTerms,type:'feature',typeLabel:'新增功能',title:'查看职业和专精技能的习得等级',summary:'技能详情和悬浮卡显示可核实的基础习得等级。天赋标明类别和分支，未确认的等级留空。',details:[]},
  {id:'req200-progression',...releaseClassTerms,type:'improve',typeLabel:'功能优化',title:'分清技能进阶和专精替换',summary:'乘胜追击可查看 11 级习得的等级 2 效果。斩杀区分通用版与狂怒专精版，可互相跳转。',details:[]},
  {id:'req200-spell-range',...releaseClassTerms,type:'feature',typeLabel:'新增功能',title:'查技能可以看施法距离',summary:'冲锋显示 8–25 码，英勇飞跃显示 8–40 码。落地后的伤害范围单独写在技能说明里。',details:[]},
  {id:'req200-spell-header',...releaseClassTerms,type:'improve',typeLabel:'功能优化',title:'技能名称和常用数值放在一起',summary:'在同一栏对照中英文名、职业、专精与冷却、充能和持续时间。',details:[]},
  {id:'req200-spell-tip-wrap',...releaseClassTerms,type:'fix',typeLabel:'修复BUG',title:'修复技能浮窗里的文字错行',summary:'主动或被动跟随技能名，较长的职业与天赋说明换行后仍与标题对齐。',details:[]},
  {id:'req200-spell-group',...releaseClassTerms,type:'refactor',typeLabel:'模块调整',title:'按来源分组查看相关词条',summary:'提及同一技能的词条按技能和天赋类别排列，英雄天赋单独列出各分支。',details:[]},
  {id:'req200-spell-values',...releaseClassTerms,type:'feature',typeLabel:'新增功能',title:'在职业技能详情查看基础数值',summary:'查看已核实的冷却、充能、持续时间和伤害或治疗系数。部分技能还可查看急速影响和单项天赋修正。',details:[]},
  {id:'req200-spell-link',...releaseClassTerms,type:'improve',typeLabel:'功能优化',title:'把关联技能放进说明里',summary:'指向图标或技能名即可查看摘要，按专精区分关联目标。触屏点按后可继续打开完整词条。',details:[]},
  {id:'req200-spell-variants',...releaseClassTerms,type:'fix',typeLabel:'修复BUG',title:'补回可确认的技能数值与专精差异',summary:'法术反射保留减伤比例、持续时间与冷却时间。迷狂乱舞按武器、狂怒分别关联致死打击和嗜血。',details:[]},
  {id:'req200-spell-nav',...releaseClassTerms,type:'refactor',typeLabel:'模块调整',title:'按职业和技能类别逐层查看',summary:'可直接跨职业搜索。选英雄天赋后再看分支，顶峰天赋归到专精天赋下。',details:[]},
  {id:'req200-class-library',...releaseClassTerms,type:'feature',typeLabel:'新增功能',title:'查找职业技能与天赋',summary:'按职业、专精和英雄天赋查找正式服技能，查看同一法术在不同专精下的作用。',details:[]},
  {id:'req200-choose',...releaseClassTerms,type:'improve',typeLabel:'功能优化',title:'写攻略时更容易找对技能',summary:'用中英文名称或法术 ID 查词条，结合图标、职业和版本辨别同名项，匹配较多时可以继续加载。',details:[]},
  {id:'req200-restore',...releaseClassTerms,type:'fix',typeLabel:'修复BUG',title:'从技能详情返回时保留筛选',summary:'从列表打开技能再返回，保留原来的搜索、专精和页码。切换职业会清除上一个职业选中的英雄天赋。',details:[]},
  {id:'req200-terms-scope',...releaseClassTerms,type:'refactor',typeLabel:'模块调整',title:'职业技能与测试服套装分开查看',summary:'从血性大发等技能跳到相关的测试服套装改动，保留两者各自的版本和来源。',details:[]},
  {id:'req178-required',...releaseClassTerms,type:'improve',typeLabel:'功能优化',title:'写攻略时标明必选项',summary:'职业和专精旁增加星号，保留必选说明。未选完也可以先保存草稿。',details:[]},
  {id:'req178-chronological',...releaseClassTerms,type:'refactor',typeLabel:'模块调整',title:'职业攻略按发布时间排列',summary:'移除为你推荐和兴趣偏好。仍可按职业、专精或关键词查找攻略，在我的阅读中查看收藏和历史。',details:[]},
  {id:'req178-guides',...releaseGuides,type:'feature',typeLabel:'新增功能',title:'职业攻略专区',summary:'按职业与专精找攻略，保存草稿、送交审阅，给喜欢的内容点赞、收藏或留言。',details:[]},
  {id:'req178-reference',...releaseGuides,type:'improve',typeLabel:'功能优化',title:'从攻略查词条，从词条回到攻略',summary:'查看技能与套装的适用版本，沿引用找到相应段落。',details:[]},
  {id:'req178-login',...releaseGuides,type:'fix',typeLabel:'修复BUG',title:'从攻略登录后回到原页面',summary:'登录后可继续阅读指定文章、打开草稿箱或回到编辑页。',details:[]},
  {id:'req178-home',...releaseGuides,type:'refactor',typeLabel:'模块调整',title:'首页增加职业攻略页签',summary:'在官方蓝帖旁切换职业攻略和技能词条，保留本月商栈和常用工具。',details:[]},
  {id:'req242-home',...releaseHomeLayout,type:'feature',typeLabel:'新增功能',title:'把常用工具放在首页',summary:'从全部工具挑选常用项、调整顺序。选择保留在这台设备的当前浏览器中，随时可以恢复默认。',details:[]},
  {id:'req225-filters',...releaseHomeLayout,type:'improve',typeLabel:'功能优化',title:'在首页按服别和时间查蓝帖',summary:'直接筛选正式服、无限服和 PTR，也可以从筛选结果进入完整列表。',details:[]},
  {id:'req242-token',...releaseHomeLayout,type:'fix',typeLabel:'修复BUG',title:'移开遮挡徽章插画的按钮',summary:'桌面双栏下，“看走势”跟在金价旁边。',details:[]},
  {id:'req200-terms',...releaseHomeLayout,type:'refactor',typeLabel:'模块调整',title:'分开看技能和套装效果',summary:'从资料库查看凛风冲击技能与 PTR 套装回响的区别，沿词条对照两次蓝帖中的数值。',details:[]},
  {id:'bug168-gear',...releaseGalleryLight,type:'fix',typeLabel:'修复BUG',title:'补回两季装备的局部光效',summary:'能确认光效的装备可在详情和角色试穿里开关对比。当前体型看不清效果时会标注待核实。',details:[]},
  {id:'bug168-load',...releaseGalleryLight,type:'improve',typeLabel:'功能优化',title:'加快装备和附魔幻象首开',summary:'单件预览先读取当前体型和待机动作，试衣间仍能切换种族和动作。幻象按选择加载，失败可以重试。',details:[]},
  {id:'bug168-scope',...releaseGalleryLight,type:'refactor',typeLabel:'模块调整',title:'区分装备本身的光效与附魔幻象',summary:'装备详情只显示该外观可核实的光效，未收录时保留原始材质。附魔幻象仍可在汉娜之刃上独立对照。',details:[]},
  {id:'bug168-hover',...releaseGalleryLight,type:'feature',typeLabel:'新增功能',title:'在清单上预览更多装备光效',summary:'在支持光效的卡片上停留可预览效果。省流量或减少动态效果时保留静态封面。',details:[]},
  {id:'bug167-gallery',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'修复首页打开旧版幻化图鉴的问题',summary:'从首页功能卡或资料库进入，均可浏览两个赛季的副本装备，并在汉娜之刃上切换 83 款通用幻象。',details:[]},
  {id:'req228-library-links',...releaseGallery,type:'refactor',typeLabel:'模块调整',title:'从图鉴互查相关资料',summary:'幻化图鉴可前往副本掉落、套装一览和历期商栈。',details:[]},
  {id:'req228-page-size',...releaseGallery,type:'feature',typeLabel:'新增功能',title:'图鉴可直达指定页',summary:'装备和幻象可按结果数量选择每页 10、20、50 或 100 条，浏览器记住选择。',details:[]},
  {id:'req228-held',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'修复主手专用武器影响试穿的问题',summary:'试衣间识别主手专用武器，保留原有搭配和分享链接。',details:[]},
  {id:'req228-seasons',...releaseGallery,type:'refactor',typeLabel:'模块调整',title:'幻化图鉴增加赛季和副本分类',summary:'至暗之夜两季收录 7 个团本和 16 个地下城，共 489 件装备、939 种配色，支持按赛季和副本筛选。',details:[]},
  {id:'req228-more-fx',...releaseGallery,type:'feature',typeLabel:'新增功能',title:'汉娜之刃新增 79 种通用附魔预览',summary:'可以在同一把剑上对比全部 83 种通用幻象，包括暗影烈焰、星河、夏日阳绽。光效以游戏内为准。',details:[]},
  {id:'req228-fx-picker',...releaseGallery,type:'improve',typeLabel:'功能优化',title:'切换幻象时保留剑身视角',summary:'复杂幻象按需加载。拖动或缩放后切换幻象，视角保持不变。可暂停并关闭附魔，对照武器原貌。',details:[]},
  {id:'bug164-illusion-coverage',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'修复武器幻象在护手处中断的问题',summary:'整剑光效延伸到剑柄。不破决心的黑白纹路与绿色烟雾分开呈现，罪孽之怒保留剑身原色。修正部分光斑的大小与消散边缘。',details:[]},
  {id:'bug165-illusion-fidelity',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'校正汉娜之刃的附魔位置和颜色',summary:'邪能碎裂的裂隙回到握柄附近，虚空之锋移除了多余的红烟。原始空气、大地、火焰、冰霜和风暴保留刀柄原色，风纹从护手前方展开。',details:[]},
  {id:'req228-fx-retry',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'修复幻象加载失败后的切换和重试',summary:'单款加载失败时会说明当前展示的是哪一款，可重试或继续看其他幻象。快速切换时，以最后一次选择为准。',details:[]},
  {id:'bug163-fx',...releaseGallery,type:'fix',typeLabel:'修复BUG',title:'修正部分武器幻象只剩零散光点的问题',summary:'按每层特效的实际缩放绘制时光、梦魇、恐惧烈焰、寒冬之握、玉魂和辉煌暴君，减少高亮遮挡剑身。',details:[]},
  {id:'req228-fx-scope',...releaseGallery,type:'refactor',typeLabel:'模块调整',title:'武器幻象改为通用图鉴',summary:'移除 7 种职业专属，保留 83 种通用幻象。可按节日、阵营声望和盟约查找，直接查看掉落、兑换地点及所需条件。',details:[]},
  {id:'req228-home-card',...releaseHomeCards,type:'feature',typeLabel:'新增功能',title:'首页可直接打开幻化图鉴',summary:'在首页查看装备外观、试穿和武器幻象。网站管理可调整卡片位置或撤下。',details:[]},
  {id:'req226-card-art',...releaseHomeCards,type:'improve',typeLabel:'功能优化',title:'首页功能卡换上高清主题背景',summary:'战斗手记、宝箱和奖杯等插画从卡片右侧渐隐。时光徽章为切服、价格和走势留出阅读空间。',details:[]},
  {id:'req226-card-wrap',...releaseHomeCards,type:'fix',typeLabel:'修复BUG',title:'修正功能卡窄屏排版',summary:'卡片数量为奇数时，末行均分剩余宽度。说明文字与操作箭头分开。',details:[]},
  {id:'req226-library',...releaseHomeCards,type:'refactor',typeLabel:'模块调整',title:'调整首页与顶部导航',summary:'从首页功能卡进入副本掉落和排行榜，顶部资料库直达幻化图鉴。原有链接仍然可用。',details:[]},
  ...(window.WBLootUpgrades ? [
    {id:'req237-bonus',...releaseLootUpgrades,type:'feature',typeLabel:'新增功能',title:'对比团本首领掉落、R 币和宝库',summary:'英雄团本额外投掷和宝库按神话 1/6 起算。选择晋升目标，可查看用完毒液石后的装等、属性和特效。',details:[]},
    {id:'req237-delta',...releaseLootUpgrades,type:'improve',typeLabel:'功能优化',title:'看清升级带来的收益和代价',summary:'展开升级明细，对比当前与目标的主副属性、耐力和特效数值。毒咒增加的扣减也会标明。',details:[]},
    {id:'req237-fx',...releaseLootUpgrades,type:'fix',typeLabel:'修复BUG',title:'切换目标时同步更新装备特效',summary:'保留原难度的触发条件和持续时间。无法核实的数值只提供原档参考。',details:[]},
    {id:'req237-currency',...releaseLootUpgrades,type:'refactor',typeLabel:'模块调整',title:'按用途区分额外投掷和升级消耗',summary:'晦暗虚空核心单列，五种纹章、金币、晋升毒液石显示对应图标和数量。',details:[]},
    {id:'req237-cost',...releaseLootUpgrades,type:'feature',typeLabel:'新增功能',title:'查看装备升满需要多少纹章和金币',summary:'至暗之夜第 2 赛季的掉落详情新增升级明细。可按已有等级和目标等级查看逐级装等与基础费用。',details:[]},
    {id:'req237-limit',...releaseLootUpgrades,type:'improve',typeLabel:'功能优化',title:'在装备清单直接看装等上限',summary:'可晋升的装备在详情单列 10 枚晋升毒液石的效果。固定 344 的装备直接标明上限。',details:[]},
    {id:'req237-track',...releaseLootUpgrades,type:'fix',typeLabel:'修复BUG',title:'区分相同装等的不同升级路线',summary:'按难度、钥石层数和奖励来源核对档位。尾王兑换物单列兑换后估算，避免误算为固定 344。',details:[]},
    {id:'req237-dungeon',...releaseLootUpgrades,type:'refactor',typeLabel:'模块调整',title:'地下城可切换到英雄难度',summary:'英雄难度与史诗 0 读取冒险指南。选择钥石层数后，可在通关和宝库之间切换。',details:[]}
  ] : []),
  ...(window.LootAppearance ? [
    {id:'req228-loot-view',...releaseLootUpgrades,type:'feature',typeLabel:'新增功能',title:'在团本掉落里看 3D、试穿装备',summary:'当季三个团本的 77 件装备支持查看外观和角色试穿。可按部位搜索名称或物品编号，保存和分享搭配。',details:[]},
    {id:'req228-loot-color',...releaseLootUpgrades,type:'improve',typeLabel:'功能优化',title:'外观跟随团本难度',summary:'展开 3D 后可以单独比较配色，右侧属性保留原难度。只有一种配色的装备标为基础外观。',details:[]},
    {id:'req228-loot-slots',...releaseLootUpgrades,type:'fix',typeLabel:'修复BUG',title:'区分同款斧头的主副手限制',summary:'阿曼穆索仅限主手，强血者的仪式切肉斧也可放入副手。机械侏儒不能展示的手套、护腕和鞋靴会标灰并说明。',details:[]},
    {id:'req228-loot-looks',...releaseLootUpgrades,type:'refactor',typeLabel:'模块调整',title:'副本试穿的搭配单独保存',summary:'同一浏览器和站点内，可从商栈或幻化图鉴检查并导入搭配。重新保存不会覆盖原记录。',details:[]}
  ] : []),
  {id:'bug160-rewards',...releaseLootUpgrades,type:'feature',typeLabel:'新增功能',title:'按难度和钥石层数查装备',summary:'切换团本难度，或分别查看地下城手册、通关奖励和宏伟宝库。推算属性与手册实测分开标注。',details:[]},
  {id:'bug160-query',...releaseLootUpgrades,type:'improve',typeLabel:'功能优化',title:'按物品编号、名称或首领搜索掉落',summary:'在列表旁查看装备详情，复制物品编号，比较属性高低和装等差值。返回列表保留筛选。',details:[]},
  {id:'bug160-bars',...releaseLootUpgrades,type:'fix',typeLabel:'修复BUG',title:'对齐同值属性条，显示固定插槽',summary:'同一件装备的副属性从同一位置起算。只有一项最高时才标星，缺少数值时保留属性名称。',details:[]},
  {id:'bug160-sets',...releaseLootUpgrades,type:'refactor',typeLabel:'模块调整',title:'套装一览移至掉落页顶部',summary:'可直接切到本赛季套装，按职业、专精和职责查看。返回副本列表后可继续之前的查询。',details:[]},
  {id:'bug166-podcast',...releaseBlueRecovery,type:'feature',typeLabel:'新增功能',title:'蓝帖保留官方播客链接',summary:'原帖只有视频时，可从中英文节目标题打开原视频。',details:[]},
  {id:'bug166-older',...releaseBlueRecovery,type:'improve',typeLabel:'功能优化',title:'补查长帖中的官方回复',summary:'按译稿对应的官方楼层复查，不再局限于最近主题和首尾楼层。',details:[]},
  {id:'bug166-publish',...releaseBlueRecovery,type:'fix',typeLabel:'修复BUG',title:'修复部分旧蓝帖有译稿却未显示的问题',summary:'核实原文修订与服别后补收遗漏的官方回复，保留原有文章地址和讨论。',details:[]},
  {id:'bug166-retry',...releaseBlueRecovery,type:'refactor',typeLabel:'模块调整',title:'按楼层记录补收结果',summary:'暂时无法读取的楼层单独重试，其他已核实的译稿继续发布。',details:[]},
  {id:'bug160-audit',...releaseLootReview,type:'feature',typeLabel:'新增功能',title:'副本掉落增加自动核对',summary:'按赛季、首领和物品编号检查属性、效果和图标。遇到差异交给维护人员复核。',details:[]},
  {id:'bug159-icons',...releaseLootReview,type:'improve',typeLabel:'功能优化',title:'补齐两赛季的装备图标',summary:'优先读取站内图标。改过译名的装备仍能按原名查找，心愿单和分配记录保留原文。',details:[]},
  {id:'bug160-numbers',...releaseLootReview,type:'fix',typeLabel:'修复BUG',title:'订正藏骨匣和大秘境装备属性',summary:'亚基克星藏骨匣显示四项副属性和两条装备效果。修正部分地下城装备误用基础数值的问题。',details:[]},
  {id:'bug160-identity',...releaseLootReview,type:'refactor',typeLabel:'模块调整',title:'按来源和编号区分同名装备',summary:'合并同一首领下重复收录的光木引导匕首。不同编号的同名装备保留各自的数值。',details:[]},
  {id:'bug162-stats',...releaseLootReview,type:'fix',typeLabel:'修复BUG',title:'访问统计分开排除预览和超管访问',summary:'已识别的预览不计入访问数据。勾选排除超管访问后，统一过滤网站超管和能唯一关联的匿名访问。注册人数仍按全站账号统计。',details:[]},
  {id:'bug161-exchange',...releaseDec19Fixes,type:'feature',typeLabel:'新增功能',title:'图鉴可查同款套装的兑换物',summary:'在装备获取途径中查看适用职业、兑换物和掉落首领，也可以用兑换物编号查找对应外观。',details:[]},
  {id:'bug161-routes',...releaseDec19Fixes,type:'improve',typeLabel:'功能优化',title:'装备外观默认显示获取途径',summary:'选中装备就能看到副本、首领和难度。切换配色时，同款外观和出处会一起更新。',details:[]},
  {id:'bug161-illusions',...releaseDec19Fixes,type:'fix',typeLabel:'修复BUG',title:'幻象卡片展开后保持对齐',summary:'获取条件直接显示在卡片上，点「查看编号」只切换底栏，其他卡片保持原位。',details:[]},
  {id:'req226-home-tail',...releaseDec19Fixes,type:'refactor',typeLabel:'模块调整',title:'首页移除蓝帖下方的公会功能提示',summary:'考勤、装备分配、心愿单和团队统计仍可从顶部「公会大厅」进入。',details:[]},
  {id:'bug157-calendar-status',...releaseDec19Fixes,type:'fix',typeLabel:'修复BUG',title:'活动日历的状态文字与滚动条拉开间距',summary:'切换月份时，「进行中」「未开始」「已结束」保持在同一列，方便逐行查看。',details:[]},
  {id:'req228-library',...releaseCollection,type:'feature',typeLabel:'新增功能',title:'幻化图鉴开放首批装备和武器幻象',summary:'从首页进入图鉴，查看基希克斯破封的 6 件装备、24 种配色。可查 90 种幻象的来源，其中 4 种可以在汉娜之刃上对照。',details:[]},
  {id:'req228-search',...releaseCollection,type:'improve',typeLabel:'功能优化',title:'试衣间可以按名称和物品 ID 查找装备',summary:'选定部位后搜索，切换种族和体型查看搭配，也能保存、分享。',details:[]},
  {id:'bug158-light',...releaseCollection,type:'fix',typeLabel:'修复BUG',title:'修正图鉴护手光效和转动时的取景',summary:'光效只在有对应贴图的区域生效。转动模型时保持观察距离。',details:[]},
  {id:'req228-scope',...releaseCollection,type:'refactor',typeLabel:'模块调整',title:'图鉴按外观归类，保留获取来源',summary:'找装备外观和幻象进幻化图鉴，查完整物品清单仍用副本掉落。',details:[]},
  {id:'req210-cn-markets',...releaseTokenMarkets,type:'feature',typeLabel:'新增功能',title:'首页时光徽章可以记住常看的服',summary:'点卡片上的服名，选择正式服、怀旧服、时光服或周年服。下次用同一浏览器打开，首页仍显示你选的服。展开走势可临时切服比价。',details:[]},
  {id:'req210-cn-range',...releaseTokenMarkets,type:'improve',typeLabel:'功能优化',title:'在走势图下直接比较价格',summary:'新增近 7 天和 30 天走势，可查看均价、高低价、涨跌和当前价位。点「官方更新」可到国服官网核对。',details:[]},
  {id:'req210-cn-freshness',...releaseTokenMarkets,type:'fix',typeLabel:'修复BUG',title:'区分官方更新时间和本站读取时间',summary:'不再把重复读取当成新的官方报价。更新延迟和备用价会单独标明。',details:[]},
  {id:'req210-cn-history',...releaseTokenMarkets,type:'refactor',typeLabel:'模块调整',title:'分服保存官方行情',summary:'各版本独立记录近 30 天的官方报价，正式服备用价格不参与走势与涨跌计算。',details:[]},
  {id:'req233-signature',...releaseShopArchive,type:'improve',typeLabel:'功能优化',title:'调整首页节日横幅',summary:'八款手绘节日旗帜挂在横幅左侧。电脑端的旗尖与介绍末行对齐，投影留在旗帜下方，右下角保留 WB 水印。手机上显示短旗。',details:[]},
  {id:'req233-calendar',...releaseShopArchive,type:'feature',typeLabel:'新增功能',title:'在首页查看国服活动日历',summary:'首页左侧织旗随游戏内节日更换。悬停或点开右上角的节日名称，就能看到「首页主题」对应的活动和起止时间，也能按月查暗月马戏团和时空漫游。',details:[]},
  {id:'req231-fit-body',...releaseShopArchive,type:'improve',typeLabel:'功能优化',title:'商栈试穿按种族和体型开放',summary:'更多往期服饰可以试穿。当前搭配缺少可用外观的体型会显示为灰色，并说明原因。商栈月份也换上了四季手书。',details:[]},
  {id:'bug151-feedback',...releaseShopArchive,type:'fix',typeLabel:'修复BUG',title:'统一顶栏问题反馈的字号',summary:'「问题反馈」与相邻的「更新日志」「网站管理」字号和行高一致。',details:[]},
  {id:'req231-client-month',...releaseShopArchive,type:'refactor',typeLabel:'模块调整',title:'商栈按游戏内名称查找商品',summary:'优先显示国服客户端的物品名称，也可以按原资料名称搜索。尚未开售的月单会注明预告。',details:[]},
  {id:'req231-toy-use',...releaseShopArchive,type:'feature',typeLabel:'新增功能',title:'商栈玩具增加使用说明',summary:'查看玩具的大图和绿色使用说明，四款阳伞按实际配色展示。虚灵幻化师可播放待机动作。',details:[]},
  {id:'req231-archive-fits',...releaseShopArchive,type:'feature',typeLabel:'新增功能',title:'往期商栈开放更多角色试穿',summary:'两套薰衣草服饰和血红帝王蝶之翼等外观可以切换种族和体型，单独试穿背饰时先看背面。',details:[]},
  {id:'req231-archive-clips',...releaseShopArchive,type:'improve',typeLabel:'功能优化',title:'往期商品清单补充动态预览',summary:'可直接在清单里看更多手持外观，查看详情时仍可手动旋转。',details:[]},
  {id:'req231-archive-models',...releaseShopArchive,type:'fix',typeLabel:'修复BUG',title:'补齐一批往期商品的外观图和模型',summary:'紫罗兰暗月军马、珠光彩蝶和闪雾自由奔行者等坐骑可以查看 3D，原图载入失败时优先展示已核对的模型图或图标。',details:[]},
  {id:'req229-archive-slots',...releaseShopArchive,type:'refactor',typeLabel:'模块调整',title:'试衣间增加腕部、战袍和衬衣',summary:'原有搭配和分享链接继续可用，新增部位也可随搭配一起保存。',details:[]},
  {id:'req231-preview-hint',...releaseShopHeading,type:'feature',typeLabel:'新增功能',title:'本月商栈增加外观提示',summary:'在首页就能看到当月是否有商品支持 3D 预览和多种族试穿。',details:[]},
  {id:'req231-home-action',...releaseShopHeading,type:'improve',typeLabel:'功能优化',title:'商栈标题栏只留「查看全部」',summary:'点击奖励或精选商品图片，仍能直接查看对应外观。',details:[]},
  {id:'req231-home-width',...releaseShopHeading,type:'fix',typeLabel:'修复BUG',title:'收起窄屏上另占一行的筛选入口',summary:'窄屏下隐藏外观提示，给商品卡片留出空间。',details:[]},
  {id:'req231-home-filters',...releaseShopHeading,type:'refactor',typeLabel:'模块调整',title:'在商品清单中筛选',summary:'点「查看全部」后，可按返场、可看 3D 或可试穿筛选商品。',details:[]},
  {id:'req231-archive',...releaseTradingFix,type:'feature',typeLabel:'新增功能',title:'查阅历月商栈',summary:'补入 25 期月单，可从 2024 年 8 月起逐月查看奖励、商品和标币价格。',details:[]},
  {id:'req231-rewards',...releaseTradingFix,type:'improve',typeLabel:'功能优化',title:'分档查看旅行者日志奖励',summary:'有多档奖励的月份分别列出领取进度。相同物品可查其他月份的价格和已收录的外观。',details:[]},
  {id:'bug150-appearance',...releaseTradingFix,type:'fix',typeLabel:'修复BUG',title:'外观加载异常时可重试',summary:'3D、动态卡片或角色试穿清单加载失败时保留商品和价格，页面提示重新加载。',details:[]},
  {id:'req231-months',...releaseTradingFix,type:'refactor',typeLabel:'模块调整',title:'商栈月份按年分组',summary:'月份从近到远排列。部分往期读取失败时，可以先浏览其他月份。',details:[]},
  {id:'req231-store',...releaseTradingPost,type:'feature',typeLabel:'新增功能',title:'逛商栈，试穿本月新品',summary:'在首页查看旅行者日志奖励、精选商品和价格。进入商栈可按月份查往期，旋转查看带 3D 标记的外观。',details:[]},
  {id:'req229-looks',...releaseTradingPost,type:'improve',typeLabel:'功能优化',title:'把搭配分享给朋友',summary:'从可试穿商品进入试衣间，调整角色、动作和搭配。可以保存在当前浏览器，也可以复制链接或导出游戏代码。',details:[]},
  {id:'req231-state',...releaseTradingPost,type:'fix',typeLabel:'修复BUG',title:'搭配应用失败时不再提示成功',summary:'只有角色和穿搭加载完成后才会确认应用。未成功保存时保留填写的搭配名称。',details:[]},
  {id:'req216-shop',...releaseTradingPost,type:'refactor',typeLabel:'模块调整',title:'商栈和蓝帖分区展示',summary:'商栈和官方蓝帖在首页上下排列，保留原有功能卡。网站管理的访问统计可查看商栈浏览、试穿和分享情况。',details:[]},
  {id:'req224-roster',...releaseReviewRounds,type:'feature',typeLabel:'新增功能',title:'按团队打法核对搬蛋分工',summary:'史诗乌拉特克复盘可从整晚记录推测固定组、两轮分组和隔把轮换。确认或调整名单后，逐轮查看分工差异。',details:[]},
  {id:'req224-chain',...releaseReviewRounds,type:'improve',typeLabel:'功能优化',title:'整晚对照断链时间',summary:'根据六人移除时刻推测常见打法，可手动切换一人先断或六人一起。记录不足时只显示时间差。',details:[]},
  {id:'req224-cut',...releaseReviewRounds,type:'fix',typeLabel:'修复BUG',title:'校正截止时间后刷新统计',summary:'不再符合条件的场次会移出统计，支持撤销校正。同一时刻首死的角色全部保留。',details:[]},
  {id:'req224-stage',...releaseReviewRounds,type:'refactor',typeLabel:'模块调整',title:'按战斗阶段查看复盘',summary:'按实际进入的阶段查看事件。只筛选一位成员也能看到同轮队友，切换报告会清空本次分工。',details:[]},
  {id:'req226-first',...releaseCardOrder,type:'feature',typeLabel:'新增功能',title:'自选首页首张卡片',summary:'网站超管可从已选功能中指定第一张，也可以取消展示职业与专精测试。',details:[]},
  {id:'req226-order',...releaseCardOrder,type:'improve',typeLabel:'功能优化',title:'保存前查看排列顺序',summary:'数字对应首页位置。新勾选的卡片排在最后，取消首张后，下一张自动补位。',details:[]},
  {id:'req226-focus',...releaseCardOrder,type:'fix',typeLabel:'修复BUG',title:'首页按展示顺序切换焦点',summary:'用键盘浏览首页时，按卡片实际排列顺序移动。',details:[]},
  {id:'req226-independent',...releaseCardOrder,type:'refactor',typeLabel:'模块调整',title:'功能卡与横幅独立设置',summary:'调整功能卡不改变活动排期，职业测试原有链接仍可使用。',details:[]},
  {id:'req224-pause',...releaseRaidPause,type:'feature',typeLabel:'新增功能',title:'团本复盘标出疑似停手',summary:'结合多人集中阵亡和其他队员的施法变化，提示可能的收尾时段。',details:[]},
  {id:'req224-evidence',...releaseRaidPause,type:'improve',typeLabel:'功能优化',title:'展开单把核对停手依据',summary:'可查看前后施法人数，手动校正喊灭时间，或选择这把保留全程。',details:[]},
  {id:'req224-voice',...releaseRaidPause,type:'fix',typeLabel:'修复BUG',title:'区分语音口令与战斗记录',summary:'修正原来的喊灭标记提示。日志无法确认语音内容，证据不足时保留全程。',details:[]},
  {id:'req224-window',...releaseRaidPause,type:'refactor',typeLabel:'模块调整',title:'阵亡与机制统一统计时段',summary:'勾选「查看全程」可对照原始记录，校正不影响其他队员。',details:[]},
  {id:'req224-review',...releaseRaidReview,type:'feature',typeLabel:'新增功能',title:'团本复盘',summary:'登录后粘贴公开 WCL 报告，逐把查看首死、阵亡技能和关键机制，无需加入公会。',details:[]},
  {id:'req224-link',...releaseRaidReview,type:'improve',typeLabel:'功能优化',title:'直接发给队友看某一把',summary:'复制整晚或单把复盘链接，队友登录后就能查看同一份报告。',details:[]},
  {id:'req224-return',...releaseRaidReview,type:'fix',typeLabel:'修复BUG',title:'注册后保留复盘位置',summary:'从队友分享的复盘进入并完成注册后，回到原报告。',details:[]},
  {id:'req224-entry',...releaseRaidReview,type:'refactor',typeLabel:'模块调整',title:'首页功能卡可单独配置团本复盘',summary:'团本复盘与战术规划器可分别勾选，管理员也可单独查询复盘访问量。',details:[]},
  {id:'bug149-housing-inbox',...releaseNotificationFix,type:'fix',typeLabel:'修复BUG',title:'刷新后仍能查看家宅举报回执',summary:'即使没有加入公会，刷新后也能从头像菜单的「通知」查看举报回执和处理结果。',details:[]},
  {id:'bug149-inbox-retry',...releaseNotificationFix,type:'feature',typeLabel:'新增功能',title:'通知加载失败时可直接重试',summary:'家宅回执暂时无法读取时，点击「重新加载」即可重试。',details:[]},
  {id:'bug149-inbox-read',...releaseNotificationFix,type:'improve',typeLabel:'功能优化',title:'已读操作有了失败提示',summary:'单条或全部已读未能确认时，页面会提示重试并重新核对未读状态。',details:[]},
  {id:'bug149-inbox-owner',...releaseNotificationFix,type:'refactor',typeLabel:'模块调整',title:'通知列表和红点跟随当前账号',summary:'换号或退出时清空上个账号的通知和未读提示。',details:[]},
  {id:'req203-visitor-preview',...releaseHousingReview,type:'feature',typeLabel:'新增功能',title:'家宅作品发布前可预览',summary:'上传截图后，先用访客视角核对署名、图片顺序、家具用量和蓝图权限，再决定是否发布。',details:[]},
  {id:'req203-first-work',...releaseHousingReview,type:'improve',typeLabel:'功能优化',title:'家宅分享更方便了',summary:'还没有作品时可直接开始创作或去图鉴找灵感。作品列表标明蓝图能否复制，作者可直接查看公开页或撤回为草稿。',details:[]},
  {id:'req216-applied',...releaseHousingReview,type:'fix',typeLabel:'修复BUG',title:'访问统计标明图表实际对应的查询条件',summary:'切换条件后提示待查询。临时查询失败时保留上次结果，避免误读统计时段。',details:[]},
  {id:'req216-blue-news',...releaseHousingReview,type:'refactor',typeLabel:'模块调整',title:'访问统计可单独筛选官方蓝帖',summary:'网站管理员可查看蓝帖的访问趋势和流量来源，注册人数仍按全站统计。',details:[]},
  {id:'req226-home-news-15',...releaseNewsCoverage,date:'2026-12-12',type:'improve',typeLabel:'功能优化',title:'首页可直接阅读最近 15 条官方蓝帖',summary:'首页按发布时间列出两服的最新公告和蓝帖，点标题可查看全文。',details:[]},
  {id:'bug146-ptr-editions',...releaseNewsCoverage,date:'2026-12-12',type:'fix',typeLabel:'修复BUG',title:'补齐 PTR 开发说明、测试排期与官方回复',summary:'临界蚀刻的开发说明和后续修订、团本与地下城测试安排、装备反馈征集均按原楼层提供中文全文。',details:[]},
  {id:'req175-two-stage',...releaseBannerMetrics,date:'2026-12-11',type:'improve',typeLabel:'功能优化',title:'职业测试新增结局后的玩法偏好探索',summary:'走完六幕护送故事，可以按实际选择查看职业推荐，或再回答五道偏好题。同页展开相近专精，自选手记制作邀请卡。',details:[]},
  {id:'req213-halls',...releaseBannerMetrics,date:'2026-12-08',type:'feature',typeLabel:'新增功能',title:'排行榜可查看全球与国服名人堂',summary:'查看烈毒之渊的史诗公会名次、服务器与完成时间。',details:[]},
  {id:'req216-registration-counts',...releaseBannerMetrics,date:'2026-12-08',type:'improve',typeLabel:'功能优化',title:'访问统计增加近3天、注册人数与职业手记邀请流量',summary:'按所选时段核对新增注册、邀请浏览与访客，明细卡内可滚动查看全部条目。',details:[]},
  {id:'req224-replay',version:'待发布',date:'2026-12-16',type:'feature',typeLabel:'新增功能',title:'灭团研究所限超管内测',summary:'手动模拟存活和正常发挥对击杀缺口的影响，查看最少补救组合。',details:['功能优化 · 团队、个人和四语视图共享结果','修复BUG · 切回页面保留复盘内容，显示致死技能和死前受击','模块调整 · 分析排队与考勤同步独立']},
  {id:'req227-auth-compat',...releaseNov28,date:'2026-12-06',type:'fix',typeLabel:'修复BUG',title:'补齐跨标签会话及只读通知身份边界',summary:'避免注册确认覆盖另一标签页的账号。缺少安全会话协调能力时保留现有登录，邮箱验证、改密和找回提示使用新版浏览器。',details:['本人通知RPC保留已验真的调用者身份，表写代理授权保持原边界；新增最终隔离集成合同及上线前操作单，真实SMTP与生产门禁仍待验收。']},
  {id:'req227-auth-email',...releaseNov28,date:'2026-12-06',type:'feature',typeLabel:'新增功能',title:'注册邮箱验证与找回密码进入验收',summary:'新注册验证邮箱后进入网站；找回密码可通过注册邮箱设置新密码。当前处于隔离验收，生产尚未开放。',details:[]},
  {id:'req227-auth-feedback',...releaseNov28,date:'2026-12-06',type:'improve',typeLabel:'功能优化',title:'改密时显示所需验证与退出结果',summary:'按会话状态提示邮箱重新认证，重发有倒计时。密码修改成功后若退出未完成，可单独重试退出。',details:[]},
  {id:'req227-auth-session',...releaseNov28,date:'2026-12-06',type:'fix',typeLabel:'修复BUG',title:'待验证注册与恢复流程不再提前切换账号',summary:'未验证注册不会进入个人资料；恢复另一账号时保留当前登录。修复迟到会话与初始化失败后的重试。',details:[]},
  {id:'req227-auth-modules',...releaseNov28,date:'2026-12-06',type:'refactor',typeLabel:'模块调整',title:'认证邮件使用四份独立中文模板',summary:'注册确认、改密重新认证、找回密码与改密成功提醒分别维护，统一魔兽管家品牌。',details:[]},
  {id:'req226-banner-metrics',...releaseBannerMetrics,type:'feature',typeLabel:'新增功能',title:'按活动核对首页曝光与点击',summary:'网站管理的访问统计按活动、发布版本和展示顺序列出曝光与点击，沿用查询时段及排除本人筛选。',details:[]},
  {id:'req226-banner-links',...releaseBannerMetrics,type:'improve',typeLabel:'功能优化',title:'首页站外活动注明新窗口打开',summary:'横幅显示目标域名与打开方式，手机上的活动切换按钮也更容易点选。',details:[]},
  {id:'req226-banner-exposure',...releaseBannerMetrics,type:'fix',typeLabel:'修复BUG',title:'返回首页后重新计时活动曝光',summary:'横幅在前台连续可见至少一半满一秒才计入曝光。同一次打开中，同一版活动只计一次。',details:[]},
  {id:'req225-ptr-pins',...releaseNewsCoverage,type:'improve',typeLabel:'功能优化',title:'官方蓝帖跟踪 PTR 置顶主题',summary:'除最近八个活跃主题外，也跟踪暴雪置顶的测试排期和开发说明。官方后续回复完成中文翻译后可在 PTR 测试前瞻中阅读。',details:[]},
  {id:'bug146-official-posts',...releaseNewsCoverage,type:'fix',typeLabel:'修复BUG',title:'补认魔兽开发者的测试回复',summary:'采集器可识别暴雪论坛的魔兽开发者身份。国服内容更新说明也可根据官方导语确认服别。',details:[]},
  {id:'bug145-home-landing',...releaseHomeLanding,type:'fix',typeLabel:'修复BUG',title:'公会成员打开主站时进入首页',summary:'从主域名进入即可看到首页推荐、职业测试和官方蓝帖。公会仪表盘和考勤书签仍可直达。',details:[]},
  {id:'req225-ptr',...releasePtrAndLibrary,type:'feature',typeLabel:'新增功能',title:'官方蓝帖新增 PTR 测试前瞻',summary:'按内容类型查看暴雪测试帖，阅读中文套装说明与 PvP 旅程，并对照同一主题的国服公告。',details:[]},
  {id:'req226-inline-library',...releasePtrAndLibrary,type:'improve',typeLabel:'功能优化',title:'在网站管理直接维护素材与版本',summary:'点击「素材与版本」即可查看资源、保存草稿、上传素材和查看发布版本。',details:[]},
  {id:'req225-chinese-release',...releasePortalPatch,type:'improve',typeLabel:'功能优化',title:'美服蓝帖译完再发布',summary:'从首页或分享链接打开已发布蓝帖，即可阅读中文标题和全文，也能对照英文原文。',details:[]},
  {id:'req175-journey-art',...releasePortalPatch,type:'improve',typeLabel:'功能优化',title:'沿药车的行程逐页换景',summary:'从铜哨失窃、车尾争箱到木桥夺回药瓶，左页随每次抉择切换对应插画。',details:[]},
  {id:'req226-report-ticket',...releasePortalPatch,type:'feature',typeLabel:'新增功能',title:'家宅举报可按工单号追踪',summary:'每条举报显示固定编号、举报人、被举报内容和处理记录。',details:[]},
  {id:'req226-home-detail',...releasePortalPatch,type:'improve',typeLabel:'功能优化',title:'从时光徽章卡展开完整走势图',summary:'首页简介改为现有玩法，功能卡的跳转箭头移至右下角。',details:[]},
  {id:'req226-report-layout',...releasePortalPatch,type:'fix',typeLabel:'修复BUG',title:'举报内容与处理表单分区显示',summary:'进入家宅举报默认列出全部工单，可以切换处理状态。',details:[]},
  {id:'req226-admin-panels',...releasePortalPatch,type:'refactor',typeLabel:'模块调整',title:'在网站管理直接查看统计、维护游戏数据',summary:'从左栏选择栏目即可操作，返回首页统一使用主导航。',details:[]},
  {id:'req225-blue-news',...releasePortal,type:'feature',typeLabel:'新增功能',title:'在魔兽管家读官方蓝帖',summary:'按正式服、无限服和公告来源筛选。文章保留官方原文链接，有中文译文的蓝帖可以展开英文对照。',details:['首页展示最新八篇。阅读正文后可以点赞、评论，未发出的评论草稿保存在当前浏览器。']},
  {id:'req226-home-cards',...releasePortal,type:'improve',typeLabel:'功能优化',title:'从首页进入常用工具',summary:'职业与专精测试固定在第一张卡。时光徽章卡展示行情和走势，家宅房屋入口可以进入图鉴和分享。',details:[]},
  {id:'req226-admin',...releasePortal,type:'refactor',typeLabel:'模块调整',title:'首页活动、功能卡与举报进入网站管理',summary:'网站超管可以安排横幅、调整展示顺序和时间，并从同一入口查看访问统计和家宅举报。',details:[]},
  {id:'req226-access-hint',...releasePortal,type:'fix',typeLabel:'修复BUG',title:'首页正确提示哪些入口需要加入公会',summary:'更新日志可直接阅读，数据中心归入网站管理。首页的加入公会提示只列出公会功能。',details:[]},
  {id:'req175-six-acts',...releaseMistJourney,type:'improve',typeLabel:'功能优化',title:'陪药车走完六幕，再翻开职业手记',summary:'从装车、认药到桥头接应，每幕有四种行动。六次选择一起与 40 个专精比对，赶车人会记下你沿途做过的事。',details:['六幕各有一幅行旅插画，切幕时以墨迹显影过渡，右页直接呈现新正文和选项。六幕共用固定画幅，手机可滑动阅读选项。','结局可以同时翻阅主推荐与相近专精，返回前一幕可改写自己的选择。','40 张手记里的人物都能在《魔兽世界》找到出处。点开人物资料，可查看与专精相关的任务、战役或神器来历。']},
  {id:'bug144-roster-inspect',...releaseRosterInspect,type:'fix',typeLabel:'修复BUG',title:'团队专精读取结束后再保存阵容',summary:'插件会重试未读的在线队友；导入仍缺少专精时，可重新读取或逐人确认。',details:[]},
  {id:'req175-public-story',...releaseTrial,type:'feature',typeLabel:'新增功能',title:'在一段冒险中测出你的职业专精',summary:'免登录体验《雾中的车辙》。一路护送药车，结尾从 40 个专精里找到与你的行动相近的结果。',details:[]},
  {id:'req175-public-share',...releaseTrial,type:'improve',typeLabel:'功能优化',title:'把职业手记带回群里',summary:'可选填昵称，保存或复制带二维码的卡图。朋友扫码能读到你的手记，再开始自己的故事。',details:[]},
  {id:'req175-sources',...releaseTrial,type:'fix',typeLabel:'修复BUG',title:'在手记里直接核对勇士与任务出处',summary:'部分外部人物页面在国内网络打不开，现可展开中文勇士和任务记录。',details:[]},
  {id:'req175-entries',...releaseTrial,type:'refactor',typeLabel:'模块调整',title:'从首页卡片或第二个导航入口进入测试',summary:'首次打开由说书人介绍玩法，分享链接直接翻到对应结果。',details:[]},
  {id:'req221-admin',...releaseResourceAdmin,type:'feature',typeLabel:'新增功能',title:'统一管理字体、家具与品牌素材',summary:'网站超管可在访问统计右侧管理资源，编辑家具完整资料，上传图片和模型，保存草稿后预览并发布。',details:[]},
  {id:'req221-bindings',...releaseResourceAdmin,type:'improve',typeLabel:'功能优化',title:'更换家具图片和模型后直接发布生效',summary:'资源对应关系随资料统一保存。新增、替换或解绑后发布即可更新前台，字体样张和安装源也按版本同步。',details:[]},
  {id:'req221-history',...releaseResourceAdmin,type:'fix',typeLabel:'修复BUG',title:'下架家具仍保留原方案和作品用量',summary:'目录移除保留历史资料与稳定编号，旧方案可辨认已移除家具，发布回退先核对保留文件。',details:[]},
  {id:'req221-release',...releaseResourceAdmin,type:'refactor',typeLabel:'模块调整',title:'资料、资源绑定和发布版本统一维护',summary:'草稿与公开目录分开，上传可恢复，发布可回退，历史版本和固定素材受到引用保护。',details:[]},
  {id:'req222-icon-service',...releaseItemIcons,type:'feature',typeLabel:'新增功能',title:'装备图标支持本站缓存',summary:'副本掉落、装备分配及拾取记录通过同一图标服务加载，并保留加载失败时的占位图。',details:[]},
  {id:'req222-icon-speed',...releaseItemIcons,type:'improve',typeLabel:'功能优化',title:'减少首次浏览装备图标的等待',summary:'常用图标在服务端提前获取，重复访问复用缓存，浏览器无需逐张直连外部图源。',details:[]},
  {id:'bug143-icon-loading',...releaseItemIcons,type:'fix',typeLabel:'修复BUG',title:'修复小图标仍长时间加载的问题',summary:'统一装备列表中的图标地址，修正部分列表仍直接请求外部图源的加载链路。',details:[]},
  {id:'req222-icon-cache',...releaseItemIcons,type:'refactor',typeLabel:'模块调整',title:'图标加载集中管理',summary:'图标请求共用缓存和失败处理，装备数据、原有筛选与列表布局保持。',details:[]},
  {id:'req220-versioned-resources',...releaseResources,type:'feature',typeLabel:'新增功能',title:'字体与家宅素材支持独立版本维护',summary:'字体原件、家具图片与 3D 模型可由独立素材服务提供，现有页面入口和资源网址继续可用。',details:[]},
  {id:'req220-resource-recovery',...releaseResources,type:'improve',typeLabel:'功能优化',title:'维护时按需获取字体和家宅素材',summary:'素材与网站代码分开管理，维护时可按需获取所需资源，避免重复传输完整素材。',details:[]},
  {id:'req220-resource-guards',...releaseResources,type:'fix',typeLabel:'修复BUG',title:'修复维护检查中的漏检',summary:'补齐资源文件命名和暂存读取失败时的检查，避免检查未完成却被视为通过。',details:[]},
  {id:'req220-resource-boundary',...releaseResources,type:'refactor',typeLabel:'模块调整',title:'统一素材版本与许可记录',summary:'素材按固定版本管理，保留来源和许可说明，字体应用、家具图片及模型预览沿用现有流程。',details:[]},
  {id:'req216-traffic',...releaseTraffic,type:'improve',typeLabel:'功能优化',title:'分享工具链接时可标记来源',summary:'首页、战术规划器、字体管理器等入口支持 QQ、微信、NGA 和哔哩哔哩的推广链接。',details:[]},
  {id:'bug142-font-preview',...releaseFontPreview,type:'fix',typeLabel:'修复BUG',title:'字体样张使用游戏字体文件的默认字重',summary:'任务正文、姓名及数字预览按字体原件排印。检查角色名时，缺字旁会标出字码及是否属于简繁常用字表。',details:[]},
  {id:'req217-home-description',...releaseFontPreview,type:'improve',typeLabel:'功能优化',title:'首页搜索简介补充团队战术和玩家工具',summary:'首页摘要列出按阵容排站位与减伤、查榜、查家具和换字体，并注明角色档案馆和双向招募仍在规划中。',details:[]},
  {id:'bug140-font-originals',...releaseFontSlots,type:'fix',typeLabel:'修复BUG',title:'字库里的每款字体都能在站内应用',summary:'简中、繁中和外文共 267 款字体都随站提供完整原件，点击应用后自动校验并写入所选文件。',details:[]},
  {id:'bug141-font-slots',...releaseFontSlots,type:'improve',typeLabel:'功能优化',title:'应用前看清哪些游戏文字会一起变',summary:'按客户端字体文件显示用途。正式服简中分别列出中文界面、世界姓名和任务共用的文件，以及聊天和提示正文共用的文件。',details:[]},
  {id:'req217-search-intro',...releaseSearchIntro,type:'improve',typeLabel:'功能优化',title:'从首页了解魔兽管家的玩法与规划',summary:'首页和搜索摘要介绍角色心愿、公会战术与战报、家宅分享，也说明了角色档案馆和固定团双向招募的规划。',details:[]},
  {id:'req215-chinese-library',...releaseFonts,type:'improve',typeLabel:'功能优化',title:'字体库扩充，按简中、繁中和外文选字体',summary:'新增字体归入原有语种分类。可按 Word 常用字体名搜索，查看实际字体、简繁常用字覆盖和游戏场景预览。选好办公字体即可从本站应用到游戏。',details:[]},
  {id:'req219-kill-positions',...releaseStages,type:'feature',typeLabel:'新增功能',title:'在乌拉特克站位图对照公开击杀',summary:'双廊首次破盾可在游戏地图查看站位热区，前两块碎台可查看相对于施法首领的分布。按职责筛选，点选区域即可核对人数、击杀场数及来源回放。',details:[]},
  {id:'req219-position-target',...releaseStages,type:'fix',typeLabel:'修复BUG',title:'双廊搬蛋和碎台分工对到具体目标',summary:'双廊逐枚标出小蛋、搬运人和携带状态，分工图可放大左右两侧。碎台的接毒位、泡罩和转火目标会带动对应队员的预排位置。',details:[]},
  {id:'req219-stage-formation',...releaseStages,type:'feature',typeLabel:'新增功能',title:'按本团阵容生成乌拉特克全程站位',summary:'首轮盘卷之后可继续排第二轮蛋、双廊、转阶段和四块碎台。各阶段可选分支、拖动单位、对调职责，保存和导出沿用同一份名单。',details:[]},
  {id:'req219-stage-brief',...releaseStages,type:'improve',typeLabel:'功能优化',title:'按阶段发图和复制个人作业',summary:'分工页可核对本阶段各步站位，下载含地图和名单的长图，或复制某位团员的作业。旧首轮模板仍可载入使用。',details:[]},
  {id:'req219-roster-sources',...releaseRoster,type:'feature',typeLabel:'新增功能',title:'从插件或一场 WCL 战斗导入出战名单',summary:'魔兽管家插件可保存多套团队配置，复制到规划器即可使用。也可粘贴公开 WCL 链接，选择一场战斗核对姓名、服务器、职业和专精。',details:[]},
  {id:'req219-roster-diff',...releaseRoster,type:'improve',typeLabel:'功能优化',title:'换人前核对名单差异，换人后重排分工',summary:'导入预览列出上场、下场和切专精的成员。确认后，站位和技能轮次按新阵容重算，缺少人选的位置留待团长补充。',details:[]},
  {id:'req219-target-rules',...releaseRoster,type:'fix',typeLabel:'修复BUG',title:'技能筛选自动带出固定作用对象',summary:'选中打断时自动显示敌方，移除打断后恢复可选范围。驱散和牵引等可有不同对象的效果继续按技能筛选。',details:[]},
  {id:'req219-team-example',...releaseRoster,type:'refactor',typeLabel:'模块调整',title:'规划器保留我的团队和一个演示示例',summary:'名单录入集中在插件与 WCL 两个入口。旧版魔兽管家名单备份可继续恢复。',details:[]},
  {id:'req219-feedback-import',...releaseFeedback3,type:'feature',typeLabel:'新增功能',title:'从名单截图核对出战阵容',summary:'可粘贴或选择截图，在浏览器内框选角色名，核对名字并补选专精。团长可单独添加本团替补，再生成开荒站位。',details:[]},
  {id:'req219-feedback-brief',...releaseFeedback3,type:'improve',typeLabel:'功能优化',title:'把两击站位和个人分工一起发给队友',summary:'首轮盘卷分工页可切换两次冲击，拖动姓名对调轮次并保存。下载的团队长图带有团长调整后的地图、两组名单和口令。',details:[]},
  {id:'req215-feedback-start',...releaseFeedback3,type:'fix',typeLabel:'修复BUG',title:'打开字体管理器即可查看游戏预览',summary:'首次打开先显示游戏场景。字体样张按需加载，网络中断时可以在页面重试。',details:[]},
  {id:'req219-feedback-skills',...releaseFeedback3,type:'refactor',typeLabel:'模块调整',title:'按技能作用核对团队安排',summary:'团队轴可按减伤、提高生命上限、概率规避或伤后抬血等作用筛选。打断与控制在独立轮次中安排。首页同步更新工具介绍。',details:[]},
  {id:'req219-raid-planner',...releaseNov30,type:'feature',typeLabel:'新增功能',title:'按出战名单生成乌拉特克首轮站位图',summary:'从首页打开战术规划器，导入团队配置，即可查看史诗乌拉特克第一阶段首轮幽魂盘卷的找蛋分区、进罩与两击分摊。团长可拖动单位、放置地标或从空白模板开始。',details:[]},
  {id:'req219-egg-playback',...releaseNov30,type:'improve',typeLabel:'功能优化',title:'逐步播放搬蛋，核对两击实际分工',summary:'推演中可看到硬化盾、搬运人身上的蛋和孵出的敌人。调整团员站位后，可核对谁会错过分摊、哪两名持蛋人相距过近，再把分区和轮次发给队友。',details:[]},
  {id:'req219-egg-positions',...releaseNov30,type:'fix',typeLabel:'修复BUG',title:'修正首轮卵位与响尾两侧分摊位置',summary:'地面卵采用一把实战的随机落点作为示例。两个分摊圈跟随血腥响尾的位置，拾起的蛋跟随搬运人，留在圈外的搬运人继续持蛋。',details:[]},
  {id:'req219-shared-plans',...releaseNov30,type:'refactor',typeLabel:'模块调整',title:'站位模板和当晚出团方案可分别保存',summary:'一套站位模板可供不同阵容复用。要让队友接手调整，可导出含名单的方案文件；要开打前核对分工，可复制个人作业或下载站位图。',details:[]},
  {id:'bug136-page-headings',...releaseNov28,type:'fix',typeLabel:'修复BUG',title:'用读屏工具更容易定位当前栏目',summary:'打开首页、家宅图鉴或排行榜时，可以直接读到当前页面的主标题。首页入口的装饰图标由旁边的文字说明，反馈二维码保留扫码用途说明。',details:[]},
  {id:'personal-archive-visibility',...releaseNov28,type:'feature',typeLabel:'新增功能',title:'换个视角看自己的角色',summary:'在个人档案选择一位展示角色，切换本人、本会团员和访客，核对各自能看到什么。展示角色可随时撤下。',details:[]},
  {id:'personal-archive-assets',...releaseNov28,type:'improve',typeLabel:'功能优化',title:'从我的资产接着改家宅方案',summary:'每份方案直接列出家具种数和件数。点进原方案单调整用量，保存后返回即可看到新数量。团队记录可按当前公会查看已认领角色的心愿和已获装备。',details:[]},
  {id:'personal-archive-settings',...releaseNov28,type:'fix',typeLabel:'修复BUG',title:'手动登记的角色也可独立设置展示',summary:'站点已允许的来源可以直接保存展示选择，设置个人名片无需配置 WCL 回调。',details:[]},
  {id:'personal-archive-guilds',...releaseNov28,type:'refactor',typeLabel:'模块调整',title:'入会、切会与角色认领集中在一个入口',summary:'在「公会与认领」用邀请码入会、切换公会或管理认领申请。退出最后一个公会后，个人角色和家宅方案继续保留。',details:[]},
  {id:'req218-font-editions',version:releaseNov27.version,date:'2026-11-28',type:'feature',typeLabel:'新增功能',title:'为不同游戏版本分别选字体',summary:'打开字体管理器即可看到游戏版本入口。只选过正式服目录时，也可以直接点无限服或怀旧服，选择游戏总目录后进入对应版本。应用和恢复只影响当前版本，下次打开会记住上次的选择。',details:[]},
  {id:'bug134-font-directory',...releaseNov27,type:'fix',typeLabel:'修复BUG',title:'字体管理器可以接着用上次的游戏目录',summary:'授权和刷新按钮以亮金色标出。选择游戏总目录后可看到当前正式服目标及同时识别到的其他版本。直接应用字体会沿用已记住的目录，页首可返回魔兽管家首页。',details:[]},
  {id:'req215-fonts',...releaseNov27,type:'feature',typeLabel:'新增功能',title:'从顶部导航打开国服字体管理器',summary:'预览任务、姓名板、战斗数字和聊天字体，输入角色名检查缺字。在支持的浏览器里选择游戏目录后，可按用途应用字体或恢复原文件。',details:[]},
  {id:'req217-search',...releaseNov27,type:'improve',typeLabel:'功能优化',title:'家宅图鉴和国服排行榜有了独立网址',summary:'打开或收藏对应网址，即可直接进入图鉴或排行榜。以前分享的链接也可以继续使用。',details:[]},
  {id:'req216-analytics',version:'v3.2.0',date:'2026-11-27',type:'improve',typeLabel:'功能优化',title:'访问统计支持按时间查看来源',summary:'管理员可查看各来源每小时、每天、每周或每月的浏览量与访客数。事件排行改用中文名称。',details:[]},
  {id:'req213-load',version:'v3.2.0',date:'2026-11-26',type:'improve',typeLabel:'功能优化',title:'更快打开国服排行榜',summary:'首次打开时同步读取榜单和筛选资料，五分钟内回看同一榜单可直接看到成绩。后台更新近期成绩时保留原读取时间。',details:[]},
  {id:'bug133-member-role-preview',version:'v3.2.0',date:'2026-11-26',type:'fix',typeLabel:'修复BUG',title:'分配成员角色时直接查看完整权限',summary:'打开「分配角色」即可查看这名成员当前角色的权限。切换备选角色可预览授权，点击「保存分配」后生效。',details:[]},
  {id:'req214-recruit',version:'v3.2.0',date:'2026-11-25',type:'feature',typeLabel:'新增功能',title:'同一职业可同时招募多个专精',summary:'一条需求可勾选多个职责和专精。勾选战士的坦克职责会自动选中防护，输出专精可按需勾选。',details:[]},
  {id:'req214-priorities',version:'v3.2.0',date:'2026-11-25',type:'improve',typeLabel:'功能优化',title:'一眼区分招募需求度',summary:'招募卡用三档刻度和颜色区分高、中、低需求。',details:[]},
  {id:'bug132-guild-refresh',version:'v3.2.0',date:'2026-11-25',type:'fix',typeLabel:'修复BUG',title:'切回成员权限页时保留成员名单',summary:'修复点击刷新与切回标签页同时发生时，成员列表偶尔无法显示的问题。',details:[]},
  {id:'req214-permissions',version:'v3.2.0',date:'2026-11-25',type:'refactor',typeLabel:'模块调整',title:'从公会大厅直接打开成员权限',summary:'从公会资料、公会战报旁边的国王棋子入口，可查看公会身份与授权。',details:[]},
  {id:'bug131-role-names',version:'v3.2.0',date:'2026-11-25',type:'fix',typeLabel:'修复BUG',title:'公会角色名称完整显示',summary:'修复成员列表和分配窗口中「团员」等中文角色名偶尔出现乱码的问题。「分配角色」悬停呈金色，「移除」悬停呈红色。',details:[]},
  {id:'req191-roles',version:'v3.2.0',date:'2026-11-25',type:'feature',typeLabel:'新增功能',title:'给公会创建自己的角色',summary:'会长在公会资料的成员权限中创建角色、选择棋子，并把角色分配给成员。',details:[]},
  {id:'req191-grants',version:'v3.2.0',date:'2026-11-25',type:'improve',typeLabel:'功能优化',title:'按公会分工开放操作',summary:'可以单独开放招募、录像、考勤或分配等操作。公会编辑默认可编辑内部招募卡，绑定公会 WCL 默认由会长负责。',details:[]},
  {id:'req191-roster-badges',version:'v3.2.0',date:'2026-11-25',type:'fix',typeLabel:'修复BUG',title:'成员权限页现在能找到角色设置',summary:'从公会资料进入即可查看角色权限，成员行也会显示对应的棋子和角色名称。',details:[]},
  {id:'req191-badges',version:'v3.2.0',date:'2026-11-25',type:'refactor',typeLabel:'模块调整',title:'公会身份与游戏角色对应展示',summary:'成员管理通过角色认领人显示公会身份，同一账号认领的角色沿用同一枚徽记。',details:[]},
  {id:'req213-rankings',version:'v3.2.0',date:'2026-11-25',type:'feature',typeLabel:'新增功能',title:'在魔兽管家查看国服排行榜',summary:'从顶部「排行榜」查询本服大秘境队伍成绩，或切换五种 PvP 赛制，查看玩家评分与战绩。',details:[]},
  {id:'req212-card-save',version:'v3.2.0',date:'2026-11-25',type:'feature',typeLabel:'新增功能',title:'在公会档案保存招募卡',summary:'会长可填写固定活动时间、招募专精、团队约定和团本进度。团员在公会资料页就能看到最近保存的安排。',details:[]},
  {id:'req212-card-contact',version:'v3.2.0',date:'2026-11-25',type:'improve',typeLabel:'功能优化',title:'团员可以查到招募负责人',summary:'会长可填写负责招募的人的微信、QQ 等联络方式。所有已填写的联系方式仅本公会成员可查。',details:[]},
  {id:'req212-card-revision',version:'v3.2.0',date:'2026-11-25',type:'fix',typeLabel:'修复BUG',title:'保留招募卡的保存结果',summary:'刷新后可重新打开已保存的招募卡。如果另一窗口已经改过，页面会提示读取最新版本，本次填写的内容会先保留。',details:[]},
  {id:'req212-card-internal',version:'v3.2.0',date:'2026-11-25',type:'refactor',typeLabel:'模块调整',title:'招募安排归入公会资料',summary:'招募卡沿用本公会的介绍和装备分配制度。游客打开档案会得到登录提示，已登录但尚未入会时可以加入或创建公会。',details:[]},
  {id:'req212-intro-editor',version:'v3.2.0',date:'2026-11-24',type:'feature',typeLabel:'新增功能',title:'给公会介绍排版',summary:'会长可直接设置小标题、引用、加粗、斜体和列表。保存后，团员在公会资料页即可看到同样的排版。',details:[]},
  {id:'req212-wcl-link',version:'v3.2.0',date:'2026-11-24',type:'feature',typeLabel:'新增功能',title:'从资料页打开已绑定的 WCL 公会主页',summary:'绑定完成后，公会成员可直接打开对应公会的日志主页。',details:[]},
  {id:'req212-profile',version:'v3.2.0',date:'2026-11-24',type:'improve',typeLabel:'功能优化',title:'在公会资料页直接编辑介绍和分配制度',summary:'会长可以就地修改、取消和保存。团员可以查看公会介绍、分配制度和认领方式。',details:[]},
  {id:'req212-read',version:'v3.2.0',date:'2026-11-24',type:'fix',typeLabel:'修复BUG',title:'回到公会资料时刷新当前介绍',summary:'会长修改资料后，其他成员下次进入资料页即可看到新内容。读取失败时可在原处重试。',details:[]},
  {id:'req212-entry',version:'v3.2.0',date:'2026-11-24',type:'refactor',typeLabel:'模块调整',title:'公会档案先看资料，再看战报',summary:'从顶栏进入公会档案，侧栏第一项是公会资料，第二项是公会战报。原有战报链接仍可直达。',details:[]},
  {id:'req211-navigation',version:'v3.2.0',date:'2026-11-24',type:'feature',typeLabel:'新增功能',title:'在「公会」看战报，在「个人档案」管角色',summary:'打开公会就能查看已发布的战报、团本进度与里程碑。有编辑权限的成员可从活动写战报。角色和认领都能从顶栏的个人档案进入。',details:[]},
  {id:'req211-token',version:'v3.2.0',date:'2026-11-24',type:'improve',typeLabel:'功能优化',title:'悬停时光徽章就能读走势',summary:'把鼠标移到顶栏价格上即可查看曲线，点区间统计可看高低价。问题反馈在徽章左侧。',details:[]},
  {id:'req211-indicators',version:'v3.2.0',date:'2026-11-24',type:'fix',typeLabel:'修复BUG',title:'标签下的金线切换更柔和',summary:'鼠标移入和移出时金线渐显、渐隐。当前页持续高亮，开启减少动态效果后立即切换。',details:[]},
  {id:'req211-account',version:'v3.2.0',date:'2026-11-24',type:'refactor',typeLabel:'模块调整',title:'账号设置与通知收进头像菜单',summary:'点自己的头像即可打开账号设置、查通知或退出。当前版本号可在更新日志页头查看。',details:[]},
  {id:'req208-home-signature',version:'v3.2.0',date:'2026-11-23',type:'feature',typeLabel:'新增功能',title:'桌面首页添上 WB 字标',summary:'首页左下角印上取自魔兽管家盾徽的 WB 连写字样，窄屏收起。',details:[]},
  {id:'req208-home-entries',version:'v3.2.0',date:'2026-11-23',type:'improve',typeLabel:'功能优化',title:'首页图鉴与掉落入口换上暗铁金边图标',summary:'从图鉴书、战利品宝箱和炉石屋徽，可以辨认家宅图鉴、副本掉落和家宅分享。',details:[]},
  {id:'req208-nav-shield',version:'v3.2.0',date:'2026-11-23',type:'fix',typeLabel:'修复BUG',title:'修正导航盾徽周围的深色方块',summary:'金色盾徽现在直接透出导航栏底色。',details:[]},
  {id:'req208-brand-reuse',version:'v3.2.0',date:'2026-11-23',type:'refactor',typeLabel:'模块调整',title:'公会公开战报沿用主站盾徽',summary:'主站与公开战报页使用同一枚透明品牌标志。',details:[]},
  {id:'req190-fight-honors',version:'v3.2.0',date:'2026-11-23',type:'feature',typeLabel:'新增功能',title:'把开荒录像和成就留在那一次击杀上',summary:'会长和公会编辑可以在战报中添加 B 站视角、登记有凭据的成就。访客能在公会里程碑观看录像，在赛季荣誉查看获得者和对应战斗。',details:[]},
  {id:'req190-guild-battle',version:'v3.2.0',date:'2026-11-23',type:'feature',typeLabel:'新增功能',title:'团长可以发布公会战报',summary:'在活动详情打开「战斗日志 → 公会战报」，核对首领击杀、填写团长寄语后保存草稿或发布。发布后可复制链接，也可撤回。',details:[]},
  {id:'req190-public-home',version:'v3.2.0',date:'2026-11-23',type:'improve',typeLabel:'功能优化',title:'从仪表盘进入公会公开主页',summary:'最近活动卡片提供公会主页入口，访客可查看已发布的战报和里程碑。',details:[]},
  {id:'req190-battle-edits',version:'v3.2.0',date:'2026-11-23',type:'fix',typeLabel:'修复BUG',title:'战报校对提示多人修改冲突',summary:'另一位管理者已经保存时，编辑面板提示重新读取，保留当前输入供核对。',details:[]},
  {id:'req190-battle-privacy',version:'v3.2.0',date:'2026-11-23',type:'refactor',typeLabel:'模块调整',title:'战报与内部考勤分开保存',summary:'公开页展示已发布的战绩与寄语。管理员可在独立面板校对日志，回到活动详情继续填写考勤。',details:[]},
  {id:'req210-token-topbar',version:'v3.2.0',date:'2026-11-23',type:'improve',typeLabel:'功能优化',title:'切页也能查看时光徽章',summary:'主导航右侧可查国服正式服徽章现价。点开可查看近 1、6、24 小时的走势、高低价与逐次采样报价。',details:[]},
  {id:'req210-cn-token',version:'v3.2.0',date:'2026-11-22',type:'feature',typeLabel:'新增功能',title:'首页可查国服时光徽章金币价',summary:'打开首页即可查看国服正式服每枚时光徽章的金币价、本站读取时间和近期采样走势。价格由网站自动查询，无需登录或进游戏扫描。',details:[]},
  {id:'req176-room-prices-cn',version:'v3.2.0',date:'2026-11-22',type:'improve',typeLabel:'功能优化',title:'在图鉴和方案单查看创始者之角的图纸实价',summary:'乔万·朗摩尔和“芬恩”拉克特出售的 18 张室内图纸已在国服逐张核价。春日、秋日西部荒野谷仓各需 75 社区礼券，其余各需 50 礼券。烈风海岸的售价仍标为参考价。',details:[]},
  {id:'req176-floor-preview',version:'v3.2.0',date:'2026-11-21',type:'feature',typeLabel:'新增功能',title:'多一个房型可以看清地板轮廓',summary:'在家宅图鉴查看 Full_Layout_Rugged_Prn，可以看到从游戏地板模型生成的俯视图。',details:[]},
  {id:'req172-decor-acquisition',version:'v3.2.0',date:'2026-11-21',type:'improve',typeLabel:'功能优化',title:'找佩佩、开宝箱和买画都有了具体线索',summary:'图鉴补上两处公告板的佩佩坐标、六件阿曼尼装饰与艾瑞达斯工作台的开箱地点，以及“舒哈鲁视角”画作的塔罗牌折扣条件。',details:[]},
  {id:'req176-room-merchants',version:'v3.2.0',date:'2026-11-21',type:'fix',typeLabel:'修复BUG',title:'修正 18 张房间设计图的购买地点',summary:'按目标房型列出两个住宅区的实际商人，可直接搜索商人姓名查找房型。',details:[]},
  {id:'req176-room-voucher-reference',version:'v3.2.0',date:'2026-11-21',type:'refactor',typeLabel:'模块调整',title:'房间图纸的礼券参考价注明出处',summary:'图纸详情标明参考价来自国服发布公告还是外服商人记录。当前国服报价待核，参考价仅供查看。',details:[]},
  {id:'req202-source-search',version:'v3.2.0',date:'2026-11-21',type:'feature',typeLabel:'新增功能',title:'知道商人或地区，也能找到家具',summary:'在家宅图鉴搜索商人、地区、任务、成就、声望条件或购买货币，即可查到对应家具。搜索可与现有筛选一起使用。',details:[]},
  {id:'req202-source-card',version:'v3.2.0',date:'2026-11-21',type:'improve',typeLabel:'功能优化',title:'在家具卡片上看见匹配的获取途径',summary:'一件家具可由多个商人出售。搜到其中一位时，卡片直接显示那位商人并标出关键词，点开详情可查看全部途径。',details:[]},
  {id:'bug129-loot-receipt',version:'v3.2.0',date:'2026-11-21',type:'fix',typeLabel:'修复BUG',title:'修复拾取已保存、网页仍提示未确认的问题',summary:'恢复旧缓存后，导入页会逐条核对最新的拾取记录。确实缺少回执时保留原文，可再次提交。',details:[]},
  {id:'bug130-collector-identity',version:'v3.2.0',date:'2026-11-21',type:'refactor',typeLabel:'模块调整',title:'掉落观察与实际拾取沿用同一采集编号',summary:'拾取插件 1.1.1 在重载后继续使用存档中的编号，让同一台电脑记录的掉落与拾取可以互相核对。',details:[]},
  {id:'req209-metric-icons',version:'v3.2.0',date:'2026-11-20',type:'improve',typeLabel:'功能优化',title:'统一家具互动图标',summary:'家具卡片与详情采用 16px 暗铁金边图标。空心爱心在点赞后变为红色实心，星标显示收藏人数，眼形显示浏览次数。',details:[]},
  {id:'req209-structural-models',version:'v3.2.0',date:'2026-11-20',type:'feature',typeLabel:'新增功能',title:'可旋转查看室内建筑构件',summary:'图鉴已接入 21 件室内墙体、门廊与立柱的游戏建筑模型。',details:[]},
  {id:'req209-catalog-models',version:'v3.2.0',date:'2026-11-20',type:'improve',typeLabel:'功能优化',title:'图鉴家具均可旋转查看',summary:'2,295 件家具支持在详情中查看静态 3D 外观，包括壁炉、室内墙体、门廊和立柱。打开详情后点击「3D 预览」即可拖动旋转和缩放。',details:[]},
  {id:'bug128-decor-eye',version:'v3.2.0',date:'2026-11-20',type:'fix',typeLabel:'修复BUG',title:'校正家具浏览量图标',summary:'卡片和详情使用水平对称的眼形，瞳孔居中，与浏览次数对齐。',details:[]},
  {id:'req209-packed-models',version:'v3.2.0',date:'2026-11-20',type:'refactor',typeLabel:'模块调整',title:'统一家具预览与筛选目录',summary:'「可看 3D」筛选与详情按钮使用同一份家具模型目录，共用同一外观的家具复用下载文件。',details:[]},
  {id:'req203-community',version:'v3.2.0',date:'2026-11-20',type:'feature',typeLabel:'新增功能',title:'装修作品可附家具清单、互动和举报',summary:'作者可附上用量及作品标签。读者可核对缺件、点赞、收藏、留言，并在用户中心收到举报回执。',details:[]},
  {id:'req203-discover',version:'v3.2.0',date:'2026-11-20',type:'improve',typeLabel:'功能优化',title:'按风格和近七日热门找装修',summary:'公开作品支持预设和自定义标签筛选，近七日热门按站内实际互动排序。',details:[]},
  {id:'req209-preview-feedback',version:'v3.2.0',date:'2026-11-20',type:'fix',typeLabel:'修复BUG',title:'游戏内预览提示与按钮分行',summary:'点「点击游戏内预览」复制命令，绿色提示游戏内用法。浏览器拦截时可按金色提示手动复制。',details:[]},
  {id:'req209-card-actions',version:'v3.2.0',date:'2026-11-20',type:'refactor',typeLabel:'模块调整',title:'家具收藏统一进入方案单',summary:'图鉴卡片展示点赞、收藏与浏览。新收藏在侧栏方案单标红，数量编辑、保存与导出集中在方案页。',details:[]},
  {id:'req209-model',version:'v3.2.0',date:'2026-11-19',type:'feature',typeLabel:'新增功能',title:'在家具详情中查看 3D 外观',summary:'首批 26 件家具可拖动旋转、缩放和复位。详情也提供可复制到游戏聊天框的预览指令。',details:[]},
  {id:'req209-find',version:'v3.2.0',date:'2026-11-19',type:'improve',typeLabel:'功能优化',title:'按版本、热度和多个标签找家具',summary:'图鉴支持名称、加入游戏版本、点赞和浏览排序，可组合筛选家具标签与已核实的能力。',details:[]},
  {id:'req209-upload',version:'v3.2.0',date:'2026-11-19',type:'fix',typeLabel:'修复BUG',title:'编辑作品时可直接粘贴或拖入截图',summary:'粘贴图片和拖入文件都会追加到截图预览，说明栏仍能正常粘贴文字。',details:[]},
  {id:'req209-plans',version:'v3.2.0',date:'2026-11-19',type:'refactor',typeLabel:'模块调整',title:'加入家具时可直接选择或新建方案单',summary:'在图鉴卡片或详情中选好目标方案即可加入一件，也可以继续快捷加入当前方案。在方案单内调整数量并保存。',details:[]},
  {id:'req203-cover-dots',version:'v3.2.0',date:'2026-11-19',type:'feature',typeLabel:'新增功能',title:'点圆点直达装修截图',summary:'每张截图对应一枚圆点，可以直接选看任意一张。',details:[]},
  {id:'req203-cover-arrows',version:'v3.2.0',date:'2026-11-19',type:'improve',typeLabel:'功能优化',title:'封面箭头改为浮动白色箭头',summary:'透明热区保留翻图操作，箭头用阴影与装修画面区分。',details:[]},
  {id:'req203-cover-open',version:'v3.2.0',date:'2026-11-19',type:'fix',typeLabel:'修复BUG',title:'多图作品也能点主图进入详情',summary:'点公开封面中央即可打开作品，横向拖动仍在列表里浏览。',details:[]},
  {id:'req203-cover-workshop',version:'v3.2.0',date:'2026-11-19',type:'refactor',typeLabel:'模块调整',title:'作者可从已发布作品的封面打开公开页',summary:'「我的作品」里的已发布作品可直接点封面访问，草稿在作者区预览。',details:[]},
  {id:'req208-icons',version:'v3.2.0',date:'2026-11-19',type:'feature',typeLabel:'新增功能',title:'家宅分享入口新增炉石屋徽',summary:'家宅侧栏以屋顶、烟囱和炉石回纹标记装修作品入口。',details:[]},
  {id:'req208-nav',version:'v3.2.0',date:'2026-11-19',type:'improve',typeLabel:'功能优化',title:'团队、家宅和用户中心统一导航图标',summary:'16 个入口采用暗铁金边图标，文字与图标对齐，悬浮和选中时提亮。',details:[]},
  {id:'req208-align',version:'v3.2.0',date:'2026-11-19',type:'fix',typeLabel:'修复BUG',title:'家宅分享文字与同栏入口对齐',summary:'补齐家宅分享缺失的图位后，三个家宅入口的名称从同一位置开始。',details:[]},
  {id:'req208-character',version:'v3.2.0',date:'2026-11-19',type:'refactor',typeLabel:'模块调整',title:'区分角色与装备入口',summary:'用户中心的「我的角色」使用头盔，团队的「装备分配」使用剑盾。',details:[]},
  {id:'req203-card-album',version:'v3.2.0',date:'2026-11-19',type:'feature',typeLabel:'新增功能',title:'家宅作品卡片支持直接翻图',summary:'卡片初始显示作者选定的封面，点击左右两侧或横向拖动可浏览其他装修截图。',details:[]},
  {id:'req203-eight-photos',version:'v3.2.0',date:'2026-11-19',type:'improve',typeLabel:'功能优化',title:'每件家宅作品可配八张截图',summary:'每张原图上限提高至 20 MB。点击缩略图可原位更换，编辑器会标记待保存的图片。',details:[]},
  {id:'req203-explicit-copy',version:'v3.2.0',date:'2026-11-19',type:'fix',typeLabel:'修复BUG',title:'浏览装修时隐藏蓝图原码',summary:'作者开放复制后，访客在作品详情点击按钮即可将蓝图码写入剪贴板。',details:[]},
  {id:'req203-detail-back',version:'v3.2.0',date:'2026-11-19',type:'refactor',typeLabel:'模块调整',title:'作品详情顶部提供返回按钮',summary:'打开详情后，可从截图上方直接返回公开作品。',details:[]},
  {id:'req203-photos',version:'v3.2.0',date:'2026-11-19',type:'feature',typeLabel:'新增功能',title:'家宅作品支持上传装修截图',summary:'作者可上传最多四张图片、挑选封面，访客可从公开作品列表进入详情逐张欣赏。',details:[]},
  {id:'req203-code-options',version:'v3.2.0',date:'2026-11-19',type:'improve',typeLabel:'功能优化',title:'分别设置蓝图公开和一键复制',summary:'作者可选择只展示装修、公开原码，或同时开放一键复制。',details:[]},
  {id:'req203-photo-only',version:'v3.2.0',date:'2026-11-19',type:'fix',typeLabel:'修复BUG',title:'纯截图作品也能发布',summary:'创建装修展示作品时可以留空蓝图码。',details:[]},
  {id:'req203-cover',version:'v3.2.0',date:'2026-11-19',type:'refactor',typeLabel:'模块调整',title:'截图跟随家宅作品的发布状态',summary:'草稿截图仅作者可看。发布后展示封面和图集，撤回后恢复为作者私有。',details:[]},
  {id:'req203-builds',version:'v3.2.0',date:'2026-11-18',type:'feature',typeLabel:'新增功能',title:'家宅分享开放作品发布与蓝图展示',summary:'作者可保存草稿、发布、编辑或撤回作品，并选择是否公开蓝图码。访客可直接打开作品链接。',details:[]},
  {id:'req203-improve',version:'v3.2.0',date:'2026-11-18',type:'improve',typeLabel:'功能优化',title:'作者可以保留私有蓝图',summary:'发布时默认仅展示作品。作者开放蓝图后，访客可从作品页直接复制。',details:[]},
  {id:'req203-fix',version:'v3.2.0',date:'2026-11-18',type:'fix',typeLabel:'修复BUG',title:'移除采购页过期的分享提示',summary:'个人方案单不再提示从购物车发布装修作品。',details:[]},
  {id:'req203-adjust',version:'v3.2.0',date:'2026-11-18',type:'refactor',typeLabel:'模块调整',title:'家宅分享设为独立页面',summary:'个人方案单保留采购与导出，发布草稿和作品管理集中在家宅分享。',details:[]},
  {id:'bug127-fix',version:'v3.2.0',date:'2026-11-18',type:'fix',typeLabel:'修复BUG',title:'家宅获取来源不再重复显示',summary:'图鉴详情和获取清单合并单件家具内完全相同的来源；不同商人、地点、价格及条件仍分别保留。',details:[]},
  {id:'req201-feature',version:'v3.2.0',date:'2026-11-17',type:'feature',typeLabel:'新增功能',title:'家宅方案单导出获取清单',summary:'文字导出可包含图鉴获取来源、区域、条件及单件参考价格，便于照单收集家具。',details:[]},
  {id:'req201-improve',version:'v3.2.0',date:'2026-11-17',type:'improve',typeLabel:'功能优化',title:'简洁清单与获取清单自由切换',summary:'保留多个获取途径；切换覆盖手动修改前先确认，取消后文字保留。',details:[]},
  {id:'req201-fix',version:'v3.2.0',date:'2026-11-17',type:'fix',typeLabel:'修复BUG',title:'来源价格与地区保持分行',summary:'修正原文货币价格补全时吞掉下一行换行的问题，详情与文字清单均保留地区行。',details:[]},
  {id:'req201-refactor',version:'v3.2.0',date:'2026-11-17',type:'refactor',typeLabel:'模块调整',title:'家宅详情与导出共用来源格式',summary:'沿用图鉴来源及货币词表，不改方案保存、图片导出或公会数据。',details:[]},
  {id:'req199-feature',version:'v3.2.0',date:'2026-11-17',type:'feature',typeLabel:'新增功能',title:'拾取观察清单、交易参考与批量分配',summary:'导入时查看观察掉落与拾取差异，批量核对后逐件确认去向；交易作为人工确认参考。',details:[]},
  {id:'req199-improve',version:'v3.2.0',date:'2026-11-17',type:'improve',typeLabel:'功能优化',title:'晚拾取关联与失败重试',summary:'唯一观察候选帮助关联原首领；批量部分失败逐件反馈，重试不会重复创建分配。',details:[]},
  {id:'req199-fix',version:'v3.2.0',date:'2026-11-17',type:'fix',typeLabel:'修复BUG',title:'访问统计按事件类型计数',summary:'PV只计页面浏览，导航只计页签点击；修正结束日零桶影响日均数，导入前刷新活动选项。',details:[]},
  {id:'req199-refactor',version:'v3.2.0',date:'2026-11-17',type:'refactor',typeLabel:'模块调整',title:'观察证据独立保存',summary:'兼容旧导出，采集事实与最终分配分离；所有公会成员可提交，管理者核对与分配。',details:[]},
  {id:'req198-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'装备分配支持无人需求',summary:'确认没人需要时可保存，无需指定获得者。',details:[]},
  {id:'req198-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'无人需求可筛选和重新分配',summary:'保留原始拾取人，之后可修改为已分配。',details:[]},
  {id:'req198-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'防止无人需求保留旧获得者',summary:'切换状态清空获得者，按现有规则撤回心愿已获取标记。',details:[]},
  {id:'req198-refactor',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'复用现有分配状态链路',summary:'不新增数据库结构，不改拾取事实和管理权限。',details:[]},
  {id:'req197-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'分配表主属性颜色标签',summary:'力量红、敏捷绿、智力蓝；副属性改为亮绿色。',details:[]},
  {id:'req197-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'装备分配表更紧凑',summary:'缩小列间留白，保留完整字段及放大的装备名称图标。',details:[]},
  {id:'req197-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'点数不再拆行，操作入口保持可见',summary:'需求与点数同排，窄桌面横滚时操作列固定在右侧。',details:[]},
  {id:'req197-refactor',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'分配表独立列宽规则',summary:'样式仅限分配记录，不改变数据与权限。',details:[]},
  {id:'bug125-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'分配列表显示原始拾取人',summary:'装备名称下方显示原始拾取人及已记录的服务器，可与最终分配对象对照追溯。',details:['未知拾取人明确显示未记录，不使用最终获得者代替。']},
  {id:'bug125-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'放大装备名称和图标，减少重复信息',summary:'图标与名称放大并同排，名称下方不再重复团本和日期；旧拾取分配记录直接补充缺失属性名称。',details:['已有人工录入内容按字段保留，数值仍在图鉴参考详情查看。']},
  {id:'bug125-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'修复详情有属性但分配列表为空',summary:'主、副属性两列与悬浮详情共用物品匹配，未知或多候选不猜测。',details:['没有资料的两列统一显示破折号。']},
  {id:'bug125-refactor',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'列表与详情共用图鉴匹配',summary:'仅补充只读展示，不回写历史分配记录，不增加数据库结构。',details:[]},
  {id:'req196-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'分配列表可悬浮查看装备资料',summary:'鼠标移到装备图标或名称即可查看副本掉落图鉴卡片，也支持键盘聚焦。',details:['本次装等与难度单独展示，图鉴属性保留原始参考档。']},
  {id:'req196-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'装备详情无需离开分配列表',summary:'浮层可移入阅读，长特效完整显示，移开或按Escape关闭。',details:['缺少资料或无法唯一匹配时明确提示，不猜测装备属性。']},
  {id:'bug124-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'关联团员成功后清空批量选择',summary:'确认保存成功后取消列表勾选并收起批量操作栏，失败或取消时保留选择。',details:['公会权限与个人角色认领关系不变。']},
  {id:'req196-refactor',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'装备详情共用副本图鉴卡片',summary:'复用已有卡片渲染、属性色板和品质边框，不新增数据库结构。',details:['仅展示资料，不改动装备分配记录。']},
  {id:'req195-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'团员与主小号共用考勤',summary:'管理者可将同一人的角色关联为团员，新活动每人记录一次考勤。',details:['未认领角色也可关联；实际参战角色可展开查看，换号不重复计人。']},
  {id:'req195-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'WCL按团员核对出勤',summary:'日志中关联角色的参战记录归到同一团员，可补入本场遗漏团员。',details:['重复同步补充参战角色，并保护人工修正；最终保存前仍可核对。']},
  {id:'req195-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'避免闲置小号造成重复缺勤',summary:'新活动按团员统计，未上场小号不再单独记作缺席。',details:['历史活动保留原口径；角色后来改归属，也不重复计算同场出席。']},
  {id:'req195-scope',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'区分团员考勤与角色装备',summary:'新旧考勤口径分别查看，装备、心愿和认领仍归具体角色。',details:['团员关系不改变账号权限；历史转换入口与新结构备份恢复暂未开放。']},
  {id:'req194-feature',version:'v3.2.0',date:'2026-11-16',type:'feature',typeLabel:'新增功能',title:'核对后连续填写分配',summary:'拾取核对面板增加“确认并填写分配”，确认成功后直接打开原分配表单。',details:['仍需明确确认最终获得者；不会把拾取人自动当成最终获得者。']},
  {id:'req194-improve',version:'v3.2.0',date:'2026-11-16',type:'improve',typeLabel:'功能优化',title:'装备信息更清楚',summary:'分配列表独立显示装等并保留难度；获得者下拉按职业色显示。',details:['未核对记录明确提示先核对再分配；首领未采集时可在分配表单补充。']},
  {id:'req194-fix',version:'v3.2.0',date:'2026-11-16',type:'fix',typeLabel:'修复BUG',title:'修复装备部位与分配方式显示代码',summary:'插件部位代码和规则掷骰等内部值显示为中文，规则掷骰同时显示已填点数。',details:['已有记录直接兼容，无需重新导入；活动选择显示团本名称。']},
  {id:'req194-scope',version:'v3.2.0',date:'2026-11-16',type:'refactor',typeLabel:'模块调整',title:'沿用核对与分配权限',summary:'复用已有核对、分配记录和职业色，不改变原始拾取证据。',details:['本项不更新游戏插件；团员考勤调整作为另一验收块。']},
  {id:'bug122-feature',version:'v3.2.0',date:'2026-11-15',type:'feature',typeLabel:'新增功能',title:'拾取导入可靠性补丁',summary:'本次不新增业务功能，完善现有导入流程。',details:[]},
  {id:'bug122-improve',version:'v3.2.0',date:'2026-11-15',type:'improve',typeLabel:'功能优化',title:'更换原文后重新核对预览',summary:'修改导入文本后，旧预览自动失效，解析后再提交。',details:[]},
  {id:'bug122-fix',version:'v3.2.0',date:'2026-11-15',type:'fix',typeLabel:'修复BUG',title:'修复旧预览误提交与插件链接导出',summary:'修复替换原文仍提交旧记录；Collector 1.0.6保留复制后的完整物品链接。',details:['插件更新后重新导出已有记录，无需新掉落。']},
  {id:'bug122-scope',version:'v3.2.0',date:'2026-11-15',type:'refactor',typeLabel:'模块调整',title:'维持原有校验与保存规则',summary:'不放宽物品链接校验，不修改数据库结构或历史拾取。',details:[]},
  {id:'req193-feature',version:'v3.2.0',date:'2026-11-15',type:'feature',typeLabel:'新增功能',title:'拾取记录转为装备分配',summary:'已核对单件直接带入装备资料，确认最终获得者或先保存待分配。',details:['同一拾取只关联一条分配记录，已有记录可继续编辑。']},
  {id:'req193-improve',version:'v3.2.0',date:'2026-11-15',type:'improve',typeLabel:'功能优化',title:'未建活动也可继续分配',summary:'活动可稍后关联，分配首领可人工补充，保留原始拾取证据。',details:['拾取人不自动成为最终获得者。']},
  {id:'req193-fix',version:'v3.2.0',date:'2026-11-15',type:'fix',typeLabel:'修复BUG',title:'补齐核对后的操作路径',summary:'已核对记录显示转分配，已有分配显示查看分配，重试不重复创建。',details:['异常时保留表单，服务端校验成员、活动和来源归属。']},
  {id:'req193-scope',version:'v3.2.0',date:'2026-11-15',type:'refactor',typeLabel:'模块调整',title:'复用现有分配记录和权限',summary:'管理者确认去向，普通成员仍可提交拾取；无需新增数据库结构。',details:['交易自动采集与掉落完整性提醒另行验证，尚未完成。']},
  {id:'req191-feature',version:'v3.2.0',date:'2026-11-13',type:'feature',typeLabel:'新增功能',title:'公会成员共同提交拾取记录',summary:'所有公会成员均可提交插件采集，选择活动后由系统匹配来源。',details:['提交不会自动生成装备分配记录。']},
  {id:'req191-improve',version:'v3.2.0',date:'2026-11-13',type:'improve',typeLabel:'功能优化',title:'多人记录归并与人工核对',summary:'相符记录汇总来源，信息不足或多件歧义保留待核对。',details:['管理者可确认拾取、合并重复、忽略误录；保留原始采集证据。']},
  {id:'req191-fix',version:'v3.2.0',date:'2026-11-13',type:'fix',typeLabel:'修复BUG',title:'加强重复提交与多件拾取保护',summary:'重复提交不重复入库，忽略的误录不因相同采集再次上传恢复。',details:['Collector 1.0.5保留服务器、数量及来源编号；已安装旧版需另行更新，旧记录信息不足时仍需核对。']},
  {id:'req191-scope',version:'v3.2.0',date:'2026-11-13',type:'refactor',typeLabel:'模块调整',title:'区分提交与管理权限',summary:'提交采集向公会成员开放，核对和分配仍由会长或管理员处理。',details:['自定义角色开关、交易采集和拾取转分配操作另行推进。']},
  {id:'req189-delete-feature',version:'v3.2.0',date:'2026-11-13',type:'feature',typeLabel:'新增功能',title:'删除误录的拾取记录',summary:'管理者可在拾取记录中删除单条误录，操作前确认装备和拾取人。',details:[]},
  {id:'req189-delete-improve',version:'v3.2.0',date:'2026-11-13',type:'improve',typeLabel:'功能优化',title:'明确拾取删除状态',summary:'删除中禁用重复操作，失败提示核对后重试。',details:[]},
  {id:'req189-delete-fix',version:'v3.2.0',date:'2026-11-13',type:'fix',typeLabel:'修复BUG',title:'补齐拾取误录撤回入口',summary:'修复拾取记录导入后无法从页面删除的问题。',details:[]},
  {id:'req189-delete-refactor',version:'v3.2.0',date:'2026-11-13',type:'refactor',typeLabel:'模块调整',title:'拾取流水独立维护',summary:'删除拾取流水不影响装备分配、考勤或游戏内装备；自动转分配仍在后续计划中。',details:[]},
  {id:'req188-feature',version:'v3.2.0',date:'2026-11-09',type:'feature',typeLabel:'新增功能',title:'个人角色管理范围说明',summary:'删除角色前明确个人列表与团队记录的区别。',details:['仅移除个人角色，不解除公会认领。']},
  {id:'req188-improve',version:'v3.2.0',date:'2026-11-09',type:'improve',typeLabel:'功能优化',title:'角色操作反馈更清楚',summary:'保存中显示进度并防止重复操作，失败可保留输入重试。',details:[]},
  {id:'req188-fix',version:'v3.2.0',date:'2026-11-09',type:'fix',typeLabel:'修复BUG',title:'修复角色保存和删除失败提示',summary:'云端失败不再被当作正常完成，使用站内提示说明错误。',details:[]},
  {id:'req188-refactor',version:'v3.2.0',date:'2026-11-09',type:'refactor',typeLabel:'模块调整',title:'个人角色操作账号隔离',summary:'账号切换后旧操作结果不会关闭新账号的角色弹窗。',details:[]},

  {id:'req187-feature',version:'v3.2.0',date:'2026-11-07',type:'feature',typeLabel:'新增功能',title:'个人角色展示预览',summary:'选择展示角色后可直接核对当前展示内容。',details:['个人主页尚未开放，其他角色仍仅自己可见。']},
  {id:'req187-improve',version:'v3.2.0',date:'2026-11-07',type:'improve',typeLabel:'功能优化',title:'明确角色同步状态',summary:'区分账号已关联与角色已保存，空列表提供重新授权指引。',details:['同步反馈显示已验证角色数量。']},
  {id:'req187-fix',version:'v3.2.0',date:'2026-11-07',type:'fix',typeLabel:'修复BUG',title:'个人方案不再依赖公会',summary:'未加入公会也能保存和读取家宅方案，当前方案按个人账号分别记忆。',details:['隔离换号时迟到的方案读取结果。']},
  {id:'req187-refactor',version:'v3.2.0',date:'2026-11-07',type:'refactor',typeLabel:'模块调整',title:'厘清个人与团队功能边界',summary:'加入公会用于团队协作，个人角色和家宅方案独立使用。',details:['账号安全接入另行安排。']},
  {id:'req186-feature',version:'v3.2.0',date:'2026-11-06',type:'feature',typeLabel:'新增功能',title:'同步个人 WCL 角色',summary:'在我的角色关联 WCL，无需加入公会即可保存本人角色。',details:['授权同步与公会认领分开进行。']},
  {id:'req186-improve',version:'v3.2.0',date:'2026-11-06',type:'improve',typeLabel:'功能优化',title:'自主选择展示角色',summary:'默认不展示角色，可选择一个角色对外展示，也可随时关闭。',details:['其他个人角色仅自己可见。']},
  {id:'req186-fix',version:'v3.2.0',date:'2026-11-06',type:'fix',typeLabel:'修复BUG',title:'明确角色资料缺失来源',summary:'区分 WCL 资料不完整与公会名单未填写服务器，避免误解。',details:['资料未核对前不会仅凭同名自动认领。']},
  {id:'req186-refactor',version:'v3.2.0',date:'2026-11-06',type:'refactor',typeLabel:'模块调整',title:'个人角色与团队认领分开管理',summary:'我的认领仅匹配当前公会相关角色，保留原认领规则与历史。',details:['解除 WCL 关联保留个人角色及公会历史，撤销当前验证状态。']},
  {id:'req185-feature',version:'v3.2.0',date:'2026-11-06',type:'feature',typeLabel:'新增功能',title:'关联 WCL 并批量认领角色',summary:'授权后匹配当前公会名单，勾选确认自己的角色。',details:['不会自动添加公会成员。']},
  {id:'req185-improve',version:'v3.2.0',date:'2026-11-06',type:'improve',typeLabel:'功能优化',title:'认领结果逐项展示',summary:'区分可认领、已有归属和资料待核对，失败项可重试。',details:['保留现有职业图标与认领列表。']},
  {id:'req185-fix',version:'v3.2.0',date:'2026-11-06',type:'fix',typeLabel:'修复BUG',title:'认领写入增加冲突保护',summary:'提交时再次核对角色归属，避免覆盖他人的认领。',details:['实际行为由服务端校验。']},
  {id:'req185-refactor',version:'v3.2.0',date:'2026-11-06',type:'refactor',typeLabel:'模块调整',title:'沿用公会认领规则',summary:'自由认领、审核和管理者分配继续生效。',details:['解除 WCL 关联不会删除已认领角色或历史记录。']},
  { id: 'v3.2.0-req183-feature', version: 'v3.2.0', date: '2026-11-05', type: 'feature', typeLabel: '新增功能', title: '活动保存异常后自动核对结果', summary: '网络报错后会重新读取活动，区分已保存、部分保存和结果未知。', details: ['已核实保存成功时无需再次创建活动。'] },
  { id: 'v3.2.0-req183-improve', version: 'v3.2.0', date: '2026-11-05', type: 'improve', typeLabel: '功能优化', title: '名单核对说明更清楚', summary: '未匹配团队名单的角色默认不计入考勤，无需逐人忽略。', details: ['确认属于团队成员时仍可手动添加。'] },
  { id: 'v3.2.0-req183-fix', version: 'v3.2.0', date: '2026-11-05', type: 'fix', typeLabel: '修复BUG', title: '减少保存报错后的误操作', summary: '同一次创建重试复用活动编号，避免成功响应丢失后重复建活动；保存错误不再重复弹出。', details: ['初始考勤未齐时进入已创建的活动继续处理，不覆盖已有考勤。'] },
  { id: 'v3.2.0-req183-refactor', version: 'v3.2.0', date: '2026-11-05', type: 'refactor', typeLabel: '模块调整', title: '沿用已有活动继续处理', summary: '保存核对与重试仍在原活动流程内完成，不新增独立管理入口。', details: ['网络仍不可用时保留输入并提示结果未知，不假报成功。'] },
  { id: 'v3.2.0-req182-feature', version: 'v3.2.0', date: '2026-11-05', type: 'feature', typeLabel: '新增功能', title: 'WCL 导入自动带入专精', summary: '读取报告中的首领参战专精，新成员导入时保存主副专精与职责。', details: ['多专精按参战次数最多设为主专精，相同时取最近使用；确认前可调整。'] },
  { id: 'v3.2.0-req182-improve', version: 'v3.2.0', date: '2026-11-05', type: 'improve', typeLabel: '功能优化', title: '导入预览可核对专精', summary: '主副专精直接展示，缺失时可手动补充。', details: ['已有成员默认跳过，不自动覆盖原资料。'] },
  { id: 'v3.2.0-req182-fix', version: 'v3.2.0', date: '2026-11-05', type: 'fix', typeLabel: '修复BUG', title: '导入职业图标与全站统一', summary: '修正导入预览仍显示旧单色图标的问题，使用魔兽职业与专精素材。', details: ['修改职业后同步更换图标，并清除原职业专精。'] },
  { id: 'v3.2.0-req182-refactor', version: 'v3.2.0', date: '2026-11-05', type: 'refactor', typeLabel: '模块调整', title: '共用报告专精与图标规则', summary: '成员导入与考勤中的添加成员入口使用同一套专精规则。', details: ['不改变原有考勤数据与角色认领关系。'] },
  { id: 'v3.2.0-req180-feature', version: 'v3.2.0', date: '2026-11-04', type: 'feature', typeLabel: '新增功能', title: '活动可补充日志并预览更换差异', summary: '创建活动后仍可添加 WCL 链接，更换已同步报告时先核对名单变化。', details: ['更换报告保留已有考勤状态，不因新报告少了某个人就自动改成缺席。'] },
  { id: 'v3.2.0-req180-improve', version: 'v3.2.0', date: '2026-11-04', type: 'improve', typeLabel: '功能优化', title: '团队管理操作顺序更清楚', summary: '成员、考勤、装备三页增加简明指引；复盘与同步统一放在活动的「战斗日志」中。', details: ['发现报告后可查看参战名单对照，再关联已有活动或创建活动。'] },
  { id: 'v3.2.0-req180-fix', version: 'v3.2.0', date: '2026-11-04', type: 'fix', typeLabel: '修复BUG', title: '减少日志误关联和考勤误改', summary: 'WCL 核对不再把已知不同服务器的同名角色算成同一人。', details: ['活动信息编辑不重写考勤，保存失败保留输入；未保存的考勤修改会提示先保存。查找报告每次给出完成反馈，日志菜单展开不再撑高操作栏。', '更换报告保存失败后，重试按钮仍明确提示保留已有考勤。'] },
  { id: 'v3.2.0-req180-refactor', version: 'v3.2.0', date: '2026-11-04', type: 'refactor', typeLabel: '模块调整', title: 'WCL 报告先核对，再记入活动', summary: '停用直接自动建活动，统一使用报告发现与预览确认流程。', details: ['移除旧版仅粘贴名字的 WCL 导入入口；已有活动与历史考勤保留。'] },
  {
    id: 'v3.2.0-req089-redeemable-pieces', version: 'v3.2.0', date: '2026-11-04',
    type: 'feature', typeLabel: '新增功能', title: '副本掉落可查看兑换装备',
    summary: '套装兑换物卡片可展开实际装备。装备分配和心愿单可直接选兑换物，展开查看各职业成品、主属性和副属性。',
    details: ['装备库与掉落页使用统一的装备图标地址规则。']
  },
  {"id": "v3.2.0-req177-feature", "version": "v3.2.0", "date": "2026-11-04", "type": "feature", "typeLabel": "新增功能", "title": "更新日志独立入口", "summary": "更新日志移到顶部导航，打开网站即可查看。", "details": ["更新日志移到顶部导航，打开网站即可查看。"]},
  {"id": "v3.2.0-req177-improve", "version": "v3.2.0", "date": "2026-11-04", "type": "improve", "typeLabel": "功能优化", "title": "首页入口与家宅筛选更清楚", "summary": "首页集中展示家宅图鉴、副本掉落和方案单。家宅高级筛选收起后仍显示已选条件。", "details": ["首页集中展示家宅图鉴、副本掉落和方案单。家宅高级筛选收起后仍显示已选条件。"]},
  {"id": "v3.2.0-req177-fix", "version": "v3.2.0", "date": "2026-11-04", "type": "fix", "typeLabel": "修复BUG", "title": "家宅详情关闭后恢复键盘焦点", "summary": "按 Esc 关闭详情后，键盘焦点回到原卡片，可继续浏览。", "details": ["按 Esc 关闭详情后，键盘焦点回到原卡片，可继续浏览。"]},
  {"id": "v3.2.0-req177-refactor", "version": "v3.2.0", "date": "2026-11-04", "type": "refactor", "typeLabel": "模块调整", "title": "团队与家宅采用统一桌面布局", "summary": "桌面端的模块导航移到左侧，页头保留一个问题反馈入口。", "details": ["桌面端的模块导航移到左侧，页头保留一个问题反馈入口。"]},
  {
    id: 'v3.2.0-req176-room-previews', version: 'v3.2.0', date: '2026-11-03',
    type: 'improve', typeLabel: '功能优化', title: '房间户型预览与获取说明补充',
    summary: '为36种房间补充当前客户端的户型图或室内预览，补充21种房间的图纸购买、等级解锁和商城来源。',
    details: ['基础房型展示平面轮廓，主题房间展示对应预览；新增“解锁”来源筛选。',
      '日光／夜光圆形房间分别标注住宅等级3／5解锁；未核实的售价与来源保持待核。',
      '6件阿曼尼家具补出已确认的掉落和宝藏途径，仍保留采集原文并明确标记待核实。']
  },
  {
    id: 'v3.2.0-task83-source-followup', version: 'v3.2.0', date: '2026-11-03',
    type: 'fix', typeLabel: '修复BUG', title: '家宅来源分类补齐与获取说明保留',
    summary: '补齐19件装饰的任务、活动、宝藏等来源分类，保留获取地点和相关物品、工作说明。',
    details: ['周常任务和要塞任务保留游戏内原标签；活动来源显示地点。',
      '相关物品、宝箱和工作说明随来源一并展示，避免分类后遗漏获取条件。',
      '另9件来源或价格仍待核实，保留游戏原文，不猜测获取方式或修改价格。']
  },
  {
    id: 'v3.2.0-task83-decor-refresh', version: 'v3.2.0', date: '2026-11-02',
    type: 'fix', typeLabel: '修复BUG', title: '家宅装饰信息同步至12.1.5',
    summary: '同步2335条家宅目录，补入22条新记录，更新来源价格、名称、分类和标签等游戏信息。',
    details: ['有明确获取途径的装饰补齐来源分类；来源尚待核实的条目保留游戏原文。']
  },
  {
    id: 'v3.2.0-task84-model-previews', version: 'v3.2.0', date: '2026-11-02',
    type: 'improve', typeLabel: '功能优化',
    title: '家宅装饰缩略图高清化',
    summary: '26件装饰改用透明背景高清模型缩略图，统一卡片、详情与方案单显示。',
    details: ['植物图标补充透明叶片显示；新图加载失败时自动回退原物品图。', '缩略图展示装饰的静态实体造型，不呈现动态光效。']
  },
  {
    id: 'v3.2.0-task82-patch1-housing-icons',
    version: 'v3.2.0',
    date: '2026-10-26',
    type: 'improve',
    typeLabel: '功能优化',
    title: '补齐 12.1.5 家宅图鉴余缺 26 个家具图标（任务书 #82-Patch1 / REQ-137）',
    summary: '针对新增目录中原本没有 icon_file_id 的 26 条记录，按 item_id 从 Wowhead tooltip 反查 FileDataID，并从当前 WoW 12.1.5.70575 CASC 导出本地 PNG。图鉴继续使用原有本地图标路径与占位机制，不改渲染代码。',
    details: [
      '26/26 ID 在当前 CASC build 成功读取并解码；素材为原生 64×64 PNG，按既有规则不放大，图标与对应家具逐件核对',
      '本地 12.1.5 新增目录 JSON 已补齐 icon_file_id；经运营明确授权通过 Supabase REST API 条件更新目录 26 行并读回核验 26/26。配套条件 SQL 保留作可复核的手工执行脚本',
      '本批不连接 SSH、不部署；静态资源版本串 20261026.105'
    ]
  },
  {
    id: 'v3.2.0-task82-wp2-housing-icons-1215',
    version: 'v3.2.0',
    date: '2026-10-26',
    type: 'improve',
    typeLabel: '功能优化',
    title: '家宅图鉴补齐 12.1.5 新增家具图标（任务书 #82-WP2 / REQ-137）',
    summary: '为 12.1.5 新增家宅目录中 225 条带 icon_file_id 的装饰补入本地图标，沿用现有 assets/decor-icons/{icon_file_id}.png 渲染路径；26 条无 icon_file_id 的记录继续使用统一占位图。',
    details: [
      '素材由 wow.export 在线 CASC 管线从 WoW 12.1.5.70575 导出，225/225 成功、0 失败；400×400 原图按既有管线压至 128×128',
      '新增 PNG 合计 2,074,212 B；assets/decor-icons/ 入库后总量约 21.23 MiB',
      '不改数据库、图标渲染逻辑或插件；静态资源版本串 20261026.103'
    ]
  },
  {
    id: 'v3.2.0-task81-patch1-icon-border-meta',
    version: 'v3.2.0',
    date: '2026-10-17',
    type: 'fix',
    typeLabel: '问题修复',
    title: '装备卡图标加微白边框 + meta 多 tab 自动换行（任务书 #81-Patch1 / REQ-171）',
    summary: '副本掉落装备卡两处样式微调：①48px 图标增加 1px 微白边框（rgba(255,255,255,0.15)）与微弱阴影，提升深色卡底辨识度；②meta 行（部位/类型/装等/毒咒等 tag）由 nowrap 改为 wrap，多 tab 时自动换行，不再挤压或截断右上角图标。',
    details: [
      'meta 行实际类名为 .dp-item-meta（通知的 .dp-item-tags 不存在）；gap 维持 4px 不新增规格',
      '「霜铸的秘法蔓叶」库内不存在（虚构样本），验证改用真实多 tag 装备「觉醒恐牙胸甲」（ilvl+胸部+皮甲+毒咒 4 个 tag）',
      '版本串三壳 20261015.102'
    ]
  },
  {
    id: 'v3.2.0-task81-item-icon-48',
    version: 'v3.2.0',
    date: '2026-10-17',
    type: 'improve',
    typeLabel: '体验优化',
    title: '副本掉落装备卡图标放大至 48px（任务书 #81 / REQ-170）',
    summary: '副本掉落公示页装备卡右上角图标由 22px 放大至 48px（实测原值 22px 非通知口径的约 36px），名称行与 meta 行右侧留白同步由 26px 扩至 56px（48+8 间距），放大后图标与文字不重叠、卡片布局不溢出。',
    details: [
      '仅 css/data-public.css 两处尺寸与两处留白调整，渲染层零改动',
      '装备分配/心愿单列表 .loot-item-icon（20px）不在本批范围',
      '版本串三壳 20261015.101'
    ]
  },
  {
    id: 'v3.2.0-task80-list-icon-cdn',
    version: 'v3.2.0',
    date: '2026-10-17',
    type: 'fix',
    typeLabel: '问题修复',
    title: '装备分配/心愿单/拾取记录列表图标同走 Blizzard CDN（任务书 #80 / REQ-169）',
    summary: '装备分配列表、心愿单列表（itemIconImgHtml）与拾取记录表格的装备图标，由本地 assets/icons/items/ 路径统一改走 Blizzard render CDN + 占位图回退，与 #79-Patch1 公示页装备卡同链路，根治本地空目录导致的图标不显示；加载失败显示占位图（不再隐藏裂图）。数字 fileDataID 实测 17/17 = 200。',
    details: [
      'icon_id 索引解析（名字+团本+BOSS 复合优先、唯一同名回退）与空值不渲染逻辑不变',
      '家宅 decor 图标维持本地管道（实测 10/10 = 403 不可走 CDN）',
      '版本串三壳 20261015.100'
    ]
  },
  {
    id: 'v3.2.0-task79-patch1-item-icon-cdn',
    version: 'v3.2.0',
    date: '2026-10-17',
    type: 'fix',
    typeLabel: '问题修复',
    title: '副本掉落装备图标改走 Blizzard CDN + 占位图回退（任务书 #79-Patch1 / REQ-168）',
    summary: '副本掉落（data.html / 登录壳 #page-lootdrop 同源渲染层）装备卡图标由本地 assets/icons/items/ 路径改走 Blizzard render CDN（render.worldofwarcraft.com/icons/56/{icon_id}.jpg），根治本地目录空文件导致的全量 404；加载失败回退本地占位图（非裂图），icon_id 空值不渲染。家宅 decor 图标不改走该 CDN（实测 10/10 = 403，改走会把现在正常显示的旧图标也打回占位），维持本地管道 + 占位回退。',
    details: [
      '实测：装备数字 fileDataID 17/17 = 200（S1/S2 团本大米样本）；decor fileDataID 10/10 = 403',
      '仅 dataPublic.js 一处图标 URL + onerror 回退改动；picker 的 icon_name CDN 链路（REQ-157）不动',
      '装备分配/心愿单列表的 itemIconImgHtml 同源问题未纳入本批（可后续同款处理）'
    ]
  },
  {
    id: 'v3.2.0-task79-decor-price-currency',
    version: 'v3.2.0',
    date: '2026-10-17',
    type: 'fix',
    typeLabel: '问题修复',
    title: '家宅图鉴详情页价格补全货币名（任务书 #79 / REQ-167）',
    summary: '家宅装饰详情弹窗中，仅带裸 source_text（sources 为空）的商品价格此前只显示「价格：350」这类裸数字——货币超链接与金币图标码在文本剥离时被一并去掉，读不出币种。现按原文三种形态还原：货币链接（350 × 要塞物资）、金币（250 金）、双价并存（200 × 要塞物资 + 200 金）。货币名取 DecorDict 既有词表（已覆盖新数据全部 6 个货币 ID：要塞物资/职业大厅资源/战争物资/贮藏心能/巨龙群岛补给/晦幽铸币/虚光灰岩），未收录回退「货币 ID」。',
    details: [
      '仅改 renderSourceBlock 裸文本路径；结构化 sources 的 priceText 既有链路不动',
      '图标维持本地 assets/decor-icons 管道 + 占位图回退（数字 fileDataID 拼 render CDN 不可行，REQ-155/157 已判死，实测 403）',
      'data.html 装备卡片图标为 REQ-092/150/157 既有实现，本批不重复建设'
    ]
  },
  {
    id: 'v3.2.0-task75-patch1-wbc-export',
    version: 'v3.2.0',
    date: '2026-10-15',
    type: 'feature',
    typeLabel: '新增功能',
    title: '插件 /wbc export 剪贴板 JSON 直出 + 团本过滤 + 难度中文（任务书 #75-补丁1 / REQ-163）',
    summary: '拾取插件 WoWButlerCollector 新增 /wbc export：游戏内弹出 JSON 导出框（插件内零依赖编码器），全选 Ctrl+C 复制后直接粘贴进网站「导入拾取」弹窗，免去 SavedVariables 落盘 + 本地转换脚本的旧链路。采集侧两项收紧：只记录团本拾取（大秘境/地下城/世界BOSS/野外不再入记录），难度字段改存本地化中文名（史诗/英雄/普通/随机团队）。/wbc clear 改为弹窗二次确认。',
    details: [
      '导入弹窗主通道改为粘贴 JSON（拖放/文件保留为备选），解析器新增 INVTYPE→中文部位映射（承接已删除转换脚本的槽位中文化）',
      '插件真机验证走 REQ-121 运营真机流程（本机无游戏客户端）',
      '版本串三壳 20261015.97'
    ]
  },
  {
    id: 'v3.2.0-task75-patch1-drop-converter',
    version: 'v3.2.0',
    date: '2026-10-15',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '废弃拾取转换脚本 scripts/export-collector-to-json.js（任务书 #75-补丁1）',
    summary: '插件 /wbc export 直出 JSON 后，SavedVariables Lua → JSON 的本地转换脚本失去存在意义，已从仓库删除；其 INVTYPE→中文部位映射职责由前端导入解析器承接，词表口径不变。',
    details: []
  },
  {
    id: 'v3.2.0-task75-day2-lootdrops',
    version: 'v3.2.0',
    date: '2026-10-15',
    type: 'feature',
    typeLabel: '新增功能',
    title: '装备分配新增「拾取记录」子标签 + 插件拾取导入（任务书 #75 / REQ-163）',
    summary: '装备分配页新增「分配记录 / 拾取记录」子标签。拾取记录展示插件 WoWButlerCollector 自动采集的公会拾取流水（时间/玩家/装备/装等/部位/难度/首领/副本，装备名前置图标），支持玩家/装备名搜索、副本筛选、日期筛选。「📥 导入拾取」弹窗支持拖放 JSON 文件或粘贴文本，解析预览（勾选/全选/已存在跳过/缺字段标红），确认后批量入库 loot_drops 表（重复记录按 拾取者+物品+时刻 自动识别跳过）。sql/42 未执行时给出中文门禁提示不白屏。',
    details: [
      '批量导入走规范 1.2.2 批处理例外：逐行写库后统一 reload 一次；部分失败保留弹窗现场可重试',
      '拾取记录表 loot_drops 为公会私有流水（sql/42），与公共掉落字典严格分离；viewer 只读',
      '附带修正：考勤视图切换的 .view-tab 全局选择器收窄到考勤页作用域（新增子标签后全局选择器会误伤，顺带修复其误伤数据中心 tab 的存量隐患）'
    ]
  },
  {
    id: 'v3.2.0-task72-patch2-sweep-filter',
    version: 'v3.2.0',
    date: '2026-10-14',
    type: 'fix',
    typeLabel: '问题修复',
    title: 'WCL 自动创建活动 sweep 垃圾治理：未知团本跳过 + 7 天水位线 + 中文名入库（任务书 #72-补丁2 / REQ-162）',
    summary: 'WCL 绑定公会开启「自动创建活动」后，定时 sweep 会把最近 20 份报告一次性回填成活动（挽歌公会实测单次被建 14 条英文区名活动 + 1 条空区名垃圾活动，考勤列表被污染；15 条已按运营裁定全删，关联考勤 0 行零损失，备份在 backup/2026-10-14-wcl-sweep-cleanup/）。sweep 创建前新增过滤：zone 为空 / Unknown Zone 跳过；报告超过 7 天不回填（30 天闸对本次污染零拦截，运营裁定收紧）。同时根治病根：server.js 内置 WCL_ZONE_NAMES 中文映射（与前端 app.js 同源双写），sweep 创建活动的团本名/活动名/去重键统一写中文，与手动创建流程对齐，不再出现英文区名活动和中英文去重键错位。report_code 级去重沿用既有 is_linked 机制。',
    details: [
      '纯服务端：server.js 字典+helper+两道 guard+中文名写入，零 schema 改动',
      '「无战斗数据跳过」未实施：报告列表查询不含 fights 字段，逐份补拉会放大 WCL 免费档点数消耗，待裁定',
      '版本串三壳 20261014.94'
    ]
  },
  {
    id: 'v3.2.0-task72-patch-boss-zh',
    version: 'v3.2.0',
    date: '2026-10-14',
    type: 'fix',
    typeLabel: '问题修复',
    title: '团本速览看板首领名中文化 + 难度列（任务书 #72-补丁 / REQ-161）',
    summary: '「📊 团本速览」看板首领名由英文原文改显中文：新增前端字典 WCL_BOSS_NAMES（20 个首领全覆盖当前 12.x 活跃团本——虚影尖塔 6/梦境裂隙 1/进军奎尔丹纳斯 2/孢陨幽境 1/烈毒之渊+潮缚石窟+基希克斯 10），英文键实测自 WCL worldData 官方值并与真实报告 fights.name 逐字符核对，中文名取游戏内冒险手册官方译名（基希克斯取暴雪官方中文站口径）；未收录首领回退英文原名。看板新增「难度」列，按 fight 粒度聚合（一份报告可混难度，实测同报告英雄/史诗并存，同首领按难度分行），随机/普通/英雄/史诗四档映射、未识别显示「未知」；难度数据由 server.js fights 选择集补 difficulty 一词下发（运营裁定 2026-10-14 激活，响应整对象透传零其他改动），无难度数据时列自动隐藏零回归。',
    details: [
      '映射键含单引号/空格/逗号（如 Belo\'ren, Child of Al\'ar），与 WCL 返回逐字符匹配',
      '难度映射：1=随机 2/3=普通 4=英雄 5=史诗，未识别值显示「未知」',
      '纯显示层：app.js 字典+看板渲染，零数据库改动；server.js 仅 fights 选择集一词（difficulty）'
    ]
  },
  {
    id: 'v3.2.0-task72-wcl-zone-zh',
    version: 'v3.2.0',
    date: '2026-10-14',
    type: 'improve',
    typeLabel: '功能优化',
    title: 'WCL 团本中文映射：新报告提示/创建预填/团本速览全显示中文团本名（任务书 #72）',
    summary: 'WCL API 返回的团本名为英文（如 Nerub-ar Palace），管家页面统一改显中文。新增前端字典 WCL_ZONE_NAMES（28 个团本，覆盖 5.x~12.x 全资料片，英文键实测自 WCL worldData 接口，12.x 译名取项目实证：虚影尖塔·梦境裂隙·进军奎尔丹纳斯/孢陨幽境/烈毒之渊/潮缚石窟），统一走 getZoneName() 兜底函数：字典未收录的团本回退英文原名，不影响显示。三个落点：考勤页新报告 banner、创建活动预填的团本名、活动详情「团本速览」看板标题（报告原标题挪副行保留）。纯前端补丁，零数据库零后端改动。',
    details: [
      '口径说明：任务书原案按 zone.id 键控，因 zone.id 需改 server.js 查询下发（本批红线不改后端），改按英文 zone name 键控，WCL zone 名稳定唯一，效果等价',
      '版本串三壳 20261014.92（index 15 / data 8 / decor 5，旧串零残留）'
    ]
  },
  {
    id: 'v3.2.0-task70-wcl-guild-binding',
    version: 'v3.2.0',
    date: '2026-10-14',
    type: 'feature',
    typeLabel: '新增功能',
    title: 'WCL 公会绑定与报告同步 WP1：粘贴绑定 + 新报告提示 + 团本速览看板（任务书 #70）',
    summary: '公会设置新增「🔗 WCL 公会绑定」卡：粘贴 WCL 公会链接（guild/id/数字 或 guild/cn/服务器/公会名 格式）→ 检测公会 → 确认绑定，同一 WCL 公会在全平台只能绑定一个管家公会（数据库唯一索引兜底）。绑定后考勤记录页出现「🔄 同步 WCL 报告」按钮，检测到新公开报告时顶部弹出关联提示条，可一键「创建活动并关联」（自动预填日期/团本/报告链接）或忽略。已关联 WCL 报告的活动详情新增「📊 团本速览」看板：首领级聚合（击杀/尝试次数/最佳进度），不含任何玩家个人数据。公会设置内还有「自动创建活动」可选开关（默认关闭）：开启后服务端每小时自动为新报告创建活动（自然日+副本去重）。支持随时解绑，解绑后已关联活动的报告链接保留。方案二「WCL 账号授权绑定」为后续 WP2，本批占位。',
    details: [
      '后端新增 6 个端点：guild-lookup / bind-guild-paste / unbind-guild / set-auto-create / reports / report-fights，鉴权复用 JWT+公会角色栈（绑定类 owner/editor，看板全体公会成员含 viewer 可看）',
      '通用写代理拦截 guilds 表 wcl_ 前缀字段，绑定信息只走专用端点；数据库 wcl_token 列对前端角色撤销 SELECT（密文不出服务端）',
      'WCL 公会名由服务端二次核实（防伪造）；绑定冲突/未绑定/未找到公会均为中文报错',
      '团本速览只拉首领级聚合字段（fights 名称/击杀/最佳进度），红线遵守：不拉玩家个人 DPS/HPS',
      '版本串 index.html 20261014.91（15 处）；data.html/decor.html 重定向壳引用未变，按任务书 #61-WP1 规则不联动'
    ]
  },
  {
    id: 'v3.2.0-task68-decor-race',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '家宅图鉴新增「种族」筛选维度 + 「主题风格」改名「资料片分类」（任务书 #68 / REQ-160）',
    summary: '家宅图鉴筛选栏新增「种族（单选）」组：30 个种族标签（矮人/人类/精灵/兽人/龙希尔/鱼人等，词表 DecorDict.RACE_TAGS），每个胶囊带件数计数，与分类/来源/资料片分类/容量/环境/特性全维度 AND 组合，重置筛选一并归位。原「主题风格」组改名「资料片分类」（纯文案，内部键名 expansion/EXPANSION_TAGS 维持不变），与「种族」形成上下位区分。',
    details: [
      '口径裁定：83「精灵」作上位标签保留；80「暴风城」剔除（严格种族定义不含地名）；龙希尔归种族',
      '筛选维度由七维升八维，双壳同一渲染层 decorData.js 单一真源，零 SQL 零后端',
      '版本串三壳 20261013.90'
    ]
  },
  {
    id: 'v3.2.0-task65-patch-primary-stat',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '套装快捷录入：主属性按职业+专精动态联动、首领掉落锁定（任务书 #65-补丁 WP1 / REQ-159）',
    summary: '套装快捷录入修正两处错配：①主属性不再硬编码「力量」，按职业+专精映射表自动带出（如圣骑士·神圣=智力、德鲁伊·守护=敏捷、恶魔猎手·噬灭=智力），套装模式下主属性下拉锁定禁手改，切换专精实时更新；②套装模式下「掉落BOSS」下拉禁用并清空（套装由兑换物兑换，非 BOSS 直接掉落），显示提示「首领待插件导出后匹配」，切回普通装备模式即恢复正常可选。副属性不动交互，套装模式加占位提示「待插件导出后自动填充」。心愿单弹窗同步首领锁定（心愿单无主属性/副属性字段，主属性联动不适用）。',
    details: [
      '映射表 CLASS_SPEC_PRIMARY_STAT 与 WP2 插件端 Lua 常量口径一致；未收录专精回退职业级默认，再兜底力量',
      '套装模式下切换团本重建 BOSS 下拉后保持锁定+清空，防首项自动回填脏值随保存入库',
      '普通装备模式全字段零变化；纯前端补丁（app.js + index.html），零 SQL 零后端'
    ]
  },
  {
    id: 'v3.2.0-task65-tier-import',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '数据中心「套装数据导入」入口（任务书 #65 WP2 / REQ-156）',
    summary: '数据中心 → 套装 tab 新增「📥 套装数据导入」：粘贴插件（v1.1.0+）导出的套装 JSON，解析预览（赛季/职业/专精/套装名/件数逐套列出，未匹配项标红注明原因），确认后幂等写入新表 tier_set_pieces（赛季×套装×部位唯一，重复导入不重复）。配套 sql/37：boss_loot/dungeon_loot 加 icon_name 列（与 icon_id 共存、可空逐步填充）+ 新建 tier_set_pieces 表（公开只读 RLS）。',
    details: [
      '解析校验 version≥1.1.0 且 exportType=tier_sets；旧版插件 JSON 正常拒绝不报错',
      '匹配链：season 名→game_seasons、职业/专精中文名→game_classes/game_specs→tier_sets 行',
      '幂等导入 = PostgREST upsert on_conflict(season_id,tier_set_id,slot)；sql/37 待运营执行后开放实导'
    ]
  },
  {
    id: 'v3.2.0-task65-tier-quickentry',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '装备分配/心愿单「套装快捷录入」+ 装备列表套装徽标（任务书 #65 WP3 / REQ-158）',
    summary: '手动添加表单新增「普通装备 / 套装装备」切换：套装模式下选职业→专精（联动），自动带出当前赛季套装名（tier_sets 主数据），点选部位（头/肩/胸/手/腿）后装备名称自动拼接「套装名 + 部位后缀」（可手动编辑），大类/部位自动置位，保存走既有链路。装备分配列表中名称命中套装名前缀的装备显示 🏷️套装 徽标。',
    details: [
      '部位胶囊为单选（一次添加一件；任务书「单选/多选」未定，按线框图单选实现，待运营确认）',
      '套装名读取 MasterData tier_sets（不依赖 sql/37）；职业专精当前赛季无套装记录时明示并禁选部位',
      '心愿单弹窗同源实现；心愿单弹窗自此纳入未保存二次确认（规范 4.6 强制登记）'
    ]
  },
  {
    id: 'v3.2.0-task65-picker-icon',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: 'picker 装备卡图标接通 Blizzard CDN（任务书 #65 WP3 / REQ-157）',
    summary: 'picker 装备卡图标位接通 boss_loot.icon_name → Blizzard render CDN（render.worldofwarcraft.com/icons/56/），loading=lazy 不拖慢打开、加载失败 onerror 回退 📦；icon_name 为空（含迁移前全量）维持 📦 占位。图标名白名单校验防注入。icon_id（数字 fileDataID）与 CDN 不兼容，仅作历史字段保留不动。插件 v1.1.0 导出回补 icon_name 后图标自动亮图。',
    details: [
      '仅 picker 卡片生效，公示页/装备分配列表/心愿单列表图标链路不动',
      'CDN 可达性已实测（56/36 两规格 200）；国内可达性波动由 onerror 兜底',
      '纯前端：app.js getMasterLootItems + cardHtml + main.css .item-card-icon-img'
    ]
  },
  {
    id: 'v3.2.0-task66-optgroup-fix',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '团本下拉赛季分组线上未生效根治（任务书 #66 / REQ-152）',
    summary: '「所属团本」optgroup 分组线上未生效的根因双修：①masterDataSnapshot.js 内置快照 seasons 补全 S1/S2 真实数据（此前为空数组，主数据加载超时/失败走快照兜底时 getCurrentSeason() 返回 null，分组退化平面列表）；②装备分配/心愿单手动表单与 picker 三个弹窗入口在渲染前 await MasterData.init() 等待主数据就绪（消除「弹窗打开早于字典加载完成」的时序竞态）。分组助手加固：快照态团本无 season_id 导致当前赛季组为空时回退平面列表，不出空分组。',
    details: [
      '快照 seasons 两行四键与 DB game_seasons 逐字段核对一致（真实 UUID，S2 is_current）',
      'init() 内部失败已快照兜底不拒绝，await 不阻塞用户操作；断网模拟实测快照态下拉正常',
      '纯前端：masterDataSnapshot.js + app.js，零后端零迁移'
    ]
  },
  {
    id: 'v3.2.0-task66-ux',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: 'picker 装备卡装等接通+条件渲染、HTML 壳缓存头强化（任务书 #66 / REQ-153、REQ-154）',
    summary: 'picker 装备卡 meta 行接通 boss_loot.ilvl 列并按非空段拼接：有装等的装备显示「装等 xxx」，无装等（S1 存量/装饰类）不再出现裸「装等」标签与空分隔符，与公示页 REQ-116「非空才渲染」同口径。三壳 HTML 响应缓存头由 no-cache 强化为 no-cache, no-store, must-revalidate（+Pragma/Expires），版本更新后用户免手动强刷即取最新页面；带版本串的 js/css 缓存策略不变。',
    details: [
      '仅 picker 卡片渲染改动，装备分配/心愿单/公示页链路零触碰',
      'picker 真实物品图标（REQ-155）因 zamimg CDN 不支持数字 icon_id 取图挂起待运营定夺，维持 📦 占位',
      'server.js 仅 HTML 响应头三行，版本串三壳 20261013.87'
    ]
  },
  {
    id: 'v3.2.0-task64-patch',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: '手动添加装备表单按赛季分组 + picker「所属团本」下拉赛季分组（任务书 #64-补丁）',
    summary: '装备分配与心愿单的「手动添加」表单「所属团本」下拉改为按赛季 optgroup 分组：当前赛季（S2）置顶并默认选中其首个团本（原默认写死 S1 虚影尖塔），历史赛季（S1）收底部分组，选中团本后「掉落BOSS」下拉照常联动过滤；picker 弹窗左侧「所属团本」下拉同步改 optgroup 分组（当前赛季上半区/历史赛季下半区），「全部团本」置顶行为不变（列表区维持 REQ-149 赛季折叠）。赛季口径统一读主数据 game_seasons.is_current + season.name，is_current 异常时回退全量平面列表。另核查销项：登录壳副本掉落页套装区「共X件」+ 展开明细经真浏览器实测本就在场（REQ-148 双壳同源，与公示页同一渲染层），补丁①零改动。',
    details: [
      '团本赛季分组助手收编 app.js 访问层单一真源（seasonOfRaidName/getDefaultRaidName/buildRaidSeasonOptions），手动表单两面板与 picker 三处共用',
      '编辑/复制历史赛季记录不丢值：分组保留全量团本，仅分组与默认态变化',
      '纯前端：仅 app.js + 三壳版本串 20261013.86，零后端零迁移；verify-task64-patch.js 24/24 全绿'
    ]
  },
  {
    id: 'v3.2.0-task64-req148',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '副本掉落「套装一览」共X件标识 + 点击展开兑换物明细（任务书 #64 / REQ-148）',
    summary: '套装一览每张套装卡头部新增「共X件」胶囊标识，点击就地展开该职业护甲族的五件套装兑换物明细（部位 · 名称，按部位 头/肩/胸/手/腿 排序），展开状态 sessionStorage 记忆（切换赛季/筛选不丢）。数据口径：职业→护甲→兑换物族词表收编 js/lootTaxonomy.js 单一真源（12.0 起官方代币按护甲分组：毒织=布甲/毒咒=皮甲/毒锻=锁甲/毒铸=板甲），部位由兑换物说明文本解析；真实套装件名待 REQ-089 兑换物展开落地后切换数据源。赛季无对应族代币时（如 S1）自然降级不渲染标识。公示页与主应用副本掉落页签双壳同源生效。',
    details: [
      '展开态复用 dp23:collapsed 折叠集，tier: 前缀「在集合=展开」与区块级「在集合=折叠」语义分化（注释钉死）',
      'REQ-089 规则表仍送审中：本功能只读既有兑换物行，零数据写入、基线 308/104/204 不动',
      '纯前端：dataPublic.js + data-public.css + lootTaxonomy.js，零后端零迁移'
    ]
  },
  {
    id: 'v3.2.0-task64-req149',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: '装备库 picker 默认只显示当前赛季团本，历史赛季折叠收起（任务书 #64 / REQ-149）',
    summary: '「从装备库选择」弹窗默认只列出当前赛季（S2）团本装备，历史赛季装备收进底部「历史赛季团本（N 件）」折叠组，点击展开；使用任一搜索/筛选条件时历史组自动展开（结果不藏），收起弹窗后再次打开恢复默认折叠。赛季口径 = 主数据 game_seasons.is_current，装备分配与心愿单两面板同一弹窗同治。',
    details: [
      '条目赛季经 raidId → game_raids.season_id 推导，与 REQ-063 赛季回填同链路',
      '未设当前赛季（is_current 缺失）时不分组全量直显，绝不空列表',
      '纯前端：app.js renderItemDbList + main.css 折叠组样式，零后端零迁移'
    ]
  },
  {
    id: 'v3.2.0-task64-bug108',
    version: 'v3.2.0',
    date: '2026-10-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '家宅图鉴筛选组「资料片」更名「主题风格」+ 口径说明文案（任务书 #64 / BUG-108 前端批）',
    summary: '勘定终审（2026-10-01）实证：装饰 tags 99–110 为暴雪官方 Housing 目录主题风格标签原样入库，语义是主题风格出处而非「加入版本」，旧组名「资料片」误导口径。随本批将筛选组更名「主题风格」并加说明文案「按装饰的主题风格归类，非物品加入版本」；数据面维持暴雪原值零改动，内部键名不变。',
    details: [
      'BUG-108 数据面已于任务书 #63 WP1 销号，本批仅落地前端呈现修正',
      '双壳同源：decorData.js 筛选组结构 + decor-public.css 小注样式，公示/主应用同步生效',
      '顺手修：台账 BUG-108 优先级 P1→P2、勘定报告批次号补全「转 #64 批」'
    ]
  },
  {
    id: 'v3.2.0-task56-analytics-events',
    version: 'v3.2.0',
    date: '2026-09-23',
    type: 'feature',
    typeLabel: '新增功能',
    title: '访问统计补挂七类业务事件 + 开发规范「埋点纪律」章（任务书 #56 / REQ-141 WP3 收官）',
    summary: '访问统计在 page_view 之外补挂七类业务事件：注册成功、建会成功、入会成功（邀请码与通知双路径同事件名）、考勤保存（附在册人数）、装备分配保存（附件数）、心愿单新增、智能导入完成（附导入类型与行数）——事件 TOP 面板自此有真实业务分布。全部埋点只在写库确认成功后触发、一次用户动作埋一次、失败不埋；props 只放数值与枚举口径，不采集人名/公会名/装备名等业务内容，仅用于站点运营统计。docs/开发规范.md 同步新增「埋点纪律」章：唯一入口/事件登记制/成功后触发+批量一次一埋/props 零 PII/静默不阻塞五条 + 事件清单表，今后所有新埋点先登记再施工。',
    details: [
      '埋点链路沿用 #54 采集层：WBTrack.event → POST /api/track 恒 204 静默，track.js/server.js/sql 零改动',
      '心愿单/智能导入写路径绕过 cloudCrud 系在案 P1 旧债，本任务只挂埋点不修写路径（另案处理）',
      '看板「事件 TOP」面板无需改动，新事件随真实使用自然累积'
    ]
  },
  {
    id: 'v3.2.0-task55-analytics-board',
    version: 'v3.2.0',
    date: '2026-09-22',
    type: 'feature',
    typeLabel: '新增功能',
    title: '数据中心「访问统计」看板（任务书 #54/#55 / REQ-141 全站埋点一二期）',
    summary: '全站访问统计上线：数据中心新增「访问统计」tab（仅管理员可见，服务端 JWT + 管理员 uid 白名单两段鉴权，非管理员整块占位提示）。总览与单日监控双模式同一套组件：快捷范围（今日/近7天/近30天/近90天/自定义起止）× 粒度（小时/天/周/月）× 页面筛选（全部/主站/家宅公示/掉落公示）任选；PV/UV/日均DAU 三卡、SVG 手绘双线趋势图（hover 参考线+浮层数值，范围=今天+粒度=小时即单日逐时起量线）、导航 TAB 排行（次数/人数双口径）、分页面、来源域 TOP10、事件 TOP 四面板。数据链路：track.js 三壳静默采集 → /api/track 白名单入库（明文 IP 不落库，日盐 hash）→ 聚合 RPC 按东八区分桶（无事件桶补零折线不断）→ 90 天滚动清理每日自动执行。',
    details: [
      '埋点红线全继承：采集/查询任何失败不影响页面业务；看板对埋点表只读+定时删，不碰任何业务表',
      '身份口径：「人」= 登录 uid 优先、未登录取浏览器访客牌 vid；来源域只存域名不存全链接',
      '零依赖铁律：不引图表库/日期库/第三方统计脚本，SVG 手写、reduced-motion 降级',
      '管理员名单走服务器环境变量私聊配置，不进 git 不进文档'
    ]
  },
  {
    id: 'v3.2.0-task52-home-entry',
    version: 'v3.2.0',
    date: '2026-09-19',
    type: 'feature',
    typeLabel: '新增功能',
    title: '首页双入口大卡 + 登录墙公示链接 + 无公会遮罩主次调换（任务书 #52 WP2 / REQ-137 一期收尾 / REQ-138）',
    summary: '①仪表盘顶部新增双入口大卡（统计卡之前，全角色可见）：左「公会团队管理」（考勤、装备、心愿单——团长每晚的行政工作，十分钟打完）点击跳考勤页，右「家宅」（2062 件家宅装饰全量目录，来源筛选一键到位）点击跳家宅图鉴页签；复用 .card 体系，hover 提一档亮、按下缩放反馈，窄屏纵排。②未登录登录墙底部新增公示链接行「无需登录：家宅图鉴公示 · 副本掉落公示」（新 Tab 打开，样式降一级不抢登录主流程）。③无公会遮罩主次调换（REQ-138）：邀请码加入提为主路径（btn-primary + 引导「团员请向会长索取 8 位邀请码」），创建公会降次级（btn-ghost + 「你是会长？创建新公会」），顶部提示语改「加入公会后即可使用全部功能」；handleCreateGuild/handleJoinGuild 零逻辑变更。',
    details: [
      '纯前端：index.html 结构 + main.css 样式（.entry-cards/.auth-public-links/.auth-field-hint），零数据链路改动',
      '遮罩调换动机：多数注册者是团员，旧布局创建公会居视觉主位易引导误建会（同名山寨会=数据孤岛）',
      '遮罩文案零 emoji（上传通道破坏在案）；公示链接新 Tab 打开保持登录页驻留'
    ]
  },
  {
    id: 'v3.2.0-task52-nav-groups',
    version: 'v3.2.0',
    date: '2026-09-19',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '侧边栏导航两组式 + 小宠物图鉴预留位（任务书 #52 WP1 / REQ-137 一期收尾）',
    summary: '侧边栏导航分两组渲染：「公会团队管理」（仪表盘/成员/考勤/装备/心愿/报表/数据管理/数据中心/副本掉落，组内维持原顺序）与「家宅」（家宅图鉴 + 小宠物图鉴预留位——灰态禁用、不可点、title「数据侦察中，敬请期待」，REQ-137 二期预留）；更新日志移出分组沉底至用户中心之上（站点信息项非团队管理功能）。组头为纯视觉小标签（11px/弱色/字距微放宽），不可点不参与路由；全部 data-page/onclick/角色显隐逻辑零变更。顺手修订：侧边栏品牌标题字重 600→700（对齐 UI 设计规范 v2 §3「侧边栏标题 16/700 金」）。',
    details: [
      '拖拽排序（REQ-105）最小适配：组头/预留位不带 .nav-item 类、不入 nav_order 偏好、draggable 永 false；重排/落定后组头自动归位至组内首项之前，刷新后自定义顺序保持、换账号序不串（BUG-078 快照链）',
      '≤768px 侧栏整体隐藏（底部 Tab 导航），组头窄屏不可见属移动封存已知取舍',
      '数据中心超管显隐、通知红点宿主、问题反馈入口等既有行为全部不变（verify-task52-wp1.js 43/43）'
    ]
  },
  {
    id: 'v3.2.0-decor-catalog',
    version: 'v3.2.0',
    date: '2026-09-18',
    type: 'feature',
    typeLabel: '新增功能',
    title: '家宅图鉴（一期）：2062 件家宅装饰全量目录，七维筛选+详情弹窗（任务书 #51 / REQ-137）',
    summary: '新增「家宅图鉴」页签（侧边栏「副本掉落」下方，全角色只读）：12.x 家宅装饰全量目录 2062 件（2023 装饰+39 房间/户型），品质色网格卡片（128 图标+容量徽标）+ 七维筛选（名称搜索/分类/来源十类/资料片/容量档/摆放环境/可放宠物·房间开关）+ 详情弹窗（品质/容量/尺寸/摆放/分类子类/标签 chips/结构化来源十类逐类渲染，含价格五键形中英文词表与原文兜底）。货币/物品中文名映射经顾问终审（wago.tools DB2 官方 zhCN 客户端字符串出处）；裸贴图价查证=货币 3568「封存腐化」。免登录公示版（decor.html）随 WP2 交付。',
    details: [
      '数据通道：anon 直连 PostgREST 读 decor_catalog（公开目录表，只读零写入）；PostgREST 单请求 1000 行上限——分页循环拉满 2062 行后内存索引，筛选/翻页全程零请求',
      '性能：每页 60 件分页 + 图标 lazy 加载；41 件缺图标条目统一占位图+onerror 双保险',
      '来源渲染规格：商人/任务/掉落/成就/制造/商城/宝藏/事件/节日九类结构化渲染 + sources 空时 source_text 原文兜底（剥离 |c/|r/|n/|T|t/|H|h 标记），75 件官方无来源显示「来源未知」',
      '「可放宠物」筛选 = 官方子分类「宠物床」（11 件，数据驱动零清单常量）；3D 展示一期不做'
    ]
  },
  {
    id: 'v3.2.0-s2-temple-remnant-fix',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'fix',
    typeLabel: '问题修复',
    title: '掉落数据残项订正：塞塔里斯 7 件数值+2 件非大米池删除+珍玩装等订正（sql/29）',
    summary: '纯数据订正（schema 不动）：①删除 2 件非大米池掉落——防咬手套（塞塔里斯神庙/米利克萨，普通难度专属）与黎明之刃的战刃（密谋小径/利希尔·烬怒，外观解锁件）；②塞塔里斯神庙/塞塔里斯的化身 7 件订正为 292 勇士 1/6 档实测数值（official_item_id 置换 159xxx→239xxx，主/副属性键名数组与数值同步，icon_id/ilvl 不动）；③蛰伏盘蛇珍玩（烈毒之渊/乌拉特克）物品等级 344→324——游戏内 tooltip 截图实证，兑换物以冒险手册自有档轨（285/298/311/324）为准。',
    details: [
      '影响行数：DELETE 1×2 + UPDATE 1×8 精确吻合；S2 大米 207→205 件，公示页当前赛季 320→318 件',
      '同误标自查：slot=套装兑换物 且 ilvl=344 全库仅此 1 件；盘卷祭坛无兑换物掉落，不误伤',
      'BUG-101 跳过清单 8 件销账（7 件订正 + 防咬手套确证普通难度专属删除）；备份落 backup/2026-08-16-sql29/（四表全量+10 行全行 JSON 可回插）'
    ]
  },
  {
    id: 'v3.2.0-s2-dungeon-journal-ilvl',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '大米卡片装等对标冒险手册史诗显示档（292）',
    summary: '运营终裁：大米卡片装等+数值全面对标冒险手册史诗显示档。sql/28_s2_dungeon_journal_ilvl 将 S2 八本 dungeon_loot ilvl 由 311 订正为 292（勇士 1/6 显示档，游戏内两截图实证，UPDATE 207 行精确吻合；与 sql/27 已订正的史诗档数值同档）；大米卡片数值区下方新增灰色小注「装等/数值=冒险手册史诗显示档；实际掉落随钥石层数与宏伟宝库提升」。团本/巢穴维持现状（已同档准确）不加注，S1 大米无装等不带注。',
    details: [
      'boss_loot 零触碰（烈毒 318/321/324/344、潮缚 318 维持）；S1 大米 221 行保持 NULL 不回填',
      '插件 1.0.27 ilvl_tiers 回流后逐本复核，若某本 ≠ 292 按本微调（另起小批）',
      '备份落 backup/2026-08-16-sql28/（四表全量 pg_dump）；回滚语句见 sql 文件头注释段'
    ]
  },
  {
    id: 'v3.2.0-s2-stat-tier-fix',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'fix',
    typeLabel: '问题修复',
    title: 'S2 掉落卡片属性数值同档订正（BUG-101）',
    summary: 'S2 掉落卡片属性 chips 原显示裸基底模板值（219 级，如觉醒外衣敏捷 65），与物品等级 318 混搭成 Frankenstein 态；正确史诗档值在 *_tiers->\'mythic\'。sql/27_s2_stat_tier_fix 四条 UPDATE 将主/副属性 *_values 订正为 *_tiers->\'mythic\'（mythic 键在场才动），范围仅 S2（烈毒之渊/潮缚石窟/S2 大米八本），UPDATE 80/83/181/173=主 261/副 256 与 dry-run 精确吻合；硬门复核：觉醒外衣=敏捷162/智力162/急速130/精通58、觉醒恐牙胸甲=敏捷207/智力207/爆击209。',
    details: [
      'effect/venomcurse/ilvl 字段零触碰；S1 行全库无 mythic 键（0/0）无档可回填，随批报备运营裁',
      '跳过清单=塞塔里斯神庙 8 件（仅 legacy normal 档：防咬手套/克拉西斯封印者肩铠/堕落妖术师法衣/塞塔里斯的尖牙头盔/巢穴净化者护肩/沙漠卫士胸甲/蛇行神灵兜帽/重生巨蛇长袍），待插件 1.0.27 probe/游戏内取证补订',
      '备份双份落 backup/2026-08-16-sql27/（四表 pg_dump+行级 JSON 可回插）；verify-s2-ilvl.js 27/27 含 B3b/C5 断言'
    ]
  },
  {
    id: 'v3.2.0-s2-loot-ilvl',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'feature',
    typeLabel: '新增功能',
    title: 'S2 赛季掉落数据公示上线 + 装备卡片物品等级（REQ-116）',
    summary: 'S2 掉落数据 381 语句导入（sql/24_s2_loot_import）：烈毒之渊 101 件+潮缚石窟 12 件+S2 大米八本 207 件，公示页当前赛季 320 件（杂项/装饰/幻化按既定口径不入库 29 件）；装备卡片 meta 行新增「物品等级 X」（ilvl 非空才渲染，sql/26_s2_ilvl 静态表：烈毒按 BOSS 位次 318/321/324/344、潮缚全 318、S2 大米全 311，S1 存量不回填）；数据中心双掉落表单加「物品等级」录入框（可空、正整数校验）。',
    details: [
      '同档绑定（运营硬性前提，代码注释钉死）：装等显示档与 effect 数值必须同档——当前单值结构天然满足（effect=史诗档实测文本、ilvl=史诗档静态表值），日后拆档须联动切换',
      '错名订正复核零残留（曱/帯 0 行）；icon 互换件已校正；毒咒标恰 8 行全挂乌拉特克',
      '已知边界：2 件主手武器 slot 暂录「单手」+note 标注（库词表无主手词，前端词表支持后回迁）'
    ]
  },
  {
    id: 'v3.2.0-s2-darknight-rollback',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '至暗之夜世界首领掉落回滚出库（sql/25_s2_darknight_rollback）',
    summary: '运营终裁维持「世界BOSS掉落不入库」口径：至暗之夜 32 行 boss_loot 整体删除（含 08-06 遗留行），game_raids 至暗赛季回挂 S1；维度行（团本/BOSS）保留。至暗 type=world 本就被公开 RPC 剔除，公示页件数 320 零变化。',
    details: [
      '回滚依仗：四表全量 pg_dump + 至暗 32 行行级 JSON 备份（backup/2026-08-16-sql25/）',
      '插件采集侧不受影响：至暗之夜仍按「无难度维（世界首领类）」单档采集留痕，仅不入库'
    ]
  },
  {
    id: 'v3.2.0-addon-1026-final',
    version: 'v3.2.0',
    date: '2026-08-16',
    type: 'fix',
    typeLabel: '问题修复',
    title: '插件 1.0.26 定版：S2 掉落导出链真机全绿（BUG-094~099 六案收官）',
    summary: '插件 1.0.26 定版——档扫终版（按实例自适应有效档探测，世界首领类无难度维单档采集）+BUG-097 枚举回滚（多 BOSS 副本 2 号位起全 0 根治）+BUG-098 重试重选（冒烟后首跑劣化根治）+BUG-095 完整性质量门加件数量级闸+BUG-099 毒咒畸形色码加固剥码（hex 定案：色值段内嵌空格，四版全灭同一根因）。真机全绿：全量 A/B 双等 381 件（run 163904/164239）、毒咒八件 8/8、大米饰品 effect 27/27。',
    details: [
      '冒烟五连（1.0.22~1.0.26）+全量 A/B 双绿，判绿五条+附加项全过（细则顾问侧台账在案）',
      'BUG-100 立案（P2）：伪实例空掉落占位误伤 095 基线重建——修法定向=095 质量门占位检查排除已被 BUG-087 过滤的伪实例（或过滤前置），随定版后首版小修',
      '观察项：effect 数值缩放抖动（258518/159618 两件 A/B 微差）——S2 录库口径=effect 存史诗档文本、数值非稳定键'
    ]
  },
  {
    id: 'v3.2.0-addon-1015-s2-fix',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '插件 1.0.15：S2 掉落导出链根治（BUG-083~090 两跑定损+D 组全量）',
    summary: '插件 1.0.15：S2 掉落导出链根治——修复连跑爆栈与跨难度错位、逐段提交中断不丢数据、链中断看门狗红字提醒、伪实例过滤与导出日志可观测；写链路 syncActivity 收口统一入口。',
    details: [
      '待运营真机一次验收会话：跑 A→同会话不 reload 跑 B→/reload（可选跑 C 强制中断验断链留存），V1-V13 全判（步骤卡 Q4；含 271876 effect 全文+毒咒、后二必扫到档、双跑计数一致、跨跑带档率稳定）',
      'REQ-089 备案订正：S2 兑换物基数 5 件→20 件（毒咒/毒织/毒铸/毒锻 4 族 × 5 部位），送审件第七节已修正',
      '内部：WCL 考勤链路既存裸写点 syncActivity 收口 dbInsert，A7 写点门禁扩锁 cloud.js（wclAttendanceWrite 为既有登记例外不变）'
    ]
  },
  {
    id: 'v3.2.0-addon-1010-tooltip-fix',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '插件 1.0.10：特效/毒咒漏读双通道修复+版本打印修正（REQ-088 真机报障）',
    summary: 'S2 实采真机终验发现：部分装备（EJ 手册预览态，如觉醒恐牙胸甲）tooltip 有毒咒标签行/特效行但导出为空——1.0.9 的行首色码修复未根治。1.0.10 起采集端改双通道：SetItemByID 扫不到特效/毒咒行时自动回退物品链接 SetHyperlink 通道补扫；Probe 诊断加双通道对照输出。另修正导出启动语版本号硬编码（显示「1.0.7」→跟随实际版本）。',
    details: [
      '待运营真机回验：/wjdc probe 271876 取证对照 + 重导后 effect 非空、venomcurse=毒咒（步骤卡 Q1-Q4）',
      'REQ-089 备案情报：S2 兑换物正体=毒咒神像/残骸/圣像/遗物/雕像 5 件（导出 type 标「垃圾」），已入送审件附录'
    ]
  },
  {
    id: 'v3.2.0-bug080-sentinel-gate',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: '写后自检哨兵+新增写点门禁（任务书 #47 WP4，BUG-080 预防机制落地）',
    summary: '所有经 cloudCrud 的写操作在 reload 后自动自检缓存已含新值（新增=id 在列/删除=id 消失/更新=字段值一致），不一致即自动二次 reload 并 console 告警——「写成功但界面不刷新」从机制上自愈+留痕。新增写操作必须走 cloudCrud 的门禁立规入 AGENTS.md 与开发规范 §1.2，回归脚本以计数断言锁死现状白名单，新增绕过直调即红。',
    details: [
      '哨兵两态经真浏览器实证：正常写零误报；注入陈旧 reload 时告警并自动二次 reload 自愈，列表仍即时可见',
      '收口 wrapper（方案 a）按运营裁定记入长期演进，本批不实施'
    ]
  },
  {
    id: 'v3.2.0-bug081-season-align',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '副本掉落页赛季选择器对齐归位（任务书 #47 WP3，BUG-081）',
    summary: '≥1400 宽屏面板态下，赛季下拉留在 1100px 版心、右缘与右栏筛选面板/卡片区不对齐（悬浮错位）。两壳（登录页签+公开 data.html）赛季行所在轨道并入卡片区同一 292px 右偏移，右缘对齐归位；1366 折叠顶栏态零变动。',
    details: [
      '公开壳页头与登录壳赛季行分别并入卡片区偏移轨道（margin-left auto 吸收余量，与卡片区同机制）',
      'computed 实测：双壳 1920 右缘偏差 ≤2px、双壳 1366 零裁切零回退'
    ]
  },
  {
    id: 'v3.2.0-bug080-write-chain-audit',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '写链路刷新断裂系统排查+同族修复（任务书 #47，BUG-080）',
    summary: '「添加成员 toast 成功但列表不显示」系统排查：主链路（成员表单/导入/连加/切 tab）在当前构建逐环实证完好（写库→reload→缓存→渲染四环 dump 全通）；全站写路径对照排查（成员/考勤/装备/心愿/数据中心九区块/认领/公会/用户/偏好共 40+ 写点）发现同族实锤 1 处与边缘瑕疵 4 处，本包一并修复。预防机制方案（写路径收口 wrapper / 写后自检断言）已出方案书送运营裁定后施工。',
    details: [
      '实锤修复：退出公会后自愈切换到其他公会时当前页不重渲（停留旧公会数据，此时编辑会脏操作）——补 updateCloudUI+权限门+整页重渲',
      '瑕疵修复：活动保存/考勤保存/活动删除写失败时弹窗照关输入丢失→成功才关弹窗；WCL 同步考勤循环写中途失败（部分行已落库）不刷新→catch 兜底 reload；装备保存的心愿单联动失败静默→warning 明示+兜底刷新',
      '预防机制待运营定稿后落地，落地前回归 verify-task47 锁定主链路即时可见'
    ]
  },
  {
    id: 'v3.2.0-req092-item-icons',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '副本掉落卡片物品图标（任务书 #46 WP3，REQ-092 落地半）',
    summary: '副本掉落页（登录壳+公开壳双壳同源）装备卡片右上角渲染物品图标：数据中心掉落表单/列表/批量录入支持「图标ID」（可空），公开 RPC 白名单透出 icon_id（sql/29 待运营执行），图标按 assets/icons/items/{图标ID}.png 规则路径加载——懒加载不卡首屏，无图标ID或图片缺失时不显示、不占位、不破版。',
    details: [
      '素材管道 scripts/import-item-icons.js：运营供源图（纯数字 iconID.png）零依赖入库，首库约 300 枚待素材到位后执行',
      '迁移窗口防护：sql/29 执行前数据中心保存自动不携带 icon_id 键，录入链路不断'
    ]
  },
  {
    id: 'v3.2.0-addon-109-venom-icon',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '插件 1.0.9 毒咒+iconID 采集与转换器 v4（任务书 #46，REQ-110③/REQ-092 采集半）',
    summary: 'WoWButlerExporter 插件 1.0.7→1.0.9（1.0.8 跳号追平登记口径）：tooltip 绿字「毒咒」标签行采集进导出（venomcurse 字段），物品图标 iconID 经 GetItemInfo 第 10 返回值透传；转换器 wjdc_convert.py 冻结声明升 v4，venomcurse/icon_id 进 load rows 与零丢失比对集（_CMP_FIELDS 八键）。',
    details: [
      '诊断件 Probe 新增 tooltip 全行原样 dump（色码可见化），供真机取证',
      'REQ-089 兑换物展开：规则表送审件 docs/REQ-089-兑换物展开规则表-送审.md 待运营逐格确认，未施工——展开将改变 308 基线，确认前禁止动基线断言'
    ]
  },
  {
    id: 'v3.2.0-req088-effect-recollect',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '插件饰品特效补采修复（任务书 #46 WP1，REQ-088）',
    summary: 'S1 池 40 件饰品 39 件特效空串的根因修复：tooltip 特效行（「装备：…」绿字）行首带内联颜色码时，旧版行首锚定匹配失配。1.0.9 起匹配前先剥离行首色码/图标码/前导空白（纯文本行零影响），特效正常入导出。',
    details: [
      '根因经代码级排他论证（换行/多段落形态被排除，同版本 3 件采到证明色码个体级），真机终验走 Probe 全行 dump 取证',
      '修复后游戏内导出→converter 转换的特效非空率实测待 B 表 B1/B2 真机链路确认'
    ]
  },
  {
    id: 'v3.2.0-req095-member-server',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'feature',
    typeLabel: '新增功能',
    title: '成员服务器字段+同名口径升级（任务书 #45，REQ-095）',
    summary: '成员新增/编辑弹窗加「服务器」字段（可空=同服/未填），成员列表常驻服务器列（空显「—」）；同名唯一口径升级为「同服同名拦、跨服同名放行」——同公会跨服同名不再误拦。同名并存时全站成员名展示自动消歧为「名字（服务器）」。智能导入/WCL 导入解析出的服务器随导入落库，匹配按（名字+服务器）双键。',
    details: [
      '数据库迁移 sql/28（待运营执行）：raid_members 加 server 可空列，唯一索引重建为 (公会,名字,服务器) 活跃成员生效；迁移执行前产品自动降级（服务器不读写、成员功能不断链），执行后全量生效',
      '匹配统一口径：同名只有一个候选时宽松匹配（兼容存量成员未填服务器），同名并存时必须服务器精确相等',
      '装备分配「分配给谁」下拉内部改用成员 id（同名零碰撞），自定义名字输入保留'
    ]
  },
  {
    id: 'v3.2.0-bug060-cross-server-same-name',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '同名跨服成员创建被误拦修复（任务书 #45 并入，BUG-060）',
    summary: '同名不同服务器角色创建被拦「公会内已存在同名角色」——游戏现行设定同公会允许同名、前提不同服务器。随 REQ-095 服务器字段与三键唯一索引落地根治；撞离队同名「是否恢复」语义不变。',
    details: [
      '修复前根因：唯一索引停在 (公会,名字)，无服务器维度',
      '同服同名仍正确拦截并提示「同服务器已存在同名角色（跨服同名请填写服务器区分）」'
    ]
  },
  {
    id: 'v3.2.0-bug078-nav-cross-account',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '侧栏导航跨账号串号修复（任务书 #44 WP1，BUG-078）',
    summary: '同浏览器 A 账号拖拽调序→退出→B 账号登录，侧栏串了 A 的序。根因在前端换号残留：导航 DOM 重排后不还原、「无偏好=当前 DOM 序」把残留序当默认序、偏好内存态登出不清。修复：登出清偏好内存态与本地数据缓存、导航回默认序快照、登录后以当前用户 nav_order 为准（加载完成前默认序不抢跑）。',
    details: [
      'DOM 原序在任何重排前快照为默认序（initNavDragSort），无偏好时主动回快照而非沿用当前 DOM',
      '「上次公会」localStorage 键加用户维度（wow_raid_last_guild:{userId}），旧全局键不迁移、开键即删自然废弃',
      '服务端隔离本正常（任务书 #42 B14 口径），本修为纯前端收口，零 schema 零依赖'
    ]
  },
  {
    id: 'v3.2.0-bug079-back-to-today',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'fix',
    typeLabel: '问题修复',
    title: '考勤日历「今天」按钮更名「回到今天」（任务书 #44 WP2，BUG-079）',
    summary: '考勤日历视图翻页后回当月的按钮文案由「今天」改为「回到今天」，语义更明确。全站 grep 同义按钮扫齐，仅此一处（仪表盘「今日出勤」为统计标签非按钮，不动）。',
    details: [
      'goToToday() 逻辑零改动，纯文案；点击回当月主链路真浏览器实测'
    ]
  },
  {
    id: 'v3.2.0-req115-panel-slim',
    version: 'v3.2.0',
    date: '2026-08-13',
    type: 'improve',
    typeLabel: '体验优化',
    title: '副本掉落右栏筛选面板减重（任务书 #44 WP3，REQ-115）',
    summary: '≥1400px 悬浮筛选面板由「贴顶拉满到 viewport 底部」改为高度随内容收缩：height:auto + max-height（100vh − 顶部偏移 − 底部余量），内容超出才内部滚动。框体四边闭合、264px 宽、z=10 层级、两态一套 DOM 全部不动。',
    details: [
      '公开壳（data.html）与登录壳（#page-lootdrop）同一条公式，壳级 --dp-panel-top 变量回退值各自兜底',
      '1366（折叠顶栏态 sticky）/1920（面板态）双分辨率双壳实测入报告'
    ]
  },
  {
    id: 'v3.2.0-req097-picker-taxonomy',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '体验优化',
    title: '装备库选择器默认排除杂项+下拉对齐公示页分类（任务书 #31，REQ-097）',
    summary: '心愿单「添加心愿」与装备分配「添加装备」两处 picker（两面板同治）：列表恒定排除杂项与套装兑换物（不做切换入口）；部位下拉对齐公示页 12 项词汇（新增肩部/腕部，披风→背部、项链→颈部、戒指→手指），武器独立成下拉 4 项（单手/双手/远程/副手），护甲类型收敛 5 项（板甲/锁甲/皮甲/布甲/盾牌）。',
    details: [
      '词汇表单一真源：新建 js/lootTaxonomy.js，公示页三级 chips、picker 过滤、BUG-057 回填推导三处统一引用，禁第三份映射',
      '过滤口径实证：杂项真实标记为 slot=杂项（51 行）+ 套装兑换物（1 行），保留 138 件装备全部可筛选归属',
      'BUG-057 回填语义零改动：仅切换词表来源，表单大类/部位判定与旧表逐项一致'
    ]
  },
  {
    id: 'v3.2.0-bug077-batch-depart-label',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '问题修复',
    title: '批量离队弹窗按钮文案修正（任务书 #38 WP1，BUG-077）',
    summary: '批量离队确认弹窗按钮由「确认删除」改为「确认离队」（忙碌态「离队中...」），与离队软语义一致；批量删除（活动）入口保持「确认删除」不变。弹窗按钮文案按入口参数化，全复用处逐一核对。',
    details: [
      'openBatchDeleteModal 全部 2 处调用点核查：成员批量离队（改「确认离队」）、活动批量删除（保持「确认删除」）',
      '成员批量彻底删除为独立弹窗（四字解锁+「彻底删除」按钮），语义本已正确，未动'
    ]
  },
  {
    id: 'v3.2.0-bug075-password-8-chars',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '问题修复',
    title: '密码长度提示统一「至少 8 位」（任务书 #38 WP2，BUG-075）',
    summary: '服务端 422 弱密码提示由「至少 6 位」修正为「至少 8 位」，与 gotrue 实际校验（GOTRUE_PASSWORD_MIN_LENGTH=8）对齐；注册页/修改密码占位符与前端校验提示本已为 8 位口径，全站逐处核查一致。',
    details: [
      'mapAuthError 422 文案为唯一错配点；注册/用户中心占位符「至少8位，需含字母和数字」、passwordRuleError「密码至少 8 位」原已正确'
    ]
  },
  {
    id: 'v3.2.0-bug076-dead-selectors',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '问题修复',
    title: 'main.css 死选择器清理（任务书 #38 WP3，BUG-076）',
    summary: '清理侧栏公会行移除后的残留样式：.guild-bar 响应式规则 1 条、.guild-bar-role 组选择器 2 处；徽章族 .guild-member-role/.role-badge 仍有消费点，保留不动，渲染零变化。',
    details: [
      '删除前逐处核消费点：.guild-bar/.guild-bar-role 在 js/index.html 零引用；.guild-member-role（公会设置/切换公会）、.role-badge（topbar/公会卡）确认在用'
    ]
  },
  {
    id: 'v3.2.0-req110-venomcurse',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'feature',
    typeLabel: '新增功能',
    title: '副本掉落「毒咒」字段支持（任务书 #37，REQ-110 WP1）',
    summary: '掉落池数据模型新增毒咒标签字段（文本标签型，存「毒咒」，可空，未来其他咒直接存新值不再加列）；数据中心掉落录入/编辑表单加「毒咒」预设下拉（无/毒咒，禁自由输入），列表同步展示；副本掉落装备卡 meta 行新增「毒咒」绿色徽标，仅毒咒装备显示，毒咒效果文本仍走现有特效行。',
    details: [
      'boss_loot / dungeon_loot 两表加 venomcurse 列（sql/26），存量零回填（S1 无毒咒装备）',
      '公开 RPC get_public_loot_detail 白名单透出 venomcurse，双壳（登录壳/公开壳）同一渲染器自动覆盖',
      '徽标样式沿用 .dp-tag 徽标族，绿色调与特效行同族（.dp-tag-venom）；无毒咒装备卡片零变化'
    ]
  },
  {
    id: 'v3.2.0-req103-entry-consolidation',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '用户/公会入口整合：用户中心唯一入口·双卡同页（任务书 #36，REQ-103）',
    summary: '用户中心页顶部新增公会卡：公会名（服务器）+ 我的角色徽标 +「公会设置」「切换公会」两入口（复用现有弹窗）；右上角头像菜单精简为仅「退出登录」；侧栏公会行整行移除，未读通知点迁至「用户中心」导航项；左上角品牌+公会名（服务器）保持纯展示。',
    details: [
      '玩家ID 主展示=用户中心卡（REQ-094 菜单头部口径随本包修订移除）',
      '公会名显示统一走 BUG-073 归一的 guildDisplayName 真源；侧栏布局自然收拢零残留',
      '通知点只换宿主（显隐条件与数据源零变化）'
    ]
  },
  {
    id: 'v3.2.0-bug074-batch-depart-delete',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '成员批量工具条双功能：批量离队 + 批量删除（任务书 #35 WP1，BUG-074）',
    summary: '成员管理批量工具条升级为「已选择 N 人 [批量离队] [批量删除] [取消选择]」：批量离队 = 原批量删除的软语义改名归位（标记为离队、可恢复，仅对活跃行生效，已离队行跳过并注明）；批量删除 = 真删——考勤/装备历史保留灰色「已删除」、心愿单随人删、逐行进垃圾桶可查，确认需输入「彻底删除」四字。',
    details: [
      '批量删除确认弹窗：可滚动名单（名字+职业+状态）+ 考勤/装备/心愿历史合计 + 红字警示 + 四字解锁确认按钮',
      '逐行并发执行、完成后统一刷新；成功/失败计数提示，失败名单记 console',
      '全选行为不变（覆盖全部渲染行含可见离队组），REQ-049 注释与全选框判定已对齐真实口径'
    ]
  },
  {
    id: 'v3.2.0-bug073-guild-name-race',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '左上角公会名服务器名间歇显示（任务书 #35 WP2，BUG-073）',
    summary: '左上角公会卡名称行的服务器名不再时有时无：两条渲染路径（切换公会/改公会资料走裸名、首载登录走完整名）统一为同一拼接真源，任何路径最后写入都是同口径「公会名（服务器）」。',
    details: [
      '根因：cloud.js updateGuildUI 写裸名（无服务器名），app.js updateCloudUI 写完整名，最后写入者随路径不同而不同',
      '修法：guildDisplayName 单一拼接函数（server_name 空回退裸名不出空括号），三处写入点归一；显示格式零改动'
    ]
  },
  {
    id: 'v3.2.0-req109-att-bulk-trim',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '考勤弹窗批量按钮精简（任务书 #34 WP4，REQ-109）',
    summary: '考勤详情弹窗批量条移除「全部缺席」「全部替补」「全部请假」三按钮，保留「全部出席」；单个标记、勾选批量标记、保存考勤等其余功能不变。',
    details: [
      '三按钮及其引用零残留；共享 handler 保留供「全部出席」使用',
      '弹窗布局随按钮移除自然收拢，无空占位'
    ]
  },
  {
    id: 'v3.2.0-req108-dashboard-breakdown',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '仪表盘看板细分（任务书 #34 WP3，REQ-108）',
    summary: '团员总数卡下方新增细分行「正式 X · 替补 X · 试用 X · 离队 X」（为 0 的段不显示）；本月活动次数卡下方追加「取消 X 个」（0 不显示）。大数字与既有口径不变，数据均实时现算。',
    details: [
      '细分段动态拼接，分隔符随显示段自适应；存量英文状态（active/inactive）按既有口径归并',
      '与既有看板同一数据源（appData 现算），无新增缓存'
    ]
  },
  {
    id: 'v3.2.0-req106-topbar-seconds',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: 'topbar 时间精确到秒（任务书 #34 WP2，REQ-106）',
    summary: '右上角日期由「2026/8/11 周二」升级为「2026/8/11 周二 20:03:45」，每秒走动；页面隐藏期间跳过写入，切回立即恢复准确时间。',
    details: [
      '单一定时器随 topbar 生命周期，零依赖、登出/切页无泄漏'
    ]
  },
  {
    id: 'v3.2.0-req104-pw-shake',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '密码校验失败抖动反馈（任务书 #34 WP1，REQ-104）',
    summary: '修改密码与注册页密码框新增校验失败抖动动画：新密码不合规抖新密码框、两次不一致抖确认框、服务端拒绝（弱密码）同样触发；红字提示保留，抖动为增量感知；系统开启减弱动态效果时自动降级不抖动。',
    details: [
      '一处实现两处复用：水平衰减摆动 0.4s、幅度 ≤8px，连续失败可重复触发',
      '提交门禁（REQ-094）不变；字段失焦且内容不合规时同样给出一次抖动提示'
    ]
  },
  {
    id: 'v3.2.0-bug071-reports-deleted-row-height',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '报表「已删除」伪行行高修正（任务书 #33，BUG-071）',
    summary: '统计报表出勤率排名表中，已删除角色伪行的「已删除」徽标不再折行：伪行行高与正常数据行一致（1366 档实测同高 45-46px），徽标与名字同行。',
    details: [
      '根因：1366 档表格自动布局分给名字列的宽度不足以同放名字与徽标，徽标在空格处折行使行高增高',
      '修法仅限伪行最小选择器（rank-deleted-name）：名字单元格不折行 + 徽标紧凑化，正常数据行零触及，徽标文案与判定语义未动',
      '1366 档表格无横向滚动条（BUG-058）、职业列两字单行（BUG-070）逐值复测零回退'
    ]
  },
  {
    id: 'v3.2.0-req100-dashboard-recent',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '仪表盘「最近活动」状态徽标 + 只读预览跳转考勤（任务书 #32，REQ-100）',
    summary: '仪表盘「最近活动」每个条目一级显示状态徽标（正常/已取消，取消判定用既有 activities.status 字段），已取消条目整体灰化降饱和、徽标高对比实色；条目改为纯预览（原点击开考勤详情弹窗已移除），点击跳转考勤记录 tab 并滚动定位、高亮该活动 1.8s；活动已删除时落考勤 tab 顶部并提示「该活动已被删除」。',
    details: [
      '跳转当次自动勾选「含已取消」并清空其余筛选（只动当次筛选态），强制列表视图渲染定位但不改写用户视图偏好记忆',
      '删除活动后 dashboard 条目联动消失（既有刷新链完整，删除→重读→切页重渲），本包实测闭环含 F5',
      '只动显示层与跳转：考勤业务逻辑、数据表、RLS 零改动'
    ]
  },
  {
    id: 'v3.2.0-req096-force-relogin',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'improve',
    typeLabel: '功能优化',
    title: '改密成功后强制重新登录（验收修复小包，REQ-096）',
    summary: '修改密码成功后旧会话即刻失效：提示「密码已修改，请重新登录」并自动登出回登录页，新密码可正常登录。本口径推翻任务书 #29 WP1 的「会话保持」裁定。',
    details: [
      '登出走全站唯一 logout 路径：清理会话与公会态、全弹窗出栈、回登录页、登录按钮状态机复位',
      'toast 容器随应用视图隐藏，登录页同步落持久提示（绿色）；注册/登录按钮与强度条组件零改动'
    ]
  },
  {
    id: 'v3.2.0-bug072-rename-refresh',
    version: 'v3.2.0',
    date: '2026-08-11',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '改名后昵称显示即时刷新（验收修复小包，BUG-072）',
    summary: '用户中心修改显示名称成功后，顶部玩家ID卡（昵称部分）、页内昵称、右上角头像菜单与 topbar 昵称全部即时更新为新值，无需重进用户中心或刷新页面；F5 后不回落。',
    details: [
      '断点定位（DB-first 逐环核对）：改名写入与本地缓存更新正常，断在 render 环——玩家ID卡只在进入用户中心时渲染，保存后未重渲',
      '修法：保存成功后重读服务端用户并同步刷新全部显示点（用户中心卡片/昵称输入、topbar、头像菜单头），不做整页 reload'
    ]
  },
  {
    id: 'v3.2.0-bug070-reports-class-nowrap',
    version: 'v3.2.0',
    date: '2026-08-10',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '统计报表职业列 1366 档不再折行（BUG-070）',
    summary: '1366×768 档下，统计报表出勤率排名表的「职业」列不再两字折行（职业名最长 4 字「死亡骑士」）：仅对该列禁折行，表格自适配与无横向滚动条保持不变（BUG-058 修复零回退）。',
    details: [
      '根因：表格自动布局下职业列分得宽度不足 4 字，默认允许中文任意断行，遂两字一折',
      '修复：只对排名表职业列禁折行，其余列排版不受影响',
      '1366/1920 双档实测：表格无横向滚动条、「已删除」徽标完整可见'
    ]
  },
  {
    id: 'v3.2.0-task29-wp1-account',
    version: 'v3.2.0',
    date: '2026-08-10',
    type: 'feature',
    typeLabel: '新增功能',
    title: '账号体系完善 A 组：注册密码强度 + 修改密码 + 玩家ID（任务书 #29 WP1，REQ-094）',
    summary: '注册启用密码强度规则（≥8 位、须含字母和数字、拦截常见弱密码），输入实时显示弱/中/强三档强度条，不合规禁用提交；用户中心新增「修改密码」（当前密码服务端校验；改密后会话策略后经 REQ-096 调整为强制重新登录，见同版「功能优化」条目）；新增 BattleTag 风格玩家ID「昵称#5位数字」，用户中心顶部卡片一键复制，头像菜单昵称下方同步显示。',
    details: [
      '强度三档：弱（不合规，红）/中（合规，黄）/强（合规且更长更复杂，绿），修改密码表单复用同一校验组件',
      '修改密码：当前密码错误/强度不足/两次不一致均就地提示，成功 toast「密码已修改」（原「会话保持」口径已由 REQ-096 推翻：改密成功强制登出重新登录）',
      '玩家ID 数字段注册时随机分配、恒定不变，名字部分实时跟随改名；仅作展示识别，不参与任何鉴权与查重',
      '存量账号数字段由增量迁移统一补发（sql/25，运营执行）；登录时亦有幂等兜底分配'
    ]
  },
  {
    id: 'v3.2.0-task27-patch2-bug059',
    version: 'v3.2.0',
    date: '2026-08-10',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '装备分配「离队成员误显已删除」口径修正（任务书 #27-补丁2，BUG-059）',
    summary: '装备分配列表的分配人解析改为「成员 id 优先、名字回退」：新保存的分配记录携带成员 id，同名成员零碰撞；存量记录按名字匹配时放行离队成员命中、按真实状态显示——离队成员的装备行不再因垃圾桶同名而误显「已删除」。',
    details: [
      '保存装备分配时补写成员 id（既有字段，分配人选择流程不变、用户无感）；编辑既有分配保存时同步补 id',
      'id 可解析：在队正常显示、离队显示「已离队」；id 定位不到（已彻底删除）显示「已删除」',
      'id 为空的存量记录：名字命中在册成员（含离队）按真实状态显示；未命中查垃圾桶显示「已删除」，再未命中显示「已离队」',
      '已知限制（运营在案）：同名一删一留的存量记录，显示方向以在册成员为准'
    ]
  },
  {
    id: 'v3.2.0-task27-patch-display-fix',
    version: 'v3.2.0',
    date: '2026-08-10',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '装备库选择回填大类/部位修正 + 报表出勤率排名表自适配（任务书 #27-补丁，BUG-057/058）',
    summary: '从装备库选择装备后，「装备大类/装备部位」按库内 部位/类型 数据正确回填（心愿单与装备分配两面板同标准）；统计报表「出勤率排名」表在 1366×768 下不再出现横向滚动条，角色名与「已删除」徽标完整可见。',
    details: [
      'BUG-057：选饰品（如 艾林先知的凝视，库内类型字段为「其它」）不再错显 武器/单手锤——回填改以库内部位为主键、类型细分武器/副手，兼容插件采集词汇（单手/双手/远程等），缺数据字段保持现状可手改',
      '两面板同一解析函数同治，部位精确选中取代旧延时模糊匹配',
      'BUG-058：排名表去除固定最小宽度并收紧单元格内距，1366/1920 两档均无横向滚动条，信息不裁剪'
    ]
  },
  {
    id: 'v3.2.0-task28-wp5-lootdrop',
    version: 'v3.2.0',
    date: '2026-08-10',
    type: 'feature',
    typeLabel: '新增功能',
    title: '「数据公示」更名「副本掉落」并嵌入主应用（任务书 #28 WP5，REQ-086 收官）',
    summary: '原「数据公示」更名「副本掉落」；侧边栏入口改为应用内切换页签（与考勤记录、成员管理同款），不再新开页面。免登录公开页 data.html 原样保留（已分享链接不受损），双壳共用同一套渲染层与数据通道。',
    details: [
      '登录后在主应用内直接查看：赛季切换、分类/属性/来源筛选、搜索、团本与大秘境掉落池、套装一览，全部功能与公开页一致',
      '筛选条在页签内吸顶于顶部栏之下；特效卡悬浮生长、置灰提示、折叠记忆等行为双壳一致',
      '三角色（owner/editor/viewer）均可见，全部内容只读'
    ]
  },
  {
    id: 'v3.2.0-task28-wp4-contrast-fix',
    version: 'v3.2.0',
    date: '2026-08-09',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '公示页灰色系对比度达标：来源行与灰标签文字提亮（任务书 #28 WP4，WCAG AA）',
    summary: '公示页走查仅有的两处灰色系对比度不达标整改——装备卡来源行文字与部位/类型灰标签文字提亮，均达 WCAG AA 4.5 标准；标签底色、留白、间距、密度一律未动。',
    details: [
      '来源行文字 rgb(110,118,129)→rgb(150,158,170)，卡片底色合成对比度 3.36→5.71',
      '部位/类型灰标签文字 rgb(139,148,158)→rgb(165,173,185)，15% 灰合成底色对比度 3.98→5.41，标签底色不变',
      '件数徽标（副本/BOSS 名旁的 N 件角标）文字同步提亮至 rgb(165,173,185)（WP4 追加，运营拍板）'
    ]
  },
  {
    id: 'v3.2.0-task28-wp6-feature',
    version: 'v3.2.0',
    date: '2026-08-09',
    type: 'feature',
    typeLabel: '新增功能',
    title: '公示页过滤器二期：分类三级 + 来源实例级 + 筛选态平铺（任务书 #28 WP6，含 P1–P4 补丁及二轮/三轮/四轮/五轮修订）',
    summary: '筛选条新增「分类」组（第一组）：二级 tab 单选（全部/部位/武器/护甲，切换清空）+ 三级 chips 多选——部位 12 项（含饰品）、武器按类型白名单（魔杖归单手、法杖归双手、远程纯弓弩枪）、盾牌归护甲；来源组选中团本/大秘境后展开实例级 chips（带计数，点实例只看该本）；搜索/分类/属性任一激活时列表切换为全局平铺（无分组标题，顶部显示命中件数），清空自动恢复双池浏览。',
    details: [
      '分类三级 chips 数据驱动：当季无命中的 chip 不渲染（如「主手」本赛季无数据自动隐藏）',
      '平铺态下来源（含实例）退化为纯过滤；0 命中显示「无符合条件装备」并提供重置引导',
      '实例列表随赛季翻牌自动更新，S2 数据上线后无需改代码',
      'P1 特效悬浮形态重构：超长特效 hover 时卡片本体平滑向下生长、全文框内展开，来源行跟随卡片新底部全程可见，不再用浮层遮盖',
      'P2 分类组新增「全部」默认锚点 tab：未启用分类过滤时三级 chips 区不渲染',
      'P3 部位分类新增「饰品」（40 件），与套装兑换物区分口径不变',
      'P4 筛选联动置灰：当前组合下无命中的未选 chip 自动置灰不可点并附原因提示，已选 chip 不受影响',
      'P1-补 生长防抖：特效文本一次性完整排版，悬浮生长只是容器视口扩大、文本零位移零重排，折叠态省略观感不变',
      'P4-补 置灰点击反馈：点击置灰 chip 会抖动并浮出一行原因提示（2 秒渐隐），不再"死无反馈"',
      'P1-再补 覆盖式生长：悬浮展开/收回全程不推挤任何相邻卡片（展开收回连帧实测邻卡零位移），页面底部预留缓冲，末行卡片展开不抖滚动条',
      'P4-再补 置灰提示改底部 toast（与主应用通知同款、不遮命中计数）；平铺态「命中 N 件」并入吸顶筛选条末行，任意滚动位置完整可见不再半裁',
      'BUG-066 修复：折叠态省略号改为预留位排版，特效可见文字字字完整，不再被遮罩压盖',
      'BUG-067 修复：两行刚好放下的特效不再被误判溢出——省略号占位带改为仅超长特效卡使用，恰好放下的卡整行全宽直显、无省略号、悬浮不再多余展开',
      'BUG-068 修复：特效卡悬浮展开/收回动画双向对称——展开不再瞬时跳到位、收回不再先停后急缩，同一动画路径 200ms 平滑进出',
      'BUG-069 修复：页面滚动后悬浮展开特效卡不再盖住吸顶筛选条——卡片上半正常被条遮挡、仅向下展开部分可见'
    ]
  },
  {
    id: 'v3.2.0-task28-wp3v5-fix',
    version: 'v3.2.0',
    date: '2026-08-08',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '公示页特效悬浮展开：整段全文连续可见（任务书 #28 WP3-v5 R12 返修）',
    summary: '修复超长特效悬浮展开时前两行前文消失的问题——展开层改为显示特效全文：省略号只在折叠态出现，悬浮后整段特效从第一个字起连续可读，前文保持可见、续文自断点自然生长，无任何不可见占位区。',
    details: [
      '展开层内容 = 特效全文（同一文本流全程可见），废止上一版的隐藏前缀占位实现',
      '展开层与预览行同宽同字体原位覆盖，absolute 不推挤其他卡片；未溢出卡片依旧无悬浮'
    ]
  },
  {
    id: 'v3.2.0-task28-wp3v4-improve',
    version: 'v3.2.0',
    date: '2026-08-08',
    type: 'improve',
    typeLabel: '功能优化',
    title: '公示页装备卡：来源行锚底 + 特效续文自然接续（任务书 #28 WP3-v4 R11/R12）',
    summary: '装备卡来源行（实例 · BOSS · 套装归属）锚定卡片底部不动，短卡空白留在内容与来源行之间；超长特效悬浮展开改为自然接续——省略号只在折叠态出现，展开时续文从截断处接着预览末字内联生长、自然换行，不再另起面板块。',
    details: [
      '来源行 margin-top:auto 锚底，全页卡片贴底误差 ≤1px（分叉指环等短卡来源行不再随内容上移）',
      '特效展开层与预览行同宽同字体原位覆盖：隐藏前缀占位 + 可见续文同一文本流，视觉 = 一段连续文本从截断处继续生长'
    ]
  },
  {
    id: 'v3.2.0-task28-wp3v4-fix',
    version: 'v3.2.0',
    date: '2026-08-08',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '世界BOSS实例类型误标修正：至暗之夜剔出公示页（BUG-062，任务书 #28 WP3-v4 R13）',
    summary: '至暗之夜（鲁阿夏尔/索姆贝兰/普雷达萨斯/克拉格平，32 件）为世界BOSS，不属任何副本场景，此前 instance_type 误标「团本」混入公示页。已修正为 world 并从公示页剔除（数据保留）；巢穴（孢陨幽境/潮缚石窟）按裁定归团队副本口径保留展示。',
    details: [
      'game_raids.type 值域扩为 raid/lair/world；公开 RPC 以黑名单写法剔除 world（不误杀巢穴）',
      'wjdc 转换器分类修复：dict.json 透传实例类型，核对表对世界BOSS/巢穴分型标注——S2 翻牌作战清单前置项',
      '公示基线变更：S1 全部 308 = 团本 104 + 大秘境 204'
    ]
  },
  {
    id: 'v3.2.0-task28-wp3v3-improve',
    version: 'v3.2.0',
    date: '2026-08-08',
    type: 'improve',
    typeLabel: '功能优化',
    title: '公示页装备卡体验修订：内容驱动等高 + 特效续文展开（任务书 #28 WP3-v3 R1–R7）',
    summary: '装备卡废除恒占行高与占位空行，高度由内容驱动、同一行内自动对齐；超长特效悬浮时只展开被省略号截掉的续文，空间够用的特效整行直显、不再出现悬浮层；副属性星标裁切修复；来源筛选与掉落池区块联动折叠。',
    details: [
      '卡片只渲染有数据的行：无主属性卡副属性行紧跟部位行上移，无副属性卡特效行上提，不再出现漂浮空行',
      '特效悬浮展开层从预览行正下方续接被截文本，逐字接续全文；未溢出特效无省略号、无悬浮',
      '副属性⭐星标在任何缩放下完整可见；来源组 chip 间距与主/副属性组一致；选「团本/大秘境」时对应另一掉落池整段折叠'
    ]
  },
  {
    id: 'v3.2.0-task28-wp3v3-fix',
    version: 'v3.2.0',
    date: '2026-08-08',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '饰品特效数据链取证 + 3 条漏回写修复（BUG-061，任务书 #28 WP3-v3 R8）',
    summary: '公示饰品特效大面积缺失取证定案：丢失环节在插件采集端（wjdc 导出原文 409 物品仅 36 条带特效，39 件双空饰品导出时即为空串），转换器零丢失；另修复 3 条历史装载批次漏回写（暮色怨灵的低语/圣光印记/多曼纳尔控制台），三栏对账 导出 36 = 转换 36 = 库内 36 一致。',
    details: [
      '采集端特效空串问题转插件侧另立案，待插件修复后重跑导出回填',
      '公示页数据源增排「装饰品/幻化」类物品（R9，sql/22），套装兑换物保留不排除'
    ]
  },
  {
    id: 'v3.2.0-task23-patch3-feature',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'feature',
    typeLabel: '新增功能',
    title: '数据公示页交互优化：合并筛选条 / 特效卡展开 / 分区折叠 / 排除杂项（任务书 #23-补丁3）',
    summary: '公示页部位/类型下拉并入统一 chips 筛选条并按分组模板排序；特效装备卡统一尺寸、悬浮平滑展开完整特效；掉落区支持 BOSS 级与区块级两级折叠（页内记忆）；新增「排除杂项物品」开关；杂项物品永远沉底展示。',
    details: [
      '筛选条四组（部位/类型/主属性/副属性）：组内多选 OR、跨组 AND；部位与类型选项从数据动态聚合但按固定分组模板排序，模板外新值自动归「其它」组',
      '有特效的装备卡带高亮边框引导，悬浮（移动端点击）250ms 展开覆盖层显示完整特效，不影响周围卡片布局',
      '掉落网格内固定排序：装备 → 套装兑换物 → 杂项；折叠状态刷新页面内保持',
      '「排除杂项物品」默认关闭，旁置问号说明：勾选后屏蔽坐骑、玩具、装饰、配方、幻化及垃圾等'
    ]
  },
  {
    id: 'v3.2.0-task23-patch3-fix',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '副属性用字全站统一为官方「爆击」（任务书 #23-补丁3 修正项①+附）',
    summary: '公示页筛选枚举此前误写为「暴击」，导致按暴击筛选匹配不到任何装备；全站（公示页 + 主应用数据中心枚举/装备分配标签/颜色映射）统一为游戏官方用字「爆击」，筛选与库内数据精确匹配。',
    details: [
      '数据中心副属性写库枚举同步订正，杜绝后续再录出错配数据；存量旧字形数据展示时自动归一为爆击',
      '顺带修复：排除杂项开关旁的问号图标嵌在开关标签内，点击问号会误触开关'
    ]
  },
  {
    id: 'v3.2.0-task27-wp2-feature',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'feature',
    typeLabel: '新增功能',
    title: '成员彻底删除放开：历史保全 + 垃圾桶（任务书 #27 WP2）',
    summary: '任何成员现在都可以彻底删除，不再受历史记录有无限制。删除后其考勤与装备记录保留并灰色显示「已删除」，出勤率统计口径不变；被删成员进入「垃圾桶」表留存快照（含当时考勤/装备/心愿条数）可审计。',
    details: [
      '有历史成员删除需输入成员全名确认（同名角色场景靠输名区分，防误删）；零历史成员维持原确认文案',
      '心愿单为成员私有数据，随删除一并移除（确认弹窗内明示条数）',
      '考勤详情、装备分配、统计报表中已删除成员以灰色黯淡 + 「已删除」徽标展示，历史出勤率仍计入'
    ]
  },
  {
    id: 'v3.2.0-task27-wp1-improve',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'improve',
    typeLabel: '功能优化',
    title: '成员管理操作列垂直居中对齐（REQ-079）',
    summary: '已认领成员的角色名含认领人第二行撑大行高后，操作列图标组不再贴顶，与未认领行齐平居中。',
    details: [
      '已认领/未认领/已离队三种行态在 1366×768 与 1920×1080 两档宽度下对齐一致',
      '纯样式修复，零逻辑改动'
    ]
  },
  {
    id: 'v3.2.0-task24-patch2-feature',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'feature',
    typeLabel: '新增功能',
    title: '「添加角色」支持从插件导出文件一键导入（任务书 #24-补丁2②）',
    summary: '游戏内运行 /wjdc me 导出角色档案后，在添加角色弹窗选择导出的 character.json 即可一键填充全部字段：名称/服务器/区域/阵营/种族/职业/专精/等级/装等/所属公会。',
    details: [
      '字段格式与数据导出插件（任务书 #26）严格对齐；阵营、区域自动换算为表单选项',
      '职业/专精带入后与下拉联动一致：专精非法值自动清空并提示手选',
      '文件格式错误给出中文提示且不阻断手动填写；导入只填充表单，保存仍需点击「保存角色」，同服查重等校验不变'
    ]
  },
  {
    id: 'v3.2.0-task24-patch2-fix',
    version: 'v3.2.0',
    date: '2026-08-06',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '「添加角色」专精输入改站内标准下拉（任务书 #24-补丁2①）',
    summary: '原专精输入框在输入文字后下拉只剩匹配项，易被误判为「只有一个选项」；已改为与「职业」「区域」一致的标准下拉：未选职业时禁用并提示，选定职业后列出该职业全部专精。',
    details: [
      '更换职业时旧专精自动清空，避免脏数据',
      '专精数据源与成员管理一致（主数据优先、常量兜底）'
    ]
  },
  {
    id: 'v3.2.0-task24-patch-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '用户中心「添加角色」：弹窗透明修复 + 英雄榜链接解析补强（REQ-077①②）',
    summary: '添加角色弹窗内层容器此前没有任何背景样式导致整体透明，已补齐与全站弹窗一致的视觉；英雄榜链接粘贴后服务器英文 slug 自动映射为国服中文名（如 the-golden-plains→金色平原）。',
    details: [
      '弹窗透明根因：.modal-content 在样式表中零定义（仅用户中心弹窗族 2 处使用），补等效样式对齐公会设置弹窗，用户中心主弹窗 700px 宽度不受影响',
      '英雄榜链接三种格式（hash 型 / character-profile 型 / 带 cn 区域段）粘贴即解析：角色名、服务器、区域自动回填并短暂高亮，附「已解析」提示',
      '服务器映射以国服服务器清单为权威源，未收录的 slug 保留原值并提示手动核对；无法识别的链接提示「未识别链接格式，请手动输入」'
    ]
  },
  {
    id: 'v3.2.0-task24-patch-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '「添加角色」表单体验：职业→专精联动 + 链接清空钮 + 校验改站内提示（REQ-077③）',
    summary: '专精候选随所选职业自动联动（与成员管理同一数据源），英雄榜链接输入框新增一键清空按钮，保存校验不再弹出浏览器原生对话框。',
    details: [
      '选择职业后专精候选自动刷新；更换职业时已填的旧专精自动清空，避免脏数据',
      '英雄榜链接占位示例改为真实格式（https://wow.blizzard.cn/character/#/the-golden-plains/角色名），输入内容后右侧出现 ✕ 一键清空',
      '必填校验、同服同名查重提示统一为站内顶部消息条'
    ]
  },
  {
    id: 'v3.2.0-task24-wp2-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '服务器上游调用补「连接阶段」硬超时（524 疫苗）',
    summary: '修复隐患：请求超时计时只在连接建立后生效，TCP 连接与 TLS 握手阶段此前无超时覆盖，极端情况下保存操作可能长时间挂起。',
    details: [
      '全部上游调用（登录验证、数据库代理、WCL）从发起即计时：数据库代理 8 秒、登录验证 6 秒，到点主动断开并返回「上游连接超时，请重试」',
      '连接阶段请求从未发出，重试安全；GET 重试 1 次与写操作禁止自动重试的规则保持不变',
      '注入实测：黑洞环境（连接永不完成）下按时返回 504 不再挂死；正常链路零影响'
    ]
  },
  {
    id: 'v3.2.0-task24-wp1-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '选装备后「掉落BOSS」自动回填（装备分配与心愿单两面板，BUG-013）',
    summary: '从装备库（主数据）选定装备后，「掉落BOSS」按 掉落→BOSS 主数据链路精确回填，取代旧的延时文本模糊匹配；缺少 BOSS 数据时留空不报错。',
    details: [
      '与 REQ-063 赛季回填同一条解析链路，picker 条目携带 bossId 直查，不再靠 BOSS 名模糊包含匹配',
      '内置库/历史引用回退路径用原 BOSS 名兜底，历史保底显示不受影响；赛季回填行为不回归'
    ]
  },
  {
    id: 'v3.2.0-task23-patch2-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '成员管理职责多选筛选不出双职责成员 + 「全部职业」下拉箭头定位（REQ-075）',
    summary: '职责筛选同时勾选「治疗+输出」时，主专精织雾（治疗）+副专精踏风（输出）的成员筛不出；筛选条件改按主/副专精实时推导成员全部职责，多选为 AND 语义（必须同时具备全部选中职责）。',
    details: [
      '根因：筛选读的是成员存档的单一职责字段，未按主/副专精推导多职责集合',
      '修复后：勾选「治疗+输出」只显示双职责成员，单选语义不变，与职业下拉/搜索框/「显示已离队」组合联动不回归',
      '顺带修正：成员管理筛选条「全部职业」下拉箭头改为自绘样式，垂直居中、右侧留足间距（纯样式，不碰交互）'
    ]
  },
  {
    id: 'v3.2.0-task23-patch2-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '公示页主/副属性筛选项定稿为固定枚举',
    summary: '主/副属性筛选标签不再从已录入装备聚合（数据少时选项残缺），改为 WoW 封闭枚举全量：主属性 力量/敏捷/智力，副属性 爆击/急速/精通/全能。',
    details: [
      '选中某属性但当前赛季无匹配装备时显示空结果，属正常而非筛选项缺失',
      'AND 过滤、大秘境双视图联动、赛季切换复位等行为维持不变'
    ]
  },
  {
    id: 'v3.2.0-task23-patch-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '公示页筛选补全：套装三维筛选 + 掉落池主/副属性标签筛选（REQ-074）',
    summary: '数据公示页套装一览新增「职业/职责/专精」三维筛选；团本与大秘境掉落池新增主属性、副属性多标签筛选。',
    details: [
      '套装区：专精选项随职业联动，职责由专精推导（选职责=过滤出该职责全部专精的套装）',
      '掉落池：主/副属性标签数据源为掉落的主副属性数组，多标签为 AND 关系，单选/组合/清空结果集与条件严格一致',
      '大秘境「按 BOSS / 整体池」双视图下筛选均生效；赛季切换后全部筛选自动重置为默认'
    ]
  },
  {
    id: 'v3.2.0-task23-patch-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '公示页套装一览排序定稿：先按职业、再按专精',
    summary: '套装卡片不再乱序混排——同一职业的全部专精连续排完才进入下一个职业，顺序与游戏字典的职业/专精排序全站统一。',
    details: [
      '职业顺序取 game_classes.class_key，专精顺序取 game_specs.spec_key，公示页不另造顺序'
    ]
  },
  {
    id: 'v3.2.0-task23-patch-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '公示页套装徽标防重叠 + 首页/公示页 HTML 缓存补洞',
    summary: '套装卡片 2件/4件 徽标与长效果文本改为独立占位，长文本不再挤压重叠；index.html/data.html 外壳补 Cache-Control: no-cache，杜绝浏览器启发式缓存旧首页导致版本串机制失效。',
    details: [
      '徽标固定不压缩独立列，正文独占剩余宽度，全部套装卡片零重叠零溢出',
      'HTML 文档每次回源校验，配合 Last-Modified 新鲜则 304 不重传；带 ?v= 的 js/css 缓存策略维持不变'
    ]
  },
  {
    id: 'v3.2.0-task21-patchB-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '「认领人：XXX」移至角色名下方第二行',
    summary: '成员管理列表的认领人从操作列移到角色名单元格第二行，灰色小字不折行，操作列更清爽。',
    details: [
      '已认领行：角色名正下方第二行显示认领人（可见性仍受公会「认领人标签」开关控制）',
      '操作列只保留「待认领」「认领审核中」等交互标签与操作按钮，已离队视图同标准'
    ]
  },
  {
    id: 'v3.2.0-task21-patchA-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '认领需审核/仅管理者分配模式下，管理者「批准/认领自己」被误拒',
    summary: '认领需审核模式下，会长在审核区块批准自己的申请时报错「请提交认领申请」；仅管理者分配模式下会长认领自己也被拦。',
    details: [
      '根因：服务端认领护栏在做权限判定前就按认领方式拦截，把管理者的管理权短路',
      '修复：拦截前先判定身份，会长/管理一律放行（防线对普通成员不变）',
      '前端同步：认领需审核模式下，管理者点「待认领」改为与自由认领相同的确认后直接生效，普通成员仍是提交申请'
    ]
  },
  {
    id: 'v3.2.0-task23-wp2-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '数据公示页（免登录公开，REQ-073）',
    summary: '新增免登录公开页 data.html：不登录即可查看团本/大秘境掉落池与套装一览，链接可分享。',
    details: [
      '赛季切换（默认当前赛季）全页联动；团本按 BOSS 三级浏览，大秘境独立分区带「按 BOSS/整体池」视图切换，套装按 赛季×职业×专精 展示',
      '部位/类型筛选与装备名搜索对团本、大秘境两区同时生效；无数据赛季分区显示「数据维护中」',
      '主应用侧边栏新增「数据公示」入口（全角色可见，新开标签页）；公开页只读，匿名仅能访问游戏字典数据'
    ]
  },
  {
    id: 'v3.2.0-task23-wp1-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '大秘境掉落池主数据（REQ-072）',
    summary: '数据中心新增「大秘境掉落」区块：副本 → BOSS 分组维护掉落，支持无法归属 BOSS 的整体池条目。',
    details: [
      'BOSS 管理支持挂副本（与挂团本二选一，数据库约束保证），大秘境掉落按副本 → BOSS 分组增删改',
      '批量录入格式：副本名,BOSS名（可留空=整体池）,装备名,部位,类型,主属性,副属性,特效，非法行报行号跳过',
      '同一副本内整体池同名装备自动去重；数据仅产品超管可维护'
    ]
  },
  {
    id: 'v3.2.0-task22-patch-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '职责图标修正与换装补漏（REQ-071）',
    summary: '职责图标换为完整圆形官方图；心愿单/装备分配补上职业图标与职业色 tag；成员管理专精列与操作列版式统一。',
    details: [
      '坦克/治疗/输出图标换新：蓝盾/绿十字/红剑完整圆形官方图，成员职责列、编辑弹窗等全站生效',
      '心愿单：需求成员列改职业图标+职业色 tag，专精列补专精图标；装备分配「分配给」列同款成员职业 tag（「未认领」小字保持在 tag 外）',
      '成员管理：专精列改职业色 tag（主/副专精同行排列不折行），操作列图标与认领区压缩进同一行不换行，出勤率列对齐修正',
      '三处职业色 tag 共用同一套渲染组件，色值统一取官方职业色'
    ]
  },
  {
    id: 'v3.2.0-task22-wp3-fix2',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '改名后公会内名字快照不同步',
    summary: '用户中心改名后，公会成员列表、认领审核区块、「认领人：XXX」标签里他人看到的仍是旧名字。',
    details: [
      '改名保存成功后，本人所有公会的名字快照即时同步为新名，他人视角立刻显示新名',
      '服务端同步加护栏：任何人只能改自己的快照字段，代他人改、夹带其他字段一律拒绝'
    ]
  },
  {
    id: 'v3.2.0-task22-wp3-fix1',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '部署后用户端跑到旧版脚本',
    summary: '页面引用的 js/css 无版本标识，CDN 与浏览器双重缓存会导致界面是新的、交互是旧的。',
    details: [
      'index.html 全部本地 js/css 引用加版本查询串，发版递增即破缓存',
      '版本号统一写在 index.html 顶部注释，递增纪律已写入开发规范'
    ]
  },
  {
    id: 'v3.2.0-task22-wp3-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '公会设置：保存栏吸附底部 + 认领方式说明分段',
    summary: '公会设置弹窗底部新增常驻保存栏，滚动到任何位置都能保存；认领方式三档说明改为一行一个模式。',
    details: [
      '底部保存栏左侧在有改动时提示「有未保存的修改」，右侧保存按钮与原按钮同逻辑',
      '认领方式说明四行分排：自由认领 / 认领需审核 / 仅管理者分配 / 切换不影响已存在的认领'
    ]
  },
  {
    id: 'v3.2.0-task22-wp2-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '职业/专精/职责官方图标换装（REQ-069）',
    summary: '全站职业、专精、职责徽标从 CSS 色块换装为魔兽官方图标（56 枚），图标+文字同行显示。',
    details: [
      '素材：13 职业 + 40 专精 + 3 职责官方 PNG，集中映射 js/iconMap.js 全站唯一取图处',
      '成员管理列表职业列改为「图标+文字」职业色描边 chip，主专精带专精图标，职责图标同步换装',
      '成员编辑弹窗职责选择、考勤名单、用户中心「我的认领」同步换装',
      '缺图自动回退文字徽标不裂图；旧色块样式保留为回退'
    ]
  },
  {
    id: 'v3.2.0-task22-wp1-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '成员管理列表对齐收口（REQ-068）',
    summary: '成员/装备/心愿/统计同款表格行内垂直居中统一，徽标不再折行撑歪行高。',
    details: [
      '全表单元格垂直居中；表格内徽标统一 20px 高、不换行，与同行文字基线对齐（修复状态「正式」、职业「恶魔猎手」徽标折行）',
      '操作列图标组统一尺寸间距并整组居中，认领区（待认领/认领人）与图标组对齐',
      '成员表加入日期列不再折行；长角色名/多副专精/多职责极端行行内容保持居中',
      '已离队视图、装备分配、心愿单列表同标准修复'
    ]
  },
  {
    id: 'v3.2.0-task21-wp2-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '认领治理三档公会开关（REQ-067）',
    summary: '公会可自选认领方式：自由认领 / 认领需审核 / 仅管理者分配，仅会长可改。',
    details: [
      '自由认领（默认）：维持现状，成员自助认领先到先得，存量公会不受影响',
      '认领需审核：成员提交认领申请后显示「认领审核中」，管理者在成员管理顶部审核区块批准或拒绝，审批结果通知申请人；批准瞬间若角色已被抢领会明确报错不覆盖',
      '仅管理者分配：成员无自助认领入口（hover 可见归属说明），由管理者在编辑成员时统一指定',
      '服务端代理同步升级：审核/分配模式下 viewer 直写认领一律拦截；认领申请仅放行本人、未认领成员、审核模式公会，同一角色仅允许一条待审申请',
      '需先执行数据库增量迁移（sql/15）后生效'
    ]
  },
  {
    id: 'v3.2.0-task21-wp1-fix',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '账号显示名两处不一致（BUG-052）',
    summary: '用户中心改的显示名与右上角显示的不是同一个字段，改名后右上角不生效。',
    details: [
      '统一为唯一真源：账号显示名只存 auth user_metadata.display_name，用户中心保存直接写它',
      '改名后右上角立即显示新名字，不用重新登录；刷新、换设备登录后依旧一致',
      '旧的 user_profiles.display_name 字段不再写入，仅作老数据回退展示'
    ]
  },
  {
    id: 'v3.2.0-task21-wp1-improve',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'improve',
    typeLabel: '功能优化',
    title: '认领相关说明文案补齐',
    summary: '公会设置「认领人标签」开关补用途说明；成员编辑弹窗的认领人指派入口补提示，不再难找。',
    details: [
      '开关下方新增灰色小字：控制心愿单与装备分配列表是否显示每个角色背后的认领人，关闭后仅管理者在成员管理中可见认领状态',
      '成员编辑弹窗「认领人」分组新增说明：管理者可在此直接为成员指定、调整或解除认领人'
    ]
  },
  {
    id: 'v3.2.0-task21-wp1-feature',
    version: 'v3.2.0',
    date: '2026-08-05',
    type: 'feature',
    typeLabel: '新增功能',
    title: '认领二次确认 + 「待认领」明示（REQ-066）',
    summary: '认领不再一键即中：先弹确认框讲清用途再生效；未认领的行显示明确的「待认领」标签。',
    details: [
      '确认弹窗说明认领含义：绑定账号先到先得、数据聚合到「我的认领」、管理可调整、领错可自行解除',
      '未认领的成员行从单个金锁图标改为灰字描边的「待认领」可点击标签，点击即弹确认框',
      '已认领行显示不变：他人认领显示「认领人：XXX」（受公会开关控制），本人认领保留解除入口'
    ]
  },
  {
    id: 'v3.2.0-task16-refactor',
    version: 'v3.2.0',
    date: '2026-08-02',
    type: 'refactor',
    typeLabel: '模块调整',
    title: 'Supabase SDK 改为本地内嵌',
    summary: '前端 Supabase JS SDK 由海外 CDN 引用改为随站点本地加载，首开不再依赖外部 CDN 可用性。',
    details: [
      'index.html 仅改 script 引用一行，SDK 文件（supabase-js@2 官方版）存放于 assets/vendor/ 随站点分发',
      '业务逻辑零改动，登录/读写行为与之前完全一致'
    ]
  },
  {
    id: 'v3.2.0-task15-refactor',
    version: 'v3.2.0',
    date: '2026-08-02',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '数据库迁移至国内自托管（REQ-035）',
    summary: '数据库由海外 Supabase 云整体迁移至国内自托管服务器，国内读写不再跨太平洋，写入超时根治。',
    details: [
      '数据一行不丢：切换前最终导出，public + auth 全部 42 张表逐表对账全等（成员/考勤/心愿/装备/主数据全量）',
      '老用户登录态保留：复用原 JWT 密钥，全员免重新登录',
      '国内实测热请求 0.10~0.14 秒，告别跨太平洋 524 超时',
      '业务代码零改动，功能与权限行为与迁移前完全一致'
    ]
  },
  {
    id: 'v3.2.0-task14-patch4-feature',
    version: 'v3.2.0',
    date: '2026-07-29',
    type: 'feature',
    typeLabel: '新增功能',
    title: '装备库选择自动带出赛季',
    summary: '装备分配从装备库选择装备后，按来源链路自动回填「赛季」字段。',
    details: [
      '确认选择后按 掉落→BOSS→团本→所属赛季 链路推导赛季名（如 12.1 团本 → S2），自动填入分配行「赛季」',
      '装备无来源或链路任一环节缺数据时赛季留空，不报错、不阻断填充',
      '内置库回退路径（回滚开关）同样按团本名反查赛季处理'
    ]
  },
  {
    id: 'v3.2.0-task14-patch4-refactor',
    version: 'v3.2.0',
    date: '2026-07-29',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '活动「团队标签」并入「团号」',
    summary: '创建/编辑活动面板的旧「团队标签」（蓝色徽章）与新「团号」（黄色徽章）去重，只保留团号。',
    details: [
      '数据迁移：旧团队标签有值且团号为空的记录，旧值迁入团号（增量 SQL sql/13，待运营执行）',
      '面板只保留「团号」一个字段；旧蓝色团队标签徽章下线，团号黄色徽章规则不变（纯数字→「N 团」、文字→「团号：X」、空不显）',
      '时间冲突检测分组键同步切换为团号：同团号同日时段交叉仍黄色警告，不同团号互不干扰',
      '数据库旧列 team_tag 随 sql/13 一并删除（已评估无其他引用方）'
    ]
  },
  {
    id: 'v3.2.0-task14-patch3-feature',
    version: 'v3.2.0',
    date: '2026-07-29',
    type: 'feature',
    typeLabel: '新增功能',
    title: '活动「团号」徽章',
    summary: '活动新增团号字段，考勤卡片直接显示「N 团 / 团号：X」徽章。',
    details: [
      '创建/编辑活动面板新增「团号」输入框（可空），填纯数字显示「N 团」、填文字显示「团号：X」、留空不显示',
      '活动卡片徽章区布局重做：文字徽章不再被裁剪，与手动标记徽章/WCL 复盘按钮排列协调',
      '旧活动记录无团号字段照常渲染，无需删改历史数据（增量 SQL 执行后生效）'
    ]
  },
  {
    id: 'v3.2.0-task14-patch3-improve',
    version: 'v3.2.0',
    date: '2026-07-29',
    type: 'improve',
    typeLabel: '功能优化',
    title: '套装名物化与效果独立填写',
    summary: 'S1/S2 套装名真实写入全部专精行，2件/4件效果不再绑定套装名。',
    details: [
      '套装名物化：S1/S2 已录套装名真实写入该职业全部专精行（共 77 行），不再依赖占位联动显示',
      'S2 十三职业官方套装名全量入库（翡翠督军的统御 / 祝圣烈焰之耀 / 潜伏蝰蛇的伏击 等）',
      '解除绑定：套装名为空时 2 件/4 件效果也可独立填写保存'
    ]
  },
  {
    id: 'v3.2.0-task14-patch3-fix',
    version: 'v3.2.0',
    date: '2026-07-29',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '装备库确认链路、专精表对齐与下拉合并',
    summary: '修复装备库「确认选择」无反应（BUG-051），特效重复前缀、专精表列对齐、「其他」下拉合并。',
    details: [
      '修复装备库选择面板可选中但「确认选择」无反应（BUG-051）：主数据装备 UUID 未加引号导致选中失效',
      '修复装备卡片特效显示「装备：装备：」重复前缀：录入文本已含前缀时显示层不再重复添加',
      '修复数据中心专精区块 13 个职业表格列宽不一：四列固定宽度，全职业左对齐同一位置',
      '掉落池部位/类型下拉删除单列「其他」，统一保留「其他（手动输入）」，历史已存"其他"值照常显示编辑',
      '修复日期输入框 Ctrl+A 全选时原生 yyyy/mm/dd 白色高亮透出：拦截全选快捷键，空值框也只显示中文占位',
      '清除掉落池测试垃圾数据 3 行，9 张主数据表全量复查'
    ]
  },
  {
    id: 'v3.2.0-task13-patch',
    version: 'v3.2.0',
    date: '2026-07-28',
    type: 'feature',
    typeLabel: '新增功能',
    title: '品牌焕新「魔兽管家」与界面组件升级',
    summary: '全站启用新品牌「魔兽管家 WoW Butler」，团本自定义下拉、头像菜单、职业图标、身份徽章全面上线。',
    details: [
      'V2.2 主数据层：团本/BOSS/职业/专精/赛季/大米/掉落池/套装 9 张字典表入库，游戏更新不再发版',
      '新增「数据中心」维护页（仅产品超管可见）：九区块维护 + 职业专精字典一键导入 + 掉落批量录入',
      '套装按 赛季×职业×专精 展开维护（12.1 套装按专精区分），掉落池支持特效与主/副属性标签',
      '考勤编辑弹窗新增实时统计行：已登记人数与出席/替补/请假/缺席/迟到即时汇总',
      '全站品牌焕新「魔兽管家 WoW Butler」：侧边栏盾标、登录页大标、页签标题与 favicon 全量替换',
      '团本名称升级为自定义下拉面板：暗色浮层、输入过滤、最近使用置顶、其他手输兜底、键盘可用，输入框右侧新增 ✕ 一键清空重选',
      '职业与职责本地图标 16 枚（单色职业色），成员列表、考勤名单、导入预览同步启用',
      '身份徽章重设计：盾形底+图标+文字（会长金/编辑蓝/浏览灰），公会栏、成员列表、头像菜单旁统一'
    ]
  },
  {
    id: 'v3.2.0-task13-fix',
    version: 'v3.2.0',
    date: '2026-07-28',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '界面组件与窄屏修复',
    summary: '原生控件深色渲染、活动卡片布局、手动标记浮层、窄屏表格横滚。',
    details: [
      '修复深色主题下日期/时间选择器、下拉箭头等原生控件图标看不清',
      '修复活动卡片居中大空白：信息组左对齐、出勤数据靠右',
      '修复手动标记明细展示：改为预览页内嵌折叠区，就地展开完整列表（替代悬浮浮层）',
      '修复装备分配等宽表窄屏看不到右侧列：纳入横向滚动体系、表头吸顶、首列钉住',
      '修复统计报表缺席榜被挤成贴边竖条、出勤率图表成员名重叠（旋转 45°+省略号）',
      '修复退出公会/退出登录后登录按钮卡"登录中..."：按钮状态机闭环，失败复位+错误提示',
      '修复切换公会弹窗内退出登录偶发不跳转登录页：任何入口退出统一清会话、弹窗全出栈、直达登录页',
      '修复字典导入器读外部文件失败：改读内置快照一键入库，连点不重复',
      '修复数据中心九区块保存按钮点击无反应（按钮事件复位缺陷），九区块全链路实测通过',
      '修复专精职责/图标导入缺失与错配：导入以快照为准强制覆盖，图标缺省回填职业图标',
      '修复职责下拉"空值"假象：26px 下拉文本被裁剪，13 职业职责全部正常显示',
      '修复日期输入 focus 态透出英文格式、考勤筛选行日期与复选框重叠',
      '日期范围筛选框改为仅"自定义"时显示',
      '装备库选择列表只列主数据团本装备，旧英文装备历史引用保底显示',
      '活动卡片"手动标记"改为文字标签，大秘境"新本"否项红色语义化',
      '日期输入全站中文化：年月日中文显示，保留原生选择器'
    ]
  },
  {
    id: 'v3.2.0-task13-improve',
    version: 'v3.2.0',
    date: '2026-07-28',
    type: 'improve',
    typeLabel: '功能优化',
    title: '交互感知与中小分辨率适配',
    summary: '角色变更全程有感知、冲突直显、手动标记明细、离队分组、1366×768 适配。',
    details: [
      '调整成员角色全程有感知：变更中禁用防重、成功 toast、失败就地提示并回滚选择',
      '时间冲突的活动卡片直接显示冲突小字，不再依赖悬浮',
      'WCL 同步预览"N 条已手动标记"可展开逐行明细（成员：状态）',
      '开启「显示已离队」时离队成员集中底部分组展示',
      '登录/注册按钮文本居中（默认态与"登录中.../注册中..."忙碌态一致）',
      '1366×768 中小分辨率适配：间距收紧、弹窗限宽、昵称省略、侧边栏可折叠'
    ]
  },
  {
    id: 'v3.2.0-task13-refactor',
    version: 'v3.2.0',
    date: '2026-07-28',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '导航重构与组件规范统一',
    summary: '头像菜单导航、按钮/标签/表格规范统一、更新日志四维门禁。',
    details: [
      '右上角改为头像菜单：用户中心 / 切换公会 / 退出登录收进头像下拉，功能不变',
      '按钮四级规范（主/次幽灵/危险/文字）全站收口',
      '标签体系统一尺寸与语义色板（金管理/红危险/灰中性/黄警告/蓝信息/绿成功）',
      '表格五表统一：文本左/数字右/状态居中 + 斑马纹 + 悬停高亮 + 吸顶表头',
      '更新日志四维分类确立为发布门禁（开发规范第五章）'
    ]
  },
  {
    id: 'v3.2.0-task11',
    version: 'v3.2.0',
    date: '2026-07-27',
    type: 'feature',
    typeLabel: '新增功能',
    title: 'WCL 战斗日志深度集成',
    summary: '从 WCL 链接导入名单、一键同步考勤，参战快照永久留存。',
    details: [
      '从 WCL 链接导入成员名单（智能导入新标签页，自动识别职业与服务器）',
      '已挂 WCL 链接的活动可一键同步考勤：全勤/部分参战/未匹配三区预览，不覆盖手动标记，重复同步幂等',
      '同步成功后参战名单快照存入活动，免费日志过期后仍可查'
    ]
  },
  {
    id: 'v3.2.0-task12',
    version: 'v3.2.0',
    date: '2026-07-27',
    type: 'feature',
    typeLabel: '新增功能',
    title: '考勤批量操作、筛选与活动状态',
    summary: '考勤筛选、批量标记/删除、活动取消恢复、软删除，考勤管理全面提效。',
    details: [
      '考勤列表筛选：按成员、状态、时间范围（含本赛季）过滤，实时显示出勤率小计',
      '考勤详情勾选多人后批量标记出席/缺席/替补/请假',
      '活动列表与成员管理支持勾选后批量删除（二次确认、逐条列明）',
      '活动可取消/恢复：取消后灰显且不计入出勤率，恢复即重新计入',
      '成员删除改为软删除：标记「离队」不丢历史记录；同名再添加可一键恢复',
      '活动团队标签同日时间交叉时黄色高亮预警；团本名称下拉记住最近使用'
    ]
  },
  {
    id: 'v3.2.0-task12-fix',
    version: 'v3.2.0',
    date: '2026-07-27',
    type: 'fix',
    typeLabel: '修复BUG',
    title: '考勤与导入稳定性修复',
    summary: '视图偏好串号、假成功、弹窗遮挡、加载不全、导入撞唯一约束等一批稳定性修复。',
    details: [
      '修复考勤视图偏好串号：按账号+公会记住列表/日历选择，换身份不再错乱',
      '修复智能导入确认按钮可重复点击导致重复导入',
      '修复 WCL 同步预览「添加为成员」被弹窗层叠遮挡无响应',
      '修复批量删除活动/成员偶发"假成功"（提示成功但列表不刷新），并修复偶发刷新后数据加载不全（失败时页面明确提示）',
      '修复智能导入撞同名报"云端同步出错"：识别唯一约束冲突给出具体中文原因，单行失败不再拖死整批',
      '修复离队成员操作列残留无效删除按钮（改为恢复按钮）；聚合确认后预览行状态即时更新；状态列文字不再竖排换行',
      '防御性加固：考勤整表保存时名单外的既有考勤行按原状态保留'
    ]
  },
  {
    id: 'v3.2.0-task12-improve',
    version: 'v3.2.0',
    date: '2026-07-27',
    type: 'improve',
    typeLabel: '功能优化',
    title: '考勤感知与提示优化',
    summary: 'WCL 同步全程提示、红区成员一键添加、未标记成员常驻提醒。',
    details: [
      'WCL 同步写入期间提示"请勿关闭页面"，成功后常驻提醒手动标记日志外成员',
      'WCL 同步预览红色未匹配角色可一键添加为成员，添加后自动纳入考勤写入',
      '已结束活动的考勤可随时补录修改，报表即时重算'
    ]
  },
  {
    id: 'v3.2.0-task12-refactor',
    version: 'v3.2.0',
    date: '2026-07-27',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '出勤率统计口径调整',
    summary: '已取消活动不再计入任何人的出勤率，数据保留可恢复。',
    details: [
      '出勤率统计全站过滤已取消活动（数据保留，仅统计口径调整）',
      '成员"删除"语义统一为软删除（标记离队），历史考勤/装备记录全保留'
    ]
  },
  {
    id: 'v3.2.0',
    version: 'v3.2.0',
    date: '2026-07-26',
    type: 'feature',
    typeLabel: '重大更新',
    title: '安全鉴权、权限体系与体验优化',
    summary: '服务端公会级写入鉴权上线，浏览权限只读模式，装备心愿单双向联动，全站出勤率口径统一；下线飞书同步与本地模式。',
    details: [
      '—— 新增功能 ——',
      '服务端公会级写入鉴权（会长/编辑/浏览三级权限，26 项自动化验证）',
      '浏览权限只读模式；会长可提升成员为编辑',
      '非会长成员退出公会（二次确认+通知管理者）',
      '装备分配 ↔ 心愿单双向联动（自动创建/标记已获取）',
      '同服务器角色名唯一性拦截',
      '活动可挂载 WCL 战斗日志链接，成员一键直达复盘',
      '—— 修复bug ——',
      '修复注册/创建公会/加入公会无反应（准入链路三处失效）',
      '修复 Top5 出勤率统计口径错误（全站统一算法源）',
      '修复退出公会报错、认证提示英文、昵称保存不生效',
      '修复活动时间不显示、角色重复保存',
      '—— 功能优化 ——',
      '删除活动响应提速（写链路减半）',
      '旧活动时间统一回填 20:00–23:00',
      '成员表新增职责列，考勤默认列表视图，活动时长实时显示',
      '—— 模块调整 ——',
      '下线飞书同步模块、下线本地模式',
      '版本标识简化为纯版本号'
    ]
  },
  {
    id: 'v3.0.0',
    version: 'v3.0.0',
    date: '2026-07-22',
    type: 'feature',
    typeLabel: '重大更新',
    title: '用户中心与英雄榜集成',
    summary: '新增完整的用户中心系统，支持个人资料管理、魔兽世界角色管理（集成英雄榜 URL 解析）、通知系统（成员加入/退出提醒）。',
    details: [
      '新增用户中心入口（侧边栏按钮），包含个人资料、我的角色、通知三个标签页',
      '支持编辑显示名称等个人资料',
      '新增角色管理功能：添加/删除魔兽世界角色',
      '支持英雄榜 URL 自动解析（国服/亚服/欧美服），自动提取角色名、服务器、区域',
      '角色信息包含：职业、专精、种族、阵营、等级、装等、所属公会',
      '新增通知系统：成员加入/退出公会时自动通知公会管理者',
      '通知支持未读计数徽章显示',
      '新增数据库表：user_profiles、user_characters、notifications'
    ]
  },
  {
    id: 'v2.13.0',
    version: 'v2.13.0',
    date: '2026-07-22',
    type: 'feature',
    typeLabel: '功能增强',
    title: '公会创建支持服务器选择',
    summary: '创建公会时可选择服务器区域，支持手动输入服务器名称。公会设置显示公会 ID 和服务器信息。',
    details: [
      '新增服务器区域下拉选择（一区、三区、五区、十区、推荐服务器）',
      '根据区域动态加载服务器列表（100+ 国服正式服服务器）',
      '支持手动输入服务器名称',
      '公会设置弹窗显示公会 ID（UUID）',
      '数据库 guilds 表新增 server_name 和 server_region 字段'
    ]
  },
  {
    id: 'v2.12.2',
    version: 'v2.12.2',
    date: '2026-07-22',
    type: 'fix',
    typeLabel: '问题修复',
    title: '修复 Supabase RLS INSERT 策略失效问题',
    summary: '通过 server.js 代理写入操作解决 PostgREST RLS INSERT 策略不生效的问题。',
    details: [
      '问题：PostgREST schema 缓存导致 INSERT 策略即使 WITH CHECK (true) 也返回 403',
      '解决：新增 server.js 代理端点，使用 service_role key 绕过 RLS 限制',
      '前端写入操作通过代理执行，读取操作仍直接通过 Supabase REST API'
    ]
  },
  {
    id: 'v2.12.1',
    version: 'v2.12.1',
    date: '2026-07-09',
    type: 'feature',
    typeLabel: '功能增强',
    title: '装备库新增首领掉落筛选',
    summary: '装备库筛选器新增「首领掉落」维度，与所属团本联动，选中团本后可进一步按具体BOSS筛选掉落装备。',
    details: [
      '新增「首领掉落」下拉筛选，位于所属团本下方',
      '与团本筛选联动：未选团本时禁用，选中团本后自动加载对应BOSS列表',
      'BOSS顺序与游戏内一致，标注1号/2号/尾王等序号',
      '覆盖全部4个团本共10个BOSS',
      '与现有搜索/部位/护甲/副属性筛选叠加使用'
    ]
  },
  {
    id: 'v2.12.0',
    version: 'v2.12.0',
    date: '2026-07-09',
    type: 'feature',
    typeLabel: '重大更新',
    title: '装备库全面接入Raidbots官方数据源',
    summary: '装备库从10件手写样本升级为Raidbots真实数据源，覆盖12.0版本全部4个团本共103件掉落装备，属性类型与数值完整映射。',
    details: [
      '数据源切换为Raidbots encounter-items.json，确保数据准确性与时效性',
      '覆盖4个团本：虚影尖塔(60件)、进军奎尔丹纳斯(24件)、梦境裂隙(8件)、孢陨幽境(11件)',
      '修正饰品主属性缺失问题，正确显示力量/敏捷/智力/全主属性等',
      '完整stat映射：主属性(力/敏/智/混合) + 耐力 + 副属性(爆击/急速/精通/全能)',
      '装备属性数值化显示（基于alloc比例系数换算）',
      '新增slotDetail/armorDetail字段保留详细分类信息',
      '筛选器与新数据结构完全兼容'
    ]
  },
  {
    id: 'v2.11.4',
    version: 'v2.11.4',
    date: '2026-07-07',
    type: 'fix',
    typeLabel: '数据修正',
    title: '虚影尖塔BOSS列表修正',
    summary: '修正虚影尖塔团本BOSS序列：威厄高尔与艾佐拉克为双子BOSS（同一战斗），新增遗漏的光盲先锋BOSS。',
    details: [
      '合并4号BOSS：威厄高尔、艾佐拉克 → 威厄高尔和艾佐拉克（双子BOSS）',
      '新增5号BOSS：光盲先锋',
      'BOSS总数保持6个，序列与官方一致'
    ]
  },
  {
    id: 'v2.11.3',
    version: 'v2.11.3',
    date: '2026-07-07',
    type: 'fix',
    typeLabel: '数据与映射修复',
    title: '装备库归属与分类映射全面修复',
    summary: '彻查并修复装备库模块的多处数据映射问题：装备分类映射错误、slot名称不统一、团本数据缺失、BOSS名称不一致等，确保从装备库选择后所有字段准确填充。',
    details: [
      '分类映射修正：副手→武器（原错误归为首饰）、披风→防具（原错误归为首饰）',
      '新增slot名称映射表：项链→颈部、戒指→手指、副手→副手物品、披风→背部，统一装备库与下拉选项的命名差异',
      '防具部位新增「背部」，支持披风类装备',
      '团本数据补全：raidBossMap新增「孢陨幽境」（替换原占位的12.1新团本），含腐沼BOSS',
      '团本名称映射补全：mire→孢陨幽境',
      'BOSS名称修正：进军奎尔丹纳斯1号「贝朗洛」→「贝洛朗」',
      '装备分配与心愿单双端同步修复'
    ]
  },
  {
    id: 'v2.11.2',
    version: 'v2.11.2',
    date: '2026-07-07',
    type: 'fix',
    typeLabel: '数据修正',
    title: '装备库数据修正',
    summary: '修正装备库中2处数据错误：虚影尖塔1号BOSS归属、贝罗梅洛恩武器类型。',
    details: [
      '虚影尖塔1号BOSS从「弗拉希乌斯」修正为「元首阿福扎恩」（光耀连队队旗）',
      '贝罗梅洛恩，破碎之爪 slot 从「武器」修正为「单手剑」，避免装备分配时默认显示为单手锤'
    ]
  },
  {
    id: 'v2.11.1',
    version: 'v2.11.1',
    date: '2026-07-07',
    type: 'fix',
    typeLabel: 'Bug修复',
    title: '心愿单装备库填充字段丢失',
    summary: '修复心愿单从装备库选择装备后，团本、装备大类、部位等字段未填充的问题。原因是装备库使用英文raid标识而心愿单下拉使用中文名，且分类映射只覆盖了布皮锁板四类防具。',
    details: [
      '新增团本名称映射：英文标识 → 中文名（voidspire→虚影尖塔等）',
      '装备大类映射从4类扩充到全类型：武器/防具/首饰/饰品全覆盖',
      'BOSS下拉增加显示状态判断，避免自定义模式下报错'
    ]
  },
  {
    id: 'v2.11.0',
    version: 'v2.11.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '功能新增',
    title: '装备分配支持从装备库选择',
    summary: '装备分配弹窗新增「从装备库选择」按钮，复用装备库选择器，选中后自动填充装备名称、团本、BOSS、大类、部位、主副属性、特殊效果等全部字段，与心愿单共享装备数据源，匹配更精准。',
    details: [
      '装备名称字段下方新增「📦 从装备库选择」按钮',
      '复用心愿单的装备库选择器弹窗，支持按团本/部位/护甲/属性多维度筛选',
      '选中装备后一键填充：名称、团本、BOSS、装备大类、部位、主属性、副属性、特殊效果',
      '装备库选择器支持双模式（wishlist/loot），同一组件两处复用',
      '主属性为组合属性时（如敏捷/力量）自动取第一项',
      '副属性自动勾选对应标签（统一官方用字爆击）',
      '填充后自动触发心愿单匹配提示'
    ]
  },
  {
    id: 'v2.10.1',
    version: 'v2.10.1',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '体验优化',
    title: '成员下拉选项职业色',
    summary: '装备分配成员下拉选择器中每个选项文字显示对应职业颜色，选中后下拉框本身也同步显示职业色，视觉识别更直观。',
    details: [
      '下拉列表中每个成员选项文字使用对应职业颜色显示',
      '选中成员后下拉框本身文字也同步变为职业色',
      '自定义成员保持默认文字色，区分清晰'
    ]
  },
  {
    id: 'v2.10.0',
    version: 'v2.10.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '功能新增',
    title: '装备分配成员联动选择',
    summary: '装备分配弹窗中"分配给谁"升级为成员下拉选择器，自动关联成员管理数据，选中后展示完整成员信息条（职业色+职责+主副专精）。',
    details: [
      '"分配给谁"从文本输入改为下拉选择，自动加载成员管理中的所有成员',
      '下拉选项格式：名字 · 职业 · 主专精，按名称排序，快速识别',
      '选中成员后展示成员信息条：左侧职业色条 + 名字（职业色）+ 职业 + 职责标签 + 主专精 + 副专精',
      '副专精为空时不显示该字段，信息简洁不冗余',
      '兼容历史数据：不在成员列表中的已分配名字显示为"自定义"标签',
      '心愿单匹配的"点击自动填充"功能同步适配，点击后自动选中并展示信息'
    ]
  },
  {
    id: 'v2.9.1',
    version: 'v2.9.1',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '体验优化',
    title: '成员选择器布局+下拉菜单+副专精Bug修复',
    summary: '成员选择器卡片布局重构（勾选框右上+内容左对齐）、全站下拉菜单对比度提升、修复编辑成员时副专精被重置的Bug。',
    details: [
      '勾选框从卡片左侧移至右上角，与内容分离，视觉更清爽',
      '卡片内容区（名称/职责/主副专精）统一左对齐，上下对齐平行',
      '卡片flex布局改为顶部对齐，保证元素顶部基准线一致',
      '全站select下拉菜单option样式统一：深色背景+浅色文字+金色选中态',
      '筛选下拉框文字颜色从灰色提亮至主色，增强可读性',
      '修复编辑成员弹窗时副专精被重置为空的Bug：调整初始化顺序，先渲染下拉框再恢复副专精数据'
    ]
  },
  {
    id: 'v2.9.0',
    version: 'v2.9.0',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '体验优化',
    title: 'PC端UX视觉全面升级',
    summary: '桌面端视觉质感与交互体验全面升级，侧边栏收窄、卡片层次优化、统计卡片渐变动效、表格斑马纹、弹窗精致化，整体更具层次与精致感。',
    details: [
      '侧边栏宽度从240px收窄至200px，标题区升级品牌展示，增加阴影层次感',
      '导航项选中态优化：金色渐变背景+左侧金色竖条+图标发光效果，悬停态金色微光',
      '所有功能模块卡片化升级：圆角阴影+悬浮加深阴影，卡片标题增加左侧金色渐变色条',
      '仪表盘统计卡片全面升级：金色大号数字+径向渐变背景+悬浮上浮动效+图标淡入',
      '数据表格升级：表头金色底边+大写字母间距+斑马纹奇偶行区分+悬停金色高亮边',
      '表格单元格内边距加大（12px 16px），提升阅读舒适度',
      '弹窗精致化：背景遮罩6px模糊+弹窗12px圆角+淡入滑入动画+多层阴影层次',
      '弹窗标题增加左侧金色色条，关闭按钮旋转动效+金色悬停',
      '按钮交互升级：主按钮悬浮上移+金色光晕，次按钮悬浮加深+轻微上浮',
      '输入框/下拉框优化：hover边框加深+focus金色光晕+微背景提亮',
      '整体暗金风格更统一：页面背景最暗→卡片稍亮→弹窗最亮，三层递进层次分明',
      '移动端样式完全不受影响，768px以下保持v2.8.0底部Tab+卡片化布局'
    ]
  },
  {
    id: 'v2.8.0',
    version: 'v2.8.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '功能升级',
    title: '移动端响应式适配',
    summary: '全面的移动端响应式适配，底部Tab栏导航、表格卡片化、弹窗全屏、触控优化，手机端体验大幅提升。',
    details: [
      '移动端底部固定Tab栏（5个核心页面），替代侧边栏导航，类微信底部导航体验',
      '仪表盘统计卡片从4列改为2列，适配窄屏显示',
      '成员表格、心愿单表格、装备分配表格全部转为卡片列表式布局',
      '心愿单成员选择器从4列改为2列，卡片高度增加至48px，触控友好',
      '所有弹窗改为底部弹出全屏模式（92vh高度），内容可滚动',
      '所有按钮最小高度44px，输入框44px，符合移动端触控规范',
      'Checkbox、下拉选择器、职责标签等交互元素全面加大触控区域',
      '表单双列布局改为单列，避免移动端输入框过窄',
      '顶部栏高度压缩至48px，隐藏日期显示，预留更多内容空间',
      '内容区域padding缩小为12px，卡片间距优化为12px',
      '日历视图适配移动端，日期格子比例调整',
      '活动列表项改为纵向布局，统计数据分散底部展示',
      '装备库弹窗筛选区改为顶部横向，列表占满下方空间',
      '保持暗色主题+金色点缀风格不变，桌面端样式完全不受影响'
    ]
  },
  {
    id: 'v2.7.0',
    version: 'v2.7.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '功能升级',
    title: '成员选择器信息完整化',
    summary: '心愿单成员选择卡片全面升级，对齐成员管理数据，展示职业色条、名字、职责标签、主专精、副专精完整信息，4列网格布局信息密度更合理。',
    details: [
      '卡片左侧新增职业色条，一眼识别职业归属',
      '展示完整成员信息：名字（职业色）+ 职责标签 + 主专精 + 副专精',
      '布局从6列调整为4列，适配更丰富的信息展示',
      '职责标签配色与成员管理一致：坦克蓝、输出红、治疗绿',
      '副专精有则显示，无则不显示，卡片高度自适应',
      '选中态名字变亮金加粗，视觉反馈清晰',
      '鼠标悬停显示完整信息 tooltip'
    ]
  },
  {
    id: 'v2.6.2',
    version: 'v2.6.2',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '体验优化',
    title: '成员选择器卡片尺寸统一',
    summary: '心愿单成员选择卡片统一高度和宽度，名字过长自动省略，所有卡片视觉尺寸一致。',
    details: [
      '成员卡片统一固定高度30px，6列网格下所有卡片尺寸完全一致',
      '成员名称过长自动省略号截断，hover可查看完整名称',
      '职业标签固定右侧，不随名字长度挤压布局',
      '调整字体大小和内边距，整体更紧凑适配宽幅布局'
    ]
  },
  {
    id: 'v2.6.1',
    version: 'v2.6.1',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '体验优化',
    title: '成员选择器升级 + 装备属性彩色化',
    summary: '心愿单弹窗布局调整为装备在上、成员在下，成员列表改为6列宽幅布局；装备库属性文字按游戏内配色着色。',
    details: [
      '弹窗布局调整：装备名称放第一行全宽，成员多选放第二行全宽',
      '弹窗宽度加宽至800px，成员列表改为6列扁矩形布局，一屏显示更多成员',
      '新增成员搜索框，支持按名称快速筛选定位',
      '保留全选/清空功能，工具栏简洁化',
      '每个选项增加卡片式边框和内边距，选中状态金色高亮',
      '装备库主属性按War3/Dota2配色：力量-红、敏捷-绿、智力-蓝',
      '装备库副属性按魔兽游戏内配色：爆击-橙、急速-绿、精通-蓝、全能-紫',
      '主属性支持组合显示（如"敏捷/力量"分别着色）',
      '全选/清空只作用于当前可见成员（搜索过滤后）'
    ]
  },
  {
    id: 'v2.6.0',
    version: 'v2.6.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '新增功能',
    title: '装备数据库选择器 MVP',
    summary: '心愿单新增装备库选择功能，内置12.0版本团本装备样本数据，支持按团本/部位/类型/属性多维度筛选，点击即可自动填充装备信息。',
    details: [
      '心愿单添加弹窗新增「从装备库选择」按钮，打开装备库选择面板',
      '左侧筛选栏：团本、部位、护甲类型、副属性四维筛选 + 关键词搜索',
      '右侧装备列表：卡片式展示，包含装备名称、装等、部位、主副属性、掉落来源、装备特效',
      '史诗品质装备名称显示紫色，与游戏内一致',
      '选中装备后自动填充心愿单：装备名称、所属团本、掉落BOSS、护甲类型、装备部位',
      'MVP版本内置10件样本装备，覆盖4个团本、多种装备类型',
      '后续版本将扩展至全团本掉落装备数据库'
    ]
  },
  {
    id: 'v2.5.1',
    version: 'v2.5.1',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '新增功能',
    title: '心愿单批量添加 & 一键复制',
    summary: '心愿单新增批量添加能力，支持一次选多人批量录入同款装备心愿；每条心愿支持一键复制给其他成员，大幅提升录入效率。',
    details: [
      '添加心愿时成员改为多选checkbox列表（双列布局，带滚动）',
      '支持全选/清空，实时显示已选人数',
      '一次勾选多人，批量生成多条心愿记录，每人独立一条',
      '自动去重：同一成员已有同款未获取心愿时自动跳过，避免重复录入',
      '每条心愿新增「复制给其他人」按钮，一键预填装备信息开新弹窗',
      '复制模式自动清空获取状态，只复制装备属性配置',
      '编辑模式保持原单选成员不变',
      '修复离队状态英文inactive显示问题，兼容带空格的旧数据'
    ]
  },
  {
    id: 'v2.5.0',
    version: 'v2.5.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '新增功能',
    title: '成员管理职责过滤',
    summary: '成员管理页面新增职责多选过滤，支持按坦克/输出/治疗筛选成员，可与职业、搜索组合使用。',
    details: [
      '成员列表工具栏新增职责过滤区域（职业筛选旁）',
      '支持多选AND逻辑：勾选多个职责，成员必须同时拥有全部职责才显示',
      '未勾选任何职责时不过滤，显示全部成员',
      '职责标签颜色：坦克蓝、输出红、治疗绿',
      '可与搜索框、职业筛选组合叠加过滤',
      '修复离队状态value为英文inactive的问题，统一为中文「离队」',
      '修复已有英文状态值（inactive/active）的中文显示兼容'
    ]
  },
  {
    id: 'v2.4.0',
    version: 'v2.4.0',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '功能优化',
    title: '副专精多选 & 职责颜色调整',
    summary: '成员副专精从单选改为多选，支持同一职业下多个副专精；职责标签颜色调整为坦克蓝、输出红、治疗绿。',
    details: [
      '副专精改为checkbox多选，可选择除主专精外的任意数量副专精',
      '无论选择几个职责，都会显示主专精+副专精区域',
      '主专精变更时自动从副专精列表中排除，避免重复',
      '成员列表副专精以顿号分隔显示多个',
      '职责标签颜色调整：坦克-蓝色、输出-红色、治疗-绿色',
      '心愿单副专精标签同步支持多专精显示',
      '数据向后兼容：旧版 off_spec 字符串自动迁移为 off_specs 数组'
    ]
  },
  {
    id: 'v2.3.0',
    version: 'v2.3.0',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '功能优化',
    title: '心愿单与装备分配深度联动',
    summary: '装备分配与心愿单双向联动增强，分配装备时自动标记心愿单完成并记录获取详情，误操作可自动回退。',
    details: [
      '装备标记为已分配时，自动将对应成员的同名心愿单标记为已获取',
      '自动在心愿单备注中追加获取详情：日期、难度、团本、BOSS',
      '编辑装备分配时若取消已分配状态，自动回退心愿单已获取标记',
      '删除已分配装备记录时，同步取消对应心愿单的已获取标记',
      '匹配规则：装备名称（不区分大小写）+ 成员名 完全匹配'
    ]
  },
  {
    id: 'v2.2.0',
    version: 'v2.2.0',
    date: '2026-07-07',
    type: 'feature',
    typeLabel: '新增功能',
    title: '心愿单模块上线',
    summary: '新增心愿单模块，支持团员录入装备需求，与装备分配联动形成「许愿→掉落→分配→自动完成」闭环。',
    details: [
      '心愿单增删改查，支持按成员、优先级、装备大类、状态、专精类型筛选',
      '装备分配弹窗自动显示有需求的成员，按优先级排序，点击一键填充分配对象',
      '装备标记为已分配时，自动将对应心愿单标记为已获取并记录日期',
      '支持团本-BOSS级联选择，12.0至暗之夜3个团本9个BOSS预置',
      '支持飞书双向同步（JSON导入导出）',
      '全局导入导出包含心愿单数据'
    ]
  },
  {
    id: 'v2.1.5',
    version: 'v2.1.5',
    date: '2026-07-07',
    type: 'improve',
    typeLabel: '功能优化',
    title: '装备分配新增团本级联',
    summary: '装备分配模块新增「所属团本」字段，与BOSS下拉级联，解决多团本并行时BOSS同名混淆问题。',
    details: [
      '新增所属团本字段，支持虚影尖塔、梦境裂隙、进军奎尔丹纳斯3个团本',
      'BOSS下拉与团本级联，选择团本后自动显示对应BOSS列表',
      '支持「其他」团本自定义输入BOSS名称',
      '筛选工具栏新增团本筛选器',
      '装备表格新增所属团本列'
    ]
  },
  {
    id: 'v2.1.0',
    version: 'v2.1.0',
    date: '2026-07-06',
    type: 'feature',
    typeLabel: '新增功能',
    title: '装备分配模块上线',
    summary: '新增装备分配模块，支持13字段详细记录，与飞书多维表格双向同步。',
    details: [
      '13字段设计：装备名称、掉落难度、掉落BOSS、装备大类、装备部位、主属性、副属性、特殊效果、分配给谁、分配状态、优先级、活动日期、备注',
      '装备大类与部位级联选择，副属性多选标签',
      '支持按名称搜索、难度/大类/状态/优先级多维筛选',
      '飞书多维表格双向同步（JSON导入导出 + CLI中转）',
      '暗色主题+金色点缀视觉风格'
    ]
  },
  {
    id: 'v2.0.0',
    version: 'v2.0.0',
    date: '2026-07-06',
    type: 'refactor',
    typeLabel: '模块调整',
    title: '前端页面大版本重构',
    summary: '前端页面从独立HTML重构为单页应用，统一暗色主题+金色点缀视觉风格，整合多个功能模块。',
    details: [
      '侧边栏导航架构，支持多模块切换',
      '统一卡片/表格/弹窗/按钮组件样式',
      '数据本地持久化（localStorage）',
      '全局导入导出JSON，支持合并/覆盖模式'
    ]
  },
  {
    id: 'v1.5.0',
    version: 'v1.5.0',
    date: '2026-07-06',
    type: 'improve',
    typeLabel: '功能优化',
    title: '成员模块功能增强',
    summary: '成员管理模块新增职责多选、主副专精、职业-专精级联等功能，数据结构升级并兼容旧数据自动迁移。',
    details: [
      '职责字段支持多选（输出/治疗/坦克）',
      '新增主专精、副专精字段，副专精在职责≥2时显示',
      '职业-专精级联选择，13个职业全覆盖',
      '支持恶魔猎手「噬灭」等11.0新专精',
      '旧数据自动迁移（spec → main_spec）'
    ]
  },
  {
    id: 'v1.0.0',
    version: 'v1.0.0',
    date: '2026-07-06',
    type: 'feature',
    typeLabel: '新增功能',
    title: '考勤管理系统基础版上线',
    summary: 'WoW团本考勤管理系统首个版本上线，支持成员、活动、考勤记录的增删改查与飞书多维表格同步。',
    details: [
      '成员管理：职业、职责、备注等基础信息',
      '活动管理：创建活动并记录出席成员',
      '考勤统计：出勤率、出席次数等统计报表',
      '飞书多维表格双向同步',
      '日历视图 + 列表视图双模式'
    ]
  }
];

let currentChangelogFilter = 'all';

// DEC-004 / BUG-203：日志按版本倒序，跳过尚未发布的标记。筛选历史版本不改变页头。
const APP_VERSION = changelogData.find(entry => /^v\d+\.\d+\.\d+$/.test(entry.version))?.version || '';

function changelogRender() {
  const timeline = document.getElementById('changelogTimeline');
  if (!timeline) return;
  
  let items = changelogData.filter(item => item.id !== 'req224-replay' || window.MasterData?.isSuperadmin());
  const version = document.getElementById('wbLogVersion')?.value;
  if (version) items = items.filter(item => item.version === version);
  
  // 按类型筛选
  if (currentChangelogFilter !== 'all') {
    items = items.filter(item => item.type === currentChangelogFilter);
  }
  
  // 按日期倒序
  items.sort((a, b) => b.date.localeCompare(a.date));
  
  if (items.length === 0) {
    timeline.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <div class="empty-text">暂无更新记录</div>
      </div>
    `;
    return;
  }
  
  timeline.innerHTML = items.map(item => `
    <div class="changelog-item">
      <div class="changelog-date">${item.date}</div>
      <div class="changelog-dot dot-${item.type}"></div>
      <div class="changelog-card" ${item.details.length ? 'role="button" tabindex="0" aria-expanded="false" onclick="changelogToggle(this)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}"' : ''}>
        <div class="changelog-header">
          <div class="changelog-title">${item.title}</div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="changelog-version">${item.version}</span>
            ${item.details.length ? '<span class="changelog-toggle" aria-hidden="true">▼</span>' : ''}
          </div>
        </div>
        <div class="changelog-tags">
          <span class="changelog-tag tag-${item.type}">${item.typeLabel}</span>
        </div>
        <div class="changelog-summary">${item.summary}</div>
        <div class="changelog-details">
          <ul>
            ${item.details.map(d => `<li>${d}</li>`).join('')}
          </ul>
        </div>
      </div>
    </div>
  `).join('');
}

function changelogFilter(type) {
  currentChangelogFilter = type;
  window.WBUpdates?.logAction('filter');
  
  // 更新筛选按钮状态
  document.querySelectorAll('#page-changelog .filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });
  
  changelogRender();
}

function changelogToggle(card) {
  if (!card?.classList.contains('changelog-card')) return;
  card.setAttribute('aria-expanded', String(card.classList.toggle('expanded')));
  window.WBUpdates?.logAction('detail');
}

// ==================== 初始化 ====================
async function init() {
  // DEC-004：侧边栏版本号来自单一常量 APP_VERSION
  const verEl = document.getElementById('appVersion');
  if (verEl) verEl.textContent = APP_VERSION;
  const changeDate = document.getElementById('latestChangeDate');
  if (changeDate && changelogData.length) {
    const latestDate = changelogData.reduce((latest, entry) => entry.date > latest ? entry.date : latest, '');
    changeDate.dateTime = latestDate;
    changeDate.textContent = latestDate;
  }

  // 设置今日日期显示（REQ-106，任务书 #34 WP2：精确到秒、每秒走动；页面隐藏时跳过 DOM 写入，可见即恢复准确值）
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const p2 = n => String(n).padStart(2, '0');
  const renderTopbarTime = () => {
    const todayEl = document.getElementById('todayStr');
    if (!todayEl) return;
    const now = new Date();
    todayEl.textContent =
      `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} 周${weekdays[now.getDay()]} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
  };
  renderTopbarTime();
  setInterval(() => {
    if (document.visibilityState === 'hidden') return; // 隐藏页签不写入，回来自动恢复准确值
    renderTopbarTime();
  }, 1000); // SPA 单定时器，随 topbar 生命周期，登出/切页无泄漏面

  // 尝试初始化云端
  let cloudReady = false;
  if (window.CloudSync) {
    try {
      cloudReady = !!(await window.CloudSync.init());
      window.CloudSync.setupAuthListener();

      // 检查是否已有登录态
      const user = await window.CloudSync.getCurrentUser();
      if (user) {
        // 已登录，加载数据
        await window.CloudSync.loadUserGuilds();
        const guilds = window.CloudSync.getUserGuilds();
        if (guilds.length > 0) {
          const lastGuildId = window.CloudSync.getLastGuildId ? window.CloudSync.getLastGuildId() : null; // BUG-078：用户维度键
          const guild = guilds.find(g => g.id === lastGuildId) || guilds[0];
          if (guild) {
            await window.CloudSync.selectGuild(guild.id);
          }
          showAppView();
          // 与主动登录共用路由，打开主域名时进入首页。
          iaSyncTopRight();
          iaApplyRoute();
          iaAuthWakeCheck(); // 任务书 #59 WP2 需求 5：已登录带 auth=login 参数落地——忽略并抹参
          return;
        } else {
          // 已登录但没有公会——任务书 #59 WP1：不再盖公会表单遮罩，进登录态应用壳，
          // 默认 '#/home'，团队 tab 落 team-guide 引导卡（其上按钮可再开公会表单）。
          // loadData 实读确认无公会前提假设（云端模式短路/localStorage 兜底），照常调用；
          // MasterData.init/用户偏好跳过——无公会不消费字典表，入会/建会成功路径再加载。
          iaEnterShell();
          updateCloudUI();
          updatePermissionUI();
          loadData();
          iaSyncTopRight();
          iaApplyRoute();
          iaAuthWakeCheck(); // 任务书 #59 WP2 需求 5：已登录带 auth=login 参数落地——忽略并抹参
          return;
        }
      }
    } catch (e) {
      console.warn('云端初始化失败', e);
    }
  }

  // 未登录或云端不可用——任务书 #59 WP1 游客壳：遮罩保持隐藏、应用壳直开（免登录页游客直显，
  // 副本掉落/家宅图鉴渲染层走自己的 anon 通道 /api/supabase-config，不依赖 MasterData）
  iaEnterShell();
  iaSyncTopRight();
  iaApplyRoute(); // 无 hash 默认 '#/home'
  // 任务书 #59 WP2 需求 5：auth=login 唤醒——游客自动弹登录浮层并抹参；云端不可用分支不弹（banner 已提示）
  if (cloudReady) iaAuthWakeCheck();

  // 云端不可用仍明确提示（不再盖遮罩——游客壳可用），复用 loadFailureBanner 提示条
  if (!cloudReady) {
    const banner = document.getElementById('loadFailureBanner');
    const text = document.getElementById('loadFailureText');
    if (banner && text) {
      text.textContent = '⚠ 云端服务不可用，请检查网络后刷新重试（家宅图鉴等免登录内容仍可浏览）';
      banner.style.display = 'flex';
    }
    console.warn('云端服务不可用：游客壳已开启，登录与团队功能暂不可用');
  }
}

// 页面加载完成后初始化
init();

// 窗口大小变化时重绘图表
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const activePage = document.querySelector('.page.active');
    if (activePage && activePage.id === 'page-reports') {
      renderReports();
    }
  }, 200);
});

// ===== 装备数据库（12.0 四团本 103件）=====
  // ===== 装备数据库（12.0 四团本 103件）=====
  // ===== 装备数据库（12.0 四团本 103件）=====
  const itemDatabase = [
    {
      id: 249922,
      name: "Tome of Alnscorned Regret",
      nameCn: "",
      quality: "epic",
      slot: "副手",
      slotDetail: "副手物品",
      armorType: "副手",
      armorDetail: "副手",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 16132, "value": 121}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4889, "value": 37}, {"id": 49, "name": "精通", "alloc": 2111, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📕",
      iconFile: "inv_offhand_1h_raidmidnight_d_01"
    },
    {
      id: 249278,
      name: "Alnscorned Spire",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "双手武器",
      armorType: "武器",
      armorDetail: "法杖",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷",
        secondary: ["急速", "全能"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4821, "value": 36}, {"id": 40, "name": "全能", "alloc": 2179, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_staff_2h_raidmidnight_d_01"
    },
    {
      id: 249373,
      name: "Dream-Scorched Striders",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4842, "value": 36}, {"id": 32, "name": "爆击", "alloc": 2158, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_cloth_raidmagemidnight_d_01"
    },
    {
      id: 249381,
      name: "Greaves of the Unformed",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4688, "value": 35}, {"id": 49, "name": "精通", "alloc": 2312, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_plate_raidwarriormidnight_d_01"
    },
    {
      id: 249371,
      name: "Scornbane Waistguard",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4926, "value": 37}, {"id": 49, "name": "精通", "alloc": 2074, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_mail_raidhuntermidnight_d_01"
    },
    {
      id: 249374,
      name: "Scorn-Scarred Shul'ka's Belt",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4849, "value": 36}, {"id": 32, "name": "爆击", "alloc": 2151, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_leather_raidmonkmidnight_d_01"
    },
    {
      id: 249343,
      name: "Gaze of the Alnseer",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "",
        secondary: ["精通"],
        primaryDetail: [],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 6666, "value": 50}],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_dreamrift_gazeofthealnseer"
    },
    {
      id: 249805,
      name: "Undreamt God's Oozing Vestige",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "dreamrift",
      raidName: "梦境裂隙",
      boss: "Chimaerus the Undreamt God",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷",
        secondary: [],
        primaryDetail: [{"id": 72, "name": "力/敏", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_dreamrift__physdps2_umdreamtgodsoozingvestige"
    },
    {
      id: 268283,
      name: "Festerbloom Crown",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4575, "value": 88}, {"id": 32, "name": "爆击", "alloc": 2425, "value": 47}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_leather_raiddruidmidnight_d_01"
    },
    {
      id: 268290,
      name: "Sporecaller's Blooming Loop",
      nameCn: "",
      quality: "epic",
      slot: "戒指",
      slotDetail: "戒指",
      armorType: "戒指",
      armorDetail: "戒指",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "",
        secondary: ["急速", "精通"],
        primaryDetail: [],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 14500, "value": 278}, {"id": 49, "name": "精通", "alloc": 3000, "value": 58}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "💍",
      iconFile: "inv_12_jewelry_rutaani_ring_blue"
    },
    {
      id: 268284,
      name: "Mycomancer's Rot Robes",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4651, "value": 89}, {"id": 49, "name": "精通", "alloc": 2349, "value": 45}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_chest_cloth_raidmagemidnight_d_01"
    },
    {
      id: 268285,
      name: "Putrid Tender's Battleplate",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4790, "value": 92}, {"id": 36, "name": "急速", "alloc": 2210, "value": 42}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_plate_raiddeathknightmidnight_d_01_chest"
    },
    {
      id: 268282,
      name: "Luxurious Loamstriders",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4901, "value": 94}, {"id": 32, "name": "爆击", "alloc": 2099, "value": 40}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_cloth_raidpriestmidnight_d_01"
    },
    {
      id: 268287,
      name: "Grudgefiend Stompers",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4566, "value": 88}, {"id": 36, "name": "急速", "alloc": 2434, "value": 47}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_mail_raidshamanmidnight_d_01"
    },
    {
      id: 268286,
      name: "Sash of the Putrid Giant",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4876, "value": 94}, {"id": 49, "name": "精通", "alloc": 2124, "value": 41}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_leather_raidroguemidnight_d_01"
    },
    {
      id: 268289,
      name: "Girdle of Devouring Rot",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4990, "value": 96}, {"id": 49, "name": "精通", "alloc": 2010, "value": 39}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 268288,
      name: "Fungarian Folly Faulds",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 101}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4825, "value": 93}, {"id": 49, "name": "精通", "alloc": 2175, "value": 42}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_pant_mail_raidevokermidnight_d_01"
    },
    {
      id: 268291,
      name: "Rotmire's Sporeheart",
      nameCn: "",
      quality: "epic",
      slot: "项链",
      slotDetail: "项链",
      armorType: "项链",
      armorDetail: "项链",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "",
        secondary: ["精通", "爆击"],
        primaryDetail: [],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 14900, "value": 286}, {"id": 32, "name": "爆击", "alloc": 2600, "value": 50}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 151},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📿",
      iconFile: "inv_12_jewelry_rutaani_necklace_blue"
    },
    {
      id: 268292,
      name: "Sporelord's Mycelial Insignia",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 298,
      raid: "mire",
      raidName: "孢陨幽境",
      boss: "Rotmire",
      bossIndex: "尾王",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷/智力",
        secondary: [],
        primaryDetail: [{"id": 71, "name": "全主属性", "alloc": 6666, "value": 128}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_1207_fungarianraid_trinket"
    },
    {
      id: 249919,
      name: "Sin'dorei Band of Hope",
      nameCn: "",
      quality: "epic",
      slot: "戒指",
      slotDetail: "戒指",
      armorType: "戒指",
      armorDetail: "戒指",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "",
        secondary: ["爆击", "精通"],
        primaryDetail: [],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 14350, "value": 108}, {"id": 49, "name": "精通", "alloc": 3150, "value": 24}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "💍",
      iconFile: "inv_12_jewelry_silvermoonelf_ring_red1"
    },
    {
      id: 249307,
      name: "Emberborn Grasps",
      nameCn: "",
      quality: "epic",
      slot: "手",
      slotDetail: "手",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4619, "value": 35}, {"id": 40, "name": "全能", "alloc": 2381, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧤",
      iconFile: "inv_glove_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249283,
      name: "Belo'melorn, the Shattered Talon",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "双手斧",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 25370, "value": 190}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4755, "value": 36}, {"id": 49, "name": "精通", "alloc": 2245, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_knife_1h_raidmidnight_d_02"
    },
    {
      id: 249284,
      name: "Belo'ren's Swift Talon",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "双手斧",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4964, "value": 37}, {"id": 49, "name": "精通", "alloc": 2036, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_knife_1h_raidmidnight_d_01"
    },
    {
      id: 249921,
      name: "Thalassian Dawnguard",
      nameCn: "",
      quality: "epic",
      slot: "盾牌",
      slotDetail: "盾牌",
      armorType: "盾牌",
      armorDetail: "盾牌",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["全能", "爆击"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 16132, "value": 121}],
        secondaryDetail: [{"id": 40, "name": "全能", "alloc": 4921, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2079, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shield_1h_raidmidnight_d_01"
    },
    {
      id: 249328,
      name: "Echoing Void Mantle",
      nameCn: "",
      quality: "epic",
      slot: "肩部",
      slotDetail: "肩部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4928, "value": 37}, {"id": 49, "name": "精通", "alloc": 2072, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shoulder_cloth_raidmagemidnight_d_01"
    },
    {
      id: 249322,
      name: "Radiant Clutchtender's Jerkin",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4787, "value": 36}, {"id": 49, "name": "精通", "alloc": 2213, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_chest_leather_raidmonkmidnight_d_01"
    },
    {
      id: 249377,
      name: "Darkstrider Treads",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4967, "value": 37}, {"id": 36, "name": "急速", "alloc": 2033, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_mail_raidhuntermidnight_d_01"
    },
    {
      id: 249376,
      name: "Whisper-Inscribed Sash",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4651, "value": 35}, {"id": 36, "name": "急速", "alloc": 2349, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_cloth_raidmagemidnight_d_01"
    },
    {
      id: 249324,
      name: "Eternal Flame Scaleguards",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4766, "value": 36}, {"id": 36, "name": "急速", "alloc": 2234, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_pant_mail_raidhuntermidnight_d_01"
    },
    {
      id: 249806,
      name: "Radiant Plume",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷",
        secondary: [],
        primaryDetail: [{"id": 72, "name": "力/敏", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_dualityphoenix_holy_feather"
    },
    {
      id: 249807,
      name: "The Eternal Egg",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷",
        secondary: [],
        primaryDetail: [{"id": 72, "name": "力/敏", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_darkwell_tank2_phoenixegg"
    },
    {
      id: 260235,
      name: "Umbral Plume",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Belo'ren, Child of Al'ar",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷",
        secondary: [],
        primaryDetail: [{"id": 72, "name": "力/敏", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_dualityphoenix_void_feather"
    },
    {
      id: 249913,
      name: "Mask of Darkest Intent",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_leather_raidroguemidnight_d_01"
    },
    {
      id: 249914,
      name: "Oblivion Guise",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_mail_raidshamanmidnight_d_01"
    },
    {
      id: 249920,
      name: "Eye of Midnight",
      nameCn: "",
      quality: "epic",
      slot: "戒指",
      slotDetail: "戒指",
      armorType: "戒指",
      armorDetail: "戒指",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "",
        secondary: ["急速"],
        primaryDetail: [],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 17500, "value": 131}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "💍",
      iconFile: "inv_12_jewelry_devouringhost_ring_bronze"
    },
    {
      id: 249286,
      name: "Brazier of the Dissonant Dirge",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "双手武器",
      armorType: "武器",
      armorDetail: "法杖",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "智力/智力",
        secondary: ["精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 18121, "value": 136}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_staff_2h_raidmidnight_d_02"
    },
    {
      id: 249296,
      name: "Alah'endal, the Dawnsong",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "双手武器",
      armorType: "武器",
      armorDetail: "弓",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "力量",
        secondary: ["急速"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_axe_2h_raidmidnight_d_01"
    },
    {
      id: 260408,
      name: "Lightless Lament",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "长柄武器",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "敏/智/智力",
        secondary: ["爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 25370, "value": 190}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_glaive_1h_darknaaru_d_01"
    },
    {
      id: 249912,
      name: "Robes of Endless Oblivion",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "智力",
        secondary: ["急速"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_chest_cloth_raidwarlockmidnight_d_01"
    },
    {
      id: 249915,
      name: "Extinction Guards",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "力量/智力",
        secondary: ["精通"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 7000, "value": 52}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_plate_raiddeathknightmidnight_d_01_pant"
    },
    {
      id: 250247,
      name: "Amulet of the Abyssal Hymn",
      nameCn: "",
      quality: "epic",
      slot: "项链",
      slotDetail: "项链",
      armorType: "项链",
      armorDetail: "项链",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "",
        secondary: ["精通", "急速"],
        primaryDetail: [],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 15000, "value": 112}, {"id": 36, "name": "急速", "alloc": 2500, "value": 19}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📿",
      iconFile: "inv_12_jewelry_devouringhost_necklace_bronze2"
    },
    {
      id: 249810,
      name: "Shadow of the Empyrean Requiem",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "智力",
        secondary: [],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_darkwell_intdps2"
    },
    {
      id: 249811,
      name: "Light of the Cosmic Crescendo",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "queldanas",
      raidName: "进军奎尔丹纳斯",
      boss: "Midnight Falls",
      bossIndex: "尾王",
      bossOrder: 1,
      stats: {
        primary: "智力",
        secondary: [],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_darkwelle_healer3_cosmiccrescendo"
    },
    {
      id: 249306,
      name: "Devouring Night's Visage",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4945, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2055, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_leather_raiddemonhuntermidnight_d_01"
    },
    {
      id: 249326,
      name: "Light's March Bracers",
      nameCn: "",
      quality: "epic",
      slot: "手腕",
      slotDetail: "手腕",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4986, "value": 37}, {"id": 49, "name": "精通", "alloc": 2014, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⌚",
      iconFile: "inv_bracer_plate_raidwarriormidnight_d_01"
    },
    {
      id: 249279,
      name: "Sunstrike Rifle",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "远程武器",
      armorType: "武器",
      armorDetail: "弩",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4924, "value": 37}, {"id": 49, "name": "精通", "alloc": 2076, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_firearm_2h_raidmidnight_d_01"
    },
    {
      id: 249293,
      name: "Weight of Command",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "匕首",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力/智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 25370, "value": 190}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4559, "value": 34}, {"id": 40, "name": "全能", "alloc": 2441, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_mace_1h_raidmidnight_d_02"
    },
    {
      id: 249275,
      name: "Bulwark of Noble Resolve",
      nameCn: "",
      quality: "epic",
      slot: "盾牌",
      slotDetail: "盾牌",
      armorType: "盾牌",
      armorDetail: "盾牌",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["全能", "爆击"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 16132, "value": 121}],
        secondaryDetail: [{"id": 40, "name": "全能", "alloc": 4890, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2110, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shield_1h_raidmidnight_d_01"
    },
    {
      id: 249313,
      name: "Light-Judged Spaulders",
      nameCn: "",
      quality: "epic",
      slot: "肩部",
      slotDetail: "肩部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4719, "value": 35}, {"id": 36, "name": "急速", "alloc": 2281, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shoulder_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249335,
      name: "Imperator's Banner",
      nameCn: "",
      quality: "epic",
      slot: "背部",
      slotDetail: "披风",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷/智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 71, "name": "全主属性", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4559, "value": 34}, {"id": 40, "name": "全能", "alloc": 2441, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧣",
      iconFile: "inv_plate_raiddeathknightmidnight_d_01_cape"
    },
    {
      id: 249310,
      name: "Robes of the Voidbound",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4682, "value": 35}, {"id": 32, "name": "爆击", "alloc": 2318, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_robe_mail_raidshamanmidnight_d_01"
    },
    {
      id: 249320,
      name: "Sabatons of Obscurement",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["全能", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 40, "name": "全能", "alloc": 4756, "value": 36}, {"id": 32, "name": "爆击", "alloc": 2244, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_mail_raidevokermidnight_d_01"
    },
    {
      id: 249334,
      name: "Void-Claimed Shinkickers",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "敏捷/智力",
        secondary: ["全能", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 40, "name": "全能", "alloc": 4632, "value": 35}, {"id": 36, "name": "急速", "alloc": 2368, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_leather_raiddemonhuntermidnight_d_01"
    },
    {
      id: 249319,
      name: "Endless March Waistwrap",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4982, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2018, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_cloth_raidpriestmidnight_d_01"
    },
    {
      id: 249323,
      name: "Leggings of the Devouring Advance",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4645, "value": 35}, {"id": 40, "name": "全能", "alloc": 2355, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_pant_cloth_raidmagemidnight_d_01"
    },
    {
      id: 249344,
      name: "Light Company Guidon",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Imperator Averzian",
      bossIndex: "1号",
      bossOrder: 0,
      stats: {
        primary: "力量/敏捷",
        secondary: [],
        primaryDetail: [{"id": 72, "name": "力/敏", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_physdps1_armyoflightbanner"
    },
    {
      id: 249276,
      name: "Grimoire of the Eternal Light",
      nameCn: "",
      quality: "epic",
      slot: "副手",
      slotDetail: "副手物品",
      armorType: "副手",
      armorDetail: "副手",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 16132, "value": 121}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4785, "value": 36}, {"id": 36, "name": "急速", "alloc": 2215, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📕",
      iconFile: "inv_offhand_1h_raidmidnight_d_01"
    },
    {
      id: 249317,
      name: "Frenzy's Rebuke",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4828, "value": 36}, {"id": 36, "name": "急速", "alloc": 2172, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_mail_raidevokermidnight_d_01"
    },
    {
      id: 249336,
      name: "Signet of the Starved Beast",
      nameCn: "",
      quality: "epic",
      slot: "戒指",
      slotDetail: "戒指",
      armorType: "戒指",
      armorDetail: "戒指",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "",
        secondary: ["爆击", "全能"],
        primaryDetail: [],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 13750, "value": 103}, {"id": 40, "name": "全能", "alloc": 3750, "value": 28}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "💍",
      iconFile: "inv_12_jewelry_devouringhost_ring_silver2"
    },
    {
      id: 249315,
      name: "Voracious Wristwraps",
      nameCn: "",
      quality: "epic",
      slot: "手腕",
      slotDetail: "手腕",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4594, "value": 34}, {"id": 49, "name": "精通", "alloc": 2406, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⌚",
      iconFile: "inv_bracer_cloth_raidpriestmidnight_d_01"
    },
    {
      id: 249327,
      name: "Void-Skinned Bracers",
      nameCn: "",
      quality: "epic",
      slot: "手腕",
      slotDetail: "手腕",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4686, "value": 35}, {"id": 36, "name": "急速", "alloc": 2314, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⌚",
      iconFile: "inv_bracer_leather_raidroguemidnight_d_01"
    },
    {
      id: 249302,
      name: "Inescapable Reach",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "双手武器",
      armorType: "武器",
      armorDetail: "武器",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "敏捷",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4904, "value": 37}, {"id": 49, "name": "精通", "alloc": 2096, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_polearm_2h_raidmidnight_d_01"
    },
    {
      id: 249925,
      name: "Hungering Victory",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "双手斧",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "敏捷",
        secondary: ["精通", "全能"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4844, "value": 36}, {"id": 40, "name": "全能", "alloc": 2156, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_knife_1h_raidmidnight_d_02"
    },
    {
      id: 249332,
      name: "Parasite Stompers",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "力量/智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4904, "value": 37}, {"id": 36, "name": "急速", "alloc": 2096, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249342,
      name: "Heart of Ancient Hunger",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vorasius",
      bossIndex: "2号",
      bossOrder: 1,
      stats: {
        primary: "力量",
        secondary: [],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_strdps_hearthofancienthunger"
    },
    {
      id: 249316,
      name: "Crown of the Fractured Tyrant",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "力量/智力",
        secondary: ["全能", "急速"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 40, "name": "全能", "alloc": 4944, "value": 37}, {"id": 36, "name": "急速", "alloc": 2056, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_plate_raiddeathknightmidnight_d_01_helm"
    },
    {
      id: 249304,
      name: "Fallen King's Cuffs",
      nameCn: "",
      quality: "epic",
      slot: "手腕",
      slotDetail: "手腕",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4729, "value": 35}, {"id": 32, "name": "爆击", "alloc": 2271, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⌚",
      iconFile: "inv_bracer_mail_raidshamanmidnight_d_01"
    },
    {
      id: 249281,
      name: "Blade of the Final Twilight",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "单手剑",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "力量",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4698, "value": 35}, {"id": 49, "name": "精通", "alloc": 2302, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_sword_1h_raidmidnight_d_01"
    },
    {
      id: 249298,
      name: "Tormentor's Bladed Fists",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "武器",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "敏捷",
        secondary: ["急速", "全能"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4621, "value": 35}, {"id": 40, "name": "全能", "alloc": 2379, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_hand_1h_raidmidnight_d_01"
    },
    {
      id: 249308,
      name: "Despotic Raiment",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4891, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2109, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_robe_cloth_raidpriestmidnight_d_01"
    },
    {
      id: 249314,
      name: "Twisted Twilight Sash",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "全能"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4796, "value": 36}, {"id": 40, "name": "全能", "alloc": 2204, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_leather_raiddemonhuntermidnight_d_01"
    },
    {
      id: 249337,
      name: "Ribbon of Coiled Malice",
      nameCn: "",
      quality: "epic",
      slot: "项链",
      slotDetail: "项链",
      armorType: "项链",
      armorDetail: "项链",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "",
        secondary: ["爆击", "急速"],
        primaryDetail: [],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 13000, "value": 97}, {"id": 36, "name": "急速", "alloc": 4500, "value": 34}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📿",
      iconFile: "inv_12_jewelry_devouringhost_necklace_bronze"
    },
    {
      id: 249340,
      name: "Wraps of Cosmic Madness",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "智力",
        secondary: [],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_intdps1_wrapsofcosmicmadness"
    },
    {
      id: 249341,
      name: "Volatile Void Suffuser",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Fallen-King Salhadaar",
      bossIndex: "3号",
      bossOrder: 2,
      stats: {
        primary: "",
        secondary: ["急速"],
        primaryDetail: [],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 6666, "value": 50}],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_healer1_volatilevoidsuffuser"
    },
    {
      id: 249321,
      name: "Vaelgor's Fearsome Grasp",
      nameCn: "",
      quality: "epic",
      slot: "手",
      slotDetail: "手",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4892, "value": 37}, {"id": 49, "name": "精通", "alloc": 2108, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧤",
      iconFile: "inv_glove_leather_raiddruidmidnight_d_01"
    },
    {
      id: 249280,
      name: "Emblazoned Sunglaive",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "长柄武器",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "敏/智/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 25370, "value": 190}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4810, "value": 36}, {"id": 49, "name": "精通", "alloc": 2190, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_glaive_1h_raidmidnight_d_01"
    },
    {
      id: 249287,
      name: "Clutchmates' Caress",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "匕首",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "敏捷",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4812, "value": 36}, {"id": 36, "name": "急速", "alloc": 2188, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_mace_1h_raidmidnight_d_01"
    },
    {
      id: 249318,
      name: "Nullwalker's Dread Epaulettes",
      nameCn: "",
      quality: "epic",
      slot: "肩部",
      slotDetail: "肩部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4570, "value": 34}, {"id": 49, "name": "精通", "alloc": 2430, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shoulder_mail_raidevokermidnight_d_01"
    },
    {
      id: 249370,
      name: "Draconic Nullcape",
      nameCn: "",
      quality: "epic",
      slot: "背部",
      slotDetail: "披风",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 219,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "力量/敏捷/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 71, "name": "全主属性", "alloc": 5259, "value": 48}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4707, "value": 43}, {"id": 49, "name": "精通", "alloc": 2293, "value": 21}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 73},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧣",
      iconFile: "inv_cape_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249305,
      name: "Slippers of the Midnight Flame",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "智力",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4626, "value": 35}, {"id": 36, "name": "急速", "alloc": 2374, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_cloth_raidwarlockmidnight_d_01"
    },
    {
      id: 249331,
      name: "Ezzorak's Gloombind",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "力量/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4867, "value": 36}, {"id": 49, "name": "精通", "alloc": 2133, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_plate_raidwarriormidnight_d_01"
    },
    {
      id: 249339,
      name: "Gloom-Spattered Dreadscale",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "",
        secondary: ["爆击"],
        primaryDetail: [],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 6666, "value": 50}],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_tank1_smolderinggloomscale"
    },
    {
      id: 249346,
      name: "Vaelgor's Final Stare",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Vaelgor & Ezzorak",
      bossIndex: "4号",
      bossOrder: 3,
      stats: {
        primary: "智力",
        secondary: [],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_int1_voiddragoneye"
    },
    {
      id: 249369,
      name: "Bond of Light",
      nameCn: "",
      quality: "epic",
      slot: "戒指",
      slotDetail: "戒指",
      armorType: "戒指",
      armorDetail: "戒指",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "",
        secondary: ["精通", "急速"],
        primaryDetail: [],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 14250, "value": 107}, {"id": 36, "name": "急速", "alloc": 3250, "value": 24}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "💍",
      iconFile: "inv_12_jewelry_silvermoonelf_ring_blue1"
    },
    {
      id: 249330,
      name: "War Chaplain's Grips",
      nameCn: "",
      quality: "epic",
      slot: "手",
      slotDetail: "手",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "智力",
        secondary: ["急速", "全能"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4994, "value": 37}, {"id": 40, "name": "全能", "alloc": 2006, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧤",
      iconFile: "inv_glove_cloth_raidwarlockmidnight_d_01"
    },
    {
      id: 249277,
      name: "Bellamy's Final Judgement",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "双手武器",
      armorType: "武器",
      armorDetail: "单手锤",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "力量",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4929, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2071, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_mace_2h_raidmidnight_d_01"
    },
    {
      id: 249294,
      name: "Blade of the Blind Verdict",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "单手剑",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "智力/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}, {"id": 5, "name": "智力", "alloc": 25370, "value": 190}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4606, "value": 35}, {"id": 49, "name": "精通", "alloc": 2394, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_sword_1h_raidmidnight_d_01"
    },
    {
      id: 249333,
      name: "Blooming Barklight Spaulders",
      nameCn: "",
      quality: "epic",
      slot: "肩部",
      slotDetail: "肩部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4869, "value": 36}, {"id": 40, "name": "全能", "alloc": 2131, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🛡️",
      iconFile: "inv_shoulder_leather_raiddruidmidnight_d_01"
    },
    {
      id: 249303,
      name: "Waistcord of the Judged",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "敏捷/智力",
        secondary: ["爆击", "全能"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4609, "value": 35}, {"id": 40, "name": "全能", "alloc": 2391, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_belt_mail_raidevokermidnight_d_01"
    },
    {
      id: 249311,
      name: "Lightblood Greaves",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "力量/智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4792, "value": 36}, {"id": 36, "name": "急速", "alloc": 2208, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_pant_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249808,
      name: "Litany of Lightblind Wrath",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Lightblinded Vanguard",
      bossIndex: "5号",
      bossOrder: 4,
      stats: {
        primary: "智力",
        secondary: [],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_healer2_litanyoflightblindwrath"
    },
    {
      id: 249329,
      name: "Gaze of the Unrestrained",
      nameCn: "",
      quality: "epic",
      slot: "头部",
      slotDetail: "头部",
      armorType: "布甲",
      armorDetail: "布甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "智力",
        secondary: ["精通", "急速"],
        primaryDetail: [{"id": 5, "name": "智力", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4789, "value": 36}, {"id": 36, "name": "急速", "alloc": 2211, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🪖",
      iconFile: "inv_helm_cloth_raidwarlockmidnight_d_01"
    },
    {
      id: 249325,
      name: "Untethered Berserker's Grips",
      nameCn: "",
      quality: "epic",
      slot: "手",
      slotDetail: "手",
      armorType: "锁甲",
      armorDetail: "锁甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4758, "value": 36}, {"id": 32, "name": "爆击", "alloc": 2242, "value": 17}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🧤",
      iconFile: "inv_glove_mail_raidhuntermidnight_d_01"
    },
    {
      id: 249288,
      name: "Ranger-Captain's Lethal Recurve",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "远程",
      armorType: "武器",
      armorDetail: "枪",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4945, "value": 37}, {"id": 36, "name": "急速", "alloc": 2055, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_bow_1h_raidmidnight_d_01"
    },
    {
      id: 249295,
      name: "Turalyon's False Echo",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "匕首",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "力量",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 4, "name": "力量", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4977, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2023, "value": 15}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_mace_1h_raidmidnight_d_01"
    },
    {
      id: 260423,
      name: "Arator's Swift Remembrance",
      nameCn: "",
      quality: "epic",
      slot: "武器",
      slotDetail: "单手武器",
      armorType: "武器",
      armorDetail: "单手剑",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷",
        secondary: ["爆击", "急速"],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 32, "name": "爆击", "alloc": 4900, "value": 37}, {"id": 36, "name": "急速", "alloc": 2100, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "⚔️",
      iconFile: "inv_sword_1h_raidmidnight_d_01"
    },
    {
      id: 249309,
      name: "Sunbound Breastplate",
      nameCn: "",
      quality: "epic",
      slot: "胸部",
      slotDetail: "胸部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "力量/智力",
        secondary: ["急速", "爆击"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4601, "value": 34}, {"id": 32, "name": "爆击", "alloc": 2399, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎽",
      iconFile: "inv_chest_plate_raidpaladinmidnight_d_01"
    },
    {
      id: 249382,
      name: "Canopy Walker's Footwraps",
      nameCn: "",
      quality: "epic",
      slot: "脚部",
      slotDetail: "脚部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷/智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4586, "value": 34}, {"id": 32, "name": "爆击", "alloc": 2414, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👢",
      iconFile: "inv_boot_leather_raiddruidmidnight_d_01"
    },
    {
      id: 249380,
      name: "Hate-Tied Waistchain",
      nameCn: "",
      quality: "epic",
      slot: "腰部",
      slotDetail: "腰部",
      armorType: "板甲",
      armorDetail: "板甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "力量/智力",
        secondary: ["精通", "爆击"],
        primaryDetail: [{"id": 74, "name": "力/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 4913, "value": 37}, {"id": 32, "name": "爆击", "alloc": 2087, "value": 16}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "🎗️",
      iconFile: "inv_plate_raiddeathknightmidnight_d_01_belt"
    },
    {
      id: 249312,
      name: "Nightblade's Pantaloons",
      nameCn: "",
      quality: "epic",
      slot: "腿部",
      slotDetail: "腿部",
      armorType: "皮甲",
      armorDetail: "皮甲",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷/智力",
        secondary: ["急速", "精通"],
        primaryDetail: [{"id": 73, "name": "敏/智", "alloc": 5259, "value": 39}],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 4573, "value": 34}, {"id": 49, "name": "精通", "alloc": 2427, "value": 18}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "👖",
      iconFile: "inv_pant_leather_raidroguemidnight_d_01"
    },
    {
      id: 249368,
      name: "Eternal Voidsong Chain",
      nameCn: "",
      quality: "epic",
      slot: "项链",
      slotDetail: "项链",
      armorType: "项链",
      armorDetail: "项链",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "",
        secondary: ["急速", "精通"],
        primaryDetail: [],
        secondaryDetail: [{"id": 36, "name": "急速", "alloc": 14700, "value": 110}, {"id": 49, "name": "精通", "alloc": 2800, "value": 21}],
        stamina: {"id": 7, "name": "耐力", "alloc": 7889, "value": 59},
        other: []
      },
      equipEffect: "",
      onUseTrinket: false,
      icon: "📿",
      iconFile: "inv_12_jewelry_silvermoonelf_necklace_blue1"
    },
    {
      id: 249345,
      name: "Ranger-Captain's Iridescent Insignia",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "敏捷",
        secondary: [],
        primaryDetail: [{"id": 3, "name": "敏捷", "alloc": 6666, "value": 50}],
        secondaryDetail: [],
        stamina: null,
        other: []
      },
      equipEffect: "主动饰品",
      onUseTrinket: true,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_agidps_rangercaptainsinsignia"
    },
    {
      id: 249809,
      name: "Locus-Walker's Ribbon",
      nameCn: "",
      quality: "epic",
      slot: "饰品",
      slotDetail: "饰品",
      armorType: "饰品",
      armorDetail: "饰品",
      itemLevel: 197,
      raid: "voidspire",
      raidName: "虚影尖塔",
      boss: "Crown of the Cosmos",
      bossIndex: "尾王",
      bossOrder: 5,
      stats: {
        primary: "",
        secondary: ["精通"],
        primaryDetail: [],
        secondaryDetail: [{"id": 49, "name": "精通", "alloc": 6666, "value": 50}],
        stamina: null,
        other: []
      },
      equipEffect: "被动饰品",
      onUseTrinket: false,
      icon: "🔮",
      iconFile: "inv_12_trinket_raid_voidspire_int2_locuswalkerslastribbon"
    }
  ];

// 装备选择状态
let selectedDbItem = null;
let itemDbCallback = null;

// 打开装备库选择器
let itemDbPickerMode = 'wishlist';
let itemDbTierPieces = [];
const itemDbOpenExchangeGroups = new Set();
let itemDbHistoryOpen = false; // REQ-149（任务书 #64）：历史赛季组手动展开态（仅本次打开内有效）
async function openItemDbPicker(mode = 'wishlist') {
  // 任务书 #66（1.2）：渲染前等待主数据就绪（同 lootShowModal 口径）
  if (window.MasterData && !MasterData.isLoaded()) await MasterData.init();
  itemDbTierPieces = await window.MasterData?.getTierPieces?.() || [];
  itemDbPickerMode = mode;
  itemDbOpenExchangeGroups.clear();
  itemDbHistoryOpen = false; // REQ-149：每次打开复位为「历史赛季折叠」默认态
  selectedDbItem = null;
  document.getElementById('itemDbSearch').value = '';
  document.getElementById('itemDbRaidFilter').value = '';
  document.getElementById('itemDbBossFilter').value = '';
  document.getElementById('itemDbBossFilter').disabled = true;
  document.getElementById('itemDbSlotFilter').value = '';
  document.getElementById('itemDbWeaponFilter').value = ''; // 任务书 #31：武器独立下拉
  document.getElementById('itemDbArmorFilter').value = '';
  document.getElementById('itemDbStatFilter').value = '';
  document.getElementById('itemDbConfirmBtn').disabled = true;
  renderItemDbList();
  openModal('itemDbModal');
}

// 渲染装备列表
// 主属性颜色映射
const primaryStatColorMap = {
  '力量': 'stat-str',
  '敏捷': 'stat-agi',
  '智力': 'stat-int'
};

// 副属性颜色映射（官方用字「爆击」唯一口径，任务书 #23-补丁3-附）
const secondaryStatColorMap = {
  '爆击': 'stat-crit',
  '急速': 'stat-haste',
  '精通': 'stat-mastery',
  '全能': 'stat-versatility'
};

// 团本→BOSS映射（用于首领掉落筛选联动，顺序与游戏内一致）
const itemDbRaidBossMap = {
  voidspire: [
    { value: 'Imperator Averzian', label: '1号 Imperator Averzian' },
    { value: 'Vorasius', label: '2号 Vorasius' },
    { value: 'Fallen-King Salhadaar', label: '3号 Fallen-King Salhadaar' },
    { value: 'Vaelgor & Ezzorak', label: '4号 Vaelgor & Ezzorak' },
    { value: 'Lightblinded Vanguard', label: '5号 Lightblinded Vanguard' },
    { value: 'Crown of the Cosmos', label: '尾王 Crown of the Cosmos' }
  ],
  dreamrift: [
    { value: 'Chimaerus the Undreamt God', label: '尾王 Chimaerus the Undreamt God' }
  ],
  queldanas: [
    { value: 'Belo\'ren, Child of Al\'ar', label: '1号 Belo\'ren, Child of Al\'ar' },
    { value: 'Midnight Falls', label: '尾王 Midnight Falls' }
  ],
  mire: [
    { value: 'Rotmire', label: '尾王 Rotmire' }
  ]
};

// REQ-057（方案 B，运营拍板）：装备库选择列表数据源正式切换为 boss_loot 主数据。
// 103 件内置英文装备全部移出选择列表；历史分配/心愿引用保底显示不删除。
// 回退方案：MD_PICKER_MASTER_ONLY 改 false 即恢复内置库路径（当前前端保留该开关便于回滚）。
const MD_PICKER_MASTER_ONLY = true;
// 主数据掉落 → picker 条目结构（与既有填充链路 lootFillFromItemDb/wishlistFillFromItemDb 兼容）
function getMasterLootItems() {
  const items = [];
  MasterData.getRaids().forEach(raid => {
    MasterData.getBosses(raid.id).forEach(boss => {
      MasterData.getLoot(boss.id).forEach(l => {
        items.push({
          id: l.id, name: l.item_name, priorName: LootTaxonomy.priorLootName(l),
          raid: raid.name, raidName: raid.name, raidId: raid.id,
          boss: boss.name, bossId: boss.id, bossIndex: `${boss.boss_order}号`,
          armorType: l.item_type || '', slot: l.slot || '',
          icon: '📦', quality: 'epic', itemLevel: l.ilvl || '', // 任务书 #66（1.3）：接 boss_loot.ilvl 列
          // 任务书 #65 WP3.1：接 boss_loot.icon_name 列（sql/37，迁移前 undefined → '' 全量 📦 属预期）
          iconName: l.icon_name || '', iconId: l.icon_id, itemQuality: l.quality,
          tierToken: LootTaxonomy.tierTokenMatch(l), seasonId: raid.season_id,
          stats: { primary: (l.primary_stats || []).join('/'), secondary: l.secondary_stats || [], primaryDetail: null, secondaryDetail: null },
          equipEffect: l.effect || ''
        });
      });
    });
  });
  for (const item of items) {
    if (item.tierToken) item.redeemable = LootTaxonomy.redeemableTierPieces(itemDbTierPieces, item.tierToken, item.seasonId);
  }
  return items;
}

// 更新首领掉落下拉选项（REQ-057B：只列主数据中有掉落的 BOSS）
function updateItemDbBossFilter() {
  const raidVal = document.getElementById('itemDbRaidFilter').value;
  const bossSelect = document.getElementById('itemDbBossFilter');
  bossSelect.innerHTML = '<option value="">全部首领</option>';
  if (!raidVal) { bossSelect.disabled = true; return; }
  const raid = MasterData.getRaidByName(raidVal);
  const bosses = raid ? MasterData.getBosses(raid.id).filter(b => MasterData.getLoot(b.id).length) : [];
  if (!bosses.length) { bossSelect.disabled = true; return; }
  bossSelect.disabled = false;
  bosses.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b.name;
    opt.textContent = `${b.boss_order}号 ${b.name}`;
    bossSelect.appendChild(opt);
  });
}

// 渲染彩色主属性（带数值）
function renderPrimaryStat(primary, detail) {
  if (!primary) return '<span style="color:var(--text-muted)">无</span>';
  let value = '';
  if (detail && detail.length > 0 && detail[0].value) {
    value = ` <span style="color:#fff;font-weight:600">+${detail[0].value}</span>`;
  }
  const parts = primary.split('/');
  const nameHtml = parts.map(p => {
    const cls = primaryStatColorMap[p] || '';
    return cls ? `<span class="${cls}">${p}</span>` : `<span style="color:#fff;font-weight:500">${p}</span>`;
  }).join('<span style="color:var(--text-muted)">/</span>');
  return nameHtml + value;
}

// 渲染彩色副属性（带数值）
function renderSecondaryStats(secondary, detail) {
  if (!secondary || secondary.length === 0) return '<span style="color:var(--text-muted)">无副属性</span>';
  return secondary.map((s, i) => {
    const cls = secondaryStatColorMap[s] || '';
    let val = '';
    if (detail && detail[i] && detail[i].value) {
      val = ` <span style="color:#fff;font-weight:600">+${detail[i].value}</span>`;
    }
    const name = cls ? `<span class="${cls}">${s}</span>` : `<span>${s}</span>`;
    return name + val;
  }).join('<span style="color:var(--text-muted)">、</span>');
}

function renderItemDbList() {
  const search = document.getElementById('itemDbSearch').value.toLowerCase();
  const raidFilter = document.getElementById('itemDbRaidFilter').value;
  const bossFilter = document.getElementById('itemDbBossFilter').value;
  const slotFilter = document.getElementById('itemDbSlotFilter').value;
  const weaponFilter = document.getElementById('itemDbWeaponFilter').value; // 任务书 #31
  const armorFilter = document.getElementById('itemDbArmorFilter').value;
  const statFilter = document.getElementById('itemDbStatFilter').value;

  // REQ-057（方案 B）：装备库只显示 boss_loot 主数据装备；
  // 回退开关关闭时（false）走旧逻辑：只显示所属团本存在于 game_raids 的内置装备
  const baseAll = MD_PICKER_MASTER_ONLY
    ? getMasterLootItems()
    : itemDatabase.filter(item => new Set(getGameRaidNames()).has(item.raidName));
  // Recognized tier tokens are selectable. Other legacy excluded rows keep their prior behavior.
  const base = baseAll.filter(item => item.tierToken || !LootTaxonomy.isPickerExcludedSlot(item.slot));
  itemDbPickerItems = base; // selectDbItem 查找池

  // 左侧团本筛选同步只列有掉落的主数据团本（每次渲染重建，保留当前选择）
  // 任务书 #64-补丁③：按赛季 optgroup 分组（上半区当前赛季/下半区历史赛季，标签读 season.name——schema 无 season_key 列）；
  // 「全部团本」置顶行为不变（列表区 REQ-149 赛季折叠）；is_current 缺失时 buildRaidSeasonOptions 回退平面全量。
  const raidSelect = document.getElementById('itemDbRaidFilter');
  if (raidSelect) {
    const cur = raidSelect.value;
    const keys = [...new Set(base.map(i => i.raid))];
    raidSelect.innerHTML = '<option value="">全部团本</option>' + buildRaidSeasonOptions(cur, false, keys);
  }

  let filtered = base.filter(item => {
    if (search && !item.name.toLowerCase().includes(search) && !item.priorName?.includes(search) && !item.boss.toLowerCase().includes(search) && !item.redeemable?.some(piece => piece.item_name.toLowerCase().includes(search))) return false;
    if (raidFilter && item.raid !== raidFilter) return false;
    if (bossFilter && item.boss !== bossFilter) return false;
    if (slotFilter && (item.tierToken?.slot || item.slot) !== slotFilter) return false;
    // 任务书 #31：武器 4 项判定走词表（单手/双手=item_type 白名单、远程=弓弩枪、副手=slot'副手物品'）
    if (weaponFilter && !window.LootTaxonomy.matchWeapon(weaponFilter, item.slot, item.armorType)) return false;
    if (armorFilter && (item.tierToken?.armor || item.armorType) !== armorFilter) return false;
    if (statFilter && !item.stats.secondary.includes(statFilter)) return false;
    return true;
  });

  // REQ-149（任务书 #64）：picker 默认只显示当前赛季团本装备，历史赛季折叠收起。
  // 当前赛季 = game_seasons.is_current（MasterData.getCurrentSeason）；条目赛季经 raidId → game_raids.season_id。
  // 任一筛选生效时历史组自动展开（搜索/筛选结果不藏），手动展开态仅在本次打开内有效（openItemDbPicker 复位）；
  // 未设当前赛季（is_current 缺失）时不分组全量直显。装备分配/心愿单两面板同一弹窗同治。
  const curSeason = (typeof MasterData !== 'undefined' && MasterData.getCurrentSeason) ? MasterData.getCurrentSeason() : null;
  const raidSeasonOf = item => {
    const raid = item.raidId && MasterData.getRaids().find(r => r.id === item.raidId);
    return raid ? raid.season_id : '';
  };
  const anyFilter = !!(search || raidFilter || bossFilter || slotFilter || weaponFilter || armorFilter || statFilter);
  const historyOpen = itemDbHistoryOpen || anyFilter;
  let currentItems = filtered, historyItems = [];
  if (curSeason) {
    currentItems = filtered.filter(i => raidSeasonOf(i) === curSeason.id);
    historyItems = filtered.filter(i => raidSeasonOf(i) !== curSeason.id);
  }

  document.getElementById('itemDbCount').textContent = `共 ${currentItems.length} 件装备`;
  
  const listEl = document.getElementById('itemDbList');
  if (base.length === 0) {
    listEl.innerHTML = '<div class="item-db-empty">数据中心尚无掉落数据，请先在「数据中心 → 掉落池」录入</div>';
    return;
  }
  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="item-db-empty">没有找到匹配的装备</div>';
    return;
  }
  
  const cardHtml = item => {
    const isSelected = selectedDbItem && selectedDbItem.id === item.id;
    const qualityClass = item.quality === 'epic' ? 'quality-epic' : 'quality-rare';
    const primaryStatHtml = renderPrimaryStat(item.stats.primary, item.stats.primaryDetail);
    const secondaryStatHtml = renderSecondaryStats(item.stats.secondary, item.stats.secondaryDetail);
    const sourceText = `${item.raidName} · ${item.bossIndex} ${item.boss}`;
    // 任务书 #66（1.3）：meta 行按非空段拼接——装等有值才渲染（与 REQ-116 公示页「非空才渲染」同口径），空段不出裸分隔符
    const metaText = [item.armorType, item.slot, item.itemLevel ? `装等${item.itemLevel}` : ''].filter(Boolean).join(' · ');
    const iconUrl = LootTaxonomy.lootIconUrl(item.iconId, item.iconName);
    const iconHtml = iconUrl
      ? `<img src="${iconUrl}" class="item-card-icon-img"${LootTaxonomy.itemQualityAttr(item.itemQuality, item.name)} loading="lazy" alt="" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">`
      : (item.icon || '📦');
    return `
      <div class="item-card ${isSelected ? 'selected' : ''}" onclick="selectDbItem('${item.id}')">
        <div class="item-card-icon">${iconHtml}</div>
        <div class="item-card-info">
          <div class="item-card-name ${qualityClass}">${item.name}</div>
          <div class="item-card-meta">${metaText}</div>
          <div class="item-card-stats">
            <div><span class="stat-label">主属性：</span>${primaryStatHtml}</div>
            <div><span class="stat-label">副属性：</span>${secondaryStatHtml}</div>
            ${item.equipEffect ? `<div class="loot-effect-green" style="margin-top:4px;">装备：${item.equipEffect.replace(/^装备[:：]\s*/, '').substring(0, 80)}${item.equipEffect.replace(/^装备[:：]\s*/, '').length > 80 ? '...' : ''}</div>` : ''}
          </div>
        </div>
        <div class="item-card-source">${sourceText}</div>
      </div>
    `;
  };

  const escapeGroupText = value => String(value || '').replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  function groupedCards(items) {
    return items.map(item => {
      if (!item.tierToken) return cardHtml(item);
      const pieces = item.redeemable || [];
      const classes = Object.entries(LootTaxonomy.CLASS_ARMOR)
        .filter(([, armor]) => armor === item.tierToken.armor).map(([name]) => name);
      const icon = LootTaxonomy.lootIconUrl(item.iconId, item.iconName);
      const selected = selectedDbItem?.id === item.id;
      const open = itemDbOpenExchangeGroups.has(String(item.id)) ||
        (search && !item.name.toLowerCase().includes(search));
      const previews = pieces.map(piece => {
        const info = LootTaxonomy.tierPiecePresentation(piece.official_item_id);
        const icon = LootTaxonomy.lootIconUrl(info?.iconId, piece.icon_name);
        return `<li class="item-db-piece">
          ${icon ? `<img${LootTaxonomy.itemQualityAttr(info ? 4 : null)} src="${icon}" width="32" height="32" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">` : ''}
          <div><strong>${escapeGroupText(piece.item_name)}</strong>
          ${info ? `<div>${info.className} · 主属性 ${info.primary}</div><div class="loot-effect-green">${info.secondary.join(' · ')}</div>` : ''}
          </div></li>`;
      }).join('');
      return `<div class="item-db-exchange${selected ? ' selected' : ''}">
        <button type="button" class="item-db-exchange-select" data-select-token="${escapeGroupText(item.id)}" aria-pressed="${selected}">
          ${icon ? `<img class="item-db-exchange-icon"${LootTaxonomy.itemQualityAttr(item.itemQuality, item.name)} src="${icon}" width="36" height="36" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/decor-icons/_placeholder.png'">` : ''}
          <span class="item-db-exchange-heading"><strong>${escapeGroupText(item.name)}</strong>
          <span>适用职业 · ${classes.join('、')}</span></span>
          <span class="item-db-exchange-count">${selected ? '已选兑换物' : '选择兑换物'}</span>
        </button>
        ${pieces.length ? `<details data-exchange-id="${escapeGroupText(item.id)}"${open ? ' open' : ''}>
          <summary>可兑换装备（${pieces.length} 件）</summary><ul class="item-db-exchange-pieces">${previews}</ul>
        </details>` : ''}
      </div>`;
    }).join('');
  }

  listEl.innerHTML = groupedCards(currentItems) +
    (historyItems.length ? `
      <div class="item-db-history${historyOpen ? ' open' : ''}">
        <div class="item-db-history-head" onclick="toggleItemDbHistory()"><span class="item-db-history-caret">▸</span>历史赛季团本（${historyItems.length} 件）</div>
        <div class="item-db-history-body">${groupedCards(historyItems)}</div>
      </div>` : '');
  listEl.querySelectorAll('[data-select-token]').forEach(button => {
    button.onclick = () => {
      selectDbItem(button.dataset.selectToken);
      listEl.querySelector('[data-select-token][aria-pressed="true"]')?.focus();
    };
  });
  listEl.querySelectorAll('[data-exchange-id]').forEach(group => {
    group.addEventListener('toggle', () => {
      if (group.open) itemDbOpenExchangeGroups.add(group.dataset.exchangeId);
      else itemDbOpenExchangeGroups.delete(group.dataset.exchangeId);
    });
  });
}

// REQ-149（任务书 #64）：历史赛季组手动展开/收起（展开态仅本次打开内有效）
function toggleItemDbHistory() {
  itemDbHistoryOpen = !itemDbHistoryOpen;
  renderItemDbList();
}

// 选择装备
let itemDbPickerItems = []; // 当前 picker 数据源（主数据 boss_loot 或内置库）
function selectDbItem(itemId) {
  // BUG-051：boss_loot 主键为 UUID 字符串，内置库为数字——统一按字符串比较，回退路径也兼容
  selectedDbItem = itemDbPickerItems.find(i => String(i.id) === String(itemId)) || itemDatabase.find(i => String(i.id) === String(itemId));
  document.getElementById('itemDbConfirmBtn').disabled = false;
  renderItemDbList();
}

// 确认选择
function confirmItemDbSelection() {
  if (!selectedDbItem) return;
  
  if (itemDbPickerMode === 'loot') {
    // 填充到装备分配表单
    lootFillFromItemDb(selectedDbItem);
  } else {
    // 填充到心愿单表单
    wishlistFillFromItemDb(selectedDbItem);
  }
  
  closeModal('itemDbModal');
}

// REQ-063（任务书 #14-补丁4）：按来源链路 掉落(boss_loot)→BOSS(game_bosses)→团本(game_raids)→赛季(game_seasons)
// 推导装备所属赛季名。主数据路径用 item.raidId 直查；内置库回退路径用团本中文名反查。
// 装备无来源或链路任一环缺数据时返回 ''（留空），不报错。
function resolveItemDbSeasonName(item, raidName) {
  try {
    if (typeof MasterData === 'undefined' || !MasterData.getRaids) return '';
    let raid = null;
    if (item && item.raidId) {
      raid = MasterData.getRaids().find(r => r.id === item.raidId) || null;
    }
    if (!raid && raidName && typeof MasterData.getRaidByName === 'function') {
      raid = MasterData.getRaidByName(raidName);
    }
    if (!raid || !raid.season_id) return '';
    const season = (MasterData.getSeasons() || []).find(s => s.id === raid.season_id);
    return season ? (season.name || '') : '';
  } catch (e) {
    console.warn('[REQ-063] 赛季推导失败，按留空处理:', e);
    return '';
  }
}

// BUG-013（任务书 #24 WP1）：按 REQ-063 同一解析链路 掉落(boss_loot)→BOSS(game_bosses) 推导掉落 BOSS 名。
// 主数据路径用 item.bossId 直查 MasterData.getBosses(raidId)；无 bossId（内置库/历史回退路径）用 item.boss 兜底；
// 链路缺数据时返回 ''（留空），不报错。
function resolveItemDbBossName(item) {
  try {
    if (item && item.bossId && typeof MasterData !== 'undefined' && MasterData.getBosses) {
      const bosses = MasterData.getBosses(item.raidId || '') || [];
      const boss = bosses.find(b => b.id === item.bossId);
      if (boss) return boss.name || '';
    }
    return (item && item.boss) || '';
  } catch (e) {
    console.warn('[BUG-013] BOSS 推导失败，按留空处理:', e);
    return '';
  }
}

// BUG-057（任务书 #27-补丁）：picker 回填「大类/部位」的统一解析——以库内 slot（部位）为主键、
// item_type 作武器/副手的部位细分，联动口径沿用 REQ-060 部位↔类型映射，并兼容插件采集词汇
// （单手/双手/远程/副手物品/腕部，2026-08-10 库内实测分布）。库内缺值或非装备词汇（杂项/套装兑换物等）
// 时对应字段返回 ''，调用方保持表单现状不改动（留空不报错、不阻断手改）。
// 旧实现只看 item_type 且部位用文本模糊匹配：item_type 为「其它」等噪声值时大类落默认「武器」、
// 部位落首项「单手锤」（实测样本：饰品 艾林先知的凝视 slot=饰品 item_type=其它）。
function resolvePickerCategorySlot(item) {
  if (item?.tierToken) return { category: '防具', slot: item.tierToken.slot };
  const slot = ((item && item.slot) || '').trim();
  const type = ((item && item.armorType) || '').trim(); // 主数据路径 armorType = 库内 item_type
  // 部位 → 大类（REQ-060 口径：防具九部位 / 颈部手指=首饰 / 饰品 / 武器与副手=武器）
  // 任务书 #31（REQ-097，D3）：词表来源切换为 js/lootTaxonomy.js slotCategoryOf（单一真源派生，判定语义不变；
  // 原内联 slotCategoryMap 已移除，防第三份映射，词汇改动只改 lootTaxonomy.js）
  // 库内词汇 → 表单部位词汇（lootSlotMap）差异项归一
  const formSlotMap = { '手腕': '腕部', '项链': '颈部', '戒指': '手指', '披风': '背部', '长柄武器': '长柄', '枪': '枪械', '副手': '副手物品' };
  const norm = v => formSlotMap[v] || v;
  let category = window.LootTaxonomy.slotCategoryOf(slot);
  let formSlot = '';
  if (category === '武器') {
    // 武器/副手：部位取 item_type 细分（盾牌/副手物品同在表单「武器」大类下）；item_type 不可用时取 slot 本身
    const t = norm(type);
    if ((lootSlotMap['武器'] || []).includes(t)) formSlot = t;
    else if ((lootSlotMap['武器'] || []).includes(norm(slot))) formSlot = norm(slot);
  } else if (category) {
    const s = norm(slot);
    if ((lootSlotMap[category] || []).includes(s)) formSlot = s;
  }
  if (!category && type) {
    // 部位缺失/非装备词汇：回退 item_type 推大类（部位能定则定，否则留空）
    if (['板甲', '锁甲', '皮甲', '布甲', '披风'].includes(type)) category = '防具';
    else if (type === '饰品') { category = '饰品'; formSlot = '饰品'; }
    else if (['项链', '戒指'].includes(type)) { category = '首饰'; formSlot = norm(type); }
    else if ((lootSlotMap['武器'] || []).includes(norm(type))) { category = '武器'; formSlot = norm(type); }
  }
  return { category, slot: formSlot };
}

// 装备分配-从装备库填充
function lootFillFromItemDb(item) {
  document.getElementById('lootName').value = item.name;
  
  // 团本和BOSS
  const raidNameMap = { 'voidspire': '虚影尖塔', 'dreamrift': '梦境裂隙', 'queldanas': '进军奎尔丹纳斯', 'mire': '孢陨幽境' };
  const raidName = raidNameMap[item.raid] || item.raidName || item.raid;
  const raidSelect = document.getElementById('lootRaid');
  if (raidSelect) {
    raidSelect.value = raidName;
    // BUG-013（任务书 #24 WP1）：掉落BOSS 按 REQ-063 同链路精确回填（取代旧 setTimeout+文本模糊匹配）；
    // lootUpdateBossOptions(selectedBoss) 精确值选中，缺 BOSS 数据时留空不报错
    lootUpdateBossOptions(resolveItemDbBossName(item));
  }
  
  // 装备大类和部位（BUG-057：按库内 slot/item_type 回填，REQ-060 联动口径统一解析；
  // 解析不出的字段保持表单现状，不阻断手改；部位精确选中取代旧 setTimeout+文本模糊匹配，无时序窗口）
  const pickerCS = resolvePickerCategorySlot(item);
  const categorySelect = document.getElementById('lootCategory');
  if (categorySelect && pickerCS.category) {
    categorySelect.value = pickerCS.category;
    lootUpdateSlotOptions(pickerCS.slot);
  }
  
  // 主属性（取第一个）
  const primaryStat = item.stats.primary ? item.stats.primary.split('/')[0] : '';
  const primarySelect = document.getElementById('lootPrimaryStat');
  if (primarySelect && (primaryStat || item.tierToken)) {
    primarySelect.value = primaryStat;
  }
  
  // 副属性
  if (typeof lootSelectedSecondaryStats !== 'undefined') {
    lootSelectedSecondaryStats = [];
    (item.stats.secondary || []).forEach(stat => {
      // 统一用词：旧字形 →「爆击」（存量错字行归一展示，任务书 #23-补丁3-附；字面量用转义防 grep 误命中）
      const normalizedStat = stat === '暴\u51fb' ? '爆击' : stat;
      if (['爆击', '急速', '精通', '全能'].includes(normalizedStat)) {
        lootSelectedSecondaryStats.push(normalizedStat);
      }
    });
    document.querySelectorAll('#lootSecondaryStats .secondary-stat-tag').forEach(tag => {
      tag.classList.toggle('active', lootSelectedSecondaryStats.includes(tag.dataset.stat));
    });
  }
  
  // 特殊效果
  document.getElementById('lootSpecialEffect').value = item.equipEffect || '';
  
  // REQ-063（任务书 #14-补丁4）：按来源链路自动回填「赛季」；无来源/链路缺数据时留空不报错
  const lootSeasonInput = document.getElementById('lootSeason');
  if (lootSeasonInput) lootSeasonInput.value = resolveItemDbSeasonName(item, raidName);
  
  // 更新心愿单匹配
  if (typeof lootUpdateWishlistMatches === 'function') {
    lootUpdateWishlistMatches();
  }
}

// 心愿单-从装备库填充
function wishlistFillFromItemDb(selectedDbItem) {
  // 填充到心愿单表单
  document.getElementById('wishlistItemName').value = selectedDbItem.name;
  
  // 团本名称映射（装备库英文标识 → 下拉中文名）
  const raidNameMap = { 'voidspire': '虚影尖塔', 'dreamrift': '梦境裂隙', 'queldanas': '进军奎尔丹纳斯', 'mire': '孢陨幽境' };
  const raidName = raidNameMap[selectedDbItem.raid] || selectedDbItem.raidName || selectedDbItem.raid;
  
  // 设置团本和BOSS
  const raidSelect = document.getElementById('wishlistRaid');
  if (raidSelect) {
    raidSelect.value = raidName;
    if (typeof wishlistOnRaidChange === 'function') {
      wishlistOnRaidChange();
      // BUG-013（任务书 #24 WP1）：掉落BOSS 按 REQ-063 同链路精确回填（取代旧 setTimeout+文本模糊匹配）；
      // 无匹配选项/缺 BOSS 数据时留空不报错
      const bossName = resolveItemDbBossName(selectedDbItem);
      const bossSelect = document.getElementById('wishlistBoss');
      const bossText = document.getElementById('wishlistBossText');
      if (bossSelect && bossSelect.style.display !== 'none') {
        bossSelect.value = bossName;
      } else if (bossText && bossText.style.display !== 'none') {
        bossText.value = bossName;
      }
    }
  }
  
  // 设置部位和类型（BUG-057：与装备分配面板同一解析 resolvePickerCategorySlot，两面板同标准；
  // 解析不出的字段保持表单现状，不阻断手改；部位精确选中取代旧 setTimeout+文本模糊匹配）
  const pickerCSW = resolvePickerCategorySlot(selectedDbItem);
  const categorySelect = document.getElementById('wishlistCategory');
  if (categorySelect && pickerCSW.category) {
    categorySelect.value = pickerCSW.category;
    wishlistUpdateSlotOptions(pickerCSW.slot);
  }
}


// ==================== 任务书 #14：数据中心（V2.2 主数据维护页，仅超管） ====================
// 权限：tab 隐藏 + switchPage 守卫 + server.js 代理超管校验（最后防线）。
// 写路径：MasterData.mdInsert/mdUpdate/mdDelete（server.js 代理）→ refresh 缓存 → 重渲。
let mdCurrentTab = 'patches';
let mdLootNav = { raidId: '', bossId: '' }; // 掉落池两级导航状态
let mdTierSeasonId = ''; // 套装区当前赛季

modalDirtyChecks.mdEditorModal = () => isModalFormDirty('mdEditorModal');

function mdSwitchTab(tab) {
  mdCurrentTab = tab;
  document.querySelectorAll('#mdTabs .view-tab').forEach(t => t.classList.toggle('active', t.dataset.mdtab === tab));
  renderDatacenter();
}

async function renderDatacenter() {
  if (!window.MasterData) return;
  if (!MasterData.isLoaded()) await MasterData.init();
  const panel = document.getElementById('mdPanel');
  if (!panel) return;
  const renderers = {
    patches: mdRenderPatches, seasons: mdRenderSeasons, raids: mdRenderRaids,
    bosses: mdRenderBosses, loot: mdRenderLoot, dungeonloot: mdRenderDungeonLoot, tiersets: mdRenderTierSets,
    dungeons: mdRenderDungeons, classes: mdRenderClasses, specs: mdRenderSpecs
  };
  (renderers[mdCurrentTab] || mdRenderPatches)(panel);
}

// ---------- 通用行编辑器 ----------
// fields: [{ key, label, type: 'text'|'number'|'date'|'select', options?, placeholder, required, default }]
let mdEditorCtx = null;
function mdOpenEditor(title, fields, row, onSave) {
  mdEditorCtx = { fields, row: row || {}, onSave };
  document.getElementById('mdEditorTitle').textContent = title;
  // 复位保存按钮（批量录入模式会改写 onclick/文案）。
  // BUG-047 根因：此前用 saveBtn.onclick = null 复位——IDL 赋值会连带移除
  // 内容属性 onclick="mdEditorSave()" 编译出的处理器，按钮从此点击无效（静默无反应）。
  // 正确做法：直接赋函数引用（覆盖批量模式的属性赋值；属性处理器优先于内容属性）。
  const saveBtn = document.getElementById('mdEditorSaveBtn');
  saveBtn.onclick = mdEditorSave;
  saveBtn.disabled = false;
  saveBtn.textContent = '保存';
  document.getElementById('mdEditorBody').innerHTML = fields.map(f => {
    const val = (row && row[f.key] !== undefined && row[f.key] !== null) ? row[f.key] : (f.default !== undefined ? f.default : '');
    let control = '';
    if (f.type === 'select') {
      // 任务书 #40（REQ-114）原值兜底：存量行原值不在选项表时作为额外选项插入并选中
      // （显示原值、不强制改写、不报错）；选项对象/原始值两形态兼容
      const baseOpts = f.options || [];
      const hasVal = baseOpts.some(o => String(typeof o === 'object' ? o.value : o) === String(val));
      const effOpts = (val !== '' && val !== null && val !== undefined && !hasVal) ? [...baseOpts, val] : baseOpts;
      const opts = effOpts.map(o => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`;
      }).join('');
      control = `<select class="form-select" id="mdField_${f.key}"${f.onchange ? ` onchange="${f.onchange}"` : ''}>${opts}</select>`;
    } else if (f.type === 'textarea') {
      control = `<textarea class="form-textarea" id="mdField_${f.key}" style="height:80px" placeholder="${f.placeholder || ''}">${String(val).replace(/</g, '&lt;')}</textarea>`;
    } else if (f.type === 'tags') {
      // REQ-054：标签多选（点击选中/再点取消），选中集以 JSON 存隐藏 input
      const selected = Array.isArray(val) ? val : (val ? [val] : []);
      control = `<div class="md-tags" id="mdFieldTags_${f.key}">${(f.options || []).map(o =>
        `<span class="tag tag-grey md-tag${selected.includes(o) ? ' md-tag-on' : ''}" onclick="mdTagToggle(this,'${f.key}','${o}')">${o}</span>`).join('')}</div>
        <input type="hidden" id="mdField_${f.key}" value='${JSON.stringify(selected)}'>`;
    } else if (f.type === 'selectCustom') {
      // REQ-054：下拉 + 手动录入兜底（选"其他（手动输入）"时出现文本框）
      const inList = (f.options || []).includes(val);
      const selVal = inList || !val ? val : '__custom__';
      const opts = (f.options || []).map(o => `<option value="${o}" ${String(o) === String(selVal) ? 'selected' : ''}>${o}</option>`).join('') +
        `<option value="__custom__" ${selVal === '__custom__' ? 'selected' : ''}>其他（手动输入）</option>`;
      control = `<select class="form-select" id="mdField_${f.key}" onchange="mdSelectCustomToggle('${f.key}');${f.onchange || ''}">${opts}</select>
        <input type="text" class="form-input" id="mdField_${f.key}_custom" style="margin-top:6px;${selVal === '__custom__' ? '' : 'display:none'}" value="${selVal === '__custom__' ? String(val).replace(/"/g, '&quot;') : ''}" placeholder="手动输入${f.label}">`;
    } else {
      control = `<input type="${f.type || 'text'}" class="form-input" id="mdField_${f.key}" value="${String(val).replace(/"/g, '&quot;')}" placeholder="${f.placeholder || ''}">`;
    }
    return `<div class="form-group"><label class="form-label">${f.label}${f.required ? ' *' : ''}</label>${control}</div>`;
  }).join('');
  // REQ-052：动态渲染的日期字段同样包裹中文遮罩
  mdEditorCtx.fields.filter(f => f.type === 'date').forEach(f => zhWrapDateInput(document.getElementById(`mdField_${f.key}`)));
  openModal('mdEditorModal');
}

// REQ-054：标签多选切换 / 下拉手输兜底切换
function mdTagToggle(el, key, opt) {
  const hidden = document.getElementById(`mdField_${key}`);
  let arr;
  try { arr = JSON.parse(hidden.value); } catch { arr = []; }
  if (arr.includes(opt)) {
    arr = arr.filter(x => x !== opt);
    el.classList.remove('md-tag-on');
  } else {
    arr.push(opt);
    el.classList.add('md-tag-on');
  }
  hidden.value = JSON.stringify(arr);
}
function mdSelectCustomToggle(key) {
  const sel = document.getElementById(`mdField_${key}`);
  const custom = document.getElementById(`mdField_${key}_custom`);
  if (custom) custom.style.display = sel.value === '__custom__' ? '' : 'none';
}

async function mdEditorSave() {
  const ctx = mdEditorCtx;
  if (!ctx) return;
  const out = { ...ctx.row };
  for (const f of ctx.fields) {
    const el = document.getElementById(`mdField_${f.key}`);
    if (!el) continue;
    let v = el.value;
    if (f.type === 'number') v = v === '' ? null : parseInt(v, 10);
    if (f.type === 'tags') { try { v = JSON.parse(v); } catch { v = []; } }
    if (f.type === 'selectCustom' && v === '__custom__') {
      v = (document.getElementById(`mdField_${f.key}_custom`) || { value: '' }).value.trim();
    }
    if (f.required && (v === '' || v === null)) { showToast(`请填写${f.label}`, 'error'); return; }
    out[f.key] = v === '' ? null : v;
  }
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.disabled = true; btn.dataset.originalText = btn.textContent; btn.textContent = '保存中...';
  try {
    await ctx.onSave(out);
    mdEditorCtx = null;
    closeModal('mdEditorModal');
  } catch (e) {
    console.error('数据中心保存失败:', e);
    showToast('保存失败：' + (e.message || '未知错误'), 'error');
  } finally {
    btn.disabled = false; btn.textContent = btn.dataset.originalText || '保存';
  }
}

// 通用删除（二次确认 + 级联提示文本）
async function mdDeleteRow(table, id, label, cascadeNote) {
  const msg = `确定删除「${label}」吗？${cascadeNote ? '\n' + cascadeNote : ''}`;
  if (!confirm(msg)) return;
  try {
    await MasterData.mdDelete(table, `id=eq.${id}`);
    await MasterData.refresh(table);
    renderDatacenter();
    showToast('已删除', 'success');
  } catch (e) {
    showToast('删除失败：' + (e.message || '未知错误'), 'error');
  }
}

// 表格骨架（遵循 REQ-026/030 组件规范）；tableClass 用于需要固定列宽的区块（如专精表）
function mdTable(headers, rowsHtml, tableClass) {
  return `<div class="table-container"><table class="data-table${tableClass ? ' ' + tableClass : ''}"><thead><tr>${headers}</tr></thead><tbody>${rowsHtml || `<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:20px">暂无数据</td></tr>`}</tbody></table></div>`;
}
const mdActionBtns = (editFn, delFn) => `<td class="center"><div class="action-btns"><button class="icon-btn" onclick="${editFn}" title="编辑">✏️</button><button class="icon-btn danger" onclick="${delFn}" title="删除">🗑</button></div></td>`;

// ---------- 1. 版本 ----------
function mdRenderPatches(panel) {
  const rows = MasterData.getPatches();
  panel.innerHTML = `
    <div style="margin-bottom:12px"><button class="btn btn-primary btn-sm" onclick="mdEditPatch()">+ 新增版本</button></div>
    ${mdTable('<th>版本号</th><th>版本名</th><th>上线日</th><th class="center">操作</th>',
      rows.map(p => `<tr>
        <td style="font-weight:600">${p.version}</td>
        <td>${p.name || '-'}</td>
        <td>${p.release_date || '-'}</td>
        ${mdActionBtns(`mdEditPatch('${p.id}')`, `mdDeleteRow('game_patches','${p.id}','${p.version}','赛季将保留但失去版本关联')`)}
      </tr>`).join(''))}`;
}
function mdEditPatch(id) {
  const row = id ? MasterData.getPatches().find(p => p.id === id) : null;
  mdOpenEditor(id ? '编辑版本' : '新增版本', [
    { key: 'version', label: '版本号', required: true, placeholder: '如 12.1' },
    { key: 'name', label: '版本名', placeholder: '可空' },
    { key: 'release_date', label: '上线日', type: 'date' }
  ], row, async (out) => {
    if (id) await MasterData.mdUpdate('game_patches', { version: out.version, name: out.name, release_date: out.release_date }, `id=eq.${id}`);
    else await MasterData.mdInsert('game_patches', { version: out.version, name: out.name, release_date: out.release_date });
    await MasterData.refresh('game_patches');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}

// ---------- 2. 赛季 ----------
function mdRenderSeasons(panel) {
  const rows = MasterData.getSeasons();
  const patches = MasterData.getPatches();
  const patchName = (pid) => (patches.find(p => p.id === pid) || {}).version || '-';
  panel.innerHTML = `
    <div style="margin-bottom:12px"><button class="btn btn-primary btn-sm" onclick="mdEditSeason()">+ 新增赛季</button></div>
    ${mdTable('<th>赛季</th><th>归属版本</th><th>开始</th><th>结束</th><th class="center">当前赛季</th><th class="center">操作</th>',
      rows.map(s => `<tr>
        <td style="font-weight:600">${s.name}</td>
        <td>${patchName(s.patch_id)}</td>
        <td>${s.start_date || '-'}</td>
        <td>${s.end_date || '进行中'}</td>
        <td class="center">${s.is_current ? '<span class="tag tag-green">当前</span>' : `<button class="btn btn-ghost btn-sm" onclick="mdSetCurrentSeason('${s.id}','${s.name}')">设为当前</button>`}</td>
        ${mdActionBtns(`mdEditSeason('${s.id}')`, `mdDeleteRow('game_seasons','${s.id}','${s.name}','其下团本/大米/套装将失去赛季关联')`)}
      </tr>`).join(''))}`;
}
function mdEditSeason(id) {
  const row = id ? MasterData.getSeasons().find(s => s.id === id) : null;
  const patchOpts = [{ value: '', label: '（无）' }, ...MasterData.getPatches().map(p => ({ value: p.id, label: p.version }))];
  mdOpenEditor(id ? '编辑赛季' : '新增赛季', [
    { key: 'name', label: '赛季名', required: true, placeholder: '如 S2' },
    { key: 'patch_id', label: '归属版本', type: 'select', options: patchOpts },
    { key: 'start_date', label: '开始日期', type: 'date', required: true },
    { key: 'end_date', label: '结束日期', type: 'date' }
  ], row, async (out) => {
    if (id) await MasterData.mdUpdate('game_seasons', { name: out.name, patch_id: out.patch_id, start_date: out.start_date, end_date: out.end_date }, `id=eq.${id}`);
    else await MasterData.mdInsert('game_seasons', { name: out.name, patch_id: out.patch_id, start_date: out.start_date, end_date: out.end_date });
    await MasterData.refresh('game_seasons');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}
// 设为当前赛季：二次确认 → 旧 false → 新 true（DB 部分唯一索引兜底）
async function mdSetCurrentSeason(id, name) {
  const cur = MasterData.getCurrentSeason();
  if (!confirm(`确定把「${name}」设为当前赛季吗？${cur ? `\n将把「${cur.name}」设为非当前。` : ''}\n全站赛季口径（统计/掉落池/大米/套装）刷新后切换。`)) return;
  try {
    if (cur) await MasterData.mdUpdate('game_seasons', { is_current: false }, `id=eq.${cur.id}`);
    await MasterData.mdUpdate('game_seasons', { is_current: true }, `id=eq.${id}`);
    await MasterData.refresh('game_seasons');
    renderDatacenter();
    showToast(`「${name}」已设为当前赛季`, 'success');
  } catch (e) {
    showToast('设置失败：' + (e.message || '未知错误'), 'error');
  }
}

// ---------- 3. 团本 ----------
function mdRenderRaids(panel) {
  const rows = MasterData.getRaids();
  const seasons = MasterData.getSeasons();
  const seasonName = (sid) => (seasons.find(s => s.id === sid) || {}).name || '-';
  const typeLabel = { raid: '固定团本', lair: '巢穴弹性', world: '世界BOSS' };
  panel.innerHTML = `
    <div style="margin-bottom:12px"><button class="btn btn-primary btn-sm" onclick="mdEditRaid()">+ 新增团本</button></div>
    ${mdTable('<th>名称</th><th>赛季</th><th>类型</th><th class="num">人数</th><th>最高难度</th><th>开放日</th><th class="num">排序</th><th class="center">操作</th>',
      rows.map(r => `<tr>
        <td style="font-weight:600">${r.name}</td>
        <td>${seasonName(r.season_id)}</td>
        <td><span class="tag ${r.type === 'lair' ? 'tag-blue' : 'tag-gold'}">${typeLabel[r.type] || r.type}</span></td>
        <td class="num">${r.min_players === r.max_players ? r.max_players : `${r.min_players}-${r.max_players}`}</td>
        <td>${r.max_difficulty || '-'}</td>
        <td>${r.open_date || '-'}</td>
        <td class="num">${r.sort_order ?? 0}</td>
        ${mdActionBtns(`mdEditRaid('${r.id}')`, `mdDeleteRaid('${r.id}','${r.name}')`)}
      </tr>`).join(''))}`;
}
function mdEditRaid(id) {
  const row = id ? MasterData.getRaids().find(r => r.id === id) : null;
  const seasonOpts = [{ value: '', label: '（无）' }, ...MasterData.getSeasons().map(s => ({ value: s.id, label: s.name }))];
  mdOpenEditor(id ? '编辑团本' : '新增团本', [
    { key: 'name', label: '名称', required: true, placeholder: '如 烈毒之渊' },
    { key: 'season_id', label: '归属赛季', type: 'select', options: seasonOpts },
    { key: 'type', label: '类型', type: 'select', options: [{ value: 'raid', label: '固定团本（20 人）' }, { value: 'lair', label: '巢穴弹性（15-25 人）' }, { value: 'world', label: '世界BOSS（非副本，公示页剔除）' }], default: row ? row.type : 'raid' },
    { key: 'min_players', label: '人数下限', type: 'number', default: row ? row.min_players : 20, required: true },
    { key: 'max_players', label: '人数上限', type: 'number', default: row ? row.max_players : 20, required: true },
    { key: 'max_difficulty', label: '最高难度', placeholder: '如 史诗' },
    { key: 'open_date', label: '开放日期', type: 'date' },
    { key: 'sort_order', label: '排序', type: 'number', default: row ? row.sort_order : 0 }
  ], row, async (out) => {
    // 巢穴规则：lair 必须 15-25；任何类型 min <= max。
    // 校验失败必须 throw（mdEditorSave 只 catch 不关弹窗）——BUG-047 实测抓获：
    // 仅 toast+return 会被当作保存成功，弹窗照关、数据未入库（"假失败"）。
    if (out.type === 'lair' && (out.min_players !== 15 || out.max_players !== 25)) {
      throw new Error('巢穴弹性类型人数必须为 15-25');
    }
    if (out.min_players === null || out.max_players === null || out.min_players > out.max_players) {
      throw new Error('人数下限必须小于等于上限');
    }
    const payload = { name: out.name, season_id: out.season_id, type: out.type, min_players: out.min_players, max_players: out.max_players, max_difficulty: out.max_difficulty, open_date: out.open_date, sort_order: out.sort_order };
    if (id) await MasterData.mdUpdate('game_raids', payload, `id=eq.${id}`);
    else await MasterData.mdInsert('game_raids', payload);
    await MasterData.refresh('game_raids');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}
// 团本删除前级联提示（任务书 5.4）
async function mdDeleteRaid(id, name) {
  const bosses = MasterData.getBosses(id);
  const lootCount = bosses.reduce((sum, b) => sum + MasterData.getLoot(b.id).length, 0);
  await mdDeleteRow('game_raids', id, name, (bosses.length || lootCount) ? `将同时删除 ${bosses.length} 个 BOSS、${lootCount} 条掉落记录。` : '');
}

// ---------- 4. BOSS ----------
function mdFindBoss(id) {
  for (const r of MasterData.getRaids()) {
    const f = MasterData.getBosses(r.id).find(b => b.id === id);
    if (f) return f;
  }
  // 任务书 #23 WP1：副本归属 BOSS 同表，查找时一并覆盖
  for (const d of MasterData.getDungeons()) {
    const f = MasterData.getDungeonBosses(d.id).find(b => b.id === id);
    if (f) return f;
  }
  return null;
}
function mdRenderBosses(panel) {
  const raids = MasterData.getRaids();
  const raidSections = raids.map(raid => {
    const bosses = MasterData.getBosses(raid.id);
    return `<div style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <span style="font-weight:600;color:var(--gold)">${raid.name}</span>
        <button class="btn btn-ghost btn-sm" onclick="mdEditBoss(null,'${raid.id}')">+ 新增 BOSS</button>
      </div>
      ${mdTable('<th class="num" style="width:60px">序号</th><th>BOSS 名</th><th class="center" style="width:100px">操作</th>',
        bosses.map(b => `<tr>
          <td class="num">${b.boss_order}</td>
          <td style="font-weight:500">${b.name}</td>
          ${mdActionBtns(`mdEditBoss('${b.id}')`, `mdDeleteRow('game_bosses','${b.id}','${b.name}','将同时删除其 ${MasterData.getLoot(b.id).length} 条掉落记录')`)}
        </tr>`).join(''))}
    </div>`;
  }).join('') || '<div style="color:var(--text-muted)">请先在「团本」区新增团本</div>';
  // 任务书 #23 WP1：BOSS 区块支持挂副本（dungeon_id，与 raid_id 二选一，DB CHECK 约束）
  const dungeons = MasterData.getDungeons();
  const dungeonSections = dungeons.length ? `
    <div style="margin:20px 0 10px;padding-top:12px;border-top:1px solid var(--border-color);font-weight:600;color:var(--text-secondary)">大秘境副本 BOSS（用于大秘境掉落按 BOSS 归属）</div>
    ${dungeons.map(d => {
      const bosses = MasterData.getDungeonBosses(d.id);
      return `<div style="margin-bottom:16px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span style="font-weight:600;color:var(--info)">${d.name}</span>
          <button class="btn btn-ghost btn-sm" onclick="mdEditDungeonBoss(null,'${d.id}')">+ 新增 BOSS</button>
        </div>
        ${mdTable('<th class="num" style="width:60px">序号</th><th>BOSS 名</th><th class="center" style="width:100px">操作</th>',
          bosses.map(b => `<tr>
            <td class="num">${b.boss_order}</td>
            <td style="font-weight:500">${b.name}</td>
            ${mdActionBtns(`mdEditDungeonBoss('${b.id}')`, `mdDeleteRow('game_bosses','${b.id}','${b.name}','将同时删除其大秘境掉落归属（掉落行本身保留并落回整体池）')`)}
          </tr>`).join(''))}
      </div>`;
    }).join('')}` : '';
  panel.innerHTML = raidSections + dungeonSections;
}
// 任务书 #23 WP1：副本 BOSS 编辑（dungeon_id 归属；boss_order 按副本内递增）
function mdEditDungeonBoss(id, dungeonId) {
  const boss = id ? mdFindBoss(id) : null;
  const did = boss ? boss.dungeon_id : dungeonId;
  if (!did) { showToast('缺少目标副本', 'error'); return; }
  const nextOrder = boss ? boss.boss_order : (MasterData.getDungeonBosses(did).reduce((m, b) => Math.max(m, b.boss_order || 0), 0) + 1);
  mdOpenEditor(boss ? '编辑副本 BOSS' : '新增副本 BOSS', [
    { key: 'name', label: 'BOSS 名', required: true },
    { key: 'boss_order', label: '序号（第几号）', type: 'number', default: nextOrder, required: true }
  ], boss, async (out) => {
    if (boss) await MasterData.mdUpdate('game_bosses', { name: out.name, boss_order: out.boss_order }, `id=eq.${boss.id}`);
    else await MasterData.mdInsert('game_bosses', { dungeon_id: did, name: out.name, boss_order: out.boss_order });
    await MasterData.refresh('game_bosses');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}
function mdEditBoss(id, raidId) {
  const boss = id ? mdFindBoss(id) : null;
  const rid = boss ? boss.raid_id : raidId;
  if (!rid) { showToast('缺少目标团本', 'error'); return; }
  const nextOrder = boss ? boss.boss_order : (MasterData.getBosses(rid).reduce((m, b) => Math.max(m, b.boss_order || 0), 0) + 1);
  mdOpenEditor(boss ? '编辑 BOSS' : '新增 BOSS', [
    { key: 'name', label: 'BOSS 名', required: true },
    { key: 'boss_order', label: '序号（第几号）', type: 'number', default: nextOrder, required: true }
  ], boss, async (out) => {
    if (boss) await MasterData.mdUpdate('game_bosses', { name: out.name, boss_order: out.boss_order }, `id=eq.${boss.id}`);
    else await MasterData.mdInsert('game_bosses', { raid_id: rid, name: out.name, boss_order: out.boss_order });
    await MasterData.refresh('game_bosses');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}

// ---------- 5. 掉落池（两级导航 + 批量录入） ----------
// REQ-054：部位/类型下拉+手输兜底，特效多行文本，主/副属性标签多选
// REQ-060：部位↔类型联动（映射表任务书给定，照此实现）；类型按上表细分单手/双手
// 任务书 #40（REQ-114，2026-08-12）：slot/item_type 改纯 select 词表下拉——选项唯一真源 =
// js/lootTaxonomy.js（DC_SLOT_OPTIONS 19 项 / DC_ITEM_TYPE_OPTIONS 33 项，库内全量现存值覆盖），
// selectCustom 手输兜底退役（MD_LOOT_SLOTS/MD_LOOT_TYPES 旧内联词表删除，禁第三份词表）；
// 原值兜底由 mdOpenEditor select 分支通用承担（词表外旧值作额外选项插入并选中，不强制改写）。
const MD_ARMOR_TYPES = ['板甲', '锁甲', '皮甲', '布甲'];
const MD_SLOT_TYPE_MAP = {
  '头部': MD_ARMOR_TYPES, '肩部': MD_ARMOR_TYPES, '胸部': MD_ARMOR_TYPES, '手腕': MD_ARMOR_TYPES,
  '腕部': MD_ARMOR_TYPES, // 任务书 #40：词表新词（REQ-097「腕部」）同映射；旧词「手腕」保留兼容批量录入旧数据
  '手部': MD_ARMOR_TYPES, '腰部': MD_ARMOR_TYPES, '腿部': MD_ARMOR_TYPES, '脚部': MD_ARMOR_TYPES,
  '背部': ['披风'],
  '颈部': ['项链'],
  '手指': ['戒指'],
  '饰品': ['饰品'],
  '武器': ['单手剑', '双手剑', '单手斧', '双手斧', '单手锤', '双手锤', '匕首', '拳套', '长柄武器', '法杖', '弓', '枪', '弩', '魔杖', '战刃'],
  '副手': ['盾牌', '副手物品']
};
// 部位变化 → 类型下拉只保留合法项（映射表外部位给词表全量）
// 任务书 #40：纯 select 化。init=true（打开表单初始化）原值兜底——当前值不在候选清单时保留为额外选项
// 并选中（编辑存量行旧值不强制改写）；用户主动改部位（init 缺省）不合法已选清空回落首项（REQ-060 语义不变）
function mdLootSlotChanged(init) {
  const slotEl = document.getElementById('mdField_slot');
  const typeEl = document.getElementById('mdField_item_type');
  if (!slotEl || !typeEl) return;
  const legal = MD_SLOT_TYPE_MAP[slotEl.value];
  const base = legal ? [...legal] : [...window.LootTaxonomy.DC_ITEM_TYPE_OPTIONS];
  const current = typeEl.value;
  const options = (init && current && !base.includes(current)) ? [...base, current] : base;
  typeEl.innerHTML = options.map(o => `<option value="${o}">${o}</option>`).join('');
  typeEl.value = (current && options.includes(current)) ? current : options[0];
}
const MD_PRIMARY_STATS = ['力量', '敏捷', '智力'];
const MD_SECONDARY_STATS = ['爆击', '急速', '精通', '全能']; // 官方用字（任务书 #23-补丁3-附），写库枚举与游戏口径一致
function mdRenderLoot(panel) {
  const raids = MasterData.getRaids();
  if (!mdLootNav.raidId && raids.length) mdLootNav.raidId = raids[0].id;
  const raid = raids.find(r => r.id === mdLootNav.raidId);
  const bosses = raid ? MasterData.getBosses(raid.id) : [];
  if (raid && !bosses.find(b => b.id === mdLootNav.bossId)) mdLootNav.bossId = bosses.length ? bosses[0].id : '';
  const boss = bosses.find(b => b.id === mdLootNav.bossId);
  const loot = boss ? MasterData.getLoot(boss.id) : [];
  panel.innerHTML = `
    <div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
      <select class="form-select" style="width:200px" onchange="mdLootNav.raidId=this.value;mdLootNav.bossId='';renderDatacenter()">
        ${raids.map(r => `<option value="${r.id}" ${r.id === mdLootNav.raidId ? 'selected' : ''}>${r.name}</option>`).join('')}
      </select>
      <select class="form-select" style="width:200px" onchange="mdLootNav.bossId=this.value;renderDatacenter()">
        ${bosses.map(b => `<option value="${b.id}" ${b.id === mdLootNav.bossId ? 'selected' : ''}>${b.boss_order}号 ${b.name}</option>`).join('')}
      </select>
      ${boss ? `<button class="btn btn-primary btn-sm" onclick="mdEditLootItem(null)">+ 新增掉落</button>
      <button class="btn btn-sm" onclick="mdOpenLootBatch()">📋 批量录入</button>` : ''}
    </div>
    ${boss ? mdTable('<th>装备名</th><th>部位</th><th>类型</th><th>主属性</th><th>副属性</th><th>特效</th><th>毒咒</th><th>图标ID</th><th class="center">操作</th>',
      loot.map(l => `<tr>
        <td style="font-weight:500">${l.item_name}</td>
        <td>${l.slot || '-'}</td>
        <td>${l.item_type || '-'}</td>
        <td>${(l.primary_stats || []).join('、') || '-'}</td>
        <td>${(l.secondary_stats || []).join('、') || '-'}</td>
        <td style="font-size:12px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${(l.effect || '').replace(/"/g, '&quot;')}">${l.effect ? `<span class="loot-effect-green">${l.effect}</span>` : '-'}</td>
        <td>${l.venomcurse || '-'}</td>
        <td>${l.icon_id != null ? l.icon_id : '-'}</td>
        ${mdActionBtns(`mdEditLootItem('${l.id}')`, `mdDeleteRow('boss_loot','${l.id}','${l.item_name}','')`)}
      </tr>`).join('')) : '<div style="color:var(--text-muted)">该团本暂无 BOSS，请先到「BOSS」区新增</div>'}`;
}
// BUG-160 旧表单没有分档编辑能力。未改动时省略这些字段，避免保存名称时
// 把数据库 NULL 写成 []、重排绿字或用旧弹窗中的单档数值覆盖其他人已校准的结果。
function mdPreserveLootTiers(row, payload) {
  if (!row?.ilvl_tiers) return;
  const changed = [];
  for (const [key, label] of [['ilvl','物品等级'],['primary_stats','主属性'],['secondary_stats','副属性'],['effect','特效']]) {
    if (key === 'effect' && !row.effect_tiers) continue;
    const normalized = value => key.endsWith('_stats') ? JSON.stringify([...(value || [])].sort())
      : String(value ?? '').replace(/\r\n/g, '\n');
    if (normalized(payload[key]) !== normalized(row[key])) changed.push(label);
    delete payload[key];
  }
  if (changed.length) throw new Error(changed.join('、') + '已按难度核对。请通过手册采集更新各档数据，其他信息仍可单独保存。');
}
function mdEditLootItem(id) {
  const row = id ? MasterData.getLoot(mdLootNav.bossId).find(l => l.id === id) : null;
  mdOpenEditor(id ? '编辑掉落' : '新增掉落', [
    { key: 'item_name', label: '装备名', required: true },
    // 任务书 #40（REQ-114）：纯 select 词表下拉，选项唯一真源 = LootTaxonomy（禁内联第三份词表）
    { key: 'slot', label: '部位', type: 'select', options: window.LootTaxonomy.DC_SLOT_OPTIONS, onchange: 'mdLootSlotChanged()' },
    { key: 'item_type', label: '类型', type: 'select', options: window.LootTaxonomy.DC_ITEM_TYPE_OPTIONS },
    { key: 'primary_stats', label: '主属性（可多选）', type: 'tags', options: MD_PRIMARY_STATS },
    { key: 'secondary_stats', label: '副属性（可多选）', type: 'tags', options: MD_SECONDARY_STATS },
    { key: 'effect', label: '特效', type: 'textarea', placeholder: '装备：……（可空，多行）' },
    { key: 'venomcurse', label: '毒咒', type: 'select', options: [{ value: '', label: '无' }, { value: window.LootTaxonomy.VENOMCURSE_LABEL, label: window.LootTaxonomy.VENOMCURSE_LABEL }] },
    // REQ-092（任务书 #46 WP3）：图标ID（可空，空串由 mdEditorSave 统一转 NULL）；素材入库走 scripts/import-item-icons.js
    { key: 'icon_id', label: '图标ID', type: 'number' },
    // REQ-116（S2-装等批次）：物品等级（可空，正整数校验在 onSave）。
    // 【同档绑定（运营硬性前提，钉死）】装等显示档与 effect 数值必须同档——禁止「装等取 A 档、数值取 B 档」
    // 的混搭路径；当前单值结构天然满足（effect=史诗档实测文本、ilvl=史诗档静态表值），日后拆档须联动切换。
    { key: 'ilvl', label: '物品等级', type: 'number' }
  ], row, async (out) => {
    // REQ-060：非法组合保存前弹提示确认（兜底优先，不硬拦；取消则中止保持弹窗）
    if (out.slot && out.item_type && MD_SLOT_TYPE_MAP[out.slot] && !MD_SLOT_TYPE_MAP[out.slot].includes(out.item_type)) {
      if (!confirm(`部位「${out.slot}」与类型「${out.item_type}」不是常见组合，仍要保存吗？`)) {
        throw new Error('已取消保存');
      }
    }
    // REQ-110：venomcurse 预设下拉（无/毒咒，禁自由输入），空串由 mdEditorSave 统一转 NULL
    const payload = { item_name: out.item_name, slot: out.slot, item_type: out.item_type, effect: out.effect, primary_stats: out.primary_stats, secondary_stats: out.secondary_stats, venomcurse: out.venomcurse };
    // REQ-092（任务书 #46）：icon_id 仅非空时携带——sql/29 迁移执行前（列不存在）保存链路保持可用（PGRST204 防护）；
    // 迁移后正常写入；「清空既有图标ID」需迁移执行后处理（登记遗留）
    if (out.icon_id !== null && out.icon_id !== undefined && out.icon_id !== '') payload.icon_id = out.icon_id;
    // REQ-116（S2-装等批次）：ilvl 正整数校验（NaN/非整数/≤0 拦截）；sql/26 已随本批执行（列已在场），
    // 故恒携带（清空=NULL 正常生效，无 icon_id 的迁移窗口遗留）
    if (out.ilvl !== null && out.ilvl !== undefined && (!Number.isInteger(out.ilvl) || out.ilvl <= 0)) {
      showToast('物品等级必须为正整数', 'error');
      throw new Error('ilvl 校验失败');
    }
    payload.ilvl = (out.ilvl === undefined) ? null : out.ilvl;
    mdPreserveLootTiers(row, payload);
    if (id) await MasterData.mdUpdate('boss_loot', payload, `id=eq.${id}`);
    else await MasterData.mdInsert('boss_loot', { boss_id: mdLootNav.bossId, ...payload });
    await MasterData.refresh('boss_loot');
    renderDatacenter();
    showToast('已保存', 'success');
  });
  mdLootSlotChanged(!!(row && row.item_type)); // 初始化：编辑行原值兜底（旧值保留为额外选项并选中）；新增行不保留浏览器默认选中，按部位收拢
}
// 批量录入模式：多行文本「装备名,部位,类型」→ 解析预览 → 确认入库
let mdLootBatchRows = null;
function mdOpenLootBatch() {
  mdEditorCtx = { fields: [], row: {}, onSave: async () => {} };
  document.getElementById('mdEditorTitle').textContent = '批量录入掉落（每行：装备名,部位,类型,主属性,副属性,特效,图标ID）';
  document.getElementById('mdEditorBody').innerHTML = `
    <div class="form-group">
      <label class="form-label">掉落清单（REQ-054 扩展格式：后四列可空，主/副属性多值用「、」分隔；REQ-092 第 7 列图标ID 纯数字可空）</label>
      <textarea class="form-textarea" id="mdField__batch" style="height:160px" placeholder="烈毒巨剑,武器,剑,力量,爆击、急速,装备：攻击附带剧毒,20451&#10;毒牙项坠,颈部,饰品,智力,,"></textarea>
    </div>
    <div id="mdLootBatchPreview"></div>`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.textContent = '解析预览';
  btn.onclick = mdLootBatchParse;
  openModal('mdEditorModal');
}
function mdLootBatchParse() {
  const text = document.getElementById('mdField__batch').value;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const rows = [];
  const bad = [];
  lines.forEach((l, i) => {
    const parts = l.split(/[,，]/).map(s => s.trim());
    if (!parts[0]) { bad.push(`${i + 1}（无装备名）`); return; }
    // REQ-054 扩展行格式：装备名,部位,类型,主属性,副属性,特效（后三列可空，属性多值「、」分隔）
    // REQ-060：部位↔类型合法性按行校验，坏行报行号+原因
    if (parts[1] && parts[2] && MD_SLOT_TYPE_MAP[parts[1]] && !MD_SLOT_TYPE_MAP[parts[1]].includes(parts[2])) {
      bad.push(`${i + 1}（部位「${parts[1]}」与类型「${parts[2]}」不匹配）`);
      return;
    }
    // REQ-092（任务书 #46 WP3）：第 7 列图标ID（可空；非空必须纯数字，否则报行号跳过）
    if (parts[6] && !/^\d+$/.test(parts[6])) {
      bad.push(`${i + 1}（图标ID「${parts[6]}」非纯数字）`);
      return;
    }
    const row = {
      item_name: parts[0],
      slot: parts[1] || '',
      item_type: parts[2] || '',
      primary_stats: (parts[3] || '').split('、').map(s => s.trim()).filter(Boolean),
      secondary_stats: (parts[4] || '').split('、').map(s => s.trim()).filter(Boolean),
      effect: parts[5] || ''
    };
    if (parts[6]) row.icon_id = Number(parts[6]); // REQ-092：仅提供时携带（sql/29 迁移窗口 PGRST204 防护）
    rows.push(row);
  });
  if (!rows.length) { showToast('没有可解析的有效行', 'error'); return; }
  mdLootBatchRows = rows;
  document.getElementById('mdLootBatchPreview').innerHTML =
    `<div style="margin-top:12px;max-height:200px;overflow-y:auto">${mdTable('<th>装备名</th><th>部位</th><th>类型</th><th>主属性</th><th>副属性</th><th>特效</th><th>图标ID</th>',
      rows.map(r => `<tr><td>${r.item_name}</td><td>${r.slot || '-'}</td><td>${r.item_type || '-'}</td><td>${r.primary_stats.join('、') || '-'}</td><td>${r.secondary_stats.join('、') || '-'}</td><td style="font-size:12px;color:var(--text-muted)">${r.effect || '-'}</td><td>${r.icon_id != null ? r.icon_id : '-'}</td></tr>`).join(''))}</div>
    ${bad.length ? `<div style="color:var(--warning);font-size:12px;margin-top:6px">第 ${bad.join('、')} 行无法识别，已跳过</div>` : ''}`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.textContent = `确认入库（${rows.length} 条）`;
  btn.onclick = mdLootBatchConfirm;
}
async function mdLootBatchConfirm() {
  if (!mdLootBatchRows || !mdLootBatchRows.length) return;
  const count = mdLootBatchRows.length;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.disabled = true; btn.textContent = '入库中...';
  try {
    // 规范 1.2.2 批处理例外：一次数组 POST 批量插入，完成后统一 refresh 一次
    await MasterData.mdInsert('boss_loot', mdLootBatchRows.map(r => ({ ...r, boss_id: mdLootNav.bossId })));
    await MasterData.refresh('boss_loot');
    mdLootBatchRows = null;
    closeModal('mdEditorModal');
    renderDatacenter();
    showToast(`已批量入库 ${count} 条掉落`, 'success');
  } catch (e) {
    showToast('批量入库失败：' + (e.message || '未知错误'), 'error');
  } finally {
    btn.disabled = false;
  }
}

// ---------- 5b. 大秘境掉落（任务书 #23 WP1：副本 → BOSS 分组 CRUD，BOSS 可空 = 整体池） ----------
let mdDungeonLootNav = { dungeonId: '', bossId: '' }; // bossId='' 整体池，'__all__' 全部
function mdRenderDungeonLoot(panel) {
  const dungeons = MasterData.getDungeons();
  if (!dungeons.length) { panel.innerHTML = '<div style="color:var(--text-muted)">请先在「大秘境」区新增副本</div>'; return; }
  if (!mdDungeonLootNav.dungeonId || !dungeons.find(d => d.id === mdDungeonLootNav.dungeonId)) mdDungeonLootNav.dungeonId = dungeons[0].id;
  const dungeon = dungeons.find(d => d.id === mdDungeonLootNav.dungeonId);
  const bosses = MasterData.getDungeonBosses(dungeon.id);
  const navBoss = mdDungeonLootNav.bossId;
  const loot = navBoss === '__all__'
    ? MasterData.getDungeonLoot(dungeon.id)
    : MasterData.getDungeonLoot(dungeon.id, navBoss === '' ? null : navBoss);
  const bossName = id => id ? ((bosses.find(b => b.id === id) || {}).name || '（BOSS 已删除）') : '整体池';
  panel.innerHTML = `
    <div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
      <select class="form-select" style="width:200px" onchange="mdDungeonLootNav.dungeonId=this.value;mdDungeonLootNav.bossId='';renderDatacenter()">
        ${dungeons.map(d => `<option value="${d.id}" ${d.id === dungeon.id ? 'selected' : ''}>${d.name}</option>`).join('')}
      </select>
      <select class="form-select" style="width:200px" onchange="mdDungeonLootNav.bossId=this.value;renderDatacenter()">
        <option value="" ${navBoss === '' ? 'selected' : ''}>整体池（无 BOSS 归属）</option>
        ${bosses.map(b => `<option value="${b.id}" ${b.id === navBoss ? 'selected' : ''}>${b.boss_order}号 ${b.name}</option>`).join('')}
        <option value="__all__" ${navBoss === '__all__' ? 'selected' : ''}>全部（含整体池）</option>
      </select>
      ${navBoss !== '__all__' ? `<button class="btn btn-primary btn-sm" onclick="mdEditDungeonLootItem(null)">+ 新增掉落</button>` : ''}
      <button class="btn btn-sm" onclick="mdOpenDungeonLootBatch()">📋 批量录入</button>
    </div>
    ${mdTable('<th>装备名</th><th>BOSS 归属</th><th>部位</th><th>类型</th><th>主属性</th><th>副属性</th><th>特效</th><th>毒咒</th><th>图标ID</th><th class="center">操作</th>',
      loot.map(l => `<tr>
        <td style="font-weight:500">${l.item_name}</td>
        <td>${bossName(l.boss_id)}</td>
        <td>${l.slot || '-'}</td>
        <td>${l.item_type || '-'}</td>
        <td>${(l.primary_stats || []).join('、') || '-'}</td>
        <td>${(l.secondary_stats || []).join('、') || '-'}</td>
        <td style="font-size:12px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${(l.effect || '').replace(/"/g, '&quot;')}">${l.effect ? `<span class="loot-effect-green">${l.effect}</span>` : '-'}</td>
        <td>${l.venomcurse || '-'}</td>
        <td>${l.icon_id != null ? l.icon_id : '-'}</td>
        ${mdActionBtns(`mdEditDungeonLootItem('${l.id}')`, `mdDeleteRow('dungeon_loot','${l.id}','${l.item_name}','')`)}
      </tr>`).join(''))}`;
}
function mdEditDungeonLootItem(id) {
  const row = id ? MasterData.getDungeonLoot(mdDungeonLootNav.dungeonId).find(l => l.id === id) : null;
  mdOpenEditor(id ? '编辑大秘境掉落' : '新增大秘境掉落', [
    { key: 'item_name', label: '装备名', required: true },
    // 任务书 #40（REQ-114）：纯 select 词表下拉，与团本掉落表单同词表（LootTaxonomy 单一真源）
    { key: 'slot', label: '部位', type: 'select', options: window.LootTaxonomy.DC_SLOT_OPTIONS, onchange: 'mdLootSlotChanged()' },
    { key: 'item_type', label: '类型', type: 'select', options: window.LootTaxonomy.DC_ITEM_TYPE_OPTIONS },
    { key: 'primary_stats', label: '主属性（可多选）', type: 'tags', options: MD_PRIMARY_STATS },
    { key: 'secondary_stats', label: '副属性（可多选）', type: 'tags', options: MD_SECONDARY_STATS },
    { key: 'effect', label: '特效', type: 'textarea', placeholder: '装备：……（可空，多行）' },
    { key: 'venomcurse', label: '毒咒', type: 'select', options: [{ value: '', label: '无' }, { value: window.LootTaxonomy.VENOMCURSE_LABEL, label: window.LootTaxonomy.VENOMCURSE_LABEL }] },
    // REQ-092（任务书 #46 WP3）：图标ID（可空，空串由 mdEditorSave 统一转 NULL）；素材入库走 scripts/import-item-icons.js
    { key: 'icon_id', label: '图标ID', type: 'number' },
    // REQ-116（S2-装等批次）：物品等级（可空，正整数校验在 onSave；同档绑定钉死同 boss_loot 表单注释）
    { key: 'ilvl', label: '物品等级', type: 'number' }
  ], row, async (out) => {
    if (out.slot && out.item_type && MD_SLOT_TYPE_MAP[out.slot] && !MD_SLOT_TYPE_MAP[out.slot].includes(out.item_type)) {
      if (!confirm(`部位「${out.slot}」与类型「${out.item_type}」不是常见组合，仍要保存吗？`)) {
        throw new Error('已取消保存');
      }
    }
    // REQ-110：venomcurse 预设下拉（无/毒咒，禁自由输入），空串由 mdEditorSave 统一转 NULL
    const payload = { item_name: out.item_name, slot: out.slot, item_type: out.item_type, effect: out.effect, primary_stats: out.primary_stats, secondary_stats: out.secondary_stats, venomcurse: out.venomcurse };
    // REQ-092（任务书 #46）：icon_id 仅非空时携带（sql/29 迁移窗口 PGRST204 防护，同 boss_loot 口径）
    if (out.icon_id !== null && out.icon_id !== undefined && out.icon_id !== '') payload.icon_id = out.icon_id;
    // REQ-116（S2-装等批次）：ilvl 正整数校验（NaN/非整数/≤0 拦截）；恒携带（清空=NULL 生效，同 boss_loot 口径）
    if (out.ilvl !== null && out.ilvl !== undefined && (!Number.isInteger(out.ilvl) || out.ilvl <= 0)) {
      showToast('物品等级必须为正整数', 'error');
      throw new Error('ilvl 校验失败');
    }
    payload.ilvl = (out.ilvl === undefined) ? null : out.ilvl;
    mdPreserveLootTiers(row, payload);
    if (id) await MasterData.mdUpdate('dungeon_loot', payload, `id=eq.${id}`);
    else await MasterData.mdInsert('dungeon_loot', {
      dungeon_id: mdDungeonLootNav.dungeonId,
      boss_id: mdDungeonLootNav.bossId === '' ? null : mdDungeonLootNav.bossId,
      ...payload
    });
    await MasterData.refresh('dungeon_loot');
    renderDatacenter();
    showToast('已保存', 'success');
  });
  mdLootSlotChanged(!!(row && row.item_type)); // 初始化：编辑行原值兜底（旧值保留为额外选项并选中）；新增行不保留浏览器默认选中，按部位收拢
}
// 批量录入（任务书 #23 WP1：首两列副本名/BOSS 名，BOSS 可留空 = 整体池；其余列格式与校验同 boss_loot）
let mdDungeonLootBatchRows = null;
function mdOpenDungeonLootBatch() {
  mdEditorCtx = { fields: [], row: {}, onSave: async () => {} };
  document.getElementById('mdEditorTitle').textContent = '批量录入大秘境掉落（每行：副本名,BOSS名,装备名,部位,类型,主属性,副属性,特效）';
  document.getElementById('mdEditorBody').innerHTML = `
    <div class="form-group">
      <label class="form-label">掉落清单（BOSS 名可留空 = 整体池；后三列可空，主/副属性多值用「、」分隔）</label>
      <textarea class="form-textarea" id="mdField__batch" style="height:160px" placeholder="毒牙祭坛,毒牙之王,烈毒巨剑,武器,单手剑,力量,爆击、急速,装备：攻击附带剧毒&#10;毒牙祭坛,,毒牙项坠,颈部,项链,智力,,"></textarea>
    </div>
    <div id="mdLootBatchPreview"></div>`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.textContent = '解析预览';
  btn.onclick = mdDungeonLootBatchParse;
  openModal('mdEditorModal');
}
function mdDungeonLootBatchParse() {
  const text = document.getElementById('mdField__batch').value;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const dungeons = MasterData.getDungeons();
  const rows = [];
  const bad = [];
  lines.forEach((l, i) => {
    const parts = l.split(/[,，]/).map(s => s.trim());
    const dungeon = dungeons.find(d => d.name === parts[0]);
    if (!dungeon) { bad.push(`${i + 1}（副本「${parts[0] || '空'}」不存在）`); return; }
    if (!parts[2]) { bad.push(`${i + 1}（无装备名）`); return; }
    let bossId = null;
    if (parts[1]) {
      const boss = MasterData.getDungeonBosses(dungeon.id).find(b => b.name === parts[1]);
      if (!boss) { bad.push(`${i + 1}（副本「${parts[0]}」下无 BOSS「${parts[1]}」）`); return; }
      bossId = boss.id;
    }
    if (parts[3] && parts[4] && MD_SLOT_TYPE_MAP[parts[3]] && !MD_SLOT_TYPE_MAP[parts[3]].includes(parts[4])) {
      bad.push(`${i + 1}（部位「${parts[3]}」与类型「${parts[4]}」不匹配）`);
      return;
    }
    rows.push({
      dungeon_id: dungeon.id,
      boss_id: bossId,
      item_name: parts[2],
      slot: parts[3] || '',
      item_type: parts[4] || '',
      primary_stats: (parts[5] || '').split('、').map(s => s.trim()).filter(Boolean),
      secondary_stats: (parts[6] || '').split('、').map(s => s.trim()).filter(Boolean),
      effect: parts[7] || ''
    });
  });
  if (!rows.length) { showToast('没有可解析的有效行', 'error'); return; }
  mdDungeonLootBatchRows = rows;
  const dungeonName = id => (dungeons.find(d => d.id === id) || {}).name || id;
  document.getElementById('mdLootBatchPreview').innerHTML =
    `<div style="margin-top:12px;max-height:200px;overflow-y:auto">${mdTable('<th>副本</th><th>BOSS 归属</th><th>装备名</th><th>部位</th><th>类型</th><th>主属性</th><th>副属性</th>',
      rows.map(r => `<tr><td>${dungeonName(r.dungeon_id)}</td><td>${r.boss_id ? 'BOSS' : '整体池'}</td><td>${r.item_name}</td><td>${r.slot || '-'}</td><td>${r.item_type || '-'}</td><td>${r.primary_stats.join('、') || '-'}</td><td>${r.secondary_stats.join('、') || '-'}</td></tr>`).join(''))}</div>
    ${bad.length ? `<div style="color:var(--warning);font-size:12px;margin-top:6px">第 ${bad.join('、')} 行无法识别，已跳过</div>` : ''}`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.textContent = `确认入库（${rows.length} 条）`;
  btn.onclick = mdDungeonLootBatchConfirm;
}
async function mdDungeonLootBatchConfirm() {
  if (!mdDungeonLootBatchRows || !mdDungeonLootBatchRows.length) return;
  const count = mdDungeonLootBatchRows.length;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.disabled = true; btn.textContent = '入库中...';
  try {
    // 规范 1.2.2 批处理例外：一次数组 POST 批量插入，完成后统一 refresh 一次
    await MasterData.mdInsert('dungeon_loot', mdDungeonLootBatchRows);
    await MasterData.refresh('dungeon_loot');
    mdDungeonLootBatchRows = null;
    closeModal('mdEditorModal');
    renderDatacenter();
    showToast(`已批量入库 ${count} 条大秘境掉落`, 'success');
  } catch (e) {
    showToast('批量入库失败：' + (e.message || '未知错误'), 'error');
  } finally {
    btn.disabled = false;
  }
}

// ---------- 6. 套装（REQ-053：赛季 × 职业 × 专精 分行，12.1 套装按专精区分） ----------
function mdRenderTierSets(panel) {
  const seasons = MasterData.getSeasons();
  if (!mdTierSeasonId) {
    const cur = MasterData.getCurrentSeason();
    mdTierSeasonId = cur ? cur.id : (seasons.length ? seasons[seasons.length - 1].id : '');
  }
  const classes = MasterData.getClasses();
  const sets = MasterData.getTierSets(mdTierSeasonId);
  panel.innerHTML = `
    <div style="margin-bottom:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <label style="font-size:13px;color:var(--text-secondary)">赛季</label>
      <select class="form-select" style="width:160px" onchange="mdTierSeasonId=this.value;renderDatacenter()">
        ${seasons.map(s => `<option value="${s.id}" ${s.id === mdTierSeasonId ? 'selected' : ''}>${s.name}${s.is_current ? '（当前）' : ''}</option>`).join('')}
      </select>
      <span style="font-size:12px;color:var(--text-muted)">按 职业 → 专精 分行；套装名为职业级概念，改一行可同步同职业其他专精行</span>
      <button class="btn btn-sm" onclick="mdOpenTierSetImport()">📥 套装数据导入</button>
    </div>
    ${mdTierSeasonId ? mdTable('<th>职业 · 专精</th><th>套装名</th><th>2 件效果</th><th>4 件效果</th>',
      classes.map(c => {
        const specs = MasterData.getSpecs(c.id);
        return specs.map(s => {
          const t = sets.find(x => x.class_id === c.id && x.spec_id === s.id);
          // 同职业其他专精行的套装名作为占位提示（联动填充语义）
          const sibling = sets.find(x => x.class_id === c.id && x.spec_id !== s.id && x.set_name);
          return `<tr>
            <td style="font-weight:500;white-space:nowrap"><span style="color:${c.color || 'inherit'}">${c.name_zh}</span><span style="color:var(--text-muted);font-size:12px"> · ${s.name_zh}</span></td>
            <td><input class="form-input md-tier-setname" style="height:28px" value="${(t && t.set_name || '').replace(/"/g, '&quot;')}" placeholder="${(sibling ? '如：' + sibling.set_name : '套装名').replace(/"/g, '&quot;')}"
              onchange="mdTierSetSave('${c.id}','${s.id}','${c.name_zh}·${s.name_zh}', this.value, '${t ? t.id : ''}', 'set_name')"></td>
            <td><input class="form-input" style="height:28px" value="${(t && t.bonus_2 || '').replace(/"/g, '&quot;')}" placeholder="可空"
              onchange="mdTierSetSave('${c.id}','${s.id}','${c.name_zh}·${s.name_zh}', this.value, '${t ? t.id : ''}', 'bonus_2')"></td>
            <td><input class="form-input" style="height:28px" value="${(t && t.bonus_4 || '').replace(/"/g, '&quot;')}" placeholder="可空"
              onchange="mdTierSetSave('${c.id}','${s.id}','${c.name_zh}·${s.name_zh}', this.value, '${t ? t.id : ''}', 'bonus_4')"></td>
          </tr>`;
        }).join('');
      }).join('')) : '<div style="color:var(--text-muted)">请先在「赛季」区新增赛季</div>'}`;
}
// 套装格子保存：行不存在时任一字段均可建行（任务书 #14-补丁3：效果不再绑定套装名，可独立填写保存）；
// 套装名改动后提示同步同职业其他专精行
async function mdTierSetSave(classId, specId, label, value, rowId, field) {
  if (!mdTierSeasonId) return;
  try {
    if (rowId) {
      await MasterData.mdUpdate('tier_sets', { [field]: value }, `id=eq.${rowId}`);
    } else {
      // set_name 列 NOT NULL：效果先行建行时套装名以空串占位，后续可补
      await MasterData.mdInsert('tier_sets', { season_id: mdTierSeasonId, class_id: classId, spec_id: specId, set_name: field === 'set_name' ? value.trim() : '', [field]: field === 'set_name' ? value.trim() : value });
    }
    await MasterData.refresh('tier_sets');
    // REQ-053：套装名职业级联动——改一行后提示同步同职业其他专精行
    if (field === 'set_name' && value.trim()) {
      const className = label.split('·')[0];
      const siblings = MasterData.getTierSets(mdTierSeasonId).filter(t => t.class_id === classId && t.spec_id !== specId && t.set_name !== value.trim());
      if (siblings.length && confirm(`是否把套装名「${value.trim()}」同步到 ${className} 的其他专精行（${siblings.length} 行）？`)) {
        for (const s of siblings) {
          await MasterData.mdUpdate('tier_sets', { set_name: value.trim() }, `id=eq.${s.id}`);
        }
        await MasterData.refresh('tier_sets');
      }
    }
    renderDatacenter();
    showToast(`${label} 套装已保存`, 'success');
  } catch (e) {
    showToast('保存失败：' + (e.message || '未知错误'), 'error');
  }
}

// ---------- 套装数据导入（任务书 #65 WP2.3 / REQ-156：插件 tier_sets JSON 两段式导入，复用 #mdEditorModal） ----------
// 落库表 tier_set_pieces（sql/37，迁移未执行时表 404——入口仍在，确认导入中文报错不白屏）；
// 该表不进 MasterData 加载层（WP3 不消费），导入成功后无需 refresh。
let mdTierImportParsed = null; // 解析预览暂存（确认导入消费）

// 点分版本逐段数值比较：a >= b 返回 true
function mdVersionGte(a, b) {
  const pa = String(a || '').split('.').map(x => parseInt(x, 10) || 0);
  const pb = String(b || '').split('.').map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
}

function mdOpenTierSetImport() {
  mdEditorCtx = { fields: [], row: {}, onSave: async () => {} };
  mdTierImportParsed = null;
  document.getElementById('mdEditorTitle').textContent = '套装数据导入（粘贴插件 ≥1.1.0 导出的套装 JSON）';
  document.getElementById('mdEditorBody').innerHTML = `
    <div class="form-group">
      <label class="form-label">套装 JSON（exportType=tier_sets；逐套按 赛季/职业/专精 匹配 tier_sets 行，未匹配标红跳过）</label>
      <textarea class="form-textarea" id="mdField__tierimport" style="height:160px" placeholder='{"version":"1.1.0","exportType":"tier_sets","data":[{"season":"S2","className":"死亡骑士","specName":"鲜血","setName":"…","pieces":[{"slot":"头部","itemID":279101,"itemName":"…","iconName":"inv_helm_xxx","ilvl":318,"armorType":"板甲"}]}]}'></textarea>
    </div>
    <div id="mdTierImportPreview"></div>`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.disabled = false;
  btn.textContent = '解析并预览';
  btn.onclick = mdTierImportParse;
  openModal('mdEditorModal');
}

function mdTierImportParse() {
  const text = (document.getElementById('mdField__tierimport').value || '').trim();
  if (!text) { showToast('请先粘贴套装 JSON', 'error'); return; }
  let json;
  try { json = JSON.parse(text); } catch (e) { showToast('JSON 解析失败：' + e.message, 'error'); return; }
  if (!mdVersionGte(json.version, '1.1.0')) {
    showToast(`插件版本过低（version=${json.version || '缺失'}，需 ≥1.1.0）`, 'error'); return;
  }
  if (json.exportType !== 'tier_sets') {
    showToast(`导出类型不符（exportType=${json.exportType || '缺失'}，需 tier_sets）`, 'error'); return;
  }
  const data = Array.isArray(json.data) ? json.data : [];
  if (!data.length) { showToast('data 为空，无可导入套装', 'error'); return; }

  const seasons = MasterData.getSeasons();
  const classes = MasterData.getClasses();
  const rows = []; // 每套一条预览行：{seasonName,className,specName,setName,pieces[],error}
  data.forEach(set => {
    const base = {
      seasonName: set.season || '', className: set.className || '',
      specName: set.specName || '', setName: set.setName || '', pieces: []
    };
    const season = seasons.find(s => s.name === base.seasonName);
    if (!season) { rows.push({ ...base, error: `赛季「${base.seasonName || '空'}」不存在` }); return; }
    const cls = classes.find(c => c.name_zh === base.className);
    if (!cls) { rows.push({ ...base, error: `职业「${base.className || '空'}」不存在` }); return; }
    const spec = MasterData.getSpecs(cls.id).find(s => s.name_zh === base.specName);
    if (!spec) { rows.push({ ...base, error: `职业「${base.className}」下无专精「${base.specName || '空'}」` }); return; }
    const tierSet = MasterData.getTierSets(season.id).find(t => t.class_id === cls.id && t.spec_id === spec.id);
    if (!tierSet) { rows.push({ ...base, error: `tier_sets 无 ${base.seasonName} ${base.className}·${base.specName} 套装行（先在上方表格建行）` }); return; }
    base.setName = tierSet.set_name || base.setName;
    base.pieces = (Array.isArray(set.pieces) ? set.pieces : [])
      .filter(p => p && p.slot && p.itemName)
      .map(p => ({
        season_id: season.id,
        tier_set_id: tierSet.id,
        slot: p.slot,
        item_name: p.itemName,
        official_item_id: p.itemID ?? null,
        icon_name: p.iconName ?? null,
        ilvl: p.ilvl ?? null,
        armor_type: p.armorType ?? null
      }));
    rows.push(base);
  });
  mdTierImportParsed = rows;
  const okRows = rows.filter(r => !r.error);
  const pieceTotal = okRows.reduce((n, r) => n + r.pieces.length, 0);
  document.getElementById('mdTierImportPreview').innerHTML =
    `<div style="margin-top:12px;max-height:220px;overflow-y:auto">${mdTable('<th>赛季</th><th>职业</th><th>专精</th><th>套装名</th><th class="num">件数</th>',
      rows.map(r => r.error
        ? `<tr style="color:var(--danger)"><td>${r.seasonName || '-'}</td><td>${r.className || '-'}</td><td>${r.specName || '-'}</td><td style="font-size:12px">${r.error}</td><td class="num">-</td></tr>`
        : `<tr><td>${r.seasonName}</td><td>${r.className}</td><td>${r.specName}</td><td>${r.setName}</td><td class="num">${r.pieces.length}</td></tr>`).join(''))}</div>
    <div style="font-size:12px;color:var(--text-muted);margin-top:6px">匹配 ${okRows.length}/${rows.length} 套 · 共 ${pieceTotal} 件${rows.length - okRows.length ? ` · ${rows.length - okRows.length} 套未匹配（红字），确认导入时跳过` : ''}</div>`;
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.textContent = `确认导入（${pieceTotal} 件）`;
  btn.onclick = mdTierImportConfirm;
}

async function mdTierImportConfirm() {
  const okRows = (mdTierImportParsed || []).filter(r => !r.error && r.pieces.length);
  const pieceRows = okRows.flatMap(r => r.pieces);
  if (!pieceRows.length) { showToast('没有可导入的有效件（全部未匹配或无 pieces）', 'error'); return; }
  const btn = document.getElementById('mdEditorSaveBtn');
  btn.disabled = true; btn.textContent = '导入中...';
  try {
    // 幂等：on_conflict 显式唯一列（season_id,tier_set_id,slot），重复导入覆盖不重复（BUG-046 教训）
    await MasterData.mdUpsert('tier_set_pieces', pieceRows, 'season_id,tier_set_id,slot');
    mdTierImportParsed = null;
    closeModal('mdEditorModal');
    showToast(`成功导入 ${pieceRows.length} 件，覆盖 ${okRows.length} 个专精`, 'success');
  } catch (e) {
    console.error('套装导入失败:', e);
    // 迁移门禁：sql/37 未执行时上游 404——中文提示不白屏不静默，弹窗保持打开可重试
    const msg = e.message || '未知错误';
    if (e.status === 404 || /does not exist|Not Found|tier_set_pieces/i.test(msg)) {
      showToast(`tier_set_pieces 表未就绪（sql/37 待执行）：${msg}`, 'error');
    } else {
      showToast('套装导入失败：' + msg, 'error');
    }
  } finally {
    btn.disabled = false;
  }
}

// ---------- 7. 大秘境 ----------
function mdRenderDungeons(panel) {
  const seasons = MasterData.getSeasons();
  const groups = seasons.map(s => {
    const dgs = MasterData.getDungeons(s.id);
    if (!dgs.length) return '';
    return `<div style="margin-bottom:16px">
      <div style="font-weight:600;color:var(--gold);margin-bottom:8px">${s.name}${s.is_current ? ' <span class="tag tag-green">当前</span>' : ''}</div>
      ${mdTable('<th>名称</th><th class="center">新本</th><th class="num">排序</th><th class="center">操作</th>',
        dgs.map(d => `<tr>
          <td style="font-weight:500">${d.name}</td>
          <td class="center">${d.is_new ? '<span class="tag tag-blue">新</span>' : '<span class="tag tag-red">否</span>'}</td>
          <td class="num">${d.sort_order ?? 0}</td>
          ${mdActionBtns(`mdEditDungeon('${d.id}')`, `mdDeleteRow('game_dungeons','${d.id}','${d.name}','')`)}
        </tr>`).join(''))}
    </div>`;
  }).join('');
  panel.innerHTML = `
    <div style="margin-bottom:12px"><button class="btn btn-primary btn-sm" onclick="mdEditDungeon()">+ 新增大秘境</button></div>
    ${groups || '<div style="color:var(--text-muted)">请先在「赛季」区新增赛季，再录大秘境</div>'}`;
}
function mdEditDungeon(id) {
  const seasons = MasterData.getSeasons();
  let row = null;
  if (id) seasons.forEach(s => { const f = MasterData.getDungeons(s.id).find(d => d.id === id); if (f) row = f; });
  mdOpenEditor(id ? '编辑大秘境' : '新增大秘境', [
    { key: 'season_id', label: '归属赛季', type: 'select', options: seasons.map(s => ({ value: s.id, label: s.name })), required: true, default: row ? row.season_id : ((MasterData.getCurrentSeason() || {}).id || '') },
    { key: 'name', label: '名称', required: true, placeholder: '如 毒牙祭坛' },
    { key: 'is_new', label: '本赛季新本', type: 'select', options: [{ value: 'false', label: '否' }, { value: 'true', label: '是' }], default: row && row.is_new ? 'true' : 'false' },
    { key: 'sort_order', label: '排序', type: 'number', default: row ? row.sort_order : 0 }
  ], row, async (out) => {
    const payload = { season_id: out.season_id, name: out.name, is_new: out.is_new === 'true', sort_order: out.sort_order };
    if (id) await MasterData.mdUpdate('game_dungeons', payload, `id=eq.${id}`);
    else await MasterData.mdInsert('game_dungeons', payload);
    await MasterData.refresh('game_dungeons');
    renderDatacenter();
    showToast('已保存', 'success');
  });
}

// ---------- 8. 职业（只读为主，icon/color 可改） ----------
function mdRenderClasses(panel) {
  const rows = MasterData.getClasses();
  panel.innerHTML = mdTable('<th class="num">ID</th><th>职业</th><th>英文</th><th>色值</th><th>图标路径</th>',
    rows.map(c => `<tr>
      <td class="num">${c.class_key}</td>
      <td style="font-weight:600;color:${c.color || 'inherit'}">${c.name_zh}</td>
      <td style="color:var(--text-muted)">${c.name_en}</td>
      <td><input class="form-input" style="height:32px;padding:2px 8px;width:90px;font-size:12px" value="${c.color || ''}" onchange="mdClassFieldSave('${c.id}','color',this.value)"></td>
      <td><input class="form-input" style="height:32px;padding:2px 8px;font-size:12px" value="${c.icon || ''}" onchange="mdClassFieldSave('${c.id}','icon',this.value)"></td>
    </tr>`).join(''));
}
async function mdClassFieldSave(id, field, value) {
  try {
    await MasterData.mdUpdate('game_classes', { [field]: value }, `id=eq.${id}`);
    await MasterData.refresh('game_classes');
    showToast('已保存', 'success');
  } catch (e) {
    showToast('保存失败：' + (e.message || '未知错误'), 'error');
  }
}

// ---------- 9. 专精（按职业分组，只读为主 + icon/role 可改） ----------
function mdRenderSpecs(panel) {
  const classes = MasterData.getClasses();
  const html = classes.map(c => {
    const specs = MasterData.getSpecs(c.id);
    if (!specs.length) return '';
    return `<div style="margin-bottom:16px">
      <div style="font-weight:600;margin-bottom:8px;color:${c.color || 'var(--gold)'}">${c.name_zh}</div>
      ${mdTable('<th class="num">ID</th><th>专精</th><th>职责</th><th>图标路径</th>',
        specs.map(s => `<tr>
          <td class="num">${s.spec_key}</td>
          <td style="font-weight:500">${s.name_zh}</td>
          <td><select class="form-select" style="height:32px;padding:2px 8px;width:110px;font-size:12px" onchange="mdSpecFieldSave('${s.id}','role',this.value)">
            ${['TANK', 'HEALER', 'DAMAGE'].map(r => `<option value="${r}" ${s.role === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select></td>
          <td><input class="form-input" style="height:32px;padding:2px 8px;font-size:12px" value="${s.icon || ''}" onchange="mdSpecFieldSave('${s.id}','icon',this.value)"></td>
        </tr>`).join(''), 'md-specs-table')}
    </div>`;
  }).join('');
  panel.innerHTML = html || '<div style="color:var(--text-muted)">尚无专精数据，请先运行「导入职业/专精字典」</div>';
}
async function mdSpecFieldSave(id, field, value) {
  try {
    await MasterData.mdUpdate('game_specs', { [field]: value }, `id=eq.${id}`);
    await MasterData.refresh('game_specs');
    showToast('已保存', 'success');
  } catch (e) {
    showToast('保存失败：' + (e.message || '未知错误'), 'error');
  }
}

// ---------- 字典导入器（一次性工具，长期保留；幂等 upsert） ----------
// BUG-046：数据源从「读取项目内 字典数据.json」改为内置快照 masterDataSnapshot.js
// ——快照自带 13 职业/40 专精全量（verify 6b 实证），导入器不再依赖任何外部文件；
// 版本更新时更新快照即可跟着一键入库。upsert 幂等逻辑不变。
let mdImporting = false;
async function mdImportDict() {
  if (mdImporting) return;
  const btn = document.getElementById('mdImportBtn');
  mdImporting = true;
  btn.disabled = true; btn.dataset.originalText = btn.textContent; btn.textContent = '导入中...';
  try {
    const dict = window.MASTER_DATA_SNAPSHOT;
    if (!dict || !Array.isArray(dict.classes) || !dict.classes.length) {
      throw new Error('内置快照数据缺失（masterDataSnapshot.js 未加载）');
    }
    // 1) 职业 upsert（class_key 冲突更新）
    const classRows = dict.classes.map(c => ({
      class_key: c.class_key, name_zh: c.name_zh, name_en: c.name_en, color: c.color, icon: c.icon
    }));
    const upsertedClasses = await MasterData.mdUpsert('game_classes', classRows, 'class_key');
    await MasterData.refresh('game_classes');
    // 2) 专精 upsert（class_id + spec_key 冲突更新）
    // BUG-048：role 以快照为准（merge 会覆盖库内错值）；icon 缺省回填职业图标
    // （快照专精无独立 icon 时不得入库空串，验收要求 icon 非空率 100%）
    const dbClasses = MasterData.getClasses();
    const specRows = (dict.specs || []).map(s => {
      const cls = dbClasses.find(c => c.class_key === s.class_key);
      return cls ? { class_id: cls.id, spec_key: s.spec_key, name_zh: s.name_zh, name_en: s.name_en || '', role: s.role, icon: s.icon || cls.icon || '' } : null;
    }).filter(Boolean);    const upsertedSpecs = await MasterData.mdUpsert('game_specs', specRows, 'class_id,spec_key');
    await MasterData.refresh('game_specs');
    renderDatacenter();
    showToast(`职业 ${(upsertedClasses || []).length} 行、专精 ${(upsertedSpecs || []).length} 行 upsert 完成`, 'success');
  } catch (e) {
    console.error('字典导入失败:', e);
    showToast('字典导入失败：' + (e.message || '未知错误'), 'error');
  } finally {
    mdImporting = false;
    btn.disabled = false; btn.textContent = btn.dataset.originalText || '📥 导入职业/专精字典';
  }
}

// 全站统计跟随当前网站超管的会话，退出后丢弃聚合结果。
function newAnalyticsState(owner) {
  return {
    owner, inited: false, loading: false, error: '', forbidden: false, excludeSelf: true,
    range: '30d', appliedRange: '30d', grain: 'day', appliedGrain: 'day',
    sourceName: '', sourceOpen: false, sourcePage: 0,
    page: 'all', start: '', end: '', data: null, applied: null
  };
}
let anxState = newAnalyticsState(null);

function anxCanView() {
  return !!window.MasterData?.isSuperadmin() && anxState.owner === CloudSync.getCachedUser()?.id && !anxState.forbidden;
}

function anxSyncAccess() {
  const owner = window.MasterData?.isSuperadmin() ? CloudSync.getCachedUser()?.id : null;
  if (anxState.owner !== owner) {
    anxState = newAnalyticsState(owner);
    document.getElementById('analyticsPanel').replaceChildren();
  }
  if (!anxCanView() && document.querySelector('#page-analytics.active, #page-site-admin.active .pa-content #analyticsPanel')) {
    iaSetHash('#/home');
    iaApplyRoute();
  }
}

const ANX_RANGE_DAYS = { today: 0, '3d': 2, '7d': 6, '30d': 29, '90d': 89 };
const ANX_MAX_RANGE_MS = 92 * 24 * 3600 * 1000;
// 与数据库分桶使用同一个北京日历，查询区间左闭右开。
function anxComputeRange() {
  if (anxState.range === 'custom') {
    if (!anxState.start || !anxState.end) return null;
    const s = new Date(anxState.start + 'T00:00:00+08:00');
    const e = new Date(Date.parse(anxState.end + 'T00:00:00+08:00') + 86400000);
    return { s, e };
  }
  const days = ANX_RANGE_DAYS[anxState.range];
  const e = new Date();
  const s = new Date(Date.parse(anxFmtDate(e) + 'T00:00:00+08:00') - days * 86400000);
  return { s, e };
}

function anxFmtDate(d) {
  return new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}

// 控制条渲染（每次切 tab 重建 DOM，状态全部来自 anxState）
function renderAnalytics(panel) {
  const rangeBtns = [['today', '今日'], ['3d', '近3天'], ['7d', '近7天'], ['30d', '近30天'], ['90d', '近90天'], ['custom', '自定义']]
    .map(([k, label]) => `<button class="filter-btn anx-range-btn${anxState.range === k ? ' active' : ''}" data-range="${k}" aria-pressed="${anxState.range === k}" onclick="anxSetRange('${k}')">${label}</button>`).join('');
  const grainOpts = [['hour', '小时'], ['day', '天'], ['week', '周'], ['month', '月']]
    .map(([v, l]) => `<option value="${v}"${anxState.grain === v ? ' selected' : ''}>${l}</option>`).join('');
  // 保留旧页面键，单页签选项使用统计服务的 index: 前缀。
  const pageOpts = [['all', '全部'], ['index', '主站'], ['decor', '家宅公示'], ['data', '掉落公示'],
    ['index:home', '主站·首页'], ['index:trading-post', '主站·商栈'], ['index:collection', '主站·幻化图鉴'],
    ['index:blue-news', '主站·官方蓝帖'], ['index:terms', '主站·技能与套装词条'], ['index:guides', '主站·职业攻略'], ['index:team-guide', '主站·团队引导'], ['index:members', '主站·成员管理'],
    ['index:attendance', '主站·考勤记录'], ['index:loot', '主站·装备分配'], ['index:wishlist', '主站·心愿单'],
    ['index:reports', '主站·统计报表'], ['index:data', '主站·数据管理'], ['index:changelog', '主站·管家更新'], ['index:update-admin', '后台·公告管理'], ['index:shop-admin','后台·商栈监测'],
    ['index:datacenter', '主站·数据中心'], ['index:lootdrop', '主站·副本掉落'], ['index:decor', '主站·家宅图鉴'],
    ['index:decor-plan', '主站·方案单'], ['index:community', '主站·家宅分享'], ['index:rankings', '主站·排行榜'],
    ['index:font-manager', '主站·字体管理器'], ['index:raid-planner', '主站·战术规划器'], ['index:raid-review', '主站·团本复盘'], ['index:trial', '主站·职业与专精测试']]
    .map(([v, l]) => `<option value="${v}"${anxState.page === v ? ' selected' : ''}>${l}</option>`).join('');
  const custom = anxState.range === 'custom';
  panel.innerHTML = `
    <div class="anx-controls">
      <div class="anx-range-group">${rangeBtns}</div>
      <span class="anx-date-pair">
        <input type="date" id="anxStart" aria-label="开始日期" class="anx-date" value="${anxState.start}"${custom ? '' : ' disabled'} onchange="anxState.start=this.value">
        <span class="anx-date-sep">至</span>
        <input type="date" id="anxEnd" aria-label="结束日期" class="anx-date" value="${anxState.end}"${custom ? '' : ' disabled'} onchange="anxState.end=this.value">
      </span>
      <select id="anxGrain" class="form-select anx-select" aria-label="统计时间粒度" onchange="anxState.grain=this.value">${grainOpts}</select>
      <select id="anxPage" class="form-select anx-select" aria-label="统计页面" onchange="anxState.page=this.value">${pageOpts}</select>
      <label><input type="checkbox" id="anxExcludeSelf" ${anxState.excludeSelf ? 'checked' : ''} ${anxState.loading ? 'disabled' : ''} onchange="anxState.excludeSelf=this.checked; anxQuery()"> <span id="anxFilterLabel">排除我的访问</span></label>
      <button id="anxQueryBtn" class="btn btn-primary anx-query-btn" ${anxState.loading ? 'disabled' : ''} onclick="anxQuery()">${anxState.loading ? '查询中…' : '查询'}</button>
      <span id="anxInlineErr" class="anx-inline-err"></span>
    </div>
    <p class="anx-count-note" id="anxFilterHint"></p>
    <div class="anx-caption" role="status"><span id="anxApplied"></span><strong id="anxPending"></strong></div>
    <div id="anxBody"></div>`;
  panel.querySelector('.anx-controls').addEventListener('change', anxSyncCaption);
  // REQ-052：动态日期输入同步包裹中文遮罩（数据中心先例 mdOpenEditor）
  zhWrapDateInput(document.getElementById('anxStart'));
  zhWrapDateInput(document.getElementById('anxEnd'));
  // 非自定义：回填展示区间（置灰）；自定义：保留用户已填
  if (!custom) {
    const r = anxComputeRange();
    anxState.start = anxFmtDate(r.s);
    anxState.end = anxFmtDate(r.e);
    document.getElementById('anxStart').value = anxState.start;
    document.getElementById('anxEnd').value = anxState.end;
  }
  if (!anxState.loading && !anxState.forbidden) {
    // 重新进入时向服务端核验当前权限，再呈现新结果。
    anxState.data = null;
    anxState.applied = null;
    anxQuery();
  } else {
    anxRenderBody();
  }
}

function anxSetRange(k) {
  anxState.range = k;
  document.querySelectorAll('.anx-range-btn').forEach(button => {
    const selected = button.dataset.range === k;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const custom = k === 'custom';
  const sEl = document.getElementById('anxStart'), eEl = document.getElementById('anxEnd');
  sEl.disabled = !custom; eEl.disabled = !custom;
  if (!custom) {
    const r = anxComputeRange();
    anxState.start = anxFmtDate(r.s); anxState.end = anxFmtDate(r.e);
    sEl.value = anxState.start; eEl.value = anxState.end;
  }
  document.getElementById('anxInlineErr').textContent = '';
  anxSyncCaption();
}

// SQL 74 expands the old excludeSelf request to all admins. Use the last
// successful response so an old service or a failed retry never overstates coverage.
function anxHasAdminFilter(data) {
  return typeof data?.exclude_admins === 'boolean' || Number.isSafeInteger(data?.excluded_preview_pv);
}

function anxSyncCaption() {
  const applied = document.getElementById('anxApplied');
  const pending = document.getElementById('anxPending');
  if (!applied || !pending) return;
  const q = anxState.data && anxState.applied;
  const admins = anxHasAdminFilter(anxState.data);
  const label = document.getElementById('anxFilterLabel');
  const hint = document.getElementById('anxFilterHint');
  if (label) label.textContent = admins ? '排除超管访问' : '排除我的访问';
  if (hint) hint.textContent = !q ? '' : (admins
    ? '已识别的预览访问始终排除。勾选后，再排除所有网站超管的访问，以及只关联一位超管的匿名访问。'
    : '勾选后，排除当前账号及仅关联到该账号的匿名访问。') +
    '共用浏览器的匿名访问保留。UV 按账号或访客标识去重。';
  applied.textContent = '';
  pending.textContent = '';
  if (!q) return;
  const page = q.page === 'all' ? '全部页面' : q.page === 'index' ? '主站' : anxPageLabel(q.page);
  const dates = q.start === q.end ? q.start : q.start + ' 至 ' + q.end;
  const grain = {hour:'小时',day:'天',week:'周',month:'月'}[q.grain];
  applied.textContent = '当前结果 · ' + dates + (q.time ? ' ' + q.time : '') + '（北京时间） · ' +
    page + ' · 按' + grain + ' · ' + (q.excludeSelf ? '已排除' : '含') + (admins ? '超管' : '本人');
  const dirty = ['range','start','end','grain','page','excludeSelf'].some(key => q[key] !== anxState[key]);
  if (anxState.loading) pending.textContent = '查询中，仍显示上次结果';
  else if (anxState.error) pending.textContent = '查询失败，保留上次结果';
  else if (dirty) pending.textContent = '待查询 · 新条件尚未生效';
}

// 就地校验：起 > 止 或区间 > 92 天 → 控制条旁红字，不发请求
function anxValidateLocal(s, e) {
  if (!(e.getTime() > s.getTime())) return '开始时间必须早于结束时间';
  if (e.getTime() - s.getTime() > ANX_MAX_RANGE_MS) return '时间范围不能超过 92 天';
  return '';
}

async function anxQuery() {
  if (!anxCanView() || anxState.loading) return;
  const state = anxState;
  const errEl = document.getElementById('anxInlineErr');
  const r = anxComputeRange();
  if (!r) { if (errEl) errEl.textContent = '请选择自定义起止日期'; return; }
  const vErr = anxValidateLocal(r.s, r.e);
  if (vErr) { if (errEl) errEl.textContent = vErr; return; }
  if (errEl) errEl.textContent = '';

  const btn = document.getElementById('anxQueryBtn');
  const selfFilter = document.getElementById('anxExcludeSelf');
  if (selfFilter) selfFilter.disabled = true;
  const { grain, page, range, excludeSelf } = state;
  // 区间右端不含次日零点。请求途中允许改筛选，结果只认发起时的条件。
  const requested = { grain, page, range, excludeSelf, start: anxFmtDate(r.s),
    end: anxFmtDate(range === 'custom' ? new Date(r.e.getTime() - 1) : r.e),
    time: range === 'custom' ? '' : new Date(r.e.getTime() + 8 * 3600000).toISOString().slice(11,16) };
  if (range !== 'custom') {
    document.getElementById('anxStart').value = state.start = requested.start;
    document.getElementById('anxEnd').value = state.end = requested.end;
  }
  anxState.loading = true;
  anxState.error = '';
  if (btn) { btn.disabled = true; btn.textContent = '查询中…'; }
  anxRenderBody();
  try {
    const token = await window.CloudSync.getAccessToken();
    if (state !== anxState || !anxCanView()) return;
    if (!token) { anxState.error = '未登录或登录已过期，请重新登录'; anxState.data = null; return; }
    let currentVid = null;
    if (excludeSelf) {
      try { currentVid = localStorage.getItem('wb_vid'); } catch { /* 隐私模式仍按账号排除 */ }
    }
    const resp = await fetch('/api/analytics/summary', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: r.s.toISOString(), end: r.e.toISOString(), grain, page, excludeSelf, currentVid })
    });
    if (state !== anxState || !anxCanView()) return;
    if (resp.status === 401 || resp.status === 403) {
      anxState.forbidden = true; anxState.data = null; anxState.applied = null; anxState.error = '';
      document.getElementById('analyticsPanel').replaceChildren();
      anxSyncAccess();
      return;
    }
    if (!resp.ok) {
      const d = await resp.json().catch(() => null);
      if (state !== anxState) return;
      anxState.error = (d && d.error) || `查询失败（${resp.status}）`;
      return;
    }
    const data = await resp.json();
    if (state !== anxState || !anxCanView()) return;
    if (!data?.cards) throw new Error('统计结果不完整');
    if (excludeSelf && (data.exclude_admins ?? data.exclude_self) !== true) {
      state.data = null;
      state.error = '当前服务尚未支持排除本人访问。取消勾选后可重新查询。';
      return;
    }
    anxState.data = data;
    anxState.applied = requested;
    anxState.appliedGrain = grain;
    anxState.appliedRange = range;
    anxState.sourcePage = 0;
    anxState.error = '';
    anxState.inited = true;
  } catch (e) {
    if (state !== anxState) return;
    anxState.error = '网络异常或服务暂不可用，请重试';
  } finally {
    state.loading = false;
    if (state === anxState && anxCanView()) {
      const activeFilter = document.getElementById('anxExcludeSelf');
      const activeButton = document.getElementById('anxQueryBtn');
      if (activeFilter) activeFilter.disabled = false;
      if (activeButton) { activeButton.disabled = false; activeButton.textContent = '查询'; }
      anxRenderBody();
    }
  }
}

function anxVisitCounts(d) {
  const kept = d.cards.pv;
  const excluded = d.excluded_pv;
  if (!anxHasAdminFilter(d)) return d.exclude_self
    ? `原始 ${kept + excluded} 次浏览，已排除本人 ${excluded} 次，保留 ${kept} 次。`
    : '原始统计，包含运营自测。';
  const previews = d.excluded_preview_pv;
  if (![kept, excluded, previews].every(Number.isSafeInteger)) return '本次未返回完整的排除明细。';
  const admin = (d.exclude_admins ?? d.exclude_self) ? `、超管 ${excluded} 次` : '';
  return `共 ${kept + excluded + previews} 次浏览，已排除预览 ${previews} 次${admin}，保留 ${kept} 次。`;
}

// 四态分发：loading / 403 整块占位 / 错误条+重试 / 正常（空数据占位）
function anxRenderBody() {
  const body = document.getElementById('anxBody');
  if (!body) return;
  anxSyncCaption();
  if (anxState.loading && !anxState.data) {
    body.innerHTML = '<div class="anx-state">访问统计数据加载中…</div>';
    return;
  }
  if (anxState.forbidden) {
    body.innerHTML = '<div class="anx-state anx-forbidden">🔒 访问统计仅管理员可见</div>';
    return;
  }
  const warning = anxState.error ? `<div class="anx-error-bar">⚠ ${anxEsc(anxState.error)} <button class="btn btn-secondary" onclick="anxQuery()">重试</button></div>` : '';
  const d = anxState.data;
  if (!d || !d.cards) { body.innerHTML = warning; return; }
  const basis = warning + `<p class="anx-count-note">${anxEsc(anxVisitCounts(d))}</p>`;
  const cards = `
    <div class="anx-cards">
      ${anxOverviewCardsHtml(d,anxState.appliedRange)}
    </div>
    <p class="anx-count-note">注册人数按全站已验证邮箱的现有账号统计。新增按北京时间的账号创建日期归入所选时段，包含尚未加入公会的用户。页面筛选和访问排除均不影响注册人数。</p>` + anxVisitQualityHtml(d.visit_quality);
  if (!d.cards.pv && !d.events?.length) {
    body.innerHTML = basis + cards + '<div class="anx-state">该时间范围内暂无访问数据</div>' + anxPanelsHtml(d);
    anxBindShareLinks(body);
    return;
  }
  body.innerHTML = basis + cards + anxChartHtml(d.series || [], anxState.appliedGrain) + anxPanelsHtml(d);
  anxBindChart(d.series || [], anxState.appliedGrain);
  anxBindSourceHistory(d, anxState);
  anxBindShareLinks(body);
}

// ---------- 趋势图（零依赖手写 SVG；PV 金 / UV 青 双线） ----------
// X 轴桶标签按粒度格式化；Y 轴自适应刻度；hover 竖向参考线+浮层；reduced-motion 下无入场动画（本就零动画）。
function anxFmtBucket(bucket, grain) {
  // bucket = 桶起始 ISO 串（+08:00 墙钟），直接切串避免时区二次换算
  const m = String(bucket).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return String(bucket);
  if (grain === 'hour') return `${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  if (grain === 'month') return `${m[1]}-${m[2]}`;
  return `${m[2]}-${m[3]}`; // day/week
}

function anxNiceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function anxChartHtml(series, grain) {
  if (!series.length) return '<div class="anx-state">该时间范围内暂无数据</div>';
  const W = 960, H = 280, padL = 52, padR = 16, padT = 16, padB = 34;
  const iw = W - padL - padR, ih = H - padT - padB;
  const maxV = Math.max(1, ...series.map(s => Math.max(s.pv || 0, s.uv || 0)));
  const step = anxNiceStep(maxV / 4);
  const yMax = step * 4;
  const x = i => padL + (series.length === 1 ? iw / 2 : (i * iw) / (series.length - 1));
  const y = v => padT + ih - (v / yMax) * ih;
  const pts = key => series.map((s, i) => `${x(i).toFixed(1)},${y(s[key] || 0).toFixed(1)}`).join(' ');
  // 网格 + Y 刻度
  let grid = '';
  for (let t = 0; t <= 4; t++) {
    const gy = y(step * t);
    grid += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="anx-grid"/>` +
      `<text x="${padL - 8}" y="${gy + 4}" class="anx-ytick">${step * t}</text>`;
  }
  // X 标签（≤12 个，跳采）
  const labelEvery = Math.max(1, Math.ceil(series.length / 12));
  let xlabels = '';
  series.forEach((s, i) => {
    if (i % labelEvery !== 0 && i !== series.length - 1) return;
    xlabels += `<text x="${x(i)}" y="${H - 10}" class="anx-xtick" text-anchor="middle">${anxEsc(anxFmtBucket(s.bucket, grain))}</text>`;
  });
  return `
    <div class="card anx-chart-card">
      <div class="anx-chart-head">
        <span class="anx-chart-title">访问趋势</span>
        <span class="anx-legend"><i class="anx-dot anx-dot-pv"></i>PV <i class="anx-dot anx-dot-uv"></i>UV</span>
      </div>
      <div class="anx-chart-wrap" id="anxChartWrap">
        <svg viewBox="0 0 ${W} ${H}" class="anx-chart" id="anxChartSvg" preserveAspectRatio="none">
          ${grid}${xlabels}
          <polyline points="${pts('pv')}" class="anx-line anx-line-pv"/>
          <polyline points="${pts('uv')}" class="anx-line anx-line-uv"/>
          <line id="anxGuide" x1="0" y1="${padT}" x2="0" y2="${padT + ih}" class="anx-guide" style="display:none"/>
          <circle id="anxDotPv" r="4" class="anx-pt anx-pt-pv" style="display:none"/>
          <circle id="anxDotUv" r="4" class="anx-pt anx-pt-uv" style="display:none"/>
        </svg>
        <div id="anxTip" class="anx-tip" style="display:none"></div>
      </div>
    </div>`;
}

function anxBindChart(series, grain) {
  const wrap = document.getElementById('anxChartWrap');
  if (!wrap || !series.length) return;
  const svg = document.getElementById('anxChartSvg');
  const guide = document.getElementById('anxGuide');
  const dotPv = document.getElementById('anxDotPv');
  const dotUv = document.getElementById('anxDotUv');
  const tip = document.getElementById('anxTip');
  const W = 960, H = 280, padL = 52, padR = 16, padT = 16, padB = 34;
  const iw = W - padL - padR, ih = H - padT - padB;
  const maxV = Math.max(1, ...series.map(s => Math.max(s.pv || 0, s.uv || 0)));
  const yMax = anxNiceStep(maxV / 4) * 4;
  const x = i => padL + (series.length === 1 ? iw / 2 : (i * iw) / (series.length - 1));
  const y = v => padT + ih - (v / yMax) * ih;
  svg.addEventListener('mousemove', (e) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    let idx = series.length === 1 ? 0 : Math.round(((sx - padL) / iw) * (series.length - 1));
    idx = Math.max(0, Math.min(series.length - 1, idx));
    const gx = x(idx);
    guide.setAttribute('x1', gx); guide.setAttribute('x2', gx);
    guide.style.display = '';
    dotPv.setAttribute('cx', gx); dotPv.setAttribute('cy', y(series[idx].pv || 0)); dotPv.style.display = '';
    dotUv.setAttribute('cx', gx); dotUv.setAttribute('cy', y(series[idx].uv || 0)); dotUv.style.display = '';
    tip.textContent = `${anxFmtBucket(series[idx].bucket, grain)} · PV ${series[idx].pv || 0} · UV ${series[idx].uv || 0}`;
    tip.style.display = '';
    const px = (gx / W) * rect.width;
    tip.style.left = Math.min(Math.max(px + 12, 4), rect.width - tip.offsetWidth - 4) + 'px';
    tip.style.top = '8px';
  });
  svg.addEventListener('mouseleave', () => {
    guide.style.display = 'none'; dotPv.style.display = 'none'; dotUv.style.display = 'none'; tip.style.display = 'none';
  });
}

// ---------- 面板区（导航 TAB 排行 / 分页面 / 来源域 TOP10 / 事件 TOP） ----------
function anxPanelsHtml(d) {
  // Never present the old RPC's source-page totals as destinations during rollback.
  const targets = d.nav_basis === 'target-v1';
  const nav = (d.nav || []).map(it => ({ ...it, label: targets ? anxNavigationLabel(it) : anxPageLabel(it.page) }));
  const pages = (d.pages || []).map(it => [anxEsc(anxPageLabel(it.page)), it.pv, it.uv]);
  return `
    <div class="anx-panels">
      <div class="card anx-panel" role="region" aria-label="导航 TAB 排行" tabindex="0">
        <div class="anx-panel-title">导航 TAB 排行</div>
        <p class="anx-count-note">${targets ? '按点击目标统计，页面筛选限定点击发生页。资料库入口单独统计。' : '当前按点击发生页统计，目标数据暂不可用。'}</p>
        ${anxBarsHtml(nav, it => it.label, it => it.clicks || 0, it => it.people || 0, '次', '人')}
      </div>
      <div class="card anx-panel" role="region" aria-label="分页面" tabindex="0">
        <div class="anx-panel-title">分页面</div>
        ${anxTableHtml(['页面', 'PV', 'UV'], pages)}
      </div>
      ${anxBreakdownPanelsHtml(d, anxState)}
    </div>`;
}

// ==================== REQ-052：日期输入中文化（原生 date input + 中文遮罩） ====================
// 背景：原生 <input type="date"> 的占位/显示格式由浏览器区域设置决定，英文 Chrome 显示
// mm/dd/yyyy 类英文占位符，无法改文案。方案（报告取舍说明）：保留原生输入与选择器行为，
// 输入文本透明化 + 覆盖中文格式文本（YYYY年M月D日），零交互差异、零依赖。
function zhWrapDateInput(input) {
  if (!input || input.dataset.zhWrapped) return;
  input.dataset.zhWrapped = '1';
  const wrap = document.createElement('span');
  wrap.className = 'date-zh-wrap';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const text = document.createElement('span');
  text.className = 'date-zh-text date-zh-empty';
  wrap.appendChild(text);
  const render = () => {
    const v = input.value;
    if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const [y, m, d] = v.split('-').map(Number);
      text.textContent = `${y}年${m}月${d}日`;
      text.classList.remove('date-zh-empty');
    } else {
      text.textContent = '年 / 月 / 日';
      text.classList.add('date-zh-empty');
    }
  };
  input.addEventListener('input', render);
  input.addEventListener('change', render);
  // 任务书 #14-补丁3 第五项：Ctrl+A 全选时 Chrome 对原生 date 分段用「高亮底色+强制白字」自绘
  // （非 ::selection，CSS 管不到），空值时白色 yyyy/mm/dd 字母透出盖过中文遮罩。
  // date 输入为分段编辑，全选无实际编辑意义——拦截 Ctrl/Cmd+A，杜绝原生选中态自绘。
  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) e.preventDefault();
  });
  // REQ-061/BUG-050 衍生：程序切换 input 显隐时（如自定义日期范围），遮罩同步显隐
  const syncVisibility = () => { wrap.style.display = input.style.display === 'none' ? 'none' : ''; };
  new MutationObserver(syncVisibility).observe(input, { attributes: true, attributeFilter: ['style'] });
  syncVisibility();
  // 覆盖 value 属性赋值（程序写入 .value 时同步刷新遮罩）
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(input, 'value', {
    get: desc.get,
    set: (v) => { desc.set.call(input, v); render(); },
    configurable: true
  });
  render();
}

// 全站静态日期输入统一包裹（脚本位于 body 末尾，DOM 已就绪）
document.querySelectorAll('input[type="date"]').forEach(zhWrapDateInput);

// 任务书 #42：导航拖拽排序初始化（脚本位于 body 末尾，DOM 已就绪）+ 日历密度默认紧凑先刷
initNavDragSort();
paintCalendarDensity(getCalendarDensity());

// ==================== 任务书 #41（REQ-112）：问题反馈悬浮卡交互 ====================
// 鼠标悬停可预览；触屏、键盘或点击可主动展开，再点、移焦或 Esc 收起。
(function initFeedbackEntry() {
  const entry = document.getElementById('feedbackEntry');
  if (!entry) return;
  const btn = document.getElementById('feedbackBtn');
  const qr = entry.querySelector('.fb-qr-wrap img[data-src]');
  if (qr) qr.addEventListener('error', () => {
    qr.parentElement.hidden = true;
    qr.removeAttribute('src');
  });
  let pinned = false;
  function setOpen(open) {
    // REQ-259 · Hover, keyboard and touch share the same first open. Retry only after a failure.
    if (open && qr && !qr.hasAttribute('src')) {
      qr.parentElement.hidden = false;
      qr.src = qr.dataset.src;
    }
    entry.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (!open) pinned = false;
  }
  entry.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setOpen(true); });
  entry.addEventListener('pointerleave', () => { if (!pinned && !entry.querySelector(':focus-visible')) setOpen(false); });
  entry.addEventListener('focusout', e => { if (!entry.contains(e.relatedTarget)) setOpen(false); });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    pinned = !pinned;
    setOpen(pinned);
  });
  document.addEventListener('click', (e) => {
    if (entry.classList.contains('open') && !entry.contains(e.target)) {
      setOpen(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && entry.classList.contains('open')) {
      if (entry.contains(document.activeElement)) btn.focus();
      setOpen(false);
    }
  });
  // 群号点按复制（非强制增强；剪贴板不可用回退 toast 展示）
  const qq = document.getElementById('feedbackQqCopy');
  if (qq) qq.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText('1104273954');
      showToast('群号已复制：1104273954', 'success');
    } catch {
      showToast('群号：1104273954', 'info');
    }
  });
})();
// REQ-185: existing My Claims surface; all evidence remains server-side.
let wclClaimPreview = null;
let wclAccountBusy = false;
let wclAccountEpoch = 0;
let wclResultCode = new URLSearchParams(location.search).get('wclResult');
if (wclResultCode) {
  const cleanUrl = new URL(location.href); cleanUrl.searchParams.delete('wclResult');
  history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
}
function wclEscapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
async function loadWclAccount() {
  const el=document.getElementById('wclAccountPanel'); if(!el || wclAccountBusy)return;
  const epoch=++wclAccountEpoch, uid=CloudSync.getCachedUser()?.id, gid=CloudSync.getCurrentGuild()?.id;
  const current=()=>epoch===wclAccountEpoch && uid===CloudSync.getCachedUser()?.id && gid===CloudSync.getCurrentGuild()?.id;
  if(wclClaimPreview && (wclClaimPreview.userId!==uid || wclClaimPreview.guildId!==gid))wclClaimPreview=null;
  el.textContent='正在读取 WCL 关联状态…';
  try {
    const status=await CloudSync.wclAccount('status');
    if(!current())return;
    const personal = await CloudSync.wclAccount('characters');
    if(!current())return;
    const synced = (personal.characters || []).filter(c => c.source === 'wcl');
    el.innerHTML='<div class="wcl-account-heading"><h3>WCL 账号关联</h3><p>'+ (status.link?'已关联：'+wclEscapeHtml(status.link.wcl_user_name):'授权后同步你的个人角色，无需加入公会。角色默认仅自己可见。')+'</p></div>';
    if(status.link) el.innerHTML += '<p class="wcl-account-note" role="status">'+(synced.length ? '已保存 '+synced.length+' 个 WCL 角色；重新授权可更新角色列表。' : '账号已关联，但尚未保存 WCL 角色。请重新授权，返回后确认同步。')+'</p>';
    if(wclResultCode) {
      const result=await CloudSync.wclAccount('result?result='+encodeURIComponent(wclResultCode));
      if(!current())return;
      el.innerHTML+='<p class="wcl-account-note">即将关联 '+wclEscapeHtml(result.name)+'，读取到 '+Number(result.characterCount)+' 个角色。确认关联不会自动认领。</p><div class="wcl-account-actions"><button class="btn btn-primary" onclick="wclAccountAction(\'finish\')">确认关联并查看角色</button></div>';
    } else el.innerHTML+='<div class="wcl-account-actions"><button class="btn btn-primary" onclick="wclAccountAction(\'start\')" '+(!status.configured?'disabled':'')+'>'+(status.link?'重新授权并同步角色':'关联 WCL')+'</button></div>';
    if(status.link)el.querySelector('.wcl-account-actions').insertAdjacentHTML('beforeend','<button class="btn btn-secondary" onclick="wclAccountAction(\'unlink\')">解除 WCL 关联</button>');
    if(!status.configured)el.innerHTML+='<p class="wcl-account-note">账号授权尚未配置，请稍后再试。</p>';
    el.innerHTML+='<p class="wcl-account-note">个人角色与公会认领独立。同步不会加入公会，也不会自动认领团队成员。</p>';
  } catch(e) {if(!current())return;el.textContent=e.message;const b=document.createElement('button');b.className='btn btn-secondary';b.textContent='重新加载';b.onclick=loadWclAccount;el.appendChild(b);
    if(wclResultCode){const retry=document.createElement('button');retry.className='btn btn-secondary';retry.textContent='重新授权';retry.onclick=()=>{wclResultCode=null;wclAccountAction('start');};el.appendChild(retry);}
  }
}
function loadWclGuildPanel() {
  const el=document.getElementById('wclGuildPanel');if(!el)return;
  const uid=CloudSync.getCachedUser()?.id,gid=CloudSync.getCurrentGuild()?.id;
  if(wclClaimPreview && (wclClaimPreview.userId!==uid || wclClaimPreview.guildId!==gid))wclClaimPreview=null;
  el.innerHTML='<div class="wcl-account-heading"><h3>匹配当前公会角色</h3><p>仅核对当前公会名单中的角色，其他个人角色不会展示给公会。</p></div>'+(gid?'<div class="wcl-account-actions"><button class="btn btn-primary" onclick="wclAccountAction(\'match\')">匹配我的角色</button><button class="btn btn-secondary" onclick="switchUserTab(\'characters\')">管理个人角色与 WCL</button></div>':'<p class="wcl-account-note">加入或选择公会后，可以匹配团队角色。个人角色仍可在“我的角色”管理。</p>');
  if(wclClaimPreview)renderWclCandidates();
}
function renderWclCandidates() {
  const el=document.getElementById('wclGuildPanel');if(!el||!wclClaimPreview)return;
  const old=document.getElementById('wclCandidateList');if(old)old.remove();
  const labels={available:'可认领',owned:'已由你认领',conflict:'已被他人认领',ambiguous:'同名待核对',incomplete:'资料待核对',wcl_incomplete:'WCL角色资料不完整',guild_incomplete:'公会名单未填写服务器',unmatched:'不在当前公会名单',unverified:'归属未验证',duplicate:'重复角色'};
  const rows=wclClaimPreview.candidates||[];
  const action=wclClaimPreview.action;
  el.insertAdjacentHTML('beforeend','<div id="wclCandidateList"><p class="wcl-account-note">仅匹配当前公会；不会自动添加成员。'+(action==='forbidden'?'本公会由管理者统一分配认领。':'请勾选需要认领的角色。')+'</p><div class="wcl-candidates">'+rows.map((r,i)=>'<label class="wcl-candidate-row"><input type="checkbox" data-wcl-index="'+i+'" '+(r.status==='available'&&action!=='forbidden'?'':'disabled')+'><span class="wcl-candidate-icon">'+(r.className?classIconHtml(r.className):'')+'</span><span class="wcl-candidate-identity"><strong>'+wclEscapeHtml(r.name)+'</strong><span>'+wclEscapeHtml(r.server)+'</span></span><span class="wcl-candidate-status">'+wclEscapeHtml(r.message||labels[r.status]||r.status)+'</span></label>').join('')+'</div>'+(!rows.length?'<p class="wcl-account-note">没有可匹配的角色。</p>':'')+(action!=='forbidden'&&rows.some(r=>r.status==='available')?'<div class="wcl-account-footer"><button class="btn btn-primary" onclick="wclAccountAction(\'claim\')">'+(action==='request'?'提交所选认领申请':'确认认领所选角色')+'</button></div>':'')+'</div>');
}
async function wclAccountAction(action) {
  if(wclAccountBusy)return;
  const me=CloudSync.getCachedUser()?.id, guildId=CloudSync.getCurrentGuild()?.id;
  if(action==='unlink'&&!confirm('解除 WCL 关联？个人角色保留并标记为已解绑，公会认领和历史记录不变。'))return;
  let memberIds=[];
  if(action==='claim') {
    if(guildId!==wclClaimPreview?.guildId){showToast('公会已切换，请重新匹配','error');return;}
    memberIds=Array.from(document.querySelectorAll('[data-wcl-index]:checked')).map(e=>wclClaimPreview.candidates[Number(e.dataset.wclIndex)].memberId);
    if(!memberIds.length){showToast('请先选择角色','warning');return;}
  }
  wclAccountBusy=true;
  document.querySelectorAll('#wclAccountPanel button, #wclGuildPanel button').forEach(b=>b.disabled=true);
  try {
    // Development rules 1.2.2: one server-validated batch, then one reload; no local optimistic claims.
    const data=await CloudSync.wclAccount(action,action==='finish'?{result:wclResultCode}:action==='match'?{guildId}:action==='claim'?{guildId,evidence:wclClaimPreview.evidence,memberIds}:{});
    if(CloudSync.getCachedUser()?.id!==me || (['match','claim'].includes(action)&&CloudSync.getCurrentGuild()?.id!==guildId))return;
    if(action==='start'){location.assign(data.url);return;}
    if(action==='finish'){wclResultCode=null;wclClaimPreview=null;const n=(data.characters||[]).filter(c=>c.source==='wcl'&&c.wcl_verification==='verified').length;showToast(n?'已同步 '+n+' 个已验证角色':'已关联 WCL，本次没有可同步的已验证角色',n?'success':'warning');}
    if(action==='match')wclClaimPreview={...data,guildId,userId:me};
    if(action==='unlink'){wclClaimPreview=null;wclResultCode=null;}
    if(action==='claim') {
      for(const result of data.results||[]){const row=wclClaimPreview.candidates.find(r=>r.memberId===result.id);if(row){row.status=['claimed','owned'].includes(result.status)?'owned':result.status==='requested'?'requested':'available';row.message=result.message||(result.status==='requested'?'已提交审核':result.status==='claimed'?'认领成功':result.status==='failed'?'失败，可重试':'已由你认领');}}
      await CloudSync.reloadData('members'); saveData();renderMembers();
      const failed=(data.results||[]).filter(r=>r.status==='failed').length;
      showToast(failed?'部分角色未完成，请查看原因并重试':'处理完成，请查看逐项结果',failed?'warning':'success');
    }
  }catch(e){if(CloudSync.getCachedUser()?.id===me && CloudSync.getCurrentGuild()?.id===guildId)showToast(e.message,'error');}
  finally {
    wclAccountBusy=false;
    if(CloudSync.getCachedUser()?.id===me) {
      loadWclAccount();
      loadUserCharacters();
      if (action === 'claim' && location.hash === '#/personal/claims') Workspaces.show('claims');
      else loadMyClaims();
    }
  }
}
// Claims checkboxes live inside the existing user-center modal.
const wclOriginalUserDirty = modalDirtyChecks.userCenterModal;
modalDirtyChecks.userCenterModal=()=>wclAccountBusy||personalDisplayBusy||!!document.querySelector('[data-wcl-index]:checked')||wclOriginalUserDirty();
