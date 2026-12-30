'use strict';

// node --test test/mythic-planner-api.test.cjs
// 只用合成角色，通过本机 HTTP 走实际路由。拦截所有外部请求，不接触真实玩家。
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const wire = global.fetch;
const season = 'season-mn-2';
const url = 'https://wow.blizzard.cn/character/#/虚构服/测试甲';
const dungeons = [
  [588,'altar-of-fangs'],[586,'den-of-nalorakk'],[249,'kings-rest'],[587,'murder-row'],
  [399,'ruby-life-pools'],[250,'temple-of-sethraliss'],[584,'the-blinding-vale'],[585,'voidscar-arena']
].map(([challenge_mode_id, slug]) => ({ challenge_mode_id, slug, keystone_timer_seconds: 1800 }));
const updatedAt = '2026-12-28T06:00:00.000Z';
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json' }
});

function seasonData() {
  const active = { slug: season, is_main_season: true, starts: { cn: '2026-08-19T23:00:00Z' },
    ends: { cn: '2030-01-01T00:00:00Z' }, dungeons: [...dungeons].reverse() };
  return { seasons: [{ ...active, slug: 'season-mn-3', starts: { cn: '2027-02-24T23:00:00Z' } }, active] };
}
function fakeProfile(p) {
  const region = p.get('region');
  return {
    name: p.get('name'), realm: 'Imaginary', region, last_crawled_at: updatedAt,
    profile_url: 'https://raiderio.com/characters/' + region + '/imaginary/' + p.get('name'),
    account: 'sensitive', mythic_plus_scores_by_season: [{ season, scores: { all: 770.1 } }],
    mythic_plus_ranks: { overall: { world: 102, region: 23, realm: 4 } },
    mythic_plus_best_runs: [300, 380, 390].map((score, i) => ({
      map_challenge_mode_id: i < 2 ? 585 : 399, mythic_level: 10 + i,
      completed_at: updatedAt, clear_time_ms: 1650000 + i * 100000, par_time_ms: 1800999, score
    }))
  };
}
function upstream(u) {
  if (u.pathname.endsWith('/static-data')) return json(seasonData());
  if (u.pathname.endsWith('/profile')) return json(fakeProfile(u.searchParams));
  const region = u.searchParams.get('region');
  return json({ region, season, updatedAt, populations: [
    { key: 'other', population: 301 },
    { key: 'overall', population: 12004, titleContext: { cutoffScore: region === 'cn' ? 4000.01 : 3999, tailSize: 12 } }
  ] });
}

async function fixture(t, callback = upstream) {
  const file = require.resolve('../lib/mythicPlanner.cjs');
  delete require.cache[file];
  const { handleMythicPlanner } = require(file);
  const server = http.createServer((req, res) => handleMythicPlanner(req, res, req.url.split('?')[0]));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const start = Date.parse('2026-12-29T07:00:00.000Z');
  let now = start;
  const before = Date.now;
  const calls = [];
  Date.now = () => now;
  global.fetch = async (input, options) => {
    const u = new URL(input);
    assert.equal(u.origin, 'https://raiderio.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Cookie, undefined);
    calls.push(u);
    return callback(u);
  };
  t.after(() => {
    global.fetch = wire;
    Date.now = before;
    server.closeAllConnections?.();
    server.close();
  });
  const request = async (path = 'overview', opts = {}) => {
    const res = await wire('http://127.0.0.1:' + server.address().port + '/api/mythic-planner/' + path, opts);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, body: await res.json() };
  };
  const post = (link = url) => request('profile', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: 'secret=example' }, body: JSON.stringify({ url: link }) });
  return { request, post, calls, pass: minutes => { now += minutes * 60_000; } };
}


