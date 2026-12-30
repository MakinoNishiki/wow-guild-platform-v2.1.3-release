'use strict';

// REQ-257 权限：访客只读 Raider.IO 公开数据。只解析英雄榜路径，绝不访问输入的网址。
// 不读本站账号，查询不写数据库或日志，不把 cookies、角色链接等转发给第三方。
const ORIGIN = 'https://raiderio.com';
const REGIONS = ['cn', 'us', 'eu', 'kr', 'tw', 'world'];
const MIN = 60_000;
const DAY = 1440 * MIN;
const BODY_LIMIT = 2048;
const catalog = require('./mythicSeasons.cjs');
const SEASON = catalog.live;

function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}
const invalid = () => fail(400, 'INVALID_ARMORY', '请粘贴魔兽世界官网英雄榜角色链接，包含服务器和角色名。');
const badSource = () => fail(502, 'UNAVAILABLE', 'Raider.IO 暂时没有返回可用数据，请稍后重试或手动填写。');
const busy = () => fail(429, 'RATE_LIMIT', '查询较频繁，请稍后再试。');
const changed = () => fail(409, 'SEASON_CHANGED', '赛季或副本池已变更，请等待本赛季计分规则核对。');
const iso = t => new Date(t).toISOString();
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? iso(Date.parse(value)) : null;
const rank = n => Number.isSafeInteger(n) && n > 0 ? n : null;
const validScore = n => Number.isFinite(n) && n >= 0 && n <= 10000;

// 与 js/app.js parseArmoryUrl 的国服 hash、character-profile 和区域路径兼容。
// 此处是服务端边界，必须额外限制官方域名、字段、区域和可选尾部页面。
function parseArmory(raw) {
  if (typeof raw !== 'string' || raw.length > 1024 || /[\0-\x1f\\]/.test(raw.trim())) throw invalid();
  if (!/^https?:\/\/[^/]/i.test(raw.trim())) throw invalid();
  let url, parts;
  try {
    url = new URL(raw.trim());
    // BUG-202 国服新版把服务器和角色名放在 #/ 后，只接受这一个官网路由。
    const fragment = url.hash.split('?')[0];
    if (url.hostname === 'wow.blizzard.cn' && /^\/worldsoul\/armory\/?$/.test(url.pathname)) {
      const match = /^#\/([^/]+)\/([^/]+)\/?$/.exec(fragment);
      if (!match) throw invalid();
      parts = ['character', decodeURIComponent(match[1]), decodeURIComponent(match[2])];
    } else {
      const hashPath = /^#\/?[^/]+\/[^/]+/.test(fragment) ? fragment.slice(1) : '';
      parts = (url.pathname + '/' + hashPath).split('/').filter(Boolean).map(decodeURIComponent);
    }
  } catch { throw invalid(); }
  const cn = ['wow.blizzard.cn', 'worldofwarcraft.blizzard.cn', 'www.battlenet.com.cn'].includes(url.hostname);
  if ((!cn && url.hostname !== 'worldofwarcraft.blizzard.com') ||
      !['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password) throw invalid();
  if (parts[0] === 'wow') parts.shift();
  let locale = '';
  if (/^[a-z]{2}-[a-z]{2}$/i.test(parts[0])) locale = parts.shift().slice(-2).toLowerCase();
  if (!['character', 'character-profile'].includes(parts.shift())) throw invalid();
  let region = cn ? 'cn' : ({ us: 'us', mx: 'us', br: 'us', gb: 'eu', ru: 'eu', de: 'eu',
    fr: 'eu', it: 'eu', es: 'eu', tw: 'tw', kr: 'kr' })[locale];
  const explicit = parts[0]?.toLowerCase();
  if (parts.length >= 3 && REGIONS.includes(explicit)) region = parts.shift().toLowerCase();
  if (!REGIONS.includes(region) || region === 'world' || (region === 'cn') !== cn) throw invalid();
  const [realm, name, section] = parts;
  if (parts.length < 2 || parts.length > 3 || (section && !['mythic-keystone', 'mythic-plus', 'achievements',
    'collections', 'pvp', 'reputation', 'raids', 'dungeons', 'professions'].includes(section))) throw invalid();
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\u2019-]{0,62}[\p{L}\p{M}\p{N}]$|^[\p{L}\p{N}]$/u.test(realm) ||
      !/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(name)) throw invalid();
  return { region, realm, name };
}

