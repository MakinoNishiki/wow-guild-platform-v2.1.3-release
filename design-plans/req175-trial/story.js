'use strict';

const paper = document.querySelector('#paper');
const prologue = document.querySelector('#prologue');
const reviewMode = location.pathname.startsWith('/design-plans/req175-trial/');
document.querySelector('#begin-story').onclick = () => go('fork');
if (!reviewMode) {
  const tracking = document.createElement('script');
  tracking.src = '/js/track.js';
  tracking.onload = () => window.WBTrack?.pageView('index:trial');
  document.head.append(tracking);
}
const scene = document.querySelector('#scene');
const plate = scene.querySelector('.plate');
const basePlate = plate.innerHTML;
const identity = document.querySelector('#identity');
const music = document.querySelector('#music');
const soundtrack = document.querySelector('#soundtrack');
soundtrack.volume = 0.45;
music.onclick = async () => {
  if (soundtrack.paused) {
    try { await soundtrack.play(); }
    catch { status('配乐未能播放，请再点一次音乐开关。'); }
  } else soundtrack.pause();
};
function musicState() {
  music.setAttribute('aria-pressed', String(!soundtrack.paused));
  music.textContent = soundtrack.paused ? '♫ 音乐关' : '♫ 音乐开';
}
soundtrack.addEventListener('play', musicState);
soundtrack.addEventListener('pause', musicState);