test('分位选择全阵营，前 0.1% 绝不沿用头衔人数和分数；全球只提供分位',async t=>{
  const {request,calls}=await fixture(t,u=>{
    if(!u.pathname.endsWith('/summary'))return upstream(u);
    const region=u.searchParams.get('region');
    const overall={key:'overall',faction:'all',population:1430642,titleContext:{cutoffScore:4260.9,tailSize:1430},
      percentiles:[{percentileBps:100,percentile:1,cutoffScore:4026.96,tailSize:14307},
        {percentileBps:10,percentile:0.1,cutoffScore:4260.89,tailSize:1431}]};
    return json({region,season,updatedAt,populations:[{...overall,faction:'horde',population:18,percentiles:[]},overall]});
  });
  const {regions}= (await request()).body;
  assert.equal(calls.filter(u=>u.pathname.endsWith('/summary')).length,6);
  assert.deepEqual(regions[0].one,{score:4026.96,rank:14307});
  assert.deepEqual(regions[0].tenth,{score:4260.89,rank:1431});
  assert.equal(regions[0].cutoff,4260.9);
  assert.equal(regions[5].cutoff,null);
  assert.deepEqual(regions[5].tenth,regions[0].tenth);
});

test('缺少总榜、百分位冲突和越界时均不补猜',async t=>{
  const {request}=await fixture(t,u=>{
    if(!u.pathname.endsWith('/summary'))return upstream(u);
    const region=u.searchParams.get('region');
    const one={percentile:1,cutoffScore:4026.96};
    const invalid={cn:[one,one],us:[{...one,percentileBps:10}],eu:[{...one,cutoffScore:-1}],
      kr:[{...one,cutoffScore:"4026"}],tw:[one],world:[one]};
    return json({region,season,updatedAt,populations:[{key:'overall',faction:region==='tw'?'alliance':'all',
      percentiles:invalid[region]}]});
  });
  const {regions}= (await request()).body;
  assert.ok(regions.every(r=>r.tenth===null));
  assert.ok(regions.slice(0,5).every(r=>r.one===null));
  assert.equal(regions[5].one.score,4026.96);
});

test('赛季池按 ID 本地化，分区分数线、样本、来源与读取时间分开，全球不补线', async t => {
  const { request, calls, pass } = await fixture(t);
  const [a,b] = await Promise.all([request(), request()]);
  assert.equal(a.status, 200);
  assert.deepEqual(a,b);
  assert.equal(a.body.dungeons.length, 8);
  assert.equal(a.body.dungeons[0].name,'毒牙祭坛');
  assert.equal(a.body.dungeons[0].timerMs,1800000);
  assert.equal(a.body.regions.length, 6);
  const cn = a.body.regions[0];
  assert.deepEqual([cn.cutoff,cn.cutoffRank,cn.population],[4000.01,12,12004]);
  assert.match(cn.ranksHref,/season-mn-2\/cn\/all\/all\/0$/);
  assert.equal(cn.updatedAt,updatedAt);
  assert.notEqual(cn.fetchedAt,updatedAt);
  const world = a.body.regions[5];
  assert.equal(world.cutoff,null);
  assert.equal(world.cutoffRank,null);
  pass(9); await request();
  assert.equal(calls.length,7);
  pass(1); await request();
  assert.equal(calls.length,13);
});

test('单区失败保留上次成功值，超过 2 小时不再展示。其他区域不受影响', async t => {
  let offline = false;
  const { request, pass } = await fixture(t, u => offline && u.searchParams.get('region') === 'cn'
    ? json({}, 502) : upstream(u));
  const first = await request();
  offline = true;
  pass(11);
  const { body } = await request();
  assert.equal(body.stale,true);
  assert.deepEqual(body.regions[0],{ ...first.body.regions[0], stale: true });
  assert.equal(body.regions[1].stale,false);
  pass(111);
  assert.equal((await request()).body.regions[0].cutoff,null);
});

test('无网络时仍能手填本季八本，分数线和角色不造值', async t => {
  const { request,post } = await fixture(t, () => { throw new DOMException('timeout','TimeoutError'); });
  const { body } = await request();
  assert.equal(body.dungeons.length,8);
  assert.equal(body.stale,true);
  assert.ok(body.regions.every(r => r.cutoff == null && r.fetchedAt == null));
  assert.equal((await post()).status,504);
});

