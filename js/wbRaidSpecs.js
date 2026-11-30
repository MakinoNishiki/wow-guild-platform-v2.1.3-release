// Blizzard ClassFile + ChrSpecialization.ID. WCL uses English specialization keys.
// Shared with the local addon-import UI so an ID has the same meaning on both paths.
(function (root) {
  'use strict';
  const classes = [
    ['WARRIOR', '战士', [[71,'Arms','武器'],[72,'Fury','狂怒'],[73,'Protection','防护']]],
    ['PALADIN', '圣骑士', [[65,'Holy','神圣'],[66,'Protection','防护'],[70,'Retribution','惩戒']]],
    ['HUNTER', '猎人', [[253,'BeastMastery','野兽控制'],[254,'Marksmanship','射击'],[255,'Survival','生存']]],
    ['ROGUE', '盗贼', [[259,'Assassination','刺杀'],[260,'Outlaw','狂徒'],[261,'Subtlety','敏锐']]],
    ['PRIEST', '牧师', [[256,'Discipline','戒律'],[257,'Holy','神圣'],[258,'Shadow','暗影']]],
    ['DEATHKNIGHT', '死亡骑士', [[250,'Blood','鲜血'],[251,'Frost','冰霜'],[252,'Unholy','邪恶']]],
    ['SHAMAN', '萨满', [[262,'Elemental','元素'],[263,'Enhancement','增强'],[264,'Restoration','恢复']]],
    ['MAGE', '法师', [[62,'Arcane','奥术'],[63,'Fire','火焰'],[64,'Frost','冰霜']]],
    ['WARLOCK', '术士', [[265,'Affliction','痛苦'],[266,'Demonology','恶魔学识'],[267,'Destruction','毁灭']]],
    ['MONK', '武僧', [[268,'Brewmaster','酒仙'],[269,'Windwalker','踏风'],[270,'Mistweaver','织雾']]],
    ['DRUID', '德鲁伊', [[102,'Balance','平衡'],[103,'Feral','野性'],[104,'Guardian','守护'],[105,'Restoration','恢复']]],
    ['DEMONHUNTER', '恶魔猎手', [[577,'Havoc','浩劫'],[581,'Vengeance','复仇'],[1480,'Devourer','噬灭']]],
    ['EVOKER', '唤魔师', [[1467,'Devastation','湮灭'],[1468,'Preservation','恩护'],[1473,'Augmentation','增辉']]],
  ];
  const normalize = s => typeof s === 'string' ? s.toUpperCase().replace(/\s+/g,'') : '';
  const names = new Map(), ids = new Map(), keys = new Map();
  for (const [classFile, cn, specs] of classes) {
    names.set(classFile, cn);
    for (const [id, wcl, spec] of specs) {
      ids.set(id, {id, classFile, name: cn + '·' + spec});
      keys.set(classFile + ':' + normalize(wcl), id);
    }
  }
  const api = {
    byId: id => ids.get(id) || null,
    className: key => names.get(normalize(key)) || '',
    wclSpecId: (cls, key) => keys.get(normalize(cls) + ':' + normalize(key)) || null,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WBRaidSpecs = api;
})(globalThis);
