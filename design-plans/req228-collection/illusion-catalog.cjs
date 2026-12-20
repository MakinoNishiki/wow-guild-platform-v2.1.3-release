'use strict';
// Keep the raw client snapshot intact. A condition explains eligibility, not
// necessarily where to get the appearance. See illusion-availability.md.
const assert = require('node:assert/strict');
const snapshot = require('./illusions.json');
const routes = new Map();
function add(id, item, channels, source, note = '') {
  assert(!routes.has(id), 'Duplicate illusion guide ' + id);
  routes.set(id, { item, channels, source, note });
}

for (const id of [3,13,22,23,43,44]) {
  add(id, null, ['默认解锁'], '默认解锁，在幻化师处选择武器附魔即可。');
}

const holiday = ['节日'];
for (const [id, item] of [[19,118572],[36,128649]]) {
  add(id, item, holiday, '冬幕节 · 完成日常「卑鄙小人」，从「被窃的礼物」中有几率开出。',
    '节日任务奖励「烟林牧场特殊礼物」也有机会开出。');
}
add(30, 138838, ['节日','战利品'], '仲夏火焰节 · 排队击败埃霍恩，开启每日首胜的「结冰的袋子」。',
  '幻象有几率开出，和附魔公式是两件物品。');
add(103, 276546, ['节日','商人出售'], '仲夏火焰节 · 找主城的仲夏商人或仲夏补给商，用 250 朵燃烧之花兑换。');

const rep = ['阵营声望','商人出售'];
add(21, 138796, rep, '星界财团崇敬后，找虚空风暴的卡拉兹或外域纳格兰的帕斯塔兹购买。');
add(28, 138803, rep, '海加尔守护者崇敬后，找海加尔山的供给官白云购买。');
for (const [id,item,faction,npc] of [
  [65,184351,'晋升者','副官米卡罗丝'], [68,182207,'收割者之庭','朴素者达尔维'],
  [69,183189,'不朽军团','达尔·瓦提什'], [72,183134,'荒猎团','莉亚雯']
]) add(id, item, rep, faction+'崇拜后，在奥利波斯命运之环找军需官'+npc+'购买。');
for (const [id,item,covenant,location,npc] of [
  [66,184352,'格里恩','极乐堡','副官伽罗斯'], [67,182204,'温西尔','堕罪堡','艺人查其'],
  [70,183462,'通灵领主','兵主之座','苏·泽泰'], [71,184164,'法夜','森林之心','艾尔雯']
]) add(id, item, ['盟约','商人出售'], covenant+'名望达到 36 级后，在'+location+'找'+npc+'，用 2500 贮藏心能购买。',
  '该盟约名望达到 80 级后可跨盟约使用。');

add(6,138797,['战利品'],'击败卡拉赞的莫罗斯，也可挑战重返卡拉赞的莫罗斯。');
add(47,138798,['战利品'],'击败卡拉赞的埃兰之影，或重返卡拉赞的麦迪文之影。');
add(26,138805,['战利品'],'永春台 · 惧之煞掉落。','可挑战普通或英雄难度。');
add(57,138827,['战利品'],'翡翠梦魇 · 萨维斯掉落。','随机、普通、英雄和史诗难度均有机会。');
add(58,138828,['战利品'],'暗夜要塞 · 时空畸体掉落。','随机、普通、英雄和史诗难度均有机会。');
add(62,174932,['战利品'],'暴风城的惊魂幻象 · 完成旧城区目标，开启瓦莉拉腐化宝箱。');

const pvpShop = ['评级 PvP','商人出售'];
add(24,120286,pvpShop,'潘达利亚骄矜角斗士商人 · 10 枚荣耀印记。',
  '需第 14 或 15 赛季的决斗者、联盟英雄或部落英雄成就。');
add(27,120287,pvpShop,'暴风之盾或战争之矛的 PvP 商人 · 10 枚荣耀印记。',
  '需德拉诺之王第 1 至 3 赛季任一季的决斗者、联盟英雄或部落英雄成就。');
add(59,147778,pvpShop,'军团再临第 3 至 7 赛季任一季评级达到 2400。',
  '原兑换处为破碎群岛达拉然的精锐 PvP 商人。');
const season = ['评级 PvP','成就'];
add(63,null,season,'争霸艾泽拉斯第 1 至 4 赛季，任一季达到决斗者（评级 2100）。','历史赛季奖励，已结束。');
for (const [expansion, ids, rank] of [
  ['暗影国度',[73,74,75,76],'决斗者（评级 2100）'],
  ['巨龙时代',[83,84,85,86],'决斗者（评级 2100）'],
  ['地心之战',[90,91,92],'竞争者 II（评级 1950）'],
  ['至暗之夜',[99,101],'竞争者 II（评级 1950）']
]) ids.forEach((id, i) => add(id, id===101 ? 275062 : null, season,
  expansion+'第 '+(i+1)+' 赛季达到'+rank+'。',
  id===101 ? '成就奖励文字为「烈毒」，对应物品为「幻象：毒蟒」。' : '历史赛季奖励，已结束。'));

add(60,null,['战友招募'],'旧版战友招募 · 被招募的好友累计付费 6 个月。','旧版限定奖励。');
add(61,null,['版本礼包'],'暗影国度史诗版或典藏版附赠。','原版本礼包奖励。');
add(89,220765,['限时活动','成就'],'潘达利亚幻境新生 · 完成「恐惧废土」成就。');
add(97,250776,['限时活动'],'国服「影踪派档案馆」也曾限时赠送同款。','未确认该活动对应的物品编号。');
add(98,253353,['限时活动','成就'],'军团再临幻境新生 · 完成「瓦尔莎拉」地区成就。');

function publicCatalog() {
  const illusions = snapshot.illusions.filter(row => !row.classMask).map(row => {
    const guide = routes.get(row.id);
    if (guide) {
      assert.deepEqual(row.items.map(t => t.id), guide.item ? [guide.item] : [], 'Review source '+row.id);
      return {...row, source:guide.source, note:guide.note, channels:guide.channels};
    }
    if (row.source.startsWith('专业：附魔 - ')) {
      const name = row.source.slice('专业：附魔 - '.length);
      return {...row, channels:['专业技能'], source:'附魔专业制作「'+name+'」，使用后解锁。'};
    }
    assert(row.source.startsWith('首领掉落：'), 'Review unclassified illusion '+row.id);
    return {...row, channels:['战利品']};
  });
  assert.equal(illusions.length,84);
  assert([...routes.keys()].every(id=>illusions.some(row=>row.id===id)));
  return {...snapshot, illusions};
}
module.exports = { publicCatalog };