let screen = 'fork', fork, position, path, pick, shared, saved;
let firstMove, riderIndex, gateMove, lastMove;
let nickname = '', logged = false, profilePublic = false, displayResult = false;
let previewUrl = '';
identity.onchange = () => {
  logged = identity.value === 'member';
  if (['archive','visitor','login'].includes(screen)) go('result');
};
function el(type, text = '', cls = '') {
  const element = document.createElement(type);
  if (cls) element.className = cls;
  if (text) element.textContent = text;
  return element;
}
function btn(label, click, cls = '') {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = click;
  return b;
}
function zone(cls = 'row') {
  const node = el('div', '', cls);
  paper.append(node);
  return node;
}
function note(text, style = 'record') { paper.append(el('p', text, style)); }
function status(text) {
  let field = paper.querySelector('[role=status]');
  if (!field) {
    field = el('p', '', 'status');
    field.setAttribute('role', 'status');
    paper.append(field);
  }
  field.textContent = text;
}
function heading(chapter, title, intro) {
  paper.append(el('div', chapter, 'chapter'), el('h2', title), el('p', intro));
}
function nextChapter(chapter, title, previous, intro) {
  heading(chapter, title, intro);
  paper.querySelector('h2').after(el('p', previous, 'record'));
}
function showPlate(ending) {
  scene.className = 'motif-' + ending.motif;
  scene.style.setProperty('--accent', IconMap.classColor(ending.job));
  const img = el('img');
  img.alt = ending.spec + '专精徽记';
  img.src = iconUrl(ending);
  const seal = el('div', '', 'seal');
  seal.append(img);
  plate.replaceChildren(seal, el('div', '冒险手记　／　' + ending.title, 'region'), el('h1', ending.job + ' · ' + ending.spec));
}
function go(next) {
  screen = next;
  render();
  paper.tabIndex = -1;
  paper.focus({preventScroll:true});
  if (next !== 'prologue' && matchMedia('(max-width:760px)').matches) paper.scrollIntoView({block:'start'});
}
function start() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  fork = position = path = pick = shared = null;
  firstMove = gateMove = lastMove = null;
  riderIndex = null;
  nickname = '';
  go('prologue');
}
function choices(items, act) {
  const buttons = zone('answers');
  for (const [label, value] of items) buttons.append(btn(label, () => act(value), 'choice'));
}
function riderScene() { return riderScenes[forks.indexOf(fork)]; }
function riderDecision() { return riderScene().options[riderIndex]; }
function crossingCandidates() {
  const ids = path[2].split(' ');
  // Give the player a fresh view of the gate, independent of the menu order at the wheel.
  return ids.slice(1).concat(ids[0]);
}
function freeDriver() {
  return riderIndex === 0
    ? {action:'我去割开赶车人的衣袖。栅门等人过了再关。', effect:'你拉着人一块儿跌到栅内。迟了一步的门闩震得直响，车和人都过来了。'}
    : {action:'把门交给护卫，我先解开卡在铁钉上的衣袖。', effect:'护卫用肩扛住木栅，你解开衣袖。赶车人抽回手时，手里还紧紧抓着缰绳。'};
}
function finishJourney() {
  // Within the approach chosen by the player, two observations carry the verdict.
  // The practical rescue at the gate abstains. With a split vote, keep the first
  // observed recommendation and present the other as an equally plausible reading.
  const observations = [firstMove, gateMove, lastMove].filter(Boolean);
  const repeated = observations.find((id, i) => observations.indexOf(id) < i);
  pick = endings.get(repeated || firstMove);
  go('result');
}
function render() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
  paper.replaceChildren();
  plate.innerHTML = basePlate;
  scene.className = '';
  identity.closest('label').hidden = !reviewMode || !['result','archive','visitor','login'].includes(screen);
  paper.classList.toggle('cover-page',screen === 'prologue');
  switch (screen) {
    case 'prologue':
      paper.append(prologue);
      break;
    case 'fork':
      heading('第一幕　／　东瘟疫之地','最后一个位置留给谁','赶车人正要收起踏板，一个受伤的信使扶着车辕站起来。他走不动了。最后一个位置已经堆满药箱。天亮前要把药送到，若是载他，就得把一箱留下。');
      choices(forks.map(f => [f.choice, f]), f => { fork = f; go('position'); });
      note('“你拿主意吧。”赶车人还握着缰绳。','muted');
      break;
    case 'position':
      heading('第二幕　／　车轮陷落','赶车人需要两只手',fork.next + ' 前轮滑进沟里。赶车人把缰绳绕上手臂：“我来扳车轮。你替我看着哪边？”');
      note(fork.effect);
      choices(Object.entries(routes).map(([key,r]) => [r.action,key]), key => { position = key; go('approach'); });
      zone().append(btn('返回上一幕', () => go('fork'),'link'));
      break;
    case 'approach':
      heading('第二幕　／　车轮陷落','雾里又多了几道身影',routes[position].prompt);
      note(routes[position].effect);
      choices(pathsByPosition[position].map(p => [p[0],p]), p => { path = p; go('method'); });
      zone().append(btn('重新选择站位', () => go('position'),'link'));
      break;
    case 'method':
      heading('第二幕　／　交锋','下一击就要来了',path[1]);
      choices(path[2].split(' ').map(id => [endings.get(id).action,id]), id => {
        firstMove = id;
        go('rider');
      });
      zone().append(btn('回到上一步', () => go('approach'),'link'));
      break;
    case 'rider':
      nextChapter('第三幕　／　山路折返','只剩一匹空鞍的马',endings.get(firstMove).effect,riderScene().request);
      choices(riderScene().options.map((option, i) => [option.action, i]), i => {
        riderIndex = i;
        go('gate');
      });
      zone().append(btn('回到车轴旁', () => go('method'),'link'));
      break;
    case 'gate': {
      const company = riderIndex === 0
        ? '年轻护卫还没回来。赶车人只好一个人去抬门，棉布袖口却让铁钉钩住了。'
        : '留下的年轻护卫抢先顶住门，伸手去接他的赶车人却被铁钉钩住了袖口。';
      nextChapter('第四幕　／　雾尽处','门闩还差一寸',riderDecision().effect,company + ' 栅外传来刮木头的声音。两个推门人正向里退，散落的药瓶在车板上滚来滚去。');
      const options = crossingCandidates().map(id => [crossingPages[id].action, id]);
      options.push([freeDriver().action, null]);
      choices(options, id => {
        gateMove = id;
        lastMove = null;
        if (gateMove === firstMove) finishJourney();
        else go('errand');
      });
      zone().append(btn('回到山路', () => go('rider'),'link'));
      break;
    }
    case 'errand': {
      nextChapter('第四幕　／　最后一趟','雾里还有一辆板车',gateMove ? crossingPages[gateMove].effect : freeDriver().effect,'木栅外的铁环响了两声。推门人侧耳一听，立刻把小门打开：“我们的人，送伤员回来了！”雾中一人扶着伤腿，另一人握着木杠，车轮陷在碎石里。就差这段路了。');
      const options = gateMove ? [gateMove, firstMove] : crossingCandidates();
      choices(options.map(id => [crossingPages[id].errand, id]), id => { lastMove = id; finishJourney(); });
      zone().append(btn('回到木栅', () => go('gate'),'link'));
      break;
    }
    case 'invite':
      heading('冒险手记　／　群友来信',shared ? '一页从东瘟疫之地寄来的手记' : '你的车队也要出发了','天亮前，这车药得送进圣光之愿礼拜堂。赶车人给你也留了一个位置。');
      if (shared) paper.append(cardPanel(shared.ending, shared.nickname));
      zone().append(btn('开始我的故事', start, 'gold'));
      if (shared) {
        paper.append(specializationGuide(shared.ending));
        linkControls(shareLink(shared.ending, shared.nickname));
      }
      if (pick) zone().append(btn('返回本次结果', () => go('result'), 'link'));
      break;
    case 'login':
      heading('保存到个人档案','把这次手记带在身上','登录后可以私下保存，也可以选择把它展示给来访者。此处使用模拟账号。');
      zone().append(btn('模拟登录后继续', () => { logged = true; identity.value = 'member'; go('archive'); },'gold'), btn('暂时跳过', () => go('result')));
      break;
    case 'archive': archiveView(); break;
    case 'visitor':
      heading('访客视角　／　档案预览','冒险者档案',profilePublic ? '这位冒险者公开展示的手记' : '这份档案仅本人可见。');
      if (publicCard()) paper.append(cardPanel(saved.ending, saved.nickname));
      else if (profilePublic) note('尚未展示职业手记。','muted');
      zone().append(btn('返回我的设置', () => go('archive')));
      break;
    case 'result': resultView(); break;
  }
}
function publicCard() { return Boolean(saved && profilePublic && displayResult); }
function toggle(label, on, change) {
  const wrapper = el('label', '', 'switch');
  const check = el('input');
  check.type = 'checkbox';
  check.checked = on;
  check.onchange = () => change(check.checked);
  wrapper.append(check, label);
  return wrapper;
}
function archiveView() {
  heading('本人视角　／　档案设置','把这次旅程留下来','本机模拟档案');
  const changed = !saved || saved.ending !== pick || saved.nickname !== nickname;
  paper.append(el('h3',changed ? '待保存的手记' : '已经存入的手记'),cardPanel(pick, nickname));
  if (changed) zone().append(btn(saved ? '用本次结果更新存档' : '确认保存本次结果', () => {
    saved = {ending:pick, nickname};
    displayResult = false;
    go('archive');
    status('已私存本次手记。');
  },'gold'));
  if (saved) {
    const preview = el('div','','visitor-preview');
    const refresh = () => {
      paper.querySelector('[role=status]')?.remove();
      preview.replaceChildren(el('h3','别人打开你的档案会看到'));
      if (publicCard()) preview.append(cardPanel(saved.ending, saved.nickname));
      else preview.append(el('p',profilePublic ? '档案已公开，职业手记尚未展示。' : '档案仅本人可见。','muted'));
    };
    paper.append(toggle('公开我的模拟档案',profilePublic,v => { profilePublic=v; refresh(); }),
      toggle('在档案展示这张试炼卡',displayResult,v => { displayResult=v; refresh(); }), preview);
    refresh();
  }
  zone().append(btn('以访客身份查看', () => go('visitor')), btn('返回本次结果', () => go('result'),'link'));
}
function linkControls(url, parent = paper) {
  if (!url) { note('此预览仅在本机开放，暂无跨设备链接。','muted'); return; }
  const row = el('div', '', 'link-controls');
  parent.append(row);
  const field = el('input');
  field.readOnly = true;
  field.value = url;
  field.setAttribute('aria-label','这张手记的分享链接');
  row.append(field, btn('复制链接', async () => {
    const ok = await copyLink(url, field);
    status(ok ? '链接已复制，可以发到手机或电脑。' : '已选中链接，请使用系统复制。');
  }));
}
const guideAxes = ['爆发','持续','单体','范围','耐久','机动','控制','回复'];
const roleReadings = {
  输出:['在短时间内集中打出伤害。','长时间交锋中保持进攻压力。','把伤害集中在一个重要目标上。','同时对付多个敌人的能力。'],
  治疗:['在短时间内接住骤然增加的治疗压力。','让队伍在连续承伤时保持稳定。','集中照料一个危急的队友。','一次覆盖或持续照料多名队友。'],
  坦克:['在伤害尖峰到来时迅速建立防护。','面对接连不断的攻击仍能维持防线。','稳住一个主要敌人并承受其攻击。','接住多个敌人，维持整群的仇恨。']
};
const otherReadings = ['靠减伤、护盾或规避承受压力。','接近目标、撤离或换位时继续履行职责。','打断、限制、聚拢敌人或改变其位置。','恢复已经损失的生命，兼顾专精自身可用的自疗和对友治疗。'];
const levels = ['','较少用到','偶尔用到','常用手段','鲜明优势','核心特色'];
function portraitRole(id) {
  for (const [position, role] of [['guard','坦克'],['aid','治疗']]) {
    if (pathsByPosition[position].some(group => group[2].split(' ').includes(id))) return role;
  }
  return '输出';
}
function sourceLink(label, url) {
  const link = el('a',label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function abilityChart(ending, ratings) {
  const section = el('section','', 'ability-chart');
  const role = portraitRole(ending.id);
  section.append(el('h4','八维能力'),el('p',role + '视角 · 1 至 5 档，越靠外越鲜明。','chart-caption'));
  const layout = el('div','','chart-layout');
  const plot = el('div','','radar-plot');
  plot.setAttribute('role','group');
  plot.setAttribute('aria-label','八维评分，可选择各项查看含义');
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [name,val] of Object.entries(attrs)) node.setAttribute(name,String(val));
    return node;
  }
  const svg = svgNode('svg',{viewBox:'0 0 320 250','aria-hidden':'true'});
  const axes = guideAxes.map((name,i) => {
    const angle = i * Math.PI / 4 - Math.PI / 2;
    return {name, dx:Math.cos(angle), dy:Math.sin(angle)};
  });
  const point = (axis,radius) => [160 + axis.dx * radius,125 + axis.dy * radius];
  for (let ring=1; ring<=5; ring++) {
    svg.append(svgNode('polygon',{points:axes.map(axis => point(axis,ring*15).join(',')).join(' '),class:'radar-ring'}));
  }
  for (const axis of axes) {
    const [x,y] = point(axis,75);
    svg.append(svgNode('line',{x1:160,y1:125,x2:x,y2:y,class:'radar-spoke'}));
  }
  const points = axes.map((axis,i) => point(axis,ratings[i]*15));
  svg.append(svgNode('polygon',{points:points.map(p => p.join(',')).join(' '),class:'radar-area'}));
  for (const [cx,cy] of points) svg.append(svgNode('circle',{cx,cy,r:3,class:'radar-dot'}));
  plot.append(svg);
  const readout = el('div','','axis-reading');
  readout.setAttribute('aria-live','polite');
  const controls = [];
  const meanings = [...roleReadings[role],...otherReadings];
  if (role === '治疗') meanings[7] = '恢复已经损失的生命，尤其是为伤员回补血线。事先施加的护盾另算防护。';
  if (role === '坦克') meanings[7] = '恢复已经损失的生命，着重看坦克靠自身手段回稳的能力。';
  if (ending.id === 'deathknight_blood') meanings[7] = '恢复已经损失的生命。鲜血的 5 档主要体现在自疗，灵界打击让死亡骑士能在重击后亲自拉回血线。';
  if (ending.id === 'evoker_augmentation') {
    meanings[0] = '把增益交到同伴的爆发窗口，计入由此带来的团队伤害。';
    meanings[1] = '持续强化同伴，计入整段交锋中由此带来的团队伤害。';
  }
  function select(index) {
    controls.forEach((control,i) => control.setAttribute('aria-pressed',String(i === index)));
    const [cx,cy] = points[index];
    cursor.setAttribute('cx',cx);
    cursor.setAttribute('cy',cy);
    readout.replaceChildren(el('strong',guideAxes[index] + '　' + ratings[index] + ' / 5'),
      el('span',levels[ratings[index]]),el('p',meanings[index]));
  }
  const cursor = svgNode('circle',{r:6,class:'radar-cursor'});
  svg.append(cursor);
  for (const [i,axis] of axes.entries()) {
    const control = btn('',() => select(i),'radar-label');
    control.style.left = (50 + axis.dx*36) + '%';
    control.style.top = (50 + axis.dy*40) + '%';
    control.setAttribute('aria-label',axis.name + '，' + ratings[i] + ' 分，满分 5 分');
    control.append(el('span',axis.name),el('b',String(ratings[i])));
    controls.push(control);
    plot.append(control);
  }
  select(ratings.indexOf(Math.max(...ratings)));
  layout.append(plot,readout);
  section.append(layout,el('small','魔兽管家按常见玩法评定。前四项按本职衡量，天赋选择与战斗场景会改变实际表现。'));
  return section;
}
function specializationGuide(ending) {
  const profile = specializationPortraits[ending.id];
  const section = el('section','','spec-guide');
  section.dataset.spec = ending.id;
  section.style.setProperty('--guide-color', IconMap.classColor(ending.job));
  const classKey = ending.id.split('_')[0];
  const slug = {deathknight:'death-knight',demonhunter:'demon-hunter'}[classKey] || classKey;
  const head = el('div','','guide-heading');
  head.append(el('h3',ending.spec + ending.job + '手记'),sourceLink('国服职业资料 ↗','https://wow.blizzard.cn/zh-cn/game/classes/' + slug + '/'));
  const lore = el('div','','guide-lore');
  lore.append(el('h4','艾泽拉斯人物'),el('strong',profile.figure),el('small',profile.connection),
    el('p',profile.history));
  if (profile.source) {
    lore.append(sourceLink('查看人物出处 ↗',profile.source));
  } else {
    const record = el('details');
    const recordUrl = (table, key) => 'https://wago.tools/db2/' + table + '?filter%5BID%5D=' + key + '&locale=zhCN';
    record.append(el('summary','查看人物出处'));
    if (profile.champion) {
      const {id, classSpecId} = profile.champion;
      record.append(el('p','《军团再临》职业大厅名册 · ' + profile.figure + ' · ' + ending.spec + ending.job),
        sourceLink('勇士记录 #' + id,recordUrl('GarrFollower',id)),' · ',
        sourceLink('专精记录 #' + classSpecId,recordUrl('GarrClassSpec',classSpecId)));
    } else {
      const {id, title, objective} = profile.quest;
      record.append(el('p','游戏任务《' + title + '》 · ' + objective),sourceLink('任务记录 #' + id,recordUrl('QuestV2',id)));
    }
    lore.append(record);
  }
  section.append(head,el('p',profile.summary,'guide-summary'),abilityChart(ending,profile.ratings),lore);
  return section;
}
function resultView() {
  showPlate(pick);
  const byline = el('span','','plate-byline');
  plate.append(byline);
  heading('终幕　／　圣光之愿礼拜堂','天亮时，车到了',riderDecision().end);
  const wheel = endings.get(firstMove);
  const gate = gateMove ? crossingPages[gateMove] : freeDriver();
  const split = !gateMove && lastMove !== firstMove;
  const otherId = [firstMove, gateMove, lastMove].find(id => id && id !== pick.id);
  const other = endings.get(otherId);
  const voice = el('div', '', 'testimony');
  voice.append(el('h3','赶车人在手记里写道'));
  if (split) {
    voice.append(el('p','“车轴边，你' + crossingPages[firstMove].instinct + '。到了最后那辆板车，你又' + crossingPages[lastMove].instinct + '。我把两页都留下了。今夜第一笔写的是' + wheel.spec + wheel.job + '，另一页是' + other.spec + other.job + '。”'));
  } else {
    const firstPlace = firstMove === pick.id ? '前轮边' : '木栅前';
    const secondPlace = lastMove ? '碎石坡上' : '木栅前';
    const firstEvidence = firstMove === pick.id ? wheel.effect : gate.effect;
    const secondEvidence = lastMove ? crossingPages[lastMove].returnEffect : gate.effect;
    voice.append(el('p','“我记得' + firstPlace + '那次。' + firstEvidence + ' 到了' + secondPlace + '，' + secondEvidence + '”'),
      el('p','“你' + crossingPages[pick.id].instinct + '。所以这一页，我写下' + pick.job + ' · ' + pick.spec + '。”'));
  }
  paper.append(voice);
  const diary = el('ol','','diary');
  const moments = [
    [fork.choice, fork.effect + (fork === forks[0] ? ' 后来正是这个人先看见了追兵。' : ' 后来护卫险些没看见追兵，正是因为少了那盏路灯。')],
    [routes[position].action,routes[position].effect], [path[0],path[1]], [wheel.action,wheel.effect],
    [riderDecision().action,riderDecision().effect], [gate.action,gate.effect]
  ];
  if (lastMove) moments.push([crossingPages[lastMove].errand,crossingPages[lastMove].returnEffect]);
  for (const [action, evidence] of moments) {
    const item = el('li');
    item.append(el('strong',action),el('br'),evidence);
    diary.append(item);
  }
  const journal = el('details');
  journal.append(el('summary','翻看沿路的 ' + moments.length + ' 笔记录'),diary);
  paper.append(journal);
  if (!split) {
    if (other) note('另有一笔也值得记。' + (otherId === firstMove ? '车轴边，' : '木栅前，') + '你' + crossingPages[otherId].instinct + '。如果喜欢那一刻，也可以试试' + other.spec + other.job + '。');
    else note('手记里还有相近的一页：' + pick.alternate + '。' + pick.comparison);
  }
  paper.append(specializationGuide(pick));
  if (split) {
    const companion = el('details','','alternate-guide');
    companion.append(el('summary','也看看' + other.spec + other.job),specializationGuide(other));
    paper.append(companion);
  }
  const label = el('label','昵称（选填）');
  label.htmlFor = 'trial-nickname';
  const field = el('input');
  field.id = label.htmlFor;
  field.autocomplete = 'off';
  field.placeholder = '给这页手记署个名';
  field.value = nickname;
  const help = el('small','最多 12 个字。填写后，分享图和分享链接都会带上署名。');
  help.id = 'signature-hint';
  field.setAttribute('aria-describedby',help.id);
  zone('signature').append(label, field, help);

  const shareBox = zone('share-panel');
  const preview = el('img','','png-preview');
  preview.alt = '可保存和复制的职业手记分享图';
  preview.hidden = true;
  let blob = null;
  let generation = 0;
  const copy = btn('复制图片', async () => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
      status('图片已复制，可直接粘贴到聊天窗口。');
    } catch {
      status('请右键上方卡图选择「复制图像」，手机可长按保存。');
    }
  });
  const download = btn('保存 PNG', () => {
    if (!blob) return;
    const a = el('a');
    a.href = preview.src;
    a.download = '职业手记-' + pick.job + pick.spec + '.png';
    a.click();
    status('已生成 PNG。');
  },'gold');
  const actions = el('div','','row');
  actions.append(download,copy,btn('预览收件人页面',() => {shared={ending:pick,nickname}; go('invite');}));
  const shareLabel = el('small');
  const links = zone('share-link');
  const frame = el('div', '', 'preview-frame');
  frame.append(preview);
  shareBox.append(frame,shareLabel,actions);
  const draw = async (editing = false) => {
    const current = ++generation;
    byline.hidden = !nickname;
    byline.textContent = nickname ? '署名　' + nickname : '';
    const url = shareLink(pick, nickname);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    preview.hidden = true;
    preview.removeAttribute('src');
    download.disabled = copy.disabled = true;
    blob = null;
    shareLabel.textContent = '正在绘制手记…';
    links.replaceChildren();
    if (url) linkControls(url, links);
    try {
      if (editing) {
        await new Promise(resolve => setTimeout(resolve, 140));
        if (!shareBox.isConnected || current !== generation) return;
      }
      const rendered = await cardImage(pick,nickname,url);
      if (!shareBox.isConnected || current !== generation) return;
      blob = rendered;
      previewUrl = URL.createObjectURL(blob);
      preview.src = previewUrl;
      preview.hidden = false;
      download.disabled = copy.disabled = false;
      shareLabel.textContent = url ? networkHint(url) + ' · 扫描卡图或复制链接' : '本机卡图 · 可保存或复制';
    } catch {
      if (shareBox.isConnected && current === generation) shareLabel.textContent = '手记图未生成，请刷新后重试。';
    }
  };
  function updateSignature() {
    const next = cleanNickname(field.value);
    if (nickname === next) return;
    nickname = next;
    draw(true);
  }
  field.oninput = event => { if (!event.isComposing) updateSignature(); };
  field.oncompositionend = updateSignature;
  field.onblur = () => { updateSignature(); field.value = nickname; };
  draw();
  const secondary = zone('row secondary');
  if (reviewMode) secondary.append(btn('存入我的档案',() => go(logged ? 'archive' : 'login')));
  secondary.append(btn('返回上一步',() => go(lastMove ? 'errand' : 'gate'),'link'),btn('重走故事',start,'link'));
}
function openAddress() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ending = endings.get(params.get('s'));
  if (ending || location.hash === '#invite') {
    shared = ending ? {ending, nickname:cleanNickname(params.get('n'))} : null;
    go('invite');
  } else start();
}
window.addEventListener('hashchange', openAddress);
openAddress();

