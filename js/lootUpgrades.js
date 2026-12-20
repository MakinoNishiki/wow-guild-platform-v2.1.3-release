// REQ-237 · 国服 12.1.7.71586。掉落路线只适用于至暗之夜 S2。
// DB2 复核链与验收见 design-plans/loot-refresh/REQ-237-装备升级.md。
(function () {
  'use strict';
  const season = '370c4590-5fa0-47ba-a97a-d8a4436cbeea';
  // ItemBonusListGroupEntry 614–618。每条轨道的第 4 级跨 4 装等。
  const tracks = {
    adventurer: {name:'冒险者', levels:[266,269,272,276,279,282], gold:10},
    veteran:    {name:'老兵',   levels:[279,282,285,289,292,295], gold:20},
    champion:   {name:'勇士',   levels:[292,295,298,302,305,308], gold:30},
    hero:       {name:'英雄',   levels:[305,308,311,315,318,321], gold:40, ascended:328},
    myth:       {name:'神话',   levels:[318,321,324,328,331,334], gold:50, ascended:341}
  };
  const raids = {lfr:'veteran', normal:'champion', heroic:'hero', mythic:'myth'};
  const slots = new Set(['单手','双手','远程','副手','副手物品','颈部','饰品']);
  const armour = new Set(['头部','肩部','背部','胸部','腕部','手部','腰部','腿部','脚部','手指']);
  const fixedBosses = new Set(['盘卷祭坛','乌拉特克']);
  const bonusTracks = {lfr:'champion',normal:'hero',heroic:'myth',mythic:'myth'};
  const crestId = {adventurer:3442,veteran:3443,champion:3444,hero:3445,myth:3446};
  const clientStats = () => typeof module !== 'undefined' && module.exports ? require('./lootUpgradeStats.js') : window.WBLootUpgradeStats;
  const clientEffects = () => typeof module !== 'undefined' && module.exports ? require('./lootUpgradeEffects.js') : window.WBLootUpgradeEffects;

  // 国服 24293281，额外投掷与宝库同档。英雄尾二投掷同样从神话 1/6 开始。
  const fixedSource = raw => raw.instance_name === '烈毒之渊' && fixedBosses.has(raw.boss_name);
  function bonusLevel(raw,difficulty) {
    if (!Object.hasOwn(bonusTracks,difficulty) || raw.source !== 'raid' || raw.season_id !== season ||
        raw.slot === '套装兑换物' || !Number.isSafeInteger(raw.ilvl_tiers?.[difficulty])) return null;
    if (difficulty !== 'mythic') return tracks[bonusTracks[difficulty]].levels[0];
    if (fixedSource(raw)) return raw.ilvl_tiers.mythic === 344 ? 344 : null;
    return tracks.myth.levels.includes(raw.ilvl_tiers.mythic) ? 334 : null;
  }
  function projectedTier(raw,difficulty,keystoneLevel) {
    const ilvl = raw.source === 'raid' ? bonusLevel(raw,difficulty) : keystoneLevel;
    if (!ilvl) return null;
    const stats = clientStats()?.at(raw, ilvl);
    if (!stats) return null;
    const effect = clientEffects()?.at(raw,ilvl,difficulty);
    return {...stats, effect:effect || ''};
  }
  function preview(row,from,to) {
    if (!row.upgrade?.track || row.upgrade.token || !from || !to) return null;
    const {raw,baseTier} = row;
    const at = level => row.tiers?.[baseTier]?.ilvl === level ? row.tiers[baseTier] : clientStats()?.at(raw,level);
    const before = at(from), after = at(to);
    const effects = clientEffects();
    return {before, after, from, to, previous:effects?.parts(raw,from,baseTier),
      parts:effects?.parts(raw,to,baseTier)};
  }

  function resolve(row, state) {
    const {raw, ilvl, origin} = row;
    if (raw.season_id !== season || !Number.isSafeInteger(ilvl) || !['journal','estimate'].includes(origin)) return null;
    const raid = raw.source === 'raid';
    if (!raid && raw.source !== 'dungeon') return null;
    const token = raw.slot === '套装兑换物';
    if (!token && !slots.has(raw.slot) && !armour.has(raw.slot)) return null;
    if (raid && state.difficulty === 'mythic' && !token && fixedSource(raw)) {
      return ilvl === 344 && raw.ilvl_tiers?.mythic === 344 ? {fixed:true, max:344} : null;
    }
    // 装等不能唯一确定轨道。305 可能是勇士 5/6 或英雄 1/6。
    let key;
    if (raid) {
      if (state.raidReward === 'roll' || state.raidReward === 'vault') {
        if (bonusLevel(raw,state.difficulty) !== ilvl) return null;
        key = bonusTracks[state.difficulty];
      } else {
        if (!Object.hasOwn(raids,state.difficulty) || raw.ilvl_tiers?.[state.difficulty] !== ilvl) return null;
        key = raids[state.difficulty];
      }
    } else if (state.level === 'heroic') {
      if (ilvl !== 276) return null;
      key = 'adventurer';
    } else if (state.level === 0) {
      if (ilvl !== 292) return null;
      key = 'champion';
    } else {
      if (!Number.isSafeInteger(state.level) || state.level < 2 || !['drop','vault'].includes(state.reward)) return null;
      key = state.reward === 'vault' ? (state.level >= 10 ? 'myth' : 'hero') :
        state.level >= 6 ? 'hero' : 'champion';
    }
    const track = tracks[key];
    const rank = track.levels.indexOf(ilvl) + 1;
    if (!rank) return null;
    // ItemCondition 183 看的是原始装备部位和满轨档。毒咒词条、UI 的“仅限主手”均不参与。
    const stone = slots.has(raw.slot) ? track.ascended || null : null;
    return {key, track, rank, token, stone, max:stone || track.levels[5]};
  }

  // ItemExtendedCost 11457–11481，金币为每步基础费用。无角色数据不套用折扣。
  function price(plan, start, target) {
    const ascend = target === 'stone' && Boolean(plan?.stone);
    if (ascend) target = 6;
    if (!plan?.track || !Number.isInteger(start) || !Number.isInteger(target) ||
        start < plan.rank || start > target || target > 6) return null;
    const steps = target - start;
    return {steps, crests:20 * steps, gold:plan.track.gold * steps,
      ilvl:ascend ? plan.stone : plan.track.levels[target - 1], stones:ascend ? 10 : 0};
  }

  function list(plan) {
    if (!plan || plan.token) return '';
    const tip = plan.fixed ? '掉落即满级，无法继续升级' : '常规升满 ' + plan.track.levels[5] +
      (plan.stone ? '，再用 10 枚晋升毒液石可达 ' + plan.stone : '');
    return '<span class="up-limit" title="' + tip + '">' + (plan.fixed ? '固定' : '满 ' + plan.max) + '</span>';
  }

  function icon(id) {
    return '<img class="up-icon" src="/assets/loot-currency/v1/' + id + '.png" alt="" width="18" height="18">';
  }
  function render(plan, source) {
    const roll = source === 'roll' ? '<div class="up-roll">' + icon(3418) + '晦暗虚空核心 × 1<span>每次投掷</span></div>' : '';
    if (!plan) return roll;
    if (plan.fixed) return roll + '<div class="up-fixed"><b>固定 344</b>已达上限，不能升级或使用晋升毒液石。</div>';
    return roll + '<details id="dpx-upgrade"><summary><span class="up-summary"></span><span class="up-toggle">升级明细</span></summary>' +
      '<div class="up-body"><div class="up-controls">' +
      '<label>当前等级<select id="dpx-upgrade-rank"></select></label>' +
      '<label>目标等级<select id="dpx-upgrade-target"></select></label>' +
      '</div><div class="up-result" role="status"></div></div></details>';
  }

  function bind(box, plan, onOpen, onRank, onTarget, compare, requestedTarget) {
    if (!box || !plan?.track) return;
    const {track, rank, stone, token} = plan;
    const from = box.querySelector('#dpx-upgrade-rank'), to = box.querySelector('#dpx-upgrade-target');
    const summary = box.querySelector('.up-summary'), result = box.querySelector('.up-result');
    let start = rank, target = 6;
    function options(select, first, selected) {
      select.replaceChildren();
      for (let i = first; i <= 6; i++) select.add(new Option(i + '/6 · ' + track.levels[i - 1], i));
      if (select === to && stone) select.add(new Option('晋升 · ' + stone,'stone'));
      select.value = String(selected);
      select.disabled = select.options.length === 1;
    }
    function draw() {
      const {steps, crests, gold, ilvl, stones} = price(plan, start, target);
      const cost = steps ? '<span>' + icon(crestId[plan.key]) + track.name + '迷雾纹章 × ' + crests +
        '</span><span>' + icon('gold') + gold + ' 金</span>' :
        target === 6 || stones ? '常规升级已满' : '已达到所选等级';
      const title = (token ? '兑换后预估 · ' : '') + track.name + ' ' + start + '/6' +
        (stones ? ' → 晋升' : steps ? ' → ' + target + '/6' : '') + ' · ' + ilvl;
      summary.innerHTML = '<b>' + title + '</b><span class="up-fee">' + cost + '</span>' +
        (stone && (stones || target === 6) ? '<span class="up-stone">' + icon(280562) +
          (stones ? '' : '可选 · ') + '晋升毒液石 × 10 <b>' + track.levels[5] + ' → ' + stone + '</b></span>' : '');
      const path = track.levels.slice(start - 1, stones ? 6 : target).join(' → ') + (stones ? ' → ' + stone : '');
      result.innerHTML = (token ? '<p>兑换物本身不能升级。按兑换后装备与兑换物同装等估算，实际以兑换结果为准。</p>' : '') +
        '<p class="up-path">' + path + '</p>' +
        (steps ? '<p>按原价计算，战团半价时需 ' + crests / 2 + ' 枚纹章。同部位已达档位可能免纹章。</p>' : '') +
        (stone ? '<p>' + (stones ? '先升满 6/6，再到银月城化生台旁晋升一次。' :
          '选择「晋升 · ' + stone + '」可预览使用毒液石后的属性。') + '</p>' :
          track.ascended ? '<p>此部位不能使用晋升毒液石。</p>' : '');
      if (box.open && !token) compare(track.levels[start-1],ilvl);
    }
    // 预览链接可直达指定的有效目标。仅初始化一次，不能计作主动展开或修改。
    const initial = requestedTarget === 'stone' ? 'stone' : Number(requestedTarget);
    let autoOpen = Boolean(price(plan,rank,initial)) && !token;
    if (autoOpen) {
      target = initial;
      box.open = true;
    }
    options(from, rank, start);
    options(to, start, target);
    draw();
    box.ontoggle = () => {
      if (!box.isConnected) return;
      if (autoOpen) {
        autoOpen = false;
        if (box.open) return;
      }
      if (box.open) { draw(); onOpen(); }
      else if (!token) compare();
    };
    from.onchange = () => {
      const next = Number(from.value);
      if (next === start || !price(plan, next, 6)) return;
      start = next;
      if (target < start) target = 6;
      options(to, start, target);
      draw();
      onRank();
    };
    to.onchange = () => {
      const next = to.value === 'stone' ? 'stone' : Number(to.value);
      if (next === target || !price(plan, start, next)) return;
      target = next;
      draw();
      onTarget();
    };
  }
  const upgrades = {resolve, price, list, render, bind, projectedTier, preview};
  if (typeof module !== 'undefined' && module.exports) module.exports = upgrades;
  else window.WBLootUpgrades = upgrades;
})();
