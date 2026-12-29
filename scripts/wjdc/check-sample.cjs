'use strict';
// BUG-160 · B 批维护端采样预检。读取正式服活动版本、已安装插件和本机导出，
// 不启动游戏，不写文件，不联网。退出码 0 仅表示可继续严格核对，不能批准发布。
const fs = require('node:fs');
const path = require('node:path');
const {parseLua, allItems, tierIssues, latestExport, validRunId, LOOT_SCAN,
  REVIEW_BUILD, REVIEW_ITEMS, REVIEW_LEVELS, JOURNAL_ADDONS, acceptsJournal} = require('../validate-export.js');
const plugin = 'WoWButlerExporter';
const repo = path.resolve(__dirname, '../..');
const local = (filename) => fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const version = (text) => text.match(/^## Version:\s*(\d+\.\d+\.\d+)\s*$/m)?.[1];

function clientBuild(contents) {
  const [header, ...records] = contents.trim().split(/\r?\n/);
  const names = header.split('|').map(k => k.split('!')[0]);
  const active = records.map(line => {
    const values = line.split('|');
    return Object.fromEntries(names.map((name,i) => [name,values[i]]));
  }).filter(r => r.Active === '1' && r.Product === 'wow' && r.Branch === 'cn');
  if (active.length !== 1 || !/^\d+\.\d+\.\d+\.\d+$/.test(active[0].Version)) throw Error('client');
  return active[0].Version;
}

// Never report player names, account paths, tooltips or raw parser errors.
function sample(input, mtime, reviewed = []) {
  const env = typeof input === 'string' ? parseLua(input) : null;
  const dump = env ? env.WJDCDump || env.WJDCAutoDump : input;
  const meta = dump?.meta;
  if (!validRunId(meta?.run_id)) throw Error('meta');
  const items = allItems(dump);
  // Coverage only. The strict converter still checks the source and all fields.
  const ids = new Set(items.map(({item}) => item.id));
  const matched = reviewed.filter(id => ids.has(id)).length;
  const hasSegment = seg => items.some(r => r.seg === seg);
  const full = meta.type === 'all' && !meta.partial && !meta.abnormal && !meta.smoke &&
    meta.tier_channel === 'ej-link' && meta.dungeon_tier_channel === 'ej-link' &&
    hasSegment('团本') && hasSegment('大秘境');
  const failed = ['raids','dungeons'].some(k => (dump[k] || []).some(inst =>
    (inst.bosses || []).some(b => b.selectFail || b.failed?.length)));
  const reviewedIds = new Set(reviewed);
  let levels = 0, effects = 0, sockets = 0, matchedLevels = 0, timewalking = 0;
  for (const {item} of items) {
    for (const key of Object.keys(item.ilvl_tiers || {})) {
      if (key === '__len') continue;
      levels++;
      if (key === 'timewalking') timewalking++;
      else if (reviewedIds.has(item.id)) matchedLevels++;
      if (typeof item.effect_tiers?.[key] === 'string') effects++;
      const n = item.socket_tiers?.[key];
      if (Number.isSafeInteger(n) && n >= 0) sockets++;
    }
  }
  const build = meta.client + '.' + meta.build;
  return {
    run: meta.run_id, modified: new Date(mtime).toISOString(), automatic:meta.automatic === true,
    loot_scan: meta.loot_scan === LOOT_SCAN ? LOOT_SCAN : null,
    addon: /^\d+\.\d+\.\d+$/.test(meta.addon) ? meta.addon : null,
    build: /^\d+\.\d+\.\d+\.\d+$/.test(build) ? build : null,
    full, failed, rows: items.length, levels, effects, sockets, matched, required:reviewed.length,
    matchedLevels, timewalking, issues: tierIssues(items, meta).length
  };
}

function inspect(retail, {lootOnly = false} = {}) {
  const client = clientBuild(local(path.join(retail,'..','.build.info')));
  const {build:reference, entries} = JSON.parse(local(path.join(repo,'data','loot-checks-s2.json')));
  const reviewed = Object.keys(entries).filter(key=>entries[key].item).map(Number);
  if (!reference || !reviewed.length) throw Error('reference');
  const installed = path.join(retail,'Interface','AddOns',plugin);
  const expected = path.join(repo,'addon',plugin);
  const addon = version(local(path.join(expected,plugin+'.toc')));
  let installedVersion, verified = false;
  try {
    installedVersion = version(local(path.join(installed,plugin+'.toc')));
    const files = ['.toc','.lua','_Probe.lua'];
    if (acceptsJournal(addon,true)) files.push('_Auto.lua');
    const names = files.map(ext => plugin+ext);
    if (['1.0.32','1.0.33','1.0.34'].includes(addon)) names.push('SkillLevelTargets.lua', plugin+'_Skills.lua');
    if (addon === '1.0.34') names.push('MechanicTargets.lua', plugin+'_Mechanics.lua');
    verified = acceptsJournal(addon,false) && names.every(name =>
      local(path.join(installed,name)) === local(path.join(expected,name)));
  } catch { /* No matching installation. */ }
  const {latest,ambiguous,unreadable} = latestExport(retail, {lootOnly});
  return assess({client,reference,addon,installedVersion,verified,ambiguous,unreadable,lootOnly,
    latest:latest && sample(latest.env.WJDCDump,latest.mtimeMs,reviewed)});
}

function assess({client,reference,addon,installedVersion,verified,latest,ambiguous,unreadable,lootOnly}) {
  const reasons = [], actions = [];
  if (!verified) {
    reasons.push('正式服插件缺失或文件与仓库不一致');
    actions.push('先核实安装目录，保留原文件并复核版本。');
  }
  if (unreadable) reasons.push('发现无法解析或扫描编号无效的正式服导出');
  if (ambiguous) reasons.push('多个账号的最新扫描编号相同，未自动选择');
  if (reasons.length && verified) actions.push('先核实源文件和采集账号，不能按文件写入时间代选。');
  // 定时手册对账允许沿用已知旧版。样本仍标明原版本和来源，不能证明新版已采集实物。
  const previous = lootOnly && JOURNAL_ADDONS.indexOf(latest?.addon) < JOURNAL_ADDONS.indexOf(addon);
  const stale = !latest || !acceptsJournal(latest.addon,latest.automatic) ||
    (latest.addon !== addon && !previous) || latest.build !== client;
  if (!latest && !ambiguous && !unreadable) reasons.push('未找到带扫描编号的正式服导出');
  if (latest) {
    if (stale) reasons.push('现有导出来自旧版或其他版本，最近写盘不能证明已经重扫');
    if (!latest.loot_scan) reasons.push('缺少按难度合并物品的扫描标识 ' + LOOT_SCAN);
    if (!latest.full || latest.failed) reasons.push('全量采集缺失、中断或有失败条目');
    if (latest.matched < latest.required)
      reasons.push('原始导出未覆盖 ' + (latest.required-latest.matched) + ' 个本季已审核物品编号，需核实返场编号和缺失项');
    if (reference === REVIEW_BUILD && latest.required === REVIEW_ITEMS && latest.matchedLevels !== REVIEW_LEVELS)
      reasons.push('本季装备共 ' + latest.matchedLevels + ' 档，与已核对的 ' + REVIEW_LEVELS + ' 档不同');
    if (!latest.levels || latest.effects !== latest.levels || latest.sockets !== latest.levels)
      reasons.push('逐档效果或空槽观察记录不全');
    if (latest.issues) reasons.push('文件内有 ' + latest.issues + ' 项分档核对异常');
  }
  if (verified && !ambiguous && !unreadable && (stale || !latest.loot_scan || !latest.full || latest.failed || !latest.levels))
    actions.push('维护端进入国服正式服，先 /reload，再 /wjdc all，完成后 /reload 写盘。');
  else if (verified && latest?.issues)
    actions.push('用 node scripts/validate-export.js 复核具体档位，保留差异待查。');
  if (!stale && latest.matched < latest.required)
    actions.push('继续严格转换并复核物品编号差异，不要按名称覆盖。');
  if (client !== reference) {
    reasons.push('当前客户端与核对基准版本不同');
    actions.push('开发侧复核版本变化、物品及奖励规则。重新采样不会自动批准新基准。');
  }
  if (!reasons.length)
    actions.push('继续运行 node scripts/validate-export.js 和严格转换，对照采集说明核对全部差异。');
  return {status:reasons.length ? 'blocked' : 'ready-for-review',client,reference,
    addon,installedVersion:installedVersion || null,verified,latest:latest || null,reasons,actions,
    ambiguous:!!ambiguous,unreadable:unreadable || 0};
}

function print(r) {
  console.log('B 批采样预检 · ' + (r.status === 'blocked' ? '待处理' : '可继续严格核对，尚未批准发布'));
  console.log('国服正式服 ' + r.client + ' / 基准 ' + r.reference);
  console.log('插件 ' + (r.installedVersion || '未识别') + ' / 仓库 ' + r.addon + (r.verified ? ' · 文件一致' : ' · 待核实'));
  const s = r.latest;
  if (s) {
    console.log('扫描编号 ' + s.run + ' · 客户端 ' + s.build + ' · 插件 ' + s.addon);
    console.log('文件写入 ' + new Date(s.modified).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}) + '（北京时间）');
    console.log('手册 ' + s.rows + ' 行，含装等 ' + s.levels + ' 档，记录效果 ' + s.effects + ' 档，记录空槽 ' + s.sockets + ' 档。');
    console.log('本季物品编号命中 ' + s.matched + ' / ' + s.required + '，含 ' + s.matchedLevels + ' 档。时空漫游另计 ' + s.timewalking + ' 档。尚未全量核对来源与数值。');
  }
  for (const reason of r.reasons) console.log('· ' + reason);
  for (const action of r.actions) console.log('→ ' + action);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const usage = 'node scripts/wjdc/check-sample.cjs [--wow-dir <_retail_ 目录>] [--json] [--loot-only]';
  if (args.includes('--help')) console.log(usage);
  else {
    const json = args.includes('--json');
    const lootOnly = args.includes('--loot-only');
    const rest = args.filter(v => v !== '--json' && v !== '--loot-only');
    try {
      if (rest.length && (rest.length !== 2 || rest[0] !== '--wow-dir' || !rest[1])) throw Error('args');
      const r = inspect(rest[1] || process.env.WOW_RETAIL_DIR || 'C:/Azeroth/World of Warcraft/_retail_', {lootOnly});
      if (json) console.log(JSON.stringify(r)); else print(r);
      process.exitCode = r.status === 'blocked' ? 2 : 0;
    } catch {
      const message = '无法完成采样预检，请检查国服正式服路径、活动版本、账号目录及本机基准文件。';
      if (json) console.log(JSON.stringify({status:'unavailable',message}));
      else console.error(message + '\n' + usage);
      process.exitCode = 1;
    }
  }
}
module.exports = {assess,clientBuild,sample,inspect};
