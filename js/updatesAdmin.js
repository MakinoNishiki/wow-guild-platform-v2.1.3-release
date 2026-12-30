// REQ-245 · 管家更新。服务端负责授权、预约生效和跳转目标校验；写入由 PortalAdmin 经 cloudCrud 回读。
(() => {
  'use strict';
  const states = {draft:'草稿', later:'已预约', live:'已发布', held:'已撤回'};
  const colors = {draft:'grey', later:'blue', live:'green', held:'yellow'};
  const levels = {B:'普通 · 仅顶栏标新', A:'重点 · 首页提醒', S:'紧急 · 首页顶部警示'};
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const localTime = ms => new Date(ms + 8 * 3600000).toISOString().slice(0,16);
  const localDeadline = ms => ms ? new Date(ms + 8 * 3600000).toISOString().slice(0,ms%1000?23:ms%60000?19:16) : '';
  const beijing = input => Date.parse(input.value+'+08:00');
  const displayTime = ms => localTime(ms).replace('T',' ');
  const options = (labels,selected) => Object.entries(labels).map(([value,text]) =>
    `<option value="${escape(value)}" ${value===String(selected)?'selected':''}>${escape(text)}</option>`).join('');
  const button = (cmd,name,style='') =>
    `<button type="button" class="btn ${style}" data-do="${cmd}">${name}</button>`;
  const blank = () => ({id:crypto.randomUUID(),revision:0,title:'',body:'',art:71,level:'B',target:'',page:null,refs:[],at:0,state:'draft'});
  const label = item => item.id.startsWith('spell-')?item.name+' · '+item.tag.replace(/^技能 · /,''):item.name;
  const validPage = item => item?.id && /^\/(?![\\/])/.test(item.href) && new URL(item.href,location.origin).origin===location.origin;
  let active;
  function unmount() {
    active?.close();
    active = null;
  }
  async function mount(host, {request, commit, track=()=>{}}) {
    unmount();
    const logs = window.WBUpdates.logs();
    const {artwork,artUrl}=window.WBUpdates;
    const artClasses=Object.fromEntries(artwork.map(({key})=>[key,window.WBRaidSpecs?.className(key)||key]));
    const artName=id=>window.WBRaidSpecs?.byId(id)?.name||'专精 '+id;
    const pages = new Map();
    const channel = typeof BroadcastChannel==='function' ? new BroadcastChannel('wb-updates-admin') : null;
    let rows=[], draft, form, fields, skew=0, reading=0, querying=0, recommending=0;
    let changed=false, busy=false, dueTimer, searchTimer, attempt;
    const clock = () => Date.now()+skew;
    const mounted = () => active===session && host.isConnected;
    const locked = () => draft.state==='live'||draft.state==='later';
    const find = id => rows.find(x=>x.id===id);
    const $ = selector => host.querySelector(selector);
    const session = {
      dirty:()=>changed, busy:()=>busy,
      close(){
        clearTimeout(searchTimer);
        clearTimeout(dueTimer);
        document.removeEventListener('visibilitychange', visibility);
        channel?.close();
        host.removeEventListener('click', click);
        $('dialog[open]')?.close();
        host.replaceChildren();
      }
    };
    active=session;
    host.innerHTML=`<section class="ua">
      <p class="ua-error" role="alert"></p>
      <div class="ua-grid">
        <aside aria-label="公告列表">${button('new','＋ 新建公告')}<div class="ua-list"></div></aside>
        <div class="ua-editor">正在读取公告…</div>
      </div>
      <dialog aria-labelledby="up-dialog-title"><div class="ua-head"><h3 id="up-dialog-title">玩家视角</h3>
        ${button('close','关闭预览')}</div><div class="ua-large"></div></dialog>
    </section>`;
    host.addEventListener('click', click);
    document.addEventListener('visibilitychange', visibility);
    if(channel) channel.onmessage=refresh;
    function visibility(){if(!document.hidden) refresh();}
    function notify(text,error=false){
      const tip=$('.ua-result');
      tip.textContent=text;
      tip.classList.toggle('ua-invalid',error);
      if(text)tip.scrollIntoView({block:'nearest'});
    }
    function sidebar(){
      $('.ua-list').innerHTML=rows.map(x=>`<button type="button" class="up-row" data-id="${escape(x.id)}" aria-pressed="${x.id===draft.id}">
        <span class="tag tag-${colors[x.state]}">${states[x.state]}</span>
        ${x.at?`<time>${displayTime(x.at).slice(5,x.state==='later'?16:10)}</time>`:''}
        <strong>${escape(x.title)}</strong>
        ${x.displayUntil||x.urgentUntil?'<small class="ua-list-end">'+((x.displayUntil||x.urgentUntil)<=clock()?'提醒已结束':(x.persist||x.urgentUntil?'常驻至 ':'提醒至 ')+displayTime(x.displayUntil||x.urgentUntil).slice(5))+'</small>':''}</button>`).join('');
    }
    function sync(data){
      rows=data.rows;
      skew=data.now-Date.now();
      $('.ua-error').replaceChildren();
      clearTimeout(dueTimer);
      const next=Math.min(...rows.filter(x=>x.state==='later').map(x=>x.at),
        ...rows.filter(x=>x.state==='live').map(x=>x.displayUntil||x.urgentUntil).filter(t=>t>clock()));
      if(Number.isFinite(next))dueTimer=setTimeout(()=>{
        if(mounted()&&clock()>=next)window.WBUpdates.changed();
        refresh();
      },Math.max(1000,Math.min(2147483647,next-clock()+300)));
    }
    // BUG-173：跨标签/预约到时只更新列表。正在输入的表单保留节点、光标和中文组词。
    async function refresh(){
      if(!mounted()||busy)return;
      const ticket=++reading;
      try{
        const data=await request('updates');
        if(!mounted()||ticket!==reading)return;
        sync(data);
        if(!draft)return edit(rows.find(x=>x.state==='draft')||blank());
        const latest=find(draft.id);
        if(draft.revision && (!latest||latest.revision!==draft.revision||latest.state!==draft.state)){
          if(locked()||(!changed&&!form.contains(document.activeElement)))return edit(latest||blank());
          separate();
        }
        sidebar();
      }catch(err){
        if(!mounted()||ticket!==reading)return;
        if(!draft)$('.ua-editor').textContent='公告列表未加载，请重新读取。';
        track('error');
        $('.ua-error').innerHTML=`${escape(err.message)} ${button('reload','重新读取','btn-sm')}`;
      }
    }
    function separate(){
      Object.assign(draft,{id:crypto.randomUUID(),revision:0,state:'draft',at:0});
      changed=true;
      $('.ua-conflict').textContent='原公告已在其他窗口更改，当前内容已保留。请先另存草稿。';
      $('.ua-heading').textContent='编辑副本';
      $('[data-do=copy]')?.remove();
      for(const item of form.querySelectorAll('[data-do=publish],[data-do=plan],[data-do=schedule],[data-do=delete]'))item.hidden=true;
      $('[data-do=save]').textContent='另存草稿';
    }
    const versions=[...new Set(logs.map(x=>x.version).filter(Boolean))];
    function logRows(version){
      const selected=new Set(draft.refs);
      const visible=new Set(version?[version]:versions.slice(0,3));
      const picks=logs.filter(x=>selected.has(x.id)||(!locked()&&visible.has(x.version)));
      for(const id of selected)if(!picks.some(x=>x.id===id))picks.push({id,title:'历史记录 '+id});
      return picks.map(x=>`<label title="${escape(x.summary)}"><input type="checkbox" name="pick" value="${escape(x.id)}" ${selected.has(x.id)?'checked':''}>
          <small>${escape(x.version)}</small>${escape(x.title)}</label>`).join('')||'未关联版本记录。';
    }
    function logPicker(){
      const filter=versions.length>3&&!locked()?`<label class="ua-log-filter"><select class="uc-select" name="version" aria-label="版本记录范围">
        <option value="">最近三个版本</option>${options(Object.fromEntries(versions.map(v=>[v,v])),'')}</select>
        <small>保留已选记录，最多选 5 条</small></label>`:'';
      return `<details class="up-pick"><summary>合并版本记录　<span id="up-count"></span></summary>
        ${filter}<div class="ua-picks">${logRows()}</div></details>`;
    }
    function artStatus(group){
      const name=artName(draft.art);
      $('.ua-art-status').textContent=group.ids.includes(draft.art)?'已选 '+name:'当前仍为 '+name+'，点选下方图片更换';
    }
    function updateWindow(){
      const editable=!locked(), canPin=draft.level!=='B', schedule=fields.release;
      const pin=fields.persist, end=fields.displayUntil;
      if(!canPin)pin.checked=false;
      $('.ua-persist').hidden=!canPin;
      end.required=pin.checked;
      schedule.setCustomValidity('');
      end.setCustomValidity('');
      const start=beijing(schedule), until=beijing(end);
      if(editable){
        delete draft.urgentUntil;
        if(Number.isSafeInteger(start))draft.displayStart=start;
        else delete draft.displayStart;
        if(Number.isSafeInteger(until)){
          draft.displayUntil=until;
          draft.persist=pin.checked;
        }else{
          delete draft.displayUntil;
          delete draft.persist;
        }
        const planned=!!schedule.value||schedule.validity.badInput;
        const conflict=!!$('.ua-conflict').textContent;
        $('[data-do=publish]').hidden=conflict||planned;
        $('[data-do=plan]').hidden=conflict||planned;
        $('[data-do=schedule]').hidden=conflict||!planned;
        $('[data-do=now]').hidden=!planned;
        $('[data-do=noend]').hidden=!end.value;
      }
      $('.ua-start-tip').textContent=locked()?(draft.state==='later'?'已预约':'已发布'):schedule.value?'预约发布':'留空即为立即发布';
      $('.ua-end-tip').textContent=pin.checked?'常驻必填':end.value?'到时停止提醒':'留空则不设截止';
      $('.ua-window-note').textContent=(draft.level==='B'?'普通公告只标新，读后消失。':pin.checked?'读后仍在首页展示，玩家可以折叠。':'玩家阅读或关闭后，首页不再提醒。')+
        (end.value?'到期后可在「管家更新」回看。':draft.level==='B'?'未设截止时，只提醒最新一期。':'多条同时展示，请分别设结束时间。未设截止只提醒最新一期。');
    }
    function checkDeadline(){
      if(locked())return true;
      const startField=fields.release,endField=fields.displayUntil;
      const start=draft.displayStart, until=draft.displayUntil;
      const error=(field,message)=>{
        field.setCustomValidity(message);field.reportValidity();return false;
      };
      if(startField.validity.badInput || (startField.value&&(!start||start>253402271999999)))
        return error(startField,'请填写有效的开始时间，或清空后立即发布');
      if(start && start<=clock())return error(startField,'请选择未来的北京时间，或改为立即发布');
      if(endField.validity.badInput || (endField.value||fields.persist.checked)&&(!until||until>253402271999999))
        return error(endField,'请填写有效的展示截止时间');
      if(until&&until<=clock())return error(endField,'展示截止时间须晚于当前时间');
      if(until&&start&&until<=start)return error(endField,'展示截止时间须晚于预约发布时间');
      return true;
    }
    function showArt(){
      const group=artwork.find(item=>item.key===fields.artClass.value);
      const list=$('.ua-art-list');
      list.classList.toggle('ua-art-four',group.ids.length===4);
      list.innerHTML=group.ids.map(id=>`<label class="ua-art-option">
        <span class="ua-art-picture">
          <img alt="" src="${artUrl(id)}" width="1056" height="416">
          ${id===group.defaultId?'<small>职业默认</small>':''}
        </span>
        <input type="radio" name="art" value="${id}" ${draft.art===id?'checked':''}>
        <span>${escape(artName(id).split('·').pop())}</span>
      </label>`).join('');
      artStatus(group);
    }
    function edit(row,copy=false){
      clearTimeout(searchTimer);
      ++querying;
      ++recommending;
      changed=copy;
      attempt=null;
      draft={...row,refs:row.refs.slice()};
      const d=draft, readOnly=locked(), live=d.state==='live';
      const selectedGroup=artwork.find(item=>item.ids.includes(d.art))||artwork[0];
      if(validPage(d.page))pages.set(d.target,d.page);
      sidebar();
      $('.ua-editor').innerHTML=`<div class="ua-head">
          <h3 class="ua-heading">${readOnly?states[d.state]+'的公告':d.state==='held'?'编辑已撤回的公告':'编辑公告'}</h3>
          ${d.revision?button('copy','复制为草稿','btn-sm'):''}
        </div>
        <p class="ua-conflict" role="alert"></p>
        ${readOnly?`<p class="ua-lock">北京时间 ${displayTime(d.at)} ${live?'发布，撤回后可编辑。':'发布，取消预约后可编辑。'}</p>`:''}
        <form autocomplete="off" novalidate>
          <fieldset ${readOnly?'disabled':''}>
            ${logPicker()}
            <label for="up-title"><span>公告标题 <small id="up-title-length" aria-hidden="true"></small></span>
              <input class="uc-input" id="up-title" name="title" type="text" enterkeyhint="next" maxlength="40" required placeholder="用一句话说明这次更新能做什么"></label>
            <label for="up-body"><span>玩家说明 <small id="up-body-length" aria-hidden="true"></small></span>
              <textarea class="uc-input" id="up-body" name="body" rows="3" maxlength="180" required placeholder="玩家从哪里进入，能直接体验什么？"></textarea></label>
            <div class="ua-window" role="group" aria-labelledby="ua-window-title">
              <div class="ua-head">
                <strong id="ua-window-title">公告展示时间 <small>北京时间</small></strong>
              </div>
              <div class="ua-head">
                <label class="ua-level">提醒范围<select class="uc-select" name="level">${options(levels,d.level)}</select></label>
                <label class="ua-persist"><input type="checkbox" name="persist" ${d.persist||d.urgentUntil?'checked':''}>读后仍在首页展示</label>
              </div>
              <div class="ua-dates">
                <div>
                  <div class="ua-head"><label for="ua-start">开始时间 <small class="ua-start-tip"></small></label>
                    ${readOnly?'':button('now','改为立即','btn-text btn-sm')}</div>
                  <input class="uc-input" id="ua-start" type="datetime-local" name="release" step="any" value="${localDeadline(readOnly?d.at:d.displayStart)}">
                </div>
                <div>
                  <div class="ua-head"><label for="ua-end">结束时间 <small class="ua-end-tip"></small></label>
                    ${readOnly?'':button('noend','清除','btn-text btn-sm')}</div>
                  <input class="uc-input" id="ua-end" type="datetime-local" name="displayUntil" step="any" value="${localDeadline(d.displayUntil||d.urgentUntil)}">
                </div>
              </div>
              <small class="ua-window-note"></small>
            </div>
            <div class="ua-dest">
              <label for="up-target">跳转页面 <small>玩家点击公告按钮后打开的页面</small></label>
              <div class="ua-rec" role="group" aria-label="日志推荐页面"></div>
              <div class="ua-search" ${readOnly?'hidden':''}>
                <input class="uc-input" type="search" name="query" maxlength="80" placeholder="搜索名称或技能 ID" aria-label="搜索名称或技能 ID">
                <select class="uc-select" id="up-target" name="target"></select>
              </div>
              <div class="ua-path" aria-live="polite"></div>
            </div>
            <label class="ua-class">插画职业<select class="uc-select" name="artClass">${options(artClasses,selectedGroup.key)}</select></label>
            <div class="ua-art">
              <div class="ua-head"><span id="up-art-label">背景插画</span><small class="ua-art-status" role="status"></small></div>
              <div class="ua-art-list" role="radiogroup" aria-labelledby="up-art-label"></div>
            </div>
          </fieldset>
          <div class="ua-head"><h3>玩家视角</h3><div>${button('preview','放大预览','btn-sm')}${button('home','预览首页 ↗','btn-sm')}</div></div>
          <div class="ua-mini"></div>
          <div class="ua-actions">${readOnly?
            live?button('withdraw','撤回公告','btn-danger'):button('cancel','取消预约'):
            (d.revision?button('delete',d.state==='held'?'删除公告':'删除草稿','btn-text btn-text-danger'):'')+
            button('save','保存草稿')+button('plan','预约发布')+button('schedule','确认预约','btn-primary')+button('publish','立即发布','btn-primary')}</div>
          <p class="ua-result" role="status"></p>
        </form>`;
      form=$('.ua-editor form');
      fields=form.elements;
      for(const key of ['title','body']){
        fields[key].value=d[key];
        count(fields[key]);
      }
      form.onsubmit=e=>e.preventDefault();
      form.onkeydown=keyDown;
      form.oninput=input;
      form.onchange=change;
      updateWindow();
      $('.ua-art-list').addEventListener('error',e=>{
        if(e.target.tagName==='IMG')e.target.replaceWith('图片未加载');
      },true);
      showArt();
      choices([]);
      destination();
      recommend(false);
      if(!readOnly)search();
    }
    function count(field){
      const n=field.value.length, max=field.maxLength;
      const counter=$('#'+field.id+'-length');
      counter.textContent=(n>=max?'已达上限 · ':'')+n+' / '+max;
      counter.classList.toggle('ua-full',n>=max);
    }
    function renderPreview(large=false){
      $(large?'.ua-large':'.ua-mini').innerHTML=window.WBUpdates.card({...draft,title:draft.title||'公告标题',
        body:draft.body||'在这里预览玩家看到的内容。'}, {preview:true});
    }
    function destination(){
      const p=draft.page;
      $('.ua-path').innerHTML=validPage(p)?
        `<div><strong>${escape(p.tag)} / ${escape(p.name)}</strong><small>按钮文案　${escape(p.label)}</small>
          <code>${escape(p.href)}</code></div>
          <a class="btn btn-sm" href="${escape(p.href)}" data-do="try" target="_blank" rel="noopener noreferrer">试跳 ↗</a>`:
        `<small>${draft.target?'此页面已不可用，请重新选择。':'未设置跳转页面，暂时只能保存草稿。'}</small>`;
      for(const item of host.querySelectorAll('[data-choice]'))item.setAttribute('aria-pressed',item.dataset.choice===draft.target);
      renderPreview();
    }
    function select(id){
      if(id&&!pages.has(id))return;
      changed=true;
      draft.target=id;
      draft.page=pages.get(id)||null;
      fields.query.value='';
      choices([]);
      destination();
      search();
      if(id)track('select');
    }
    function choices(results,hint=''){
      const selected=draft.target;
      const groups=new Map();
      for(const p of results){
        if(!groups.has(p.tag))groups.set(p.tag,{});
        groups.get(p.tag)[p.id]=label(p);
      }
      const list=Array.from(groups,([tag,set])=>`<optgroup label="${escape(tag)}">${options(set,selected)}</optgroup>`).join('');
      const kept=selected&&!results.some(p=>p.id===selected);
      fields.target.innerHTML=`<option value="">${escape(hint||(selected?'清除跳转页面':'请选择跳转页面'))}</option>`+
        (kept?options({[selected]:draft.page?.name||'原页面不可用'},selected):'')+list;
      if(fields.query.value.trim())fields.target.value='';
    }
    async function search(enter=false){
      clearTimeout(searchTimer);
      const q=fields.query.value.trim();
      const tick=++querying;
      try{
        const {rows:results}=await request('update-targets?q='+encodeURIComponent(q));
        if(!mounted()||tick!==querying||busy)return;
        const hits=results.filter(validPage);
        for(const p of hits)pages.set(p.id,p);
        choices(hits,hits.length?(q?'请选择搜索结果':''):'没有匹配的页面');
        if(q)track('search');
        if(enter){
          if(hits.length===1)select(hits[0].id);
          if(document.activeElement===fields.query)fields.target.focus();
        }
      }catch(err){
        if(!mounted()||tick!==querying)return;
        choices([],'检索失败，请重试');
        notify(err.message,true);
        track('error');
      }
    }
    async function recommend(apply){
      const tick=++recommending;
      const ids=[...new Set(logs.filter(x=>draft.refs.includes(x.id)).flatMap(x=>x.targets||[]))].slice(0,20);
      $('#up-count').textContent=`已选 ${draft.refs.length} 条${draft.refs.length===5?' · 已达上限':''}`;
      for(const box of form.querySelectorAll('[name=pick]'))box.disabled=!box.checked&&draft.refs.length>=5;
      const rec=$('.ua-rec');
      rec.replaceChildren();
      if(locked())return;
      // 多条日志指向不同页面时清空旧推荐，确保发布前由运营明确选择。
      if(apply)select('');
      if(!ids.length)return;
      const missing=ids.filter(id=>!pages.has(id));
      if(missing.length){
        try{
          const result=await request('update-targets?ids='+encodeURIComponent(missing.join(',')));
          if(!mounted()||tick!==recommending||busy)return;
          for(const p of result.rows.filter(validPage))pages.set(p.id,p);
        }catch{
          if(!mounted()||tick!==recommending)return;
          rec.textContent='推荐页面暂时不可用，请搜索后选择。';
          track('error');
          return;
        }
      }
      const hits=ids.filter(id=>pages.has(id));
      if(!hits.length)return;
      rec.innerHTML=`<small>${hits.length>1?'匹配到多个页面，请选择一个':'日志推荐'}</small>`+
        hits.map(id=>`<button type="button" class="btn btn-sm" data-choice="${escape(id)}" aria-pressed="${draft.target===id}">${escape(label(pages.get(id)))}</button>`).join('');
      if(apply&&hits.length===1&&!fields.query.value&&!draft.target)select(hits[0]);
    }
    function keyDown(e){
      if(e.key!=='Enter'||e.isComposing||e.keyCode===229||locked()||busy)return;
      if(e.target===fields.title){e.preventDefault();fields.body.focus();}
      if(e.target===fields.query){e.preventDefault();search(true);}
    }
    function input({target}){
      if(locked()||busy)return;
      if(target===fields.displayUntil||target===fields.release){
        changed=true;
        updateWindow();
        renderPreview();
      }else if(target===fields.query){
        ++querying;
        clearTimeout(searchTimer);
        choices([],'正在检索…');
        searchTimer=setTimeout(search,250);
      }else if(target===fields.title||target===fields.body){
        changed=true;
        draft[target.name]=target.value;
        count(target);
        const heading=target===fields.title;
        const text=$('.ua-mini .wu-copy '+(heading?'h2':'p'));
        if(text)text.textContent=target.value||(heading?'公告标题':'在这里预览玩家看到的内容。');
        else renderPreview();
      }
    }
    function change({target}){
      if(locked()||busy)return;
      if(target===fields.version){
        $('.ua-picks').innerHTML=logRows(fields.version.value);
        recommend(false);
      }else if(target.name==='pick'){
        changed=true;
        draft.refs=Array.from(form.querySelectorAll('[name=pick]:checked'),box=>box.value);
        recommend(true);
      }else if(target===fields.target)select(target.value);
      else if(target===fields.artClass)showArt();
      else if(target.name==='art'&&target.checked){
        const group=artwork.find(item=>item.key===fields.artClass.value);
        const id=Number(target.value);
        if(id===draft.art||!group?.ids.includes(id))return;
        changed=true;
        draft.art=id;
        artStatus(group);
        renderPreview();
        track('art');
      }else if(target===fields.level){
        changed=true;
        draft.level=fields.level.value;
        updateWindow();
        renderPreview();
      }else if(target===fields.persist||target===fields.displayUntil||target===fields.release){
        changed=true;
        updateWindow();
        renderPreview();
        if(target===fields.persist)track(draft.level==='A'?'pin':'persist');
      }
    }
    function ready(requirePage=true){
      const issue=!draft.title.trim()?[fields.title,'请填写公告标题']:!draft.body.trim()?[fields.body,'请填写玩家说明']:
        requirePage&&!validPage(draft.page)?[fields.target,'请先选择一个可用的跳转页面']:null;
      if(!issue&&requirePage&&fields.query.value.trim()){
        fields.query.setCustomValidity('请选择搜索结果，或清空搜索框以沿用当前跳转页面。');
        fields.query.reportValidity();
        fields.query.setCustomValidity('');
        return false;
      }
      if(!issue)return true;
      issue[0].setCustomValidity(issue[1]);
      issue[0].reportValidity();
      issue[0].setCustomValidity('');
      return false;
    }
    async function write(action){
      if(busy)return;
      if(['save','publish','schedule'].includes(action)&&!ready(action!=='save'))return;
      const {id,revision,title,body,art,level,target,refs}=draft;
      const payload={action,id,expectedRevision:revision,title:title.trim(),body:body.trim(),art,level,target,refs};
      if(action==='schedule'){
        payload.at=beijing(fields.release);
        if(!Number.isFinite(payload.at)||payload.at<=clock()){
          notify('请选择未来的北京时间。',true);
          fields.release.focus();
          return;
        }
      }
      if(['save','publish','schedule'].includes(action)){
        if(!checkDeadline())return;
        payload.windowVersion=1;
        if(action==='save'&&draft.displayStart)payload.displayStart=draft.displayStart;
        if(action==='publish'&&draft.displayStart)return;
        if(draft.displayUntil)payload.displayUntil=draft.displayUntil;
        if(draft.persist)payload.persist=true;
      }
      if(action==='withdraw'&&!confirm('撤回后，玩家页将不再展示这条公告。确定撤回？'))return;
      if(action==='delete'&&!confirm('永久删除这条公告和未保存的修改？此操作无法撤销。'))return;
      // 原操作在网络中断后可用同一请求编号重试。
      const signature=JSON.stringify(payload);
      if(attempt?.signature!==signature)attempt={signature,id:crypto.randomUUID()};
      ++reading;
      busy=true;
      form.inert=true;
      $('.ua-grid').setAttribute('aria-busy','true');
      notify('正在保存并核对公告…');
      try{
        const result=await commit({...payload,requestId:attempt.id});
        if(!mounted())return;
        if(['save','publish','schedule'].includes(action)){
          const saved=result.rows.find(row=>row.id===id);
          if(!saved || saved.displayUntil!==payload.displayUntil || !!saved.persist!==!!payload.persist ||
              (action==='save'&&saved.displayStart!==payload.displayStart) ||
              (action==='schedule'&&saved.at!==payload.at))
            throw Error('未能确认公告展示时间，请刷新后核对。');
          if(payload.displayUntil||payload.displayStart||payload.at)track('window');
        }
        sync(result);
        edit(find(id)||blank());
        notify({save:'已保存草稿',publish:'公告已发布',withdraw:'已撤回公告',delete:'已删除公告',
          cancel:'已取消预约，转为草稿',schedule:'已预约于北京时间 '+(payload.at?displayTime(payload.at):'')+' 发布'}[action]);
        channel?.postMessage('changed');
        track(action);
      }catch(err){
        if(!mounted())return;
        notify(err.message||'保存失败，请重试。',true);
        track('error');
        if(err.status===409||err.status===404){
          if(!locked())separate();
          busy=false;
          await refresh();
        }
      }finally{
        busy=false;
        if(mounted()){
          form.inert=false;
          $('.ua-grid').removeAttribute('aria-busy');
        }
      }
    }
    function click(e){
      const hit=e.target.closest('button,a,input,textarea');
      if(!hit||busy)return;
      const {do:cmd,id,choice}=hit.dataset;
      if(cmd==='reload'){refresh();return;}
      if(!draft)return;
      if(!locked()&&[fields.title,fields.body,fields.query].includes(hit)&&document.activeElement!==hit)hit.focus({preventScroll:true});
      if(choice&&!locked()){select(choice);return;}
      if(id||cmd==='new'||cmd==='copy'){
        const copy=cmd==='copy';
        if(id===draft.id||(!copy&&changed&&!confirm('当前内容尚未保存，确定放弃修改？')))return;
        const row=copy?{...draft,id:crypto.randomUUID(),revision:0,state:'draft',at:0}:find(id)||blank();
        edit(row,copy);
        if(!id)fields.title.focus();
        track(id?'open':cmd);
      }else if(cmd==='try')track('try');
      else if(cmd==='home'&&ready()&&checkDeadline()){
        if(window.WBUpdates.preview(draft,clock()))track('preview');
        else{notify('无法打开首页预览，请允许弹出新标签页。',true);track('error');}
      }else if(cmd==='preview'&&checkDeadline()){
        renderPreview(true);
        $('dialog').showModal();
        track('preview');
      }else if(cmd==='close')$('dialog').close();
      else if(cmd==='plan'){
        fields.release.value=localTime(clock()+600000);
        changed=true;updateWindow();renderPreview();fields.release.focus();
        $('.ua-window').scrollIntoView({block:'nearest'});
      }else if(cmd==='now'||cmd==='noend'){
        const field=cmd==='now'?fields.release:fields.displayUntil;
        field.value='';changed=true;updateWindow();field.focus();renderPreview();
      }else if(['save','publish','schedule','withdraw','cancel','delete'].includes(cmd))write(cmd);
    }
    await refresh();
  }
  window.WBUpdatesAdmin={mount,unmount,dirty:()=>!!active?.dirty(),busy:()=>!!active?.busy()};
})();