test('中英文官服链接、地区、姓名和服务器转义，保留来源总分及最高单本，短期合并请求', async t => {
  const { post,calls,pass } = await fixture(t);
  const [a,b] = await Promise.all([post(),post()]);
  assert.equal(a.status,200);
  assert.deepEqual(a,b);
  assert.equal(a.body.score,770.1);
  assert.equal(a.body.realm,'虚构服');
  assert.equal(a.body.runs.length,2);
  assert.deepEqual(a.body.runs.map(r=>[r.score,r.inTime]),[[380,true],[390,false]]);
  assert.equal(a.body.runs[0].timerMs,1800999);
  assert.equal(a.body.runs[0].durationMs,1750000);
  assert.deepEqual(a.body.ranks,{world:102,region:23,realm:4});
  assert.equal(a.body.account,undefined);
  assert.equal(calls[1].searchParams.get('name'),'测试甲');
  assert.equal(calls[1].searchParams.get('realm'),'虚构服');
  pass(4);await post();assert.equal(calls.length,2);
  pass(1);await post();assert.equal(calls.length,3);
  const links = [
    ['cn', 'https://wow.blizzard.cn/character/#/silver-hand/玩家?from=mail'],
    ['cn', 'https://worldofwarcraft.blizzard.cn/character-profile/cn/测试服/%E6%B5%8B%E8%AF%95'],
    ['us', 'https://worldofwarcraft.blizzard.com/en-us/character/us/area-52/tester'],
    ['eu', 'https://worldofwarcraft.blizzard.com/en-gb/character/eu/argent-dawn/Élève/'],
    ['kr', 'https://worldofwarcraft.blizzard.com/ko-kr/character/kr/아즈샤라/선수'],
    ['tw', 'https://worldofwarcraft.blizzard.com/zh-tw/character/tw/測試/玩家/']
  ];
  for(const [region,link] of links)assert.equal((await post(link)).body.region,region);
});

test('国服 worldsoul 英雄榜支持中文、百分号转义与链接自带查询串，仅转发角色标识', async t => {
  const { post, calls } = await fixture(t);
  const root = 'https://wow.blizzard.cn/worldsoul/armory';
  const name = encodeURIComponent('测试乙');
  const links = [
    root + '/#/the-golden-plains/' + name,
    root + '#/the-golden-plains/测试乙/',
    root + '/?from=web#/the-golden-plains/' + name + '/?tab=mythic',
    root + '/#/the-golden-plains/测试乙?tab=mythic'
  ];
  for (const link of links) {
    const { status, body } = await post(link);
    assert.equal(status, 200);
    assert.equal(body.region, 'cn');
    assert.equal(body.name, '测试乙');
  }
  const reads = calls.filter(u => u.pathname.endsWith('/profile'));
  assert.equal(reads.length, 1);
  assert.equal(reads[0].searchParams.get('realm'), 'the-golden-plains');
  assert.equal(reads[0].searchParams.get('name'), '测试乙');
  assert.deepEqual([...reads[0].searchParams.keys()].sort(), ['fields', 'name', 'realm', 'region']);
  assert.equal((await post(root + '/#/虚构服/测试乙/')).body.realm, '虚构服');
});

test('国服 worldsoul 只接收指定官网、路径和两段角色信息', async t => {
  const { post, calls } = await fixture(t);
  const path = 'https://wow.blizzard.cn/worldsoul/armory/';
  for (const link of [
    path.replace('wow.blizzard.cn', 'wow.blizzard.cn.other.example') + '#/虚构服/测试乙',
    path.replace('wow.blizzard.cn', 'worldofwarcraft.blizzard.com') + '#/虚构服/测试乙',
    path.replace('worldsoul', 'other') + '#/虚构服/测试乙',
    path + '虚构服/测试乙', path + '#/虚构服', path + '#/虚构服/测试乙/achievements',
    path + '#/us/虚构服/测试乙', path + '#/虚构服/测试%2F乙', path + '#/虚构服/测试%F',
    path + '#//虚构服/测试乙', path + '#/虚构服/测试乙%3Fbad'
  ]) assert.equal((await post(link)).status, 400);
  assert.equal(calls.length, 0);
});

