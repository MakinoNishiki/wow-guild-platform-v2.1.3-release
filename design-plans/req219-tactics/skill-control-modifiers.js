(() => {
  'use strict';
  const build = '12.1.7.71087';
  function record(table, field, id) {
    return 'https://wago.tools/db2/' + table + '?build=' + build +
      '&locale=zhCN&filter%5B' + field + '%5D=' + id;
  }
  const byId = (table, id) => record(table, 'ID', id);
  const effect = (id) => record('SpellEffect', 'SpellID', id);
  const metric = (label, base, unit) => ({ label, base, unit });
  const add = (metric, value) => ({ metric, op: 'add', value });
  const set = (metric, value) => ({ metric, op: 'set', value });
  const dk = ['死亡骑士·鲜血', '死亡骑士·冰霜', '死亡骑士·邪恶'];
  const monks = ['武僧·织雾', '武僧·酒仙', '武僧·踏风'];
  const warriors = ['战士·武器', '战士·防护', '战士·狂怒', '战士·狂暴'];
  // Only nodes connected to the live SkillLineXTraitTree have been used.
  function talent(spell, definition, entry, node, id, name, specs, extra = []) {
    return {
      id, kind: 'talent', name, specs, source: byId('Spell', spell),
      evidence: [effect(spell), byId('TraitDefinition', definition), byId('TraitNodeEntry', entry),
        byId('TraitNode', node), ...extra],
    };
  }
  const chains = talent(373930, 130438, 125606, 101708, 'chains-proliferating-chill', '寒意剧增', dk);
  const grip = talent(276079, 141299, 136526, 76064, 'grip-deaths-reach', '死亡延伸', dk,
    [byId('SpellRange', 4), record('SpellMisc', 'SpellID', 49576)]);
  const bloodyFortitude = {
    ...talent(434136, 122903, 117891, 95056, 'icebound-bloody-fortitude', '血腥之韧',
      ['死亡骑士·鲜血', '死亡骑士·邪恶'],
      [byId('TraitSubTree', 31), byId('TraitCond', 26654), byId('TraitCond', 26655)]),
    kind: 'hero', tree: '萨莱因',
  };
  const ancientArts = talent(344359, 129821, 124983, 101184, 'leg-ancient-arts', '止戈古训', monks,
    [byId('TraitDefinitionEffectPoints', 22645), record('CurvePoint', 'CurveID', 76143)]);
  const rumblingEarth = talent(275339, 117246, 112241, 90374, 'shockwave-rumbling-earth', '滚石', warriors,
    [byId('SpellRadius', 13), record('SpellCooldowns', 'SpellID', 46968)]);
  const colossus = ['战士·武器', '战士·防护'];
  const colossusSources = [byId('TraitSubTree', 62), byId('TraitCond', 26761), byId('TraitCond', 26762)];
  const onKill = '亲自击杀可提供经验值或荣誉值的敌人';
  Object.assign(window.TacticsModifiersData, {
    45524: {
      metrics: {
        targets: metric('最多影响目标', 1, '个'),
        root: metric('附加定身', 0, '秒'),
        cooldown: metric('冷却时间', 0, '秒'),
      },
      rules: [
        { ...chains, addedTags: ['count.many'], condition: '主目标附近另有可受影响的敌人时，最多同时减速两个目标。', changes: [add('targets', 1)] },
        {
          ...talent(454786, 101217, 96215, 76086, 'chains-ice-prison', '寒冰牢笼', dk,
            [record('SpellMisc', 'SpellID', 454787), byId('SpellDuration', 35)]),
          addedTags: ['effect.root'], condition: '目标须可被定身。选取后该技能也会产生冷却。',
          changes: [set('root', 4), set('cooldown', 12)],
        },
      ],
    },
    49576: {
      metrics: {
        range: metric('施法距离', 30, '码'),
        charges: metric('最大充能', 1, '层'),
      },
      rules: [
        { ...grip, condition: '亲自击杀可提供经验值或荣誉值的敌人还会立即重置死亡之握的冷却。', changes: [add('range', 10)] },
        {
          ...talent(356367, 130846, 126015, 102007, 'grip-deaths-echo', '死亡回响', dk,
            [record('SpellCategories', 'SpellID', 49576), byId('SpellCategory', 1428)]),
          condition: '每次施放仍然牵引一个可被强制位移的目标。', changes: [add('charges', 1)],
        },
      ],
    },
    48792: {
      metrics: {
        maxBonus: metric('随失血获得的额外减伤上限', 0, '%'),
        killRefund: metric('每次有效击杀返还的冷却', 0, '秒'),
      },
      rules: [
        {
          ...bloodyFortitude, condition: '实际增益随已损生命值变化，此处显示额外部分的上限。基础减伤为30%。',
          changes: [set('maxBonus', 20)],
        },
        {
          ...bloodyFortitude, trigger: onKill,
          condition: '只有符合条件的击杀才会缩短剩余冷却。持续攻击首领不会自动计入。',
          changes: [set('killRefund', 3)],
        },
      ],
    },
    119381: {
      metrics: {
        radius: metric('自身周围控制半径', 6, '码'),
        cooldown: metric('冷却时间', 60, '秒'),
      },
      rules: [
        {
          ...talent(264348, 129818, 124980, 101182, 'leg-tiger-tail', '猛虎扫尾', monks,
            [byId('SpellRadius', 29), effect(119381)]),
          changes: [add('radius', 4)],
        },
        {
          ...ancientArts, id: 'leg-ancient-arts-rank1', name: '止戈古训（1/2级）',
          choiceGroup: 'monk-ancient-arts-rank', changes: [add('cooldown', -5)],
        },
        {
          ...ancientArts, id: 'leg-ancient-arts-rank2', name: '止戈古训（2/2级）',
          choiceGroup: 'monk-ancient-arts-rank', changes: [add('cooldown', -10)],
        },
      ],
    },
    46968: {
      metrics: {
        range: metric('前方锥形距离', 10, '码'),
        cooldown: metric('本次施放冷却', 40, '秒'),
        stun: metric('昏迷时长', 2, '秒'),
        slow: metric('昏迷结束后减速', 0, '%'),
        slowDuration: metric('减速持续时间', 0, '秒'),
      },
      rules: [
        { ...rumblingEarth, changes: [add('range', 6)] },
        {
          ...rumblingEarth, trigger: '命中至少 3 个目标', condition: '需本次震荡波命中至少三个目标。',
          changes: [{ ...add('cooldown', -15), stackGroup: '震荡波本次冷却' }],
        },
        {
          ...talent(429639, 122398, 117386, 94789, 'shockwave-boneshaker', '碎骨', colossus,
            [...colossusSources, effect(458480), byId('SpellDuration', 27)]),
          kind: 'hero', tree: '巨神兵', choiceGroup: 'colossus-node-94789',
          addedTags: ['effect.slow'], condition: '昏迷结束后再施加减速，目标须可受相应控制效果影响。',
          changes: [add('stun', 1), set('slow', 40), set('slowDuration', 3)],
        },
        {
          ...talent(440992, 124758, 119858, 94789, 'shockwave-earthquaker', '地崩山摧', colossus, colossusSources),
          kind: 'hero', tree: '巨神兵', choiceGroup: 'colossus-node-94789',
          condition: '震荡波还会击飞可被强制位移的敌人。',
          changes: [{ ...add('cooldown', -5), stackGroup: '震荡波本次冷却' }],
        },
      ],
    },
    116844: {
      metrics: { cooldown: metric('冷却时间', 45, '秒') },
      rules: [{
        ...talent(450448, 129795, 124957, 101163, 'ring-peace-and-prosperity', '平和荣昌', monks,
          [record('SpellCooldowns', 'SpellID', 116844)]),
        changes: [add('cooldown', -5)],
      }],
    },
  });
})();
