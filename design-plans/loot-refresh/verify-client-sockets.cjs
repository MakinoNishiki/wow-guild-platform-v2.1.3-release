'use strict';
// Offline only. No generation, no mutation of catalog, RPC snapshots, SQL or approved fingerprints.
// node --max-old-space-size=4096 design-plans/loot-refresh/verify-client-sockets.cjs [--game-dir <WoW installation>]
const assert = require('node:assert/strict');
const path = require('node:path');
const {BUILD, readForSocketReview, resolveSockets} = require('./build-sockets.cjs');
const {check, index} = require('../../scripts/check-loot-release.cjs');

function inputs() {
  const dir = path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/loot-refresh');
  const catalog = require(path.join(dir,'catalog.json'));
  const stored = require(path.join(dir,'sockets.json'));
  const approved = require(index);
  const post = require(path.join(dir,'reviewed-B.json'));
  // Names in the old client catalog can differ from the reviewed website labels.
  // Compare both ID lists independently. Never join by name.
  for (const version of [catalog.build, stored.build]) {
    assert.equal(version, BUILD, '本机文件和受审基准版本不一致，请复核后重试');
  }
  assert.equal(check(post,approved).issues.length, 0, '隔离快照未通过已有发布核对');
  const raw = catalog.rows.map(r=>({...r,sockets:stored.items[r.id]?.sockets ?? 0}));
  const reviewed = post.map(r=>({
    id:Number(r.official_item_id), name:r.item_name, source:r.source,
    season:r.season_id===approved.scope.current?'S2':'S1', sockets:r.fixed_sockets
  }));
  for (const group of [raw,reviewed]) {
    assert.equal(group.length, group===raw ? 637 : 638, '本机目录件数不符');
    assert.equal(new Set(group.map(r=>r.id)).size, group.length, '物品编号重复，须按来源重审');
  }
  assert.equal(approved.build,'12.1.7.71586');
  return {raw,reviewed,expectedBuild:approved.build};
}

function compare(rows, sparse, sockets) {
  const missing = [], names = [], slots = [], single = [], double = [];
  for (const row of rows) {
    const item = sparse.get(row.id);
    if (!item) { missing.push(row.id); continue; }
    if (item.Display_lang !== row.name) names.push({id:row.id,stored:row.name,client:item.Display_lang});
    const count = sockets[row.id]?.sockets ?? 0;
    if (count === 1) single.push(row.id);
    if (count === 2) double.push(row.id);
    if (count !== row.sockets) slots.push({id:row.id,stored:row.sockets,client:count});
  }
  return {count:rows.length,missing,names,slots,single:single.length,double};
}

function inspect({client,tables}, {raw,reviewed,expectedBuild=BUILD}) {
  const unique = new Map();
  for (const row of [...raw,...reviewed]) {
    const prev = unique.get(row.id);
    if (prev && (prev.season !== row.season || prev.source !== row.source)) {
      throw Error('物品 ' + row.id + ' 跨来源或赛季，需逐条复核');
    }
    unique.set(row.id,row);
  }
  // Only count the same unconditional socket paths as the pinned generator.
  const available = [...unique.values()].filter(r => tables.ItemSparse.has(r.id));
  const {items,evidence} = resolveSockets(tables,available);
  const groups = [raw,reviewed].map(rows=>compare(rows,tables.ItemSparse,items));
  const neck = evidence.find(e=>e.id===268265);
  const node = tables.ItemBonusTreeNode.get(30278);
  const secondEffect = node?.ParentItemBonusTreeID===6214 && node.ChildItemBonusListID===13987 &&
    [...tables.ItemXBonusTree.values()].some(r=>r.ItemID===268265 && r.ItemBonusTreeID===6214) &&
    [...tables.ItemBonus.values()].some(r=>r.ParentItemBonusListID===13987 && r.Type===23 && r.Value[0]===237622);
  const needsReview = client !== expectedBuild || !secondEffect || neck?.sockets !== 2 ||
    groups.some(r=>r.missing.length || r.names.length || r.slots.length);
  return {groups,total:unique.size,neck,secondEffect,needsReview};
}

async function main() {
  const args=process.argv.slice(2);
  if (args.length && (args[0] !== '--game-dir' || args.length !== 2 || !args[1])) {
    throw Error('可选参数为 --game-dir <魔兽世界安装目录>');
  }
  const data=inputs();
  const result=inspect(await readForSocketReview(client=>{
    console.log('客户端 '+client+' / 核对基准 '+data.expectedBuild+(client===data.expectedBuild?'':' · 版本变化，须复审'));
  }),data);
  console.log('按来源核对两个清单，共 '+result.total+' 个不同物品编号。');
  result.groups.forEach((g,i)=>{
    console.log((i?'隔离快照':'原始目录')+' '+g.count+' 件，缺少 '+g.missing.length+'，名称差异 '+g.names.length+
      '，固定孔差异 '+g.slots.length+'，单孔 '+g.single+'，双孔 '+g.double.length+'。');
    for (const id of g.missing) console.log('  '+id+' 客户端中未找到');
    for (const d of [...g.names,...g.slots]) console.log('  '+d.id+' 清单「'+d.stored+'」/ 客户端「'+d.client+'」');
  });
  const n=result.neck;
  console.log('268265 原生 '+(n?.native??'未知')+' 孔，奖励路径 '+(n?.path?.join(' → ')||'未找到')+
    '，第二条装备效果节点'+(result.secondEffect?'存在':'未确认')+'。');
  console.log((result.needsReview?'需复审。':'本项核对一致。')+'本次仅读取客户端，不确认逐档属性、效果文本或游戏热修。');
  if(result.needsReview) process.exitCode=2;
}
module.exports = {compare,inspect};
if(require.main===module) main().catch(error=>{
  console.error('预检未完成，需复核客户端、DB2 布局和本机核对文件。',error.message);
  process.exitCode=1;
});
