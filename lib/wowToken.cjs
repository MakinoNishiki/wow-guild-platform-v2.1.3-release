'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const OFFICIAL_URL = 'https://webapi.blizzard.cn/wow-armory-server/api/wow-token-price';
const BACKUP_URL = 'https://wowdata.top/wowtoken_retail';
const MARKETS = Object.freeze(['wow_mainline', 'wow_classic', 'wow_classictrr', 'wow_classicann']);
const HOURS = Object.freeze([1, 6, 24, 168, 720]);
const RETAIL = 'wow_mainline';
const MINUTE = 60_000;
const SAMPLE_INTERVAL = 5 * MINUTE;
const RETRY_DELAYS = [MINUTE, 2 * MINUTE, SAMPLE_INTERVAL];
const DAY = 24 * 60 * MINUTE;
const RETENTION = 30 * DAY;
const FRESH = 15 * MINUTE;
const EXPIRE = 30 * MINUTE;
const MAX_POINTS = RETENTION / MINUTE + 1;
const MAX_BYTES = 10 * 1024 * 1024;
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

// The same public page also contains Taiwan, US and Classic prices.
function readRetailChina(html) {
  const groups = html.split(/<div\s+class=["']?tokenprices-(retail|classic)["']?\s*>/i);
  const start = groups.indexOf('retail');
  if (start < 0 || start !== groups.lastIndexOf('retail')) throw new Error('Missing or ambiguous retail market');
  const regionPrice = /<div\s+class=["']?tokenprices-region["']?\s*>\s*cn\s*<\/div>\s*<div\s+class=["']?tokenprices-price["']?\s*>\s*<a\s+href=["']?\/wowtoken_retail["']?\s*>\s*([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)\s*<\/a>/gi;
  const matches = [...groups[start + 1].matchAll(regionPrice)];
  if (matches.length !== 1) throw new Error('Missing or ambiguous CN price');
  const gold = Number(matches[0][1].replaceAll(',', ''));
  if (!Number.isSafeInteger(gold)) throw new Error('Invalid gold amount');
  return gold;
}

async function request(url, accept) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    redirect: 'error',
    headers: { Accept: accept }
  });
  if (!response.ok) throw new Error('Quotation source unavailable');
  return response;
}

async function fetchOfficial() {
  return (await request(OFFICIAL_URL, 'application/json')).json();
}

async function fetchBackup() {
  const response = await request(BACKUP_URL, 'text/html');
  return readRetailChina(await response.text());
}

// last_success_at 是官方秒数。相同时间的矛盾报价和倒退的时间都不能改写已记录的点。
function officialPoint(list, market, latest, time) {
  const rows = list.filter(row => row?.server_version === market);
  const row = rows[0];
  if (rows.length !== 1 || row.available !== true || row.stale !== false || row.price_unit !== 'gold' ||
      !positiveInteger(row.price) || !positiveInteger(row.last_success_at)) return null;
  const at = row.last_success_at * 1000;
  if (at > time + MINUTE || time - at >= EXPIRE) return null;
  if (latest && (at < latest.at || (at === latest.at && row.price !== latest.gold))) return null;
  return { at, gold: row.price };
}

// 只存限量的官方样本。每次启动先恢复，再用本轮读取结果更新。备用价只留在内存。
async function restoreHistory(file, history, time) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Invalid history file');
  const saved = JSON.parse(await fs.readFile(file, 'utf8'));
  if (saved?.version !== 1 || !saved.markets) throw new Error('Unknown history format');
  for (const market of MARKETS) {
    const points = saved.markets[market];
    if (!Array.isArray(points)) continue;
    const samples = history.markets[market];
    for (const point of points.slice(-MAX_POINTS)) {
      if (!positiveInteger(point?.at) || !positiveInteger(point.gold) || point.at < time - RETENTION ||
          point.at > time + MINUTE || point.at <= (samples.at(-1)?.at ?? 0)) continue;
      samples.push({ at: point.at, gold: point.gold });
    }
    const latest = samples.at(-1);
    const readAt = saved.readAt?.[market];
    if (latest && positiveInteger(readAt) && readAt >= latest.at - MINUTE && readAt <= time + MINUTE &&
        readAt - latest.at < EXPIRE) history.readAt[market] = readAt;
  }
}

