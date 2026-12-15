// CN Retail 12.1.7.71423. The December sources also support older preview packs.
// [Item.ID, ItemModifiedAppearance.ID (source), Item.InventoryType].
// An outfit's "appearanceID" is a source, NOT an ItemAppearance.ID or item ID.
const sources = [
  [248733,295661,13], [248736,295664,13], [248812,295683,26], [248818,295698,26],
  [248827,295699,17], [248830,295702,17], [248912,295709,13], [248915,295712,13],
  [249727,296291,1], [249728,296292,3], [249729,296293,5], [249730,296294,6],
  [249731,296295,7], [249733,296296,8], [249734,296297,10], [249735,296298,16],
  [249737,296299,1], [249738,296300,3], [249739,296301,5], [249740,296302,6],
  [249741,296303,7], [249742,296304,8], [249743,296305,10], [249744,296306,16],
  [249861,296329,3], [249862,296330,3], [252741,298543,1], [257760,301309,1],
  [257765,301314,1], [257780,301327,16], [257785,301332,16], [262820,302504,7],
  [262825,302509,7], [262838,302522,6], [262843,302527,6], [262856,302540,5],
  [262861,302545,5], [270280,305025,1], [270286,305030,1], [274051,308651,8],
  [274056,308656,8], [274621,308923,1], [274626,308928,1], [279429,311077,1],
  [279434,311082,1], [282273,313082,23], [282563,313434,17], [282571,313442,13],
  [282641,313503,15], [284008,316002,6], [284009,316003,1], [284010,316004,3],
  [284011,316005,5], [284012,316006,7], [284013,316007,8], [284014,316008,10],
  [284015,316009,16], [285335,316393,3], [285956,317175,17]
];
// Two additional head sources resolve to exactly the same visual in this build.
const sameLook = new Map([[292482,257765],[305026,270280]]);
const positions = ['头部','肩部','另一侧肩部','背部','胸部','衬衣','战袍','腕部',
  '手部','腰部','腿部','脚部','主手','主手附加外观','主手幻象','副手','副手幻象'];
const types = new Map([
  ['头部',[1]],['肩部',[3]],['背部',[16]],['胸部',[5,20]],['手部',[10]],['腰部',[6]],
  ['腕部',[9]],['战袍',[19]],['衬衣',[4]],
  ['腿部',[7]],['脚部',[8]],['主手',[13,15,17,26]],['副手',[13,14,23]]
]);
export const handFits = (slot,inv) => (slot==='主手'||slot==='副手')&&types.get(slot).includes(inv);
// Inventory type 26 covers wands, firearms and crossbows in this catalog.
export const twoHanded = item => [15,17].includes(item?.inv)||(item?.inv===26&&['枪械','弩'].includes(item.type));
let byItem,bySource,both;
export function setHandSources(hands,clothes={}) {
  // Replace, rather than accumulate, the optional sources on every room open.
  const items=new Map(sources.map(row=>[row[0],row]));
  const origins=new Map(sources.map(row=>[row[1],row]));
  const paired=new Set(sources.filter(([, ,inv])=>twoHanded({inv})).map(([id])=>id));
  const valid=id=>Number.isSafeInteger(id)&&id>0&&id<=2147483647;
  for(const [key,piece] of Object.entries(clothes)) {
    const {id,source,inventory,slot}=piece;
    if(piece.base||source==null) continue;
    const original=items.get(id);
    if(!valid(id)||String(id)!==key||!valid(source)||handFits(slot,inventory)||!types.get(slot)?.includes(inventory)||
        (original&&(original[1]!==source||original[2]!==inventory))||
        (origins.has(source)&&origins.get(source)[0]!==id)||sameLook.has(source)) {
      throw Error('服饰外观与游戏来源不匹配。');
    }
    const row=[id,source,inventory];
    items.set(id,row);
    origins.set(source,row);
  }
  for(const hand of hands) {
    const {id,source,inv}=hand;
    const original=items.get(id);
    if(original&&source==null&&original[2]===inv) continue; // Legacy December metadata.
    if(!valid(id)||!valid(source)||(!handFits('主手',inv)&&!handFits('副手',inv))||
        (original&&(original[1]!==source||original[2]!==inv))||
        (origins.has(source)&&origins.get(source)[0]!==id)||sameLook.has(source)) {
      throw Error('手持外观与游戏来源不匹配。');
    }
    const row=[id,source,inv];
    items.set(id,row);
    origins.set(source,row);
    if(twoHanded(hand)) paired.add(id);
  }
  byItem=items;
  bySource=origins;
  both=paired;
}
setHandSources([]);

export function exportGame(slots) {
  const values = Array(positions.length).fill(0);
  for (const [slot,id] of Object.entries(slots)) {
    if (id === 0 || id === '' || id == null) continue;
    const row = byItem.get(id);
    if (!row || !types.get(slot)?.includes(row[2])) {
      throw new Error('搭配中有无法生成游戏代码的部件，请检查穿戴位置。');
    }
    values[positions.indexOf(slot)] = row[1];
  }
  if (!values.some(Boolean)) throw new Error('请先试穿一件外观。');
  if (both.has(slots['主手']) && slots['副手']) {
    throw new Error('请先移除副手，或改选单手外观。');
  }
  // These main hand sources are ordinary appearances, not paired artifacts.
  if (values[12]) values[13] = -1;
  return {code:'/customset v1 ' + values.join(','), warnings:[]};
}

// Accept a single clipboard command or its bare payload. Never evaluate, echo
// or pass through the input. Legacy /outfit v1 is import-only (never emit it).
export function importGame(text) {
  const match = typeof text === 'string' && text.length <= 255 &&
    /^(?:\/(?:customset|outfit) +)?v1 +((?:-1|0|[1-9]\d{0,9})(?:,(?:-1|0|[1-9]\d{0,9})){16})$/i.exec(text.trim());
  if (!match) throw new Error('请粘贴游戏试衣间复制的完整 /customset v1 代码（17 项）。');
  const values = match[1].split(',').map(Number);
  if (values.some((value,index) => value > 2147483647 ||
      (value === -1 && ![13,15].includes(index)))) {
    throw new Error('游戏代码中的外观编号无效。');
  }
  const slots = {}, warnings = [], skipped = [];
  for (const [index,source] of values.entries()) {
    if (source <= 0) continue;
    const slot = positions[index];
    const row = bySource.get(source) || byItem.get(sameLook.get(source));
    if (!row || !types.get(slot)?.includes(row[2]) ||
        (slot === '副手' && both.has(slots['主手']))) {
      skipped.push(slot==='腕部'?'手腕':slot);
      continue;
    }
    slots[slot] = row[0];
    if (row[1] !== source) warnings.push(slot + '采用已收录的同款外观，重新导出时来源编号会变化。');
  }
  if (!Object.keys(slots).length) throw new Error('这套搭配没有当前可试穿的部件，已保留原搭配。');
  if (skipped.length) warnings.push('本次预览已跳过暂不支持的' + skipped.join('、') + '。');
  return {slots, warnings};
}
