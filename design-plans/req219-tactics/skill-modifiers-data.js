(() => {
  'use strict';
  // zhCN client records are pinned to the same build as the encounter journal.
  const build = '12.1.7.71087';
  const record = (table, field, id) =>
    'https://wago.tools/db2/' + table + '?build=' + build + '&locale=zhCN&filter%5B' + field + '%5D=' + id;
  const source = (id) => record('Spell', 'ID', id);
  const effects = (id) => record('SpellEffect', 'SpellID', id);
  const allDruids = ['德鲁伊·平衡', '德鲁伊·野性', '德鲁伊·守护', '德鲁伊·恢复'];
  const survivalSpecs = ['德鲁伊·野性', '德鲁伊·守护'];
  const restoration = ['德鲁伊·恢复'];
  const oakskin = {
    id: 'bark-oakskin', kind: 'talent', name: '橡木树皮', specs: allDruids,
    source: source(449191), evidence: [effects(449191)],
    changes: [{ metric: 'mitigation', op: 'add', value: 10 }],
  };
  const setName = '神秘梦境守望者的树皮';
  const season = '至暗之夜 S2';
  const twoPiece = {
    kind: 'set', name: setName, setName, specs: restoration, pieces: 2, season,
    source: source(1296609),
    evidence: [record('ItemSetSpell', 'ID', 7684), effects(1296609), effects(1302255), record('SpellDuration', 'ID', 31)],
  };
  window.TacticsModifiersData = {
    22812: {
      metrics: {
        mitigation: { label: '自身减伤', base: 20, unit: '%' },
        duration: { label: '持续时间', base: 8, unit: '秒' },
        moveSpeed: { label: '额外移动速度', base: 0, unit: '%' },
        healTargets: { label: '每秒治疗目标上限', base: 0, unit: '人' },
      },
      rules: [
        oakskin,
        {
          id: 'bark-improved', kind: 'talent', name: '强化树皮术', specs: allDruids,
          source: source(327993), evidence: [effects(327993)],
          changes: [{ metric: 'duration', op: 'add', value: 4 }],
        },
        {
          id: 'bark-flower-walk', kind: 'hero', name: '万华疾行', tree: '荒野追猎者', specs: ['德鲁伊·野性', '德鲁伊·恢复'],
          condition: '仅在树皮术生效期间提高移速，并每秒治疗附近最多3名受伤盟友。',
          source: source(439901), evidence: [effects(439901), effects(439902), record('TraitSubTree', 'ID', 22)],
          changes: [{ metric: 'moveSpeed', op: 'add', value: 10 }, { metric: 'healTargets', op: 'set', value: 3 }],
        },
      ],
    },
    61336: {
      metrics: { mitigation: { label: '自身减伤', base: 50, unit: '%' } },
      rules: [{ ...oakskin, specs: survivalSpecs }],
    },
    102342: {
      metrics: { cooldown: { label: '冷却时间', base: 90, unit: '秒' } },
      rules: [{
        id: 'ironbark-improved', kind: 'talent', name: '强化铁木树皮', specs: restoration,
        source: source(382552), evidence: [effects(382552)],
        changes: [{ metric: 'cooldown', op: 'add', value: -20 }],
      }],
    },
    6940: {
      metrics: { cooldown: { label: '冷却时间', base: 120, unit: '秒' } },
      rules: [{
        id: 'sacrifice-of-the-just', kind: 'talent', name: '正义牺牲', specs: ['圣骑士·防护', '圣骑士·惩戒'],
        condition: '团队副本的PvE数值。神圣专精的额外调整待核。',
        source: source(384820), evidence: [effects(384820), record('TraitDefinition', 'ID', 107600)],
        changes: [{ metric: 'cooldown', op: 'add', value: -60 }],
      }],
    },
    774: {
      metrics: {
        procChance: { label: '回春术触发源生的几率', base: 0, unit: '%' },
        hotBonus: { label: '单次源生的持续治疗加成', base: 0, unit: '%' },
        procDuration: { label: '单次源生持续时间', base: 0, unit: '秒' },
      },
      rules: [
        {
          ...twoPiece, id: 'rejuv-s2-2pc', condition: '装备2件后，回春术有几率触发源生。',
          changes: [{ metric: 'procChance', op: 'set', value: 15 }],
        },
        {
          ...twoPiece, id: 'rejuv-s2-2pc-active', trigger: '源生已触发',
          condition: '按已触发的一次源生计算。多次触发可重叠；每次触发分别计时。',
          changes: [{ metric: 'hotBonus', op: 'add', value: 15 }, { metric: 'procDuration', op: 'add', value: 8, stackGroup: '源生持续时间' }],
        },
        {
          id: 'rejuv-s2-4pc-active', kind: 'set', name: setName, setName, specs: restoration, pieces: 4, season,
          trigger: '源生已触发', condition: '4件包含2件效果；源生触发后，每次持续时间再延长8秒。',
          source: source(1296610), evidence: [record('ItemSetSpell', 'ID', 7683), effects(1296610)],
          changes: [{ metric: 'procDuration', op: 'add', value: 8, stackGroup: '源生持续时间' }],
        },
      ],
    },
  };
})();
