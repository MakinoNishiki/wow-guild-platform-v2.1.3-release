// 专精向量按六个等权观察标定。旅程使用每次选择的平均倾向换算到同一尺度。
// 基准描述本故事中各手记的行为侧重；不使用专精的八维玩法图作答题权重。
const SPEC_VECTORS = {
  // 坦克
  warrior_protection: [6, 5, -1.5, 3, 0],
  paladin_protection: [8, 8.5, -1.5, 0, -3.5],
  deathknight_blood: [4.5, 3, -2.5, 0, 4],
  monk_brewmaster: [4.5, 5, -4.5, -2.5, 0],
  druid_guardian: [3, 9, -6, 1, -4],
  demonhunter_vengeance: [9, 3, 1.5, -1.5, 1],
  // 治疗
  paladin_holy: [2, 7, 0, 0, -3.5],
  priest_holy: [-0.5, 5.5, 1, -3, -4.5],
  priest_discipline: [-0.5, 6.5, -5, 7, -0.5],
  druid_restoration: [-3.5, 9.5, -7.5, 5, -4.5],
  shaman_restoration: [-2.5, 8, -4.5, -1.5, -5.5],
  monk_mistweaver: [4, 9, -4, -4, -5],
  evoker_preservation: [1, 4.5, 0.5, 5.5, -2],
  // 近战输出
  warrior_arms: [5, 0.5, 5, 1, 0],
  warrior_fury: [6.5, 1, -1.5, -5.5, 1],
  paladin_retribution: [5, 4, 3.5, 0, -3],
  deathknight_frost: [6, 0, 1.5, 1.5, 3.5],
  deathknight_unholy: [1.5, 2, -3.5, 4, 3],
  rogue_assassination: [1, -1.5, -3, 2, 6],
  rogue_outlaw: [4, -2, -0.5, -4, 4.5],
  rogue_subtlety: [1, -1, 3, 3.5, 3.5],
  monk_windwalker: [6.5, 5, 1, -5, -3],
  druid_feral: [1, 2, -3, -5, -1.5],
  hunter_survival: [3, 7, -4, 5, -2.5],
  shaman_enhancement: [3, 1, 4.5, -5.5, -2],
  demonhunter_havoc: [5.5, -2.5, 4.5, -4, 2.5],
  // 远程输出（增辉按远程支援）
  hunter_marksmanship: [-6, 0.5, 1.5, 3.5, -2],
  hunter_beastmastery: [-1.5, 5.5, -6.5, -0.5, -1],
  mage_arcane: [-3.5, 0, 1.5, 7, 1.5],
  mage_fire: [-0.5, -3, 6.5, -2.5, 0.5],
  mage_frost: [-5.5, 3, -3.5, 8.5, -0.5],
  warlock_affliction: [-4.5, -0.5, -3.5, 4, 4.5],
  warlock_demonology: [-3.5, 3.5, -6, 4, 2],
  warlock_destruction: [-4.5, -3.5, 2, 2, 3],
  priest_shadow: [-1.5, 1, -4.5, -2, 3.5],
  druid_balance: [-6, 4.5, -4, 3, -3],
  shaman_elemental: [-4, 1, 1, -2.5, -3],
  evoker_devastation: [-1.5, 0, 4.5, 1, -2],
  evoker_augmentation: [-2, 6, -1, 3, -2.5],
  demonhunter_devourer: [-0.5, -4.5, 1.5, -1.5, 5]
};

const tankPages = new Set(['warrior_protection','paladin_protection','deathknight_blood','monk_brewmaster','druid_guardian','demonhunter_vengeance']);
const healerPages = new Set(['paladin_holy','priest_holy','priest_discipline','druid_restoration','shaman_restoration','monk_mistweaver','evoker_preservation']);

const choiceSignals = new WeakMap();