test('无效地址、编码注入、跨区、超长或错误请求在发起查询前拒绝', async t => {
  const { post,request,calls } = await fixture(t);
  for (const link of ['file:///character/#/测试/甲',url.replace('.cn','.cn.evil.org'),
    url.replace('wow.', 'user@wow.'), url.replace('.cn','.cn:9091'),url.replace('/#/', '/#/us/'),
    url.replace('虚构服','服%2F名'),url + '%F',url+'%26k',null,21]) {
    assert.equal((await post(link)).status,400);
  }
  assert.equal((await post('x'.repeat(2200))).status,413);
  assert.equal((await request('profile',{method:'POST',body:'{}'})).status,415);
  assert.equal((await request('overview?url=bad')).status,400);
  assert.equal((await request('profile')).status,405);
  assert.equal((await request('other')).status,404);
  assert.equal(calls.length,0);
});

test('角色隐藏、缺失、暂无成绩与上游不同步分开提示，过期角色不可回读', async t => {
  const record = fakeProfile(new URLSearchParams({region:'cn',name:'测试甲'}));
  let answer = () => json(record);
  const { post, pass } = await fixture(t, u => u.pathname.endsWith('/profile') ? answer() : upstream(u));
  assert.equal((await post()).status, 200);
  for (const [status, code] of [[403, 'PRIVATE'], [400, 'NOT_FOUND'], [429, 'RATE_LIMIT']]) {
    pass(6);
    answer = () => json({message:'anonymous'}, status);
    const result = await post();
    assert.equal(result.body.code, code);
    assert.equal(result.body.score, undefined);
  }
  answer = () => json(record);
  record.mythic_plus_best_runs = [];
  pass(6);
  assert.equal((await post()).body.code, 'INCOMPLETE');
  record.mythic_plus_scores_by_season[0].scores.all = 0;
  pass(6);
  assert.equal((await post()).body.code, 'NO_RUNS');
  record.mythic_plus_scores_by_season[0].season = 'other';
  pass(6);
  assert.equal((await post()).body.code, 'INCOMPLETE');
});

test('确认当前副本池变化时不再回退到旧表', async t => {
  const data = seasonData();
  data.seasons[1].dungeons.pop();
  const { request } = await fixture(t, u => u.pathname.endsWith('/static-data') ? json(data) : upstream(u));
  assert.equal((await request()).body.code, 'SEASON_CHANGED');
});

test('数据源提前切季后立即停止旧赛季试算，不等 24 小时缓存到期', async t => {
  const data = seasonData();
  data.seasons[0].starts.cn = '2026-12-29T07:10:00.000Z';
  const { request, pass } = await fixture(t, u => u.pathname.endsWith('/static-data') ? json(data) : upstream(u));
  assert.equal((await request()).status, 200);
  pass(10);
  assert.equal((await request()).body.code, 'SEASON_CHANGED');
});

test('角色回源限流仍为共用赛季数据保留配额，命中缓存不额外计数', async t => {
  const { request, post, pass, calls } = await fixture(t);
  const links = Array.from({length: 80}, (_, i) => url + String.fromCharCode(0x4e00 + i));
  for (const link of links.slice(0, 79)) assert.equal((await post(link)).status, 200);
  assert.equal((await post(links[79])).status, 429);
  assert.equal((await post(links[0])).status, 200);
  assert.equal(calls.length, 80);
  assert.equal((await request()).body.stale, false);
  pass(1);
  assert.equal((await post(links[79])).status, 200);
});

