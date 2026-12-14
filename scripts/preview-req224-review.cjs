'use strict';
// node scripts/preview-req224-review.cjs [含 wcl-source.json 和全晚复盘的归档目录] [已脱敏的 readReport JSON 文件...]
// 仅在本机回放本人归档、其他公会脱敏实录和三个合成样本。归档留在仓库外，Ctrl+C 关闭。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { homedir } = require('node:os');
const { randomBytes } = require('node:crypto');

const archive = process.argv[2] || path.join(homedir(), 'Documents', 'WoWButler', 'REQ-224-复盘核对-20261213');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const read = name => readJson(path.join(archive, name));
const { code, startTime } = read('wcl-source.json');
const meta = read('wcl-meta.json');
const report = read('全晚复盘/团本复盘接口.json');
if (!/^[A-Za-z0-9]{16}$/.test(code) || meta.visibility !== 'public' ||
    !Number.isFinite(startTime) || startTime !== report.startTime || startTime !== meta.startTime) {
  throw Error('需要同一份公开报告的归档、元数据及接口快照。');
}
const roster = new Set(report.players.map(p => p.id));
for (const f of report.fights) {
  const raw = meta.fights.find(row => row.id === f.id);
  if (Array.isArray(raw?.friendlyPlayers) && raw.friendlyPlayers.every(id => roster.has(id))) {
    f.participants = [...new Set(raw.friendlyPlayers)];
  }
}

// 离线时没有缓存的图标仅显示技能名，禁止回源。
const icons = new Map();
const cache = '全晚复盘/技能小图.json';
if (fs.existsSync(path.join(archive, cache))) {
  for (const [name, data] of Object.entries(read(cache))) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (m) icons.set('icons/' + name, Buffer.from(m[1], 'base64'));
  }
}
function snapshot({startTime, players, skills, fights}) {
  if (!Array.isArray(players) || !Array.isArray(fights) || !skills || !Number.isFinite(startTime)) {
    throw Error('请使用 readReport 输出格式的复盘文件。');
  }
  for (const skill of Object.values(skills)) {
    if (!icons.has('icons/' + skill.icon)) delete skill.icon;
  }
  return JSON.stringify({startTime, players:players.map(({id,name,subType}) => ({id,name,subType})), skills, fights});
}
// 只生成与接口相同的事件，不预填分工、替补或打法结论。两组各八人，其余四人全程参战。
function simulate(mode) {
  const names = '松间月 松林风 松下雨 松溪雾 松山雪 松原星 松湖影 松岭霜 云海舟 云间帆 云水谣 云中鹤 云台客 云岸灯 云端墨 云泽鱼 归雁 白露 长堤 石桥'.split(' ');
  const classes = ['Priest','Shaman','Mage','Rogue','Warlock','Hunter','Druid','Monk',
    'Paladin','Evoker','Warrior','DeathKnight','DemonHunter','Mage','Hunter','Rogue',
    'Monk','Warlock','Warrior','Druid'];
  const players = names.map((name, i) => ({id:i+1, name, subType:classes[i]}));
  const participants = players.map(p => p.id);
  const roles = Object.fromEntries(participants.map(id => [id, id>18?'坦克':[1,2,9,10].includes(id)?'治疗':'输出']));
  const a = participants.slice(0,8), b = participants.slice(8,16);
  const skills = {
    1307612:{name:'剧毒之壳'}, 1311611:{name:'攫取毒牙'}, 1292403:{name:'腐蚀浪潮'}
  };
  for (const id of Object.keys(skills)) skills[id].icon = report.skills[id]?.icon;
  const count = mode==='rotate' ? 10 : 6;
  const fights = Array.from({length:count}, (_,i) => {
    const id = i+1;
    const first = mode==='rotate' && id%2===0 ? b : a;
    const second = [...(mode==='split' ? b : first)];
    if (id===count) second[7] = 17; // 仅最后一把第二轮由归雁替补
    const events = [first, second].flatMap((ids, wave) => ids.map((actor,j) => ({
      id:actor, skill:1307612, type:'applydebuff', t:24000+wave*52000+j*360
    })));
    const offsets = mode==='split' ? [0,40,80,120,160,200] : [0,5400,5580,5660,5730,5820];
    const group = offsets.map((delta,j) => ({id:(i+j)%18+1, t:145000, end:150000+delta}));
    const death = {id:18-i, t:172000, skill:1292403};
    events.push({...death, type:'damage'});
    return {id, boss:'乌拉特克', difficulty:5, special:true, duration:179000, pct:57-i,
      participants, roles, phases:[{id:1,t:0},{id:2,t:118000}], pause:null, events,
      chains:[{group, spread:group[5].end-group[1].end}],
      deaths:[{...death, prior:[{t:death.t, skill:death.skill, amount:150000}]}]};
  });
  return {startTime:Date.UTC(2026,11,14,12), players, skills, fights};
}

