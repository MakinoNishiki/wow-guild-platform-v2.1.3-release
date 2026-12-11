'use strict';

const previewNav = [
  ['首页','index.html'], ['公会大厅','/#/team'], ['个人生涯','/#/personal'],
  ['家宅房屋','?view=house'], ['副本掉落','/#/lootdrop'], ['排行榜','/rankings']
];
const homeModules = [
  {id:'trial', name:'职业与专精测试', href:'/trial/', icon:'wishlist', text:'走一趟《雾中的车辙》，看看哪一个专精会写进你的冒险手记。'},
  {id:'fonts', name:'字体管理器', href:'/font-manager/', icon:'font-manager', text:'试读简繁字体，检查角色名缺字，将选好的字体应用到游戏。'},
  {id:'planner', name:'战术规划器', href:'/raid-planner/', icon:'decor-plan', text:'导入出战阵容，调整团队站位和技能分配。'},
  {id:'drops', name:'副本掉落', href:'/#/lootdrop', icon:'lootdrop', text:'按团本、首领和装备部位查掉落。'},
  {id:'token', name:'时光徽章', href:'https://wowdata.top/wowtoken_retail', icon:'wow-token'},
  {id:'news', name:'官方蓝帖', href:'reader.html', icon:'notifications', text:'分开看正式服与无限服的公告、热修和开发者更新。'},
  {id:'wishlist', name:'装备心愿单', href:'/#/team/wishlist', icon:'loot', text:'进入公会，查看团员的装备需求与竞争情况。'},
  {id:'ranks', name:'排行榜', href:'/rankings', icon:'reports', text:'查看国服大秘境和 PvP 排名。'}
];
const defaultModules = homeModules.slice(0, 6).map(item => item.id);
function chosenModules() {
  const saved = Array.isArray(db.modules) ? db.modules : defaultModules;
  const chosen = homeModules.filter(item => item.id === 'trial' || saved.includes(item.id));
  return chosen.length >= 2 ? chosen : homeModules.slice(0, 6);
}
let viewedPlacement = null;

function drawMast() {
  const isHome = view === 'home';
  document.body.classList.toggle('portal', !isHome);
  document.body.classList.toggle('home-preview', isHome);
  const nav = previewNav.map(([name, path]) => {
    const active = (isHome && name === '首页') || (view === 'house' && name === '家宅房屋');
    return '<a class="ia-tab' + (active ? ' active' : '') + '" ' +
      (active ? 'aria-current="page" ' : '') + 'href="' + (path.startsWith('/') ? base + path : path) + '">' + name + '</a>';
  }).join('');
  $('#mast').innerHTML = '<div class="ia-topbar"><a class="ia-brand" href="index.html"><span class="ia-brand-logo"></span><strong class="ia-brand-name">魔兽管家</strong><span class="ia-brand-sub">WoW Butler</span></a>' +
    '<nav class="ia-tabs" aria-label="一级导航">' + nav + '</nav><div class="ia-top-right">' +
    '<a class="service-link" href="' + base + '/#/changelog">更新日志</a><a class="service-link" href="?view=feedback">问题反馈</a>' +
    '<a class="ia-login-btn" href="' + base + '/#/personal">登录 / 注册</a></div></div>';
  $('#identity').value = reviewRole;
  let manage = document.getElementById('managePlacements');
  if (!manage) {
    manage = document.createElement('a');
    manage.id = 'managePlacements';
    manage.href = '?view=admin';
    manage.textContent = '网站管理';
    document.querySelector('footer').prepend(manage);
  }
  manage.hidden = !privileged || view === 'admin';
}

function placementLabel(item) {
  if (item.kind === '商务合作') return '广告 · 商务合作';
  return new URL(item.target, base).origin === base ? '自营推荐' : '站外推荐';
}

function drawCampaigns() {
  const container = $('#homeCampaigns');
  const options = winners();
  container.hidden = !options.length;
  if (!options.length) {
    container.replaceChildren();
    viewedPlacement = null;
    return;
  }
  const selected = options.find(r => r.id === viewedPlacement) || options[0];
  const item = selected.live;
  const external = new URL(item.target, base).origin !== base;
  const sponsor = item.kind === '商务合作';
  const destination = external ? new URL(item.target, base).hostname + ' ↗' : item.target === '/trial/' ? '进入职业与专精测试 →' : '查看活动 →';
  const sample = selected.id === 'partner' && item.name === '重返艾泽拉斯' && item.target === 'https://wow.blizzard.cn/';
  const tag = placementLabel(item) + (sample && sponsor ? ' · 展示样例' : '');
  const action = external ? ' target="_blank" rel="noopener noreferrer' + (sponsor ? ' sponsored' : '') + '"' : '';
  const controls = options.length > 1 ? '<div class="event-selector" role="group" aria-label="切换活动">' +
    options.map(row => '<button type="button" data-pick="' + esc(row.id) + '" aria-pressed="' +
      (row.id === selected.id) + '">' + esc(row.live.name) + '</button>').join('') + '</div>' : '';
  container.innerHTML = '<a class="event-banner" href="' + esc(target(item.target)) + '"' + action + '><img alt="" src="' +
    esc(item.img) + '"><div class="event-copy"><small>' + esc(tag) + '</small><strong>' + esc(item.name) +
    '</strong><span>' + esc(destination) + '</span></div></a>' + controls;
  container.querySelectorAll('[data-pick]').forEach(button => {
    button.onclick = () => {
      viewedPlacement = button.dataset.pick;
      drawCampaigns();
      Array.from(container.querySelectorAll('[data-pick]')).find(b => b.dataset.pick === viewedPlacement)?.focus({preventScroll:true});
    };
  });
}