test('往季按完整赛季键读取，分区快照与个人成绩分流。同一角色跨季不命中旧缓存', async t=>{
  const archive = 'season-mn-1';
  const data=seasonData();
  const past=require('../lib/mythicSeasons.cjs').byId(archive);
  data.seasons.push({is_main_season:true,slug:archive,starts:{cn:past.start},ends:{cn:past.until},
    dungeons:past.dungeons.map(d=>({challenge_mode_id:d.id,slug:d.slug,keystone_timer_seconds:d.timerMs/1000}))});
  const {request,post,calls}=await fixture(t,u=>{
    if (u.pathname.endsWith('/static-data')) return json(data);
    if (u.searchParams.get('season')===archive+'-cutoffs') return json({
      season:archive+'-cutoffs',region:u.searchParams.get('region'),updatedAt,snapshotDate:'2026-08-12',
      populations:[{key:'overall',titleContext:{cutoffScore:4070.35,tailSize:150},percentiles:[{percentileBps:100,cutoffScore:3982,forecastState:"unavailable"}]}] });
    if (u.searchParams.get('fields')?.includes(archive)) {
      const body=fakeProfile(u.searchParams);
      body.mythic_plus_best_runs=[{map_challenge_mode_id:402,mythic_level:10,score:320,clear_time_ms:1860000}];
      body.mythic_plus_scores_by_season=[{season:archive,scores:{all:320}}];
      return json(body);
    }
    return upstream(u);
  });
  const route='overview?season='+archive;
  const opts={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,season:archive})};
  assert.equal((await request()).body.archive,false);
  const hist=(await request(route)).body;
  assert.equal(hist.archive,true);
  assert.equal(hist.regions[0].cutoff,4070.35);
  assert.equal(hist.regions[0].one.score,3982);
  assert.equal(hist.regions[0].snapshotDate,'2026-08-12');
  assert.equal(hist.regions[5].cutoff,null);
  assert.equal(hist.dungeons[0].name,'艾杰斯亚学院');
  assert.equal((await post()).body.score,770.1);
  const a=(await request('profile',opts)).body;
  assert.equal(a.score,320);
  assert.equal(a.ranks,null);
  assert.equal((await post()).body.score,770.1);
  const fields=calls.filter(u=>u.pathname.endsWith('/profile')).map(u=>u.searchParams.get('fields'));
  assert.equal(fields.length,2);
  assert.equal(fields[1],'mythic_plus_scores_by_season:season-mn-1,mythic_plus_best_runs:season-mn-1');
  for(const path of ['overview?season=current','overview?season=season-mn-3','overview?season=constructor',route+'&season='+season])
    assert.equal((await request(path)).status,400);
  assert.equal((await request('profile',{...opts,body:JSON.stringify({url,season:'season-mn-3'})})).status,400);
});

test('计分冲突去重、超时跳过、按季隔离。三个副本不符时停止该季试算',()=>{
  const {createAudit,byId}=require('../lib/mythicSeasons.cjs');
  const watch=createAudit(), now=Date.now();
  const bad=byId(season).dungeons.slice(0,3).map(d=>({...d,durationMs:d.timerMs,inTime:true,score:350,level:10}));
  const duplicate=watch.observe(season,[bad[0],bad[0],{...bad[1],inTime:false},{...bad[2],score:320}],now);
  assert.equal(duplicate.conflicts,1);
  assert.equal(watch.report(season,now+86400001).conflicts,0);
  assert.equal(watch.observe(season,bad,now).blocked,true);
  assert.equal(watch.report('season-mn-1',now).blocked,false);
  assert.equal(watch.report(season,now+86400001).blocked,true);
});

test('接口按季阻止可重复的限时计分异常，旧角色缓存不绕过',async t=>{
  const {post,request}=await fixture(t,u=>{
    if(!u.pathname.endsWith('/profile')) return upstream(u);
    const b=fakeProfile(u.searchParams);
    b.mythic_plus_scores_by_season[0].scores.all=1050;
    b.mythic_plus_best_runs=dungeons.slice(0,3).map(d=>({map_challenge_mode_id:d.challenge_mode_id,score:350,
      mythic_level:10,clear_time_ms:1800000,par_time_ms:1800000}));
    return json(b);
  });
  assert.equal((await post()).body.code,'SCORING_CHANGED');
  assert.equal((await request()).status,409);
  assert.equal((await post()).status,409);
});

test('历史副本表断网仍能读取该季角色，标记使用后备时限', async t => {
  const { request }=await fixture(t,u=>{
    if (u.pathname.endsWith('/static-data')) return json({},502);
    const b=fakeProfile(u.searchParams);
    b.mythic_plus_best_runs=[{map_challenge_mode_id:402,mythic_level:10,score:320,clear_time_ms:1860000}];
    b.mythic_plus_scores_by_season=[{season:'season-mn-1',scores:{all:320}}];
    return json(b);
  });
  const {status,body}=await request('profile',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({url,season:'season-mn-1'})});
  assert.equal(status,200);
  assert.equal(body.stale,true);
  assert.equal(body.score,320);
});