async function saveHistory(file, history) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temp, JSON.stringify(history), { flag: 'wx', mode: 0o600 });
    await fs.rename(temp, file);
  } catch (error) {
    if (error.code !== 'EEXIST') await fs.unlink(temp).catch(() => {});
    throw error;
  }
}

function createTokenMarket({
  load = fetchOfficial, loadFallback = fetchBackup, now = Date.now, historyFile, readOnly = false, warn = console.warn
} = {}) {
  const history = { version: 1, markets: Object.fromEntries(MARKETS.map(key => [key, []])), readAt: {} };
  const failed = new Set();
  let nextCheck = 0, retry = 0, pending, backup;
  let restore = Boolean(historyFile), dirty = false;

  async function refreshBackup(time) {
    if (backup && time - backup.readAt < SAMPLE_INTERVAL) return;
    try {
      const gold = await loadFallback();
      if (!positiveInteger(gold)) throw new Error('Invalid backup price');
      backup = { gold, readAt: now(), stale: false };
    } catch {
      if (backup) backup.stale = true;
    }
  }

  async function refresh() {
    const startedAt = now();
    if (restore) {
      restore = false;
      try {
        await restoreHistory(historyFile, history, startedAt);
      } catch (error) {
        if (error.code !== 'ENOENT') warn('[时光徽章] 历史读取失败，重新采样', error.code || error.name);
      }
    }
    let list = null;
    try {
      const result = await load();
      if (result?.code === 0 && Array.isArray(result.data?.list)) list = result.data.list;
    } catch { /* 网络故障时优先沿用尚新的官方报价。 */ }

    const time = now();
    failed.clear();
    for (const market of MARKETS) {
      const samples = history.markets[market];
      const latest = samples.at(-1);
      const point = list && officialPoint(list, market, latest, time);
      if (!point || time - point.at >= FRESH) failed.add(market);
      if (point) {
        if (point.at !== latest?.at) samples.push(point);
        history.readAt[market] = time;
        dirty = true;
      }
      if (samples.length > MAX_POINTS || samples[0]?.at < time - RETENTION) {
        history.markets[market] = samples.filter(sample => sample.at >= time - RETENTION).slice(-MAX_POINTS);
        dirty = true;
      }
    }

    const latest = history.markets[RETAIL].at(-1);
    if (!failed.has(RETAIL)) backup = null;
    else if (list || !latest || time - latest.at >= FRESH || backup) await refreshBackup(time);

    if (historyFile && dirty && !readOnly) {
      try {
        await saveHistory(historyFile, history);
        dirty = false;
      } catch (error) {
        warn('[时光徽章] 历史写入失败，下次重试', error.code || error.name);
      }
    }
    // 从发起时计时，避免后台每分钟巡检时因响应耗时多等一轮。
    nextCheck = startedAt + (failed.size ? RETRY_DELAYS[retry] : SAMPLE_INTERVAL);
    retry = failed.size ? Math.min(retry + 1, RETRY_DELAYS.length - 1) : 0;
  }

  async function read(market = RETAIL, hours = 24) {
    if (!MARKETS.includes(market) || !HOURS.includes(hours)) return null;
    if (!pending && now() >= nextCheck) pending = refresh().finally(() => { pending = null; });
    if (pending) await pending;
    const time = now();
    const samples = history.markets[market]
      .filter(sample => sample.at >= time - hours * 60 * MINUTE && sample.at <= time + MINUTE)
      .map(sample => ({ ...sample }));
    const latest = samples.at(-1);
    if (market === RETAIL && backup && time - backup.readAt < FRESH) {
      return { market, samples, source: 'wowdata', sourceAt: null, ...backup };
    }
    if (!latest) return null;
    if (time - latest.at >= EXPIRE) {
      return { market, samples, source: null, sourceAt: null, gold: null, readAt: null, stale: true };
    }
    return { market, samples, source: 'official', sourceAt: latest.at, gold: latest.gold,
      readAt: history.readAt[market] ?? null, stale: failed.has(market) || time - latest.at >= FRESH };
  }

  return { read };
}

module.exports = { createTokenMarket, readRetailChina, SAMPLE_INTERVAL, MINUTE, DAY, MARKETS, HOURS };
