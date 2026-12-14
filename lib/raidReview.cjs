'use strict';

// Only report-relative WCL timestamps enter this module. All UI times are fight-relative ms.
const { codeFrom } = require('./wclTankEvents.cjs');
const filter = JSON.stringify('ability.id IN (1307612,1307635,1311611,1292403,1310763)');
const specific = f => f.encounterID === 3492 && f.difficulty === 5;
const reject = (status, message) => { throw Object.assign(Error(message), { reviewStatus:status }); };
function incomplete() { reject(502, 'WCL 返回的战斗记录不完整，请稍后重新读取。'); }
function visible(r) {
  if (r?.visibility !== 'public') reject(422, '报告不存在或没有设为公开。请检查 WCL 的报告权限。');
  return r;
}
function links(events, deaths) {
  const active = new Map(), rounds = [];
  for (const e of events) {
    if (e.skill !== 1311611) continue;
    if (e.type === 'applydebuff') {
      let round = rounds.at(-1);
      if (!round || e.t - round[0].t > 8000) rounds.push(round = []);
      const item = {id:e.id, t:e.t, end:null};
      round.push(item);
      active.set(e.id, item);
    } else if (e.type === 'removedebuff' && active.has(e.id)) {
      active.get(e.id).end = e.t;
      active.delete(e.id);
    }
  }
  return rounds.map(group => {
    const complete = group.length === 6 && new Set(group.map(x => x.id)).size === 6 &&
      group.every(x => x.end !== null && !deaths.some(d => d.id === x.id && Math.abs(d.t-x.end) <= 100));
    group.sort((a,b) => (a.end ?? Infinity) - (b.end ?? Infinity));
    return {group, spread:complete ? group[5].end - group[1].end : null};
  });
}

// A silent voice call cannot be recovered from WCL. Compare the same active people
// on both sides. Do not count the people who died in the window as having stopped.
function inferPause(duration, deaths, casts) {
  if (!casts?.length || deaths.length < 4) return null;
  const recent = deaths.filter(d => d.t >= duration-65000);
  const near = (t,from,to) => t>=from && t<to;
  const roster = new Map(casts);
  for (let t=Math.max(4000,Math.ceil((duration-60000)/500)*500);t<=duration-8000;t+=500) {
    const fallen = new Set(recent.filter(d => near(d.t,t-4000,t+12000)).map(d=>d.id));
    if (fallen.size < 4) continue;
    const lost = new Set(recent.filter(d => near(d.t,t-4000,t+4000)).map(d=>d.id));
    const group = [...roster].filter(([id,times]) => !lost.has(id) && times.some(at=>near(at,t-4000,t)));
    const before = group.length;
    if (before < 6) continue;
    const after = group.filter(([,times])=>times.some(at=>near(at,t,t+4000))).length;
    if (after*3 > before) continue;
    const rebound = [...roster.values()].filter(times=>times.some(at=>near(at,t+4000,t+8000))).length;
    if (rebound*2 >= before) continue;
    return {t,before,after,fallen:fallen.size};
  }
  return null;
}

