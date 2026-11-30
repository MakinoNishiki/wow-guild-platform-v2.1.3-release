/* 战术规划器、专精技能库共用同一份词表。ID 用于查询，中文名用于展示。 */
(() => {
  'use strict';
  const groups = [
    ['role', '战术用途', [
      ['control','控制','限制目标行动或改变其位置。'], ['interrupt','打断','用于中止正在施放的技能。'],
      ['reduce','减伤','在伤害结算时提供保护。'], ['heal','治疗','恢复损失的生命值。'],
      ['support','资源支援','补充队友的战斗资源。'], ['survival','生存','改善承伤或存活条件。'],
      ['dispel','驱散','移除符合条件的效果。'], ['damage','伤害输出','技能本身造成伤害。'],
    ]],
    ['count', '影响人数', [
      ['one','单目标','一次生效影响一个单位，包括施法者自身。'], ['many','多目标','一次施放可以影响多个单位。'],
    ]],
    ['target', '作用对象', [
      ['self','自身','效果作用于施法者。'], ['ally','友方','可对友方单位生效，部分技能限定治疗专精。'],
      ['enemy','敌方','作用于当时可攻击的目标，包括可攻击的中立单位。打断还要求目标正在施放可打断的技能。'],
    ]],
    ['shape', '作用范围', [
      ['area','范围','由场地位置、半径、环或锥形判定命中对象。施法距离单独记录。'],
    ]],
    ['effect', '具体效果', [
      ['stun','昏迷','在效果持续期间限制目标行动。'], ['incapacitate','瘫痪','使目标暂时失去行动能力，受伤是否解除见具体法术。'],
      ['fear','恐惧','使目标受恐惧控制，移动及解除条件依技能而定。'], ['root','定身','限制移动，目标仍可能施法或攻击。'],
      ['polymorph','变形','改变目标形态并施加相应限制，须核对目标类型。'], ['pull','牵引','将可被移动的目标拉向指定位置或施法者。'],
      ['knockback','击退','将可被移动的目标推离原位。'], ['slow','减速','降低移动速度。'],
      ['silence','沉默','限制目标施放受沉默影响的法术。'], ['interrupt','打断','中止当前可打断的施法。'],
      ['schoolLock','法术系封锁','打断后在规定时间内封锁相应法术系。'], ['healing','治疗','回复生命值；可为即时治疗或持续治疗。'],
      ['mitigation','伤害减免','降低受到的伤害，适用伤害系别按技能核对。'], ['magicReduction','魔法减伤','降低魔法伤害。'],
      ['avoidance','概率规避','在指定范围内，每次受击有一定几率免除伤害。'], ['healingTaken','提高受到的治疗','提高目标在持续时间内获得的治疗量。'],
      ['transfer','伤害转移','由其他单位承担部分伤害。'], ['maxHealth','提高生命上限','暂时增加可承受的生命值。'],
      ['redistribute','生命值均衡','按技能规则调整多名单位的生命值比例。'], ['mana','恢复法力','为符合条件的目标回复法力。'],
      ['dispel','驱散','移除技能明示的可驱散效果。'], ['stunImmunity','免疫昏迷','在满足条件时免疫昏迷。'],
      ['damage','造成伤害','对命中目标造成伤害。'], ['kickImmunity','免疫打断','满足所述条件时免疫打断。'],
      ['silenceImmunity','免疫沉默','满足所述条件时免疫沉默。'], ['mountSpeed','骑乘加速','在对应光环生效时提高骑乘速度。'],
      ['pushbackProtection','防止施法延迟','防止受击推迟施法进度。'],
    ]],
  ].map(([id, name, entries]) => ({ id, name, entries: entries.map(([key, label, definition]) => ({
    id: id + '.' + key, group: id, label, definition,
  })) }));
  const byId = new Map(groups.flatMap((g) => g.entries.map((t) => [t.id, t])));
  const byLabel = new Map([...byId.values()].map((t) => [t.group + '/' + t.label, t.id]));
  // These limits describe the selected effect. Dispel, movement and an entire
  // spell's cast target cannot be inferred from their broad tactical role.
  const targetLimits = new Map();
  function restrict(tags, targets) {
    for (const tag of tags) targetLimits.set(tag, targets);
  }
  restrict(['role.interrupt','effect.interrupt','effect.schoolLock','effect.silence',
    'effect.fear','effect.polymorph','effect.stun','effect.incapacitate'], ['target.enemy']);
  restrict(['role.heal','effect.healing','role.reduce','effect.mitigation','effect.magicReduction',
    'effect.avoidance','effect.maxHealth','effect.healingTaken'], ['target.self','target.ally']);
  restrict(['role.support'], ['target.ally']);
  function targetChoices(selected) {
    const rules = [...selected].map(id => targetLimits.get(id)).filter(Boolean);
    // A hybrid spell can protect allies and interrupt an enemy. Both sides
    // remain available when the user explicitly asks for both effects.
    return rules.length ? new Set(rules.flat()) : null;
  }
  const cache = new WeakMap();
  function ids(spell) {
    if (cache.has(spell)) return cache.get(spell);
    const keys = new Set();
    for (const [group, names] of [['role', spell.roles || []], ['effect', spell.tags || []]]) {
      for (const name of names) {
        const id = byLabel.get(group + '/' + name);
        if (id) keys.add(id);
      }
    }
    if (['one','many'].includes(spell.cardinality)) keys.add('count.' + spell.cardinality);
    if (spell.area === true) keys.add('shape.area');
    const sides = spell.targetSides || [spell.scope === '自身' ? '自身' : spell.targetSide];
    for (const name of sides) {
      const side = { '自身':'self', '友方':'ally', '敌方':'enemy' }[name];
      if (side) keys.add('target.' + side);
    }
    cache.set(spell, keys);
    return keys;
  }
  window.TacticsTags = { groups, byId, ids, targetChoices, has: (spell, id) => ids(spell).has(id) };
})();
