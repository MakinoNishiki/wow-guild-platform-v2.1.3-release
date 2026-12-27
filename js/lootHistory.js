// REQ-238. Only request season data when the library actually opens.
(() => {
  'use strict';
  let data, rules, loading;
  function load(){
    if(!loading) loading=fetch('/hist/archive.json',{signal:AbortSignal.timeout(15000)})
      .then(r=>{if(!r.ok) throw Error('archive');return r.json();})
      .then(body=>{
        if(body?.schema!==1 || !body.rules || body.sets?.length!==117 || body.bonuses?.length!==272 ||
           Object.keys(body.origin || {}).length!==80)throw Error('archive');
        data=body;
        rules=data.rules;
      }).catch(()=>{loading=null;throw Error('赛季资料加载失败，请刷新重试');});
    return loading;
  }
  const short = {mid:'至暗之夜',tww:'地心之战',df:'巨龙时代'};
  const difficulty = {lfr:'随机',normal:'普通',heroic:'英雄',mythic:'史诗'};
  const order = ['头部','肩部','胸部','手部','腿部'];
  const names = {TANK:'坦克',HEALER:'治疗',DAMAGE:'输出',DPS:'输出'};
  const identity = key => key.replace(/\d+$/, '');
  const title = key => short[identity(key)] + ' S' + key.slice(-1);
  const code = s => /^S[12]$/.test(s.name) ? 'mid'+s.name.slice(1) : s.id;
  const pressed = b => ' aria-pressed="'+Boolean(b)+'"';
  const raidPaths = {lfr:'老兵',normal:'勇士',heroic:'英雄',mythic:'神话'};
  function create({state,host,link,track,esc,stats,redraw}) {
    const q = id => host.querySelector('#dpx-'+id);
    const key = () => code(state.seasons.find(s=>s.id===state.seasonId));
    const art = new Map(data.instances.map(x=>[x.name,x]));
    const currentSets = new Map(data.sets.map(s=>[s.season+':'+s.classId,s]));
    const unlocks = new Map();
    for (const t of data.tokens) {
      const token=t.season+':'+t.id;
      const set=currentSets.get(t.season+':'+t.classId);
      if(!unlocks.has(token))unlocks.set(token,new Map());
      unlocks.get(token).set(set.classKey,set.pieces.find(p=>p.slot===t.slot));
    }
    // 并入内存副本，不改写云端赛季、旧版缓存及角色数据。
    function prepare() {
      if (state.seasons.some(s=>s.id==='df1')) return;
      // Live effects stay editable in the database. Only show archive evidence
      // while the same version of the reviewed text is still in use.
      for(const t of state.tierSets){
        const src=data.origin[t.id];
        if(src && t.bonus_2===src.text[0] && t.bonus_4===src.text[1]){
          const {text,...metadata}=src;
          Object.assign(t,metadata);
        }
      }
      const first=state.seasons.find(s=>s.name==='S1').id;
      for(const t of data.tokens.filter(x=>x.season==='mid1')){
        if(state.loot.some(x=>x.season_id===first && Number(x.official_item_id)===t.id)) continue;
        const peer=state.loot.find(x=>x.season_id===first && x.instance_name===t.raid && x.boss_name===t.boss);
        if(!peer)continue;
        state.loot.push({id:'mid1-'+t.id,historical:true,source:'raid',_src:'raid',season_id:first,
          official_item_id:t.id,item_name:t.name,slot:'套装兑换物',instance_id:peer.instance_id,instance_name:t.raid,
          boss_name:t.boss,boss_id:peer.boss_id,historyIcon:'/hist/icons/'+t.icon+'.png',difficulties:[]});
      }
      for (const [season, info] of Object.entries(rules)) {
        if (season==='mid1') continue;
        state.seasons.push({id:season,name:info.title,is_current:false});
        for (const [index,zone] of data.instances.entries()) {
          if (!zone.seasonKeys.includes(season)) continue;
          const id = season+'-'+zone.key, raid = zone.type==='raid';
          (raid ? state.raids : state.dungeons).push({id,sort_order:index,season_id:season});
          for (const boss of zone.bosses) {
            const bid = id+'-'+boss.id;
            state.bosses.push({id:bid,boss_order:boss.order});
            for (const item of boss.items) {
              if (!item.seasonKeys.includes(season)) continue;
              const attr=data.attributes[item.id];
              (raid ? state.loot : state.dungeonLoot).push({
                id:bid+'-'+item.id, historical:true, source:zone.type, _src:zone.type, season_id:season,
                item_name:item.name, official_item_id:item.id, slot:item.slot, item_type:item.category,
                instance_id:id, instance_name:zone.name, boss_id:bid, boss_name:boss.name,
                primary_stats:attr?.primary.filter(k=>k!=='耐力')||[], secondary_stats:attr?.secondary||[],
                historyIcon:'/hist/icons/'+item.icon+'.png', difficulties:item.difficulties
              });
            }
          }
        }
      }
    }
    prepare();
    const initial = state.seasons.find(s=>code(s)===link.get('era'));
    if (initial) state.seasonId = initial.id;
    const requested=state.specs.find(s=>String(data.specArt[s.id])===link.get('spec'));
    let clsKey = state.classes.find(c=>c.id===requested?.class_id)?.name_en || 'warrior';
    let specId = requested?.id || '', previous = '', selection;
    function label(select) {
      const groups = Object.entries(short).map(([era,name])=>{
        const group=document.createElement('optgroup');
        group.label=name;
        for (const s of state.seasons.filter(s=>identity(code(s))===era).sort((a,b)=>code(b).localeCompare(code(a)))) {
          const k=code(s);
          group.append(new Option(title(k)+(s.is_current?' · 当前':' · '+rules[k].patch),s.id));
        }
        return group;
      });
      select.replaceChildren(...groups);
      select.value=state.seasonId;
    }
    function trackSeason() {
      switch(identity(key())){
        case 'df': track('df'); break;
        case 'tww': track('tww'); break;
        case 'mid': track('mid'); break;
      }
    }
    function select(id,caption,items,value){
      return '<label>'+caption+'<select aria-label="'+caption+'" data-history="'+id+'">'+
        items.map(([k,v])=>'<option value="'+esc(String(k))+'"'+(String(value)===String(k)?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
    }
    // Only the selected season is fetched. Re-entering a season shares its in-flight request.
    const tables = new Map(), pending = new Set(), failed = new Set();
    const pieceLevels = new Map();
    function requestTable(k) {
      if (tables.has(k) || pending.has(k) || failed.has(k)) return;
      pending.add(k);
      fetch('/hist/values/'+k+'.json',{signal:AbortSignal.timeout(10000)})
        .then(r=>{if(!r.ok)throw Error('archive'); return r.json();})
        .then(payload=>{
          if (payload.season!==k || !payload.items || typeof payload.items!=='object') throw Error('season');
          tables.set(k,payload.items);
        })
        .catch(()=>failed.add(k))
        .finally(()=>{
          pending.delete(k);
          if(key()===k && host.isConnected) redraw(k);
        });
    }
    function status(k) {
      if (failed.has(k)) return '<button type="button" data-retry-history>未能读取属性，重新加载</button>';
      return tables.has(k) ? '' : '<span role="status">正在读取当季属性…</span>';
    }
    host.addEventListener('click',e=>{
      if(!e.defaultPrevented && e.target.closest('a.hx-token'))track('set_origin');
      if(!e.defaultPrevented && e.target.closest('a.hx-target'))track('set_return');
      if (!e.target.closest('[data-retry-history]') || !failed.delete(key())) return;
      track('stat_retry');
      requestTable(key());
      redraw();
    });
    function referenceLevel(source) {
      const info=rules[key()];
      if(source==='raid')return parseInt(info.raidLevels[selection.difficulty],10);
      return info.keystones.find(t=>t.level===selection.level)[selection.reward];
    }
    function levelPicker(k,v){
      return select('ilvl','属性对照装等',data.levels[k].map(n=>[n,n]),v);
    }
    function note(k) {
      return '按 '+data.versions[k]+' 客户端属性预算换算，仅供同装等比较。可选装等不代表单件实际掉落或可升级范围。';
    }
    function ensureSelection(source){
      const id=key()+'/'+source;
      if(previous===id)return;
      const info=rules[key()];
      selection=info && {level:info.keystones.at(-1).level,early:false,track:info.tracks.find(t=>t.name==='英雄')?.name||info.tracks[0].name,
        difficulty:'heroic',reward:'drop'};
      previous=id;
    }
    function apply(rows,source,inSets) {
      const k=key();
      // Current season retains its original journal and upgrade model.
      requestTable(k);
      ensureSelection(source);
      if(inSets || !rules[k])return;
      const table=tables.get(k);
      for(const row of rows){
        const t=table?.[row.id];
        row.archiveEffects=t?.effects||[];
        if(row.slot==='套装兑换物' || row.tiers)continue;
        const level=row.source===source && selection.ilvl || referenceLevel(row.source);
        const line=t?.values[level];
        // Never project today's rolled stats or rating split back onto a historical season.
        row.primary=Object.entries(line?.primary || {});
        row.secondary=Object.entries(line?.secondary || {}).sort((a,b)=>b[1]-a[1]);
        row.stamina=line?.stamina;
        row.sockets=line?.sockets??row.sockets;
        row.ilvl=line ? level : null;
        row.tierLabel='同档估算';
        if(line && t.values[referenceLevel(row.source)] && row.source===source){
          row.reference={...t.values[referenceLevel(row.source)],ilvl:referenceLevel(row.source)};
          row.comparisonLabel='对比本档参考';
        }
        row.raw.primary_stats=row.primary.map(pair=>pair[0]);
        row.raw.secondary_stats=row.secondary.map(pair=>pair[0]);
      }
    }
    function heading(row) {
      if (!rules[key()]) return '';
      if (row.slot==='套装兑换物') return '套装兑换物';
      return tables.get(key())?.[row.id]?.reason==='no_base' ? ([182305,250104].includes(row.id)?'外观物品':'无常驻主副属性') :
        pending.has(key()) ? '读取中…' : '暂无该档属性';
    }
    function provenance(row) {
      const k=key();
      if (!rules[k] || row.tiers) return '';
      if (row.slot==='套装兑换物')return '装备属性请在套装一览中按职业查看。';
      const t=tables.get(k)?.[row.id];
      if(!t)return pending.has(k)?'正在读取当季属性…':'当季数值暂不可用。';
      return (t.sourceId?'当季对应物品 ID '+t.sourceId+'。':'')+
        (t.reason==='no_base'?'该物品没有常驻主属性、耐力或四项副属性。':note(k))+
        '不计附魔、宝石、随机属性和触发效果。'+
        (t.omitted?.filter(id=>id!==62||!t.values[row.ilvl]?.extra?.吸血).map(id=>({62:'另有吸血属性。',64:'该物品永不磨损。',24:'另有两项随机属性。'}[id]||'')).join('')||'');
    }
    function trackView(source) {
      const k=key(), info=rules[k], el=q('history');
      el.hidden=!info;
      if(!info) return;
      const raid=source==='raid', s=selection;
      const tiers=s.early ? info.earlyTracks : info.tracks;
      const keystone=info.keystones.find(v=>v.level===s.level);
      const trackName=raid ? s.track : keystone[s.reward+'Track'];
      const rank=raid ? null : keystone[s.reward+'Rank'];
      const start=raid ? info.raidLevels[s.difficulty] : keystone[s.reward];
      const path=raid && k==='df1' ? null : tiers.find(t=>t.name===trackName);
      const maximum=path?.levels.at(-1);
      const controls=raid ? select('difficulty','团本难度',Object.entries(difficulty),s.difficulty) :
        select('level','钥石层数',info.keystones.map((v,i,a)=>[v.level,'+'+v.level+(i===a.length-1?' 及以上':'')]),s.level)+
        select('reward','奖励来源',[['drop','通关结算'],['vault','宏伟宝库']],s.reward);
      const stage=info.earlyTracks ? select('early','升级阶段',[['0','后期'],['1','赛季初']],Number(s.early)) : '';
      const trackPicker=raid && k!=='df1' ? select('track','对照轨道',
        [...(s.early && k==='df2' && s.difficulty==='mythic'?[['','未开放']]:[]),...tiers.map(t=>[t.name,t.name])],s.track) : '';
      const before=el.querySelector('[open]');
      const upper=path ? '<span class="hx-cap">'+esc(path.name)+(rank?' '+rank+'/'+path.levels.length:'')+
        ' · 满级 <b>'+maximum+'</b>'+(rank && maximum>start?' (+'+(maximum-start)+')':'')+'</span>' :
        '<span class="hx-cap">'+(s.early&&k==='df2'?'当时未开放神话升级':raid?'团本无勇气升级':'已超升级上限')+'</span>';
      el.innerHTML='<div class="hx-controls">'+controls+stage+trackPicker+
        '<div class="hx-value" aria-live="polite">'+(raid?'团本区间':'起始装等')+' <b>'+start+'</b>'+upper+'</div></div>'+
        (path?'<ol class="hx-path" aria-label="逐级装等">'+path.levels.map((v,i)=>'<li'+(rank===i+1?' aria-current="step"':'')+
          '><small>'+(i+1)+'/'+path.levels.length+'</small>'+v+
          (path.ratings?.[i]?'<small>评分 '+path.ratings[i]+'</small>':'')+'</li>').join('')+'</ol>':'')+
        '<div class="hx-controls hx-comparison">'+levelPicker(k,s.ilvl || referenceLevel(source))+
        '<small>'+ (status(k) || esc(note(k)))+'</small></div>'+
        '<div class="hx-caption">'+esc(s.early?'赛季初 · 提高上限前':info.phase)+' · '+
        (raid?'区间按难度统计，轨道可单独对照，不推断单件起始档。':'普通装备奖励参考，特殊物品另计。')+'</div>'+
        '<details'+(before?' open':'')+'><summary>当季机制与资料来源</summary><p>'+esc(info.rule)+' '+esc(info.note)+'</p>'+
        info.sources.map(v=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(v.url)+'">'+esc(v.title)+' ↗</a>').join('')+'</details>';
      el.onchange=e=>{
        const action=e.target.dataset.history, v=e.target.value;
        if(!action || (action==='early' ? Number(s.early)===Number(v) : String(s[action])===v)) return;
        if(action==='ilvl'){
          if(+v===(s.ilvl || referenceLevel(source)))return;
          s.ilvl=Number(v);track('stat_level');
        }else if(action==='early'){
          s.early=v==='1';
          const list=s.early?info.earlyTracks:info.tracks;
          if(!list.some(t=>t.name===s.track))s.track=s.early?'':raidPaths[s.difficulty];
          track('stage');
        }else if(action==='track'){s.track=v;track('track');}
        else if(action==='difficulty'){
          s.difficulty=v;
          s.track=tiers.some(t=>t.name===raidPaths[v])?raidPaths[v]:'';
          track('history_difficulty');
        }
        else if(action==='reward'){s.reward=v;track('history_reward');}
        else if(action==='level'){s.level=Number(v);track('history_level');}
        if(['difficulty','reward','level'].includes(action))s.ilvl=null;
        redraw();
        el.querySelector('[data-history="'+action+'"]').focus({preventScroll:true});
      };
    }
    // Keep only meaningful context when moving between the two permanent library entries.
    function context(inSets){
      const era=key(), spec=data.specArt[specId];
      const url=new URL(location.href);
      if(!/^\/library\/(loot|sets)\/$/.test(url.pathname))return;
      if(url.searchParams.get('era')!==era && (url.searchParams.has('era')||!url.searchParams.has('item'))){
        for(const k of ['raid','item','target','season','piece','spec'])url.searchParams.delete(k);
      }
      if(!url.searchParams.has('item'))url.searchParams.delete('raid');
      if(era!=='mid2'||url.searchParams.has('era'))url.searchParams.set('era',era);
      if(inSets && spec){
        url.searchParams.set('spec',spec);
        if(!data.sets.find(x=>x.season===era && x.classKey===clsKey)?.pieces.some(p=>String(p.id)===url.searchParams.get('piece')))
          url.searchParams.delete('piece');
      }
      if(url.href!==location.href)history.replaceState(history.state,'',url);
      for(const a of document.querySelectorAll('[data-library-link="collection"]')){
        a.href='/library/collection/?era='+era;
      }
      for(const a of document.querySelectorAll('[data-library-link="loot"],[data-library-link="sets"]')){
        a.href='/library/'+a.dataset.libraryLink+'/?era='+era+(spec?'&spec='+spec:'');
      }
    }
    function sync(source,inSets) {
      if(!inSets)context(false);
      if (!q('history')) {
        q('instances').insertAdjacentHTML('beforebegin','<section id="dpx-history" aria-label="历史赛季升级参考"></section>');
      }
      const old=identity(key())!=='mid';
      const input=q('curse');
      (input.closest('label') || input).hidden=old;
      ensureSelection(source);
      if(!inSets)trackView(source);
      else q('history').hidden=true;
    }
    function enrich(rows) {
      for(const r of rows){
        r.season=title(key());
        const list=unlocks.get(key()+':'+r.id);
        if(!list)continue;
        r.unlock=[...list.entries()].map(([classKey,p])=>({
          classKey, className:state.classes.find(c=>c.name_en===classKey).name_zh,
          name:p.name, id:p.id, secondary:data.attributes[p.id]?.secondary, thumb:'/hist/pieces/'+p.icon+'.png'
        }));
        r.key+=' '+r.unlock.map(x=>[x.name,x.className,x.id].join(' ')).join(' ');
        r.allowed=state.classes.filter(c=>list.has(c.name_en)).map(c=>c.id);
      }
    }
    function appearance(a,catalog,row){
      const era=key();
      const item=catalog.items.find(x=>x.id===row.id && x.locations?.some(p=>
        p.season===era && p.raid===row.instance && p.boss===row.boss));
      if(!item)return false;
      // The current journal and the historical upgrade picker use different difficulty sources.
      const wanted=row.source==='raid'?(rules[era]?difficulty[selection?.difficulty]:row.difficulty):'基础';
      const variant=item.variants.find(v=>v.difficulty===wanted) ||
        (item.variants.length===1 && item.variants[0].difficulty==='基础' ? item.variants[0] : null);
      if(!variant?.glb && !variant?.tryOn)return false;
      if(!Number.isSafeInteger(variant?.source)||variant.source<1)return false;
      a.href='/library/collection/?era='+era+'&raid='+encodeURIComponent(row.instance)+'#/item/'+row.id+'/'+variant.source;
      a.textContent='查看'+variant.difficulty+'外观 ↗';
      a.setAttribute('aria-label','在新标签页查看'+variant.difficulty+'外观');
      a.hidden=false;
      a.onclick=()=>track('appearance');
      return true;
    }
    function pieceLink(x){
      const c=state.classes.find(v=>v.name_en===x.classKey);
      const match=state.specs.find(s=>s.id===specId && s.class_id===c?.id)||state.specs.find(s=>s.class_id===c?.id);
      if(!match || !data.specArt[match.id])return '';
      return '<a class="hx-target" href="/library/sets/?era='+key()+'&amp;spec='+data.specArt[match.id]+'&amp;piece='+x.id+'">'+esc(x.name)+' →</a>';
    }
    function extra(line) {
      if(!line)return '';
      const a=[];
      if(line.armor)a.push(['护甲',line.armor]);
      const w=line.weapon;
      if(w)a.push(['武器伤害',w.min+'–'+w.max],['攻击速度',w.speed+' 秒'],['每秒伤害',w.dps]);
      for(const pair of Object.entries(line.extra||{}))a.push(pair);
      return a.length?'<div class="hx-extra">'+a.map(([k,v])=>'<span>'+esc(k)+' <b>'+esc(String(v))+'</b></span>').join('')+'</div>':'';
    }
    function evidenceFor(k){
      const archive=(k.startsWith('mid')?state.tierSets:data.bonuses).find(t=>t.season===k);
      const match=/^https:\/\/raw\.githubusercontent\.com\/simulationcraft\/simc\/([a-f0-9]{40})\//.exec(archive?.bonusSource||'');
      if(!match || archive.bonusBuild!==data.versions[k])return '';
      return '<details class="hx-evidence"><summary>装备数据依据 · '+esc(archive.bonusBuild)+'</summary>'+
        '<p>面板按该版本的装等与属性表换算。效果摘要按当季法术整理，随装等或角色变化的触发量不作固定值。未标插槽表示未确认，不等于零孔。</p>'+
        '<a href="https://github.com/simulationcraft/simc/tree/'+match[1]+'/engine/dbc/generated" target="_blank" rel="noreferrer noopener">查看 SimulationCraft 版本数据 ↗</a></details>';
    }
    function detail(row,view) {
      const record=tables.get(key())?.[row.id];
      const level=view?.to||row.ilvl;
      let value=extra(record?.values[level]);
      if(record && !rules[key()] && value)value+=evidenceFor(key());
      if(!rules[key()] && !record && row.slot!=='套装兑换物')value='<div class="hx-extra">'+status(key())+'</div>';
      if(record?.effects?.length){
        const native=Boolean(row.effect);
        const lines=record.effects.map(x=>'<div><b>'+esc(x.type+' · '+x.name)+'</b> <small>法术 ID '+x.id+'</small>'+
          (x.text?'<p class="hx-mechanic">'+esc(x.text)+'</p>':'')+'</div>').join('');
        value+=native?'<details class="hx-evidence"><summary>效果法术与机制</summary>'+lines+'</details>':
          '<div class="hx-effects">'+lines+'</div>';
      }
      if(record && rules[key()])value+=evidenceFor(key());
      if(!rules[key()])return '<div data-current-extra data-level="'+(Number(level)||0)+'">'+value+'</div>';
      if(!row.raw.historical)return value;
      const diffs={1:'普通',2:'英雄',8:'史诗钥石',23:'史诗',24:'时光漫游'};
      const versions=row.raw.difficulties.map(d=>diffs[d]).filter(Boolean);
      return value+'<div class="hx-detail"><b>'+esc(title(key()))+' · '+esc(rules[key()].patch)+'</b><p>'+
        (versions.length?'现行手册标注 '+versions.join('、')+'。':'')+
        (row.source==='dungeon'?'副本入选当季轮换，不代表每件物品都能从钥石宝箱开出。':'具体难度与特殊掉落请以同期记录为准。')+'</p></div>';
    }
    function badge(src, size, kind) {
      return src ? '<img class="hx-'+kind+'" src="/'+esc(src)+'" alt="" width="'+size+'" height="'+size+'">' : '';
    }
    function renderSets(container){
      const icons=window.IconMap;
      const previousScroll=container.querySelector('.hx-classes')?.scrollLeft || 0;
      const c=state.classes.find(c=>c.name_en===clsKey);
      const set=data.sets.find(s=>s.season===key()&&s.classKey===clsKey);
      const k=key(), table=tables.get(k);
      const previousOpen=new Set([...container.querySelectorAll('.hx-piece[open]')].map(item=>item.dataset.id));
      const effects=k.startsWith('mid') ? state.tierSets.filter(t=>t.season_id===state.seasonId && t.class_id===c.id)
        : data.bonuses.filter(t=>t.season===k && t.class_id===c.id);
      const specs=state.specs.filter(s=>s.class_id===c.id && effects.some(e=>e.spec_id===s.id)).sort((a,b)=>a.spec_key-b.spec_key);
      if(!specs.some(s=>s.id===specId))specId=specs[0]?.id;
      const effect=effects.find(e=>e.spec_id===specId);
      context(true);
      const classList=state.classes.map(v=>'<button type="button" data-class="'+esc(v.name_en)+'"'+pressed(v===c)+'>'+
        badge(icons?.classIcon(v.name_zh)||v.icon,28,'class-icon')+esc(v.name_zh)+'</button>').join('');
      const switches=specs.map(v=>{
        const role=names[v.role]||'';
        return '<button type="button" data-spec="'+esc(v.id)+'"'+pressed(v.id===specId)+'>'+
          badge(icons?.specIcon(c.name_zh,v.name_zh),30,'spec-icon')+'<span>'+esc(v.name_zh)+
          '<small>'+badge(icons?.roleIcon(role),16,'role-icon')+esc(role)+'</small></span></button>';
      }).join('');
      const helm=set.pieces.find(p=>p.slot==='头部');
      const cover=helm?.icon ? 'hist/pieces/'+helm.icon+'.png' : icons?.classIcon(c.name_zh);
      const artId=data.specArt[specId];
      const artSrc=key=>'/hist/artwork/'+key+'.webp';
      const pair=b=>'<div class="hx-bonuses">'+[2,4].map(n=>{
        const text=b['bonus_'+n];
        const body=text ? '<p class="hx-mechanic">'+esc(text.replace(/x点/g,'一定量的'))
          .replace(/(（国服说明另列[^）]*）)$/, '<small>$1</small>')+'</p>' : '<p class="hx-caption">暂无当季效果记录</p>';
        return '<div><b>'+n+' 件套</b>'+body+'</div>';
      }).join('')+'</div>';
      const bonuses=!effect ? '<p class="hx-caption">该赛季未找到对应专精记录。</p>' :
        effect.heroes?.length ? effect.heroes.map(hero=>'<h3>'+esc(hero.name)+' <small>英雄天赋</small></h3>'+pair(hero)).join('') : pair(effect);
      const build=effect?.bonusBuild;
      const evidence=build ? '<details class="hx-evidence"><summary>套装效果依据 · '+esc(build)+
        (effect.inheritedSeason?' · 机制沿用'+esc(title(effect.inheritedSeason))+'，数值按 S4':'')+'</summary>'+
        (effect.heroes?.length?effect.heroes:[effect]).map(x=>'<div>'+esc(x.name&&x!==effect?x.name+' · ':'')+
        [2,4].map(n=>n+' 件套法术 ID '+esc((x.spellIds?.[n]||[]).join(' / '))).join('　')+'</div>').join('')+
        (/^https:\/\//.test(effect.bonusSource)?'<a href="'+esc(effect.bonusSource)+'" target="_blank" rel="noopener noreferrer">查看版本归档 ↗</a>':'')+'</details>':'';
      const setLevel=pieceLevels.get(k) || table?.[helm.id]?.level;
      const levelBar='<div class="hx-controls hx-comparison">'+(setLevel?levelPicker(k,setLevel):'')+
        '<small>'+(status(k) || '主属性随专精切换。'+esc(note(k)))+'</small></div>';
      const activeSpec=specs.find(t=>t.id===specId);
      const primary=activeSpec && window.getPrimaryStat(c.name_zh==='盗贼'?'潜行者':c.name_zh,activeSpec.name_zh);
      const pieces=order.map(slot=>{
        const p=set.pieces.find(v=>v.slot===slot);
        const meta=window.LootTaxonomy.tierPiecePresentation(p.id);
        const tokens=data.tokens.filter(x=>x.season===key()&&x.classId===set.classId&&x.slot===slot);
        const boss=tokens.length>1 ? tokens.length+' 个团本' : tokens[0]?.boss;
        const row=table?.[p.id]?.values[setLevel];
        const pairs=row ? [...Object.entries(row.primary).filter(([name])=>!primary || name===primary), ...(row.stamina?[['耐力',row.stamina]]:[])] : [];
        const secondary=row?Object.entries(row.secondary).sort((a,b)=>b[1]-a[1]):[];
        const attrs=row?stats.inline(pairs)+stats.inline(secondary,true)+(row.armor?'<span class="attr">护甲 '+row.armor+'</span>':''):'';
        return '<details class="hx-piece" data-id="'+p.id+'"'+(previousOpen.has(String(p.id)) || (!container.querySelector('.hx-set') && String(p.id)===link.get('piece'))?' open':'')+'><summary><img width="44" height="44" alt="" src="/hist/pieces/'+p.icon+'.png"><span><small>'+
          slot+' · ID '+p.id+'</small><b>'+esc(p.name)+'</b><span class="hx-line">'+attrs+'</span></span><span class="hx-boss">'+esc(boss||'来源待核')+'</span></summary><div>'+
          '<a class="hx-look" target="_blank" rel="noopener" href="/library/collection/?era='+k+'#/item/'+p.id+'" aria-label="在新标签页试穿'+esc(p.name)+'">查看外观与试穿 ↗</a>'+
          tokens.map(t=>'<a class="hx-token" href="/library/loot/?era='+key()+'&amp;spec='+artId+'&amp;item='+t.id+'&amp;raid='+encodeURIComponent(t.raid)+'">'+
          esc(t.raid+' / '+t.boss+'　'+t.name)+' · ID '+t.id+' →</a>').join('')+'</div></details>';
      }).join('');
      container.innerHTML='<div class="hx-sets"><div class="hx-classes" role="group" aria-label="按职业查看套装">'+classList+'</div>'+
        '<section class="hx-set"><header class="hx-mast">'+
        '<img class="hx-art" alt="" data-art="'+esc(set.classKey)+'" data-portrait="'+(artId || '')+'" src="'+esc(artSrc(artId || set.classKey))+'">'+
        '<div class="hx-title">'+badge(cover,48,'helm')+'<div><small>'+esc(title(key()))+'　/　'+esc(c.name_zh)+
        '</small><h2>'+esc(set.name)+'</h2></div></div>'+
        (switches?'<div class="hx-specs" role="group" aria-label="专精">'+switches+'</div>':'')+
        '</header>'+bonuses+evidence+
        '<h3>套装部件 <small>5 件</small></h3>'+levelBar+pieces+'</section></div>';
      container.onchange=e=>{
        if(e.target.dataset.history!=='ilvl' || Number(e.target.value)===setLevel)return;
        pieceLevels.set(k,Number(e.target.value));
        track('stat_level');
        renderSets(container);
        container.querySelector('[data-history="ilvl"]').focus({preventScroll:true});
      };
      const jump=Number(link.get('piece'));
      if(jump && link.get('era')===k && table){
        const target=container.querySelector('.hx-piece[data-id="'+jump+'"]');
        if(target?.open)target.scrollIntoView({block:'center'});
        link.delete('piece');
      }
      const art=container.querySelector('.hx-art');
      if(artId)art.addEventListener('error',()=>{
        // The shared image error handler hides missing artwork. Only unhide a loaded fallback.
        art.dataset.portrait='';
        art.addEventListener('load',()=>{art.hidden=false;},{once:true});
        art.src=artSrc(set.classKey);
      },{once:true});
      const rail=container.querySelector('.hx-classes');
      rail.scrollLeft=previousScroll;
      const selected=rail.querySelector('[aria-pressed=true]');
      const edge=selected.offsetLeft-rail.scrollLeft;
      if(edge<0 || edge+selected.offsetWidth>rail.clientWidth)
        rail.scrollLeft=selected.offsetLeft-(rail.clientWidth-selected.offsetWidth)/2;
      container.onclick=e=>{
        if(e.target.closest('.hx-look')){track('appearance');return;}
        const b=e.target.closest('button');
        if(!b || b.getAttribute('aria-pressed')==='true')return;
        let selector;
        if(b.dataset.class){clsKey=b.dataset.class;specId='';track('set_class');selector='[data-class]';}
        else if(b.dataset.spec){specId=b.dataset.spec;track('set_spec');selector='[data-spec]';}
        else return;
        renderSets(container);
        const chosen=container.querySelector(selector+'[aria-pressed=true]');
        chosen.focus({preventScroll:true});
      };
      for(const d of container.querySelectorAll('.hx-piece')){
        let open=d.open;
        d.ontoggle=()=>{if(!open && d.open && d.isConnected)track('set_piece');open=d.open;};
      }
    }
    return {prepare,label,trackSeason,sync,apply,heading,provenance,renderSets,appearance,pieceLink,detail,enrich,
      image(name,index){return identity(key())!=='mid' && art.has(name) ? '<img class="sketch" alt="" src="/hist/art/'+(index?art.get(name).art:art.get(name).banner)+'.png">' : '';}};
  }
  window.WBLootArchive={load,create};
})();
