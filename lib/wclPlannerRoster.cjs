'use strict';

const { className, wclSpecId } = require('../js/wbRaidSpecs.js');
const { isIP } = require('node:net');

const fields = 'id name encounterID kill difficulty startTime endTime friendlyPlayers';
const fightList = 'query PlannerFights($code:String!) { reportData { report(code:$code) { visibility fights { ' + fields + ' } } } }';
const singleFight = 'query PlannerRoster($code:String!, $fight:Int!) { reportData { report(code:$code) { visibility ' +
  'fights(fightIDs:[$fight]) { ' + fields + ' friendlySpecs } masterData { actors(type:"Player") { id name server subType } } } } }';
const fail = (status, message) => Object.assign(new Error(message), { wclStatus: status });

function fightInfo(fight) {
  return {
    id: fight.id, name: fight.name, encounterID: fight.encounterID,
    difficulty: fight.difficulty, kill: fight.kill,
    startTime: fight.startTime, endTime: fight.endTime,
    count: Array.isArray(fight.friendlyPlayers) ? fight.friendlyPlayers.length : null,
  };
}

async function read(query, code, id) {
  const data = await query(id ? singleFight : fightList, id ? { code, fight: id } : { code }, true);
  const report = data?.reportData?.report;
  if (report?.visibility !== 'public') throw fail(422, '只可导入设为公开的 WCL 报告，请检查日志链接和可见性。');
  if (!Array.isArray(report.fights)) throw fail(502, 'WCL 未返回战斗列表，请稍后重试。');
  const encounters = report.fights.filter(f => f && f.encounterID > 0 && Number.isInteger(f.id) && f.id > 0);
  if (!id) return { fights: encounters.map(fightInfo) };
  const fight = encounters.find(f => f.id === id);
  if (!fight) throw fail(422, '这份报告中没有该首领场次，请重新选择。');
  if (!Array.isArray(fight.friendlyPlayers) || !fight.friendlyPlayers.length) throw fail(422, '该场次没有可读取的出战角色。');
  const players = fight.friendlyPlayers;
  if (new Set(players).size !== players.length || !Array.isArray(report.masterData?.actors)) {
    throw fail(422, '该场次的角色记录不完整，请重新选择场次或使用插件配置。');
  }
  const actors = new Map(report.masterData.actors.map(a => [a.id, a]));
  // WCL documents these parallel arrays in matching order. A truncated array cannot
  // establish any player's spec; report that field as unknown instead of shifting it.
  const specs = Array.isArray(fight.friendlySpecs) && fight.friendlySpecs.length === players.length ? fight.friendlySpecs : [];
  const roster = players.map((actorId, i) => {
    const actor = actors.get(actorId), name = actor?.name?.trim();
    if (!name || /^(?:anonymous|unknown|匿名|未知|player(?:\s*#?\d+)?|玩家\s*\d+)$/iu.test(name))
      throw fail(422, '该场次包含匿名或未记录姓名的角色，请使用插件导出的团队配置。');
    const classFile = className(actor.subType) ? actor.subType.toUpperCase().replace(/\s+/g,'') : null;
    return { name, realm: actor.server?.trim() || null, classFile, specId: wclSpecId(classFile, specs[i]) };
  });
  return { roster, fight: fightInfo(fight) };
}

// Public read-only. Query only the client endpoint for an explicitly public report;
// never accept a user token or return full report actors, GUIDs, gear, or absent players.
module.exports = function createPlannerRosterRoute(query) {
  const pending = new Map(), starts = [];
  return async function handle(req, res, corsHeaders, params) {
    const send = (status, payload) => {
      const headers = { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      if (status === 429) headers['Retry-After'] = '60';
      res.writeHead(status, headers);
      res.end(JSON.stringify(payload));
    };
    const code = params.get('code'), raw = params.get('fight');
    if (!/^[a-zA-Z0-9]{16}$/.test(code || '') || (raw !== null && !/^[1-9]\d{0,4}$/.test(raw)) ||
        params.getAll('code').length !== 1 || params.getAll('fight').length > 1) {
      return send(400, { message: '请检查 WCL 报告编号和首领场次。' });
    }
    const key = code + '/' + (raw || '');
    try {
      let request = pending.get(key);
      if (!request) {
        const now = Date.now(), peer = req.socket.remoteAddress;
        // Only a local reverse proxy can vouch for its immediate client (the
        // last forwarded address). A direct remote client's headers are ignored.
        const forwarded = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)
          ? String(req.headers?.['x-forwarded-for'] || '').split(',').at(-1).trim() : '';
        const ip = isIP(forwarded) ? forwarded : peer;
        while (starts.length && starts[0].at <= now - 60000) starts.shift();
        if (starts.length >= 30 || pending.size >= 4 || starts.filter(s => s.ip === ip).length >= 12)
          throw fail(429, '报告读取较频繁，请稍后再试。');
        starts.push({ at: now, ip });
        // Coalesce identical live requests. Do not cache a player's name after
        // completion: a subsequent read must honour changes to report visibility.
        request = read(query, code, raw ? Number(raw) : null).finally(() => pending.delete(key));
        pending.set(key, request);
      }
      send(200, await request);
    } catch (error) {
      send(error.wclStatus || 502, { message: error.wclStatus ? error.message : 'WCL 暂时无法提供这场名单，请稍后再试。' });
    }
  };
};
