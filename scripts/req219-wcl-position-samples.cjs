'use strict';

// Reproduce the curated kill snapshot. Only anonymized role and coordinates are written.
// Recheck saved fights: node --env-file=.env scripts/req219-wcl-position-samples.cjs
// Append ranked kills: node --env-file=.env scripts/req219-wcl-position-samples.cjs --page 2 --count 8
const fs = require('node:fs/promises');
const path = require('node:path');
const { queryClient } = require('./req219-wcl-tank-events.cjs');
const { wclSpecId } = require('../js/wbRaidSpecs.js');
const defaultOutput = path.join(__dirname, '../design-plans/req219-tactics/formation-log-samples.js');
const prefix = 'window.FormationLogSamples = ';
// Every seventh position on the first speed rankings page, captured 2026-12-01.
// worldData.encounter(id:3492).fightRankings(difficulty:5,page:1)
const kills = [
  [1,'LPW3jycxvfVAprTD',37,813533,'CN'], [8,'p9rtRBqC7hJKv2Lw',16,201,'EU'],
  [15,'c9rL26aMxk4VZyRf',28,482249,'EU'], [22,'RgDcXqKdVnGwNz4J',53,605355,'EU'],
  [29,'hqr1wWYcabymLjGf',12,596680,'EU'], [36,'CPBYzZvNtcjJnDb7',13,773096,'EU'],
  [43,'z3tg7M9ry8VLdTkD',1,13321,'US'], [50,'xMHLp7cdfDJgB29R',13,646899,'EU'],
];
const rangeMs = 1000;
const meleeSpecs = new Set([71,72,70,255,259,260,261,251,252,263,269,103,577]);
const rangedSpecs = new Set([253,254,258,262,62,63,64,265,266,267,102,1480,1467,1473]);
const eggShield = 1299650, serpentBite = 1295905;
const centerY = 1553.67;

function rosterRows(details, ids) {
  const rows = new Map(ids.map(id => [id,'unknown']));
  for (const [group,list] of Object.entries(details)) {
    for (const p of list) {
      if (!rows.has(p.id)) continue;
      let role = 'unknown';
      if (group === 'tanks') role = 'tank';
      else if (group === 'healers') role = 'heal';
      else if (group === 'dps' && p.specs?.length === 1) {
        const spec = wclSpecId(p.type,p.specs[0].spec);
        if (meleeSpecs.has(spec)) role = 'melee';
        if (rangedSpecs.has(spec)) role = 'ranged';
      }
      rows.set(p.id,role);
    }
  }
  return rows;
}

async function eventRows(query, code, fightId, options) {
  let cursor = options.startTime;
  const events = [];
  for (;;) {
    const args = ['fightIDs:[' + fightId + ']','includeResources:true','limit:10000'];
    if (cursor != null) args.push('startTime:' + cursor);
    if (options.endTime != null) args.push('endTime:' + options.endTime);
    if (options.filter) args.push('filterExpression:' + JSON.stringify(options.filter));
    const page = (await query(code,'page:events(' + args.join(',') + '){data nextPageTimestamp}')).page;
    if (!Array.isArray(page?.data)) throw Error(code + ' 缺事件页。');
    events.push(...page.data);
    if (page.nextPageTimestamp == null || page.nextPageTimestamp > options.endTime) return events;
    if (page.nextPageTimestamp <= cursor) throw Error(code + ' 分页未推进。');
    cursor = page.nextPageTimestamp;
  }
}

// WCL advanced combat log resource coordinates are hundredths of a yard.
// Match the existing room geometry: local east = -WCL x, north = WCL y - room centre.
function xy(event) {
  if (!event || event.mapID !== 2610 || !Number.isFinite(event.x) || !Number.isFinite(event.y)) return null;
  const pos = [-event.x / 100, event.y / 100 - centerY];
  return Math.abs(pos[0]) <= 160 && Math.abs(pos[1]) <= 160 ? pos : null;
}
const coordinateOwner = event => event.resourceActor === 1 ? event.sourceID : event.resourceActor === 2 ? event.targetID : null;

function relativeToBoss(pos, boss) {
  const radius = Math.hypot(...boss);
  const [east,north] = [-boss[0]/radius, -boss[1]/radius];
  const [dx,dy] = [pos[0]-boss[0], pos[1]-boss[1]];
  return [dx*north-dy*east, dx*east+dy*north];
}