function calibrateJourney(scenes) {
  const profiles = Object.values(SPEC_VECTORS);
  // A neutral choice averages to the centre of the forty profiles, in the
  // one-decision units used below. No scene grants every option a care bonus.
  const centre = profiles[0].map((_,axis) =>
    profiles.reduce((sum,profile) => sum + profile[axis],0) / (profiles.length * 6));
  for (const {options} of scenes) {
    const mean = centre.map((_,axis) =>
      options.reduce((sum,option) => sum + option.delta[axis],0) / options.length);
    for (const option of options) {
      choiceSignals.set(option,option.delta.map((value,axis) => value - mean[axis] + centre[axis]));
    }
  }
}

function journeyVector(answers) {
  const total = [0, 0, 0, 0, 0];
  for (const answer of answers) {
    const signal = choiceSignals.get(answer) || answer.delta;
    signal.forEach((value, axis) => { total[axis] += value; });
  }
  return answers.length ? total.map(value => 6 * value / answers.length) : total;
}

function matchScore(player, baseline) {
  const dot = player.reduce((sum, value, axis) => sum + value * baseline[axis], 0);
  const lengths = Math.hypot(...player) * Math.hypot(...baseline);
  const cosine = lengths === 0 ? 0 : dot / lengths;
  const distance = Math.hypot(...player.map((value, axis) => value - baseline[axis]));
  return cosine - 0.025 * distance;
}