async function readReport(query, code, head) {
  const fights = head.fights.filter(f => f.encounterID > 0 && f.kill === false);
  if (!fights.length) return {fights:[], players:[], skills:{}};
  if (fights.length > 60) reject(422, '单份报告支持最多 60 把灭团，请选用较短的一份公开报告。');
  const ids = fights.map(f => f.id);
  const specIds = fights.filter(specific).map(f => f.id);
  const skills = {}, roles = new Map(), byFight = new Map();
  const meta = await query(code, 'masterData(translate:false){actors(type:"Player"){id name subType} abilities{gameID name icon}}');
  if (!meta.masterData?.actors || !meta.masterData.abilities) incomplete();
  const {actors, abilities} = meta.masterData;
  const ability = new Map(abilities.map(a => [a.gameID,a]));
  const players = actors.filter(p => fights.some(f => f.friendlyPlayers.includes(p.id)));
  function recordSkill(id, fallback) {
    if (!Number.isSafeInteger(id)) return 0;
    const s = ability.get(id);
    const name = s?.name || fallback?.name || ('技能 ' + id);
    const icon = s?.icon || fallback?.abilityIcon || '';
    skills[id] = {name, icon:/^[a-z0-9_-]+\.jpg$/i.test(icon) ? icon.toLowerCase() : ''};
    return id;
  }
  // The Deaths table is capped at 200 rows, even when the query specifies a higher limit.
  // Split saturated ranges, never interpret a partial table as the whole night.
  async function deaths(batch) {
    const r = await query(code, 'd:table(dataType:Deaths,translate:false,fightIDs:['+batch+'])');
    const rows = r.d?.data?.entries;
    if (!Array.isArray(rows)) incomplete();
    if (rows.length >= 200) {
      if (batch.length === 1) incomplete();
      const mid = Math.floor(batch.length/2);
      await deaths(batch.slice(0,mid));
      return deaths(batch.slice(mid));
    }
    for (const row of rows) {
      if (!batch.includes(row.fight)) incomplete();
      byFight.get(row.fight).push(row);
    }
  }
  for (const id of ids) byFight.set(id, []);
  async function tables() {
    for (let i=0; i<ids.length; i+=8) await deaths(ids.slice(i,i+8));
  }
  // Group roles per fight, since one actor can change roles within a report.
  async function roster() {
    for (let n=0; n<ids.length; n+=10) {
      const group = ids.slice(n,n+10);
      const data = await query(code, group.map(id => 'f'+id+':playerDetails(fightIDs:['+id+'])').join(' '));
      for (const id of group) {
        const r = data['f'+id]?.data?.playerDetails;
        const map = {};
        for (const [key,role] of [['tanks','坦克'],['healers','治疗'],['dps','输出']]) {
          for (const p of r?.[key] || []) map[p.id] = role;
        }
        roles.set(id, map);
      }
    }
  }
  const relevant = new Map(specIds.map(id => [id, []]));
  async function eventPage(batch) {
    const batchIds = new Set(batch.map(f=>f.id));
    let start = batch[0].startTime;
    const end = batch.at(-1).endTime;
    for (let n=0; n<12; n++) {
      const r = await query(code,'e:events(fightIDs:['+batch.map(f => f.id)+'],startTime:'+start+',endTime:'+end+',filterExpression:'+filter+',limit:10000){data nextPageTimestamp}');
      if (!Array.isArray(r.e?.data)) incomplete();
      for (const e of r.e.data) {
        if (!batchIds.has(e.fight)) incomplete();
        if (([1307612,1311611].includes(e.abilityGameID) && ['applydebuff','removedebuff'].includes(e.type)) ||
            ([1307635,1292403,1310763].includes(e.abilityGameID) && e.type === 'damage' && !e.tick)) {
          relevant.get(e.fight).push(e);
        }
      }
      const next = r.e.nextPageTimestamp;
      if (next === null) return;
      if (!Number.isFinite(next) || next <= start) incomplete();
      if (next > end) return;
      start = next;
    }
    incomplete();
  }
  async function mechanics() {
    const all = fights.filter(specific);
    // WCL can return a final cursor before the last fight on long ranges.
    // Use explicit fight and time bounds, with at most two event requests in flight.
    for (let i=0; i<all.length; i+=12) {
      await Promise.all([all.slice(i,i+6),all.slice(i+6,i+12)].filter(group=>group.length).map(eventPage));
    }
  }
  const casts = new Map();
  async function castWindows() {
    // Optional context only. Never invent a cutoff when WCL lacks a cast series.
    const needed = fights.filter(f=>f.endTime-f.startTime>=12000);
    for (let n=0; n<needed.length; n+=8) {
      const group = needed.slice(n,n+8);
      const fields = group.map(f=>'f'+f.id+':graph(dataType:Casts,fightIDs:['+f.id+'],startTime:'+
        Math.max(f.startTime,f.endTime-65000)+',endTime:'+f.endTime+')').join(' ');
      let data;
      try { data = await query(code,fields); }
      catch (err) {
        if (err.reviewStatus || err.wclStatus === 422) throw err;
        return;
      }
      for (const f of group) {
        const series = data['f'+f.id]?.data?.series;
        if (!Array.isArray(series)) continue;
        const actors = series.filter(s=>f.friendlyPlayers.includes(s.id));
        if (!actors.every(s=>Array.isArray(s.data) && s.data.every(p=>Array.isArray(p) && Number.isFinite(p[0])))) continue;
        casts.set(f.id,actors.map(s=>[s.id,s.data.map(p=>p[0]-f.startTime)]));
      }
    }
  }
  await Promise.all([tables(), roster(), mechanics(), castWindows()]);
  const results = fights.map(f => {
    const start = f.startTime, duration = f.endTime-start;
    const friendly = new Set(f.friendlyPlayers);
    const ds = byFight.get(f.id).filter(d => friendly.has(d.id)).map(d => ({
      id:d.id, t:d.timestamp-start, skill:recordSkill(d.killingBlow?.guid,d.killingBlow),
      prior:(d.events || []).filter(e => e.type === 'damage' && e.targetID === d.id &&
        e.timestamp >= d.timestamp-5000 && e.timestamp <= d.timestamp).map(e => ({
        t:e.timestamp-start, skill:recordSkill(e.ability?.guid,e.ability), amount:e.amount
      })).sort((a,b) => a.t-b.t)
    })).sort((a,b) => a.t-b.t);
    const events = (relevant.get(f.id) || []).filter(e => friendly.has(e.targetID)).map(e => ({
      id:e.targetID, t:e.timestamp-start, skill:recordSkill(e.abilityGameID), type:e.type
    })).sort((a,b) => a.t-b.t);
    return {id:f.id, boss:f.name, difficulty:f.difficulty, pct:f.bossPercentage, duration,
      pause:inferPause(duration,ds,casts.get(f.id)),
      participants:[...friendly], roles:roles.get(f.id),
      phases:(f.phaseTransitions || []).filter(p=>Number.isFinite(p.startTime) && Number.isSafeInteger(p.id))
        .map(p => ({id:p.id, t:p.startTime-start})).sort((a,b)=>a.t-b.t),
      deaths:ds, special:specific(f), chains:links(events,ds),
      events:events.filter(e => e.type === 'damage' || e.skill === 1307612 && e.type === 'applydebuff')};
  });
  return {startTime:head.startTime, players:players.map(({id,name,subType}) => ({id,name,subType})), skills, fights:results};
}