function drawModules() {
  const grid = $('#homeModules');
  const items = chosenModules();
  const signature = items.map(item => item.id).join(',');
  if (grid.dataset.selection === signature) return;
  grid.dataset.selection = signature;
  grid.style.setProperty('--entry-columns', Math.max(2, Math.ceil(items.length / 2)));
  grid.innerHTML = items.map(item => {
    const href = item.href.startsWith('/') ? base + item.href : item.href;
    const icon = '<img alt="" width="24" height="24" src="../../assets/icons/nav/' + item.icon + '.svg">';
    const token = item.id === 'token';
    const description = token ? $('#tokenQuote').innerHTML : '<div class="home-entry-desc">' + item.text + '</div>';
    return '<a class="home-entry-card" data-module="' + item.id + '" href="' + href + '"' +
      (token ? ' target="_blank" rel="noopener noreferrer"' : '') + '><div class="home-entry-title">' + icon + item.name +
      (item.id === 'trial' ? '<span class="home-chip-free">免登录</span>' : '') +
      '<span class="home-entry-arrow" aria-hidden="true">' + (token ? '↗' : '→') + '</span></div>' + description + '</a>';
  }).join('');
}

function drawHouse() {
  $('#content').innerHTML = '<div class="crumb">' + a('首页','index.html') + '　/　家宅房屋</div><h1>家宅房屋</h1>' +
    '<div class="home-entry-grid house-entries">' +
    '<a class="home-entry-card" href="' + base + '/housing-decor"><div class="home-entry-title">家宅图鉴 →</div><div class="home-entry-desc">查家具、获取来源和价格。</div></a>' +
    '<a class="home-entry-card" href="' + base + '/#/house/community"><div class="home-entry-title">家宅分享 →</div><div class="home-entry-desc">逛玩家的家，查看作品、蓝图和家具清单。</div></a></div>';
}

function drawModuleSettings() {
  const selected = new Set(chosenModules().map(item => item.id));
  const fields = homeModules.map(item => '<label><input type="checkbox" name="module" value="' + item.id + '"' +
    (selected.has(item.id) ? ' checked' : '') + (item.id === 'trial' ? ' disabled' : '') + '><span>' + item.name + '</span>' +
    (item.id === 'trial' ? '<small>固定首卡</small>' : '') + '</label>').join('');
  $('#content').innerHTML = '<div class="heading"><h1>首页功能卡</h1>' + a('查看首页 →','index.html') + '</div>' +
    
    '<form class="panel" id="moduleSettings"><h2>选择展示的功能</h2><p class="muted">可展示 2 至 8 张，按下列顺序排列。</p>' +
    '<div class="module-picker">' + fields + '</div><div class="actions"><button type="submit" class="primary">保存功能卡</button>' +
    '<output aria-live="polite"></output></div></form>';
  const form = $('#moduleSettings');
  function updateCount() {
    const count = form.querySelectorAll(':checked').length;
    form.querySelector('button').disabled = count < 2;
    form.querySelector('output').textContent = count < 2 ? '至少再选择一张功能卡。' : '已选择 ' + count + ' 张';
  }
  form.onchange = updateCount;
  form.onsubmit = event => {
    event.preventDefault();
    const modules = [...form.querySelectorAll('input:checked')].map(input => input.value);
    if (modules.length >= 2 && modules.length <= 8 && change(next => { next.modules = modules; })) notice('首页功能卡已保存');
  };
  updateCount();
}

const homeNewsActivity=createBluePostActivity(new URL('reader.html',location.href).pathname);
homeNewsActivity.watch(()=>{
  document.querySelectorAll('#homeNews .news-stats').forEach(homeNewsActivity.updateStats);
});
function drawHeadlines() {
  const seen = new Set();
  const articles = blueNewsSnapshot.items.filter(item => {
    const headline = item.product + '|' + item.source + '|' + item.date.slice(0, 10) + '|' + item.title.trim().replace(/\s+/g, ' ');
    if (seen.has(item.url) || seen.has(headline)) return false;
    seen.add(item.url);
    seen.add(headline);
    return true;
  }).sort((a,b) => b.date.slice(0,10).localeCompare(a.date.slice(0,10)));
  const rows = articles.slice(0,15).map(item =>
    '<a class="headline" href="reader.html#' + encodeURIComponent(item.url) + '"><span class="edition-pill ' +
    esc(item.product) + '">' + realms[item.product] + '</span><strong>' + esc(item.translation?.title || item.title) + '</strong><small>' +
    esc(item.source) + ' · ' + esc(item.date.slice(5,10)) + '</small></a>').join('');
  $('#homeNews').innerHTML = '<div class="headline-title"><h2 id="blueNewsTitle">官方蓝帖</h2><a href="reader.html">全部蓝帖 →</a></div>' + rows;
  $('#homeNews').querySelectorAll('.headline').forEach((row,index)=>{
    row.append(homeNewsActivity.stats(articles[index].url));
  });
}

function home() {
  if (!$('#homeCampaigns')) {
    const wrapper = document.createElement('div');
    wrapper.id = 'mainContent';
    wrapper.dataset.page = 'home';
    wrapper.append($('#homeTemplate').content.cloneNode(true));
    $('#content').replaceChildren(wrapper);
    drawHeadlines();
  }
  drawCampaigns();
  drawModules();
}
