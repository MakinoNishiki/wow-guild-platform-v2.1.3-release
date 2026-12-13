'use strict';
// 交互稿只有演示身份，不读取真实账号、角色、蓝图或图片。
const scene = document.querySelector('#scene');
const notice = document.querySelector('#notice');
const key = 'wb.review.203.dec13';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const action = (id, label, primary = false) => '<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-action="'+id+'">'+label+'</button>';
let rows = [], guest = false, draft;
const permissions = ['仅展示作品', '蓝图未开放复制', '蓝图可复制'];
const photo = '<img class="study" src="../../assets/brand/housing-study.webp" alt="壁炉旁的家宅藏书室">';
function read() {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(list)) return false;
    rows = list.filter(w => w && /^[a-f0-9-]+$/.test(w.id) && typeof w.title === 'string' && typeof w.text === 'string' &&
      [0,1,2].includes(w.level) && typeof w.visible === 'boolean' && typeof w.character === 'boolean');
    return true;
  } catch { return false; }
}
function write(next) {
  try {
    const json = JSON.stringify(next);
    localStorage.setItem(key,json);
    if (localStorage.getItem(key) !== json) throw Error();
    rows = next;
    return true;
  } catch {
    notice.textContent = '浏览器未能保存演示数据，请允许本地存储后重试。';
    return false;
  }
}
function update(next) {
  if (!read()) {
    notice.textContent = '浏览器未能读取演示数据，请重试。';
    return false;
  }
  const current = rows.find(w => w.id === next.id);
  if (current?.revision !== next.revision) {
    notice.textContent = '另一页已更新这件作品。请回到我的作品重新打开，避免覆盖最新状态。';
    return false;
  }
  return write([{...next, revision:crypto.randomUUID()}, ...rows.filter(w => w.id !== next.id)]);
}
function move(hash, msg = '') {
  if (location.hash !== hash) history.pushState(null, "", hash);
  render();
  notice.textContent = msg;
}
function identity() {
  document.querySelectorAll('#role button').forEach(b => {
    b.setAttribute('aria-pressed', String((b.dataset.action === 'guest') === guest));
    b.disabled = !!draft;
  });
}
function permissionsLine(w) {
  return '<span class="label '+(w.level === 2 ? 'green' : '')+'">'+permissions[w.level]+'</span>';
}
function byline(w) {
  return '<div class="byline">木棉巷'+(w.character ? ' <details><summary>查看展示角色</summary><p>暮枫 · 德鲁伊 · 国服 · 白银之手</p></details>' : '')+'</div>';
}
function card(w,mine) {
  const route = mine ? '#edit/'+w.id : (guest ? '#visit/' : '#work/')+w.id;
  return '<article class="hb-work"><a class="hb-cover" href="'+route+'">'+photo+'</a><h3><a href="'+route+'">'+esc(w.title)+'</a></h3>'+
    (mine?'<p class="sub">'+(w.visible?'已发布':'私有草稿')+'</p>':byline(w))+
    '<div class="line">'+permissionsLine(w)+'</div><div class="hb-actions">'+
    (mine?'<a href="'+route+'">编辑作品</a>':'<a href="'+route+'">查看作品 →</a>')+
    (mine && w.visible ? '<a href="#visit/'+w.id+'">访客查看</a>'+action('pull/'+w.id,'撤回'):'')+'</div></article>';
}
function gallery(mine) {
  const items = mine ? rows : rows.filter(w => w.visible);
  const create = action('new',guest ? '登录后创建作品' : '创建作品',true);
  scene.innerHTML = '<div class="hb-toolbar"><div class="views"><a href="'+(guest?'#visitor':'#public')+'" '+(!mine?'aria-current="page"':'')+'>公开作品</a>'+
    (guest?'':'<a href="#mine" '+(mine?'aria-current="page"':'')+'>我的作品</a>')+'</div>'+
    (items.length ? create : '')+'</div>'+
    (items.length ? '<div class="hb-grid">'+items.map(w => card(w,mine)).join('')+'</div>' :
      '<section class="empty"><div><small>艾泽拉斯　/　家宅作品</small><h2>'+(mine?'还没有自己的作品':'来晒晒你的第一间屋子')+'</h2>'+
      '<p>一张截图就能分享你的布置，蓝图和家具清单可以以后再补。</p>'+
      '<div class="actions">'+create+'<a href="https://wow.ddctl.com/#/house/decor" target="_blank" rel="noopener noreferrer">去家宅图鉴找灵感 ↗</a></div></div>'+
      '<figure>'+photo+'</figure></section>');
}
function detail(w, preview) {
  if (!w || (!preview && !w.visible)) {
    scene.innerHTML = '<section class="card"><h2>作品不存在或已撤回</h2><a href="'+(guest?'#visitor':'#public')+'">返回公开作品</a></section>';
    return;
  }
  scene.innerHTML = '<div class="line">'+(preview?'<small>发布前预览 · 仅你可见</small>':'<a href="'+(guest?'#visitor':'#public')+'">← 公开作品</a>')+'</div>'+
    '<article class="split card"><figure>'+photo+'</figure><div>'+
    '<h2>'+esc(w.title)+'</h2>'+byline(w)+'<p class="copy">'+esc(w.text)+'</p><div class="line">'+permissionsLine(w)+'</div>'+
    (w.level === 2 ? '<div class="actions">'+action('copy','复制演示蓝图码')+'</div>':'')+
    '</div></article>'+
    (preview?'<div class="actions">'+action('back','返回修改')+action('post',w.visible?'确认保存修改':'确认发布到演示区',true)+'</div>':'');
}
function edit(w) {
  draft = w || {id:crypto.randomUUID(),title:'',text:'',level:0,character:false,visible:false};
  identity();
  scene.innerHTML = '<form id="edit" class="card"><div class="line"><h2>'+(w?'编辑作品':'创建作品')+'</h2>'+action('sample','填入示例')+'</div>'+
    '<div class="split"><div><figure>'+photo+'<figcaption>演示封面</figcaption></figure>'+
    '<p class="sub">样稿统一使用插画，正式站沿用现有截图上传。</p></div>'+
    '<div><label>作品名称<input id="title" class="form-input" maxlength="80" required placeholder="给你的房间起个名字" value="'+esc(draft.title)+'"></label>'+
    '<label>作品说明（选填）<textarea class="form-input" id="description" maxlength="1000" rows="2" placeholder="聊聊你最喜欢的角落">'+esc(draft.text)+'</textarea></label>'+
    '<div class="line">公开署名　木棉巷</div>'+
    '<label><input type="checkbox" id="character" '+(draft.character?'checked':'')+'> 同时展示角色「暮枫」及职业、区服</label>'+
    '<p class="sub">只对本件作品生效。取消勾选并保存后，访客只会看到署名。</p>'+
    '<label>蓝图权限（演示码）<select class="form-select" id="level">'+permissions.map((s,i)=>'<option value="'+i+'" '+(i===draft.level?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
    '<p class="sub">已被复制的蓝图和图片无法收回。</p></div></div>'+
    '<div class="actions">'+action('cancel','取消')+(draft.visible?'':'<button type="submit" class="btn btn-secondary" value="draft">保存草稿</button>')+
    '<button type="submit" class="btn btn-primary" value="preview">访客预览</button></div></form>';
  const form = document.querySelector('#edit');
  form.onsubmit = e => {
    e.preventDefault();
    const field = form.querySelector('#title');
    if (!field.value.trim()) { field.focus(); notice.textContent = '请填写作品名称。'; return; }
    draft = {...draft, title: field.value.trim(), text: form.querySelector('#description').value.trim(),
      level: Number(form.querySelector('#level').value), character: form.querySelector('#character').checked};
    notice.textContent = '';
    if (e.submitter?.value === 'draft') {
      if (update(draft)) move('#mine','已保存草稿。只有作者可见。');
    } else detail(draft,true);
  };
}
function render() {
  draft = null;
  const [where,id] = location.hash.slice(1).split('/');
  if (where === 'visit' || where === 'visitor') guest = true;
  if (where === 'public') guest = false;
  document.querySelector('[data-action=reset]').hidden = guest;
  identity();
  if (!read()) {
    scene.innerHTML = '<p class="card">无法读取本机演示数据。 '+action('retry','重试')+'</p>';
    return;
  }
  const w = rows.find(x => x.id === id);
  if (where === 'visit' || where === 'work') return detail(w,false);
  if (!guest && where === 'edit' && w) return edit(w);
  if (!guest && where === 'new') return edit();
  gallery(!guest && where === 'mine');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  notice.textContent = '';
  const [act,id] = b.dataset.action.split('/');
  if (act === 'author' || act === 'guest') {
    guest = act === 'guest';
    move(guest ? '#visitor' : '#public');
  }
  if (act === 'new') {
    if (guest && !confirm('模拟登录演示作者账号？不会连接正式站。')) return;
    guest = false;
    move('#new');
  }
  if (act === 'sample') {
    document.querySelector('#title').value = '暮色山谷的藏书室';
    document.querySelector('#description').value = '我把书桌从壁炉边挪到了窗前。等月亮升过山脊，书页上刚好落下一小块光。';
  }
  if (act === 'cancel') move('#mine');
  if (act === 'back') edit(draft);
  if (act === 'post' && draft && !guest && update({...draft,visible:true})) move('#mine','已保存到本机演示区。点“访客查看”核对公开内容。');
  if (act === 'pull' && !guest && confirm('撤回为草稿？访客将无法再打开原链接。')) {
    const work = rows.find(w => w.id === id);
    if (work && update({...work,visible:false})) {
      move('#mine','已撤回，草稿已保留。');
      const link = document.createElement('a');
      link.href = '#visit/'+id;
      link.textContent = '以访客重开旧链接';
      notice.append(link);
    }
  }
  if (act === 'copy') {
    try { await navigator.clipboard.writeText('LOCAL-DEMO-ONLY'); notice.textContent = '演示码已复制，仅供核对按钮。'; }
    catch { notice.textContent = '无法访问剪贴板。演示码为 LOCAL-DEMO-ONLY。'; }
  }
  if (act === 'reset' && confirm('仅清空此浏览器中的家宅演示记录？') && write([])) {
    guest=false;
    move('#public','演示记录已清空。');
  }
  if (act === 'retry') render();
});
window.addEventListener('storage',e => { if (e.key === key && !draft) render(); });
window.addEventListener('hashchange', () => {notice.textContent='';render();});
scene.textContent = '正在读取作品…';
render();
