'use strict';

const adminSections = [
  ['首页运营', [['banners','广告与排期'],['modules','首页功能卡']]],
  ['数据统计', [['analytics','访问统计']]],
  ['内容管理', [['reports','家宅举报']]],
  ['站点资料', [['library','素材与版本'],['data','游戏数据中心']]]
];
function mountAdminNav(section) {
  const host = $('#content');
  const shell = document.createElement('div');
  shell.className = 'admin-layout';
  const side = document.createElement('nav');
  side.className = 'admin-nav';
  side.setAttribute('aria-label','网站管理');
  side.innerHTML = '<h2>网站管理</h2>' + adminSections.map(([group,items]) =>
    '<div class="admin-group"><small>'+group+'</small>'+items.map(([id,name]) =>
      '<a href="?view=admin&amp;section='+id+'" '+(id===section?'aria-current="page"':'')+'>'+name+'</a>').join('')+'</div>').join('');
  const pane = document.createElement('div');
  pane.className = 'admin-pane';
  pane.append(...host.childNodes);
  shell.append(side,pane);
  host.replaceChildren(shell);
  document.title = (pane.querySelector('h1')?.textContent || '首页运营')+' · 网站管理';
}
function slotOrder(){
  if(Array.isArray(db.order) && db.order.length===names.length && names.every((_,i)=>db.order.includes(i))) return db.order;
  return names.map((_,i)=>i).sort((a,b)=>(db.weights?.[b]||0)-(db.weights?.[a]||0)||a-b);
}
function moveSlot(from,to){
  if(!privileged || from===to) return;
  const order=[...slotOrder()];
  const dest=order.indexOf(to),src=order.indexOf(from);
  if(dest<0 || src<0)return;
  order.splice(src,1);order.splice(dest,0,from);
  if(change(next=>{next.order=order})){
    admin();
    document.querySelector('[data-slot="'+from+'"] .grip')?.focus({preventScroll:true});
    notice('展示顺序已保存，首页已同步');
  }
}
function drawSchedule(){
  const order=slotOrder(),visible=winners();
  const sections=order.map((slot,index)=>{
    const active=visible.find(r=>r.live.slot===slot);
    const rows=db.items.filter(r=>r.draft.slot===slot || r.live?.slot===slot);
    const body=rows.map(r=>{
      const moved=r.draft.slot!==slot;
      const label=moved?r.live:r.draft;
      let state=status(r);
      if(r.live?.slot!==slot && r.live) state='草稿移入';
      else if(state==='展示中' && r!==active) state='已覆盖';
      if(moved) state+=' · 草稿移至'+names[order.indexOf(r.draft.slot)];
      const actions=cmd('edit',r,'编辑')+(!r.live||dirty(r)?cmd('publish',r,r.draft.start>Date.now()?'定时发布':'发布'):'')+(r.live?cmd('withdraw',r,'撤下'):'')+cmd('delete',r,'删除');
      return '<div class="schedule-row"><div><strong>'+esc(label.name)+'</strong><small>'+esc(placementLabel(label))+' · '+state+(dirty(r)?' · 有未发布修改':'')+'</small></div><span class="slot-date">'+stamp(label.start)+' – '+stamp(label.end)+'</span><div class="slot-actions">'+actions+'</div></div>';
    }).join('');
    const name=active?.live.name || '暂无展示活动';
    return '<section class="slot-panel" data-slot="'+slot+'"><div class="slot-head"><button type="button" draggable="true" class="grip" aria-label="拖动'+names[index]+'排序" title="拖动整个资源位排序">⠿</button><div><strong>'+names[index]+'</strong> <span>'+esc(name)+'</span></div><div class="slot-step"><button data-shift="-1" aria-label="上移'+names[index]+'" '+(index===0?'disabled':'')+'>↑</button><button data-shift="1" aria-label="下移'+names[index]+'" '+(index===order.length-1?'disabled':'')+'>↓</button></div></div>'+ (body||'<p class="muted">暂无排期</p>')+'</section>';
  }).join('');
  $('#content').innerHTML='<div class="heading"><h1>广告与排期</h1><div class="actions">'+a('查看首页 →','index.html')+'<button class="primary" data-action="new">创建广告</button></div></div><p class="schedule-hint">拖动左侧把手调整展示顺序。首页优先展示排在最前且正在投放的活动。</p>'+sections;
  let dragging=null;
  for(const panel of document.querySelectorAll('.slot-panel')){
    const slot=Number(panel.dataset.slot),index=order.indexOf(slot),grip=panel.querySelector('.grip');
    grip.ondragstart=e=>{dragging=slot;panel.classList.add('is-dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(slot))};
    grip.ondragend=()=>{dragging=null;document.querySelectorAll('.slot-panel').forEach(n=>n.classList.remove('is-dragging','drop-target'))};
    panel.ondragover=e=>{if(dragging!==null && dragging!==slot){e.preventDefault();e.dataTransfer.dropEffect='move';panel.classList.add('drop-target')}};
    panel.ondragleave=e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('drop-target')};
    panel.ondrop=e=>{e.preventDefault();if(dragging!==null)moveSlot(dragging,slot);dragging=null};
    panel.querySelectorAll('[data-shift]').forEach(btn=>btn.onclick=()=>moveSlot(slot,order[index+Number(btn.dataset.shift)]));
  }
}
const reviewReports=[{id:'work',title:'雨后的港口',target:'作品',reason:'广告或刷屏',state:'待处理'}, {id:'reply',title:'山麓小屋',target:'留言',reason:'侮辱或骚扰',state:'待处理'}];
function drawReports(filter='待处理'){
  const rows=(db.reports || reviewReports).filter(r=>filter==='全部'||r.state===filter);
  $('#content').innerHTML='<h1>家宅举报</h1><p class="schedule-hint">本机演示队列 · 处理对象为家宅作品和留言。</p><label>举报状态 <select id="queueFilter">'+['待处理','已处理','已驳回','全部'].map(s=>'<option '+(s===filter?'selected':'')+'>'+s+'</option>').join('')+'</select></label><div class="report-list">'+rows.map(r=>
    '<article class="panel"><h2>'+esc(r.title)+' · '+r.target+'</h2><p>'+r.reason+' · '+r.state+'</p>'+(r.note?'<p>处理记录　'+esc(r.decision)+' · '+esc(r.note)+'</p>':'')+(r.state==='待处理'?'<form class="review-form" data-report="'+r.id+'"><label>处理方式<select name="decision"><option>驳回举报</option>'+(r.target==='留言'?'<option>隐藏留言</option>':'')+'<option>下架作品</option></select></label><label>处理说明<input name="note" required maxlength="500"></label><button class="primary">确认处理</button></form>':'')+'</article>').join('')+(rows.length?'':'<p>没有符合条件的举报。</p>')+'</div>';
  const redraw=value=>{drawReports(value);mountAdminNav('reports')};
  $('#queueFilter').onchange=e=>redraw(e.target.value);
  document.querySelectorAll('.review-form').forEach(form=>form.onsubmit=e=>{
    e.preventDefault();const note=form.elements.note.value.trim();if(!note){form.elements.note.focus();return}
    const decision=form.elements.decision.value;
    if(privileged && change(next=>{
      next.reports??=structuredClone(reviewReports);
      const row=next.reports.find(r=>r.id===form.dataset.report);
      Object.assign(row,{decision,note,state:decision==='驳回举报'?'已驳回':'已处理'});
    })){redraw(filter);notice('处理记录已保存在本机小样')}
  });
}
function drawSiteAnalytics(){
  $('#content').innerHTML='<h1>访问统计</h1><section class="panel section"><h2>全站访问数据</h2><p>查看页面浏览、访客来源与测试流量剔除结果。</p><a class="admin-deep" href="'+base+'/#/analytics">查看正式站报表 ↗</a><small>使用正式站超管账号查看。</small></section>';
}
function drawExistingAdmin(section){
  const library=section==='library';
  const title=library?'素材与版本':'游戏数据中心';
  $('#content').innerHTML='<h1>'+title+'</h1><section class="panel section"><h2>'+(library?'资源库':'游戏字典')+'</h2><p>'+(library?'管理图片、模型、字体，预览并发布资源版本。':'维护赛季、团本、职业、专精及掉落资料。')+'</p><a class="admin-deep" href="'+base+(library?'/#/resources':'/#/team/datacenter')+'">打开正式站'+title+' ↗</a><small>使用正式站超管账号查看。</small></section>';
}