setupSceneCamera();

function setupSceneCamera() {
  const scene = document.getElementById('scene');
  const frame = scene.querySelector('.scene-camera');
  const art = frame.querySelector('img');
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let width, height, artWidth, artHeight, reachX, reachY;
  let x = 0, y = 0, targetX = 0, targetY = 0, lastTime = 0, tick = 0;
  let canvas, drawDepth, triedDepth = false;

  function draw() {
    if (!artWidth || !motion.matches) return;
    const dx = x * reachX, dy = y * reachY;
    if (drawDepth) {
      drawDepth(width / artWidth, height / artHeight, dx / artWidth, dy / artHeight,
        x * Math.min(reachX * 0.22, 15) / artWidth, y * Math.min(reachY * 0.22, 7) / artHeight);
    } else {
      art.style.transform = 'translate(calc(-50% - ' + dx + 'px), calc(-50% - ' + dy + 'px))';
    }
  }

  function resize() {
    if (!art.naturalWidth || !motion.matches) {
      artWidth = 0;
      x = y = 0;
      holdView();
      art.removeAttribute('style');
      if (canvas) canvas.hidden = true;
      return;
    }
    width = frame.clientWidth;
    height = frame.clientHeight;
    if (!width || !height) return;
    // Leave some sky and road outside even when the frame fits one axis exactly.
    const scale = 1.14 * Math.max(width / art.naturalWidth, height / art.naturalHeight);
    artWidth = art.naturalWidth * scale;
    artHeight = art.naturalHeight * scale;
    reachX = Math.min((artWidth - width) / 2 - 1, width * 0.40);
    reachY = Math.min((artHeight - height) / 2 - 1, height * 0.30);
    art.style.width = artWidth + 'px';
    art.style.height = artHeight + 'px';
    if (drawDepth) {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      const pixelsWide = Math.round(width * ratio), pixelsHigh = Math.round(height * ratio);
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      canvas.hidden = false;
    }
    draw();
  }

  function step(time) {
    const blend = 1 - Math.exp(-Math.min(time - lastTime, 80) / 85);
    lastTime = time;
    x += (targetX - x) * blend;
    y += (targetY - y) * blend;
    if (Math.max(Math.abs(targetX - x), Math.abs(targetY - y)) < 0.0008) {
      x = targetX;
      y = targetY;
      tick = 0;
    } else tick = requestAnimationFrame(step);
    draw();
  }

  function aim(nextX, nextY) {
    targetX = nextX;
    targetY = nextY;
    if (tick || (x === nextX && y === nextY)) return;
    lastTime = performance.now();
    tick = requestAnimationFrame(step);
  }

  function holdView() {
    cancelAnimationFrame(tick);
    tick = 0;
    targetX = x;
    targetY = y;
  }

  function point(event) {
    if (event.pointerType === 'touch' || !motion.matches || !artWidth) return;
    if (!triedDepth) {
      triedDepth = true;
      canvas = document.createElement('canvas');
      try { drawDepth = makeDepthPainter(canvas, art); }
      catch { drawDepth = null; } // A browser can restrict textures while still displaying the image.
      if (drawDepth) {
        frame.append(canvas);
        canvas.addEventListener('webglcontextlost', () => {
          drawDepth = null;
          canvas.hidden = true;
          draw();
        });
        resize();
      }
    }
    const box = frame.getBoundingClientRect();
    const axis = value => Math.max(-1, Math.min(1, value * 2 - 1));
    aim(axis((event.clientX - box.left) / box.width), axis((event.clientY - box.top) / box.height));
  }

  scene.addEventListener('pointerenter', point);
  scene.addEventListener('pointermove', point);
  scene.addEventListener('pointerleave', holdView);
  scene.addEventListener('pointercancel', holdView);
  window.addEventListener('blur', holdView);
  document.addEventListener('visibilitychange', () => { if (document.hidden) holdView(); });
  motion.addEventListener('change', resize);
  new ResizeObserver(resize).observe(frame);
  art.addEventListener('load', resize);
  resize();

  // Sample the original painting once per pixel. The depth field follows its
  // wagon, ridge and framing trees in original image coordinates.
  function makeDepthPainter(canvas, image) {
    const gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, stencil:false});
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `
        attribute vec2 corner;
        varying vec2 frameUV;
        void main() {
          frameUV = corner * vec2(0.5, -0.5) + 0.5;
          gl_Position = vec4(corner, 0.0, 1.0);
        }`],
      [gl.FRAGMENT_SHADER, `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        uniform sampler2D painting;
        uniform vec2 viewSize, pan, parallax;
        varying vec2 frameUV;
        void main() {
          vec2 uv = (frameUV - 0.5) * viewSize + 0.5 + pan;
          float ground = smoothstep(0.34, 0.76, uv.y);
          float wagon = smoothstep(0.40, 0.52, uv.x) * (1.0 - smoothstep(0.78, 0.86, uv.x))
                      * smoothstep(0.18, 0.34, uv.y);
          float branches = 1.0 - smoothstep(0.01, 0.13, min(uv.x, 1.0 - uv.x));
          float depth = max(ground, max(wagon, branches * 0.82));
          gl_FragColor = texture2D(painting, uv - (1.0 - depth) * parallax);
        }`]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) return null;
    const view = gl.getUniformLocation(program, 'viewSize');
    const pan = gl.getUniformLocation(program, 'pan');
    const depth = gl.getUniformLocation(program, 'parallax');
    return (w, h, dx, dy, nearX, nearY) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(view, w, h);
      gl.uniform2f(pan, dx, dy);
      gl.uniform2f(depth, nearX, nearY);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }
}
