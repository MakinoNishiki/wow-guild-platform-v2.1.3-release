// REQ-257 · 只在用户打开规划器时查询。输入和角色成绩仅保留在本次页面内。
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
            <button id="mpByName" type="button" aria-pressed="false">服务器＋角色名</button>
          </div>
          <input id="mpUrl" aria-label="角色英雄榜链接" aria-describedby="mpHow" placeholder="粘贴官网英雄榜角色页链接" type="url" autocomplete="off" spellcheck="false" maxlength="1024">
          <div id="mpNameFields" hidden>
            <input id="mpRealm" type="text" list="mpRealms" aria-label="国服服务器" aria-describedby="mpRealmHelp" placeholder="国服服务器" autocomplete="off" maxlength="64" spellcheck="false">
            <datalist id="mpRealms"></datalist>
            <input id="mpCharacter" type="text" aria-label="角色名" aria-describedby="mpRealmHelp" placeholder="角色名" autocomplete="off" maxlength="48" spellcheck="false">
          </div>
          <button id="mpLoad" type="submit">读取角色</button>
          <button id="mpEdit" type="button" class="mp-link">手填成绩</button>
        </form>
      </div>
      <p id="mpHow"><a id="mpArmory" target="_blank" rel="noopener noreferrer" href="https://wow.blizzard.cn/worldsoul/armory/">打开国服英雄榜 ↗</a>　在官网登录并选择角色，复制含服务器和角色名的网址。仅查询公开成绩。</p>
      <p id="mpRealmHelp" hidden><span id="mpRealmState" role="status"></span><button type="button" class="mp-link" id="mpRealmRetry" hidden>重试加载</button></p>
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
          <div class="mp-caption"><h3 id="mpHeading">各区头衔预估线</h3><button id="mpRefresh" type="button" class="mp-link">刷新</button></div>
          <p>前 0.1% · 点击分数设为目标</p>
          <div class="mp-region mp-col"><span>地区排名</span><span>预估入围</span><span>预估分数</span></div>
          <div id="mpRegions"></div>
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
    document.addEventListener('visibilitychange',checkAge);
    setInterval(checkAge,30000);
    $('ByUrl').onclick=()=>selectSource(false);
    $('ByName').onclick=()=>selectSource(true);
    $('RealmRetry').onclick=()=>{track('realms_retry');void ensureRealms();};
    for(const id of ['Url','Realm','Character']) $(id).oninput=cancelLookup;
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
    ++lookup;
    profile=p;manual=own;
    $('Notice').textContent='';
    $('Load').disabled=false;
    $('Load').textContent='读取角色';
    $('Url').value=$('Realm').value=$('Character').value='';
    const box=$('Actor');
    box.hidden=!profile && !manual;
    box.replaceChildren();
    if (box.hidden) return;
    if (profile) {
      const ranks=p.ranks || {};
      const slug=p.href?.split('/')[5];
      const mapped=p.region==='cn'&&slug?window.mapArmoryServerName?.(slug):null;
      const official=p.region==='cn' && loadedRealms?.slugs.get(slug);
      box.append(out(p.name+' · '+(official || (mapped?.known?mapped.name:p.realm)),p.href),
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
  async function ensureRealms() {
    if (pendingRealms) return pendingRealms;
    if (loadedRealms && Date.now()-loadedRealms.at<3600000) return loadedRealms;
    $('RealmRetry').hidden=true;
    $('RealmState').textContent='正在读取国服服务器…';
    pendingRealms=(async()=>{
      try {
        const {data:{realms},readAt}=await readRealms();
        const names=new Map(), slugs=new Map(), options=[];
        for (const row of realms) {
          if (typeof row?.name!=='string' || !row.name.trim() || typeof row.slug!=='string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.slug)) continue;
          const key=realmKey(row.name);
          if (names.has(key) || slugs.has(row.slug)) throw Error('重复的服务器');
          names.set(key,row.slug);
          slugs.set(row.slug,row.name);
          options.push(new Option(row.name,row.name));
        }
        if (!names.size) throw Error('未读取到服务器');
        $('Realms').replaceChildren(...options);
        $('RealmState').textContent='输入或选择国服服务器，再填角色名。只查询公开成绩。';
        return loadedRealms={names,slugs,at:readAt||Date.now()};
      } catch {
        loadedRealms=null;
        $('Realms').replaceChildren();
        $('RealmState').textContent='服务器列表暂时不可用，可用英雄榜链接或手填成绩。';
        $('RealmRetry').hidden=false;
        if (byName) track('realms_error');
        return null;
      }
    })();
    try { return await pendingRealms; }
    finally { pendingRealms=null; }
  }
  function cancelLookup() {
    ++lookup;
    $('Load').disabled=!data;
    $('Load').textContent='读取角色';
    $('Notice').textContent='';
  }
  function selectSource(next) {
    if (byName===next) return;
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
    $(byName?'Realm':'Url').focus();
  }
  function invalidField(field,message) {
    cancelLookup();
    $('Notice').textContent=message;
    $(field).focus();
    track('error');
  }
  async function loadProfile(e) {
    e.preventDefault();
    if (!data || $('Load').disabled) return;
    const token=++lookup;
    let url=$('Url').value.trim(), serverName;
    if (byName) {
      const realm=realmKey($('Realm').value), name=$('Character').value.trim().normalize();
      if (!realm) return invalidField('Realm','请先输入或选择服务器。');
      if (!/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(name))
        return invalidField('Character','请仅填写游戏内角色名，不需要服务器后缀或战网昵称。');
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
      const p=await request('profile',{url,season:selected});
      if (token!==lookup) return;
      if (p.season!==data.season || !Array.isArray(p.runs) || !Number.isFinite(p.score)
          || p.runs.some(r=>!data.dungeons.some(d=>d.id===r.id))) throw Error('角色成绩与当前赛季不符。');
      const sample=math.plan({season:selected,target:1,current:p.score,rows:data.dungeons.map(d=>({id:d.id,level:0,score:0,...p.runs.find(r=>r.id===d.id)}))});
      if (sample.status==='invalid') throw Error(sample.error);
      data.audit=p.audit||data.audit;
      if (serverName) { p.realm=serverName;track('name_success'); }
      checks();setActor(p,null);
      track('profile');
      render(true);
    } catch (err) {
      if (token!==lookup) return;
      if (err.code==='SCORING_CHANGED' || err.code==='SEASON_CHANGED') {
        ++generation; loading=false; stopIfUnsafe(err);track('unavailable');return;
      }
      $('Load').disabled=false;
      $('Load').textContent='读取角色';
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
      img.alt='';img.src=picture;img.onerror=()=>img.remove();title.append(img);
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
      const link=out(name,r.ranksHref);
      link.setAttribute('aria-label','查看'+name+'角色排名');
      const rank=el('span',r.cutoffRank?'前 '+r.cutoffRank.toLocaleString('zh-CN'):'—');
      const choose=el('button',r.cutoff>0?String(r.cutoff):'暂无','mp-cut');
      choose.type='button';choose.disabled=!(r.cutoff>0);
      choose.setAttribute('aria-label',choose.disabled?name+'暂无预估线':'使用'+name+'预估线 '+r.cutoff+' 分');
      choose.onclick=()=>{
        $('Target').value=r.cutoff;
        render(true);
        track('target');
        $('Target').focus({preventScroll:true});
        if (window.innerWidth<970) $('Options').scrollIntoView({block:'center'});
      };
      const info=el('small',null,r.stale?'mp-warn':'');
      if (r.region==='world') info.textContent='全球汇总暂无预估线';
      else if (r.updatedAt) {
        info.append(out((r.stale?'缓存 · ':'')+(data.archive?r.snapshotDate+' 快照':stamp(r.updatedAt)+' 更新'),r.href));
      } else info.textContent='来源暂未返回数据';
      fetched=Math.max(fetched,Date.parse(r.fetchedAt)||0);
      row.append(link,rank,choose,info);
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
      $('Busy').textContent=data.stale?'部分来源未更新，已标记缓存或缺失数据。':'';
      $('Workspace').hidden=false;
      $('Edit').disabled=false;
      if (old) setActor(old.profile,old.manual);
      if ($('Load').textContent==='读取角色') $('Load').disabled=false;
      $('Heading').textContent=next.archive?'各区历史分数线':'各区头衔预估线';
      $('BasisText').textContent=next.archive?'S1 样本较少，按历史限时成绩复算，仅作参考。':'S2 限时试算，依据公开成绩核对，奖励以官方结算为准。';
      regions();checks();render(false);
      if (active() && !viewedLines.has(selected) && data.regions.some(r=>r.cutoff>0)) {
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
  function show(node,loadRealms) {
    readRealms=loadRealms;
    root=node;
    if (!math) {node.textContent='计算组件未加载，请刷新页面。';return;}
    if (!ready) {mount();ready=true;}
    // switchPage 同步返回后 WBTrack 才会切换到排行榜。
    queueMicrotask(()=>track('open'));
    if (!data || Date.now()-loadedAt>=600000) void refresh();
    checkAge();
  }
  window.WBMythicPlanner={show};
})();