async function readArmory(req, search=false) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw fail(415, 'BAD_TYPE', '请使用 JSON 提交查询。');
  }
  const large = () => fail(413, 'BODY_TOO_LARGE', '查询内容过长。');
  if (Number(req.headers['content-length']) > BODY_LIMIT) throw large();
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw large();
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw invalid(); }
  if (search) return require('./mythicDirectory.cjs').parseSearch(body);
  if (!body || Object.keys(body).some(key=>key!=='url' && key!=='season')) throw invalid();
  const config=context(body.season===undefined?SEASON:body.season);
  return {...parseArmory(body.url),season:config.id};
}

function activeDungeons(source, now, config) {
  if (!Array.isArray(source?.seasons)) throw badSource();
  const current = config.archive ? source.seasons.find(s=>s.is_main_season && s.slug===config.id && Date.parse(s.ends?.cn)<=now) : source.seasons.filter(s => s?.is_main_season === true &&
    Date.parse(s.starts?.cn) <= now && Date.parse(s.ends?.cn) > now)
    .sort((a, b) => Date.parse(b.starts.cn) - Date.parse(a.starts.cn))[0];
  const mismatch=()=>{ blockedPools.add(config.id); throw changed(); };
  if (!current || current.slug !== config.id || current.dungeons?.length !== config.dungeons.length) mismatch();
  const pool = config.dungeons.map(d => {
    const row = current.dungeons.find(x => x.challenge_mode_id === d.id && x.slug === d.slug);
    if (!row || !rank(row.keystone_timer_seconds)) mismatch();
    return { ...d, timerMs: row.keystone_timer_seconds * 1000 };
  });
  const future = source.seasons.filter(s => s?.is_main_season && Date.parse(s.starts?.cn) > now);
  blockedPools.delete(config.id);
  const until = config.archive ? Infinity : Math.min(Date.parse(config.until),Date.parse(current.ends.cn), ...future.map(s => Date.parse(s.starts.cn)));
  return { pool, until };
}

function summary(source, region, config) {
  const rows = Array.isArray(source?.populations) ? source.populations.filter(row => row?.key === 'overall') : [];
  const combined = rows.filter(row => row.faction === 'all');
  const all = combined.length===1 ? combined[0] : rows.length===1 && rows[0].faction==null ? rows[0] : null;
  if (source?.season !== config.cutoff || source?.region !== region || !all || !date(source.updatedAt)) throw badSource();
  const score = all.titleContext?.cutoffScore;
  // 前 0.1% 与头衔参考的尾部人数取整不同，按基点读取，不凭人口反算。
  function percentile(bps) {
    if (!Array.isArray(all.percentiles)) return null;
    const matches=all.percentiles.filter(p=>p && (p.percentileBps==null ? p.percentile===bps/100 : p.percentileBps===bps));
    const point=matches[0];
    if (matches.length!==1 || (point.percentile!=null && point.percentile!==bps/100) ||
        !validScore(point.cutoffScore) || point.cutoffScore<=0) return null;
    return {score:point.cutoffScore, rank:rank(point.tailSize)};
  }
  // 全球汇总有分位数，没有头衔参考。
  const cutoff = region !== 'world' && validScore(score) && score > 0 ? score : null;
  const snapshotDate=/^\d{4}-\d\d-\d\d$/.test(source.snapshotDate)?source.snapshotDate:null;
  if (config.archive && !snapshotDate) throw badSource();
  return { snapshotDate,updatedAt: date(source.updatedAt), population: rank(all.population), cutoff,
    one:percentile(100), tenth:percentile(10),
    cutoffRank: cutoff == null ? null : rank(all.titleContext.tailSize) };
}

