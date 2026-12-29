// REQ-236 / 237. 只在本机逐项核对通过后运行。手册是校准依据，不能充作高装等实物。
'use strict';
const fs = require('node:fs');
const {at} = require('../../js/lootUpgradeEffects.js');
const {build,scope} = require('../../data/loot-checks-s2.json');
const targets = [158367,158374,159618,159644,250255];
const anchors = {heroic:276,mythic:292};
const high = new Set([295,298,302,305,308,311,315,318,321,324,328,331,334,341]);
const normalize = text => text.replace(/\s+/gu,'').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1');
const matches = (a,b) => typeof a === 'string' && typeof b === 'string' && a && normalize(a) === normalize(b);
function only(rows,predicate) {
  const found = rows.filter(predicate);
  return found.length === 1 ? found[0] : null;
}

// 只在内存按物品/装等汇合。任何来源有冲突都不能用另一个「正确」样本冲掉。
// 报告仅含白名单中的编号、装等、状态和计数，不复制原始提示或账号资料。
function physical(report,items,samples,saved) {
  const stats = report.physical = {automatic:0,manual:0,states:{},pending:0,missing:[],disputed:[]};
  const groups = new Map();
  const statuses = new Set(['done','partial','waiting','interrupted','disabled']);
  const limit = targets.length * high.size;
  const add = (row, savedKey) => {
    const {id,ilvl,effect,conflict} = row || {};
    if (!items.has(id) || !high.has(ilvl)) {
      report.issues.push('实物材料中有非目标编号或非升级档位');
      return;
    }
    const key = id + '/' + ilvl;
    const automatic = savedKey !== undefined;
    const group = groups.get(key) || {effect};
    groups.set(key,group);
    if (automatic && savedKey !== key) group.invalid = '实物索引和编号或装等不符';
    else if (!automatic && group.manual) group.invalid = '手工实物材料重复';
    else if ((conflict != null && conflict !== false) || !matches(group.effect,effect)) {
      group.invalid = '实物提示缺失或同档记录冲突';
    }
    group[automatic ? 'automatic' : 'manual'] = true;
  };
  if (samples !== undefined) {
    if (samples?.source !== 'item-tooltip' || samples.build !== build || samples.season !== scope.current ||
        !Array.isArray(samples.rows) || samples.rows.length > limit) {
      report.issues.push('手工实物材料的来源、版本或范围不符');
    } else for (const row of samples.rows) add(row);
  }
  if (!Array.isArray(saved)) {
    report.issues.push('插件实物材料格式不符');
    saved = [];
  }
  for (const batch of saved) {
    const {schema,addon,build:version,status,pending = 0,rows} = batch || {};
    if (status === 'unsupported') {
      report.issues.push('实物扫描不支持当前客户端版本，未采用留存的旧记录');
      continue;
    }
    // Lua 空表可解析为 {} 或 []。非空时必须使用物品编号/装等的字符串键。
    if (schema !== 1 || !['1.0.31','1.0.32','1.0.33','1.0.34'].includes(addon) || version !== build || !statuses.has(status) ||
        !Number.isSafeInteger(pending) || pending < 0 || !rows || typeof rows !== 'object' ||
        (Array.isArray(rows) && rows.length) || Object.keys(rows).length > limit) {
      report.issues.push('插件实物材料的版本、状态或格式不符');
      continue;
    }
    stats.states[status] = (stats.states[status] || 0) + 1;
    stats.pending += pending;
    for (const [key,row] of Object.entries(rows)) add(row,key);
  }
  for (const id of targets) for (const ilvl of high) {
    const key = id + '/' + ilvl;
    const group = groups.get(key);
    if (!group) {
      stats.missing.push(key);
    } else if (group.invalid || !matches(at(items.get(id),ilvl,'mythic'),group.effect)) {
      stats.disputed.push(key);
      report.issues.push(key + ' ' + (group.invalid || '实物提示与推算特效不符'));
    } else {
      report.items.push(key);
      if (group.automatic) stats.automatic++;
      if (group.manual) stats.manual++;
    }
  }
  stats.status = report.issues.length ? 'blocked' : !report.items.length ? 'missing' :
    stats.missing.length ? 'partial' : 'matched';
}

function check(snapshot,evidence,samples,saved = []) {
  const report = {anchors:0,timewalking:0,items:[],issues:[]};
  const {meta,rows,timewalking} = evidence;
  if (!meta || meta.client + '.' + meta.build !== build || meta.type !== 'all' ||
      meta.dungeon_tier_channel !== 'ej-link' || meta.partial || meta.abnormal ||
      meta.smoke || evidence.unmatched !== 0 || !Array.isArray(timewalking)) {
    report.issues.push('手册来源、版本或范围不符');
    return report;
  }
  const items = new Map();
  for (const id of targets) {
    const pick = r => r.source === 'dungeon' && r.season_id === scope.current &&
      Number(r.official_item_id) === id;
    const reference = only(snapshot,pick);
    const observed = only(rows,pick);
    if (!reference || !observed || observed.boss_id !== reference.boss_id ||
        observed.dungeon_id !== reference.instance_id) {
      report.issues.push(id + ' 来源或编号待核');
      continue;
    }
    items.set(id,reference);
    // at 会先用法术预算校验两个校准档。预测的输入只来自核准快照，不用新样本自校。
    for (const [tier,level] of Object.entries(anchors)) {
      if (observed.ilvl_tiers?.[tier] === level && reference.ilvl_tiers?.[tier] === level &&
          matches(at(reference,level,tier),observed.effect_tiers?.[tier])) report.anchors++;
      else report.issues.push(id + ' 手册 ' + level + ' 特效缺失或变化');
    }
    if (id === 250255) continue; // 水晶未见时空漫游。普通 214 仅在客户端全预算回归中复核。
    const other = only(timewalking,r => r.id === id);
    if (other && other.boss === observed.boss && other.instance === observed.instance &&
        other.observed?.ilvl_tiers === 266 && matches(at(reference,266,'mythic'),other.observed.effect_tiers)) {
      report.timewalking++;
    } else report.issues.push(id + ' 时空漫游 266 缺失、重复或特效变化');
  }
  physical(report,items,samples,saved);
  return report;
}

module.exports = {check};
if (require.main === module) {
  try {
    const read = file => JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    const args = process.argv.slice(2);
    let saved = [];
    if (args.at(-1) === '--saved') {
      args.pop();
      saved = read(0);
    }
    const [snapshot,evidence,samples] = args;
    const result = check(read(snapshot),read(evidence),samples ? read(samples) : undefined,saved);
    process.stdout.write(JSON.stringify(result));
    if (result.issues.length) process.exitCode = 2;
  } catch {
    // 不得输出可能含账号路径或原始文本的异常。
    process.stdout.write(JSON.stringify({issues:['装备特效核对材料无法读取']}));
    process.exitCode = 2;
  }
}
