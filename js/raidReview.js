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
    owner = controller = report = people = code = cuts = null;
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
  function resetFilters() { member = 0; boss = focus = ''; includeLate = false; }
  async function load(key,fight) {
    controller?.abort();
    const task = controller = new AbortController();
    const notice = get('#rrNotice'), submit = get('form button');
    const valid = () => task === controller && owner === window.CloudSync?.getCachedUser()?.id;
    code = key;
    report = null;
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
  const active = (f,e) => includeLate || e.t <= cut(f);
  const matches = (f,e) => active(f,e) && (!member || member===e.id);
  const keyOf = f => f.boss+' · '+f.difficulty;
  const titleOf = f => getDifficultyText(f.difficulty)+' · '+getBossName(f.boss);
  const rows = f => f.deaths.filter(d => matches(f,d));
  const markers = f => f.events.filter(e => matches(f,e));
  const rounds = f => f.chains.filter(c => c.group.some(e => matches(f,e)));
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
    const first = list.map(f=>({f,d:f.deaths[0]})).filter(({f,d})=>d && matches(f,d));
    const ordered = groups(first,x=>x.d.skill).sort((a,b)=>b.length-a.length);
    return ordered.length ? `<div class="rr-first"><strong>首死技能分布</strong>${ordered.map(a =>
      '<span>'+spell(a[0].f,a[0].d.skill)+' <b>× '+a.length+'</b></span>').join('')}</div>` : '';
  }
  function choose(label,id,options,value) {
    return `<label>${label}<select id="${id}">${options.map(([v,t]) => `<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  function draw(target) {
    const all = report.fights;
    const selected = target === 'last' ? all.at(-1) : all.find(f=>f.id===Number(target));
    const roster = [...people.values()];
    for (const a of groups(roster,p=>p.name)) for (const p of a) p.label = p.name+(a.length>1?' #'+p.id:'');
    const bosses = groups(all,keyOf).map(a=>[keyOf(a[0]),titleOf(a[0])]);
    get('#rrBody').innerHTML = `<div class="rr-bar"><h2>${new Date(report.startTime).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})} · ${bosses.length===1?esc(bosses[0][1]):bosses.length+' 组首领战斗'}</h2>
      <button class="btn btn-secondary" data-copy="">复制整晚链接</button></div>
      <div class="rr-controls">
      ${choose('首领与难度','rrBoss',[['','全部首领'],...bosses],boss)}
      ${choose('角色','rrMember',[[0,'全团'],...roster.map(p=>[p.id,p.label])],member)}
      ${choose('查看内容','rrFocus',[['','全部记录'],['deaths','阵亡'],['1307612','搬蛋'],['1307635','喷溅'],['1311611','断链'],['1292403','吃波'],['1310763','溃烂爆发']],focus)}
      <label class="rr-check"><input id="rrLate" type="checkbox" ${includeLate?'checked':''}>查看全程</label>
      <button class="btn btn-secondary" id="rrClear">重置筛选</button></div>
      <div id="rrResults"></div><div class="rr-tooltip" role="tooltip" hidden></div><div role="status" class="rr-toast"></div>`;
    get('.rr-controls').onchange = () => {
      boss = get('#rrBoss').value;
      member = Number(get('#rrMember').value);
      focus = get('#rrFocus').value;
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
    if (focus==='1311611') return rounds(f).length;
    if (focus) return markers(f).some(e=>e.skill===Number(focus));
    return !member || rows(f).length || markers(f).length || rounds(f).length || f.roles[member];
  }
  function results(id, restoring=false) {
    const all = report.fights;
    const list = all.filter(f => (!boss || keyOf(f)===boss) && (id===f.id || relevant(f)));
    const deaths = list.reduce((n,f)=>n+rows(f).length,0);
    const comparable = list.flatMap(f=>rounds(f).filter(c=>c.spread!=null && (includeLate || c.group.at(-1).end<=cut(f))));
    const specials = list.filter(f=>f.special);
    const supported = all.some(f=>f.special && (!boss || keyOf(f)===boss));
    for (const opt of get('#rrFocus').options) {
      if (Number(opt.value)) opt.disabled = !supported;
    }
    const count = skill => specials.reduce((n,f)=>n+markers(f).filter(e=>e.skill===skill).length,0);
    const metric = (n,name) => '<div><b>'+n+'</b>'+name+'</div>';
    get('#rrResults').innerHTML = `
      <div class="rr-metrics">${metric(list.length+' / '+all.length,'匹配把数 / 全部灭团')}${metric(deaths,'阵亡次数')}
      ${specials.length ? metric(count(1292403),'吃波直接命中')+metric(count(1307635),'喷溅直接命中')+metric(comparable.length,'可对照断链轮次') : ''}</div>
      <p class="rr-note">${supported?'专属机制统计仅含史诗乌拉特克，直接命中按伤害事件计，含完全吸收。':'当前首领与难度仅提供阵亡及伤害记录，暂无专属机制分析。'}首死只看全团第一位。命中和首死都不能单独证明灭团原因。</p>
      <p class="rr-note">日志不记录语音口令。整晚有 ${all.filter(f=>f.pause).length} 把疑似停手。
        ${includeLate?'当前显示全程。':'默认排除疑似停手或手动标记之后的记录，可展开核对和校正。'}
        ${!includeLate && !member && !boss && !focus?'全程共 '+all.reduce((n,f)=>n+f.deaths.length,0)+' 次阵亡。':''}</p>
      ${groupSummary(list)}
      <div class="rr-list">${list.map(f => {
        const first = f.deaths[0];
        return `<details class="rr-fight" data-fight="${f.id}">
          <summary><span class="rr-id">第 ${f.id} 把</span><span>${esc(titleOf(f))}<small>${clock(f.duration)}　${f.pct==null?'':'剩余 '+f.pct+'%'}　${f.phases.length?'P'+f.phases.at(-1).id:''}</small></span>
          <span>${first && active(f,first) ? player(f,first.id)+'<small>'+clock(first.t)+' 首死 · '+esc(report.skills[first.skill]?.name || '未知')+'</small>' : '无首死记录'}</span>
          <span class="rr-end">${rows(f).length} 次阵亡<small>${cutLabel(f)}</small></span>
          <span aria-hidden="true" class="rr-chev">⌄</span></summary><div class="rr-detail"></div></details>`;
      }).join('') || '<p class="rr-note">没有符合筛选的场次。请重置筛选或查看全部记录。</p>'}</div>`;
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
  function mechanism(f) {
    if (!f.special) return '<p class="rr-note">这场提供阵亡与伤害记录，尚未配置专属机制。</p>';
    const visible = markers(f);
    const section = (key,title,content) => !content || focus && focus!==String(key) ? '' :
      `<section class="rr-mechanic"><h4>${spell(f,key)} · ${title}</h4>${content}</section>`;
    const rows = skill => visible.filter(e=>e.skill===skill).map(e=>`<span class="rr-event">${clock(e.t,true)} ${player(f,e.id)}</span>`).join('');
    const links = rounds(f).map(({group,spread})=>{
      const comparable = spread!=null && (includeLate || group.at(-1).end<=cut(f));
      return `<p>${comparable?'按一人先断、五人一起断对照，后五人跨度 <b>'+(spread/1000).toFixed(3)+' 秒</b>':'记录不全、与死亡相邻或跨过统计截止时间，本轮不作同步对照。'}</p>
        ${group.map(e=>`<span class="rr-event">${player(f,e.id)} ${e.end==null?'移除未知':!includeLate && e.end>cut(f)?'截止后':clock(e.end,true)}</span>`).join('')}`;
    }).join('');
    return section(1307612,'拿到蛋的时间',rows(1307612))+
      section(1307635,'受到喷溅，无法仅据此推断碰撞双方',rows(1307635))+
      section(1311611,'移除时刻',links)+section(1292403,'直接命中',rows(1292403))+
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
      <p class="rr-note">校正仅本次查看生效，不随链接分享。</p>
      ${mechanism(f)}
      <h4>阵亡记录 · ${rows(f).length}</h4>
      ${rows(f).map(d=>`<div class="rr-death"><time>${clock(d.t,true)}</time>${player(f,d.id)}
        ${spell(f,d.skill)}
        ${d.prior.length?`<details><summary>死前伤害</summary>${d.prior.map(e=>`<div class="rr-hit">${clock(e.t,true)} ${spell(f,e.skill)} ${Number(e.amount).toLocaleString('zh-CN')}</div>`).join('')}</details>`:'未记录明细'}</div>`).join('') || '<p class="rr-note">该范围内没有阵亡记录。</p>'}`;
    const form = node.querySelector('form');
    form.querySelector('[data-keep]').onclick = () => { cuts.set(f.id,f.duration); results(f.id,true); };
    form.onsubmit = e => {
      e.preventDefault();
      const input = /^(\d{1,3})[:：]([0-5]\d)$/.exec(form.querySelector('input').value.trim());
      const t = input && (Number(input[1])*60+Number(input[2]))*1000;
      if (!input || t>f.duration) {form.querySelector('[role=status]').textContent='请填写战斗内的分:秒，例如 3:20。';return;}
      cuts.set(f.id,t);
      includeLate = get('#rrLate').checked = false;
      results(f.id,true);
    };
    form.onreset = e => { e.preventDefault(); cuts.delete(f.id); results(f.id,true); };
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
  root.addEventListener('keydown',e=>{if (e.key==='Escape') help(null);});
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