function projectProfile(src, query, pool, config) {
  if (src?.region !== query.region || typeof src.name !== 'string' ||
      src.name.normalize().toLowerCase() !== query.name.normalize().toLowerCase() ||
      !Array.isArray(src.mythic_plus_scores_by_season) || !Array.isArray(src.mythic_plus_best_runs)) throw badSource();
  const current = src.mythic_plus_scores_by_season.find(s => s.season === config.id);
  if (!current && src.mythic_plus_scores_by_season.length) throw fail(502, 'INCOMPLETE', '未返回所选赛季的角色成绩。');
  if (!current || (current.scores?.all === 0 && !src.mythic_plus_best_runs.length)) {
    throw fail(404, 'NO_RUNS', '该角色本赛季还没有公开的大秘境成绩，可先手动试算。');
  }
  const score = current.scores?.all;
  if (!validScore(score)) throw badSource();
  const best = new Map();
  for (const row of src.mythic_plus_best_runs) {
    const d = pool.find(d => d.id === row?.map_challenge_mode_id);
    if (!d || !rank(row.mythic_level) || !validScore(row.score) || !rank(row.clear_time_ms)) throw badSource();
    if (best.has(d.id) && best.get(d.id).score >= row.score) continue;
    const timerMs = rank(row.par_time_ms) || d.timerMs;
    best.set(d.id, { id: d.id, level: row.mythic_level, score: row.score, durationMs: row.clear_time_ms,
      timerMs, completedAt: date(row.completed_at), inTime: row.clear_time_ms <= timerMs });
  }
  // 不用缺失的单本成绩替角色规划。总分与单本分别舍入到 0.1，允许八本最大舍入差。
  const runs = [...best.values()];
  if (Math.abs(runs.reduce((n, r) => n + r.score, 0) - score) > 0.451) {
    throw fail(502, 'INCOMPLETE', '角色总分与各本成绩尚未同步，请稍后重试或手动填写。');
  }
  const ranks = config.archive ? null : src.mythic_plus_ranks?.overall;
  const href = new URL(src.profile_url);
  if (!['raider.io', 'raiderio.com'].includes(href.hostname) || href.protocol !== 'https:' || href.port ||
      !href.pathname.startsWith('/characters/' + query.region + '/')) throw badSource();
  const realm = /\p{Script=Han}/u.test(query.realm) ? query.realm : src.realm;
  return { season:config.id, name: src.name, cls:require('./mythicDirectory.cjs').className(src.class), region: query.region, realm: typeof realm === 'string' ? realm : query.realm,
    score, runs, ranks: config.archive ? null : { world: rank(ranks?.world), region: rank(ranks?.region), realm: rank(ranks?.realm) },
    href: ORIGIN + href.pathname, updatedAt: date(src.last_crawled_at) };
}

async function readSource(path) {
  try {
    const res = await fetch(ORIGIN + '/api/v1/' + path, {
      headers: { Accept: 'application/json', 'User-Agent': 'WoWButler/1.0 (+https://wow.ddctl.com)' },
      signal: AbortSignal.timeout(6500), redirect: 'error'
    });
    if (res.status === 429) throw busy();
    if (!res.headers.get('content-type')?.includes('application/json')) throw badSource();
    const data = await res.json();
    if (!res.ok) {
      if (path.startsWith('characters/')) {
        if (res.status === 403 || /private|hidden/i.test(data?.message)) {
          throw fail(403, 'PRIVATE', '该角色资料未公开，请手动填写。');
        }
        if (res.status === 400 || res.status === 404) {
          throw fail(404, 'NOT_FOUND', '未找到公开角色，请核对服务器和角色名，或手动填写。');
        }
      }
      throw badSource();
    }
    return data;
  } catch (e) {
    if (e.status) throw e;
    if (['AbortError', 'TimeoutError'].includes(e.name)) {
      throw fail(504, 'TIMEOUT', '读取 Raider.IO 超时，请稍后再试。');
    }
    throw badSource();
  }
}