const codes = {archive:code, fixed:'SampleFixed00001', split:'SampleSplit00002', rotate:'SampleTurns00003'};
const snapshots = new Map([['report.json', snapshot(report)]]);
for (const key of ['fixed','split','rotate']) snapshots.set(key+'.json', snapshot(simulate(key)));
const otherOptions = process.argv.slice(3).map((file, i) => {
  const key = 'other' + (i+1);
  const data = readJson(file);
  snapshots.set(key+'.json', snapshot(data));
  codes[key] = 'SampleOther' + String(i+1).padStart(5,'0');
  const date = new Date(data.startTime).toLocaleDateString('zh-CN', {timeZone:'Asia/Shanghai'});
  return `<option value="${key}">其他公会 · ${date} · 脱敏</option>`;
}).join('');
const page = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>团本复盘 · 本机回放 | 魔兽管家</title>
<link rel="icon" href="assets/icons/nav/raid-review.svg">
<link rel="stylesheet" href="css/main.css">
<link rel="stylesheet" href="css/raid-review.css">
<style>
body { height:auto; overflow-y:auto; padding:0 clamp(12px,3vw,36px) 48px }
.local-review { max-width:1080px; margin:0 auto 20px; padding:16px 0; display:flex; flex-wrap:wrap; align-items:center; gap:6px 20px; border-bottom:1px solid var(--border-color); color:var(--text-secondary); font-size:14px; line-height:1.6 }
.local-review strong { color:var(--gold); font-size:16px }
.local-review label { display:flex; align-items:center; gap:8px; color:var(--text-primary) }
.local-review .uc-select { width:auto; min-height:40px }
.local-review .uc-select:focus-visible { outline:2px solid var(--gold); outline-offset:3px }
.local-demo .rr-start form, .local-demo .rr-detail a[href="#"] { display:none !important }
</style></head><body>
<header class="local-review"><strong>魔兽管家 · 本机回放</strong>
<label>样本<select class="uc-select" id="localSample">
<option value="archive">真实归档</option>
${otherOptions}
<option value="fixed">模拟 · 固定组替补</option>
<option value="split">模拟 · 两轮分组</option>
<option value="rotate">模拟 · 隔把轮换</option>
</select></label>
<span>复制的链接仅在本机回放期间有效。</span></header>
<button hidden data-home-module="review"></button>
<main id="page-raid-review"></main>
<script src="js/iconMap.js"></script>
<script src="js/raidReviewEvidence.js"></script>
<script src="js/raidReview.js"></script>
<script src="replay.js"></script></body></html>`;

// 只模拟页面的宿主接口。复用实际筛选、分组、证据与详情交互。
const replay = `
const wowClassEnToCn = Object.fromEntries(Object.keys(IconMap.CLASS_COLORS).map(c =>
  [IconMap.classIcon(c).split('/').pop().split('.')[0].toUpperCase(), c]));
const getBossName = name => name;
const getDifficultyText = id => ['未知','随机','普通','普通','英雄','史诗'][id] || '未知';
const iaSetHash = hash => history.replaceState(null, '', hash);
window.CloudSync = { getCachedUser:()=>({id:'replay'}), getAccessToken:async()=>'replay' };
(() => {
  const codes = ${JSON.stringify(codes)};
  const sample = document.getElementById('localSample');
  const read = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    const key = sample.value;
    if (url === '/api/wcl/raid-review' && init?.method === 'POST' && JSON.parse(init.body).code === codes[key]) {
      return read(key==='archive'?'report.json':key+'.json', { signal:init.signal, cache:'no-store', credentials:'omit' });
    }
    return Response.json({message:'本机只能读取选定样本。请在顶部切换样本或刷新页面。'}, {status:404});
  };
  const open = () => {
    const code = location.hash.split('/')[2];
    const key = Object.keys(codes).find(k => codes[k]===code);
    sample.value = key || 'archive';
    document.body.classList.toggle('local-demo', sample.value!=='archive');
    RaidReview.show(key && RaidReview.matches(location.hash) ? location.hash : '#/raid-review/'+codes[sample.value], 'replay');
  };
  sample.onchange = () => {
    iaSetHash('#/raid-review/'+codes[sample.value]);
    open();
  };
  window.addEventListener('hashchange', open);
  open();
})();`;

const files = new Set(['css/main.css', 'css/raid-review.css', 'js/iconMap.js', 'js/raidReviewEvidence.js',
  'js/raidReview.js', 'assets/icons/nav/raid-review.svg', ...['tank','healer','dps'].map(k => 'assets/icons/roles/' + k + '.png')]);
const types = {'.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.svg':'image/svg+xml'};
const prefix = '/' + randomBytes(20).toString('hex') + '/';
const server = http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  const send = (type, body) => res.writeHead(200, {'Content-Type':type}).end(body);
  const deny = () => res.writeHead(404).end();
  if (req.headers.host !== '127.0.0.1:' + server.address().port || req.method !== 'GET' || !req.url.startsWith(prefix)) return deny();
  const file = req.url.slice(prefix.length);
  if (file === '') return send('text/html; charset=utf-8', page);
  if (file === 'replay.js') return send('text/javascript; charset=utf-8', replay);
  if (snapshots.has(file)) return send('application/json', snapshots.get(file));
  if (icons.has(file)) return send('image/jpeg', icons.get(file));
  if (!files.has(file)) return deny();
  fs.readFile(path.join(__dirname, '..', file), (err, data) => {
    if (err) return deny();
    // 只改预览响应中的图标源和链接，只有本人归档提供 WCL 原场次。
    if (file === 'js/raidReview.js') data = data.toString()
      .replace('const wcl = id => ', "const wcl = id => document.body.classList.contains('local-demo') ? '#' : ")
      .replaceAll('https://render.worldofwarcraft.com/icons/56/', 'icons/')
      .replace("location.origin+'/'+reviewHash(", 'location.origin+location.pathname+reviewHash(')
      .replace('复盘链接已复制，队友登录后即可查看。', '已复制本机回放链接，仅限本机使用。');
    send(types[path.extname(file)], data);
  });
});
server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + prefix));
