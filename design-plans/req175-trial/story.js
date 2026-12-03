'use strict';

const paper = document.querySelector('#paper');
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
let tag = '', logged = false, profilePublic = false, displayResult = false;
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
  if (matchMedia('(max-width:760px)').matches) paper.scrollIntoView({block:'start'});
}
function start() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  fork = position = path = pick = shared = null;
  tag = '';
  go('fork');
}
function choices(items, act) {
  const buttons = zone('answers');
  for (const [label, value] of items) buttons.append(btn(label, () => act(value), 'choice'));
}
function render() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
  paper.replaceChildren();
  plate.innerHTML = basePlate;
  scene.className = '';
  identity.closest('label').hidden = screen === 'invite';
  switch (screen) {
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
      choices(path[2].split(' ').map(id => [endings.get(id).action,id]), id => { pick = endings.get(id); tag = ''; go('result'); });
      zone().append(btn('回到上一步', () => go('approach'),'link'));
      break;
    case 'invite':
      heading('冒险手记　／　群友来信',shared ? '一页从东瘟疫之地寄来的手记' : '你的车队也要出发了','天亮前，这车药得送进圣光之愿礼拜堂。赶车人给你也留了一个位置。');
      if (shared) paper.append(cardPanel(shared.ending, shared.tag));
      zone().append(btn('开始我的故事', start, 'gold'));
      if (shared) linkControls(shareLink(shared.ending, shared.tag));
      if (pick) zone().append(btn('返回本次结果', () => go('result'), 'link'));
      break;
    case 'login':
      heading('保存到个人档案','把这次手记带在身上','登录后可以私下保存，也可以选择把它展示给来访者。此处使用模拟账号。');
      zone().append(btn('模拟登录后继续', () => { logged = true; identity.value = 'member'; go('archive'); },'gold'), btn('暂时跳过', () => go('result')));
      break;
    case 'archive': archiveView(); break;
    case 'visitor':
      heading('访客视角　／　档案预览','冒险者档案',profilePublic ? '这位冒险者公开展示的手记' : '这份档案仅本人可见。');
      if (publicCard()) paper.append(cardPanel(saved.ending, saved.tag));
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
  paper.append(el('h3',saved ? '已经存入的手记' : '待保存的手记'),cardPanel(saved?.ending || pick, saved?.tag ?? tag));
  const changed = !saved || saved.ending !== pick || saved.tag !== tag;
  if (changed) zone().append(btn(saved ? '用本次结果更新存档' : '确认保存本次结果', () => {
    saved = {ending:pick, tag};
    displayResult = false;
    go('archive');
    status('已私存本次手记。');
  },'gold'));
  if (saved) {
    const preview = el('div','','visitor-preview');
    const refresh = () => {
      paper.querySelector('[role=status]')?.remove();
      preview.replaceChildren(el('h3','别人打开你的档案会看到'));
      if (publicCard()) preview.append(cardPanel(saved.ending, saved.tag));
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
function resultView() {
  showPlate(pick);
  heading('终幕　／　抵达礼拜堂','我记得你走的这一路',fork.end);
  const diary = el('ol','','diary');
  const moments = [
    [fork.choice, fork.effect + (fork === forks[0] ? ' 后来正是这个人先看见了追兵。' : ' 后来护卫险些没看见追兵，正是因为少了那盏路灯。')],
    [routes[position].action,routes[position].effect], [path[0],path[1]], [pick.action,pick.effect + ' ' + pick.reason]
  ];
  for (const [action, evidence] of moments) {
    const item = el('li');
    item.append(el('strong',action),el('br'),evidence);
    diary.append(item);
  }
  paper.append(diary);
  note('手记里还有相近的一页：' + pick.alternate + '。' + pick.comparison);
  const label = el('label','分享卡趣味标签　');
  const select = el('select');
  select.add(new Option('只展示职业与专精',''));
  for (const [key,name] of tagOptions) select.add(new Option(name,key));
  select.value = tag;
  label.append(select);
  zone('social').append(label);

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
  actions.append(download,copy,btn('预览收件人页面',() => {shared={ending:pick,tag}; go('invite');}));
  const shareLabel = el('small');
  const links = zone('share-link');
  shareBox.append(preview,shareLabel,actions);
  const draw = async () => {
    const current = ++generation;
    const url = shareLink(pick, tag);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    preview.hidden = true;
    download.disabled = copy.disabled = true;
    blob = null;
    shareLabel.textContent = '正在绘制手记…';
    links.replaceChildren();
    if (url) linkControls(url, links);
    try {
      const rendered = await cardImage(pick,tag,url);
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
  select.onchange = () => { tag = select.value; draw(); };
  draw();
  zone('row secondary').append(btn('存入我的档案',() => go(logged ? 'archive' : 'login')),
    btn('回到交锋',() => go('method'),'link'),btn('重走故事',start,'link'));
}
function openAddress() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ending = endings.get(params.get('s'));
  if (ending || location.hash === '#invite') {
    shared = ending ? {ending, tag:tagOptions.has(params.get('t')) ? params.get('t') : ''} : null;
    go('invite');
  } else start();
}
window.addEventListener('hashchange', openAddress);
openAddress();
