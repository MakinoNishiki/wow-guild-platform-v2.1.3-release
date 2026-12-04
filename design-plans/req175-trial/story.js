'use strict';

const JOURNEY = [
  {
    title: '起雾前的装车',
    intro: '东瘟疫之地的雾还挂在坡下。去圣光之愿礼拜堂的药车停在院里，靠门那匹马已经开始跺脚。老药师把一只缺口锡杯塞给学徒：“到了给我捎回来。”赶车人掀起车篷，问你愿意搭哪把手。',
    options: [
      {text:'我上车接最沉的箱子。底下的人递过来就能松手。', effect:'最后一箱落在你膝上。原本得上车帮忙的学徒腾出了手，挨个扣紧瓶塞。', memory:'那只沉箱是你在车上接住的', delta:[3,2,0,0,-1]},
      {text:'我带单子走一遍，把到门口先要用的那包放在外头。', effect:'药师在你的单子上按了个墨手印。急用的那包翻开车帘就够得着。', memory:'急用的那包出发前就被你留在了手边', delta:[-2,1,-1,3,0]},
      {text:'捆绳给我。再挤出一掌宽，那只没人肯收的小箱也能捎上。', effect:'小箱刚好卡进空隙。赶车人试着晃了晃，把解绳的活也一并托给了你。', memory:'别人已经要合车帘，你还替小箱挤出了地方', delta:[1,-2,1,-2,0]},
      {text:'我跟最后一辆走。一路上哪副扣子松了，我就在哪儿停一下。', effect:'车刚出院，你便捡回一枚滚落的扣钉。前车只听见你敲了两下车板，知道人还跟着。', memory:'一路掉下的第一枚扣钉落进了你的口袋', delta:[-2,1,-2,-1,-1]}
    ]
  },
  {
    title: '翻车与湿掉的药箱',
    intro: '下坡时，后车的轮子滑进沟里。人都爬了出来，药箱却泡在沟水里。学徒捞起两瓶，纸签一碰就碎。赶车人已经把车扶正，等你说第一件该做的事。',
    options: [
      {text:'请学徒认瓶底的刻痕。我捧着瓶子，一只认准了再递下一只。', effect:'学徒起初连杯子都拿不稳。认到第三瓶，他已经敢开口叫别人递药了。', memory:'你等那孩子自己认出了第三瓶药', delta:[-1,3,-2,2,-1]},
      {text:'把干药送走。我留下核对湿瓶，迟交的那份单子由我签。', effect:'前车带走了第一批药。湿单子上还认得出你的名字，赶车人把它叠好塞回帽子里。', memory:'湿单上签的是你的名字', delta:[-1,0,-2,1,3]},
      {text:'我下沟托着箱底。上面慢慢掏，别叫碎玻璃扎了手。', effect:'药师一瓶一瓶往外拿。等他把空箱拖上岸，你的靴子里已经灌满了水。', memory:'箱底一直由你托着，直到旁人收回了手', delta:[3,2,-2,-1,-1]},
      {text:'把我的毯子铺开。我从散开的瓶堆里先拣出封蜡完好的。', effect:'毯子上滚过一排蜡封完好的瓶子。你把四角兜起，当起了临时的提篮。', memory:'一条毯子到了你手里就成了提篮', delta:[-1,-1,1,-2,-1]}
    ]
  },
  {
    title:'浓雾里的哨声',
    intro:'雾合上时，前路响了两短一长的哨子，是沿路守夜人放行的信号。马却往后缩。又是两短一长，这次连换气的地方都跟上次一模一样。赶车人的手停在鞭梢上。',
    options:[
      {text:'等下一声响，我从路旁出声应它。让它先朝我这边来。',effect:'一块石子擦过你的斗篷。它暴露了来处，赶车人领着马从另一边走了过去。',memory:'那声招呼把石子引到了你这边',delta:[3,1,3,-1,1]},
      {text:'先让车轮停住，好听清哨声底下还有什么。',effect:'轮声一停，你便听见路沟里绷绳的吱呀声。赶车人循着你的手势绕过了那根绳。',memory:'你肯让整队停一停，只为听清那根绳',delta:[-2,0,-1,3,1]},
      {text:'让前车照走。我留在后头，隔一会儿敲一下车板，让掉队的人跟着响声来。',effect:'最后一个护送人从雾里摸到你的手肘。他说刚才只听得见那几下敲击。',memory:'雾里掉队的人是循着你的敲击回来的',delta:[-2,3,-2,-1,-2]},
      {text:'把空瓶往岔路一滚。趁那边有动静，我先抢过路口。',effect:'一只靴子追着瓶子踩进了泥里。你抢到前头摆手，药车赶在对方拔出脚前过了弯。',memory:'路口的空当是你用一只瓶子换来的',delta:[1,-2,2,-2,2]}
    ]
  },
  {
    title:'桥头受阻',
    intro:'木桥只容一辆车。守桥人的手臂缠着布，他一面扶着过桥的人，一面解打结的牵绳。有人喊推，有人喊停，车轮只在湿木头上空转。守桥人把绳头往你手里一递。',
    options:[
      {text:'我接过他的绳头站到最前面。等我脚跟站稳，再喊大家推。',effect:'桥板一沉，你站住了。后面的人终于等到同一句口令，车轮咬住木板。',memory:'你先在摇晃的桥板上站定，才请身后的人动手',delta:[3,1,0,2,-1]},
      {text:'我陪扶车的人走。谁腾不开手，我就替他接一段。',effect:'有人得以换肩，有人空出手去系鞋带。等车过了桥，谁也没被留下等第二趟。',memory:'桥上好几个人都把手里的活交给过你',delta:[0,3,-2,-2,-2]},
      {text:'让他们先松绳。我走到一旁看清哪股绳吃紧，只解那一股。',effect:'旁人以为得把绳结全割了。你抽出卡死的那一股，剩下的绳子还能留给下辆车。',memory:'桥头那么多绳，你只动了卡死的那一股',delta:[-2,-2,2,2,0]},
      {text:'从我的行李上割两截背带，分给两边的人。我的包待会儿手提。',effect:'两截背带刚好够两个人使劲。学徒把你的包搁上车，你腾出手接回了牵绳。',memory:'桥头用掉的那副背带原是你自己的',delta:[1,1,-1,-1,2]}
    ]
  },
  {
    title:'钟声前的最后一道关',
    intro:'礼拜堂后院的门闩被昨夜的潮气胀死，只推开一条窄缝。门里有人已经拉起报时的钟绳。担架上的人等着这车药，可连最小的那只箱子也塞不过去。',
    options:[
      {text:'把瓶子从缝里递进去。我守着交接，一只报完名字才递下一只。',effect:'门还卡着，第一瓶药已经到了床边。里面每接到一瓶，都隔着门应你一声。',memory:'隔着一扇门，你也让每一瓶药都有人接应',delta:[-1,2,-2,3,-1]},
      {text:'叫里面的人都退开。我等他们回话，就拿车轴顶门，坏了我赔。',effect:'门房应了一声，你才发力。胀坏的木闩折成两段，整车顺着门槛进了院子。',memory:'你等到门里的人退开，才押上车轴去顶门',delta:[3,-2,3,0,2]},
      {text:'让我看一眼门闩。我拆自己的箱扣，用薄铁片伸进去拨一下。',effect:'门闩抬起一点，你让赶车人轻轻一推。破了扣子的箱盖一路都得由你按住。',memory:'那片挑开门闩的铁，是从你自己的箱上拆的',delta:[-2,-2,1,1,2]},
      {text:'我去窗下接人，把里面会用药的人先接到车边来。',effect:'值夜的药师扶着你的肩落了地，从箱里取出第一瓶药。门房还在抬闩时，院外已经有人开瓶配药。',memory:'门打不开，你就把会用药的人接到了车边',delta:[2,2,1,-2,-1]}
    ]
  },
  {
    title:'礼拜堂门外的余火',
    // The wet cargo from the second act leaves a different trace when the work is done.
    recall: {
      actIndex: 1,
      lines: [
        '学徒从兜里掏出一张小纸，上面是他凭瓶底认出的刻痕，旁边歪歪扭扭地写着药名。',
        '赶车人从帽子里掏出那张湿单。药师在你的签名边上添了四个小字：“余药已收”。',
        '学徒把你的靴子摆到火盆边，一只倒出半杯水。你俩这才笑出了声。',
        '毯子还挂在门口晾着。药师认出上头一圈圈的蜡印，叫人给你找了条干的。'
      ]
    },
    intro:'药瓶进了病房，门房也终于把大门敞开。刚换班的守桥人也来了，大家围着院里仅剩的一盆炭火。赶车人把那只缺口锡杯递给学徒，杯底还剩一点热汤。天快亮了，下一辆车的铃铛还很远。',
    question:'你打算怎样过这最后一会儿？',
    options:[
      {text:'我和守桥人换个位子。他那只手该歇了，下一辆到了我来接。',effect:'守桥人挨着火坐下，把两只手都摊在膝上。这回他喝汤时，杯口总算没再磕着牙。',memory:'最后一个让出位子去接车的人还是你',delta:[2,3,-2,0,-2]},
      {text:'借块炭，把路上最耽误事的两处画下来，给下一辆车看。',effect:'下一位赶车人认出了你画的桥，在旁边添了一条小径。那张纸第二天还贴在门上。',memory:'你把自己走过的路画给了下一辆车',delta:[-2,1,-1,3,-1]},
      {text:'我趁天亮独自走回去，沿着车辙慢慢找。落下的东西能捡一样是一样。',effect:'学徒分你半块面包。回来时你的袋子沉了，他没问你走了多远，只把余下半块也递给你。',memory:'炭火还暖，你已经回头去捡路上落下的东西',delta:[1,-2,-2,-1,2]},
      {text:'等下一声铃响，我替门房跑一趟报信。现在先坐这儿，听他们把话说完。',effect:'铃响时你一口气跑过长廊。病房里的人提前腾出了床位；你回来，杯里还留着半口热的。',memory:'该跑的那一趟，你把力气留到了铃响才用',delta:[-1,0,3,-1,-2]}
    ]
  }
];

