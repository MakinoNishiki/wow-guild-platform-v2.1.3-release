'use strict';
// All rows are synthetic. The fixture ends at midnight following Dec 12 (Beijing).
const pages = { B:'index:blue-news', H:'index:home', C:'index:community' };
const events = [
  [6,'B',1,'搜索'], [6,'H',2,'群分享'], [6,'H',0,'直接或未知'],
  [7,'H',1,'直接或未知'], [7,'B',3,'搜索'], [7,'C',2,'群分享'],
  [8,'B',4,'搜索'], [8,'B',4,'搜索'], [8,'H',4,'站内'], [8,'C',2,'直接或未知'],
  [9,'H',3,'群分享'], [9,'B',0,'直接或未知'], [9,'H',2,'搜索'],
  [10,'B',3,'群分享'], [10,'H',4,'搜索'], [10,'C',5,'站内'],
  [11,'H',1,'搜索'], [11,'B',5,'群分享'], [11,'B',5,'站内'], [11,'B',6,'搜索'],
  [12,'B',0,'站内'], [12,'H',1,'直接或未知'], [12,'B',3,'搜索'], [12,'B',5,'站内'],
  [12,'B',3,'站内'], [12,'B',7,'群分享']
].map(([day,tag,id,source]) => ({day,page:pages[tag],id,source}));
const el = id => document.getElementById(id);
const filters = el('filters');
const picks = [...filters.querySelectorAll('[data-days]')];
let days = 7, applied, loading = false, failNext = false, error = false;
const params = () => ({days,page:el('pick').value,exclude:el('exclude').checked});
const date = d => '12月'+d+'日';
const caption = q => (q.days === 1 ? date(12) : date(13-q.days)+'至'+date(12))+' · '+
  (q.page === 'all'?'全部页面':anxPageLabel(q.page))+' · '+(q.exclude?'已排除本人':'含本人');
const uv = rows => new Set(rows.map(row => row.id)).size;
function groups(rows,key) {
  return [...new Set(rows.map(row=>row[key]))].map(name=>{
    const found = rows.filter(row=>row[key] === name);
    return {name,pv:found.length,uv:uv(found)};
  }).sort((a,b) => b.pv-a.pv);
}
function draw(q) {
  const start = 13-q.days;
  const raw = events.filter(row => row.day >= start && (q.page==='all' || row.page===q.page));
  const rows = raw.filter(row => !q.exclude || row.id!==0);
  const daily = Array.from({length:q.days},(_,i)=>{
    const day = i+start;
    const group = rows.filter(row=>row.day===day);
    return ['12/'+day,group.length,uv(group)];
  });
  const data = {cards:{pv:rows.length, uv:uv(rows), dau_avg:Math.round(daily.reduce((sum,d)=>sum+d[2],0)/q.days)},
    registrations:{total:8, new:[6,9,11].filter(d=>d>=start).length}};
  const max = Math.max(1,...daily.map(d=>d[1]));
  const bars = daily.map(([day,pv,n])=>'<div class="day"><div class="bars"><i style="height:'+pv/max*100+'%"><b>'+pv+'</b></i><i style="height:'+n/max*100+'%"><b>'+n+'</b></i></div>'+day+'</div>').join('');
  const items = groups(rows,'source');
  el('output').innerHTML =
    '<div class="line"><h2>当前结果</h2><strong id="applied">'+caption(q)+'</strong></div>'+
    '<div class="anx-cards">'+anxOverviewCardsHtml(data,'custom')+'</div>'+
    '<div class="split"><section class="card"><div class="anx-chart-head"><h3>每日访问</h3><span class="anx-legend"><i class="anx-dot anx-dot-pv"></i>PV <i class="anx-dot anx-dot-uv"></i>UV</span></div>'+
    (rows.length?'<div class="graph">'+bars+'</div>':'<p class="sub">所选范围暂无访问记录。</p>')+'</section>'+
    '<section class="card"><h3>访问来源</h3>'+anxBarsHtml(items,i=>i.name,i=>i.pv,i=>i.uv,'次','人')+
    '<p class="sub">同一个人可以从不同渠道进入，访客数按渠道分别去重。</p></section></div>'+
    '<p class="sub">原始 '+raw.length+' 次浏览，排除 '+(raw.length-rows.length)+' 次，保留 '+rows.length+' 次。</p>';
}
function sync() {
  const q = params();
  const dirty = applied && (applied.days!==q.days || applied.page!==q.page || applied.exclude!==q.exclude);
  picks.forEach(b => {
    const selected = Number(b.dataset.days) === days;
    b.classList.toggle('active', selected);
    b.setAttribute('aria-pressed',String(selected));
  });
  const hint = el('hint');
  hint.classList.toggle('warn',!!dirty || error || failNext);
  hint.textContent = loading ? '查询中，现有图表仍为上次结果。' :
    error ? '模拟查询失败，保留上次结果。请重试。' :
    (dirty?'待查询 · '+caption(q)+'。下方仍是上次结果。':'当前条件已生效。')+
    (failNext?' 下次查询将模拟失败。':'');
  el('query').textContent = loading ? '查询中…' : error ? '重试' : '查询';
  el('fail').textContent = failNext ? '取消模拟失败' : '模拟下次查询失败';
  el('fail').disabled = loading;
  el('query').disabled = loading;
  el('exclude').disabled = loading;
}
async function query() {
  if (loading) return;
  const request = params();
  loading = true;
  sync();
  await new Promise(done=>setTimeout(done,360));
  error = failNext;
  failNext = loading = false;
  if (!error) { draw(request); applied = request; }
  sync();
}
filters.onsubmit = event => { event.preventDefault(); query(); };
picks.forEach(b => b.onclick = () => { days = Number(b.dataset.days); error=false; sync(); });
el('pick').onchange = () => { error=false; sync(); };
el('exclude').onchange = query;
el('fail').onclick = () => { failNext = !failNext; error=false; sync(); };
applied = params();
draw(applied);
sync();
