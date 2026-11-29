'use strict';

const crypto = require('node:crypto');

const boss = 3492, difficulty = 5;
const cast = 1298367, hit = 1298369;
const defensive = new Set([22812, 61336, 22842, 871, 6940, 102342, 33206, 48707, 48792, 55233]);
const filter = 'ability.id IN (' + [cast, hit, ...defensive].join(',') + ')';
const tankSpec = {
  Druid: { Guardian: '德鲁伊·守护' }, DeathKnight: { Blood: '死亡骑士·鲜血' },
  Monk: { Brewmaster: '武僧·酒仙' }, Paladin: { Protection: '圣骑士·防护' },
  Warrior: { Protection: '战士·防护' }, DemonHunter: { Vengeance: '恶魔猎手·复仇' },
};

function codeFrom(input) {
  if (typeof input !== 'string' || input.length > 1536) throw Error('请输入公开 WCL 报告链接或 16 位报告编号。');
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
async function readReport(query, code, patch, {fightId, maxFights = Infinity, maxPages = Infinity} = {}) {
  const report = await query(code, 'visibility startTime fights(encounterID:3492,difficulty:5) { id startTime endTime encounterID difficulty phaseTransitions {id startTime} }');
  if (report?.visibility !== 'public') throw Object.assign(Error('仅支持 WCL 中设为公开的报告。'), { wclStatus: 422 });
  if (!Array.isArray(report.fights)) throw Error('WCL 未返回战斗列表。');
  const eligible = report.fights.filter((f) => f.encounterID === boss && f.difficulty === difficulty &&
    Number.isInteger(f.id) && f.id > 0 && f.id <= 99999 && (!fightId || f.id === fightId)).slice(-maxFights);
  const result = [];
  let pages = 0;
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
      if (++pages > maxPages) throw Object.assign(Error('本次事件量过大，请复制 WCL 中单场战斗的链接读取。'), { wclStatus: 422 });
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
module.exports = { codeFrom, readReport };
