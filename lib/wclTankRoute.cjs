'use strict';

const { codeFrom, readReport } = require('./wclTankEvents.cjs');

module.exports = function createTankRoute({ verifyTokenCached, isGuildUuid, hasGuildPermission, supabaseRestGet, wclClientQuery }) {
  const active = new Set();
  const starts = [];
  return async function tankEvidence(req, res, corsHeaders, params) {
    const send = (status, value) => {
      res.writeHead(status, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' });
      res.end(JSON.stringify(value));
    };
    try {
      const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
      const user = bearer && await verifyTokenCached(bearer[1]);
      if (!user) return send(401, { message: '请先登录魔兽管家并选择公会，再读取公开 WCL。' });
      const guildId = params.get('guildId');
      if (!isGuildUuid(guildId)) return send(400, { message: '请回到魔兽管家首页选择公会。' });
      let code;
      const input = params.get('code');
      try { code = codeFrom(input); } catch (e) { return send(400, { message: e.message }); }
      let fightId, lastFight = false;
      if (input !== code) {
        const url = new URL(input);
        const raw = url.searchParams.get('fight') || new URLSearchParams(url.hash.slice(1)).get('fight');
        lastFight = raw === 'last';
        if (raw && !lastFight) {
          if (!/^[1-9]\d{0,4}$/.test(raw)) return send(400, { message: 'WCL 场次编号无效。' });
          fightId = Number(raw);
        }
      }
      if (!await hasGuildPermission(guildId, user.id, 'find-wcl')) {
        if (!await hasGuildPermission(guildId, user.id, 'stats')) return send(403, { message: '需要公会的查找 WCL 或团队统计权限。' });
        const linked = await supabaseRestGet('/rest/v1/activities?guild_id=eq.' + guildId + '&wcl_report_code=eq.' + code + '&select=id&limit=1');
        if (linked.status !== 200) return send(502, { message: '暂时无法核对公会活动，请稍后重试。' });
        if (!Array.isArray(linked.body) || !linked.body.length) return send(403, { message: '团队统计权限可读取本公会活动已关联的公开报告。' });
      }
      const now = Date.now();
      while (starts.length && starts[0].at <= now - 60000) starts.shift();
      if (active.has(user.id) || active.size >= 3 || starts.length >= 20 || starts.filter(s => s.user === user.id).length >= 5) {
        return send(429, { message: '公开报告读取较频繁，请稍后重试。' });
      }
      starts.push({ at: now, user: user.id });
      active.add(user.id);
      try {
        const query = async (reportCode, fields) => {
          const data = await wclClientQuery('query($code:String!){reportData{report(code:$code){' + fields + '}}}', { code: reportCode });
          const report = data?.reportData?.report;
          if (!report) throw Object.assign(Error('无法读取该公开报告，请核对地址和可见性。'), { wclStatus: 422 });
          return report;
        };
        const fights = await readReport(query, code, '', { fightId, maxFights: lastFight ? 1 : 12, maxPages: 4 });
        if (!fights.length) return send(422, { message: '所选场次中没有含蛇母之怒且可对应承伤坦克的史诗乌拉特克战斗。' });
        send(200, { format: 'wb-tank-events/1', fights });
      } finally {
        active.delete(user.id);
      }
    } catch (e) {
      send(e.wclStatus || 502, { message: e.wclStatus ? e.message : '读取公开 WCL 逐击数据失败，请稍后重试。' });
    }
  };
};