// 限制整站真实请求数，热门角色共用一次回源。缓存全部在进程内，过期角色不作兜底。
const pending = new Map();
const entries = new Map();
const budget = [];
function remember(key, value) {
  entries.delete(key);
  if (entries.size >= 256) entries.delete([...entries.keys()].find(k => k.startsWith('character:')));
  entries.set(key, value);
  if (key.startsWith('character:')) {
    setTimeout(() => {
      if (entries.get(key) === value) entries.delete(key);
    }, value.error ? 30_000 : 5 * MIN).unref();
  }
}

async function cached(key, ttl, staleFor, read) {
  const now = Date.now();
  const profile = key.startsWith('character:');
  const old = entries.get(key);
  if (old?.retry > now && old.error) throw old.error;
  if (old && old.at + ttl > now) return old;
  if (old?.retry > now && old.at + staleFor > now) return { ...old, stale: true };
  if (pending.has(key)) return pending.get(key);
  while (budget.length && budget[0] + MIN <= now) budget.shift();
  const full = pending.size >= (profile ? 12 : 20);
  const job = Promise.resolve().then(() => {
    if (full || budget.length >= (profile ? 80 : 90)) throw busy();
    budget.push(now);
    return read();
  }).then(data => {
    const result = { data, at: Date.now(), stale: false };
    remember(key, result);
    return result;
  }).catch(err => {
    const error = err.status ? err : badSource();
    if (old?.at + staleFor > now && error.code !== 'SEASON_CHANGED') {
      remember(key, { ...old, retry: now + MIN });
      return { ...old, stale: true };
    }
    remember(key, { error, retry: now + 30_000 });
    throw error;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

const audit = catalog.createAudit();
const scoringChange=()=>fail(409,'SCORING_CHANGED','多个副本的限时分与公式不符，已暂停该赛季试算，等待复核。');
const assertRules=id=>{ if (audit.report(id).blocked) throw scoringChange(); };
function context(id) {
  const config=catalog.byId(id);
  if (!config) throw fail(400,'BAD_SEASON','请选择支持的赛季。');
  return config;
}
async function dungeonPool(config) {
  const now=Date.now(), id=config.id, key='pool:'+id;
  assertRules(id);
  if (entries.get(key)?.data?.until<=now) entries.delete(key);
  if (!config.archive && (now<Date.parse(config.start) || now>=Date.parse(config.until))) throw changed();
  try {
    const result=await cached(key, config.archive?DAY:60*MIN, config.archive?2*DAY:2*60*MIN, async()=>{
      const data=await readSource('mythic-plus/static-data?expansion_id=11');
      return activeDungeons(data,Date.now(),config);
    });
    if (Date.now()>=result.data.until) throw changed();
    return { data:result.data.pool, stale:result.stale, checkedAt:iso(result.at), until:result.data.until };
  } catch (e) {
    if (e.code==='SEASON_CHANGED') throw changed();
    // 已经核实过的赛季切换，不允许下一次断网时重新启用旧规则。
    if (blockedPools.has(id)) throw changed();
    return { data:config.dungeons, stale:true, checkedAt:null, until:config.archive?Infinity:Date.parse(config.until) };
  }
}

const blockedPools=new Set();
async function getRegion(region, config) {
  const base = { region,
    href: ORIGIN + '/mythic-plus/cutoffs/' + config.cutoff + '/' + region,
    ranksHref: ORIGIN + '/mythic-plus-character-rankings/' + config.id + '/' + region + '/all/all/0' };
  try {
    const path = 'mythic-plus/cutoff-analysis/summary?region=' + region + '&season=' + config.cutoff;
    const result = await cached('cutoff:'+config.id+':' + region, config.archive?DAY:10*MIN, config.archive?2*DAY:120*MIN,
      async () => summary(await readSource(path), region, config));
    return { ...base, ...result.data, fetchedAt: iso(result.at), stale: result.stale };
  } catch {
    return { ...base, updatedAt: null, population: null, one:null, tenth:null, cutoff: null, cutoffRank: null, fetchedAt: null, stale: true };
  }
}

async function overview(config) {
  const [pool, regions] = await Promise.all([dungeonPool(config), Promise.all(REGIONS.map(region=>getRegion(region,config)))]);
  assertRules(config.id);
  return { season:config.id, seasonName:config.name, archive:config.archive, seasons:catalog.list,
    revision:catalog.revision(config.id), poolCheckedAt:pool.checkedAt,
    validUntil:config.archive?null:iso(pool.until),
    audit:audit.report(config.id), dungeons:pool.data, regions,
    stale:pool.stale || regions.some(row=>row.stale) };
}

async function profile(query) {
  const {region,realm,name}=query, config=context(query.season);
  const key='character:'+ [config.id,region,realm,name].join('/').toLowerCase().normalize();
  const pool=await dungeonPool(config);
  const result=await cached(key,5*MIN,0,async()=>{
    // 不用 previous，源站可能返回上季总分配当季副本。历史赛季没有可验证的个人名次。
    const fields='mythic_plus_scores_by_season:'+config.id+',mythic_plus_best_runs:'+config.id+
      (config.archive?'':',mythic_plus_ranks');
    const params=new URLSearchParams({region,realm,name,fields});
    const src=await readSource('characters/profile?'+params);
    const record=projectProfile(src,query,pool.data,config);
    audit.observe(config.id,record.runs);
    return record;
  });
  assertRules(config.id);
  if (Date.now()>=pool.until) throw changed();
  return { ...result.data,audit:audit.report(config.id), stale:pool.stale, fetchedAt:iso(result.at) };
}

// Separate burst limit for local directory scans. No search terms or client IDs enter this budget.
let searchCredit=30, lastSearch=Date.now();
function consumeSearchCredit(){
  const now=Date.now();
  searchCredit=Math.min(30,searchCredit+Math.max(0,now-lastSearch)/100);
  lastSearch=now;
  if(searchCredit<1)throw busy();
  searchCredit--;
}
async function handleMythicPlanner(req, res, pathname, searchDirectory) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff' };
  try {
    const overviewPath = pathname === '/api/mythic-planner/overview';
    const searchPath=pathname==='/api/mythic-planner/search' && typeof searchDirectory==='function';
    if (!overviewPath && !searchPath && pathname !== '/api/mythic-planner/profile') throw fail(404, 'NOT_FOUND', '无此接口。');
    headers.Allow = overviewPath ? 'GET' : 'POST';
    if (req.method !== headers.Allow) throw fail(405, 'BAD_METHOD', '请求方式不支持。');
    const query = new URL(req.url,'http://localhost').searchParams;
    if (query.size && (!overviewPath || query.size!==1 || !query.has('season'))) throw fail(400,'BAD_QUERY','请检查赛季参数。');
    let result;
    if (searchPath) {
      const input=await readArmory(req,true);
      consumeSearchCredit();
      result=await searchDirectory(input);
    } else if (overviewPath) {
      result=await overview(context(query.get('season')??SEASON));
      result.directoryEnabled=typeof searchDirectory==='function';
    } else {
      result=await profile(await readArmory(req));
    }
    res.writeHead(200, headers);
    res.end(JSON.stringify(result));
  } catch (e) {
    req.resume();
    const err = e.status ? e : badSource();
    if (err.status === 429) headers['Retry-After'] = '60';
    res.writeHead(err.status, headers);
    res.end(JSON.stringify({error:err.message,code:err.code,seasons:catalog.list}));
  }
}

module.exports = { handleMythicPlanner };
