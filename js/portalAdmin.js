// REQ-226. Drafts and schedules use verified site-admin requests and cloudCrud readback.
(() => {
  'use strict';
  const names = {banners:'广告与排期',modules:'首页功能卡',updates:'公告管理',shop:'商栈监测',reports:'家宅举报',analytics:'访问统计',library:'素材与版本',data:'游戏数据中心'};
  const groups = [['首页运营',['banners','modules','updates','shop']],['数据统计',['analytics']],['内容管理',['reports']],['站点资料',['library','data']]];
  const moduleNames = {trial:'职业与专精测试',fonts:'字体管理器',planner:'战术规划器',review:'团本复盘',drops:'副本掉落',collection:'幻化图鉴',token:'时光徽章',news:'官方蓝帖',wishlist:'装备心愿单',ranks:'排行榜',keystone:'目标分数规划器'};
  let restorePanel,stopShop;
  const modalId = 'portalCampaignModal';
  const uid = () => window.CloudSync?.getCachedUser()?.id;
  const allowed = () => !!uid() && !!window.MasterData?.isSuperadmin();
  const host = () => document.getElementById('portalAdminBody');
  const field = (label,input) => '<label class="pa-field">'+label+input+'</label>';
  const e = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slotName = index => '资源位 '+['A','B','C'][index];
  const commandButton = (action,label,id) => '<button class="btn btn-sm" type="button" data-cmd="'+action+'" data-id="'+e(id)+'">'+label+'</button>';
  const clock = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const asInput = ms => new Date(ms+8*3600000).toISOString().slice(0,16);
  const asTimestamp = str => Date.parse(str+':00+08:00');
  let state, section, actor, editor, revisionTimer, pending=false, modulesDirty=false, version=0;
  const current = stamp => stamp===version && actor===uid() && allowed();
  function message(text,error=false) {
    const node=host()?.querySelector('.pa-notice');
    if(node){node.textContent=text;node.classList.toggle('pa-error',error);}
  }
  async function request(path,body,asImage=false) {
    const identity=uid(),token=await CloudSync.getAccessToken();
    if(!allowed()||identity!==uid()||!token)throw Error('需要网站超管权限，请重新登录');
    const binary=body instanceof Blob;
    const response=await fetch('/api/portal/admin/'+path,{
      method:body?'POST':'GET',cache:'no-store',
      ...(path==='shop'?{signal:AbortSignal.timeout(8000)}:{}),
      headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':binary?'image/png':'application/json'}:{})},
      ...(body?{body:binary?body:JSON.stringify(body)}:{})
    });
    if(identity!==uid()||!allowed())throw Error('账号已切换');
    if(!response.ok){
      const data=await response.json().catch(()=>({}));
      throw Object.assign(Error(data.message||data.error||'资源位请求失败'),{status:response.status});
    }
    return asImage?response.blob():response.json();
  }
  async function write(operation,payload){
    if(payload.owner!==uid())throw Error('账号已切换');
    if(operation==='updates')return request('updates',payload.input);
    const {owner,receipt,operation:previousOperation,...fields}=payload;
    return request('command',{...fields,action:operation});
  }
  async function readBack(payload){
    if(payload.owner!==uid())throw Error('账号已切换');
    if(payload.operation==='updates'){
      const {id,action,expectedRevision}=payload.input;
      const data=await request('updates');
      const found=list=>list.rows.find(row=>row.id===id);
      const receipt=found(payload.receipt),row=found(data);
      const saved=action==='delete' ? !receipt&&!row :
        row&&receipt&&row.revision===receipt.revision&&row.revision===expectedRevision+1&&
        ['title','body','level','art','target','at','urgentUntil','displayStart','displayUntil','persist'].every(k=>row[k]===receipt[k])&&
        JSON.stringify(row.refs)===JSON.stringify(receipt.refs);
      if(!saved)
        throw Object.assign(Error('公告已发生变化，请核对最新版本'),{status:409});
      return data;
    }
    const latest=await request('state');
    if(!payload.receipt||latest.revision<payload.receipt.revision||latest.revision<=payload.expectedRevision)throw Error('尚未读到此次保存，请重试');
    const sameList=(first,second)=>JSON.stringify(first)===JSON.stringify(second);
    const row=latest.items.find(item=>item.id===payload.id);
    const saved=payload.receipt.items.find(item=>item.id===payload.id);
    const op=payload.operation;
    let matches;
    if(op==='modules'||op==='order')matches=sameList(latest[op],payload[op]);
    if(op==='save')matches=!!row&&!!saved&&row.draft.revision===saved.draft.revision;
    if(op==='publish')matches=!!row?.live&&row.live.revision===saved?.live?.revision;
    if(op==='withdraw')matches=!!row&&row.live===null;
    if(op==='delete')matches=!row;
    if(!matches)throw Object.assign(Error('操作后的配置已变化，请重新读取最新排期'),{status:409});
    return latest;
  }
  async function command(action,fields,expectedRevision=state.revision,requestId=crypto.randomUUID()){
    const stamp=version;
    const result=await cloudCrud('portalAdmin',action,{...fields,expectedRevision,requestId,owner:actor},{silentError:true});
    if(!current(stamp))throw Error('已离开网站管理');
    state=result.row;
    // Share only the public order confirmed by readBack, never admin state or drafts.
    const detail = action === 'modules' ? {modules:state.modules.slice()} : null;
    window.dispatchEvent(new CustomEvent('portal-config-updated',{detail}));
  }
  function chrome(){
    const nav=groups.map(([title,keys])=>'<div><h3>'+title+'</h3>'+keys.map(key=>'<a href="#/admin/'+key+'" '+(section===key?'aria-current="page"':'')+'>'+names[key]+'</a>').join('')+'</div>').join('');
    host().innerHTML='<div class="pa-shell"><nav class="pa-nav" aria-label="网站管理"><h2>网站管理</h2>'+nav+'</nav><div class="pa-main"><div class="pa-heading"><h2>'+names[section]+'</h2></div><p class="pa-notice" role="status"></p><div class="pa-content"></div></div></div>';
  }
  async function refresh(){
    const stamp=version;
    try{const next=await request('state');if(!current(stamp)||state?.revision>next.revision)return;state=next;message('');draw();}
    catch(err){if(!current(stamp))return;message(err.message,true);const retry=document.createElement('button');retry.className='btn';retry.textContent='重新读取';retry.onclick=refresh;host().querySelector('.pa-notice').append(' ',retry);}
  }
  // A refresh only re-reads the latest scheduled run. It never starts a vendor sync.
  function monitorShop(pane,stamp) {
    const item=host().querySelector('a[href="#/admin/shop"]');
    const page=section==='shop';
    const fmt=iso=>iso?clock.format(new Date(iso)):'暂无记录';
    const stageTitle={preview:'奖励预告',waiting:'待公布',provisional:'商品初录',official:'公告已收录'};
    let loading=false,reported=false,signature='';
    let refreshButton;
    if(page){
      window.WBTrack?.event('shop_admin_open',{});
      refreshButton=document.createElement('button');
      refreshButton.type='button';refreshButton.className='btn btn-sm';
      refreshButton.textContent='刷新状态';refreshButton.onclick=()=>update(true);
      host().querySelector('.pa-heading').append(refreshButton);
      message('正在读取最近一次采集结果…');
    }
    function badge(text){
      item.querySelector('.pa-shop-dot')?.remove();
      if(text){
        const dot=document.createElement('span');
        dot.className='pa-shop-dot';dot.textContent=text;
        item.append(dot);
      }
    }
    function render(s){
      const problem=s.alerts.length>0;
      const [y,m,d]=s.startsOn.split('-');
      const date=(s.estimated?'预计 ':'')+Number(m)+' 月 '+Number(d)+' 日';
      const names=s.rewards.map(r=>r.name).join('、')||'尚未确认';
      const metrics=[['最近执行',fmt(s.lastAttemptAt)],['成功核对',fmt(s.checkedAt)],['下次采集',fmt(s.nextCheckAt)],['缺单检查',fmt(s.deadlineAt)]];
      const head=problem?(s.health==='error'?'采集异常':'需要核对'):'采集正常';
      const wait=['preview','waiting'].includes(s.stage);
      const summary=wait?'等待商品清单。'+date+'更新，最后一轮采集后仍未收录才提示缺单。':
        s.stage==='provisional'?'已从辅助目录收录，等待国服公告核价。':'已按国服公告核对商品和标价。';
      const html=`<section class="pa-shop">
        <div class="pa-shop-info" data-health="${e(s.health)}">
          <strong>${head}</strong>
          ${problem?'<ul>'+s.alerts.map(a=>'<li>'+e(a.month)+'　'+e(a.message)+'</li>').join('')+'</ul>':'<span>'+e(summary)+'</span>'}
        </div>
        <article><div class="pa-actions"><h3>${y} 年 ${Number(m)} 月商栈</h3>
          <a href="/library/trading-post/" target="_blank" rel="noopener">查看玩家页 ↗</a></div>
          <p><b>${e(stageTitle[s.stage])}</b>　${wait?'商品待公布':s.items+' 件商品'}${s.pending?' · '+s.pending+' 项编号待核':''}</p>
          <p>旅行者日志奖励　<strong>${e(names)}</strong></p>
          <p class="pa-shop-sub">国服客户端 ${e(s.build||'版本待核')}　·　${e(date)}更新</p>
        </article>
        <article><div class="pa-actions"><h3>自动采集与对账</h3><small>北京时间</small></div>
          <dl>${metrics.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+e(v)+'</dd></div>').join('')}</dl>
          <p class="pa-shop-sub">每月 25 日至次月 3 日每天三次，其余日期每天一次。刷新只读取最新记录。采集失败、对账冲突和任务停跑单独提醒。</p>
        </article>
      </section>`;
      if(signature!==html){pane.innerHTML=html;signature=html;}
      if(problem&&!reported)window.WBTrack?.event('shop_admin_alert',{});
      reported=problem;
    }
    let poll;
    async function update(manual=false) {
      if(loading||!current(stamp))return;
      loading=true;
      if(refreshButton){refreshButton.disabled=true;refreshButton.textContent='读取中…';}
      if(manual)window.WBTrack?.event('shop_admin_refresh',{});
      try {
        const state=await request('shop');
        if(!current(stamp))return;
        badge(state.health==='ok'?'':state.health==='error'?'异常':'待核');
        if(page){
          render(state);
          message(manual?'已刷新 · '+fmt(Date.now()):'');
        }
      } catch {
        if(!current(stamp))return;
        badge('未读到');
        if(page){
          message('暂时无法读取商栈状态，请刷新重试。'+(signature?'下方保留上次读取结果。':''),true);
          window.WBTrack?.event('shop_admin_error',{});
        }
      } finally {
        loading=false;
        if(refreshButton){refreshButton.disabled=false;refreshButton.textContent='刷新状态';}
        if(current(stamp)){
          clearTimeout(poll);
          poll=setTimeout(()=>{if(!document.hidden)update();},300000);
        }
      }
    }
    const wake=()=>{if(!document.hidden)update();};
    document.addEventListener('visibilitychange',wake);
    stopShop=()=>{clearTimeout(poll);document.removeEventListener('visibilitychange',wake);};
    update();
  }
  async function mount(next='banners'){
    if(!host())return;
    if(!allowed()){unmount();host().textContent='需要网站超管权限';return;}
    if(!Object.hasOwn(names,next))next='banners';
    if(next===section&&actor===uid()&&host().querySelector('.pa-shell'))return;
    unmount();actor=uid();section=next;chrome();
    window.addEventListener('beforeunload',protectChanges);
    const pane=host().querySelector('.pa-content');
    monitorShop(pane,version);
    if(section==='shop')return;
    if(section==='updates'){
      host().querySelector('.pa-heading').insertAdjacentHTML('beforeend','<a class="wu-reader" href="#/updates" target="_blank" rel="noopener">查看玩家页 ↗</a>');
      const stamp=version;
      const commit=async input=>{
        if(!current(stamp))throw Error('请重新进入公告管理');
        const result=await cloudCrud('portalAdmin','updates',{owner:actor,input},{silentError:true});
        if(!current(stamp))throw Error('请重新进入公告管理');
        window.WBUpdates.changed();
        return result.row;
      };
      await window.WBUpdatesAdmin.mount(pane,{request,commit,track:key=>window.WBUpdates.track('admin_'+key)});
      return;
    }
    if(section==='reports'){HousingCommunity.mountAdmin(pane);return;}
    if (section === 'library') {
      const panel = document.getElementById('resourceAdminBody');
      const originalParent = panel.parentNode;
      restorePanel = () => {
        window.ResourceAdmin.reset();
        originalParent.append(panel);
      };
      pane.append(panel);
      await window.ResourceAdmin.mount();
      return;
    }
    if (section === 'analytics' || section === 'data') {
      const analytics = section === 'analytics';
      const panel = document.querySelector(analytics ? '#analyticsPanel' : '#page-datacenter > .card');
      const originalParent = panel.parentNode;
      restorePanel = () => originalParent.append(panel);
      pane.append(panel);
      if (analytics) {
        anxSyncAccess();
        if (anxCanView()) renderAnalytics(panel);
      } else {
        await renderDatacenter();
      }
      return;
    }
    message('正在读取设置…');await refresh();
  }
  function closeEditor(){
    if(editor?.previewURL)URL.revokeObjectURL(editor.previewURL);
    editor=null;
    const form=document.querySelector('#'+modalId+' form');
    if(form)form.replaceChildren();
  }
  function unmount(){
    if(section==='updates')window.WBUpdatesAdmin.unmount();
    ++version;clearTimeout(revisionTimer);
    stopShop?.();stopShop=null;
    window.removeEventListener('beforeunload',protectChanges);
    if(document.getElementById(modalId)?.classList.contains('show'))closeModal(modalId);
    closeEditor();state=null;section=null;actor=null;pending=false;modulesDirty=false;
    if (restorePanel) { restorePanel(); restorePanel = null; }
    host()?.replaceChildren();
  }
  function canLeave(){
    if(section==='updates')return !window.WBUpdatesAdmin.busy()&&(!window.WBUpdatesAdmin.dirty()||confirm('公告尚未保存，确定放弃吗？'));
    if(section==='library')return window.ResourceAdmin.canLeave();
    if(pending||editor?.busy)return false;
    return !(modulesDirty||editor?.dirty)||confirm('内容未保存，确定放弃吗？');
  }
  function protectChanges(event){
    if((section==='updates'&&(window.WBUpdatesAdmin.dirty()||window.WBUpdatesAdmin.busy()))||modulesDirty||pending||editor?.dirty||editor?.busy||(section==='library'&&window.ResourceAdmin.isDirty())){event.preventDefault();event.returnValue='';}
  }
  function draw(){
    if(!state||!allowed())return;
    const pane=host().querySelector('.pa-content');
    if(section==='modules'){drawModules(pane);return;}
    if(section!=='banners')return;
    drawSchedule(pane);
    clearTimeout(revisionTimer);
    if(state.nextChange) {
      const delay=Date.parse(state.nextChange)-Date.now();
      if(Number.isFinite(delay))revisionTimer=setTimeout(refreshAtBoundary,Math.max(200,Math.min(delay+250,2147483000)));
    }
  }
  function refreshAtBoundary(){
    if(pending){revisionTimer=setTimeout(refreshAtBoundary,1000);return;}
    refresh();
  }
  function drawModules(pane){
    pane.innerHTML='<form class="pa-panel pa-modules"><h3>选择展示的功能</h3><p>勾选 2 至 8 张，数字表示默认顺序。新勾选的排在最后。更改只影响默认首页，保留玩家的个人布局。</p>'+
      '<div class="pa-picker" data-picker></div><div class="pa-actions"><label>首张卡片<select class="uc-select"></select></label>'+
      '<button type="submit" class="btn btn-primary">保存功能卡</button><output></output></div></form>';
    const form=pane.querySelector('form');
    const selected=PortalModulePicker(form,moduleNames,state.modules,()=>{modulesDirty=true;message('');});
    form.onsubmit=async event=>{
      event.preventDefault();if(pending||!modulesDirty)return;
      const stamp=version;pending=true;const keys=selected();form.inert=true;
      try {
        await command('modules',{modules:keys});
        modulesDirty=false;
        draw();
        message('首页功能卡已保存');
        if (window.WBHomeTools?.hasPreference?.()) {
          const view = document.createElement('button');
          view.type = 'button';
          view.className = 'btn btn-sm';
          view.textContent = '查看默认首页';
          view.onclick = () => {
            iaSetHash('#/home');
            iaApplyRoute();
            window.WBHomeTools.previewDefault();
          };
          host().querySelector('.pa-notice').append(' ',view);
        }
      }
      catch(err){if(current(stamp))retryMessage(err);}
      finally{if(current(stamp)){pending=false;form.inert=false;}}
    };
  }
  function retryMessage(err){
    message(err.message,true);
    if(err.status===409){
      const retry=document.createElement('button');retry.className='btn btn-sm';retry.textContent='重新读取最新设置';
      retry.onclick=()=>{if(modulesDirty&&!confirm('重新读取会放弃尚未保存的勾选，继续吗？'))return;modulesDirty=false;refresh();};
      host().querySelector('.pa-notice').append(' ',retry);
    }
  }
  function promotion(d){
    if(d.kind==='商务合作')return '广告 · 商务合作';
    return new URL(d.target,location.origin).origin===location.origin?'自营推荐':'站外推荐';
  }
  function status(row,slot){
    if(!row.live)return '未发布';
    if(row.live.slot!==slot)return '草稿移入';
    if(row.live.end<=Date.now())return '已到期';
    if(row.live.start>Date.now())return '已排期';
    return state.banners.some(b=>b.id===row.id)?'展示中':'已被同位置的活动覆盖';
  }
  function drawSchedule(pane){
    const panels=state.order.map((slot,index)=>{
      const live=state.banners.find(b=>b.slot===slot);
      const rows=state.items.filter(r=>r.draft.slot===slot||r.live?.slot===slot).map(row=>{
        const d=row.draft.slot===slot?row.draft:row.live;
        const modified=!!row.live&&['name','slot','img','target','kind','start','end','note'].some(k=>row.live[k]!==row.draft[k]);
        const moved=row.draft.slot!==slot?' · 草稿移至'+slotName(state.order.indexOf(row.draft.slot)):'';
        const actions=commandButton('edit','编辑',row.id)+(!row.live||modified?commandButton('publish',row.draft.start>Date.now()?'定时发布':'发布',row.id):'')+(row.live?commandButton('withdraw','撤下',row.id):'')+commandButton('delete','删除',row.id);
        return '<div class="pa-row"><div><strong>'+e(d.name)+'</strong><small>'+e(promotion(d))+' · '+status(row,slot)+moved+(modified?' · 有未发布修改':'')+'</small></div><span class="pa-date">'+e(clock.format(d.start))+' – '+e(clock.format(d.end))+'</span><div class="pa-row-actions">'+actions+'</div></div>';
      }).join('');
      return '<section class="pa-slot" data-slot="'+slot+'"><div class="pa-slot-head"><button class="btn pa-grip" aria-label="拖动'+slotName(index)+'排序" draggable="true" type="button">⠿</button><h3>'+slotName(index)+'</h3><span>'+e(live?.name||'暂无展示活动')+'</span><div class="pa-shifts"><button type="button" class="btn btn-sm" data-shift="-1" aria-label="上移'+slotName(index)+'" '+(index===0?'disabled':'')+'>↑</button><button type="button" class="btn btn-sm" data-shift="1" aria-label="下移'+slotName(index)+'" '+(index===2?'disabled':'')+'>↓</button></div></div>'+(rows||'<p class="pa-empty">暂无排期</p>')+'</section>';
    }).join('');
    pane.innerHTML='<div class="pa-tools"><p>拖动把手调整首页展示顺序。投放时间均为北京时间。</p>'+commandButton('new','创建广告','')+'</div>'+panels;
    pane.querySelector('[data-cmd="new"]').classList.add('btn-primary');
    pane.onclick=ev=>{
      const cmd=ev.target.closest('[data-cmd]');if(cmd){act(cmd.dataset.cmd,cmd.dataset.id);return;}
      const btn=ev.target.closest('[data-shift]');if(btn){
        const slot=Number(btn.closest('[data-slot]').dataset.slot);
        moveSlot(slot,state.order[state.order.indexOf(slot)+Number(btn.dataset.shift)]);
      }
    };
    let dragged=null;
    pane.ondragstart=ev=>{if(!ev.target.closest('.pa-grip'))return;dragged=Number(ev.target.closest('[data-slot]').dataset.slot);ev.dataTransfer.setData('text/plain',String(dragged));ev.dataTransfer.effectAllowed='move';};
    pane.ondragover=ev=>{const target=ev.target.closest('[data-slot]');if(target&&dragged!==null){ev.preventDefault();ev.dataTransfer.dropEffect='move';pane.querySelectorAll('.pa-drop').forEach(el=>el.classList.remove('pa-drop'));target.classList.add('pa-drop');}};
    pane.ondragend=()=>{dragged=null;pane.querySelectorAll('.pa-drop').forEach(el=>el.classList.remove('pa-drop'));};
    pane.ondrop=ev=>{const target=ev.target.closest('[data-slot]');if(target&&dragged!==null){ev.preventDefault();moveSlot(dragged,Number(target.dataset.slot));}pane.ondragend();};
  }
  async function saveChange(action,fields,done){
    if(pending)return;
    const stamp=version;
    pending=true;
    const pane=host().querySelector('.pa-content');pane.inert=true;
    try{await command(action,fields);draw();message(done);return true;}
    catch(err){if(current(stamp))retryMessage(err);}
    finally{if(current(stamp)){pending=false;pane.inert=false;}}
  }
  async function moveSlot(from,to){
    if(from===to||!state.order.includes(to))return;
    const order=state.order.slice();order.splice(order.indexOf(from),1);order.splice(state.order.indexOf(to),0,from);
    if(await saveChange('order',{order},'展示顺序已保存')) host().querySelector('[data-slot="'+from+'"] .pa-grip')?.focus();
  }
  function act(op,id){
    if(pending)return;
    const row=state.items.find(r=>r.id===id);
    if(op==='new'||op==='edit'){openEditor(row);return;}
    if(!row)return;
    if(op==='delete'&&!confirm('删除「'+row.draft.name+'」？已发布的版本也将撤下。'))return;
    if(op==='withdraw'&&!confirm('从首页撤下「'+row.live.name+'」？草稿将保留。'))return;
    if(op==='publish'){
      if(row.draft.end<=Date.now()){message('草稿已到期，请编辑投放时间。',true);return;}
      if(row.live&&row.draft.start>Date.now()&&!confirm('未来稿将替换当前版本，排期开始前由其他有效活动补位。继续发布？'))return;
    }
    saveChange(op,{id},op==='delete'?'广告已删除':op==='withdraw'?'广告已撤下':row.draft.start>Date.now()?'已排期':'已发布');
  }
  const mediaPrefix='/api/portal/media/';
  const builtins=[['/trial/road.png','雾中的车辙'],['/trial/scene-2.webp','下坡的水沟'],['/trial/scene-3.webp','雾中的哨声']];
  function ensureModal(){
    let modal=document.getElementById(modalId);
    if(!modal){
      modal=document.createElement('div');modal.id=modalId;modal.className='modal-overlay';
      modal.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="paEditorTitle"><div class="modal-header"><h2 id="paEditorTitle"></h2><button type="button" class="btn" aria-label="关闭">关闭</button></div><form></form></div>';
      document.body.append(modal);
      modal.querySelector('button').onclick=()=>requestCloseModal(modalId);
      modal.onclick=ev=>{if(ev.target===modal)requestCloseModal(modalId);};
      modal.onkeydown=ev=>{
        if(ev.key!=='Tab')return;
        const controls=[...modal.querySelectorAll('button,input,select,textarea')].filter(el=>!el.matches(':disabled')&&el.offsetParent);
        if(!controls.length)return;
        if(ev.shiftKey&&document.activeElement===controls[0]){ev.preventDefault();controls.at(-1).focus();}
        else if(!ev.shiftKey&&document.activeElement===controls.at(-1)){ev.preventDefault();controls[0].focus();}
      };
    }
    return modal;
  }
  async function preview(ed,form,src){
    const target=form.querySelector('img'),count=++ed.previewCount;
    if(ed.previewURL){URL.revokeObjectURL(ed.previewURL);ed.previewURL=null;}
    target.hidden=true;
    if(!src)return;
    if(src.startsWith(mediaPrefix)){
      try{
        const blob=await request('images/'+src.slice(mediaPrefix.length),null,true);
        if(ed!==editor||ed.previewCount!==count)return;
        ed.previewURL=URL.createObjectURL(blob);src=ed.previewURL;
      }catch{if(ed===editor&&ed.previewCount===count)form.querySelector('.pa-image-note').textContent='素材预览暂时无法读取';return;}
    }
    target.src=src;target.hidden=false;
  }
  async function loadImageChoices(ed,form){
    const choices=form.elements.asset;
    try{
      const library=await request('images');
      if(ed!==editor)return;
      const optgroup=document.createElement('optgroup');optgroup.label='资源库';
      for(const o of library.objects){
        if(o.kind!=='image'||o.mime!=='image/png'||o.status!=='ready'||!/^[0-9a-f]{64}$/.test(o.id)||o.bytes>32*1024*1024)continue;
        if([...choices.selectedOptions].some(opt=>opt.value===mediaPrefix+o.id))continue;
        const opt=new Option((o.metadata?.name||'图片')+' · '+o.id.slice(0,8),mediaPrefix+o.id);
        optgroup.append(opt);
      }
      if(optgroup.children.length)choices.append(optgroup);
    }catch{
      if(ed===editor)form.querySelector('.pa-image-note').textContent='资源库暂时无法读取，仍可使用内置素材。';
    }
  }
  async function toPng(file){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>32*1024*1024)throw Error('请选择 32 MiB 以内的 PNG、JPEG 或 WebP 图片');
    const bitmap=await createImageBitmap(file);
    try {
      if(bitmap.width*bitmap.height>40000000)throw Error('图片超过 4000 万像素');
      if(file.type==='image/png')return file;
      const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('无法读取所选图片');
      ctx.drawImage(bitmap,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob||blob.size>32*1024*1024)throw Error('图片转换后超过 32 MiB，请缩小后重试');
      return new File([blob],file.name.replace(/\.[^.]*$/,'')+'.png',{type:'image/png'});
    }finally{bitmap.close();}
  }
  function openEditor(row){
    closeEditor();
    const modal=ensureModal(),form=modal.querySelector('form');
    const ed=editor={id:row?.id||crypto.randomUUID(),expected:state.revision,requestId:crypto.randomUUID(),dirty:false,busy:false,previewCount:0};
    const now=Date.now(),draft=row?.draft||{name:'',target:'',slot:state.order[0],kind:'自营推荐',note:'',img:'',start:now,end:now+7*86400000};
    modal.querySelector('h2').textContent=row?'编辑广告':'创建广告';
    const options=state.order.map((slot,index)=>'<option value="'+slot+'" '+(draft.slot===slot?'selected':'')+'>'+slotName(index)+'</option>').join('');
    const images=[...builtins];
    if(draft.img&&!images.some(([src])=>src===draft.img))images.unshift([draft.img,'当前草稿素材']);
    form.innerHTML='<div class="modal-body pa-fields">'+
      field('广告名称','<input class="form-input" name="name" required maxlength="72" value="'+e(draft.name)+'">')+
      '<div class="pa-pair">'+field('投放位置','<select class="form-input" name="slot">'+options+'</select>')+
      field('推广类型','<select class="form-input" name="kind"><option value="自营推荐">自营推荐</option><option value="商务合作">商务合作</option></select>')+'</div>'+
      '<div class="pa-pair">'+field('开始时间（北京）','<input class="form-input" type="datetime-local" name="start" required value="'+asInput(draft.start)+'">')+
      field('结束时间（北京）','<input class="form-input" type="datetime-local" name="end" required value="'+asInput(draft.end)+'">')+'</div>'+
      field('跳转链接','<input class="form-input" name="target" placeholder="/blue-news/ 或 https://…" maxlength="2048" required value="'+e(draft.target)+'">')+
      field('横幅素材','<select class="form-input" name="asset" required><option value="">选择素材</option>'+images.map(([src,label])=>'<option value="'+e(src)+'">'+e(label)+'</option>').join('')+'</select>')+
      field('或上传 PNG、JPEG、WebP（最多 32 MiB）','<input name="upload" type="file" accept="image/png,image/jpeg,image/webp">')+
      '<small class="pa-image-note" role="status"></small><img class="pa-preview" alt="横幅素材预览" hidden>'+
      field('内部备注','<textarea class="form-input" name="note" rows="2" maxlength="500">'+e(draft.note)+'</textarea>')+
      '<p class="pa-error" role="alert"></p></div><div class="modal-footer"><button type="button" class="btn" data-cancel>取消</button><button class="btn btn-primary" type="submit">保存草稿</button></div>';
    const fields=form.elements,alert=form.querySelector('[role=alert]'),uploadHint=form.querySelector('.pa-image-note');
    fields.asset.value=draft.img;fields.kind.value=draft.kind;
    form.oninput=()=>{ed.dirty=true;ed.requestId=crypto.randomUUID();};
    form.querySelector('[data-cancel]').onclick=()=>requestCloseModal(modalId);
    const kindLabel=()=>{let destination;try{destination=new URL(fields.target.value,location.origin);}catch{}
      fields.kind.options[0].textContent=destination&&destination.origin!==location.origin?'站外推荐':'自营推荐';};
    fields.target.oninput=kindLabel;kindLabel();
    fields.asset.onchange=()=>{ed.dirty=true;preview(ed,form,fields.asset.value);};
    fields.upload.onchange=async()=>{
      const file=fields.upload.files[0];if(!file||ed.busy)return;
      const old=fields.asset.value;
      ed.busy=true;form.inert=true;alert.textContent='';uploadHint.textContent='正在校验图片…';
      try{
        const png=await toPng(file);
        if(ed!==editor)return;
        uploadHint.textContent='正在上传并校验素材…';
        const bytes=await crypto.subtle.digest('SHA-256',await png.arrayBuffer());
        const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
        const image=await request('images/'+hash,png);
        if(ed!==editor)return;
        if(image.id!==hash||image.status!=='ready')throw Error('尚未收到已校验素材，请重试');
        const value=mediaPrefix+image.id;
        if(![...fields.asset.options].some(opt=>opt.value===value))fields.asset.add(new Option(file.name,value));
        fields.asset.value=value;ed.dirty=true;ed.requestId=crypto.randomUUID();
        uploadHint.textContent='上传完成，可保存为草稿';await preview(ed,form,value);
      }catch(err){if(ed===editor){fields.asset.value=old;uploadHint.textContent='';alert.textContent='上传失败。'+err.message;}}
      finally{if(ed===editor){ed.busy=false;form.inert=false;fields.upload.value='';}}
    };
    form.onsubmit=async ev=>{
      ev.preventDefault();if(ed.busy)return;
      const start=asTimestamp(fields.start.value),end=asTimestamp(fields.end.value),target=fields.target.value.trim();
      try{
        const url=new URL(target,location.origin);
        if(!(/^\/(?!\/)/.test(target)||/^https:\/\//i.test(target))||url.username||url.password||/[\s\\\u0000-\u001f]/.test(target))throw Error();
      }catch{alert.textContent='请输入站内路径或完整 HTTPS 链接';fields.target.focus();return;}
      if(!fields.name.value.trim()||!fields.asset.value||!Number.isFinite(start)||!Number.isFinite(end)||end<=start){alert.textContent='请填写广告名称和素材，结束时间应晚于开始时间';return;}
      const value={name:fields.name.value.trim(),target,slot:Number(fields.slot.value),kind:fields.kind.value,start,end,img:fields.asset.value,note:fields.note.value.trim()};
      ed.busy=true;form.inert=true;alert.replaceChildren();
      try{await command('save',{id:ed.id,draft:value},ed.expected,ed.requestId);if(ed!==editor)return;
        closeModal(modalId);closeEditor();draw();message('草稿已保存，发布后按排期展示');}
      catch(err){
        if(ed!==editor)return;alert.textContent=err.message;
        if(err.status===409){
          const recheck=document.createElement('button');recheck.type='button';recheck.className='btn btn-sm';recheck.textContent='查看最新排期';
          recheck.onclick=()=>{if(confirm('重新打开最新排期会放弃本表单的修改。继续吗？')){closeModal(modalId);closeEditor();refresh();}};alert.append(' ',recheck);
        }
      }finally{if(ed===editor){ed.busy=false;form.inert=false;}}
    };
    openModal(modalId);fields.name.focus();preview(ed,form,draft.img);loadImageChoices(ed,form);
  }
  window.PortalAdmin={mount,unmount,canLeave,write,readBack,isDirty:()=>!!editor?.dirty,isSaving:()=>!!editor?.busy,closeEditor};
})();
