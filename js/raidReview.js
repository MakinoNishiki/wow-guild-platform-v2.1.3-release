// REQ-224. Public reports only. Report state, names and manual cutoffs stay in this view.
const RaidReview = (() => {
  'use strict';
  const root = document.getElementById('page-raid-review');
  const base = '#/raid-review';
  const route = /^#\/raid-review(?:\/([a-zA-Z0-9]{16})(?:\/(last|[1-9]\d{0,5}))?)?$/;
  const glossary = [
    [[1292403],"腐蚀浪潮","吃波","毒浪扫过场地，碰到先掉一大截血，之后还会持续掉血。"],
    [[1307612,1307617],"剧毒之壳","搬蛋","拿起蛋就会挂上这个减益，搬着蛋时每秒掉血。两个人带蛋靠得太近，另记为「剧毒喷溅」。"],
    [[1307635],"剧毒喷溅","撞蛋","两个搬蛋的人靠得太近，蛋会提前孵化并造成喷溅伤害。回放里看两条路线有没有交叉。"],
    [[1312150],"腐臭卵心","放完蛋的减益","蛋破掉后身上留下的减益。这时再搬下一颗，掉血会更快。"],
    [[1308275],"腐臭薄膜","出蛇后全团掉血","蛋孵出蝰蛇后，全团都会持续掉血。中这招的人未必是搬蛋的人。"],
    [[1301117,1311611,1311612],"攫取毒牙","拉断链子","被连线后会减速、持续掉血，往外拉开就能断。"],
    [[1311609,1317955],"凋萎静脉","断链后全团掉血","每断一根链，全团都会叠一层持续伤害。中了这个不代表自己被点了链子。"],
    [[1287265,1299010,1308927],"幽魂盘卷","拍地板","双拍、八连拍都是它。圈里的人帮全团分摊，圈外的人也会掉血。单看死亡看不出谁漏接了。"],
    [[1300685],"灵魂绞杀者","接过这一拍","帮忙分摊后会挂上这个减益。接下来 5 秒内再进圈，也不能帮下一拍减伤。"],
    [[1299206],"响尾猛击","尾巴没人接","血腥响尾在近战范围里打不到人，就会猛砸全团。先看接尾巴的人当时还在不在。"],
    [[1296301],"恶臭痛击","扫尾","尾巴横扫，近处的人被击退，远处的人还会持续掉血。和进圈接拍是两回事。"],
    [[1286834,1286835],"死疽蒸汽","全团一直掉血","全团都会吃的持续伤害。它经常补上最后一下，可以往前看几秒，查是谁把血线压低了。"],
    [[1310763],"溃烂爆发","进罩子","疫鳞畸体身上的罩子炸开时，离得太远会吃伤害，还会持续掉血。先看人和罩子的位置。"],
    [[1307367],"被缚之怒","打心时全团掉血","心脏露出来这段时间，首领反复震全团，场上还会掉落石。被震到和踩落石分开看。"],
    [[1286885],"落石","躲落石","打心时场上会落石。看脚下的落点，和需要进圈分摊的拍地板分开看。"],
    [[1302982],"剧毒喷吐","躲吐毒圈","首领朝地上几处吐毒，站在落点附近会被砸到。和搬蛋时的「剧毒喷溅」不同。"],
    [[1297338],"致命剧毒","吃到剧毒","日志记的是剧毒伤害。想确认是不是掉下平台，要结合当时的位置和前一次击退看。"],
    [[1295995],"毒素云","踩毒云","地面的毒云造成伤害。回放时看当时站在哪、周围有没有空位。"],
    [[1303414],"石化钉刺","小蛇扑人","蝰蛇扑向目标，落点附近的人也会被石化，还会吃到吸收治疗的效果。"],
    [[1301800],"酸液爆发","小蛇点名喷毒","蝰蛇朝一名队员喷毒，命中后还会持续掉血。名字接近的「酸液喷发」是全团伤害。"],
    [[1313531],"酸液喷发","小怪狂暴喷全团","小怪活太久，狂暴后会喷全团。先看哪只小怪还活着、有没有及时转火。"],
    [[1287032],"剧毒撕咬","小怪咬人叠毒","疫鳞幼体咬当前目标，留下能叠层的持续伤害。先看当时谁在扛怪。"],
    [[1290409],"疫鳞卵簇","场上的蛋堆","这条伤害来自卵簇。搬起来后身上的持续掉血另叫「剧毒之壳」。"],
    [[1306858],"守卫的保护","守卫护蛋圈","守卫给蛋加了保护，贴在蛋旁边会持续掉血。"],
    [[1290991],"恶意","守卫要打断的条","厄鳞守卫读完这条，全团会连续掉血。回看这次读条有没有断下来。"],
    [[1305650],"痛苦哀嚎","小怪群晕","虚弱的厄鳞尖叫，附近的人会掉血并被晕住。接着几秒停手可能是因为被控。"],
    [[1305709],"绝望鞭笞","小怪正面","虚弱的厄鳞朝前方扇形区域抽打，被扫中后还会持续掉血。"],
    [[1305775],"恐怖咆哮","大怪吼晕全团","贪婪的厄鳞发出咆哮，全团被晕住并持续掉血。"],
    [[1312262],"剧毒灼烧","挡线叠毒","替畸体挡住毒液时，身上会叠这个减益。先确认本轮谁负责挡线。"],
    [[1298367,1298369,1301122],"蛇母之怒","坦克连咬","首领击退并标记当前目标，接着连续撕咬。目标离得太远时，全团也会挨咬。"],
    [[1298418],"岩石剧毒","坦克被咬后叠毒","蛇母连续撕咬后留下的持续伤害，多次挨咬会越叠越高。"],
    [[1295905],"毒蛇之咬","点名接毒","被点的人需要队友靠近接走毒。没接走会钙化，接走的人要准备排毒。"],
    [[1306086,1305878,1312967,1316356,1316357],"易爆清除","接毒后排毒","接走队友身上的毒，几秒后会在自己身边炸开并放出毒浪。看排毒位置和出波方向。"],
    [[1318329],"钙化尸骸","毒没接走，石化了","点名的毒到期还没被接走，人会石化并持续伤害周围队友。死于这招的也可能是在旁边的人。"],
    [[1301510],"盘绕猎物","吸人碎平台","首领把人往回吸，随后击退。离它太近会吃重伤，看当时有没有往外跑。"],
    [[1286905,1295004],"怒火释放","全团大爆炸","首领爆发一次全团伤害，之后继续掉血。回看爆炸前的进度和团队血线。"],
    [[1],"普攻","被怪平砍","要判断是倒坦后转目标，还是原本就在扛怪，先看前几秒谁倒了。"]
  ];
  const descriptions = new Map(glossary.flatMap(([ids,...info]) => ids.map(id => [id,info])));
  const track = key => window.WBTrack?.event('raid_review_'+key);
  document.querySelector('[data-home-module="review"]').addEventListener('click', () => track('entry'));
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clock = (ms, precise=false) => ms == null ? '未知' : Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+(precise?'.'+String(ms%1000).padStart(3,'0'):'');
  const get = sel => root.querySelector(sel);
  const wcl = id => 'https://cn.warcraftlogs.com/reports/'+code+(id?'?fight='+id:'');
  let report, code, owner, controller, people, cuts, member, boss, focus, includeLate;
  const evidence = RaidReviewEvidence, EGG = '1307612', CHAIN = '1311611';
  let phase, plan, draft, changesOnly, together, strategy, roster, pattern;
  const modes = {fixed:'整晚固定',wave:'两轮分组',alternate:'隔把轮换'};
  const tactics = {split:'一人先断，五人一起',all:'六人一起'};
  const seconds = ms => (ms/1000).toFixed(3)+' 秒';
  const stageName = id => id==='?' ? '阶段未知' : 'P'+id;
  const reviewHash = id => base+'/'+code+(id?'/'+id:'');
  function parse(value) {
    const raw = value.trim();
    if (/^[a-zA-Z0-9]{16}$/.test(raw)) return {key:raw};
    const url = new URL(raw);
    const match = /^\/reports\/([A-Za-z0-9]{16})\/?$/.exec(url.pathname);
    const fight = url.searchParams.get('fight') || new URLSearchParams(url.hash.slice(1)).get('fight');
    if (!match || url.protocol !== 'https:' || !/^(?:[a-z]+\.)?warcraftlogs\.com$/i.test(url.hostname) ||
        url.username || url.password || url.port || (fight && !/^(last|[1-9]\d{0,5})$/.test(fight))) throw Error();
    return {key:match[1], fight};
  }
  function leave() {
    controller?.abort();
    owner = controller = report = people = code = cuts = plan = draft = roster = pattern = null;
    if (root.firstChild) root.replaceChildren();
  }
  function show(hash, user) {
    const [,key,fight] = route.exec(hash || base) || [];
    leave();
    owner = user;
    root.innerHTML = `<header class="rr-start">
      <div class="rr-heading"><img src="assets/icons/nav/raid-review.svg" width="32" height="32" alt="">
        <h2>查看团本战斗记录</h2></div>
      <p>公开 WCL 团本报告可逐把查首死、阵亡和死前伤害。<br><strong>专属机制目前仅支持史诗乌拉特克</strong>，可核对搬蛋、喷溅、断链、吃波和溃烂爆发。</p>
      ${user ? `<form><input aria-label="公开 WCL 报告链接或编号" placeholder="粘贴公开 WCL 报告链接或 16 位编号" maxlength="1536" required autocomplete="off" spellcheck="false">
        <button class="btn btn-primary">读取报告</button></form>` :
        `<button class="btn btn-primary" data-login>登录 / 注册</button><span class="rr-caption">${key?'登录后直接打开这份报告。':'登录即可使用，无需加入公会。'}</span>`}
      <div role="status" id="rrNotice"></div></header><div id="rrBody"></div>`;
    if (!user) { get('[data-login]').onclick = iaOpenAuth; return; }
    get('form').onsubmit = e => {
      e.preventDefault();
      let input;
      try { input = parse(get('input').value); }
      catch { get('#rrNotice').textContent = '请检查链接，或直接粘贴 /reports/ 后的 16 位报告编号。';return; }
      load(input.key,input.fight);
    };
    if (key) load(key,fight);
  }
  function resetFilters() {
    member = 0;
    boss = focus = phase = '';
    includeLate = changesOnly = false;
  }
  async function load(key,fight) {
    controller?.abort();
    const task = controller = new AbortController();
    const notice = get('#rrNotice'), submit = get('form button');
    const valid = () => task === controller && owner === window.CloudSync?.getCachedUser()?.id;
    code = key;
    report = people = plan = draft = roster = pattern = null;
    strategy = 'auto';
    get('#rrBody').replaceChildren();
    get('input').value = wcl(fight);
    iaSetHash(reviewHash(fight));
    submit.disabled = true;
    notice.textContent = '正在从 WCL 读取战斗和阵亡记录，整晚报告可能需要几十秒…';
    const timeout = setTimeout(() => task.abort(),75000);
    try {
      const token = await CloudSync.getAccessToken(owner);
      if (!valid()) return;
      if (!token) return show(location.hash,null);
      const response = await fetch('/api/wcl/raid-review',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
        body:JSON.stringify({code:key}),signal:task.signal});
      if (!valid()) return;
      if (response.status === 401) return show(location.hash,null);
      const r = await response.json();
      if (!valid()) return;
      if (!response.ok) { notice.textContent = r.message || '读取失败，请稍后重试。';return; }
      if (!r.fights.length) {notice.textContent = '这份公开报告没有首领灭团记录。击杀和小怪战斗未计入复盘。';return;}
      people = new Map(r.players.map(p => [p.id,p]));
      report = r;
      cuts = new Map();
      resetFilters();
      notice.textContent = '';
      draw(fight);
      track('loaded');
    } catch {
      if (valid()) notice.textContent = '暂时无法完整读取报告，请检查网络后再次点击「读取报告」。';
    } finally {
      clearTimeout(timeout);
      if (valid()) submit.disabled = false;
    }
  }
  function player(f,id) {
    const p = people.get(id), role = f.roles[id], icon = IconMap.roleIcon(role);
    const cls = wowClassEnToCn[p?.subType?.toUpperCase()] || '';
    return `<span class="rr-player" style="--rr-class:${IconMap.classColor(cls)||'#eee'}" title="${esc([role,cls].filter(Boolean).join(' · '))}">
      ${icon?'<img src="'+icon+'" width="17" height="17" alt="'+role+'">':''}${esc(p?.label || p?.name || '角色 '+id)}</span>`;
  }
  function spell(f,k) {
    const item = report.skills[k];
    const info = f.special && descriptions.get(k);
    const icon = item?.icon;
    const title = esc(info?.[0] || item?.name || '致死技能未记录');
    const image = icon ? `<img loading="lazy" referrerpolicy="no-referrer" alt="" width="20" height="20" src="https://render.worldofwarcraft.com/icons/56/${esc(icon)}">` : '';
    const text = image + title + (info?' · '+esc(info[1]):'');
    return info ? `<button type="button" class="rr-skill" data-help="${k}" aria-label="${title}，查看机制">${text}</button>` : `<span class="rr-skill">${text}</span>`;
  }
  const cut = f => cuts.get(f.id) ?? f.pause?.t ?? f.duration;
  const cutLabel = f => cuts.has(f.id) ? (cut(f)===f.duration?'保留全程':'手动校正 '+clock(cut(f))) :
    f.pause ? '疑似停手 '+clock(f.pause.t,true) : '保留全程';
  const until = f => includeLate ? f.duration : cut(f);
  const active = (f,e) => e.t<=until(f) && (!phase || phase===evidence.phaseAt(f,e.t));
  const matches = (f,e) => active(f,e) && (!member || member===e.id);
  const keyOf = f => f.boss+' · '+f.difficulty;
  const titleOf = f => getDifficultyText(f.difficulty)+' · '+getBossName(f.boss);
  const rows = f => f.deaths.filter(d => matches(f,d));
  const markers = f => f.events.filter(e => matches(f,e));
  const rounds = f => evidence.chains(f,until(f),phase,member,together);
  function waves(f) {
    if (phase && phase!=='1') return [];
    const index = roster.attempts.indexOf(f);
    return evidence.eggs(f,until(f),number=>evidence.assignment(plan,index,number))
      .filter(w=>!member || w.ids.has(member) || w.expected?.has(member) && evidence.present(f,member))
      .map(w=>({...w,group:plan && plan.mode!=='fixed' ? (evidence.teamIndex(plan,index,w.number)?'B 组':'A 组') : ''}));
  }
  const involvedInChange = w => member ? w.absent.includes(member) || w.outside.includes(member) : w.absent.length>0;
  const visibleWaves = f => changesOnly ? waves(f).filter(involvedInChange) : waves(f);
  const laterPicks = f => changesOnly ? [] : markers(f).filter(e=>e.skill===1307612 && evidence.phaseAt(f,e.t)!=='1');
  function groups(items,key) {
    const result = new Map();
    for (const item of items) {
      const id = key(item);
      if (!result.has(id)) result.set(id,[]);
      result.get(id).push(item);
    }
    return [...result.values()];
  }
  function groupSummary(list) {
    const first = list.flatMap(f=>evidence.firstDeaths(f).filter(d=>matches(f,d)).map(d=>({f,d})));
    const ordered = groups(first,x=>x.d.skill).sort((a,b)=>b.length-a.length);
    return ordered.length ? `<div class="rr-first"><strong>首死技能分布（按人次）</strong>${ordered.map(a =>
      '<span>'+spell(a[0].f,a[0].d.skill)+' <b>× '+a.length+'</b></span>').join('')}</div>` : '';
  }
  function choose(label,id,options,value) {
    return `<label>${label}<select id="${id}">${options.map(([v,t]) => `<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  function draw(target) {
    const all = report.fights;
    const selected = target === 'last' ? all.at(-1) : all.find(f=>f.id===Number(target));
    const players = [...people.values()];
    for (const a of groups(players,p=>p.name)) for (const p of a) p.label = p.name+(a.length>1?' #'+p.id:'');
    const bosses = groups(all,keyOf).map(a=>[keyOf(a[0]),titleOf(a[0])]);
    const stages = [...new Set(all.flatMap(f=>[evidence.phaseAt(f,0),...f.phases.map(p=>String(p.id))]))]
      .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).map(id=>[id,stageName(id)]);
    get('#rrBody').innerHTML = `<div class="rr-bar"><h2>${new Date(report.startTime).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})} · ${bosses.length===1?esc(bosses[0][1]):bosses.length+' 组首领战斗'}</h2>
      <button class="btn btn-secondary" data-copy="">复制整晚链接</button></div>
      <div class="rr-controls">
      ${choose('首领与难度','rrBoss',[['','全部首领'],...bosses],boss)}
      ${choose('战斗阶段','rrPhase',[['','全部阶段'],...stages],phase)}
      ${choose('角色','rrMember',[[0,'全团'],...players.map(p=>[p.id,p.label])],member)}
      ${choose('查看内容','rrFocus',[['','全部记录'],['deaths','阵亡'],['1307612','搬蛋'],['1307635','喷溅'],['1311611','断链'],['1292403','吃波'],['1310763','溃烂爆发']],focus)}
      <label class="rr-check"><input id="rrLate" type="checkbox" ${includeLate?'checked':''}>查看全程</label>
      <button class="btn btn-secondary" id="rrClear">重置筛选</button></div>
      <div id="rrResults"></div><div class="rr-tooltip" role="tooltip" hidden></div><div role="status" class="rr-toast"></div>`;
    get('.rr-controls').onchange = () => {
      boss = get('#rrBoss').value;
      phase = get('#rrPhase').value;
      member = Number(get('#rrMember').value);
      focus = get('#rrFocus').value;
      if (focus!==EGG || phase && phase!=='1') changesOnly = false;
      if (Number(focus) && !all.some(f=>f.special && (!boss || keyOf(f)===boss))) {
        focus = get('#rrFocus').value = '';
      }
      includeLate = get('#rrLate').checked;
      iaSetHash(reviewHash());
      results();
    };
    get('#rrClear').onclick = () => { resetFilters(); iaSetHash(reviewHash()); draw(); };
    results(selected?.id);
    if (target && !selected) get('#rrNotice').textContent = '这把不在灭团列表中，已显示整晚记录。';
  }
  function relevant(f) {
    if (focus==='deaths') return rows(f).length;
    if (focus===CHAIN) return rounds(f).length;
    if (focus===EGG) return visibleWaves(f).length || laterPicks(f).length;
    if (focus) return markers(f).some(e=>e.skill===Number(focus));
    return true;
  }
  function names(f,ids) {
    return [...ids].map(id=>player(f,id)).join(' ');
  }
  const forPlayer = id => report.fights.find(f=>f.special && f.roles[id]) || report.fights[0];
  function memberLinks(ids) {
    return groups(ids,id=>id).sort((a,b)=>b.length-a.length).map(a=>
      `<button type="button" data-review-member="${a[0]}" title="只看这名角色的相关轮次">${player(forPlayer(a[0]),a[0])} × ${a.length}</button>`).join('');
  }
  function suggestedPlan(mode=roster.mode || 'fixed') {
    const teams = Array.from({length:mode==='fixed'?1:2},(_,i)=>
      new Set(mode===roster.mode ? [...roster.teams[i]].filter(id=>people.has(id)) : []));
    return {mode,teams,swaps:new Set()};
  }
  function validPlan(data) {
    return data.teams.every(team=>team.size===8) &&
      (data.teams.length===1 || [...data.teams[0]].some(id=>!data.teams[1].has(id)));
  }
  function selectionText(data) {
    const [a,b] = data.teams;
    if (!b) return '已选 '+a.size+' / 8 人';
    return 'A 组 '+a.size+' / 8　B 组 '+b.size+' / 8'+
      (a.size===8 && b.size===8 && !validPlan(data)?'　名单相同，请选整晚固定':'');
  }
  function teamEditor(data) {
    const options = [...people.keys()].filter(id=>roster.attempts.some(f=>evidence.present(f,id)))
      .sort((a,b)=>(roster.counts.get(b)||0)-(roster.counts.get(a)||0));
    const two = data.teams.length===2;
    const schedule = data.mode==='alternate'?`<details class="rr-schedule" ${data.swaps.size?'open':''}>
      <summary>逐把调整 · 已改 ${data.swaps.size} 把</summary>
      <p class="rr-note">按报告内史诗乌拉特克灭团的先后顺序交替，早早灭团也算一把。点击场次可单独换组。</p>
      <div>${roster.attempts.map((f,index)=>`<button type="button" data-swap="${index}" aria-pressed="${data.swaps.has(index)}">第 ${f.id} 把 · ${evidence.teamIndex(data,index,1)?'B':'A'}</button>`).join('')}</div></details>`:'';
    return `<div class="rr-assignment"><details class="rr-plan" ${draft?'open':''}>
      <summary>${plan?'查看或调整已确认的分工':roster.mode?'调整名单与轮换':'手动设置搬蛋分工'}</summary>
      <div class="rr-bar">${choose('分工方式 ','rrArrangement',Object.entries(modes),data.mode)}
        ${roster.mode?'<button class="rr-switch" id="rrSuggest">重新套用推测</button>':''}</div>
      <p class="rr-note">${data.mode==='wave'?'第一轮用 A 组，第二轮用 B 组。':data.mode==='alternate'?'第一把用 A 组，第二把用 B 组，之后交替。':''}${two?'每组勾选八人，两组可有相同队员。':'勾选八人，整晚两轮使用同一名单。'}数字是整晚完整轮次中的拿蛋次数。</p>
      <div class="rr-teams">${data.teams.map((team,i)=>`<fieldset><legend>${!two?'搬蛋组':(i?'B 组':'A 组')+(data.mode==='wave'?(i?' · 第二轮':' · 第一轮'):'')}</legend>
        <div class="rr-roster" data-team="${i}">${options.map(id=>`<label><input type="checkbox" value="${id}" ${team.has(id)?'checked':''}>${player(forPlayer(id),id)}<span>${roster.counts.get(id)||0}</span></label>`).join('')}</div>
      </fieldset>`).join('')}</div>
      ${schedule}
      </details>
      <div class="rr-bar rr-tools ${plan || draft || !roster.mode?'rr-when-open':''}"><button class="btn btn-primary" id="rrConfirm" ${validPlan(data)?'':'disabled'}>${plan?'更新分工':'确认分工'}</button>
        <span id="rrSelection" role="status">${selectionText(data)}</span>
        <button class="rr-switch" id="rrDiscard" ${draft?'':'hidden'}>放弃修改</button>
        ${plan?'<button class="btn btn-secondary" id="rrForget">取消分工核对</button>':''}
        <span class="rr-note">名单仅本次查看有效，不随链接分享。</span></div>
      </div>`;
  }
  function patternNote() {
    if (!roster.mode) return '<div class="rr-insight">整晚记录不足或组合不稳定，无法推测固定分工。可直接看记录，也可以手动选人。</div>';
    const others = [...roster.others].sort((a,b)=>b[1]-a[1]);
    const labels = {fixed:['常见组合'],wave:['A 组 · 第一轮','B 组 · 第二轮'],alternate:['A 组 · 从首把起','B 组 · 从次把起']};
    return `<div class="rr-insight"><strong>分工推测 · ${modes[roster.mode]}</strong>　整晚 ${roster.total} 轮完整记录中，${roster.coverage} 轮符合这套组合。
      ${roster.teams.map((ids,i)=>`<div class="rr-leaders">${labels[roster.mode][i]}${[...ids].map(id=>player(forPlayer(id),id)).join('')}</div>`).join('')}
      ${others.length && !plan?`<div class="rr-leaders">可能临时参与${others.map(([id,n])=>`<span>${player(forPlayer(id),id)} × ${n}</span>`).join('')}</div>`:''}
      <details><summary>推测依据</summary>按整组八人共同拿蛋的次数统计。同一组合至少出现两把，且在对应的完整轮次中占三分之二以上。两组轮换还需要反复观察到两轮或两把之间换组。没有确认前不会计算分工差异。</details>
      </div>`;
  }
  function eggPanel(scope) {
    if (phase && phase!=='1') return `<div class="rr-panel">${stageName(phase)} · 仅显示拿蛋记录。八人分工只用于 P1，<button class="rr-switch" data-review-phase="1">查看 P1 搬蛋</button></div>`;
    const all = scope.flatMap(waves);
    const checked = all.filter(w=>w.checked);
    const changed = checked.filter(w=>w.absent.length);
    const personal = member ? '　本人未见拿蛋 '+changed.filter(w=>w.absent.includes(member)).length+' 轮，组外拿蛋 '+changed.filter(w=>w.outside.includes(member)).length+' 轮' : '';
    const status = plan ? `已确认 · ${modes[plan.mode]}　核对 <b>${checked.length}</b> 轮　原组到齐 <b>${checked.length-changed.length}</b> 轮　分工不同 <b>${changed.length}</b> 轮${personal}` :
      `记录到 <b>${all.length}</b> 轮　其中 <b>${all.filter(w=>w.complete).length}</b> 轮有八人拿蛋`;
    const involved = changed.filter(involvedInChange);
    const filter = member?'只看本人的分工差异':'只看分工不同';
    return `<section class="rr-panel">
      <div class="rr-bar"><h3>P1 搬蛋核对</h3>
        ${plan?'<label class="rr-check"><input type="checkbox" id="rrChanges" '+(changesOnly?'checked':'')+'>'+filter+'（'+involved.length+' 轮）</label>':''}</div>
      <p class="rr-score">${changesOnly?'筛选前 · ':''}${status}</p>
      ${!member && changed.length?`<div class="rr-leaders">原组未见拿蛋${memberLinks(changed.flatMap(w=>w.absent))}</div>
      <div class="rr-leaders">组外拿到蛋${memberLinks(changed.flatMap(w=>w.outside))}</div>`:''}
      ${member?'<div class="rr-leaders"><button data-review-member="0">返回全团</button></div>':''}
      <p class="rr-note">${plan?(all.length>checked.length?'另有 '+(all.length-checked.length)+' 轮待核。':'')+'未见拿蛋不等于失误，可能有临时调整。':'确认分工后可核对哪些成员未拿到蛋。'}按开怪后 1 分钟前后估算两轮，人数不符或跨截止时只列记录。</p>
      ${!plan?patternNote():''}
      ${teamEditor(draft || plan || suggestedPlan())}
      ${!phase && !changesOnly?'<p class="rr-note">P1 之后或阶段未知的拿蛋记录单列，不套用八人分工。</p>':''}
    </section>`;
  }
  const spanLabel = () => together?'六人跨度':'后五人跨度';
  const comparisonLabel = () => strategy==='auto' && !pattern.mode ? '仅看移除时刻' : tactics[together?'all':'split'];
  function chainPanel(chainRows,scope) {
    const valid = chainRows.filter(c=>!c.reason);
    const median = evidence.median(valid.map(c=>c.span));
    const reached = scope.filter(f=>evidence.reached(f,'2',until(f))).length;
    return `<section class="rr-panel"><div class="rr-bar"><h3>P2 断链对照</h3>
      ${choose('对照方式 ','rrStrategy',[['auto','自动 · '+(tactics[pattern.mode] || '只看时间')],...Object.entries(tactics)],strategy)}</div>
      <p class="rr-score">${!phase || phase==='2'?'进入 P2 <b>'+reached+'</b> 把　':'<button class="rr-switch" data-review-phase="2">切到 P2</button>　'}可比 <b>${valid.length} / ${chainRows.length}</b> 轮${median==null?'':'　'+spanLabel()+'中位数 <b>'+seconds(median)+'</b>'}</p>
      ${!together && valid.length?`<div class="rr-leaders">最早移除${memberLinks(valid.map(c=>c.entries[0].id))}</div>`:''}
      ${member?'<div class="rr-leaders">仅统计所选角色挂链的轮次，明细保留同轮队友。<button data-review-member="0">返回全团</button></div>':''}
      <div class="rr-insight"><strong>${pattern.mode?'整晚推测 · '+tactics[pattern.mode]:'整晚打法待确认'}</strong>　${pattern.total} 轮完整记录中，${pattern.split} 轮一人明显提前，${pattern.all} 轮六人集中，${pattern.total-pattern.split-pattern.all} 轮不明显。
        <details><summary>推测依据</summary>六人相差不超过 2 秒视为集中。第一人至少提前 5 秒、后五人跨度不超过 3 秒，且提前量至少为后五人跨度的两倍，才算明显提前。至少 3 把支持同一模式且占完整轮次的 75% 才给建议。只用于描述时间分布，不能据此判定失误。</details></div>
      <p class="rr-note">${together?'跨度从最早算到最晚。':'提前量是第一人与第二人的间隔，跨度从第二人算到最后一人。'}按挂链时间归入阶段。缺记录、跨截止或移除时伴随阵亡的轮次单列。日志无法确认口令和站位。</p>
    </section>`;
  }
  function bindPanels() {
    const refresh = () => { iaSetHash(reviewHash()); results(); };
    for (const button of root.querySelectorAll('[data-review-member]')) {
      button.onclick = () => {
        const id = Number(button.dataset.reviewMember);
        member = id;
        get('#rrMember').value = String(id);
        changesOnly = focus===EGG && !!member;
        refresh();
        get('.rr-panel').scrollIntoView({block:'nearest'});
      };
    }
    for (const button of root.querySelectorAll('[data-review-phase]')) {
      const stages = get('#rrPhase');
      button.hidden = ![...stages.options].some(o=>o.value===button.dataset.reviewPhase);
      button.onclick = () => {
        stages.value = button.dataset.reviewPhase;
        stages.dispatchEvent(new Event('change',{bubbles:true}));
      };
    }
    for (const button of root.querySelectorAll('[data-review-focus]')) {
      button.onclick = () => {
        get('#rrFocus').value = button.dataset.reviewFocus;
        get('#rrFocus').dispatchEvent(new Event('change',{bubbles:true}));
        get('[data-review-focus][aria-pressed=true]')?.focus({preventScroll:true});
      };
    }
    if (get('#rrStrategy')) get('#rrStrategy').onchange = e => { strategy = e.target.value; refresh(); get('#rrStrategy').focus({preventScroll:true}); };
    if (get('#rrChanges')) get('#rrChanges').onchange = e => { changesOnly = e.target.checked; refresh(); get('#rrChanges').focus({preventScroll:true}); };
    if (!get('.rr-roster')) return;
    const read = () => ({
      mode:get('#rrArrangement').value,
      teams:[...root.querySelectorAll('.rr-roster')].map(el=>new Set([...el.querySelectorAll('input:checked')].map(box=>Number(box.value)))),
      swaps:new Set([...root.querySelectorAll('[data-swap][aria-pressed=true]')].map(el=>Number(el.dataset.swap)))
    });
    const edit = value => {
      draft = value;
      const editor = get('.rr-assignment');
      editor.outerHTML = teamEditor(draft || plan || suggestedPlan());
      bindPanels();
      get(draft?'#rrArrangement':'.rr-plan summary').focus({preventScroll:true});
    };
    get('#rrArrangement').onchange = e => edit(suggestedPlan(e.target.value));
    if (get('#rrSuggest')) get('#rrSuggest').onclick = () => edit(suggestedPlan());
    if (get('#rrDiscard')) get('#rrDiscard').onclick = () => edit(null);
    const update = () => {
      draft = read();
      get('#rrSelection').textContent = selectionText(draft);
      get('#rrConfirm').disabled = !validPlan(draft);
      get('#rrDiscard').hidden = false;
      get('.rr-tools').classList.add('rr-when-open');
    };
    for (const box of root.querySelectorAll('.rr-roster')) box.onchange = update;
    for (const button of root.querySelectorAll('[data-swap]')) button.onclick = () => {
      const i = Number(button.dataset.swap);
      button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
      update();
      button.textContent = '第 '+roster.attempts[i].id+' 把 · '+(evidence.teamIndex(draft,i,1)?'B':'A');
      get('.rr-schedule summary').textContent = '逐把调整 · 已改 '+draft.swaps.size+' 把';
    };
    get('#rrConfirm').onclick = () => {
      const next = read();
      if (!validPlan(next)) return;
      plan = next; draft = null; changesOnly = false;
      refresh();
      get('.rr-panel').scrollIntoView({block:'nearest'});
      get('#rrChanges').focus({preventScroll:true});
    };
    if (get('#rrForget')) get('#rrForget').onclick = () => { plan = draft = null; changesOnly = false; refresh(); };
  }
  function eggSummary(w) {
    const state = w.reason || (!w.checked ? '八人拿蛋' : w.absent.length ? '分工不同' : '原组到齐');
    return `<span class="rr-wave ${w.absent.length?'rr-change':''}">第 ${w.number} 轮 · ${w.group?w.group+' · ':''}${state}</span>`;
  }
  function fightSummary(f,scale) {
    if (focus===EGG) {
      const all = visibleWaves(f), changed = all.filter(w=>w.absent.length);
      const later = laterPicks(f).length;
      return `<span>${all.map(eggSummary).join('')}${later?'<small>其他阶段 '+later+' 次拿蛋</small>':''}
        ${changed.map(w=>`<small>第 ${w.number} 轮未见 ${names(f,w.absent)}　组外 ${names(f,w.outside)}</small>`).join('')}</span>`;
    }
    if (focus===CHAIN) return `<span>${rounds(f).map(c=>c.reason ? '<small>待核 · '+c.reason+'</small>' :
      `<span class="rr-spread">${spanLabel()} <b>${seconds(c.span)}</b><span class="rr-line" aria-hidden="true"><i style="width:${100*c.span/scale}%"></i></span></span>
        ${together?'':'<small>'+player(f,c.entries[0].id)+' 提前 '+seconds(c.ahead)+'</small>'}`).join('')}</span>`;
    if (Number(focus)) {
      const hits = markers(f).filter(e=>e.skill===Number(focus));
      return `<span>${hits.length} 次直接命中<small>首次 ${clock(hits[0].t,true)} ${player(f,hits[0].id)}</small></span>`;
    }
    const first = evidence.firstDeaths(f);
    const selected = first.filter(d=>matches(f,d));
    if (selected.length) return `<span>${selected.map(d=>`${player(f,d.id)}<small>${clock(d.t)} ${first.length>1?'同时首死':'全团首死'} · ${esc(report.skills[d.skill]?.name || '未知')}</small>`).join('')}</span>`;
    return '<span class="rr-note">'+(first[0]?.t<=until(f)?'全团首死在筛选范围外':'范围内未见首死')+'</span>';
  }
  function overview() {
    const eggMode = plan ? '已确认 · '+modes[plan.mode] : roster.mode?'推测 · '+modes[roster.mode]:'暂不推测分工';
    const chainMode = strategy!=='auto' ? '手动 · '+tactics[strategy] : pattern.mode?'推测 · '+tactics[pattern.mode]:'暂不推测打法';
    const eggDescription = plan ? '查看每轮实际拿蛋与分工差异' :
      roster.mode ? roster.coverage+' / '+roster.total+' 轮符合常见组合' : '整晚有 '+roster.total+' 轮完整记录';
    return `<div class="rr-overview">
      <button data-review-focus="${EGG}"><b>P1 搬蛋</b>${eggMode}<small>${eggDescription}</small></button>
      <button data-review-focus="${CHAIN}"><b>P2 断链</b>${chainMode}<small>${pattern.total} 轮完整，${pattern.split} 轮一人明显提前，${pattern.all} 轮六人集中</small></button>
    </div>`;
  }
  function results(id, restoring=false, previous=null) {
    const all = report.fights;
    help(null);
    roster = evidence.roster(all,until);
    pattern = evidence.chainPattern(all,until);
    together = (strategy==='auto' ? pattern.mode : strategy)!=='split';
    const pool = all.filter(f=>(!boss || keyOf(f)===boss) && evidence.present(f,member));
    const scope = pool.filter(f=>evidence.reached(f,phase,until(f)) && (!Number(focus) || f.special));
    const list = scope.filter(relevant);
    const excluded = restoring && !list.some(f=>f.id===id);
    if (excluded) iaSetHash(reviewHash());
    const deaths = list.reduce((n,f)=>n+rows(f).length,0);
    const chainRows = list.flatMap(rounds);
    const comparable = chainRows.filter(c=>!c.reason);
    const scale = Math.max(1,...comparable.map(c=>c.span));
    const specials = list.filter(f=>f.special);
    const supported = all.some(f=>f.special && (!boss || keyOf(f)===boss));
    const afterCut = !includeLate && phase && phase!=='?' ? pool.filter(f=>(!Number(focus) || f.special) &&
      !evidence.reached(f,phase,until(f)) && evidence.reached(f,phase,f.duration)).length : 0;
    for (const opt of get('#rrFocus').options) {
      if (Number(opt.value)) opt.disabled = !supported;
    }
    const count = skill => specials.reduce((n,f)=>n+markers(f).filter(e=>e.skill===skill).length,0);
    const metric = (n,name) => '<div><b>'+n+'</b>'+name+'</div>';
    const shortcuts = [['','整晚概览'],[EGG,'搬蛋核对'],[CHAIN,'断链对照']];
    get('#rrResults').innerHTML = `
      ${supported?'<div class="rr-modes" role="group" aria-label="复盘视图">'+shortcuts.map(([id,label])=>
        `<button data-review-focus="${id}" aria-pressed="${id===focus}">${label}</button>`).join('')+'</div>':''}
      ${excluded?`<div class="rr-excluded" role="status">校正后第 ${id} 把不在当前范围，已从统计中移出。 <button class="btn btn-secondary" id="rrUndo">撤销本次校正</button></div>`:''}
      <div class="rr-metrics">${metric(list.length+' / '+scope.length,'匹配把数 / 范围内灭团')}${metric(deaths,'阵亡次数')}
      ${specials.length ? metric(count(1292403),'吃波直接命中')+metric(count(1307635),'喷溅直接命中')+metric(comparable.length,'可对照断链轮次') : ''}</div>
      ${supported && !phase && !focus && !member ? overview() : ''}
      <p class="rr-note">整晚 ${all.length} 把灭团${phase?'，统计范围为 '+stageName(phase):''}。${afterCut?'另有 '+afterCut+' 把在截止后才进入 '+stageName(phase)+'，勾选「查看全程」可见。':''}${supported?'专属机制仅含史诗乌拉特克。直接命中含完全吸收，不能单独证明灭团原因。':'当前首领与难度仅提供阵亡及伤害记录，暂无专属机制分析。'}</p>
      <p class="rr-note">日志不记录语音口令。整晚有 ${all.filter(f=>f.pause).length} 把疑似停手。
        ${includeLate?'当前显示全程。':'默认排除疑似停手或手动标记之后的记录，可展开核对和校正。'}
        ${!includeLate && !member && !boss && !focus && !phase?'全程共 '+all.reduce((n,f)=>n+f.deaths.length,0)+' 次阵亡。':''}</p>
      ${focus===EGG?eggPanel(scope):focus===CHAIN?chainPanel(chainRows,scope):Number(focus)?'':groupSummary(list)}
      <div class="rr-list">${list.map(f => {
        const endPhase = stageName(evidence.phaseAt(f,until(f)));
        return `<details class="rr-fight" data-fight="${f.id}">
          <summary><span class="rr-id">第 ${f.id} 把</span><span>${esc(titleOf(f))}<small>${clock(f.duration)}　${f.pct==null?'':'剩余 '+f.pct+'%'}　${phase?'筛选 '+stageName(phase):'截至 '+endPhase}</small></span>
          ${fightSummary(f,scale)}
          <span class="rr-end">${rows(f).length} 次阵亡<small>${cutLabel(f)}</small></span>
          <span aria-hidden="true" class="rr-chev">⌄</span></summary><div class="rr-detail"></div></details>`;
      }).join('') || '<p class="rr-note">没有符合筛选的场次。请重置筛选或查看全部记录。</p>'}</div>`;
    bindPanels();
    if (excluded && previous) {
      get('#rrUndo').onclick = () => {
        if (previous.cut==null) cuts.delete(id);
        else cuts.set(id,previous.cut);
        includeLate = get('#rrLate').checked = previous.includeLate;
        results(id,true);
      };
      get('.rr-excluded').scrollIntoView({block:'nearest'});
    }
    for (const el of root.querySelectorAll('.rr-fight')) {
      const f = list.find(x=>x.id===Number(el.dataset.fight));
      let skipOnce = restoring && f.id===id;
      el.ontoggle = () => {
        if (!el.isConnected) return;
        if (!el.open) {
          if (location.hash===reviewHash(f.id)) iaSetHash(reviewHash());
          return;
        }
        detail(el,f);
        if (location.hash!==reviewHash(f.id)) iaSetHash(reviewHash(f.id));
        if (!skipOnce) track('fight');
        skipOnce = false;
      };
      if (f.id===id) {
        el.open = true;
        requestAnimationFrame(()=>el.scrollIntoView({block:'start'}));
      }
    }
  }
  function eggDetail(f) {
    const picks = events => events.map(e=>`<span class="rr-event ${member===e.id?'rr-selected':''}">${clock(e.t,true)} ${player(f,e.id)}</span>`).join('');
    const context = w => {
      const deaths = w.absent.map(id=>f.deaths.findLast(d=>d.id===id && d.t<=w.picks.at(-1).t))
        .filter(d=>d && active(f,d));
      if (!deaths.length) return '';
      return `<p class="rr-note">本轮最后一次拿蛋前曾阵亡　${deaths.map(d=>player(f,d.id)+' '+clock(d.t,true)+' '+spell(f,d.skill)).join('　')}。未核对战复，无法确认当时是否存活。</p>`;
    };
    const opening = visibleWaves(f).map(w=>`<div class="rr-round"><div>P1 · ${eggSummary(w)}</div>
      ${w.absent.length?`<p>原组未见拿蛋　${names(f,w.absent)}</p>
        <p>组外拿到蛋　${names(f,w.outside)}</p>
        ${context(w)}
        <p class="rr-note">日志无法确认临时换人安排，也不能推断谁替了谁。</p>`:''}
      ${picks(w.picks)}</div>`).join('');
    return opening + groups(laterPicks(f),e=>evidence.phaseAt(f,e.t)).map(a=>
      `<div class="rr-round">${stageName(evidence.phaseAt(f,a[0].t))} · 只列拿蛋记录<div>${picks(a)}</div></div>`).join('');
  }
  function chainDetail(f) {
    return rounds(f).map(c=>{
      const start = c.entries[together?0:1]?.end;
      const note = c.reason ? '待核 · '+c.reason+'，不计算跨度。' :
        comparisonLabel()+'　'+spanLabel()+' <b>'+seconds(c.span)+'</b>';
      return `<div class="rr-round"><p>${stageName(c.stage)} · 第 ${c.number} 轮　${note}</p>
        <div class="rr-table"><table><thead><tr><th>角色</th><th>挂链</th><th>移除</th><th>${c.reason?'备注':together?'与最早移除相差':'与后五人最早移除相差'}</th></tr></thead><tbody>
        ${c.entries.map((e,i)=>{
          const info = c.reason ? (e.died?'阵亡前后 0.1 秒':e.late?'截止后':e.end==null?'移除未知':'—') :
            (i===0 && !together ? '提前 '+seconds(c.ahead) : '+'+seconds(e.end-start));
          return `<tr class="${member===e.id?'rr-selected':''}"><td>${player(f,e.id)}</td><td>${clock(e.t,true)}</td><td>${e.late?'截止后':clock(e.end,true)}</td><td>${info}</td></tr>`;
        }).join('')}</tbody></table></div></div>`;
    }).join('');
  }
  function mechanism(f) {
    if (!f.special) return '<p class="rr-note">这场提供阵亡与伤害记录，尚未配置专属机制。</p>';
    const visible = markers(f);
    const section = (key,title,content) => !content || focus && focus!==String(key) ? '' :
      `<section class="rr-mechanic"><h4>${spell(f,key)} · ${title}</h4>${content}</section>`;
    const rows = skill => visible.filter(e=>e.skill===skill).map(e=>`<span class="rr-event">${stageName(evidence.phaseAt(f,e.t))} · ${clock(e.t,true)} ${player(f,e.id)}</span>`).join('');
    return section(1307612,'拿到蛋的时间',eggDetail(f))+
      section(1307635,'受到喷溅，无法仅据此推断碰撞双方',rows(1307635))+
      section(1311611,'移除时刻',chainDetail(f))+section(1292403,'直接命中',rows(1292403))+
      section(1310763,'直接命中',rows(1310763));
  }
  function detail(el,f) {
    const node = el.querySelector('.rr-detail');
    const phases = f.phases.map(p=>'P'+p.id+' · '+clock(p.t)).join('　');
    node.innerHTML = `<div class="rr-bar"><span>${esc(phases) || '未提供阶段'}</span>
      <button class="btn btn-secondary" data-copy="${f.id}">复制这把链接</button>
      <a href="${wcl(f.id)}" target="_blank" rel="noopener noreferrer">WCL 原场次 ↗</a></div>
      <p class="rr-note">${f.pause ?
        `<strong>疑似停手 · ${clock(f.pause.t,true)}</strong>　前 4 秒施法且前后 4 秒内没阵亡的 ${f.pause.before} 人中，后 4 秒仅 ${f.pause.after} 人继续施法。前 4 秒至后 12 秒内共 ${f.pause.fallen} 人阵亡。转阶段或被迫移动也可能导致停手。` :
        '没有足够证据推断集体停手，默认保留全程。'}</p>
      <form class="rr-cut"><label>实际喊灭时间 <input aria-label="实际喊灭时间" placeholder="分:秒" value="${cuts.has(f.id)&&cut(f)<f.duration?clock(cut(f)):''}" inputmode="text"></label>
        <button class="btn btn-secondary">应用</button><button class="btn btn-secondary" type="button" data-keep>这把保留全程</button>
        <button class="btn btn-secondary" type="reset">恢复自动判断</button><span role="status"></span></form>
      <p class="rr-note">校正、分工和筛选仅本次查看生效，不随链接分享。${includeLate?'当前查看全程，手动应用时间后切回截止范围。':''}</p>
      ${mechanism(f)}
      <h4>阵亡记录 · ${rows(f).length}</h4>
      ${rows(f).map(d=>`<div class="rr-death"><time>${clock(d.t,true)}</time>${player(f,d.id)}
        ${spell(f,d.skill)}
        ${d.prior.length?`<details><summary>死前伤害</summary>${d.prior.map(e=>`<div class="rr-hit">${clock(e.t,true)} ${spell(f,e.skill)} ${Number(e.amount).toLocaleString('zh-CN')}</div>`).join('')}</details>`:'未记录明细'}</div>`).join('') || '<p class="rr-note">该范围内没有阵亡记录。</p>'}`;
    const form = node.querySelector('form');
    function calibrate(t) {
      const previous = {cut:cuts.get(f.id),includeLate};
      if (t==null) cuts.delete(f.id);
      else cuts.set(f.id,t);
      if (t!=null && t<f.duration) includeLate = get('#rrLate').checked = false;
      results(f.id,true,previous);
    }
    form.querySelector('[data-keep]').onclick = () => calibrate(f.duration);
    form.onsubmit = e => {
      e.preventDefault();
      const input = /^(\d{1,3})[:：]([0-5]\d)$/.exec(form.querySelector('input').value.trim());
      const t = input && (Number(input[1])*60+Number(input[2]))*1000;
      if (!input || t>f.duration) {form.querySelector('[role=status]').textContent='请填写战斗内的分:秒，例如 3:20。';return;}
      calibrate(t);
    };
    form.onreset = e => { e.preventDefault(); calibrate(); };
  }

  function help(button) {
    const tip = get('.rr-tooltip');
    if (!tip) return;
    tip.hidden = !button;
    if (!button) return;
    const [name,alias,desc] = descriptions.get(Number(button.dataset.help));
    tip.textContent = name+'（'+alias+'）　'+desc;
    const rect = button.getBoundingClientRect();
    tip.style.left = Math.max(10,Math.min(rect.left,innerWidth-tip.offsetWidth-12))+'px';
    tip.style.top = (rect.bottom+tip.offsetHeight+12<innerHeight?rect.bottom+6:Math.max(6,rect.top-tip.offsetHeight-6))+'px';
  }
  root.addEventListener('error',e=>{if (e.target.tagName==='IMG') e.target.hidden=true;},true);
  root.addEventListener('pointerover',e=>help(e.target.closest('[data-help]')));
  root.addEventListener('pointerout',e=>{if (e.target.closest('[data-help]')) help(null);});
  root.addEventListener('focusin',e=>help(e.target.closest('[data-help]')));
  root.addEventListener('focusout',()=>help(null));
  document.addEventListener('keydown',e=>{if (e.key==='Escape' && report) help(null);});
  document.addEventListener('scroll',()=>{
    if (report && get('.rr-tooltip:not([hidden])')) help(get('[data-help]:hover'));
  },true);
  root.addEventListener('click',async e=>{
    help(e.target.closest('[data-help]'));
    const button = e.target.closest('[data-copy]');
    if (!button) return;
    const url = location.origin+'/'+reviewHash(button.dataset.copy);
    const toast = get('.rr-toast');
    try {
      await navigator.clipboard.writeText(url);
      if (!toast.isConnected) return;
      track('copy');
      toast.textContent = '复盘链接已复制，队友登录后即可查看。';
      setTimeout(()=>toast.replaceChildren(),3000);
    } catch {
      toast.innerHTML = '<label>请手动复制 <input readonly aria-label="复盘链接"></label>';
      const box = toast.querySelector('input');
      box.value=url;
      box.select();
      const close=document.createElement('button');
      close.className='btn btn-secondary';
      close.textContent='关闭';
      close.onclick=()=>toast.replaceChildren();
      toast.append(close);
    }
  });
  return {matches:hash=>route.test(hash),show,leave};
})();