async function inspect(query, manifest) {
  const [rank,code,id,guild,region,page=1,sampledOn='2026-12-01'] = manifest;
  const r = await query(code,'visibility startTime masterData{actors(type:"NPC"){id gameID}} fights(fightIDs:[' + id + ']){id kill startTime endTime encounterID difficulty phaseTransitions{id startTime} friendlyPlayers} playerDetails(fightIDs:[' + id + '])');
  const fight = r.fights?.find(f => f.id === id && f.kill && f.encounterID === 3492 && f.difficulty === 5);
  if (!fight || r.visibility !== 'public') throw Error(code + ' 不是已核实的公开 M8 击杀。');
  const roles = rosterRows(r.playerDetails.data.playerDetails, fight.friendlyPlayers);
  const roster = {tank:0,heal:0,melee:0,ranged:0,unknown:0};
  for (const role of roles.values()) roster[role]++;
  const start = fight.startTime, end = fight.endTime;
  const phaseStart = id => fight.phaseTransitions.find(row => row.id === id)?.startTime;
  const p2 = phaseStart(2), inter = phaseStart(3), p3 = phaseStart(4);
  const mechanics = await eventRows(query,code,id,{
    startTime:start, endTime:end,
    filter:'ability.id IN (1299650,1295905) AND type IN ("cast","removebuff")',
  });
  const npc = new Map(r.masterData.actors.map(a => [a.id,a.gameID]));
  // 265644 also uses Hardened in P1. Only 268121 was verified as the shielded
  // Blightscale Spawn in these corridors. Do not silently include new variants.
  const shield = mechanics.find(e => e.abilityGameID === eggShield && e.type === 'removebuff' &&
    npc.get(e.targetID) === 268121 && e.timestamp >= p2 && e.timestamp < inter);
  const bites = mechanics.filter(e => e.abilityGameID === serpentBite && e.type === 'cast' &&
    npc.get(e.sourceID) === 257758 && e.timestamp >= p3);
  const samples = {};
  const marks = {clutch:shield, isle1:bites[0], isle2:bites[1]};
  for (const [key,e] of Object.entries(marks)) {
    if (!e) continue;
    const boss = key === 'clutch' ? null : xy(e);
    // Require observed caster coordinates, a plausible platform and distinct platforms per snapshot.
    if (key !== 'clutch' && (coordinateOwner(e) !== e.sourceID || !boss || Math.hypot(...boss) < 24)) continue;
    const tile = boss ? (boss[1] >= 0 ? 'n' : 's') + (boss[0] >= 0 ? 'e' : 'w') : null;
    if (key === 'isle2' && (!samples.isle1 || samples.isle1.tile === tile)) continue;
    const events = await eventRows(query,code,id,{startTime:e.timestamp-rangeMs,endTime:e.timestamp+rangeMs+1});
    const nearest = new Map();
    for (const record of events) {
      const actor = coordinateOwner(record), pos = xy(record), delta = Math.abs(record.timestamp-e.timestamp);
      if (!roles.has(actor) || !pos || !Number.isFinite(record.hitPoints) || record.hitPoints <= 0 || delta > rangeMs) continue;
      if (nearest.has(actor) && nearest.get(actor).delta <= delta) continue;
      nearest.set(actor,{pos,delta});
    }
    const points = [];
    for (const [actor,{pos}] of nearest) {
      const coords = boss ? relativeToBoss(pos,boss) : pos;
      points.push([roles.get(actor),...coords.map(n => Math.round(n*10)/10)]);
    }
    points.sort((a,b) => a[0].localeCompare(b[0]) || a[1]-b[1] || a[2]-b[2]);
    samples[key] = {at:e.timestamp-start, points, maxOffsetMs:Math.max(0,...[...nearest.values()].map(v => v.delta))};
    if (tile) samples[key].tile = tile;
  }
  console.log(rank,code,id,[...roles.values()].length,Object.entries(samples).map(([k,s])=>k+'='+s.points.length).join(' '));
  return {rank,page,sampledOn,code,id,guild,region,date:new Date(r.startTime+start).toISOString().slice(0,10),roster,samples,
    url:'https://www.warcraftlogs.com/reports/'+code+'#fight='+id};
}

function options(args) {
  let page, count, output=defaultOutput;
  for (let i=0;i<args.length;i+=2) {
    const name=args[i], value=args[i+1];
    if (!value || value.startsWith('--')) throw Error(name+' 缺少值。');
    if (name==='--out') output=path.resolve(value);
    else if ((name==='--page' || name==='--count') && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(+value)) {
      if (name==='--page') page=+value; else count=+value;
    } else throw Error('无效参数 '+name+'。');
  }
  if (count && (!page || count>50)) throw Error('--count 仅可与 --page 一起使用，每页最多 50 场。');
  return {page,count:count||8,output};
}

async function readSnapshot(file) {
  let raw;
  try { raw=(await fs.readFile(file,'utf8')).trim(); }
  catch(error) { if(error.code==='ENOENT') return null; throw error; }
  if (!raw.startsWith(prefix) || !raw.endsWith(';')) throw Error('现有文件未识别，保留原件。');
  const data=JSON.parse(raw.slice(prefix.length,-1));
  if (!Array.isArray(data.fights) || !data.fights.length) throw Error('快照没有足够的场次记录，保留原件。');
  return data;
}

