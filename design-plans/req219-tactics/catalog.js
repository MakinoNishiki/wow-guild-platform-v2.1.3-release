(function () {
  const basic = '国服正式服 · 至暗之夜 S2';
  function spell(id, name, icon, group, cd, duration, specs, detail, cast) {
    return {
      id,
      name,
      icon,
      group,
      cd,
      duration,
      specs,
      detail,
      cast,
      ...profiles[id],
      version: basic,
      verified: '2026-11-29',
      source: 'https://www.wowhead.com/cn/spell=' + id,
    };
  }
  const atSpecs = (cls, ...names) => names.map((name) => cls + '·' + name);
  const druid = atSpecs('德鲁伊', '守护', '平衡', '野性', '恢复');
  const monk = atSpecs('武僧', '踏风', '酒仙', '织雾');
  const warrior = atSpecs('战士', '防护', '武器', '狂怒', '狂暴');
  const dk = atSpecs('死亡骑士', '鲜血', '冰霜', '邪恶');
  const mage = atSpecs('法师', '奥术', '火焰', '冰霜');
  const priest = atSpecs('牧师', '戒律', '神圣', '暗影');
  const dh = atSpecs('恶魔猎手', '浩劫', '复仇', '噬灭');
  const evoker = atSpecs('唤魔师', '湮灭', '恩护', '增辉');
  function profile(roles, tags, scope, cardinality, area, targetSide, target, conditions) {
    return { roles, tags, scope, cardinality, area, targetSide, target, conditions };
  }
  const profiles = {
    196718: profile(['减伤','生存'], ['概率规避'], '范围', 'many', true, '友方', '施法者周围8码黑暗内的友方', '团队中每次攻击有15%几率规避，无法保证挡下某一击。离开黑暗区域即失去保护。'),
    64843: profile(['治疗'], ['治疗','提高受到的治疗'], '团队', 'many', true, '友方', '40码内的小队和团队成员', '5秒引导分次抬血，超过5个目标时治疗量降低。引导期间施法者获得守护之魂。'),
    740: profile(['治疗'], ['治疗'], '团队', 'many', true, '友方', '40码内的所有盟友', '引导期间分次治疗；超过5名目标时治疗效果降低。引导时的吸收盾与击退免疫仅作用于施法者。'),
    774: profile(['治疗'], ['治疗'], '单体', 'one', false, '友方', '一名友方目标', '治疗分12秒生效，恢复德的当季套装可由回春术触发源生。'),
    48792: profile(['减伤','生存'], ['伤害减免','免疫昏迷'], '自身', 'one', false, '友方', '施法者本人', '持续期间免疫昏迷，可覆盖各伤害类型。'),
    31821: profile(['减伤','生存'], ['伤害减免','骑乘加速','免疫打断','免疫沉默'], '团队', 'many', true, '友方', '受施法者当前光环影响的队友', '虔诚光环提高减伤，十字军光环提高骑乘速度，专注光环给予打断和沉默免疫；一次只强化当前光环。'),
    102342: profile(['减伤','治疗'], ['伤害减免','治疗'], '单体', 'one', false, '友方', '一名友方目标', '保护期间，目标也能获得施法者已生效的回春术的部分治疗。'),
    33206: profile(['减伤'], ['伤害减免'], '单体', 'one', false, '友方', '一名友方目标', '施法者处于昏迷时仍可使用。'),
    6940: profile(['减伤'], ['伤害减免','伤害转移'], '单体', 'one', false, '友方', '一名小队或团队成员', '由施法者承受转移的伤害；该转移使施法者生命低于20%时提前结束。'),
    871: profile(['减伤','生存'], ['伤害减免'], '自身', 'one', false, '友方', '施法者本人', '仅保护战士自身。'),
    22812: profile(['减伤','生存'], ['伤害减免','防止施法延迟'], '自身', 'one', false, '友方', '施法者本人', '所有形态可用；昏迷、冰冻、瘫痪、恐惧或沉睡期间也可施放。'),
    62618: profile(['减伤'], ['伤害减免','防止施法延迟'], '范围', 'many', true, '友方', '指定位置屏障内的盟友', '留在屏障内才受保护，治疗或输出读条不因受击而延迟。'),
    98008: profile(['减伤'], ['伤害减免','生命值均衡'], '范围', 'many', true, '友方', '图腾10码内的小队或团队成员', '落下时立即均衡生命值，随后每秒再次均衡。'),
    115310: profile(['治疗','驱散'], ['治疗','驱散'], '团队', 'many', true, '友方', '40码内的小队或团队成员', '最多移除3个有害魔法效果及所有可驱散的中毒、疾病；超过5个目标时治疗量降低。'),
    51052: profile(['减伤'], ['伤害减免','魔法减伤'], '范围', 'many', true, '友方', '领域内的小队或团队成员', '只减免魔法伤害，需站在领域内。'),
    97462: profile(['生存'], ['提高生命上限'], '团队', 'many', true, '友方', '40码内的小队或团队成员', '限时提高当前和最大生命值，不提供伤害减免。'),
    29166: profile(['资源支援'], ['恢复法力'], '单体', 'one', false, '友方', '一名友方治疗者', '仅治疗者可接受激活，法力分8秒恢复。'),
    57994: profile(['打断'], ['打断','法术系封锁'], '单体', 'one', false, '敌方', '一名正在施放可打断法术的敌人', '须命中可打断读条；封锁被打断的法术系。'),
    2139: profile(['打断'], ['打断','法术系封锁'], '单体', 'one', false, '敌方', '一名正在施放可打断法术的敌人', '只封锁被打断的法术系。'),
    116844: profile(['控制'], ['击退'], '范围', 'many', true, '敌方', '进入指定圆环的敌人', '仅对可强制移动的目标生效；推出区域后可再次进入。'),
    119381: profile(['控制'], ['昏迷'], '范围', 'many', true, '敌方', '施法者6码内的敌人', '须在近身范围，目标可被昏迷。'),
    46968: profile(['控制','伤害输出'], ['昏迷','造成伤害'], '范围', 'many', true, '敌方', '前方10码锥形内的敌人', '朝向必须覆盖目标；昏迷免疫时无法提供控制。'),
    61336: profile(['减伤','生存'], ['伤害减免'], '自身', 'one', false, '友方', '施法者本人', '覆盖自身受到的各类伤害。'),
    22842: profile(['治疗','生存'], ['治疗'], '自身', 'one', false, '友方', '施法者本人', '需要熊形态和10点怒气，在3秒内恢复生命。'),
    49576: profile(['控制'], ['牵引'], '单体', 'one', false, '敌方', '一名敌人', '须可被强制移动；鲜血专精还会强制目标攻击施法者。'),
    115078: profile(['控制'], ['瘫痪'], '单体', 'one', false, '敌方', '一名可瘫痪的敌人', '一次只影响一个目标，伤害可能使其提前恢复。'),
    5782: profile(['控制'], ['恐惧'], '单体', 'one', false, '敌方', '一名可恐惧的敌人', '同一时间只影响一名，伤害可能解除恐惧。'),
    339: profile(['控制'], ['定身'], '单体', 'one', false, '敌方', '一名可定身的敌人', '伤害可能解除定身，定身期间敌人仍可攻击或施法。'),
    118: profile(['控制'], ['变形','瘫痪'], '单体', 'one', false, '敌方', '野兽、人型生物或小动物', '通常只影响一个目标，生命会快速恢复，受伤可能解除变形。'),
    187650: profile(['控制'], ['瘫痪'], '单体', 'one', false, '敌方', '首个靠近陷阱的敌人', '地面放置，生效只影响首个敌人，伤害可能破控。'),
    408: profile(['控制'], ['昏迷'], '单体', 'one', false, '敌方', '近战范围内的一名敌人', '需要近战武器、能量和连击点；持续时间随消耗的连击点变化。'),
    217832: profile(['控制'], ['瘫痪'], '单体', 'one', false, '敌方', '一个恶魔、野兽或人型生物', '同一时间只影响一个目标，伤害可能解除。'),
    179057: profile(['控制','伤害输出'], ['昏迷','造成伤害'], '范围', 'many', true, '敌方', '施法者周围的敌人', '目标须可被昏迷；技能还会造成混乱伤害。'),
    1234195: profile(['控制','伤害输出'], ['昏迷','造成伤害'], '范围', 'many', true, '敌方', '施法目标及其附近的敌人', '噬灭专精的虚空版本从目标位置生效；技能同时造成宇宙伤害。'),
    358385: profile(['控制'], ['定身'], '范围', 'many', true, '敌方', '目标区域内被山岩命中的敌人', '10至40码施放，受伤可能取消目标的定身。'),
    8122: profile(['控制'], ['恐惧'], '范围', 'many', true, '敌方', '施法者8码内的敌人', '受影响的目标逃跑，伤害可能解除控制。'),
    45524: profile(['控制'], ['减速'], '单体', 'one', false, '敌方', '一名敌人', '消耗1个符文；只降低移动速度，不限制施法。'),
    15487: profile(['控制','打断'], ['沉默','打断','法术系封锁'], '单体', 'one', false, '敌方', '一名敌人', '对非玩家敌人还能打断正在施放的法术并封锁同系4秒；沉默受目标免疫影响。'),
  };
  function interrupt(id,name,cd,lock,specs,cast) {
    return {...spell(id,name,'interrupt','打断',cd,lock,specs,
      '打断当前施法，并封锁同系法术'+lock+'秒。',cast),
      ...profile(['打断'],['打断','法术系封锁'],'单体','one',false,'敌方','正在施放可打断法术的一名敌人',
        cast.range ? '需要远程武器，距离不超过'+cast.range+'码。' : '需要进入近战范围。'),
      verified:'2026-11-30'};
  }
  const spells = [
    {...spell(196718,'黑暗','shadow','区域概率规避',300,8,dh,
      '在自身周围制造持续8秒的黑暗。团队中，8码内盟友受到攻击时有15%几率避开伤害。',{method:'瞬发',talent:true}),verified:'2026-11-30'},
    {...spell(64843,'神圣赞美诗','holy','团队治疗',180,5,atSpecs('牧师','神圣'),
      '引导5秒，治疗40码内的队友。每次治疗使目标受到的治疗提高4%，持续15秒，可叠加。',{method:'引导 5 秒',talent:true,range:40,mana:4.4}),verified:'2026-11-30'},
    interrupt(147362,'反制射击',24,5,atSpecs('猎人','野兽控制','射击'),{method:'瞬发',talent:true,range:40}),
    interrupt(6552,'拳击',15,5,warrior,{method:'瞬发',learnedLevel:7}),
    interrupt(1766,'脚踢',15,6,atSpecs('盗贼','刺杀','狂徒','敏锐'),{method:'瞬发',learnedLevel:6}),
    interrupt(116705,'切喉手',15,5,atSpecs('武僧','酒仙','踏风'),{method:'瞬发',talent:true}),
    spell(774, '回春术', 'nature', '持续治疗', 0, 12, druid,
      '为一名友方目标施加持续12秒的治疗。', { method: '瞬发', range: 40, mana: 5, talent: true }),
    spell(48792, '冰封之韧', 'shield', '个人减伤', 120, 8, dk,
      '使自己受到的所有伤害降低30%，并免疫昏迷，持续8秒。', { method: '瞬发', talent: true }),
    spell(
      31821,
      '光环掌握',
      'holy',
      '团队光环',
      180,
      8,
      ['圣骑士·神圣'],
      '强化当前光环。选择虔诚光环时，范围内队友的伤害减免提高至 12%。',
      { method: '瞬发', talent: true },
    ),
    spell(
      102342,
      '铁木树皮',
      'shield',
      '外部减伤',
      90,
      12,
      ['德鲁伊·恢复'],
      '使友方目标受到的伤害降低 20%。',
      { method: '瞬发', talent: true, range: 40 },
    ),
    spell(
      33206,
      '痛苦压制',
      'shield',
      '外部减伤',
      180,
      8,
      ['牧师·戒律'],
      '使一名友方目标受到的伤害降低 40%，昏迷时仍可施放。',
      { method: '瞬发', talent: true, mana: 1.6, range: 40 },
    ),
    spell(
      6940,
      '牺牲祝福',
      'shield',
      '外部减伤',
      120,
      12,
      ['圣骑士·神圣', '圣骑士·防护', '圣骑士·惩戒'],
      '使队友受到的伤害降低 30%，减免的伤害转由施法者承担。转移伤害使施法者生命值低于 20% 时提前结束。',
      { method: '瞬发', talent: true, mana: 1.4, range: 40 },
    ),
    spell(
      871,
      '盾墙',
      'physical',
      '个人减伤',
      180,
      8,
      ['战士·防护'],
      '保护施法者自身，受到的伤害降低 40%。',
      { method: '瞬发', talent: true },
    ),
    spell(
      22812,
      '树皮术',
      'nature',
      '个人减伤',
      60,
      8,
      ['德鲁伊·守护', '德鲁伊·恢复', '德鲁伊·野性', '德鲁伊·平衡'],
      '自身减伤 20%，可以在多种受控状态下施放。',
      { method: '瞬发' },
    ),
    spell(
      62618,
      '真言术：障',
      'holy',
      '区域减伤',
      180,
      10,
      ['牧师·戒律'],
      '在指定位置形成屏障，区域内盟友受到的伤害降低 20%。',
      { method: '瞬发', talent: true, mana: 4, range: 40 },
    ),
    spell(
      98008,
      '灵魂链接图腾',
      'nature',
      '区域减伤',
      180,
      6,
      ['萨满·恢复'],
      '图腾周围 10 码内盟友减伤 10%，并按周期重新平衡生命值。',
      { method: '瞬发', talent: true, mana: 2.2, range: 40 },
    ),
    { ...spell(740, '宁静', 'nature', '团队治疗', 180, 6, atSpecs('德鲁伊', '恢复'),
      '引导6秒，持续治疗40码内的盟友。超过5名目标时治疗效果降低；需要预留完整引导时间。', { method: '引导 6 秒', talent: true }),
      source:'https://wago.tools/db2/Spell?build=12.1.7.71087&locale=zhCN&filter%5BID%5D=740',
      evidence:['SpellCooldowns?filter%5BSpellID%5D=740','SpellDuration?filter%5BID%5D=32','SpellRadius?filter%5BID%5D=23']
        .map(path=>'https://wago.tools/db2/'+path+'&build=12.1.7.71087&locale=zhCN') },
    spell(115310, '还魂术', 'holy', '团队治疗', 180, 0, atSpecs('武僧', '织雾'),
      '为40码内全团恢复生命，并清除可移除的中毒、疾病及最多3个有害魔法效果。', { method: '瞬发', talent: true }),
    spell(51052, '反魔法领域', 'arcane', '区域魔法减伤', 240, 6, dk,
      '在目标位置放置领域，使留在其中的队友受到的魔法伤害降低15%，持续6秒。', { method: '瞬发', talent: true, range: 30 }),
    spell(97462, '集结呐喊', 'physical', '团队生命上限', 180, 10, warrior,
      '使40码内队友的当前生命值与最大生命值提高10%，持续10秒。', { method: '瞬发', talent: true }),
    spell(29166, '激活', 'nature', '法力支援', 180, 8, druid,
      '指定一名友方治疗者，在8秒内为其恢复20%最大法力值。', { method: '瞬发', talent: true, range: 40 }),
    spell(57994, '风剪', 'nature', '打断', 12, 4, atSpecs('萨满', '元素', '增强', '恢复'),
      '打断目标施法并封锁该系法术4秒。基础冷却12秒，恢复专精为30秒。', { method: '瞬发', talent: true, range: 30 }),
    spell(2139, '法术反制', 'arcane', '打断', 25, 7, atSpecs('法师', '奥术', '火焰', '冰霜'),
      '打断目标施法并封锁该系法术7秒。基础冷却25秒，已确认的天赋修正可在名单中填写。', { method: '瞬发', range: 40 }),
    spell(116844, '平心之环', 'nature', '群体驱离', 45, 5, monk,
      '在目标位置放置持续5秒的环，将能被强制移动的敌人推出区域。', { method: '瞬发', range: 40, talent: true }),
    spell(119381, '扫堂腿', 'physical', '群体昏迷', 60, 3, monk,
      '使自身6码内可被控制的敌人昏迷3秒。', { method: '瞬发' }),
    spell(46968, '震荡波', 'physical', '群体昏迷', 40, 2, warrior,
      '使前方锥形10码内可被控制的敌人昏迷2秒。', { method: '瞬发', talent: true }),
    spell(61336, '生存本能', 'shield', '个人减伤', 180, 6, atSpecs('德鲁伊', '守护', '野性'),
      '使自身受到的所有伤害降低50%，持续6秒。', { method: '瞬发', talent: true }),
    spell(22842, '狂暴回复', 'nature', '个人治疗', 36, 3, druid,
      '需要熊形态，消耗10点怒气，在3秒内为自己恢复24%生命值。', { method: '瞬发', talent: true }),
    spell(49576, '死亡之握', 'shadow', '单体牵引', 25, 0, dk,
      '将30码内可被牵引的一名敌人拉到身边。', { method: '瞬发', range: 30 }),
    spell(115078, '分筋错骨', 'physical', '单体瘫痪', 45, 60, monk,
      '令一名敌人暂时失去行动能力，最多持续1分钟。', { method: '瞬发', range: 20, talent: true }),
    spell(5782, '恐惧', 'shadow', '单体恐惧', 0, 20, atSpecs('术士','痛苦','恶魔学识','毁灭'),
      '令一名可恐惧的敌人失去控制，最多持续20秒。', { method: '1.7秒施法', range: 30 }),
    spell(339, '纠缠根须', 'nature', '单体定身', 0, 30, druid,
      '将一名敌人定在原地，最多持续30秒。', { method: '1.7秒施法', range: 35 }),
    spell(118, '变形术', 'arcane', '单体变形', 0, 60, mage,
      '将符合生物类型的敌人变成绵羊，使其无法攻击或施法，最多持续1分钟。', { method: '1.7秒施法', range: 30 }),
    spell(187650, '冰冻陷阱', 'frost', '单体瘫痪', 30, 60, atSpecs('猎人','射击','野兽控制','生存'),
      '在地上放置一个可存在1分钟的陷阱，使首个触发者瘫痪，最多持续1分钟。', { method:'瞬发', range:40 }),
    spell(408, '肾击', 'physical', '单体昏迷', 30, 8, atSpecs('盗贼','刺杀','狂徒','敏锐'),
      '消耗连击点的终结技，使单个目标昏迷4至8秒，8秒为上限。', { method:'瞬发' }),
    spell(217832, '禁锢', 'arcane', '单体瘫痪', 45, 60, dh,
      '禁锢一名符合生物类型的敌人，使其瘫痪最多1分钟。', { method:'瞬发', range:20, talent:true }),
    spell(179057, '混乱新星', 'physical', '群体昏迷', 45, 3, atSpecs('恶魔猎手','浩劫','复仇'),
      '对自身附近敌人造成混乱伤害并使其昏迷3秒。', { method:'瞬发', talent:true }),
    spell(1234195, '虚空新星', 'shadow', '群体昏迷', 45, 2, atSpecs('恶魔猎手','噬灭'),
      '对目标及其附近敌人造成宇宙伤害并使其昏迷2秒。', { method:'瞬发', range:30, talent:true }),
    spell(358385, '山崩', 'nature', '群体定身', 90, 15, evoker,
      '在指定位置召唤岩石，使受影响的敌人定身最多15秒。', { method:'瞬发', range:40, talent:true }),
    spell(8122, '心灵尖啸', 'shadow', '群体恐惧', 40, 8, priest,
      '使8码内可被恐惧的敌人逃跑，最多持续8秒。', { method:'瞬发', talent:true }),
    spell(45524, '寒冰锁链', 'frost', '单体减速', 0, 8, dk,
      '使目标的移动速度降低70%，持续8秒。', { method:'瞬发', range:30 }),
    spell(15487, '沉默', 'shadow', '打断', 30, 5, atSpecs('牧师','暗影'),
      '沉默目标5秒；对非玩家敌人施放时打断其当前施法并封锁同一法系4秒。', { method:'瞬发', range:40 }),
  ];
  function baseCd(spell, spec) {
    return spell.id === 57994 && spec === '萨满·恢复' ? 30 : spell.cd;
  }
  const alwaysKnown = (spell,spec) => !!spell.cast?.learnedLevel && spell.specs.includes(spec);
  // Journal sections and log events may have different IDs for the same mechanic.
  const flags = {
    tank: { name: '坦克预警', icon: 'tank-alert', detail: '坦克需要留意的机制。具体处理看该技能的击退、站位或承伤条件。' },
    damage: { name: '伤害输出预警', icon: 'damage-dealer', detail: '输出职责需要关注的机制。根据条目判断攻击目标、转火时机或共享伤害规则。' },
    healer: { name: '治疗预警', icon: 'healer', detail: '治疗者需要关注的伤害或效果。查看受击对象和伤害频率，安排治疗。' },
    interrupt: { name: '可打断技能', icon: 'interrupt', detail: '读条可以打断。看到这个标记时，确认施法者和技能名。' },
    deadly: { name: '灭团技', icon: 'deadly', detail: '手册标出的高危技能。失败后由谁受伤、是否波及全团，以这条机制为准。' },
    important: { name: '重要', icon: 'important', detail: '手册特别强调此机制。展开技能查看触发条件和应对距离。' },
    mythic: { name: '史诗难度', icon: 'mythic', detail: '此手册分支适用于史诗难度。' },
  };
  // JournalEncounterSection.IconFlags, retail 12.1.7.71087. UI display order is independent of bit order.
  const flagBits = { tank: 1, damage: 2, healer: 4, interrupt: 64, important: 32, deadly: 16, mythic: 4096 };
  function section(sectionId, id, name, iconFlags, facts, children = [], iconId = id) {
    const markers = Object.keys(flagBits).filter((key) => (iconFlags & flagBits[key]) !== 0);
    return { sectionId, id, name, markers, facts, children, image: 'art/' + iconId + '.jpg',
      source: 'https://www.wowhead.com/cn/spell=' + id + '?dd=16' };
  }
  const journal = [
    section(37177, 1287265, '幽魂盘卷', 0, [
      ['方位', '第一阶段由血腥响尾发动，两个冲击点在面向响尾的左右两侧，先后结算。'],
      ['冲击', '对全团造成 733,398 点自然伤害。'],
      ['分摊', '按冲击点 10 码内的人数降低全团所受伤害。'],
      ['史诗效果', '参与分摊后获得「灵魂绞杀者」，5 秒内无法再次帮助分摊。'],
    ], [1300685]),
    section(37178, 1300685, '灵魂绞杀者', 0, [
      ['分摊限制', '持续 5 秒。带有此效果的玩家无法减免下一次幽魂盘卷的伤害。'],
    ]),
    section(36175, 1296301, '恶臭痛击', 0, [
      ['施法', '4 秒。乌拉特克以尾巴横扫地面。'],
      ['35 码内', '受到 750,506 点自然伤害并被击退。'],
      ['35 码外', '先受到 625,055 点自然伤害，再每 2 秒受到 200,018 点，持续 10 秒。'],
    ]),
    section(36336, 1298367, '蛇母之怒', 1, [
      ['目标', '施法 5 秒，击退并标记当前目标。'],
      ['攻击范围内', '每 0.3 秒受到 791,743 点自然伤害，持续 3 秒。每次撕咬施加岩石剧毒并留下步履维艰。'],
      ['超出范围', '乌拉特克对全团施加上述效果。'],
    ]),
    section(36551, 1295905, '毒蛇之咬', 4096, [
      ['点名', '施法 5 秒。数名玩家先受到 416,703 点自然伤害，再每秒受到 100,009 点，持续 15 秒。'],
      ['接毒', '7 码内的队友可吸取毒液，接手者获得易爆清除。'],
      ['到期', '毒液未移除时，点名者变为钙化尸骸。'],
    ], [1318329, 1306086]),
    section(36592, 1318329, '钙化尸骸', 16, [
      ['触发', '毒蛇之咬到期时，点名者钙化并昏迷。'],
      ['持续伤害', '钙化者每秒受到 1,000,088 点自然伤害，可穿透免疫。'],
      ['团队伤害', '尸骸向周围散发毒素，每秒对玩家造成 1,250,110 点自然伤害。'],
    ], [], 1306119), // Both difficulty variants use the same game icon.
    section(36593, 1306086, '易爆清除', 4096, [
      ['接毒后', '5 秒后在排毒位置喷发。附近玩家受到 626,796 点自然伤害，随后每秒受到 100,009 点，持续 18 秒，可叠加。'],
      ['史诗效果', '到期时从接毒者位置涌出腐蚀浪潮。易爆清除还会使受到的致命剧毒伤害提高 200%。'],
    ]),
    section(37226, 1310764, '险恶回音', 64, [
      ['施法者', '疫鳞尖啸者，读条 2.5 秒。'],
      ['读完', '玩家受到 291,692 点自然伤害并昏迷 6 秒，期间每秒额外受到 100,009 点自然伤害。'],
    ]),
    section(36341, 1292403, '腐蚀浪潮', 16, [
      ['路径', '毒浪命中造成 625,055 点自然伤害，随后每秒受到 58,338 点，持续 10 秒，可叠加。'],
      ['碰到卵', '浪潮会使接触到的乌拉特克的卵立即孵化。'],
    ]),
    section(36352, 1290779, '恶意', 80, [
      ['施法者', '厄鳞守卫，读条 1.5 秒。'],
      ['读完', '接下来 6 秒内，每秒对全团造成 500,309 点自然伤害。'],
    ]),
    section(36324, 1286834, '死疽蒸汽', 4, [
      ['范围', '蒸汽充满房间，全团每秒受到 54,171 点自然伤害。'],
      ['叠加', '该效果可叠加，治疗者需留意层数。'],
    ]),
    section(36413, 1302505, '乌拉特克之羁绊', 2, [
      ['共享伤害', '乌拉特克的全部形态共享受到的伤害。'],
    ]),
    section(36375, 1301510, '盘绕猎物', 48, [
      ['拉近', '乌拉特克摧毁一部分平台，将玩家拉近。'],
      ['13 码内', '受到 2,498,937 点自然伤害并被击退。'],
      ['13 码外', '受到 437,538 点自然伤害。'],
    ]),
  ];
  const byId = new Map(journal.map((s) => [s.id, s]));
  const byEvent = (id) => byId.get(id === 1299010 ? 1287265 : id);
  // ParentSectionID chains in zhCN JournalEncounterSection (2895, build 12.1.7.71087).
  // One spell can recur in multiple stages. A child effect belongs to its own stage entries.
  const stages = [
    { key: 'p1', sectionId: 35561, label: '第一阶段', name: '蛇母之怒', spells: [1298367, 1292403, 1287265, 1300685, 1296301, 1286834, 1302505] },
    { key: 'p2', sectionId: 36171, label: '第二阶段', name: '厄鳞之嗣', spells: [1290779, 1286834, 1302505] },
    { key: 'interlude', sectionId: 36320, label: '转阶段', name: '碎裂', spells: [1287265, 1300685, 1286834] },
    { key: 'p3', sectionId: 36323, label: '第三阶段', name: '乌拉特克的飞升', spells: [1295905, 1318329, 1306086, 1310764, 1298367, 1292403, 1301510, 1286834, 1302505] },
  ];
  const publicSpecs = [
    '死亡骑士·鲜血',
    '德鲁伊·守护',
    '萨满·恢复',
    '圣骑士·神圣',
    '唤魔师·恩护',
    '牧师·神圣',
    '牧师·暗影',
    '德鲁伊·平衡',
    '术士·恶魔学识',
    '法师·奥术',
    '法师·奥术',
    '萨满·增强',
    '猎人·射击',
    '术士·恶魔学识',
    '武僧·踏风',
    '战士·武器',
    '猎人·射击',
    '盗贼·刺杀',
    '死亡骑士·冰霜',
    '盗贼·刺杀',
  ];
  const trainingSpecs = [...publicSpecs];
  trainingSpecs.splice(2, 4, '德鲁伊·恢复', '牧师·戒律', '圣骑士·神圣', '萨满·恢复');
  trainingSpecs[10] = '武僧·织雾';
  const names = [
    '城壁',
    '苍原',
    '青枝',
    '白砾',
    '辉誓',
    '潮汐',
    '夜语',
    '远星',
    '灰羽',
    '织光',
    '星河',
    '惊雷',
    '飞隼',
    '墨影',
    '云行',
    '山脊',
    '林弦',
    '薄刃',
    '霜叶',
    '烟岚',
  ];
  function roster(live) {
    return (live ? publicSpecs : trainingSpecs).map((spec, i) => ({
      name: live ? '角色' + String(i + 1).padStart(2, '0') : names[i],
      spec,
      load: live
        ? []
        : spells
            .filter((s) => s.specs.includes(spec))
            .map((s) => ({ id: s.id, cd: baseCd(s, spec), charges: 1, ...(s.id === 31821 ? { devotion: true } : {}) })),
    }));
  }
  const report = 'https://cn.warcraftlogs.com/reports/YNn3RvaJHy2Fz9fC';
  // Start/end are the impacts the assignment must span. Formation is the raid leader's assumption.
  function impact(name, spellId, start, end, formation) {
    return { name, spellId, start, end, formation };
  }
  const presets = {
    practice: {
      name: '演示示例',
      note: '示例阵容 · 3 个保护窗口，时间由团长设定',
      times: [40000, 100000, 160000],
      raidWindows: [
        impact('幽魂盘卷', 1299010, 45000, 49000, 'stack'),
        impact('幽魂盘卷', 1299010, 105000, 109000, 'stack'),
        impact('恶臭痛击', 1296301, 150000, 150000, 'spread'),
      ],
      live: false,
    },
    pull5: {
      name: '第 5 把 · WCL 实录',
      note: '公开日志 · 2 分 06 秒止，角色匿名，天赋待确认',
      times: [27006, 97012],
      raidWindows: [
        impact('幽魂盘卷 · 连续两击', 1299010, 40302, 43937, 'stack'),
        impact('恶臭痛击 · 首击', 1296301, 49042, 49042, 'spread'),
        impact('恶臭痛击 · 首击', 1296301, 106001, 106001, 'stack'),
      ],
      live: true,
      url: report + '?fight=5',
    },
    pull4: {
      name: '第 4 把 · WCL 实录',
      note: '公开日志 · 1 分 04 秒止，角色匿名，天赋待确认',
      times: [27006],
      raidWindows: [
        impact('幽魂盘卷 · 连续两击', 1299010, 40356, 43593, 'stack'),
        impact('恶臭痛击 · 首击', 1296301, 49019, 49019, 'spread'),
      ],
      live: true,
      url: report + '?fight=4',
    },
  };
  window.TacticsData = { spells, baseCd, alwaysKnown, stages, roster, presets, journal, flags, byId, byEvent };
})();
