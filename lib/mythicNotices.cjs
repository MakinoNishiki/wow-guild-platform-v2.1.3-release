'use strict';

// REQ-257 只读两站公开新闻。由外层任务调度，不读角色、不落库，不把正文带出本模块。
const FEEDS = {
  cn: 'https://wow.blizzard.cn/news/',
  us: 'https://worldofwarcraft.blizzard.com/en-us/news'
};
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ARTICLES = 3;
const lastHotfix = new Map();

async function readPage(href) {
  const response = await fetch(href, {
    signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store',
    headers: { Accept: 'text/html', 'User-Agent': 'WoWButler/1.0 (+https://wow.ddctl.com)' }
  });
  if (!response.ok || !/^text\/html\b/i.test(response.headers.get('content-type') || '') ||
      Number(response.headers.get('content-length')) > MAX_BYTES || !response.body) {
    await response.body?.cancel();
    throw Error('unavailable');
  }
  const chunks = [];
  let bytes = 0;
  for await (const part of response.body) {
    bytes += part.length;
    if (bytes > MAX_BYTES) throw Error('too large');
    chunks.push(part);
  }
  return Buffer.concat(chunks, bytes).toString('utf8')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, '');
}

function plain(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&(?:nbsp|#160|#x0*a0);/gi, ' ')
    .replace(/&(?:plus|#43|#x0*2b);/gi, '+').replace(/&(?:apos|#39|rsquo);/gi, "'")
    .replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

function candidates(region, page) {
  const cn = region === 'cn';
  const found = new Map();
  const blocks = cn ? /<a\b[^>]*>[\s\S]*?<\/a>/gi : /<article\b[^>]*>[\s\S]*?<\/article>/gi;
  let parsed = false;
  for (const [block] of page.matchAll(blocks)) {
    const raw = block.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    const heading = block.match(/<(?:div|h[1-5])\b[^>]*class=["'](?:list-title|NewsBlog-title|desc)(?:\s[^"']*)?["'][^>]*>([\s\S]*?)<\//i);
    if (!raw || !heading) continue;
    const title = plain(heading[1]).slice(0,160);
    if (!title) continue;
    let url;
    try { url = new URL(raw, FEEDS[region]); } catch { continue; }
    if (url.origin !== new URL(FEEDS[region]).origin || url.username || url.password) continue;
    const match = cn ? /^\/news\/(\d{5,12})(?:\/index\.html|\/?)$/.exec(url.pathname)
      : /^\/(?:en-us\/)?news\/(\d{5,12})\/([a-z0-9-]{1,180})\/?$/i.exec(url.pathname);
    if (!match) continue;
    parsed = true;
    const [, id, slug] = match;
    const key = cn ? title : slug;
    if (/经典怀旧|怀旧服|无限|classic|forever|wow-weekly/i.test(key)) continue;
    const hotfix = /在线修正|热修|^hotfixes-/i.test(key);
    if (!hotfix && !/大秘境|史诗钥石|地下城|内容更新|更新说明|赛季.{0,12}(调整|改动)|mythic-plus|mythic-keystone|content-update|patch-notes|dungeon/i.test(key)) continue;
    const href = cn ? FEEDS.cn + id + '/index.html' : FEEDS.us + '/' + id + '/' + slug;
    found.set(id, { region, title, href, hotfix });
  }
  if (!parsed) throw Error('unknown list');
  // 同一链接可能追加热修。即使掉出首页，仍在进程内保留最近两周的最新热修入口。
  const now = Date.now();
  const hotfix = [...found.values()].find(x => x.hotfix);
  if (hotfix) lastHotfix.set(region, { hotfix, seen: now });
  const last = lastHotfix.get(region);
  const rows = last && now - last.seen < 14 * 86400_000 ? [last.hotfix] : [];
  return rows.concat([...found.values()].filter(x => !x.hotfix)).slice(0, MAX_ARTICLES);
}

function detail(html) {
  const start = /<div\b[^>]*class=["']detail["'][^>]*>/i.exec(html);
  if (!start) throw Error('unknown article');
  const body = html.slice(start.index + start[0].length);
  let depth = 1;
  for (const tag of body.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += tag[0][1] === '/' ? -1 : 1;
    if (!depth) {
      const lines = body.slice(0, tag.index).split(/<\/?(?:li|p|h[1-6]|br|div|tr|hr)\b[^>]*>/i).map(plain).filter(Boolean);
      if (lines.length) return lines;
      break;
    }
  }
  throw Error('incomplete article');
}

const DUNGEON = /史诗钥石|大秘境|钥石地下城|毒牙祭坛|纳洛拉克的洞穴|诸王之眠|密谋小径|红玉新生法池|塞塔里斯神庙|夺目谷|虚空之痕竞技场|mythic\s*(?:\+|plus|keystone)|\bm\+|altar of fangs|den of nalorakk|kings['’] rest|murder row|ruby life pools|temple of sethraliss|blinding vale|voidscar arena/i;
const METRIC = /评分|算分|计分|得分|分数(?!值|量)|限时(?:要求|时间|标准)|时限|时间限制|限时目标|限时条件|计时器|限时时长|\b(?:rating|scores?|scoring|timers?|time limits?|par time)\b/i;
const CHANGE = /调整|更改|变更|改为|提高|上调|下调|减少|降低|延长|缩短|增加|重新计算|改动|修正|修复|现为|现在.{0,8}为|从.{1,22}到|\b(?:adjusted|adjusting|changed|changing|increased|increasing|decreased|reduced|extended|shortened|reworked|recalculated|fixed|corrected|updated|raised|lowered|now .{0,32}(?:was|calculated))\b/i;
const REWARD = /奖励|成就|头衔|称号|坐骑|门槛|达到|解锁|征服者|requirements?|rewards?|achievements?|earn the|titles?|unlock|mounts?|reach(?:ing)? (?:a )?(?:mythic\+ )?rating/i;
const NON_RULE = /(?:没有|不再|不会|并未|未作|未做|暂无).{0,10}(?:更改|改动|变更|调整|变化|影响)|不受影响|显示错误|显示问题|技能计时器|\b(?:unchanged|not (?:been )?(?:changed|adjusted|increased|reduced|extended)|no changes?|display issues?|(?:ability|cooldown) timers?)\b/i;

function hasChange(lines) {
  let context = 0;
  for (const line of lines) {
    if (DUNGEON.test(line) && line.length < 65 && !/[。.!！]$/.test(line)) context = 3;
    else if (context) context--;
    if ((!context && !DUNGEON.test(line)) || !METRIC.test(line)) continue;
    for (const sentence of line.split(/[。！？；;]|\.\s/)) {
      if (METRIC.test(sentence) && CHANGE.test(sentence) && !REWARD.test(sentence) && !NON_RULE.test(sentence)) return true;
    }
  }
  return false;
}

async function checkRegion(region) {
  const source = {region, ok: true, articles: 0};
  const alerts = [];
  try {
    const rows = candidates(region, await readPage(FEEDS[region]));
    for (const {title, href} of rows) {
      try {
        const lines = detail(await readPage(href));
        source.articles++;
        if (hasChange(lines)) alerts.push({region, title, href});
      } catch { source.ok = false; }
    }
  } catch { source.ok = false; }
  return {source, alerts};
}

async function checkNotices() {
  const results = await Promise.all(Object.keys(FEEDS).map(checkRegion));
  return {checkedAt: new Date().toISOString(), sources: results.map(x => x.source), alerts: results.flatMap(x => x.alerts)};
}

module.exports = { checkNotices };
