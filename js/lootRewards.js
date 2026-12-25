// BUG-160 · C 批。只读公开掉落行，保留物品和来源标识。视图层的数值不回写手册。
(function () {
  'use strict';

  const difficulty = { lfr: '随机', normal: '普通', heroic: '英雄', mythic: '史诗' };
  const defaults = { difficulty: 'mythic', raidReward:'drop', level: 0, reward: 'drop' };
  const labels = { difficulty: '切换团本难度', raidReward:'切换团本奖励类型', level: '切换钥石层数', reward: '切换奖励类型' };
  const raidChoices = {drop:'首领掉落', roll:'R 币投掷', vault:'宏伟宝库'};
  const colours = { 力量: 'str', 敏捷: 'agi', 智力: 'int', 爆击: 'crit', 急速: 'haste', 精通: 'mastery', 全能: 'vers' };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const positive = n => Number.isSafeInteger(n) && n > 0;

  // 至暗之夜 S2。依据见 design-plans/loot-refresh/评审.md。
  // 层数对应 [通关, 宝库]，+10 起封顶。新赛季必须重新核准，不能按 is_current 平移。
  const seasonId = '370c4590-5fa0-47ba-a97a-d8a4436cbeea';
  const keys = {
    2: [295, 305], 3: [295, 305], 4: [298, 308], 5: [302, 308], 6: [305, 311],
    7: [305, 315], 8: [308, 315], 9: [308, 315], 10: [311, 318]
  };
  // 钥石、宝库与升级共用同一份国服客户端预算，按原始手册各档反校。
  const upgrades = typeof module !== 'undefined' && module.exports ? require('./lootUpgrades.js') : window.WBLootUpgrades;
  function attributes(raw, kind, key) {
    const values = raw[kind + '_tiers']?.[key];
    const names = Array.isArray(raw[kind + '_stats']) ? raw[kind + '_stats'] : [];
    const entries = values ? Object.entries(values) : [];
    if (names.some(n => !Object.hasOwn(values || {}, n)) || entries.some(([, n]) => !positive(n))) return null;
    return Object.fromEntries(entries);
  }
  function readTiers(raw) {
    const tiers = {};
    for (const [key, label] of Object.entries(difficulty)) {
      const ilvl = raw.ilvl_tiers?.[key];
      if (!positive(ilvl)) continue;
      const primary = attributes(raw, 'primary', key);
      const secondary = attributes(raw, 'secondary', key);
      if (!primary || !secondary) continue;
      const stamina = raw.stamina_tiers?.[key];
      const effect = raw.effect_tiers?.[key];
      tiers[key] = { key, label, ilvl, primary, secondary,
        stamina: positive(stamina) ? stamina : null, effect: typeof effect === 'string' ? effect : '' };
    }
    return tiers;
  }
  function applyRow(row, state) {
    const raw = row.raw;
    const raid = raw.source === 'raid';
    const tiers = raw.season_id === seasonId ? readTiers(raw) : null;
    const base = tiers?.[raid ? 'normal' : 'mythic'];
    const key = !raid && tiers && keys[state.level];
    const vault = state.reward === 'vault';
    const requested = raid ? state.difficulty : state.level === 'heroic' ? 'heroic' : 'mythic';
    const bonus = raid && tiers && state.raidReward !== 'drop';
    const token = raw.slot === '套装兑换物';
    const journal = tiers?.[requested];
    const tier = key || bonus ?
      (!token && journal ? upgrades?.projectedTier(raw,requested,key?.[vault ? 1 : 0]) : null) : journal;
    const pairs = kind => tier ? Object.entries(tier[kind]) :
      (raw[kind + '_stats'] || []).map(name => [name, null]);
    const sockets = Number.isInteger(raw.fixed_sockets) && raw.fixed_sockets >= 0 && raw.fixed_sockets <= 3 ?
      raw.fixed_sockets : null;
    const tierLabel = !tiers ? '往期' : raid ? difficulty[requested] + (bonus ? ' · ' + raidChoices[state.raidReward] : '') :
      key ? '+' + state.level + (state.level === 10 ? ' 及以上' : '') + (vault ? ' 宝库' : ' 通关') :
        requested === 'heroic' ? '英雄地下城' : '史诗 0';
    Object.assign(row, {
      tiers, reference: base, sockets, tierLabel, difficulty: raid && tier ? difficulty[requested] : '',
      baseTier: requested, raidReward: bonus ? state.raidReward : 'drop', excludeToken: Boolean(bonus && token),
      ilvl: tier?.ilvl ?? null, primary: pairs('primary'),
      secondary: pairs('secondary').sort((a, b) => b[1] - a[1]),
      fixed: { sockets, stamina: tier?.stamina }, stamina: tier?.stamina,
      effect: tier?.effect || '', tierEffects: tier?.effect ? tier.effect.split('\n') : [],
      referenceEffect: !tiers ? raw.effect || '' : (key || bonus) && !tier?.effect ? journal?.effect || '' : '',
      changed: Boolean(key || bonus), origin: !tiers ? 'history' : !tier ? 'unknown' : key || bonus ? 'estimate' : 'journal'
    });
  }

  const colour = name => 'attr ' + (Object.hasOwn(colours, name) ? colours[name] : '');
  const top = pairs => pairs.length > 1 && pairs.every(p => positive(p[1])) && pairs[0][1] > pairs[1][1];
  const star = '<span class="major" title="数值最高的副属性" aria-label="最高">★</span>';
  function inline(pairs, compact = false) {
    return pairs.map(([name, n], i) => '<span class="' + colour(name) + '">' +
      (compact && i === 0 && top(pairs) ? star : '') + esc(name) +
      (positive(n) ? ' ' + n : '') + '</span>').join('');
  }
  function sockets(n, short = false) {
    if (!positive(n) || n > 3) return '';
    const gem = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1h6l4 4v6l-4 4H5l-4-4V5Z"/><path d="M8 4l4 4-4 4-4-4z"/></svg>';
    return short ? '<span class="socket" title="固定插槽">' + gem + n + ' 孔</span>' :
      '<div class="stat fixed"><span>固定插槽</span><b class="socket">' + gem.repeat(n) + n + ' 个</b></div>';
  }
  function breakdown(row) {
    const base = row.reference;
    const compare = base && row.ilvl && base.ilvl !== row.ilvl;
    const delta = (n, from) => {
      if (!compare || !positive(n) || !positive(from)) return '';
      const d = n - from;
      return '<small class="diff' + (row.preview && d ? (d > 0 ? ' up-plus' : ' up-minus') : '') +
        '">' + (d > 0 ? '＋' + d : d < 0 ? '−' + Math.abs(d) : '持平') + '</small>';
    };
    const heading = (text, end = '') => '<div class="stat-heading"><span>' + text + '</span>' + end + '</div>';
    const primary = row.stamina ? [...row.primary, ['耐力', row.stamina]] : row.primary;
    const main = primary.map(([name, n]) => '<span class="' + colour(name) + '">' + esc(name) +
      (positive(n) ? ' <b>' + n + '</b>' + delta(n, name === '耐力' ? base?.stamina : base?.primary[name]) : '') + '</span>').join('');
    const pairs = row.secondary;
    const peak = pairs[0]?.[1];
    const equal = peak && pairs.length > 1 && pairs.every(p => p[1] === peak);
    const bars = !positive(peak) || pairs.some(p => !positive(p[1])) ? inline(pairs) :
      pairs.map(([name, n], i) => '<div class="gain ' + colour(name) + '"><span>' + esc(name) +
        (i === 0 && top(pairs) ? star : '') + '</span>' +
        '<svg width="100%" height="5" aria-hidden="true"><rect width="100%" height="5" rx="2.5"/>' +
        '<rect width="' + (100 * n / peak).toFixed(2) + '%" height="5" rx="2.5"/></svg><b>' + n + '</b>' +
        delta(n, base?.secondary[name]) + '</div>').join('');
    return (row.preview ? '<div class="comparison up-compare"><span>当前 ' + base.ilvl +
      ' → 目标 <b>' + row.ilvl + '</b>' + delta(row.ilvl,base.ilvl) + '</span><small>' +
      (compare ? '升级预估' : '相同装等') + '</small></div>' :
      compare ? '<div class="comparison">' + (row.comparisonLabel || (row.raw.source === 'raid' ? '对比普通难度' : '对比史诗 0')) + ' · 装等 ' +
      base.ilvl + delta(row.ilvl, base.ilvl) + '</div>' : '') +
      (main ? '<div class="primaries">' + heading(row.stamina ? '基础属性' : '主属性') + '<div>' + main + '</div></div>' : '') +
      (pairs.length ? '<div class="secondaries">' + heading('副属性', equal ? '<small>各项相同</small>' : '') +
        bars + '</div>' : '') + sockets(row.sockets);
  }
  function effectBody(safeText) {
    return '<p class="effect">' + safeText.replace(/\|cnRED_FONT_COLOR:([^|]*)\|r/g, '<em>$1</em>')
      .replace(/\s*\n\s*/g, '<br>') + '</p>';
  }
  function effects(row) {
    const text = row.effect || row.referenceEffect;
    if (!text || /^(装备|使用)[:：]\s*$/.test(text)) return '';
    const body = effectBody(esc(text));
    if (row.effect) return body;
    const label = row.origin === 'history' ? '往期效果 · 装等未记录' :
      row.raw.source === 'raid' ? '查看首领掉落效果 · 装等 ' + row.tiers[row.baseTier]?.ilvl :
        '查看史诗 0 手册效果 · 装等 ' + row.reference.ilvl;
    return '<details class="original"><summary>' + label + '</summary>' + body + '</details>';
  }
  function compareEffect(row,view) {
    const source = row.tiers?.[row.baseTier];
    if (!source?.effect || /^(装备|使用)[:：]\s*$/.test(source.effect)) return '';
    if (!view.parts) {
      return '<p class="up-warning">暂无 ' + view.to + ' 装等的可靠特效数值。以下仅供对照，来自' +
        (row.raw.source === 'raid' ? source.label + '首领掉落' : source.key === 'heroic' ? '英雄地下城' : '史诗 0') +
        '（' + source.ilvl + '）。</p>' + effectBody(esc(source.effect));
    }
    const current = new Map((view.previous || []).filter(p => Number.isFinite(p.value)).map(p => [p.index,p.value]));
    const html = view.parts.map((part,i) => {
      const before = current.get(part.index);
      const safe = esc(part.text);
      if (!Number.isFinite(before) || !Number.isFinite(part.value) || before === part.value) return safe;
      const diff = part.value - before;
      // 对毒咒等负面效果直说降低的幅度，避免把代价涂成收益。
      const lead = view.parts[i-1]?.text || '';
      const healthCost = lead.endsWith('牺牲你生命值的');
      const penalty = healthCost || /(?:降低|减少)$/.test(lead);
      const sign = healthCost ? (diff > 0 ? '多消耗 ' : '少消耗 ') :
        penalty ? (diff > 0 ? '多降 ' : '少降 ') : (diff > 0 ? '＋' : '−');
      const value = Math.abs(diff);
      const change = value >= 10000 && value % 100 === 0 ? value/10000 + ' 万' : value.toLocaleString('zh-CN');
      const approx = Math.max(part.value,before) >= 1000000 ? '约' : '';
      return '<span class="up-value"><b class="up-number" title="当前 ' + before.toLocaleString('zh-CN') + '">' + safe + '</b>' +
        '<small class="up-change' + (penalty ? ' up-minus' : '') + '">（' + approx + sign + change + '）</small></span>';
    }).join('');
    return html ? effectBody(html) : '';
  }
  function details(row,view) {
    let stats;
    if (!view) stats = breakdown(row);
    else if (view.before && view.after) {
      stats = breakdown({...row, preview:true, reference:view.before, ilvl:view.to,
        stamina:view.after.stamina,primary:Object.entries(view.after.primary),
        secondary:row.secondary.map(([name]) => [name,view.after.secondary[name]]).sort((a,b) => b[1]-a[1])});
    } else stats = '<p class="up-warning">缺少这组装等的可靠属性，暂不计算差值。</p>' + sockets(row.sockets);
    const curse = row.curse ? '<div class="stat"><span>特殊词条</span><b class="poison">' + esc(row.curse) + '</b></div>' : '';
    return stats + curse + (view ? compareEffect(row,view) : effects(row));
  }
  function provenance(row) {
    if (row.origin === 'history') return '往期仅展示属性种类，暂无分档数值。';
    if (row.origin === 'unknown') return '该档位缺少可靠数据，暂不展示数值。';
    if (row.origin === 'estimate' && row.raw.source === 'raid') return '按当季宝库规则推算，外观参考首领掉落难度。';
    if (row.origin === 'estimate') return '按客户端属性和特效表推算，未计宝石、附魔和升级。' +
      (row.referenceEffect ? '特效仅供对照史诗 0。' : '');
    return '国服冒险指南实测 · 未计宝石和附魔';
  }

  function create(link = new URLSearchParams()) {
    const state = { ...defaults };
    const initial = link.get('difficulty');
    if (Object.hasOwn(difficulty, initial)) state.difficulty = initial;
    const raidReward = link.get('raidReward') || (!link.has('level') && link.get('reward'));
    if (Object.hasOwn(raidChoices,raidReward)) state.raidReward = raidReward;
    const level = Number(link.get('level'));
    if (Number.isSafeInteger(level) && level >= 2) state.level = Math.min(10, level);
    if (link.get('level') === 'heroic') state.level = 'heroic';
    if (keys[state.level] && link.get('reward') === 'vault') state.reward = 'vault';
    function reset() { Object.assign(state, defaults); }
    function active(source, season) {
      return season === seasonId && (source === 'raid' ? state.difficulty !== defaults.difficulty ||
        state.raidReward !== 'drop' : state.level !== 0);
    }
    function apply(rows) {
      for (const row of rows) applyRow(row, state);
    }
    function picker(source, season) {
      if (season !== seasonId) return '';
      const select = (name, label, entries) => '<select aria-label="' + label + '" data-choice="' + name + '">' +
        entries.map(([v, s]) => '<option value="' + v + '"' + (String(state[name]) === String(v) ? ' selected' : '') +
          '>' + s + '</option>').join('') + '</select>';
      if (source === 'raid') return select('difficulty', '团本难度', Object.entries(difficulty).map(([v, s]) => [v, s + '难度'])) +
        select('raidReward','团本奖励来源',Object.entries(raidChoices));
      const options = [['heroic','英雄 · 手册'], [0, '史诗 0 · 手册'], ...Object.keys(keys).map(n => [n, '钥石 +' + n + (n === '10' ? ' 及以上' : '')])];
      return select('level', '钥石层数', options) + (keys[state.level] ?
        select('reward', '奖励类型', [['drop', '通关掉落'], ['vault', '宏伟宝库']]) : '');
    }
    function change(el, record) {
      const name = el.dataset.choice;
      const value = name === 'level' && el.value !== 'heroic' ? Number(el.value) : el.value;
      if (!Object.hasOwn(labels, name) || state[name] === value ||
          (name === 'difficulty' && !Object.hasOwn(difficulty, value)) ||
          (name === 'raidReward' && !Object.hasOwn(raidChoices,value)) ||
          (name === 'level' && value !== 'heroic' && value !== 0 && !Object.hasOwn(keys, value)) ||
          (name === 'reward' && (!keys[state.level] || !['drop', 'vault'].includes(value)))) return false;
      state[name] = value;
      if (!keys[state.level]) state.reward = defaults.reward;
      record?.(labels[name]);
      return true;
    }
    return { state, apply, picker, change, inline, breakdown, effects, details, sockets, provenance, colour, active, reset };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else window.WBLootRewards = { create };
})();