const paper = document.querySelector('#paper');
const prologue = document.querySelector('#prologue');
const reviewMode = location.pathname.startsWith('/design-plans/req175-trial/');
document.querySelector('#begin-story').onclick = () => go('act');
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

let screen = 'prologue', pick, runnerUp, shared, saved;
// The answered prefix is the only source of progress and scores. Its length identifies the next act.
const answers = [];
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
  answers.length = 0;
  pick = runnerUp = shared = null;
  nickname = '';
  go('prologue');
}
const actNumbers = ['一','二','三','四','五','六'];

function previousAct() {
  pick = runnerUp = shared = null;
  if (!answers.length) { go('prologue'); return; }
  answers.pop();
  go('act');
}

function showAct() {
  const index = answers.length;
  const act = JOURNEY[index];
  const recall = act.recall;
  const intro = recall
    ? act.intro + ' ' + recall.lines[JOURNEY[recall.actIndex].options.indexOf(answers[recall.actIndex])] + ' ' + act.question
    : act.intro;
  const chapter = '第' + actNumbers[index] + '幕　／　东瘟疫之地';
  if (index) nextChapter(chapter, act.title, answers[index - 1].effect, intro);
  else heading(chapter, act.title, intro);
  const buttons = zone('answers');
  for (const option of act.options) {
    buttons.append(btn(option.text, () => {
      answers.push(option);
      if (answers.length < JOURNEY.length) { go('act'); return; }
      const [first, second] = rankJourney(answers);
      pick = endings.get(first.id);
      runnerUp = endings.get(second.id);
      go('result');
    }, 'choice'));
  }
  zone().append(btn(index ? '返回上一幕' : '回到序幕', previousAct, 'link'));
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
    case 'act': showAct(); break;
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
  if (tankPages.has(id)) return '坦克';
  if (healerPages.has(id)) return '治疗';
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
  heading('终幕　／　圣光之愿礼拜堂','天亮时的手记',answers[5].effect);
  const primary = SPEC_VECTORS[pick.id], secondary = SPEC_VECTORS[runnerUp.id];
  const total = journeyVector(answers);
  // Removing an observation reveals how much it actually moved these two pages apart.
  const gap = vector => matchScore(vector, primary) - matchScore(vector, secondary);
  const evidence = answers.map((answer,index) => ({
    index, answer, impact:gap(total) - gap(total.map((value,i) => value - answer.delta[i]))
  })).sort((a,b) => b.impact - a.impact || a.index - b.index).slice(0,2).sort((a,b) => a.index - b.index);
  const leanings = [
    ['站到事发的人和物跟前，亲自接下那一下','退开半步看清全局，从旁找准位置'],
    ['把同伴照应到还能继续走','先接下一个难题，自己打开缺口'],
    ['等一个要紧的当口，把力气一齐使出来','一点一点做下去，把急事消在前头'],
    ['把先后和分寸弄清，再领大家动手','看眼前有什么，就拿它变个办法'],
    ['肯担一笔损失，换一条本来没有的路','愿意把人和物都好好留给下一程']
  ];
  const direction = (axis, value) => leanings[axis][value >= 0 ? 0 : 1];
  const axes = total.map((value,i) => ({i, agreement:value * primary[i], contrast:Math.abs(primary[i] - secondary[i])}));
  const aligned = axes.reduce((best,axis) => axis.agreement > best.agreement ? axis : best);
  const contrast = axes.reduce((best,axis) => axis.contrast > best.contrast ? axis : best);
  const voice = el('div','','testimony');
  voice.append(el('h3','赶车人在手记里写道'),
    el('p','“' + evidence[0].answer.memory + '。还有一件：' + evidence[1].answer.memory + '。这两笔我都舍不得划掉。”'),
    el('p',aligned.agreement > 0
      ? '“看你这一路，我想你愿意' + direction(aligned.i,total[aligned.i]) + '。我替你翻到这一页：' + pick.spec + pick.job + '。”'
      : '“你在不同地方用了不同的办法，我替你挑了两页。先翻开' + pick.spec + pick.job + '，再看看旁边那页。”'));
  paper.append(voice);
  const diary = el('ol','','diary');
  for (const answer of answers) {
    const item = el('li');
    item.append(el('strong',answer.text),el('br'),answer.effect);
    diary.append(item);
  }
  const journal = el('details');
  journal.append(el('summary','翻看沿路的 6 笔记录'),diary);
  paper.append(journal,specializationGuide(pick));
  const companion = el('details','','alternate-guide');
  companion.append(el('summary','相近的一页 · ' + runnerUp.spec + runnerUp.job),
    el('p','把这两页摆在一起，' + pick.spec + pick.job + '那页更偏向' +
      direction(contrast.i,primary[contrast.i] - secondary[contrast.i]) + '；' + runnerUp.spec + runnerUp.job +
      '那页更偏向' + direction(contrast.i,secondary[contrast.i] - primary[contrast.i]) + '。'),
    specializationGuide(runnerUp));
  paper.append(companion);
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
  const actionsRow = zone('row secondary');
  if (reviewMode) actionsRow.append(btn('存入我的档案',() => go(logged ? 'archive' : 'login')));
  actionsRow.append(btn('返回上一步',previousAct,'link'),btn('重走故事',start,'link'));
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
