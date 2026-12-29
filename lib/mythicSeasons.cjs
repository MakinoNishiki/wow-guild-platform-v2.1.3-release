'use strict';
// REQ-257 独立于实时排行榜。只启用有赛季、副本、公式三方依据的配置。
const math = require('../js/mythicPlanMath.js');
const live = math.SEASON;
const archive = 'season-mn-1';
const pool = rows => rows.map(([id, slug, name, seconds]) => ({ id, slug, name, timerMs: seconds * 1000 }));
const seasons = {
  [live]: {
    id: live, name:'至暗之夜 S2', start:'2026-08-19T23:00:00Z', until:'2027-02-24T23:00:00Z',
    cutoff:live, archive:false, dungeons:pool([
      [588,'altar-of-fangs','毒牙祭坛',1800], [586,'den-of-nalorakk','纳洛拉克的洞穴',1920],
      [249,'kings-rest','诸王之眠',1980], [587,'murder-row','密谋小径',2040],
      [399,'ruby-life-pools','红玉新生法池',1680], [250,'temple-of-sethraliss','塞塔里斯神庙',1920],
      [584,'the-blinding-vale','夺目谷',1800], [585,'voidscar-arena','虚空之痕竞技场',1800]
    ])
  },
  [archive]: {
    id:archive, name:'至暗之夜 S1', start:'2026-03-25T23:00:00Z', until:'2026-08-19T23:00:00Z',
    cutoff:archive+'-cutoffs', archive:true, dungeons:pool([
      [402,'algethar-academy','艾杰斯亚学院',1860], [558,'magisters-terrace','魔导师平台',2040],
      [560,'maisara-caverns','迈萨拉洞窟',1980], [559,'nexuspoint-xenas','节点希纳斯',1800],
      [556,'pit-of-saron','萨隆矿坑',1800], [239,'seat-of-the-triumvirate','执政团之座',2040],
      [161,'skyreach','通天峰',1680], [557,'windrunner-spire','风行者之塔',1980]
    ])
  }
};
const list = Object.values(seasons).map(s => ({id:s.id, name:s.name, archive:s.archive}));
const revision = id => math.rules[id].revision;
const byId = id => typeof id==='string' && Object.hasOwn(seasons,id) ? seasons[id] : null;

// 只在玩家主动查读公开记录时，匿名核对可复算的限时分。单个误差只提醒，不污染原始分。
// 同季同一副本重复查询只占一票，计分异常需多个不同副本相互印证。
function createAudit() {
  const checks = new Map();
  function report(season, now=Date.now()) {
    const state = checks.get(season);
    if (!state) return { conflicts:0, blocked:false, comparedAt:null };
    if (!state.blocked) {
      for (const [key, at] of state.conflicts) if (now-at > 86400000) state.conflicts.delete(key);
    }
    return { conflicts:state.conflicts.size, blocked:state.blocked, comparedAt:state.comparedAt };
  }
  function observe(season, rows, now=Date.now()) {
    const config = byId(season);
    if (!config) return;
    report(season,now);
    const state = checks.get(season) || {conflicts:new Map(),blocked:false,comparedAt:null};
    for (const row of rows) {
      if (!row.inTime || !config.dungeons.some(d=>d.id===row.id) || row.durationMs<=0) continue;
      const timer = row.timerMs%1000===999 ? row.timerMs-999 : row.timerMs;
      if (!(timer>=row.durationMs)) continue;
      const expected = math.score(row.level,100*(timer-row.durationMs)/timer,season);
      if (!Number.isFinite(expected) || !Number.isFinite(row.score)) continue;
      state.comparedAt = new Date(now).toISOString();
      if (Math.abs(expected-row.score)>0.051) state.conflicts.set(row.id,now);
    }
    if (!state.blocked && state.conflicts.size>=3) {
      state.blocked=true;
      console.error('[mythic] 计分复核失败，暂停试算',season,revision(season));
    }
    checks.set(season,state);
    return report(season,now);
  }
  return {observe,report};
}
module.exports={list,byId,live,archive,revision,createAudit};
