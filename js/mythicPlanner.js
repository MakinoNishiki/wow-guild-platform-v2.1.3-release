// REQ-257 · 只在用户打开规划器时查询。成绩仅保留在本次页面，最近查询按浏览器和帐号保存公开角色标识。
(() => {
  'use strict';
  const math = window.WBMythicPlanMath;
  const regionName = {cn:'国服',us:'美服',eu:'欧服',kr:'韩服',tw:'台服',world:'全球'};
  const dateFmt = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const stamp = s => s && Number.isFinite(Date.parse(s)) ? dateFmt.format(new Date(s)) : '暂无时间';
  const num = n => Number.isFinite(n) ? String(Number(n.toFixed(1))) : '—';
  const place = n => n > 0 ? '#' + n.toLocaleString('zh-CN') : '暂无';
  const clock = ms => {
    const sec = Math.floor(ms / 1000);
    return sec > 0 ? Math.floor(sec/60) + ':' + String(sec%60).padStart(2,'0') : '—';
  };
  const $ = id => document.getElementById('mp'+id);
  const el = (tag, value, cls) => {
    const node=document.createElement(tag);
    if (value!=null) node.textContent=value;
    if (cls) node.className=cls;
    return node;
  };
  const out = (title,href) => {
    const a=el('a',title+' ↗');
    if (/^https:\/\/raiderio\.com\//.test(href)) {
      a.href=href;
      a.rel='noopener noreferrer';
      a.target='_blank';
    }
    return a;
  };
  const art = name => window.WBLootExplorer?.dungeonArt?.(name);
  let root, data, profile, manual, loading=false, loadedAt=0, mode='steady', lookup=0, ready=false;
  let publicOnly=false;
  const active = () => !root.hidden && location.hash==='#/rankings/keystone/plan';
  function track(action) {
    try { if (active()) window.WBTrack?.event('keystone_'+action); } catch {}
  }
  async function request(endpoint, body) {
    const response=await fetch('/api/mythic-planner/'+endpoint,{
      credentials:'omit', signal:AbortSignal.timeout(22000),
      ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    });
    const value=await response.json();
    if (!response.ok) throw Object.assign(Error(typeof value.error==='string'?value.error:'暂时无法读取数据，请稍后再试。'),{code:value.code,seasons:value.seasons});
    return value;
  }
  function mount() {
    const levels=Array.from({length:math.MAX_LEVEL-math.MIN_LEVEL+1},(_,i)=>i+math.MIN_LEVEL);
    root.innerHTML=`
      <div class="mp-head"><div><h2>目标分数规划器</h2><select id="mpSeason" aria-label="选择规划赛季" disabled><option value="season-mn-2">读取赛季…</option></select></div>
        <form id="mpProfile" class="mp-profile" novalidate>
          <div class="mp-method" role="group" aria-label="查询方式">
            <button id="mpByUrl" type="button" aria-pressed="true">英雄榜链接</button>
            <button id="mpByName" type="button" aria-pressed="false">按角色名</button>
          </div>
          <input id="mpUrl" aria-label="角色英雄榜链接" aria-describedby="mpHow" placeholder="粘贴官网英雄榜角色页链接" type="url" autocomplete="off" spellcheck="false" maxlength="1024">
          <div id="mpNameFields" hidden>
            <input id="mpCharacter" type="text" aria-label="角色名" aria-describedby="mpRealmHelp" aria-controls="mpDirectory" aria-expanded="false" placeholder="输入角色名" autocomplete="off" maxlength="48" spellcheck="false">
            <div id="mpRealmField">
              <input id="mpRealm" type="text" role="combobox" aria-expanded="false" aria-controls="mpRealms" aria-autocomplete="list" aria-label="国服服务器（选填）" aria-describedby="mpRealmHelp" placeholder="服务器（选填）" autocomplete="off" maxlength="64" spellcheck="false">
              <div id="mpRealmPicker" hidden>
                <div id="mpLetters" role="group" aria-label="按服务器拼音首字母筛选"></div>
                <div id="mpRealms" role="listbox" aria-label="服务器"></div>
                <p id="mpNoRealm" role="status" hidden>没有匹配的服务器，试试服名中的其他字。</p>
              </div>
            </div>
          </div>
          <button id="mpLoad" type="submit">读取角色</button>
          <button id="mpEdit" type="button" class="mp-link">手填成绩</button>
        </form>
      </div>
      <div class="mp-context">
        <span id="mpBoot" role="status" hidden>正在恢复最近查询，暂不保存新记录。</span>
        <details id="mpRecent">
          <summary id="mpRecentSummary"><svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2"/></svg>最近查询<span id="mpRecentCount"></span></summary>
          <div class="mp-history">
            <div class="mp-caption"><strong>最近查询</strong><div id="mpRecentActions">
              <button type="button" class="mp-link" id="mpClearRecent">清空记录</button>
              <span id="mpClearChoice" hidden>确认清空？ <button type="button" class="mp-link" id="mpClearCancel">取消</button> <button type="button" class="mp-link" id="mpClearConfirm">清空</button></span>
            </div></div>
            <p>点击角色，重新读取所选赛季的成绩。</p>
            <div id="mpRecentList"></div><p id="mpRecentEmpty"></p>
            <label><input type="checkbox" id="mpRecentToggle">在本机记住最近 5 个角色</label>
            <p>仅保存在此浏览器，关闭后清空记录。</p>
            <p id="mpRecentWarn" role="status"></p>
          </div>
        </details>
      <p id="mpHow"><a id="mpArmory" target="_blank" rel="noopener noreferrer" href="https://wow.blizzard.cn/worldsoul/armory/">打开国服英雄榜 ↗</a>　在官网登录并选择角色，复制含服务器和角色名的网址。仅查询公开成绩。</p>
      <p id="mpRealmHelp" hidden><span id="mpRealmState" role="status"></span><button type="button" class="mp-link" id="mpRealmRetry" hidden>重试加载</button></p>
      </div>
      <section id="mpDirectory" aria-label="国服角色候选" hidden>
        <div class="mp-caption">
          <h3 id="mpMatchCount" role="status"></h3>
          <select id="mpClassFilter" aria-label="按职业筛选" hidden></select>
          <button id="mpDismiss" type="button" aria-label="收起角色搜索结果">×</button>
        </div>
        <div id="mpPeople"></div>
        <div id="mpPeoplePager" role="group" aria-label="角色搜索分页" hidden>
          <button id="mpPrevPeople" type="button">上一页</button>
          <span id="mpPeoplePage" role="status"></span>
          <button id="mpNextPeople" type="button">下一页</button>
        </div>
        <p id="mpMatchHelp"></p>
        <footer><small id="mpCoverage"></small>
          <button id="mpFillRealm" type="button" class="mp-link">补填服务器</button>
          <a id="mpOfficialSearch" target="_blank" rel="noopener noreferrer">官网查同名（需登录）↗</a>
        </footer>
      </section>
      <div id="mpNotice" role="status"></div>
      <div id="mpBusy" role="status">正在读取本赛季地下城和各区分数线…</div>
      <button id="mpRetry" type="button" hidden>重试读取</button>
      <div id="mpWorkspace" class="mp-grid" hidden>
        <div class="mp-main">
          <div id="mpFlag" role="status" hidden></div><div id="mpActor" hidden></div>
          <form id="mpOptions" novalidate>
            <label>目标分数<input id="mpTarget" type="number" min="0.01" step="0.01" max="9999" value="2500" required inputmode="decimal"></label>
            <label>最高接受层数<select id="mpCap"><option value="">自动</option>${levels.map(n=>'<option value="'+n+'">+'+n+'</option>').join('')}</select></label>
            <label>预计通关速度<select id="mpMargin"><option value="0">刚好限时</option><option value="10">剩余 10% 时间</option><option value="20">剩余 20% 时间</option></select></label>
            <button class="mp-go" type="submit">计算路线</button>
          </form>
          <p id="mpProblem" role="alert" hidden></p>
          <div id="mpPlan">
            <div class="mp-routes" role="group" aria-label="选择冲分路线">
              <button type="button" id="mpSteady" aria-pressed="true"><strong>稳妥冲分</strong><span>优先降低最高层数</span><b></b></button>
              <button type="button" id="mpFast" aria-pressed="false"><strong>效率冲分</strong><span>优先减少通关次数</span><b></b></button>
            </div>
            <div id="mpSummary" role="status" aria-live="polite"></div>
            <div class="mp-table"><table aria-label="八个地下城的当前成绩和冲分建议">
              <thead><tr><th scope="col">顺序</th><th scope="col">地下城</th><th scope="col">当前最佳</th><th scope="col">建议限时</th><th scope="col">目标用时</th><th scope="col">预计得分</th><th scope="col">净提升</th></tr></thead>
              <tbody id="mpRows"></tbody></table></div>
            <div id="mpNote"></div>
          </div>
        </div>
        <aside class="mp-rail">
          <div class="mp-caption"><h3 id="mpHeading">各区分数线预估</h3><button id="mpRefresh" type="button" class="mp-link">刷新</button></div>
          <p class="mp-hint">点击分数设为目标</p>
          <div class="mp-region mp-col"><span>地区排名</span><span>前 1%</span><span>前 0.1%</span></div>
          <div id="mpRegions"></div>
          <p class="mp-explain">按有成绩的角色统计。头衔参考线单独计算，奖励以官方结算为准。</p>
          <p id="mpTime"></p><p id="mpBasisText"></p><p id="mpCheck"></p><p>时间均为北京时间。</p>
          <details id="mpBasis"><summary>分数怎么计算？</summary>
            <p>Raider.IO 的角色分可带小数。这里显示到一位小数，排行榜预估线保留来源精度。输入目标可以直接填整数。</p>
            <p>每本取赛季最佳分。+2 压线得 155 分，每层加 15 分，跨过 +5、+7、+10、+12 时各再多 15 分。</p>
            <p>每剩余 1% 时间加 0.375 分，最多加 15 分。超时记录沿用已有得分。导入时采用来源总分，逐本显示值相加可能有小数差异。</p>
            <p>自动上限比稳妥路线所需的最高层高两层，最多试算至 +30。可自行设低上限。</p>
            <a href="https://www.mythicdrake.com/mythic-plus-score-calculator/" target="_blank" rel="noopener noreferrer">计分参考 ↗</a>
          </details>
        </aside>
      </div>
      <dialog id="mpDialog" aria-labelledby="mpDialogTitle">
        <form id="mpManual" novalidate>
          <div class="mp-caption"><h3 id="mpDialogTitle">手填各本最佳成绩</h3><button type="button" id="mpCancel" aria-label="取消手填">×</button></div>
          <p>没打过的留空。只填层数时按刚好限时估算，可按游戏内成绩改分。</p>
          <div class="mp-entry"><span>地下城</span><span>层数</span><span>最佳分数</span></div>
          <div id="mpFields"></div><p id="mpInvalid" role="alert"></p>
          <div class="mp-caption"><button type="button" id="mpBlank">清空表单</button><button type="submit" class="mp-go">应用成绩</button></div>
        </form>
      </dialog>`;
    $('Options').addEventListener('submit',e=>{ e.preventDefault(); render(true); });
    $('Options').addEventListener('input',()=>render(false));
    $('Options').addEventListener('change',e=>{if (e.target.tagName==='SELECT') render(true);});
    $('Steady').onclick=()=>selectMode('steady');
    $('Fast').onclick=()=>selectMode('fast');
    $('Season').onchange=changeSeason;
    $('Armory').onclick=()=>track('armory');
    $('Profile').onsubmit=loadProfile;
    mountRecent();
    document.addEventListener('visibilitychange',checkAge);
    setInterval(checkAge,30000);
    $('ByUrl').onclick=()=>selectSource(false);
    $('ByName').onclick=()=>selectSource(true);
    $('RealmRetry').onclick=()=>{track('realms_retry');void ensureRealms();};
    for(const id of ['Url','Realm','Character']) $(id).oninput=cancelLookup;
    mountDirectory();
    mountRealmPicker();
    $('Refresh').onclick=$('Retry').onclick=refresh;
    $('Edit').onclick=openManual;
    $('Manual').onsubmit=applyManual;
    $('Cancel').onclick=()=>$('Dialog').close();
    $('Blank').onclick=()=>{for(const e of $('Fields').querySelectorAll('input')) e.value='';$('Invalid').textContent='';};

  }

  function rows() {
    return data.dungeons.map(d=>{
      const previous=(manual || profile?.runs)?.find(r=>r.id===d.id);
      return {level:0,score:0,...previous,...d,targetTimerMs:d.timerMs,timerMs:previous?.timerMs || d.timerMs};
    });
  }
  function openManual() {
    $('Invalid').textContent='';
    $('Fields').replaceChildren(...rows().map(row=>{
      const line=el('div',null,'mp-entry');
      const field=(label,min,max,step,value)=>{
        const input=el('input');
        Object.assign(input,{type:'number',min,max,step,value:value||'',placeholder:'—'});
        input.setAttribute('aria-label',row.name+label);
        return input;
      };
      const level=field('层数',math.MIN_LEVEL,math.MAX_LEVEL,1,row.level);
      const score=field('分数',0,math.score(math.MAX_LEVEL,40,selected),0.1,row.score);
      level.oninput=()=>{
        const value=math.score(level.valueAsNumber,0,selected);
        score.value=Number.isFinite(value)?value:'';
      };
      line.append(el('span',row.name),level,score);
      return line;
    }));
    $('Dialog').showModal();
  }
  function applyManual(e) {
    e.preventDefault();
    const updated=[];
    for (const [i,line] of [...$('Fields').children].entries()) {
      const [level,score]=line.querySelectorAll('input'),d=data.dungeons[i];
      if (!level.validity.valid || !score.validity.valid || Boolean(level.value)!==Boolean(score.value) ||
          score.valueAsNumber>math.score(level.valueAsNumber,40,selected)) {
        $('Invalid').textContent=d.name+'的层数和分数不匹配，请填写实际成绩或清空这行。';
        (!level.value || !level.validity.valid ? level : score).focus();
        return;
      }
      if (level.value) updated.push({id:d.id,level:level.valueAsNumber,score:score.valueAsNumber});
    }
    $('Dialog').close();
    setActor(null,updated.length?updated:null);
    render(true);
  }
  function setActor(p, own) {
    closeSearch();
    ++lookup;
    profile=p;manual=own;
    $('Notice').textContent='';
    $('Load').disabled=false;
    $('Load').textContent='读取角色';
    closeRealmPicker();
    $('Url').value=$('Realm').value=$('Character').value='';
    updateVerb();
    const box=$('Actor');
    box.hidden=!profile && !manual;
    box.replaceChildren();
    if (box.hidden) return;
    if (profile) {
      const ranks=p.ranks || {};
      const slug=p.href?.split('/')[5];
      const mapped=p.region==='cn'&&slug?window.mapArmoryServerName?.(slug):null;
      const official=p.region==='cn' && loadedRealms?.slugs.get(slug);
      const label=out('',p.href);
      label.className='mp-actor-name';
      label.replaceChildren(decorateName(el('strong',p.name),p),el('span',(knownClass(p.cls)?p.cls+' · ':'')+(official || (mapped?.known?mapped.name:p.realm))+' ↗'));
      box.append(label,
        el('span',data.archive?'历史成绩 · '+data.seasonName:'全球 '+place(ranks.world)+'　'+(regionName[p.region]||'地区')+' '+place(ranks.region)+'　本服 '+place(ranks.realm)),
        el('small','Raider.IO · '+stamp(p.updatedAt || p.fetchedAt)+(p.updatedAt?' 更新':' 读取')));
    } else box.append(el('strong','手填成绩'),el('span',manual.length+' / 8 个地下城有记录'));
    const clear=el('button','清除成绩','mp-link');
    clear.onclick=()=>{setActor(null,null);render(false);};
    box.append(clear);
  }
  // 两种方式只改变输入。选服后在本页生成国服标准路径，复用同一查询和缓存。
  let byName=false, readRealms, pendingRealms, loadedRealms;
  const realmKey = s=>s.trim().normalize('NFKC').toLowerCase();
  // 服务器目录按中文名分组，取拼音排序中的下界，避免依赖外部拼音词库或服务器序号。
  const realmLetters='ABCDEFGHJKLMNOPQRSTWXYZ';
  const realmBounds='阿八嚓哒婀发旮哈丌咔垃妈拏噢趴七呥仨他穵夕丫帀';
  function realmInitial(name,pinyin){
    const first=Array.from(name)[0];
    if(/^[a-z]$/i.test(first))return first.toUpperCase();
    if(!/^\p{Script=Han}$/u.test(first))return '#';
    for(let i=realmBounds.length-1;i>=0;i--)
      if(pinyin.compare(first,realmBounds[i])>=0)return realmLetters[i];
    return 'A';
  }

  function closeRealmPicker(){
    $('RealmPicker').hidden=true;
    $('Realm').setAttribute('aria-expanded','false');
    $('Realm').removeAttribute('aria-activedescendant');
  }
  function placeRealmPicker(){
    const panel=$('RealmPicker');
    if(panel.hidden)return;
    const r=$('Realm').getBoundingClientRect();
    const above=r.top-14, below=window.innerHeight-r.bottom-14;
    panel.classList.toggle('mp-above',below<304 && above>below);
    panel.style.maxHeight=Math.min(304,Math.max(above,below))+'px';
    const left=Math.max(10,Math.min(r.right-panel.offsetWidth,document.documentElement.clientWidth-panel.offsetWidth-10));
    panel.style.left=Math.round(left-r.left)+'px';
  }
  function showRealmChoices(letter,query){
    const input=$('Realm'), list=$('Realms'), groups=new Map();
    input.removeAttribute('aria-activedescendant');
    for(const button of $('Letters').children)
      button.setAttribute('aria-pressed',String(button.dataset.mpLetter===letter));
    const current=realmKey(input.value);
    for(const item of loadedRealms.options){
      if(letter && item.letter!==letter)continue;
      if(query && !item.key.includes(query) && !item.slug.includes(query))continue;
      if(!groups.has(item.letter))groups.set(item.letter,[]);
      groups.get(item.letter).push(item);
    }
    const fragment=document.createDocumentFragment();
    for(const [initial,items] of groups){
      const section=el('div',null,'mp-realm-group');
      section.setAttribute('role','group');
      section.setAttribute('aria-label',initial);
      const caption=el('div',null,'mp-realm-label');
      caption.setAttribute('aria-hidden','true');
      caption.append(el('b',initial),el('span',items.length+' 个服务器'));
      section.append(caption);
      for(const {key,name,slug} of items){
        const option=el('div',name);
        option.id='mpRealm-'+slug;
        option.dataset.mpRealm=slug;
        option.setAttribute('role','option');
        option.setAttribute('aria-selected',String(current===key||current===slug));
        section.append(option);
      }
      fragment.append(section);
    }
    list.replaceChildren(fragment);
    $('NoRealm').hidden=groups.size>0;
    list.scrollTop=0;
    placeRealmPicker();
  }
  function openRealmPicker(typing=false){
    const input=$('Realm'), panel=$('RealmPicker');
    if(!byName||!loadedRealms||(!typing&&!panel.hidden))return;
    const letters=new Set(loadedRealms.options.map(r=>r.letter));
    if(panel.hidden){
      closeSearch();
      $('Recent').open=false;
      const buttons=['',...letters].map(letter=>{
        const button=el('button',letter||'全部');
        button.type='button';
        button.tabIndex=-1;
        button.dataset.mpLetter=letter;
        return button;
      });
      $('Letters').replaceChildren(...buttons);
      panel.hidden=false;
      input.setAttribute('aria-expanded','true');
      track('realm_open');
    }
    const value=realmKey(input.value);
    const selected=loadedRealms.names.get(value)||value;
    const exact=loadedRealms.options.find(item=>item.slug===selected);
    const letter=letters.has(value.toUpperCase())?value.toUpperCase():(!typing&&exact?.letter)||'';
    showRealmChoices(letter,letter?'':value);
    if(!typing&&exact){
      input.select();
      $('Realms').querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'});
    }
  }
  function mountRealmPicker(){
    const input=$('Realm'), panel=$('RealmPicker'), list=$('Realms');
    function pick(option){
      input.value=loadedRealms.slugs.get(option.dataset.mpRealm);
      closeRealmPicker();
      cancelLookup();
      track('realm_pick');
      input.focus({preventScroll:true});
    }
    input.addEventListener('click',()=>openRealmPicker());
    input.addEventListener('input',e=>{if(!e.isComposing)openRealmPicker(true)});
    input.addEventListener('compositionend',()=>openRealmPicker(true));
    input.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'&&!panel.hidden){
        e.preventDefault();closeRealmPicker();return;
      }
      const active=panel.hidden?null:list.querySelector('.mp-pointed');
      if(e.key==='Enter'&&active){e.preventDefault();pick(active);return;}
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
      e.preventDefault();
      openRealmPicker();
      if(panel.hidden)return;
      const rows=Array.from(list.querySelectorAll('[role=option]'));
      if(!rows.length)return;
      const delta=e.key==='ArrowDown'?1:-1;
      const next=active?(rows.indexOf(active)+delta+rows.length)%rows.length:delta>0?0:rows.length-1;
      active?.classList.remove('mp-pointed');
      rows[next].classList.add('mp-pointed');
      input.setAttribute('aria-activedescendant',rows[next].id);
      rows[next].scrollIntoView({block:'nearest'});
    });
    panel.addEventListener('mousedown',e=>e.preventDefault());
    panel.addEventListener('click',e=>{
      const button=e.target.closest('[data-mp-letter]');
      if(button){
        showRealmChoices(button.dataset.mpLetter,'');
        track('realm_letter');
        input.focus({preventScroll:true});
        input.select();
      }
      const row=e.target.closest('[data-mp-realm]');
      if(row)pick(row);
    });
    $('RealmField').addEventListener('focusout',e=>{
      if(!$('RealmField').contains(e.relatedTarget))closeRealmPicker();
    });
    document.addEventListener('pointerdown',e=>{
      if(!panel.hidden&&!e.composedPath().includes($('RealmField')))closeRealmPicker();
    });
    window.addEventListener('resize',placeRealmPicker);
    window.addEventListener('scroll',placeRealmPicker,{passive:true});
    window.addEventListener('hashchange',closeRealmPicker);
  }
  async function ensureRealms() {
    if (pendingRealms) return pendingRealms;
    if (loadedRealms && Date.now()-loadedRealms.at<3600000) return loadedRealms;
    $('RealmRetry').hidden=true;
    $('RealmState').textContent='正在读取国服服务器…';
    pendingRealms=(async()=>{
      try {
        const {data:{realms},readAt}=await readRealms();
        const names=new Map(), slugs=new Map(), options=[];
        const pinyin=new Intl.Collator('zh-CN-u-co-pinyin');
        for (const row of realms) {
          if (typeof row?.name!=='string' || !row.name.trim() || typeof row.slug!=='string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.slug)) continue;
          const key=realmKey(row.name);
          if (names.has(key) || slugs.has(row.slug)) throw Error('重复的服务器');
          names.set(key,row.slug);
          slugs.set(row.slug,row.name);
          options.push({name:row.name,slug:row.slug,key,letter:realmInitial(row.name.trim(),pinyin)});
        }
        if (!names.size) throw Error('未读取到服务器');
        options.sort((a,b)=>a.letter.localeCompare(b.letter,'en') || pinyin.compare(a.name,b.name));
        loadedRealms={names,slugs,options,at:readAt||Date.now()};
        $('RealmState').textContent=realmHelp();
        $('Realm').dataset.ready='true';
        if(document.activeElement===$('Realm'))openRealmPicker();
        return loadedRealms;
      } catch {
        loadedRealms=null;
        closeRealmPicker();
        $('Realm').dataset.ready='false';
        $('RealmState').textContent='服务器列表暂时不可用，仍可跨服搜索或粘贴英雄榜链接。';
        $('RealmRetry').hidden=false;
        if (byName) track('realms_error');
        return null;
      }
    })();
    try { return await pendingRealms; }
    finally { pendingRealms=null; }
  }
  // 只保留重新查询所需的公开角色标识。帐号切换时不复用另一帐号的清单。
  const recentKey=()=> 'wb:keystone:recent:v1:'+(window.CloudSync?.getCachedUser?.()?.id || 'guest');
  const recentLimit=5;
  const safeWord=/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’\-]{0,63}$/u;
  const identity=item=>[item.region,item.slug,item.name].join('/').toLowerCase().normalize();
  function cleanRecent(row) {
    if(!row || !['cn','us','eu','tw','kr'].includes(row.region) ||
        typeof row.name!=='string' || !/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(row.name) ||
        typeof row.slug!=='string' || !safeWord.test(row.slug))return null;
    return {region:row.region,slug:row.slug,name:row.name,...(knownClass(row.cls)?{cls:row.cls}:{}),
      realm:typeof row.realm==='string' && safeWord.test(row.realm)?row.realm:row.slug};
  }
  function getRecent() {
    if (publicOnly) return {off:true,items:[]};
    try {
      const raw=JSON.parse(localStorage.getItem(recentKey())||'{}');
      const entries=Array.isArray(raw?.items)?raw.items.map(cleanRecent).filter(Boolean).slice(0,recentLimit):[];
      return {off:raw?.off===true,items:raw?.off===true?[]:entries};
    } catch (err) {
      return {off:false,items:[],blocked:!(err instanceof SyntaxError)};
    }
  }
  let recentRevision=0;
  function saveRecent(state,action) {
    if (publicOnly) return;
    const key=recentKey();
    try {
      const json=state.off||state.items.length?JSON.stringify({off:state.off,items:state.items}):null;
      if(json===null)localStorage.removeItem(key);
      else localStorage.setItem(key,json);
      if(localStorage.getItem(key)!==json)throw Error();
    } catch {
      drawRecent('无法更改本机记录，请检查浏览器存储设置。');
      return;
    }
    if(action)track(action);
    drawRecent();
  }
  function remember(p) {
    let slug;
    try{slug=decodeURIComponent(new URL(p.href).pathname.split('/')[3]);}catch{return;}
    const item=cleanRecent({...p,slug});
    const state=getRecent();
    if(state.blocked||state.off||!item)return;
    state.items=[item,...state.items.filter(x=>identity(x)!==identity(item))].slice(0,recentLimit);
    saveRecent(state);
  }
  function drawRecent(warning='') {
    if (publicOnly || root.hidden) return;
    const key=recentKey(), state=getRecent();
    $('RecentCount').textContent=state.items.length?' ('+state.items.length+')':'';
    $('RecentToggle').checked=!state.off&&!state.blocked;
    $('RecentToggle').disabled=!!state.blocked;
    $('RecentWarn').textContent=warning||(state.blocked?'本浏览器未允许本机存储，仍可正常查角色。':'');
    $('RecentEmpty').hidden=!!state.items.length || !!state.blocked;
    $('RecentEmpty').textContent=state.off?'已关闭本机记录。':'查到角色后，可在这里直接重查。';
    $('RecentActions').hidden=!state.items.length;
    $('ClearRecent').hidden=false;
    $('ClearChoice').hidden=true;
    $('RecentList').replaceChildren(...state.items.map((item,i)=>{
      const line=el('div',null,'mp-recent-item');
      const realm=item.region==='cn'?window.mapArmoryServerName?.(item.slug):null;
      const label=(realm?.known?realm.name:item.realm);
      const open=el('button',null,'mp-recall');
      open.type='button';
      open.append(decorateName(el('strong',item.name),item),el('span',(item.cls?item.cls+' · ':'')+regionName[item.region]+' · '+label));
      open.title='按当前选择的赛季查询 '+item.name+' · '+label;
      open.disabled=!data;
      open.onclick=e=>{
        if (key!==recentKey())return drawRecent();
        if(!data)return;
        $('Recent').open=false;
        $('RecentSummary').focus();
        cancelLookup();
        void loadProfile(e,item);
      };
      const remove=el('button','×','mp-forget');
      remove.type='button';
      remove.setAttribute('aria-label','删除 '+label+' 的 '+item.name+' 查询记录');
      remove.onclick=()=>{
        if(key!==recentKey())return drawRecent();
        ++recentRevision;
        const fresh=getRecent();
        fresh.items=fresh.items.filter(x=>identity(x)!==identity(item));
        saveRecent(fresh,'forget');
        const remaining=$('RecentList').querySelectorAll('.mp-forget');
        (remaining[Math.min(i,remaining.length-1)]||$('RecentToggle')).focus();
      };
      line.append(open,remove);
      return line;
    }));
  }
  function mountRecent() {
    const menu=$('Recent');
    menu.addEventListener('toggle',()=>{if(menu.open)drawRecent();});
    document.addEventListener('click',e=>{if(menu.open&&!e.composedPath().includes(menu))menu.open=false;});
    menu.onkeydown=e=>{if(e.key==='Escape'){menu.open=false;$('RecentSummary').focus();}};
    window.addEventListener('storage',e=>{if(!publicOnly && (!e.key||e.key===recentKey())){++recentRevision;drawRecent();}});
    $('RecentToggle').onchange=e=>{++recentRevision;saveRecent({off:!e.target.checked,items:[]});};
    $('ClearRecent').onclick=()=>{$('ClearRecent').hidden=true;$('ClearChoice').hidden=false;$('ClearCancel').focus();};
    $('ClearCancel').onclick=()=>{drawRecent();$('ClearRecent').focus();};
    $('ClearConfirm').onclick=()=>{++recentRevision;saveRecent({off:false,items:[]},'forget_all');$('RecentToggle').focus();};
    drawRecent();
  }

  function knownClass(cls){
    return Object.hasOwn(window.IconMap?.CLASS_COLORS||{},cls)?cls:null;
  }
  function decorateName(node,row){
    const cls=knownClass(row.cls);
    if(!cls)return node;
    const img=el('img');
    img.width=img.height=25;img.alt='';
    img.onerror=()=>img.remove();
    img.src=window.IconMap.classIcon(cls);
    node.classList.add('mp-class-name');
    node.style.color=window.IconMap.classColor(cls);
    node.prepend(img);
    return node;
  }
  const namePattern=/^\p{L}[\p{L}\p{M}]{0,23}$/u;
  let searchTimer, searchRequest, directory=null, composing=false;
  const directoryEnabled=()=>data?.directoryEnabled!==false;
  const realmHelp=()=>directoryEnabled()?'输入两字自动搜索，单字按回车。补填服务器可精查。':'请输入完整角色名并选择国服服务器。';
  function updateVerb(){
    if(!$('Load').disabled)$('Load').textContent=byName&&directoryEnabled()&&!$('Realm').value.trim()?'搜索角色':'读取角色';
  }
  function closeSearch(){
    clearTimeout(searchTimer);
    searchRequest?.abort();searchRequest=null;
    $('Directory').hidden=true;
    $('Character').setAttribute('aria-expanded','false');
    $('Directory').removeAttribute('aria-busy');
    $('ClassFilter').disabled=false;
    directory=null;
  }
  function paintPeople(chosen){
    const list=$('People');
    list.replaceChildren();
    list.scrollTop=0;
    for (const row of chosen) {
      const button=el('button',null,'mp-pick');
      button.type='button';button.dataset.mpPick=row.slug;
      const name=decorateName(el('strong',row.name),row);
      const source=row.source==='recent'?'最近查询':'公开榜单';
      const arrow=el('span','→','mp-arrow');
      arrow.setAttribute('aria-hidden','true');
      button.append(name,el('span',row.cls||'职业未知','mp-job'),el('span',row.realm,'mp-server'),
        el('small',source,'mp-source'),arrow);
      button.onclick=e=>{
        if(!data||searchRequest||$('Load').disabled)return;
        track('pick');
        // Keep the chosen identity in the fields until a successful read.
        $('Character').value=row.name;$('Realm').value=row.realm;
        $('Character').focus({preventScroll:true});
        void loadProfile(e,row,true);
      };
      list.append(button);
    }
  }
  function mergePeople(word,rows,includeRecent){
    const found=new Map(),q=realmKey(word);
    // 只有公开结果完整时才合并本机记录，避免与其他页重复。本机数据不进入请求。
    const local=includeRecent?getRecent().items.filter(x=>x.region==='cn').map(x=>({...x,source:'recent'})):[];
    for(const r of [...rows,...local]){
      if(!r||typeof r.name!=='string'||!namePattern.test(r.name)||!realmKey(r.name).includes(q)||
        typeof r.slug!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(r.slug))continue;
      const id=r.slug+'/'+realmKey(r.name);
      if(found.has(id))continue;
      const realm=loadedRealms?.slugs.get(r.slug)||r.realm||r.slug;
      found.set(id,{...r,region:'cn',realm,cls:knownClass(r.cls)});
    }
    const rank=r=>realmKey(r.name)===q?0:realmKey(r.name).startsWith(q)?1:2;
    return [...found.values()].sort((a,b)=>rank(a)-rank(b));
  }
  function describeDirectory(result){
    const box=$('Coverage');
    if(!result){box.textContent='仅匹配本机最近查询。';return;}
    const {players,servers,seasonName,boardsDone,boardsTotal,complete,pagesDone,pagesTotal,asOf,retryAt}=result;
    const info=[];
    if(seasonName)info.push(seasonName);
    if(Number.isInteger(boardsDone)&&boardsTotal>0)info.push(boardsDone===boardsTotal?boardsTotal+' 个副本':'已收录 '+boardsDone+'/'+boardsTotal+' 个副本');
    if(Number.isInteger(players)&&Number.isInteger(servers))info.push(players.toLocaleString('zh-CN')+' 个角色来自 '+servers+' 个服');
    if(asOf>0&&Number.isFinite(new Date(asOf).getTime()))info.push(dateFmt.format(asOf)+' 更新（北京时间）');
    if(complete===false)info.push(Number.isInteger(pagesDone)&&pagesTotal>0?
      '本轮已更新 '+pagesDone+'/'+pagesTotal+' 页':'部分榜单待更新');
    const retry=retryAt>Date.now()&&Number.isFinite(new Date(retryAt).getTime())?
      '更新暂停，预计 '+dateFmt.format(retryAt)+' 自动重试，仍可搜索。':'';
    const link=el('a','Raider.IO 国服榜 ↗');
    link.href='https://raider.io/';
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.onclick=()=>track('search_source');
    box.replaceChildren(link,info.length?' · '+info.join(' · '):'',
      el('span',retry+'每个副本最多收录前 2,020 支队伍。未上榜也可补填服务器精查。'));
  }
  function paintResults(word,result,cls,offset){
    const rows=(result?.rows||[]).filter(r=>r?.source==='board');
    const paged=Array.isArray(result?.classes)&&Number.isSafeInteger(result.limit)&&result.limit>0;
    const limit=paged?result.limit:30;
    const total=paged?result.total:rows.length;
    const mixed=mergePeople(word,rows,total<=limit);
    const classes=paged?result.classes:mixed.map(r=>r.cls);
    const jobs=[...new Set([...classes,cls].filter(knownClass))];
    const chosen=mixed.filter(r=>!cls||r.cls===cls);
    const recent=chosen.filter(r=>r.source==='recent').length;
    const count=paged?total:chosen.length-recent;
    directory={word,cls,offset,limit,total:count,result,paged};
    const filter=$('ClassFilter');
    filter.replaceChildren(new Option('全部职业',''),...jobs.map(job=>new Option(job,job)));
    filter.value=cls;
    filter.hidden=!cls&&jobs.length<2;
    $('MatchCount').textContent=recent?(count?'榜单 '+count+' · ':'')+'本机最近 '+recent:
      count?'找到 '+count.toLocaleString('zh-CN')+' 个角色':result?'暂未匹配':'未能读取角色列表';
    $('MatchHelp').hidden=!!count;
    $('MatchHelp').textContent=!result?'搜索暂不可用，可补填服务器或粘贴英雄榜链接。':
      '已收录的榜单中暂无匹配，可补填服务器和完整角色名精查。';
    describeDirectory(result);
    $('PeoplePager').hidden=count<=limit;
    $('PeoplePage').textContent=(1+Math.floor(offset/limit))+' / '+Math.ceil(count/limit)+' 页';
    $('PrevPeople').disabled=offset===0;
    $('NextPeople').disabled=offset+limit>=count;
    paintPeople(chosen);
  }
  async function findPeople(word,cls='',offset=0,action='search'){
    if(!directoryEnabled()||!byName||!active()||!data||composing||!word||$('Realm').value.trim())return;
    const fresh=action==='search';
    if(fresh)closeSearch();
    else{
      if(!directory||searchRequest)return;
      if(action==='search_filter')track('search_filter');
      else if(action==='search_page')track('search_page');
      if(!directory.paged)return paintResults(word,directory.result,cls,0);
    }
    const controller=new AbortController();
    searchRequest=controller;
    const account=publicOnly?null:recentKey();
    $('Directory').hidden=false;
    $('Directory').setAttribute('aria-busy','true');
    $('ClassFilter').disabled=true;
    $('Character').setAttribute('aria-expanded','true');
    const previousTitle=$('MatchCount').textContent;
    $('MatchCount').textContent='正在查找…';
    $('MatchHelp').hidden=true;
    if(fresh){
      $('People').replaceChildren();
      $('ClassFilter').hidden=$('PeoplePager').hidden=true;
      $('Coverage').textContent='';
      $('OfficialSearch').href='https://wow.blizzard.cn/worldsoul/armory/#/searchnew?q='+encodeURIComponent(word);
    }
    let result;
    const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch('/api/mythic-planner/search',{
        method:'POST',credentials:'omit',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({name:word,...(cls?{cls}:{}),...(offset?{offset}:{})})
      });
      if(response.ok){
        const payload=await response.json();
        if(Array.isArray(payload.rows)&&(!('offset' in payload)||payload.offset===offset)&&
           (!payload.classes||Array.isArray(payload.classes)&&Number.isSafeInteger(payload.total)&&payload.total>=offset))result=payload;
      }
    }catch{}finally{clearTimeout(timeout)}
    if(controller!==searchRequest)return;
    if(!active()||(account!==null && account!==recentKey())){closeSearch();return}
    searchRequest=null;
    $('Directory').removeAttribute('aria-busy');
    $('ClassFilter').disabled=false;
    if(!result)track('search_error');
    if(!fresh&&!result){
      $('ClassFilter').value=directory.cls;
      $('MatchCount').textContent=previousTitle;
      $('MatchHelp').textContent='暂时无法更新，已保留上一组结果，请重试。';
      $('MatchHelp').hidden=false;
      return;
    }
    paintResults(word,result,cls,offset);
    if(fresh&&result){
      track('search');
      if(!directory.total)track('search_empty');
    }
  }
  function mountDirectory(){
    const input=$('Character');
    function changed(){
      cancelLookup();
      const word=input.value.trim().normalize();
      if(!directoryEnabled()||!byName||composing||document.activeElement===$('Realm')||$('Realm').value.trim()||Array.from(word).length<2||!namePattern.test(word))return;
      searchTimer=setTimeout(()=>void findPeople(word),450);
    }
    input.addEventListener('compositionstart',()=>{composing=true;cancelLookup()});
    input.addEventListener('compositionend',()=>{composing=false;changed()});
    input.oninput=e=>{if(!e.isComposing)changed()};
    $('Realm').oninput=changed;
    $('ClassFilter').onchange=()=>{
      if(directory&&$('ClassFilter').value!==directory.cls)
        void findPeople(directory.word,$('ClassFilter').value,0,'search_filter');
    };
    function turn(delta){
      if(!directory||searchRequest)return;
      const {word,cls,offset,limit,total}=directory;
      const next=offset+delta*limit;
      if(next>=0&&next<total)void findPeople(word,cls,next,'search_page');
    }
    $('PrevPeople').onclick=()=>turn(-1);
    $('NextPeople').onclick=()=>turn(1);
    $('OfficialSearch').onclick=()=>track('armory_search');
    $('Dismiss').onclick=()=>{closeSearch();input.focus()};
    $('FillRealm').onclick=()=>{closeSearch();$('Realm').focus();openRealmPicker()};
    root.addEventListener('keydown',e=>{
      if($('Directory').hidden||e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();closeSearch();input.focus();return;}
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      const buttons=Array.from($('People').querySelectorAll('button'));
      if(!buttons.length||!(e.target===input||buttons.includes(e.target)))return;
      e.preventDefault();
      const current=buttons.indexOf(e.target);
      if(current===0&&e.key==='ArrowUp'){input.focus();return;}
      const i=e.key==='ArrowDown'?current+1:current===-1?buttons.length-1:current-1;
      buttons[Math.min(buttons.length-1,i)].focus({preventScroll:true});
      buttons[Math.min(buttons.length-1,i)].scrollIntoView({block:'nearest'});
    });
    document.addEventListener('click',e=>{
      const path=e.composedPath();
      if(!path.includes($('Profile'))&&!path.includes($('Directory')))closeSearch();
    });
    window.addEventListener('hashchange',()=>{if(!active()){cancelLookup()}});
  }

  function cancelLookup() {
    closeSearch();
    ++lookup;
    $('Load').disabled=!data;
    $('Load').textContent='读取角色';
    updateVerb();
    $('Notice').textContent='';
  }
  function selectSource(next) {
    if (byName===next) return;
    closeRealmPicker();
    byName=next;
    cancelLookup();
    $('ByName').setAttribute('aria-pressed',String(byName));
    $('ByUrl').setAttribute('aria-pressed',String(!byName));
    $('Url').hidden=$('How').hidden=byName;
    $('NameFields').hidden=$('RealmHelp').hidden=!byName;
    if (byName) {
      track('by_name');
      void ensureRealms();
    } else track('by_url');
    $(byName?'Character':'Url').focus();
  }
  function invalidField(field,message) {
    cancelLookup();
    $('Notice').textContent=message;
    $(field).focus();
    track('error');
  }
  async function loadProfile(e,recent=null,picked=false) {
    e.preventDefault();
    if (!data || $('Load').disabled || composing) return;
    closeRealmPicker();
    closeSearch();
    // A search begun before identity restoration must never be attached to an account later.
    const token=++lookup, account=publicOnly?null:recentKey(), revision=recentRevision;
    let url=$('Url').value.trim(), serverName;
    if(recent) {
      const parts=encodeURIComponent(recent.slug)+'/'+encodeURIComponent(recent.name);
      url=recent.region==='cn'?'https://wow.blizzard.cn/worldsoul/armory/#/'+parts:
          'https://worldofwarcraft.blizzard.com/character/'+recent.region+'/'+parts;
      if(!picked)track('recent');
    } else if (byName) {
      const realm=realmKey($('Realm').value), name=$('Character').value.trim().normalize();

      if (!/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(name))
        return invalidField('Character','请仅填写游戏内角色名，不需要服务器后缀或战网昵称。');
      if (!realm)return directoryEnabled()?findPeople(name):invalidField('Realm','请填写国服服务器。');
      $('Load').disabled=true;
      $('Load').textContent='读取中…';
      const options=await ensureRealms();
      if (token!==lookup) return;
      if (!options) { cancelLookup();return; }
      const slug=options.names.get(realm) || (options.slugs.has(realm) && realm);
      if (!slug) return invalidField('Realm','未找到这个国服服务器，请从列表选择完整服名。');
      serverName=options.slugs.get(slug);
      url='https://wow.blizzard.cn/worldsoul/armory/#/'+slug+'/'+encodeURIComponent(name);
    } else if (/^[^\s/#]+#\d+$/.test(url)) {
      return invalidField('Url','战网昵称无法直接查角色。请切换到服务器＋角色名，或复制官网英雄榜角色页链接。');
    } else if (!url) {
      return invalidField('Url','请先粘贴英雄榜角色链接，也可以直接填目标分数。');
    }
    $('Load').disabled=true;
    $('Load').textContent='读取中…';
    $('Notice').textContent='正在从 Raider.IO 读取公开成绩…';
    try {
      track('submit');
      const p=await request('profile',{url,season:selected});
      if (token!==lookup) return;
      // 同名异服、转服或改名后，不能把另一角色的成绩冠到当前候选名下。
      if (picked && (p.region!=='cn' || realmKey(p.name)!==realmKey(recent.name) ||
          !p.href?.startsWith('https://raiderio.com/characters/cn/'+recent.slug+'/') ||
          (knownClass(p.cls) && knownClass(recent.cls) && p.cls!==recent.cls))) {
        throw Error('角色与榜单记录不一致，请核对服务器和角色名。');
      }
      if (p.season!==data.season || !Array.isArray(p.runs) || !Number.isFinite(p.score)
          || p.runs.some(r=>!data.dungeons.some(d=>d.id===r.id))) throw Error('角色成绩与当前赛季不符。');
      const sample=math.plan({season:selected,target:1,current:p.score,rows:data.dungeons.map(d=>({id:d.id,level:0,score:0,...p.runs.find(r=>r.id===d.id)}))});
      if (sample.status==='invalid') throw Error(sample.error);
      data.audit=p.audit||data.audit;
      if (serverName) { p.realm=serverName;track('name_success'); }
      if(recent?.region==='cn')p.realm=recent.realm;
      if(!p.cls&&knownClass(recent?.cls))p.cls=recent.cls;
      checks();setActor(p,null);
      if (account!==null && account===recentKey() && revision===recentRevision && active()) remember(p);
      track('profile');
      render(true);
    } catch (err) {
      if (token!==lookup) return;
      track('request_error');
      if (err.code==='SCORING_CHANGED' || err.code==='SEASON_CHANGED') {
        ++generation; loading=false; stopIfUnsafe(err);track('unavailable');return;
      }
      $('Load').disabled=false;
      $('Load').textContent='读取角色';
      updateVerb();
      $('Notice').textContent=(err.name==='Error'?err.message:'暂时读不到成绩。')+' 已保留原方案，可重试或手填成绩。';
      track('error');
    }
  }
  function selectMode(value) {
    if (mode===value) return;
    mode=value;
    render(true);
  }
  function rowNode(row,margin) {
    const tr=el('tr');
    const todo=row.nextLevel>0;
    tr.classList.toggle('mp-keep',!todo);
    const title=el('td'), picture=art(row.name);
    if (picture) {
      const img=el('img');
      img.alt='';img.width=64;img.height=28;img.fetchPriority='low';img.src=picture;img.onerror=()=>img.remove();title.append(img);
    }
    title.append(el('strong',row.name));
    const best=el('td',row.level?'+'+row.level+' · '+num(row.score):'—');
    if (row.inTime===false) best.append(el('small',' 超时','mp-warn'));
    if (row.durationMs>0) best.title='用时 '+clock(row.durationMs);
    const next=el('td',todo?'+'+row.nextLevel:row.level?'保留':'暂缓','mp-next');
    const badges=el('td');
    badges.append(el('span',todo?row.priority:'—',todo?'mp-order':''));
    const timer=row.targetTimerMs%1000===999 ? row.targetTimerMs-999 : row.targetTimerMs;
    tr.append(badges,title,best,next,el('td',todo?clock(timer*(1-margin/100)):'—'),
      el('td',todo||row.level?num(row.nextScore):'—'),el('td',todo?'+'+num(row.gain):'—','mp-gain'));
    return tr;
  }
  function render(count) {
    if (!data) return;
    if (!data.archive && Date.parse(data.validUntil)<=Date.now()) { checkAge();return; }
    const target=$('Target').valueAsNumber;
    const invalid=!$('Target').checkValidity();
    const options={season:data.season,target,rows:rows(),current:profile?.score,margin:Number($('Margin').value),cap:Number($('Cap').value)||null};
    const steady=math.plan({...options,mode:'steady'}),fast=math.plan({...options,mode:'fast'});
    const chosen=mode==='steady'?steady:fast;
    const error=invalid?'目标分数应在 0.01 至 9999 之间，最多两位小数。':chosen.error;
    $('Plan').hidden=!!error;
    $('Problem').hidden=!error;
    $('Problem').textContent=error||'';
    $('Target').setAttribute('aria-invalid',String(!!invalid));
    if (error) return;
    const met=chosen.status==='met', limited=chosen.status==='unreachable';
    for (const [id,plan] of [['Steady',steady],['Fast',fast]]) {
      const button=$(id);
      button.setAttribute('aria-pressed',String(plan===chosen));
      button.querySelector('b').textContent=met?'已达标':limited?'上限不足':plan.runs+' 趟 · 最高 +'+plan.maxLevel;
    }
    const stat=(label,value,cls)=>{
      const node=el('span',label);
      node.append(el('b',value,cls));return node;
    };
    $('Summary').replaceChildren(stat('当前',num(chosen.current)),stat('还差',String(Number(chosen.gap.toFixed(2)))),
      stat('预计总分',num(chosen.total),'mp-next'),stat(limited?'仍差':met?'超出目标':'预计增加',
      limited?String(Number((-chosen.surplus).toFixed(2))):met?String(Number(chosen.surplus.toFixed(2))):'+'+num(chosen.gain),limited?'mp-warn':'mp-gain'));
    const ordered=chosen.rows.slice().sort((a,b)=>(a.priority||9)-(b.priority||9));
    $('Rows').replaceChildren(...ordered.map(row=>rowNode(row,chosen.margin)));
    const same=steady.rows.every((r,i)=>fast.rows[i].nextLevel===r.nextLevel);
    const note=met?'已达到目标，无需重打。':limited?(chosen.requiredCap
      ?'当前上限无法达标。按所选用时，至少需要允许 +'+chosen.requiredCap+'。'
      :'已超出试算范围，最高按 +'+chosen.cap+' 计算。'):
      same?'两条路线在当前条件下相同。':mode==='steady'?'优先压低最高层数，再减少趟数。':'优先少打几趟，再降低所需层数。';
    $('Note').className=limited?'mp-warn':'';
    $('Note').textContent=note+(met?'':(!options.cap?' 自动上限 +'+chosen.cap+'。':'')+' 每本只计最佳分，按预计净提升排序。');
    if (count) {
      if (!profile && !met && !limited) track('manual');
      if (met) track('met');
      else if (limited) track('limit');
      else if (mode==='steady') track('steady');
      else track('fast');
    }
  }
  function regions() {
    let fetched=0;
    $('Regions').replaceChildren(...data.regions.map(r=>{
      const name=regionName[r.region] || r.region;
      const row=el('div',null,'mp-region');
      row.dataset.region=r.region;
      const link=out(name,r.ranksHref);
      link.setAttribute('aria-label','查看'+name+'角色排名');
      const scoreButton=(score,rank,label,pct)=>{
        const valid=Number.isFinite(score)&&score>0;
        const button=el('button',valid?score.toFixed(2):'—',pct?'mp-percentile':'mp-cut');
        button.type='button';
        if(pct) button.dataset.pct=pct;
        button.disabled=!valid;
        const count=rank?'，前 '+rank.toLocaleString('zh-CN')+' 名':'';
        button.title=valid?'使用'+name+label+' '+score.toFixed(2)+' 分'+count:name+label+'暂无数据';
        button.setAttribute('aria-label',button.title);
        button.onclick=()=>{
          $('Target').value=String(score);
          render(true);
          track('target');
          if (pct) track(pct);
          $('Target').focus({preventScroll:true});
          if (window.innerWidth<=1070) $('Options').scrollIntoView({block:'center'});
        };
        return button;
      };
      row.append(link,scoreButton(r.one?.score,r.one?.rank,'前 1%','one'),
        scoreButton(r.tenth?.score,r.tenth?.rank,'前 0.1%','tenth'));
      const info=el('small',null,r.stale?'mp-warn':'');
      if(r.updatedAt) info.append(out((r.stale?'缓存 · ':'')+(data.archive?r.snapshotDate+' 快照':stamp(r.updatedAt)),r.href));
      else info.append('来源暂不可用');
      const extra=el('span',r.region==='world'?'无全球头衔':'头衔 ');
      extra.append(scoreButton(r.cutoff,r.cutoffRank,'头衔参考线'));
      if(r.region==='world')extra.lastChild.hidden=true;
      info.append(extra);
      row.append(info);
      fetched=Math.max(fetched,Date.parse(r.fetchedAt)||0);
      return row;
    }));
    $('Time').replaceChildren(out('Raider.IO','https://raiderio.com/'),el('span',fetched?' · 本站 '+stamp(new Date(fetched))+' 读取':' · 暂无最新数据'));
  }
  const saved = new Map(), viewedLines = new Set();
  let selected=math.SEASON, generation=0;
  function setSeasons(list) {
    if (!Array.isArray(list)) return;
    const choices=list.filter(item=>Object.hasOwn(math.rules,item.id));
    if (!choices.some(s=>s.id===selected)) return;
    $('Season').replaceChildren(...choices.map(s=>new Option(s.name+(s.archive?' · 历史':' · 当前'),s.id)));
    $('Season').value=selected;
    $('Season').disabled=choices.length<2;
  }
  function changeSeason() {
    const next=$('Season').value;
    if (next===selected) return;
    if (data) saved.set(selected,{target:$('Target').value,cap:$('Cap').value,margin:$('Margin').value,mode,profile,manual});
    selected=next; ++generation; loading=false;
    resetPanel();
    $('Notice').textContent='';
    const old=saved.get(selected);
    $('Target').value=old?.target??'2500';
    $('Cap').value=old?.cap??'';
    $('Margin').value=old?.margin??'0';
    mode=old?.mode??'steady';
    track('season');
    void refresh();
  }
  function resetPanel() {
    data=null;loadedAt=0;setActor(null,null);
    $('Workspace').hidden=true;
    $('Edit').disabled=$('Load').disabled=true;
    $('Dialog').close();
  }
  function stopIfUnsafe(err) {
    if (err.code!=='SEASON_CHANGED' && err.code!=='SCORING_CHANGED') return false;
    setSeasons(err.seasons);
    saved.delete(selected);
    resetPanel();
    $('Busy').textContent=err.message;
    $('Retry').hidden=false;
    return true;
  }
  function checks() {
    const test=data.audit;
    const lines=[];
    if (data.archive) {
      lines.push('历史复盘按全季最佳成绩试算。分数线取季末快照，个人历史排名暂缺。');
    } else {
      lines.push('地区预估线每 10 分钟按需刷新，角色成绩缓存 5 分钟。');
    }
    lines.push(data.poolCheckedAt?'副本与时限核对 '+stamp(data.poolCheckedAt):'正在使用已核对的本地副本表。');
    if (test?.comparedAt) lines.push('限时分抽查 '+stamp(test.comparedAt));
    $('Check').textContent=lines.join('　');
    const flag=$('Flag');
    flag.replaceChildren();
    if (test?.conflicts) flag.append('有副本得分与试算不符，正在等待复核。');
    flag.hidden=!flag.childNodes.length;
  }
  async function refresh() {
    if (loading) return;
    const id=++generation;
    loading=true;
    $('Refresh').disabled=true;
    $('Refresh').textContent='读取中…';
    $('Retry').hidden=true;
    if (!data) $('Edit').disabled=$('Load').disabled=true;
    $('Busy').textContent=data?'':'正在读取赛季地下城和各区分数线…';
    try {
      const next=await request('overview'+(selected===math.SEASON?'':'?season='+encodeURIComponent(selected)));
      if (id!==generation) return;
      setSeasons(next.seasons);
      if (next.season!==selected || next.revision!==math.rules[selected]?.revision ||
          next.dungeons?.length!==8 || !Array.isArray(next.regions) || !next.archive && !(Date.parse(next.validUntil)>Date.now())) {
        throw Object.assign(Error('赛季或计分版本已变化，请刷新后重试。'),{code:'SEASON_CHANGED'});
      }
      const old=data?null:saved.get(selected);
      data=next;loadedAt=Date.now();
      if(!directoryEnabled())closeSearch();
      $('Realm').placeholder=directoryEnabled()?'服务器（选填）':'国服服务器';
      $('Realm').setAttribute('aria-label',directoryEnabled()?'国服服务器（选填）':'国服服务器');
      if(loadedRealms)$('RealmState').textContent=realmHelp();
      $('Busy').textContent=data.stale?'部分来源未更新，已标记缓存或缺失数据。':'';
      $('Workspace').hidden=false;
      $('Edit').disabled=false;
      if (old) setActor(old.profile,old.manual);
      if ($('Load').textContent!=='读取中…') { $('Load').disabled=false;updateVerb(); }
      $('Heading').textContent=next.archive?'各区历史分数线':'各区分数线预估';
      $('BasisText').textContent=next.archive?'S1 样本较少，按历史限时成绩复算，仅作参考。':'S2 限时试算，依据公开成绩核对。';
      regions();checks();render(false);drawRecent();
      if (active() && !viewedLines.has(selected) && data.regions.some(r=>r.cutoff>0||r.one?.score>0||r.tenth?.score>0)) {
        viewedLines.add(selected);track('cutoffs');
      }
    } catch (err) {
      if (id!==generation) return;
      if (!stopIfUnsafe(err)) {
        $('Busy').textContent=(err.name==='Error'?err.message:'赛季数据暂时不可用。')+(data?' 保留上次读取的方案。':'');
        $('Retry').hidden=false;
      }
      track('unavailable');
    } finally {
      if (id===generation) {
        loading=false;$('Refresh').disabled=false;$('Refresh').textContent='刷新';
      }
    }
  }
  function checkAge() {
    if (!active()) return;
    if (data && !data.archive && Date.parse(data.validUntil)<=Date.now()) {
      resetPanel();
      $('Busy').textContent='旧赛季已结束，等待新赛季规则核对。';
      $('Retry').hidden=true;
    }
    if (!document.hidden && Date.now()-loadedAt>=600000 && $('Retry').hidden) void refresh();
  }
  function show(node,loadRealms,{early=false}={}) {
    readRealms=loadRealms;
    root=node;
    if (!math) {node.textContent='计算组件未加载，请刷新页面。';return;}
    // Reuse the same controls and in-flight request when the full router takes over.
    const continuing=publicOnly && !node.hidden;
    publicOnly=early;
    if (!ready) {mount();ready=true;}
    $('Recent').open=false;
    $('Recent').hidden=early;
    $('Boot').hidden=!early;
    drawRecent();
    // switchPage 同步返回后 WBTrack 才会切换到排行榜。
    if (!continuing) queueMicrotask(()=>track('open'));
    if (!data || Date.now()-loadedAt>=600000) void refresh();
    checkAge();
  }
  function leaveEarly() {
    if (!publicOnly) return;
    root.hidden=true;
    publicOnly=false;
  }
  window.WBMythicPlanner={show,leaveEarly};
})();
