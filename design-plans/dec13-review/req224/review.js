'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sec = ms => (ms/1000).toFixed(3);
const time = ms => Math.floor(ms/60000)+':'+sec(ms%60000).padStart(6,'0');
const selected = (a,b) => a===b?' selected':'';
const option = (id,label,value) => '<option value="'+esc(id)+'"'+selected(id,value)+'>'+esc(label)+'</option>';
const idOf = r => r.f.id+'-'+r.n;
const rowOf = (r,name) => r.rows.find(p=>p.name===name);
// 同毫秒保留原记录顺序。本地档案可按原始行还原顺序，WCL 的个人事件窗口序号不能跨人比较。
const compare = (a,b) => a.end-b.end || (a.onLine && b.onLine ? a.offLine-b.offLine : 0);
const exceptions = new Set();
const cache = new Map();
const state = {range:'rounds',member:'',event:'all',zoom:true};
let report, rounds, items, focus, ticket=0;
const late = () => report.key==='dec';
const splitPlan = () => report.key==='tonight';
const fight = f => (late()?'本地':'')+'第 '+f.id+' 把';
const special = r => exceptions.has(report.key+'/'+idOf(r));
const gaps = r => {
  const a=r.rows;
  return {gap:a[1].end-a[0].end,rest:a.at(-1).end-a[1].end,span:a.at(-1).end-a[0].end};
};
function reason(r) {
  if(r.f.incomplete)return '资料不全';
  if(!r.n)return r.f.p2?'无挂链记录':'未进入 P2';
  const issues=[];
  if(r.rows.length!==6)issues.push(r.rows.length+' 人中链');
  const deaths=r.rows.filter(p=>p.near).length;
  if(deaths)issues.push(deaths+' 人同时死亡');
  if(special(r))issues.push('允许提前断');
  return issues.join(' · ');
}
const eligible = r => !reason(r);
function setRound(r,member){
  focus=r;
  state.person=r && rowOf(r,member) ? member : r?.rows[0]?.name;
  state.death=false;
  state.event='all';
}
function options(){
  const people=[...new Set(rounds.flatMap(r=>r.rows.map(p=>p.name)))].sort();
  $('who').innerHTML=option('','全部中链队员',state.member)+people.map(name=>option(name,name+'　·　'+rounds.filter(r=>rowOf(r,name)).length+' 轮',state.member)).join('');
  const filters=[
    ['rounds','有挂链记录',rounds],['eligible','可比较',rounds.filter(eligible)],
    ['other','需核对',rounds.filter(r=>!eligible(r))],
    ['p2','进入 P2',items.filter(r=>r.f.p2)],['all','整晚',items]
  ];
  let visible;
  $('range').innerHTML=filters.map(([id,label,list])=>{
    const rows=list.filter(r=>!state.member||rowOf(r,state.member));
    if(id===state.range)visible=rows;
    const count=['p2','all'].includes(id)?new Set(rows.map(r=>r.f.id)).size+' 把':rows.length+' 轮';
    return option(id,label+'　·　'+count,state.range);
  }).join('');
  return visible;
}
function render(){
  $('compare').disabled=!rounds.some(eligible);
  const p2=report.pulls.filter(f=>f.p2).length;
  const missing=report.pulls.filter(f=>f.incomplete).length;
  const stats=[['整晚',report.pulls.length,'把'],['进入 P2',p2,'把'],['挂链',rounds.length,'轮'],['可比较',rounds.filter(eligible).length,'轮']];
  $('stats').innerHTML=stats.map(([l,n,u])=>'<span>'+l+' <b>'+n+'</b> '+u+'</span>').join('')+(missing?'<span>另有 '+missing+' 把缺数据</span>':'');
  const visible=options();
  if(!visible.includes(focus))setRound(visible[0],state.member);
  $('pulls').innerHTML=visible.map(r=>{
    const text=eligible(r)?(splitPlan()?'后五人 '+sec(gaps(r).rest):'首尾差 '+sec(gaps(r).span))+' 秒':reason(r);
    return '<button data-id="'+idOf(r)+'" aria-pressed="'+(focus===r)+'"><span>'+fight(r.f)+'</span>'+
      (r.n?'<small>第 '+r.n+' 轮</small>':'')+'<em class="'+(eligible(r)?'ok':'')+'">'+text+'</em></button>';
  }).join('');
  $('legend').textContent=(state.member?'中链队员筛选只改变列表，顶部为整晚数据。':'')+
    (late()?'本地序号未与 WCL 场次核实。':'以原报告场次编号。')+'匿名编号仅限当晚。';
  const active=$('pulls').querySelector('[aria-pressed=true]');
  if(active){
    const box=$('pulls'), y=active.offsetTop;
    if(y<box.scrollTop || y+active.offsetHeight>box.scrollTop+box.clientHeight)box.scrollTop=y;
  }
  renderRound();
}
function intro(r){
  const count=r.rows.length;
  const deathCount=r.rows.filter(p=>p.near).length;
  if (!eligible(r)){
    let text='';
    if(count<6)text+='本轮只记录到 '+count+' 人。';
    if(deathCount)text+='有 '+deathCount+' 人在连线消失前后 0.1 秒内死亡，需先核对死亡清除。';
    if(special(r))text+='本轮允许提前处理，不能按六人同步比较。';
    return '<div class="callout warn"><h3>本轮不计入同步比较</h3><p>'+text+'</p></div>';
  }
  const {gap,rest,span}=gaps(r);
  if(splitPlan()){
    const spans=rounds.filter(eligible).map(v=>gaps(v).rest).sort((a,b)=>a-b);
    const mid=Math.floor(spans.length/2);
    const median=(spans[mid]+spans[spans.length-1-mid])/2;
    return '<div class="callout"><h3>后五人断链跨度 <b>'+sec(rest)+' 秒</b>　<span>全晚中位数 '+sec(median)+' 秒</span></h3>'+
      '<p>按一人先断核对。'+esc(r.rows[0].name)+' 比后五人早 '+sec(gap)+' 秒，单独列出。</p></div>';
  }
  const headline=gap ? esc(r.rows[0].name)+' 的连线比下一人早消失 <b>'+sec(gap)+' 秒</b>':
    '最先消失的连线在同一时刻结束';
  return '<div class="callout"><h3>'+headline+'</h3><p>另五人跨度 <strong>'+sec(rest)+' 秒</strong>　·　六人首尾差 <strong>'+sec(span)+' 秒</strong></p></div>';
}
function chart(r){
  const low=Math.min(...r.rows.map(p=>p.start)),high=Math.max(...r.rows.map(p=>p.end));
  const percent=ms=>(100*(ms-low)/Math.max(1,high-low)).toFixed(4)+'%';
  const canZoom=splitPlan() && eligible(r), zoom=canZoom && state.zoom;
  const scale=canZoom?Math.max(2000,gaps(r).rest):0;
  let html=canZoom?'<div class="spread zoom"><span>'+(zoom?'后五人从首条消失算起，横轴为 0 到 '+(scale/1000)+' 秒。':'横轴从最早挂链到最后一条消失。')+'</span><button id="zoom">'+(zoom?'看连线全程':'看后五人间隔')+'</button></div>':'';
  html+='<div class="graph"><div class="row labels"><span>中链队员</span><span>挂链</span><span>'+(zoom?'相对时间':'连线持续区间')+'</span><span>消失</span><span>死亡核对</span></div>';
  const split=eligible(r)&&gaps(r).gap>0;
  for(const [i,p] of r.rows.entries()){
    const start=percent(p.start),end=percent(p.end);
    const delta=p.end-r.rows[1].end;
    const graphic=zoom? (i===0?'<span class="early-label">先断，单独核对</span>':
      '<span class="elapsed"><span class="track" aria-hidden="true"><i style="left:0;width:'+100*delta/scale+'%"></i></span><span>+'+sec(delta)+' 秒</span></span>'):
      '<span class="track" aria-hidden="true"><i style="left:'+start+';width:calc('+end+' - '+start+')"></i></span>';
    html+='<button class="row '+(p.near?'near':split&&i===0?'early':'')+'" data-person="'+esc(p.name)+'" aria-pressed="'+(!state.death&&state.person===p.name)+'">'+
      '<span>'+esc(p.name)+'<small>'+esc(splitPlan()&&i===0&&split&&!zoom?'先':p.side?.slice(0,1)||'')+'</small></span><span>'+time(p.start)+'</span>'+graphic+
      '<span class="end">'+time(p.end)+'</span><span>'+(p.near?'死亡相邻':'无')+'</span></button>';
  }
  if(splitPlan()){
    html+='</div>';
    if(eligible(r))html+='<div class="wave">凋萎静脉　·　第二人断前已清除 <b>'+r.cleared+' 人</b>　·　随后记录到五层 <b>'+r.stack5+' 人</b>　·　'+
      (r.died==null?'死亡窗口不完整':'首断至末断后 5 秒内死亡 <b>'+r.died+' 人次</b>')+'</div>';
    return html+'<p class="legend">点队员查看消失前后 5 秒。死亡核对取本人移除前后 0.1 秒。未取得口令时间与守卫方位。</p>';
  }
  return html+'</div><p class="legend">点队员看原始行号。死亡核对取本人连线消失前后 0.1 秒。'+
    (late()?'本晚没有守卫方位记录。':'左右按守卫所在侧标注。')+'无语音口令，不能据此判责。</p>';
}
function renderRound(){
  $('match').textContent='';
  const r=focus;
  $('proof').hidden=true;
  if(!r){
    $('round').innerHTML='<h2>没有符合条件的轮次</h2><p class="note">当前筛选没有匹配记录。</p><button id="reset">清除筛选</button>';return;
  }
  const f=r.f, first=f.first;
  const link=late()?report.url:report.url+'?fight='+f.id;
  const sub=report.date+(f.clock?'　·　'+f.clock+' 开怪':'')+(f.p2?'　·　P2':'');
  let html='<div class="spread"><div><div class="muted">'+esc(sub)+'</div><h2>'+fight(f)+(r.n?'　·　第 '+r.n+' 轮':'')+'</h2></div>'+
    '<a class="ext" rel="noopener noreferrer" target="_blank" href="'+esc(link)+'">'+(late()?'WCL 整晚报告':'WCL 对应场次')+' ↗</a></div>';
  if(r.n){
    html+=intro(r)+chart(r);
    if(!splitPlan()&&r.rows.length===6&&!r.rows.some(p=>p.near)){
      html+='<label class="permit"><input type="checkbox" id="permit" '+(special(r)?'checked':'')+'> 本轮允许提前断 <span>仅本次查看</span></label>';
    }
  }else{
    html+='<div class="callout warn"><h3>'+reason(r)+'</h3><p>'+(f.incomplete?'原始事件与明细不能配对，已排除本把。':f.p2?'本把进入 P2，未查到挂链记录。':'本把未进入 P2。')+' 不计作成功或失误。</p></div>';
  }
  if(first){
    const hit=first.events.find(e=>e.line===first.hit);
    const before=r.n&&first.t<Math.min(...r.rows.map(p=>p.start));
    const linked=rowOf(r,first.name);
    html+='<button data-death aria-pressed="'+state.death+'" class="first"><span>本把首死　<strong>'+time(first.t)+'　'+esc(first.name)+'</strong>'+
      (hit?'　<b>'+esc(hit.skill)+'</b>':'')+'<small>'+(before?'首死早于本轮挂链。':r.n?linked?'首死队员在本轮挂链名单中。':'首死队员不在本轮挂链名单中。':'本把没有可对照的挂链轮次。')+'</small></span><span>查首死 ›</span></button>';
  }
  $('round').innerHTML=html;
  if(r.n||first){
    if(!r.n)state.death=true;
    renderProof();
  }
}
function renderProof(){
  const r=focus;
  const p=state.death?r.f.first:rowOf(r,state.person);
  if(!p)return;
  $('proof').hidden=false;
  const title=state.death?'首死前后':'连线消失前后';
  const anchor=state.death?p.t:p.end;
  let html='<div class="spread"><h2>'+esc(p.name)+'　·　'+(p.events?title:'挂链与移除')+'</h2><span class="muted">'+fight(r.f)+(r.n?' / 第 '+r.n+' 轮':'')+'</span></div>';
  if(!state.death){
    const line=n=>splitPlan()?'':'　<b>行 '+n+'</b>';
    html+='<div class="details"><span>挂链　'+time(p.start)+line(p.onLine)+'</span><span>移除　'+time(p.end)+line(p.offLine)+'</span>'+
      '<span>持链 '+sec(p.end-p.start)+' 秒</span></div>';
    if(p.near)html+='<p class="red">死亡与移除相邻'+(p.deathLine?'，死亡记录行 '+p.deathLine:p.deathAt?'，死亡时间 '+time(p.deathAt):'')+'。不能认定为主动断链。</p>';
  }
  if(!p.events){
    html+='<p class="note">本晚只收录了断链明细。缺少完整伤害、治疗与首死记录，无法从这份资料确认减员原因。</p>';
  }else{
    const group=e=>e.kind.includes('治疗')?'治疗':e.kind.includes('伤')?'伤害':e.kind.includes('光环')?'光环':e.kind.includes('施放')?'施法':'死亡';
    const ev=p.events.filter(e=>state.event==='all'||group(e)===state.event);
    const hit=state.death&&p.events.find(e=>e.line===p.hit);
    if(state.death)html+='<p class="note">'+(hit?'死前 '+(p.t-hit.t)+' 毫秒，'+esc(hit.skill)+' 记录过量伤害'+(splitPlan()?'。':'（行 '+hit.line+'）。'):'缺少可核验的致命伤害。')+(splitPlan()?'':'死亡记录行 '+p.line+'。')+'单凭先后关系无法推断谁造成灭团。</p>';
    html+='<div class="spread event-head"><span class="muted">开打后 '+time(anchor)+' 前后 5 秒　·　'+ev.length+' 条</span><select id="type" aria-label="事件类型">'+
      option('all','全部事件',state.event)+['伤害','治疗','施法','光环','死亡'].map(g=>option(g,g,state.event)).join('')+'</select></div>';
    if(!ev.length)html+='<p class="note">这个时间段内未收录此类事件。</p>';
    else html+='<div class="scroll" tabindex="0" aria-label="事件明细"><table><thead><tr><th>时间</th><th>事件</th><th>技能</th><th>来源 → 目标</th><th>数值</th><th>'+(splitPlan()?'技能 ID':'原始行')+'</th></tr></thead><tbody>'+
      ev.map(e=>'<tr class="'+(e.line===p.hit?'fatal':e.line===(state.death?p.line:p.offLine)?'mark':'')+'"><td>'+time(e.t)+'</td><td>'+esc(e.kind)+'</td><td title="'+esc(e.id)+'">'+esc(e.skill||'—')+'</td><td>'+esc(e.from)+' → '+esc(e.to)+'</td><td>'+(e.amount==null?'—':e.amount.toLocaleString('zh-CN'))+'</td><td>'+(splitPlan()?esc(e.id||'—'):e.line)+'</td></tr>').join('')+'</tbody></table></div>';
    html+='<p class="legend">伤害、治疗和光环按目标查，施法按来源查。时间从本把开打算起。'+(splitPlan()?'WCL 事件按时间和技能 ID 核对，仅列本次读取的事件类型。':'原始行为本地日志行号。')+'</p>';
  }
  $('proof').innerHTML=html;
  const anchorRow=$('proof').querySelector('.mark,.fatal');
  if(anchorRow){
    const pane=anchorRow.closest('.scroll');
    pane.scrollTop=anchorRow.offsetTop-pane.clientHeight/2;
  }
}
function selectEvidence(person,death){
  state.death=death;
  if(!death)state.person=person;
  state.event='all';
  for(const b of $('round').querySelectorAll('[data-person]'))b.setAttribute('aria-pressed',String(!death&&b.dataset.person===person));
  $('round').querySelector('[data-death]')?.setAttribute('aria-pressed',String(death));
  renderProof();
  $('proof').scrollIntoView({block:'nearest'});
}
async function load(key) {
  if(!cache.has(key)){
    const response=await fetch('/data/'+key);
    if(!response.ok)throw Error('档案不可用');
    cache.set(key,await response.json());
  }
  return cache.get(key);
}
async function choose(key,number){
  const current=++ticket;
  $('match').textContent='';
  $('compare').disabled=true;
  $('load').hidden=false;
  $('load').textContent='正在核对本机档案…';
  $('work').hidden=true;
  $('stats').textContent='';
  for(const b of document.querySelectorAll('[data-date]'))b.setAttribute('aria-pressed',String(b.dataset.date===key));
  try{
    const result=await load(key);
    if(current!==ticket)return;
    report=result;
    items=report.pulls.flatMap(f=>f.rounds.length?f.rounds.map(r=>({...r,f,rows:[...r.rows].sort(compare)})):[{f,n:0,rows:[]}]);
    rounds=items.filter(r=>r.n);
    const initial=items.find(r=>r.f.id===(number??(splitPlan()?22:late()?10:20)))||items[0];
    state.member='';
    state.range=initial.n?'rounds':initial.f.p2?'p2':'all';
    setRound(initial);
    $('load').hidden=true;
    $('work').hidden=false;
    render();
  }catch{
    if(current!==ticket)return;
    report=null;
    $('work').hidden=true;
    $('load').hidden=false;
    $('load').innerHTML='无法读取'+(key==='tonight'?'12 月 13 日':key==='dec'?'12 月 4 日':'11 月 28 日')+'本机档案，请核对文件。<button id="retry">重新读取</button>';
    $('retry').onclick=()=>{cache.delete(key);choose(key,number);};
  }
}
for(const b of document.querySelectorAll('[data-date]'))b.onclick=()=>choose(b.dataset.date);
$('help').onclick=()=>$('rules').showModal();
$('compare').onclick=()=>{
  const list=rounds.filter(eligible);
  $('basis').textContent=report.date+'　·　'+rounds.length+' 轮挂链中有 '+list.length+' 轮符合比较条件。以下单位为秒。';
  $('matrix').classList.toggle('split-plan',splitPlan());
  $('matrix').innerHTML='<div class="compare-row muted"><span>场次 / 轮</span><span>前两人差</span><span>后五人跨度</span><span>'+(splitPlan()?'先断队员':'首尾差')+'</span></div>'+
    list.map(r=>{
      const {gap,rest,span}=gaps(r);
      return '<button class="compare-row" data-jump="'+idOf(r)+'" aria-current="'+(r===focus)+'"><span>'+r.f.id+' / '+r.n+'</span><span>'+sec(gap)+'</span><span>'+sec(rest)+'</span><span>'+(splitPlan()?esc(r.rows[0].name):sec(span))+'</span></button>';
    }).join('');
  $('comparison').showModal();
};
$('matrix').onclick=e=>{
  const b=e.target.closest('[data-jump]');
  if(!b)return;
  $('comparison').close();
  state.member='';
  state.range='rounds';
  setRound(rounds.find(r=>idOf(r)===b.dataset.jump));
  render();
  $('round').scrollIntoView({block:'nearest'});
};
$('locate').onclick=()=>{
  $('finder').hidden=!$('finder').hidden;
  $('locate').setAttribute('aria-expanded',String(!$('finder').hidden));
  if(!$('finder').hidden)$('address').focus();
};
$('finder').onsubmit=async e=>{
  e.preventDefault();
  const current=ticket;
  let why='未收录该报告或场次。';
  try{
    const u=new URL($('address').value.trim());
    const code=u.pathname.match(/^\/reports\/([A-Za-z0-9]{16})\/?$/)?.[1];
    if(!code||!/^https?:$/.test(u.protocol)||!/^([a-z]+\.)?warcraftlogs\.com$/.test(u.hostname))throw Error();
    const values=[...u.searchParams.getAll('fight'),...new URLSearchParams(u.hash.slice(1)).getAll('fight')];
    if(values.length>1)throw Error();
    const reports=await Promise.allSettled(['nov','dec','tonight'].map(load));
    if(current!==ticket)return;
    const found=reports.find(r=>r.status==='fulfilled' && r.value.url.endsWith('/'+code))?.value;
    if(!found)throw Error();
    if(found.key==='dec' && values.length){
      why='12 月 4 日的本地序号还未与网页场次核对，请使用整晚链接。';throw Error();
    }
    const n=values[0]==='last'?found.pulls.at(-1).id:values[0];
    if(values.length&&(!/^[1-9]\d*$/.test(n)||!found.pulls.some(f=>f.id===Number(n))))throw Error();
    await choose(found.key,values.length?Number(n):undefined);
    if(report===found)$('match').textContent='已定位到 '+report.date+'，'+fight(focus.f)+'。';
  }catch{
    $('match').textContent=why+(report&&focus?' 当前仍显示 '+report.date+'，'+fight(focus.f)+'。':'');
  }
};
$('who').onchange=e=>{
  state.member=e.target.value;
  if(state.member && !rowOf(focus||{rows:[]},state.member))focus=null;
  else if(focus)setRound(focus,state.member);
  render();
};
$('range').onchange=e=>{state.range=e.target.value;render();};
$('pulls').onclick=e=>{
  const id=e.target.closest('[data-id]')?.dataset.id;
  if(!id)return;
  setRound(items.find(r=>idOf(r)===id),state.member);
  for(const b of $('pulls').children)b.setAttribute('aria-pressed',String(b.dataset.id===id));
  renderRound();
  if(matchMedia('(max-width: 820px)').matches)$('round').scrollIntoView({block:'start'});
};
$('round').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.id==='reset'){state.member='';state.range='rounds';render();}
  else if(b.id==='zoom'){state.zoom=!state.zoom;renderRound();$('zoom').focus({preventScroll:true});}
  else if(b.hasAttribute('data-death'))selectEvidence(null,true);
  else if(b.dataset.person)selectEvidence(b.dataset.person,false);
};
$('round').onchange=e=>{
  if(e.target.id!=='permit')return;
  const id=report.key+'/'+idOf(focus);
  if(e.target.checked)exceptions.add(id);else exceptions.delete(id);
  state.range='rounds';
  render();
  $('permit')?.focus({preventScroll:true});
};
$('proof').onchange=e=>{
  if(e.target.id==='type'){
    state.event=e.target.value;
    renderProof();
    $('type').focus({preventScroll:true});
  }
};
const night=new URLSearchParams(location.search).get('night');
choose(['dec','tonight'].includes(night)?night:'nov');
