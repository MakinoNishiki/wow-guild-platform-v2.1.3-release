'use strict';

// Read-only WCL export for the local tank planner. Pass public report codes or links.
// node --env-file=.env scripts/req219-wcl-tank-events.cjs --out samples.json REPORT [REPORT ...]
const fs = require('node:fs/promises');
const crypto = require('node:crypto');

const boss = 3492, difficulty = 5;
const cast = 1298367, hit = 1298369;
const defensive = new Set([22812, 61336, 22842, 871, 6940, 102342, 33206, 48707, 48792, 55233]);
const filter = 'ability.id IN (' + [cast, hit, ...defensive].join(',') + ')';
const endpoint = 'https://www.warcraftlogs.com';
const tankSpec = {
  Druid: { Guardian: '德鲁伊·守护' }, DeathKnight: { Blood: '死亡骑士·鲜血' },
  Monk: { Brewmaster: '武僧·酒仙' }, Paladin: { Protection: '圣骑士·防护' },
  Warrior: { Protection: '战士·防护' }, DemonHunter: { Vengeance: '恶魔猎手·复仇' },
};

function codeFrom(input) {
  if (/^[A-Za-z0-9]{16}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && /^(?:[a-z]+\.)?warcraftlogs\.com$/i.test(url.hostname)) {
      const match = /^\/reports\/([A-Za-z0-9]{16})\/?$/.exec(url.pathname);
      if (match) return match[1];
    }
  } catch {}
  throw Error('请输入公开 WCL 报告链接或 16 位报告编号。');
}
async function request(url, headers, body) {
  const response = await fetch(endpoint + url, {
    method: 'POST', headers, body, signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw Error('WCL 请求失败，状态码 ' + response.status);
  return response.json();
}
async function queryClient() {
  const { WCL_CLIENT_ID: id, WCL_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw Error('缺少现有 WCL 服务端配置。');
  const token = await request('/oauth/token', {
    Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
    'Content-Type': 'application/x-www-form-urlencoded',
  }, 'grant_type=client_credentials');
  if (!token.access_token) throw Error('WCL 授权失败。');
  return async (code, fields) => {
    const result = await request('/api/v2/client', {
      Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json',
    }, JSON.stringify({ query: 'query($code:String!){reportData{report(code:$code){' + fields + '}}}', variables: { code } }));
    if (result.errors?.length || !result.data?.reportData?.report) {
      throw Error('WCL 未返回完整的公开报告 ' + code + '。' + (result.errors?.[0]?.message || ''));
    }
    return result.data.reportData.report;
  };
}
function tanksFor(details) {
  if (!Array.isArray(details?.tanks)) throw Error('WCL 缺少参战坦克信息。');
  return details.tanks.flatMap((p) => {
    const spec = p.specs?.length === 1 && tankSpec[p.type]?.[p.specs[0].spec];
    if (!spec || !p.guid || !p.region || !p.server) return [];
    const key = crypto.createHash('sha256').update([p.region, p.server, p.guid].join('|')).digest('hex').slice(0, 16);
    return [{ actor: p.id, key, spec, name: '坦克' + p.id }];
  });
}
function eventRow(e, fight, actors) {
  const t = e.timestamp - fight.startTime, spell = e.abilityGameID;
  if (!actors.has(e.targetID) || t < 0 || e.timestamp > fight.endTime) return;
  let kind;
  if (spell === cast && e.type === 'cast') kind = 'cast';
  if (spell === hit && e.type === 'damage') kind = 'hit';
  if (defensive.has(spell)) {
    if (e.type === 'applybuff' || e.type === 'refreshbuff') kind = 'on';
    if (e.type === 'removebuff') kind = 'off';
    if (spell === 22842 && e.type === 'heal') kind = 'heal';
  }
  if (!kind) return;
  const row = [t, kind, spell, e.sourceID, e.targetID];
  if (kind === 'hit' || kind === 'heal') row.push(e.amount ?? 0);
  if (kind === 'hit') row.push(e.absorbed ?? 0);
  return row;
}
async function readReport(query, code, patch) {
  const report = await query(code, 'startTime fights { id startTime endTime encounterID difficulty phaseTransitions {id startTime} }');
  const eligible = report.fights.filter((f) => f.encounterID === boss && f.difficulty === difficulty);
  const result = [];
  for (let offset = 0; offset < eligible.length; offset += 12) {
    const batch = eligible.slice(offset, offset + 12);
    const ids = batch.map((f) => f.id).join(',');
    const players = await query(code, batch.map((f) => 'p' + f.id + ':playerDetails(fightIDs:[' + f.id + '])').join(' '));
    const perFight = new Map(batch.map((f) => {
      const tanks = tanksFor(players['p' + f.id]?.data?.playerDetails);
      return [f.id, { f, tanks, actors: new Set(tanks.map((t) => t.actor)), events: [] }];
    }));
    let cursor;
    do {
      const startArg = cursor === undefined ? '' : ',startTime:' + cursor;
      const { ev } = await query(code, 'ev:events(fightIDs:[' + ids + '],filterExpression:"' + filter +
        '",limit:10000' + startArg + '){data nextPageTimestamp}');
      if (!Array.isArray(ev?.data)) throw Error('WCL 逐击数据缺失。');
      for (const event of ev.data) {
        const entry = perFight.get(event.fight);
        if (!entry) continue;
        const row = eventRow(event, entry.f, entry.actors);
        if (row) entry.events.push(row);
      }
      if (ev.nextPageTimestamp != null && (!Number.isFinite(ev.nextPageTimestamp) || ev.nextPageTimestamp <= (cursor ?? -1))) {
        throw Error('WCL 未能继续读取事件分页。');
      }
      cursor = ev.nextPageTimestamp;
    } while (cursor != null);
    for (const { f, tanks, events } of perFight.values()) {
      if (events.some((e) => e[1] === 'cast')) result.push({
        report: code, fight: f.id, encounter: boss, difficulty, patch, start: report.startTime + f.startTime,
        duration: f.endTime - f.startTime,
        phases: (f.phaseTransitions || []).map((p) => [p.startTime - f.startTime, p.id]),
        tanks, events,
      });
    }
  }
  return result;
}
async function main(args) {
  const reports = [], options = {};
  for (let i = 0; i < args.length; i++) {
    if (['--out', '--verified-build'].includes(args[i])) {
      const key = args[i], value = args[++i];
      if (!value || value.startsWith('--')) throw Error(key + ' 缺少值。');
      options[key] = value;
    } else reports.push(codeFrom(args[i]));
  }
  if (!reports.length || !options['--out']) throw Error('需要 --out 新文件.json 和至少一份 WCL 报告。');
  const patch = options['--verified-build'] || '';
  if (patch && !/^\d+\.\d+\.\d+\.\d+$/.test(patch)) throw Error('请填写核实过的完整客户端版本号。');
  const query = await queryClient(), fights = [];
  for (const code of new Set(reports)) fights.push(...await readReport(query, code, patch));
  if (!fights.length) throw Error('这些报告里没有含蛇母之怒、且能对应坦克的史诗乌拉特克战斗。');
  await fs.writeFile(options['--out'], JSON.stringify({ format: 'wb-tank-events/1', fights }), { flag: 'wx' });
  console.log('已导出去名后的 ' + fights.length + ' 场战斗。');
}
if (require.main === module) main(process.argv.slice(2)).catch((error) => {
  console.error(error.code === 'EEXIST' ? '输出文件已存在，请另选文件名。' : error.message);
  process.exitCode = 1;
});
module.exports = { codeFrom, readReport, queryClient };
