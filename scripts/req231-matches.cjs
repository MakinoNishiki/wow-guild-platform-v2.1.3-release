'use strict';
// The zhCN monthly article is authoritative for offers/prices. Its enUS
// counterpart keeps item links. Resolve those IDs against the local zhCN DB2
// before importing. Never fuzzy match labels or substitute the base price.
const assert = require('node:assert/strict');
const articles={'2026-02':24246205,'2026-09':24295383};
// Month, zhCN article name, linked item ID, client name, offer price.
const rows=[
  ["2026-09","百战焚石劈斧",276421,"百战焚石战锤",150],
  ["2026-09","百战水玉劈斧",276418,"百战水玉战锤",150],
  ["2026-09","仪式焚石劈斧",276416,"仪式焚石战锤",150],
  ["2026-09","仪式水玉劈斧",276414,"仪式水玉战锤",150],
  ["2026-09","X极水波爆裂枪展示架",220692,"X极水波爆裂枪展示架",350],
  ["2026-09","假人护符",206347,"假人护符",10],
  ["2026-09","五彩斑斓的海滩椅",218112,"五彩斑斓的海滩椅",200],
  ["2026-09","精致的猩红阳伞",212524,"精致的猩红阳伞",200],
  ["2026-09","精致的黑檀阳伞",212525,"精致的黑檀阳伞",200],
  ["2026-09","精致的翡翠阳伞",212523,"精致的翡翠阳伞",200],
  ["2026-09","精致的丝绸阳伞",212500,"精致的丝绸阳伞",200],
  ["2026-09","虚灵幻化师",206268,"虚灵幻化师",300],
  ["2026-09","泡沫塑料剑架",45063,"泡沫塑料剑架",300],
  ["2026-09","球中的小鬼",32542,"球中的小鬼",300],
  ["2026-09","鎏金翡翠斗篷",190857,"鎏金翡翠大氅",40],
  ["2026-09","君主战袍",190428,"王室战争披风",40],
  ["2026-09","铁皮掠夺者的弯帽",190144,"铁潮突袭队的弯帽",100],
  ["2026-09","套装：血色狂热者的马衣",210883,"套装：血色狂热者的马衣",350],
  ["2026-09","破碎战刃",190890,"缺口战刃",40],
  ["2026-09","用过的劈肉斧",190698,"小心地使用过的劈刃",40],
  ["2026-09","野蛮牺牲之刃",190078,"野蛮献祭之刃",100],
  ["2026-09","宝石撕裂者",190218,"宝石分裂者",150],
  ["2026-09","红玉邪火裂刃",190909,"红宝石色邪火裂刃",200],
  ["2026-09","军械：火裔之刃",223421,"军械：火裔利刃",300],
  ["2026-09","军械：海裔之刃",223418,"军械：海裔利刃",300],
  ["2026-02","X极水波爆裂枪展示架",220692,"X极水波爆裂枪展示架",350],
  ["2026-02","假人护符",206347,"假人护符",10],
  ["2026-02","五彩斑斓的海滩椅",218112,"五彩斑斓的海滩椅",200],
  ["2026-02","精致的猩红阳伞",212524,"精致的猩红阳伞",200],
  ["2026-02","精致的黑檀阳伞",212525,"精致的黑檀阳伞",200],
  ["2026-02","精致的翡翠阳伞",212523,"精致的翡翠阳伞",200],
  ["2026-02","精致的丝绸阳伞",212500,"精致的丝绸阳伞",200],
  ["2026-02","君主战袍",190428,"王室战争披风",40],
  ["2026-02","鎏金翡翠斗篷",190857,"鎏金翡翠大氅",40],
  ["2026-02","破碎战刃",190890,"缺口战刃",40],
  ["2026-02","宝石撕裂者",190218,"宝石分裂者",150]
];
function resolve(months) {
  const matches=rows.map(([m,name,id,clientName,price])=>{
    const items=months.get(m).items;
    const found=items.flatMap((r,i)=>r.name===name&&r.price===price?[i]:[]);
    assert.equal(found.length,1,m+' '+name);
    const i=found[0], r=items[i];
    assert(!r.id||r.id===id);
    return [m,i,id,name,clientName,price,r.type];
  });
  assert.equal(new Set(matches.map(([m,i])=>m+'#'+i)).size,matches.length);
  return matches;
}
async function check(){
  const base='../design-plans/req231-trading-post/';
  const {openLocal}=require(base+'check-client.cjs');
  const {vendorIndex,sameType}=require(base+'history-icons.cjs');
  const vendor=await vendorIndex(await openLocal());
  const months=new Map(Object.keys(articles).map(m=>[m,require(base+'data/'+m+'.json')]));
  for(const [m,i,id,name,clientName,price,type] of resolve(months)){
    const found=vendor.get(clientName)?.filter(row=>row.item.ID===id&&sameType(type,row));
    assert(found?.length,[m,i,id,name,clientName,price,type].join('/'));
  }
  console.log(rows.length,'offers checked against client names, IDs and item types.');
}
module.exports={resolve,articles};
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1});