function createReview({auth,body,query}) {
  const cache = new Map(), pending = new Map(), starts = [];
  async function ask(code, fields) {
    const data = await query('query($code:String!){reportData{report(code:$code){visibility '+fields+'}}}',{code},true);
    return visible(data?.reportData?.report);
  }
  return async function handle(req,res,headers) {
    const send = (status,output) => {
      res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
      res.end(JSON.stringify(output));
    };
    try {
      const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
      const user = token && await auth(token[1]);
      if (!user?.id) reject(401,'请先登录魔兽管家。');
      let code;
      try { code = codeFrom(JSON.parse(await body(req)).code); }
      catch { reject(400,'请粘贴公开 WCL 报告链接或 16 位编号。'); }
      const now = Date.now();
      while (starts.length && starts[0].at <= now-60000) starts.shift();
      if (starts.length >= 90 || starts.filter(s => s.uid === user.id).length >= 10)
        reject(429,'读取过于频繁，请稍等一分钟。');
      starts.push({at:now, uid:user.id});
      // Never serve cached data without a fresh public visibility check.
      const head = await ask(code,'startTime endTime fights(killType:Wipes){id name kill encounterID difficulty bossPercentage startTime endTime friendlyPlayers phaseTransitions{id startTime}}');
      if (!Array.isArray(head.fights)) incomplete();
      const key = [code,head.endTime,head.fights.length].join(':');
      for (const [k,c] of cache) if (c.until <= now) cache.delete(k);
      if (cache.has(key)) return send(200,cache.get(key).report);
      if (!pending.has(key)) {
        if (pending.size >= 3) reject(429,'当前读取的报告较多，请稍后再试。');
        const work = readReport(ask,code,head).then(report => {
          if (cache.size >= 12) cache.delete(cache.keys().next().value);
          cache.set(key,{report,until:Date.now()+180000});
          return report;
        }).finally(() => pending.delete(key));
        pending.set(key,work);
      }
      send(200,await pending.get(key));
    } catch (err) {
      const status = err.reviewStatus || ([422,429,504].includes(err.wclStatus) ? err.wclStatus : 502);
      send(status,{message:err.reviewStatus ? err.message : status === 429 ? 'WCL 读取额度暂时不足，请稍后再试。' :
        status === 422 ? '报告不存在或不可公开读取。' : '暂时无法读取完整 WCL 报告，请重新尝试。'});
    }
  };
}
module.exports = { createReview, readReport, inferPause };