async function fetchRankPage(page) {
  const {WCL_CLIENT_ID:id,WCL_CLIENT_SECRET:secret}=process.env;
  if(!id || !secret) throw Error('缺少现有 WCL 服务端配置。');
  async function request(route,headers,body) {
    const result=await fetch('https://www.warcraftlogs.com'+route,{method:'POST',headers,body,signal:AbortSignal.timeout(25000)});
    if(!result.ok) throw Error('WCL 排名页请求返回 '+result.status+'。');
    return result.json();
  }
  const auth=await request('/oauth/token',{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),
    'Content-Type':'application/x-www-form-urlencoded'},'grant_type=client_credentials');
  if(!auth.access_token) throw Error('WCL 授权失败。');
  const r=await request('/api/v2/client',{Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},
    JSON.stringify({query:'query($page:Int!){worldData{encounter(id:3492){fightRankings(difficulty:5,page:$page)}}}',variables:{page}}));
  const rows=r.data?.worldData?.encounter?.fightRankings?.rankings;
  if(!Array.isArray(rows) || r.errors?.length) throw Error('无法读取指定 WCL 速度榜。');
  return rows;
}

async function selectMore(page,count,existing) {
  const ranked=await fetchRankPage(page);
  const size=Math.min(count,ranked.length), accepted=[];
  const guilds=new Set(existing.map(f=>f.guild)), ids=new Set(existing.map(f=>f.code+'/'+f.id));
  const today=new Date().toISOString().slice(0,10);
  for(let n=0;n<size;n++) {
    const index=size===1?0:Math.round(n*(ranked.length-1)/(size-1));
    const row=ranked[index], guild=row.guild?.id, code=row.report?.code, id=row.report?.fightID;
    if(!guild || !code || !id || guilds.has(guild) || ids.has(code+'/'+id)) continue;
    accepted.push([(page-1)*50+index+1,code,id,guild,row.server?.region||'',page,today]);
    guilds.add(guild);
    ids.add(code+'/'+id);
  }
  return accepted;
}

async function update({page,count,output}) {
  const existing=await readSnapshot(output);
  const previous=existing?.fights || [];
  const manifest=previous.length ? previous.map(f=>[f.rank,f.code,f.id,f.guild,f.region,f.page,f.sampledOn]) : kills;
  let pending=manifest, fights=[];
  if(page) {
    if(!previous.length) throw Error('先用默认命令生成基线，或用 --out 指定已有快照副本。');
    pending=await selectMore(page,count,previous);
    if(!pending.length) { console.log('当前排名页没有新公会样本，保留现有快照。'); return; }
    fights=previous.slice();
  }
  const query=await queryClient();
  for (let i=0;i<pending.length;i+=2) fights.push(...await Promise.all(pending.slice(i,i+2).map(k => inspect(query,k))));
  const frames = {};
  for (const [key,label] of Object.entries({clutch:'双廊首次卵盾消失',isle1:'第一台毒蛇之咬施放完成',isle2:'第二台毒蛇之咬施放完成'})) {
    const points = fights.flatMap(f => f.samples[key]?.points || []);
    if (!points.length) continue;
    const span = Math.ceil(Math.max(10,...points.map(p => Math.max(Math.abs(p[1]),Math.abs(p[2]))))/10)*10;
    const arena = key === 'clutch';
    frames[key] = {label,windowMs:rangeMs,space:'world',bounds:[-span,span,-span,span],unit:'码',
      axisX:arena?'场地东西（东为正）':'面朝场心（右为正）',axisY:arena?'场地南北（北为正）':'向场心为正',
      originLabel:arena?'原主平台场心':'施法的乌拉特克'};
  }
  if (!frames.clutch || !frames.isle1) throw Error('有效机制窗口不足，保留现有快照。');
  const pages=[...new Set(fights.map(f=>f.page||1))].sort((a,b)=>a-b);
  const snapshotDate=fights.map(f=>f.sampledOn||'2026-12-01').sort().at(-1);
  const data = {source:'Warcraft Logs v2 · 史诗乌拉特克公开击杀',snapshotDate,
    selection:'从 WCL 史诗乌拉特克速度榜第 '+pages.join('、')+' 页按排名间隔取样，每个公会保留一场公开击杀，共 '+fights.length+' 个公会。仅代表入样速杀团。',
    method:'每场每个机制取前后各 1 秒内离触发时刻最近的一条存活玩家资源坐标，每人最多一个点。缺坐标或缺触发的样本不计入热区。第三、四台未纳入此快照。',
    frames,fights};
  const tmp = output+'.'+process.pid+'.tmp';
  try {
    await fs.writeFile(tmp,prefix+JSON.stringify(data)+';\n',{flag:'wx'});
    await fs.rename(tmp,output);
  } finally { await fs.rm(tmp,{force:true}); }
}
async function main() {
  const config=options(process.argv.slice(2)), lock=config.output+'.lock';
  const handle=await fs.open(lock,'wx');
  try { await update(config); } finally { await handle.close(); await fs.unlink(lock); }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