function rankJourney(answers) {
  const player = journeyVector(answers);
  return Object.entries(SPEC_VECTORS).map(([id, baseline]) => ({id, score:matchScore(player, baseline)}))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// 旧手记数据接口。cards.js 据此组装职业名称、卡面标题、徽记和原始资料。
const routes = {
  guard:{choices:[
    ['warrior_protection','战士','防护','车辕前的盾','盾沿一转，把它也卡在车辕前。','两只食尸鬼都留在了你的盾前，车轮终于脱出泥沟。','你连续两次用自己的站位和格挡稳住正面。防护战士正适合喜欢亲手控制这一小块阵地的人。','防护圣骑士','同样守正面，还想留一份防护给旁人。','steel'],
    ['paladin_protection','圣骑士','防护','守夜的誓言','正面我来扛，再给车侧那人留一道护佑。','车侧的护卫重新站稳，和你一起把追兵逼离车轮。','你愿意顶住第一击，注意力仍留给身旁的人。防护圣骑士给这种兼顾队友的选择留有施展余地。','防护战士','更享受凭自己的格挡和站位控制正面。','light']]},
  strike:{choices:[
    ['warrior_arms','战士','武器','等到破绽的人','等它扑空，把力气都留给露出破绽的那一击。','它一头撞上车轴。你抓住空当，一记重击结束了缠斗。','你主动贴近敌人，却肯等到破绽再集中发力。武器战士的大开大合更接近你选的这一拍。','狂怒战士','同样贴身作战，更喜欢一击接着一击地追压。','cut'],
    ['warrior_fury','战士','狂怒','步步紧逼','贴住它，一击接着一击，逼得它抬不起头。','它被你逼得连连后退，没能在车前扑出第二次。','你喜欢贴近之后持续施压。狂怒战士的连续攻势更贴近你主动选择的节奏。','武器战士','同样主动迎敌，更愿意把力量留给一个好时机。','fury']]},
  aid:{choices:[
    ['priest_discipline','牧师','戒律','伤至之前','先护住即将挨打的人。等它扑来，我也要还击，让同伴从反击中得到治疗。','护卫撑住了第一下。你开始反击时，方才护住的人也得以喘息。','你提前认出受伤的人，又希望通过进攻接续治疗。戒律的救赎正好把这两件事连在一起。','恢复德鲁伊','同样会提前准备，偏爱给几名队友分别留下持续恢复。','light'],
    ['druid_restoration','德鲁伊','恢复','一路回春','给几个护卫都留一份慢慢起效的治疗，再陪他们边走边退。','第一个护卫起身时，你给第二个人留下的治疗仍在起效。','你希望同时照料几人，也愿意在受伤前先做准备。恢复德鲁伊的持续治疗能让这种安排发挥作用。','戒律牧师','同样愿意预先布置，希望反击也能带来治疗。','leaf'],
    ['priest_holy','牧师','神圣','危急时伸出的手','先看清是谁伤得最重，把最有力的治疗留给那个人。','队尾的护卫跪了下去，你及时拉住他，让他重新跟上。','你选择先读出伤势，再直接照料眼前最危急的人。神圣牧师的直接治疗和圣言术适合作为试玩的起点。','恢复德鲁伊','若更喜欢多人受伤前就铺下持续恢复，可以一并比较。','light']]},
  range:{choices:[
    ['hunter_marksmanship','猎人','射击','雾里的准星','我盯住它要穿过的路口，等一发有把握的重击。','它刚露出身形就被你击退，没能碰到后车。','你想保持距离，也享受捕捉时机、把威力集中在一次远程攻击上的过程。射击猎人值得先试。','野兽控制猎人','如果希望边转移边指挥伙伴，可比较另一种远程节奏。','cut'],
    ['hunter_beastmastery','猎人','野兽控制','并肩的追猎者','让同行的猛兽咬住它，我沿着高地移动，始终照看车队。','猛兽缠住敌人，你在转移中仍能从侧后方出手。','你选择在移动中继续进攻，并愿意把一份注意力交给伙伴。野兽控制猎人能给你这两种体验。','射击猎人','如果更想亲自把握一次远程重击的时机，可以对照。','arc']]}
};
const additionalEndings = [
  ['druid_guardian','横在辙间','俯身化熊，用厚实的肩背把它挤离车轮。','它咬住厚毛。背后的护卫趁机把木楔垫进轮下。','你愿意变换身形，靠耐力和厚皮稳住近处的敌人。','warrior_protection','若更喜欢亲手格挡每一次冲击，可以比较防护战士。'],
  ['deathknight_blood','还来的血色','等它的爪子落下，用下一击夺回刚刚失去的气力。','爪痕见了血，你的反击却让自己又站直了。','你愿意承担伤害，再精准选择自我恢复的时机。','monk_brewmaster','若想把伤势化开、延后处理，可以试试酒仙。'],
  ['monk_brewmaster','摇晃的酒葫芦','把这一扑顺势让过半分，再抿一口酒，慢慢化开余劲。','你踉跄了两步，却没倒下；车轮趁这空隙挪了出去。','你用酒醒时机处理延后的伤害，喜欢让重击变得可控。','deathknight_blood','若更想直接夺回损失的生命，可以试试鲜血。'],
  ['demonhunter_vengeance','踏痕里的火','跃到车后那簇敌人中间，以符咒困住它们，再汲取灵魂碎片稳住自己。','印记在泥里亮起。追兵聚在你身边，车后腾出了空地。','你同时选择了机动截敌、区域控制和主动恢复。','deathknight_blood','若偏爱原地扛住后回复，可以比较鲜血。'],
  ['paladin_retribution','同行者的裁决','攒足几次圣光打击，再用一次裁决击退拦路者。','光从兵刃落下，挡住车辕的身影终于让开。','你倾向积攒圣能，然后亲手在近处释放。','warrior_arms','若最在意抓住重击的瞬间，也可以试武器。'],
  ['deathknight_frost','霜刃交错','先让寒气缠住兵刃，再趁它停顿时接连劈下。','它身上结起薄霜，两记重斩逼它离开车轴。','你喜欢围绕符文与冰霜打击组织一轮近战攻势。','warrior_fury','若更喜欢持续追压，可以试狂怒。'],
  ['deathknight_unholy','坟土之下','让疫病在追兵间蔓延，唤食尸鬼从侧面扑上。','当第二排追兵开始步履蹒跚，你的仆从已拖住领头的敌人。','你会在贴身进攻的同时安排疫病和亡灵仆从。','warlock_demonology','若希望从远处调遣仆从，可比较恶魔学识。'],
  ['rogue_assassination','沾毒的刃尖','让带毒的刀尖划开要害，再把它拖离车侧。','追兵每跨一步，伤口就让它更慢一分。','你想把毒与流血留在要害，让多次安排逐渐见效。','druid_feral','若喜欢流血与机动，也可比较野性。'],
  ['rogue_outlaw','空当里的枪声','刀锋架开它的爪子，空出的那只手拔枪追上一击。','响声从篷边炸开。敌人退了一步，你又抢回了先手。','你喜欢贴身兵刃交锋，并随时抓住临场变化的机会。','warrior_fury','若更偏好连绵的双持攻势，可比较狂怒。'],
  ['rogue_subtlety','车底的影子','钻进车篷的阴影，等它掠过时从背后骤然出手。','它追丢了你的脚步。下一刻，车侧的缺口已被你封住。','你愿意为隐蔽与短促爆发选择位置和时机。','rogue_assassination','若希望袭击后仍有伤口持续见效，可比较奇袭。'],
  ['monk_windwalker','车辕上的步法','侧步、出掌、回身踢，招招变换着把它引开。','它接连扑空，最后一脚将它送回路桩外。','你喜欢在近处衔接不同招式，同时调整脚步。','demonhunter_havoc','若更看重高速穿行与突袭，可以试浩劫。'],
  ['druid_feral','雾里的爪痕','伏低化作猎豹，绕到侧腹撕开伤口，再抢下一个位置。','泥上留下血线。追兵转身找你，错过了车轮。','你用潜行、流血与灵活换位磨掉目标。','rogue_assassination','若偏爱双刃和淬毒，可比较奇袭。'],
  ['demonhunter_havoc','掠过的刃光','冲过它的侧翼，再旋身让双刃扫回车前。','它刚转身，刃光已经从另一侧卷过。','你享受高机动的近身攻势和快速改变出手角度。','monk_windwalker','若最享受不同招式接续的节奏，可比较踏风。'],
  ['hunter_survival','同一个猎物','提矛卡住它的退路，等伙伴绕过去，一起夹击。','你的伙伴从车背面扑到，猎物被逼离后轮。','你愿意走进近战，与宠物共同压制一个目标。','hunter_beastmastery','若想退到高处指挥宠物，可比较野兽控制。'],
  ['shaman_enhancement','两柄风雷','把风与烈焰引到兵刃上，迎着下一次扑击反攻。','两柄武器几乎同时击中，元素之力从撞击处迸开。','你喜欢贴身挥击与元素法术交替迸发的节奏。','shaman_elemental','若更喜欢从远处调动元素，可比较元素。'],
  ['paladin_holy','最前排的微光','我贴着车辕跟护卫走，把圣光集中给撑住车头的那个人。','前排护卫抬起头。你还在他身边，下一步也跟得上。','你选择贴近前排，把直接治疗与救急留给眼前的人。','priest_holy','若更愿从队伍后方照料伤员，可比较神圣牧师。'],
  ['monk_mistweaver','车队间的薄雾','让雾气绕过伤员，自己跟到交锋处，一边出招一边照料他们。','护卫的呼吸逐渐平稳，你也腾出手挡开了追兵。','你偏爱让治疗随队伍流动，并在需要时靠近交锋。','priest_discipline','若更重视预先布置再反击治疗，可以试戒律。'],
  ['shaman_restoration','脚下的一汪水','让伤员靠近，在他们脚下引来治疗的雨水，把图腾立在车旁。','雨水落进车辙，聚在一起的护卫渐渐有力气重新推车。','你观察队伍聚散，让水与图腾照料同一片阵地。','druid_restoration','若希望分开移动时仍持续照料队友，可比较恢复德鲁伊。'],
  ['evoker_preservation','一息青铜','看准他们肩并肩的那一瞬，蓄起吐息，让青翠的气流穿过队列。','伤员从前到后迎到暖流，你记住了下一次需要照看的方向。','你愿意为治疗找到角度、距离和蓄力的瞬间。','shaman_restoration','若倾向在固定落点照料一群人，可比较恢复萨满。'],
  ['mage_arcane','一束积蓄的辉光','先攒住奥术能量，等它们进入同一处缺口时集中倾泻。','积蓄的光在车后炸开，敌群的阵形散了。','你愿意管理能量，事先准备，再集中释放。','mage_fire','若偏好连锁触发后追击，可比较火焰。'],
  ['mage_fire','火星相接','点燃冲在最前面的那只，趁火势正盛再接上一记炎爆。','第一团火尚未散去，第二团就照亮了篷顶。','你选择追逐连续的爆发机会，以火焰进攻。','mage_arcane','若更喜欢提前储备能量，可比较奥术。'],
  ['mage_frost','结霜的车辙','先以寒冰拖慢追兵，等它们受寒时再补一串冰刺。','敌人从霜痕里拔出脚时，车队已越过了弯道。','你享受以减速掌握距离，再借冰霜造成爆发。','hunter_marksmanship','若主要在意远处的精确重击，可比较射击。'],
  ['shaman_elemental','云层下的回响','引动雷霆，在逼近的几道身影之间传递闪电。','第一道雷从车后跳向路旁，追兵齐齐慢了半拍。','你选择在远处调动多种元素，借敌群的位置取得优势。','mage_fire','若偏爱接续爆发的火焰节奏，可以比较火焰。'],
  ['druid_balance','雾后的月光','留住几束月光，再用积蓄的星界之力迎击追兵。','薄雾里浮出星光，车队转弯时追兵仍在仰头寻找你。','你倾向从远处维持自然与奥术的节律，再消耗积蓄的力量。','mage_arcane','若主要在意集中的能量释放，可以比较奥术。'],
  ['priest_shadow','低语的尾音','把暗影留在追兵心底，再沿着尚未消散的低语施压。','领头的身影踉跄了一下，队尾终于能从它旁边撤开。','你喜欢在远处持续施压，让暗影与心灵法术衔接。','warlock_affliction','若更喜欢管理多种持续折磨，可以比较痛苦。'],
  ['warlock_affliction','未散的咒印','给追得最紧的几只逐一留下诅咒，让痛楚一路跟着它们。','车队往前一段，咒印仍在雾中一明一灭。','你愿意持续维持多处效果，让伤害在追逐中累积。','priest_shadow','若偏爱暗影与心灵侵蚀，可比较暗影牧师。'],
  ['warlock_demonology','篷后的另一支队伍','召来恶魔卫士顶住缺口，再指挥一群小鬼支援它。','车轮边的空地被你的仆从占住，再没有爪子够得着篷布。','你选择召唤并协调许多仆从，让它们合力进攻。','hunter_beastmastery','若更愿和长期同行的野兽作伴，可以比较野兽控制。'],
  ['warlock_destruction','落在路口的混乱之火','先用火焰攒起碎片，再在岔口轰出一发混乱之箭。','那只敌人刚探出头，就被正面的一击轰回了雾里。','你愿意为一记沉重的远程施法积蓄资源。','mage_fire','若更喜欢火焰连续迸发的节奏，可比较火焰法师。'],
  ['evoker_devastation','一息龙焰','沿着车队侧面找到角度，蓄足一口龙息，掠过扑来的敌人。','火光沿着路边推进，后车从你留出的空隙脱身。','你愿意在中距离找角度与蓄力时机，亲自承担伤害输出。','evoker_augmentation','若更在意强化同伴的攻击，可比较增辉。'],
  ['evoker_augmentation','同行者的力量','让护卫们站稳，把黑龙之力借给他们，合力击退追兵。','赶车人看见好几把长矛同时向前，谁也没被留在原地。','你从输出位置支持队友，享受让别人的关键一击更有力。','evoker_devastation','若偏爱亲自蓄力打出龙息，可比较湮灭。'],
  ['demonhunter_devourer','虚空的余烬','在车侧游走，收拢灵魂残片，将虚空之力倾向追兵。','紫光穿透薄雾。你仍在车轮外侧，给车队留下了转向的余地。','你想在中距离机动，围绕灵魂与虚空力量组织进攻。','demonhunter_havoc','若偏好直接穿入敌阵挥刃，可比较浩劫。']
];

