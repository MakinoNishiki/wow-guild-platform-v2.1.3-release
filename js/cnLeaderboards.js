/* 国服排行榜，公开查询只在用户打开本页时执行。 */
(() => {
  'use strict';
  const modes = [
    {key:'2v2', name:'2v2竞技场', id:1}, {key:'3v3', name:'3v3竞技场', id:2},
    {key:'battlegrounds', name:'10v10战场', id:3, faction:true},
    {key:'shuffle', name:'单排轮斗', id:4, specialize:true},
    {key:'blitz', name:'战场闪电战', id:5, specialize:true, faction:true}
  ];
  const $ = id => document.getElementById(id);
  const make = (tag, value) => {
    const element = document.createElement(tag);
    if (value != null) element.textContent = value;
    return element;
  };
  const cnDate = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
  const cnTime = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const dateText = (date, fmt) => Number.isFinite(Number(date)) && Number(date)>0 ? fmt.format(new Date(Number(date))) : '—';
  function elapsed(ms) {
    if (!Number.isFinite(ms) || ms<0) return '—';
    const seconds = Math.floor(ms/1000);
    return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  const pageSize = 25;
  const halls = {
    'hall-global': {label:'全球名人堂', source:'暴雪美服官网', url:'https://worldofwarcraft.blizzard.com/en-us/worldsoul/us/leaderboards/hall-of-fame/mythic-raid/the-venomous-abyss'},
    'hall-cn': {label:'国服名人堂', source:'魔兽世界国服官网', url:'https://wow.blizzard.cn/game/hall-of-fame/mythic-raid/#/'+encodeURIComponent('烈毒之渊')}
  };
  const regions = {us:'美洲及大洋洲',eu:'欧洲',cn:'中国大陆',kr:'韩国',tw:'中国台湾'};
  const completedTime = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  let hall = null;
  const picks = {realm:'abbendis', dungeon:'249', classId:'6', specId:'250', faction:''};
  const minute = 60000;
  const recent = new Map();
  const pending = new Map();
  const keyFor = (resource,query) => resource+'?'+new URLSearchParams(query);
  const ttl = resource => (halls[resource] ? 15 : resource==='params' || resource==='realms' ? 60 : 5)*minute;
  const canPreview = result => result && Date.now()-result.readAt<30*minute;
  let displayed = null;
  let mode = null, lastMode = modes[0], serial = 0, page = 0, rows = [], classes = [], specs = [];
  async function request(resource,query={}) {
    const search = new URLSearchParams(query);
    const response = await fetch('/api/cn-leaderboards/'+resource+'?'+search,{credentials:'omit'});
    if (!response.ok) throw new Error('榜单暂时不可用');
    const result = await response.json();
    if (!result.data) throw new Error('榜单暂时不可用');
    return result;
  }
  function read(resource,query={}) {
    const key=keyFor(resource,query), cached=recent.get(key);
    if (cached && Date.now()-cached.readAt<ttl(resource)) return Promise.resolve(cached);
    if (pending.has(key)) return pending.get(key);
    const job=request(resource,query).then(result=>{
      recent.delete(key);
      if (recent.size>=32) recent.delete(recent.keys().next().value);
      recent.set(key,result);
      return result;
    }).finally(()=>pending.delete(key));
    pending.set(key,job);
    return job;
  }
  function scoreQuery() {
    if (!mode) return {slug:picks.realm,leaderboard_id:picks.dungeon};
    const query={pvp_rank:mode.id};
    if (mode.specialize) Object.assign(query,{class_id:picks.classId,specialization_id:picks.specId});
    if (mode.faction && picks.faction) query.faction=picks.faction;
    return query;
  }
  function makeSelect(id,title,items) {
    const label = make('label',title);
    const select = make('select');
    select.id = 'rb-'+id;
    for (const [value,name] of items) select.add(new Option(name,String(value)));
    select.value = picks[id];
    select.addEventListener('change',()=>{
      picks[id] = select.value;
      void load(id);
    });
    label.append(select);
    return label;
  }
  function ensureChoice(id,items) {
    if (!items.some(([value])=>String(value)===picks[id])) picks[id] = String(items[0]?.[0] ?? '');
  }
  function classText(node,cls) {
    if (!/^#[0-9a-f]{6}$/i.test(cls?.color)) return;
    node.style.setProperty('--rb-class-color',cls.color);
    node.classList.add('rb-class-text');
  }
  function officialURL(pveRealm='',pveDungeon='') {
    if (!mode) {
      const search = new URLSearchParams();
      if (pveRealm) search.set('server',pveRealm);
      if (pveDungeon) search.set('dungeon',pveDungeon);
      return 'https://wow.blizzard.cn/game/pve/leaderboards/#/'+(search.size?'?'+search:'');
    }
    const cls = classes.find(c=>String(c.id)===picks.classId);
    const spec = specs.find(s=>String(s.id)===picks.specId);
    const parts = mode.specialize && cls?.en_name && spec?.en_name ? [mode.key,cls.en_name,spec.en_name] : [mode.key];
    // The official detail paths use "deathknight" and "beastmastery".
    const suffix = mode.id === 1 ? '' : parts.map(part=>encodeURIComponent(part.replace(/[\s-]+/g,''))).join('/')+'/';
    const faction = mode.faction && picks.faction ? '?faction='+picks.faction : '';
    return 'https://wow.blizzard.cn/game/pvp/leaderboards/'+suffix+faction+'#/';
  }
  function paintPages() {
    const start = page*pageSize, pages = Math.ceil(rows.length/pageSize);
    const headings = hall ? ['名次','公会','服务器',...(hall==='hall-global'?['地区']:[]),'完成时间（北京时间）'] :
      mode ? ['名次','评分','玩家','职业','阵营','服务器','胜场',mode.specialize?'比赛场次':'败场'] :
      ['名次','钥石层数','用时','队伍','完成日期'];
    const header = make('tr');
    headings.forEach(label=>{ const th = make('th',label); th.scope='col'; header.append(th); });
    $('rbHeaders').replaceChildren(header);
    const trList = rows.slice(start,start+pageSize).map(row=>{
      const tr = make('tr');
      const rank = mode || hall ? row.rank : row.ranking;
      const td = make('td',rank ?? '—');
      if (rank>0 && rank<=3) td.className='rb-medal';
      tr.append(td);
      if (hall) {
        tr.append(make('td',row.guild),make('td',row.realm));
        if (hall==='hall-global') tr.append(make('td',regions[row.region] || row.region));
        tr.append(make('td',dateText(row.timestamp,completedTime)));
      } else if (mode) {
        const cls = classes.find(c=>String(c.id)===String(row.class_id));
        const values = [row.rating,row.name,cls?.name,row.faction,row.realm?.name,row.won,mode.specialize?row.played:row.lost];
        values.forEach((v,i)=>{
          const cell=make('td',v ?? '—');
          if (i===1 || i===2) classText(cell,cls);
          tr.append(cell);
        });
      } else {
        const team = make('td');
        team.className='rb-team';
        for (const member of row.members || []) {
          const name = make('span', member.profile?.name || '—');
          name.className='rb-player';
          const spec = specs.find(s=>String(s.id)===String(member.specialization?.id));
          const cls = spec && classes.find(c=>String(c.id)===String(spec.class_id));
          if (cls) {
            name.title = cls.name+' · '+spec.name;
            classText(name,cls);
          }
          team.append(name);
        }
        tr.append(make('td',row.keystone_level ?? '—'), make('td',elapsed(row.duration)),team,make('td',dateText(row.completed_timestamp,cnDate)));
      }
      return tr;
    });
    $('rbRows').replaceChildren(...trList);
    $('rbScroll').hidden = !rows.length;
    $('rbPagination').hidden = pages<=1;
    $('rbPrev').disabled = page===0;
    $('rbNext').disabled = page+1>=pages;
    $('rbPage').textContent = (page+1)+' / '+pages;
  }
  function clearStandings() {
    displayed=null;
    page=0;
    rows=[];
    $('rbScroll').hidden = $('rbPagination').hidden = true;
    $('rbRows').replaceChildren();
    $('rbCount').textContent = $('rbStamp').textContent = '';
    $('rbPeriod').textContent=hall ? '正式服 · 史诗团队副本' : '国服正式服';
  }
  function paintResult(key,result) {
    const {data,readAt}=result;
    rows=mode ? data.list : data.leading_groups;
    if (!Array.isArray(rows)) throw new Error();
    page=displayed?.key===key ? Math.min(page,Math.max(0,Math.ceil(rows.length/pageSize)-1)) : 0;
    $('rbPeriod').textContent=mode ? (data.season || '国服正式服') :
      '统计周期　'+dateText(data.period_start_timestamp,cnDate)+' – '+dateText(data.period_end_timestamp,cnDate);
    $('rbCount').textContent=rows.length+(mode?' 位玩家':' 支队伍');
    $('rbStatus').textContent=rows.length?'':(data.in_season===false?'当前不在赛季内。':'此条件下暂无官方排名。');
    $('rbStamp').textContent='来源：魔兽世界国服官网 · 本站读取 '+dateText(readAt,cnTime)+'（北京时间）';
    paintPages();
    displayed={key,result};
  }
  async function load(focusKey) {
    const version = ++serial;
    const current = () => version===serial;
    if (hall) {
      const board=halls[hall];
      clearStandings();
      $('rbFilters').replaceChildren();
      $('rbTitle').textContent='烈毒之渊 · '+board.label;
      $('rbOfficial').href=board.url;
      $('rbStatus').textContent='正在读取官方榜单…';
      $('rbRetry').hidden=true;
      try {
        const result=await read(hall);
        if (!current()) return;
        rows=result.data.rows;
        $('rbCount').textContent=rows.length+' 家公会';
        $('rbStatus').textContent=rows.length?'':'暂无官方上榜记录。';
        $('rbStamp').textContent='来源：'+board.source+' · 本站读取 '+dateText(result.readAt,cnTime)+'（北京时间）';
        paintPages();
      } catch {
        if (!current()) return;
        $('rbStatus').textContent='暂时无法读取'+board.label+'，可重试或查看官方榜单。';
        $('rbRetry').hidden=false;
      }
      return;
    }
    const resource=mode?'pvp':'runs';
    const firstQuery=scoreQuery();
    let key=keyFor(resource,firstQuery);
    const keepDisplayed=()=>displayed?.key===key && canPreview(displayed.result);
    $('rbRetry').hidden=true;
    if (!keepDisplayed()) {
      clearStandings();
      $('rbFilters').replaceChildren();
      $('rbTitle').textContent=mode?.name || '地下城队伍';
      $('rbOfficial').href=officialURL();
      $('rbStatus').textContent='正在读取官方榜单…';
    } else if (Date.now()-displayed.result.readAt>=ttl(resource)) {
      $('rbStatus').textContent='正在更新成绩…';
    }
    // Start only the requested board. Check selections against the official lists before displaying it.
    // Changing a parent filter can invalidate its former dungeon or specialization.
    const needsOptions=focusKey==='realm' || focusKey==='classId' || Object.values(firstQuery).includes('');
    const initialScores=needsOptions ? null : read(resource,firstQuery);
    const initialRealm=picks.realm;
    const initialDungeons=!mode && initialRealm ? read('dungeons',{slug:initialRealm}) : null;
    // A dependent choice can change (e.g. a dungeon leaves the season), making these promises unused.
    initialScores?.catch(()=>{});
    initialDungeons?.catch(()=>{});
    try {
      const [paramsResponse,realmsResponse]=await Promise.all([read('params'),mode ? null : read('realms')]);
      if (!current()) return;
      const params=paramsResponse.data;
      classes = params.class;
      specs = params.specializations;
      $('rbFilters').replaceChildren();
      if (!mode) {
        const {realms} = realmsResponse.data;
        const realmsList=realms.map(r=>[r.slug,r.name]);
        ensureChoice('realm',realmsList);
        if (!picks.realm) throw new Error();
        $('rbFilters').append(makeSelect('realm','服务器',realmsList));
        const {data}=await (picks.realm===initialRealm ? initialDungeons : read('dungeons',{slug:picks.realm}));
        if (!current()) return;
        const dungeons=data.current_leaderboards.map(d=>[d.id,d.name]);
        ensureChoice('dungeon',dungeons);
        const realmName=realmsList.find(([v])=>v===picks.realm)?.[1];
        const dungeonName=dungeons.find(([v])=>String(v)===picks.dungeon)?.[1];
        $('rbOfficial').href=officialURL(realmName,dungeonName);
        if (!dungeons.length) { clearStandings(); $('rbTitle').textContent=realmName; $('rbStatus').textContent='该服务器当前没有开放的地下城榜单。'; return; }
        $('rbFilters').append(makeSelect('dungeon','地下城',dungeons));
        $('rbTitle').textContent=dungeonName+' · '+realmName;
      } else {
        if (mode.specialize) {
          const available=classes.filter(c=>specs.some(s=>String(s.class_id)===String(c.id))).map(c=>[c.id,c.name]);
          ensureChoice('classId',available);
          const chosen=specs.filter(s=>String(s.class_id)===picks.classId).sort((a,b)=>Number(a.id)-Number(b.id)).map(s=>[s.id,s.name]);
          ensureChoice('specId',chosen);
          if (!picks.specId) throw new Error();
          $('rbFilters').append(makeSelect('classId','职业',available),makeSelect('specId','专精',chosen));
        }
        if (mode.faction) {
          $('rbFilters').append(makeSelect('faction','阵营',[['','双方阵营'],['alliance','联盟'],['horde','部落']]));
        }
        $('rbOfficial').href=officialURL();
      }
      if (focusKey) $('rb-'+focusKey)?.focus({preventScroll:true});
      const query=scoreQuery();
      key=keyFor(resource,query);
      if (displayed && displayed.key!==key) {
        clearStandings();
        $('rbStatus').textContent='正在读取官方榜单…';
      }
      const previous=recent.get(key);
      if (canPreview(previous) && Date.now()-previous.readAt>=ttl(resource)) {
        paintResult(key,previous);
        $('rbStatus').textContent='正在更新成绩…';
      }
      const result=await (initialScores && key===keyFor(resource,firstQuery) ? initialScores : read(resource,query));
      if (!current()) return;
      paintResult(key,result);
    } catch {
      if (!current()) return;
      if (keepDisplayed()) $('rbStatus').textContent='本次更新失败，当前显示上次读取的成绩。';
      else {
        clearStandings();
        $('rbStatus').textContent='暂时无法读取官方榜单，请重试或查看官方榜单。';
      }
      $('rbRetry').hidden=false;
    }
  }
  function show(hash, options) {
    hall=hash==='#/rankings' ? 'hall-global' : hash==='#/rankings/hall-cn' ? 'hall-cn' : null;
    mode=modes.find(m=>hash.endsWith('/pvp/'+m.key)) || null;
    if (mode) lastMode=mode;
    $('rbPvp').href='#/rankings/pvp/'+lastMode.key;
    for (const [id,selected] of [['rbGlobal',hall==='hall-global'],['rbChina',hall==='hall-cn'],['rbPve',!hall && !mode],['rbPvp',!!mode]]) {
      if (selected) $(id).setAttribute('aria-current','page');
      else $(id).removeAttribute('aria-current');
    }
    const planning = hash === '#/rankings/keystone/plan';
    $('rbKeys').hidden = !!mode || !!hall;
    for (const link of $('rbKeys').children) {
      if (link.hash === hash) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    $('rbBoard').hidden = planning;
    $('rbPlanner').hidden = !planning;
    $('page-rankings').classList.toggle('rb-planning', planning);
    if (planning) {
      serial++; // Results for a previous board must not paint over the planner.
      if (window.WBMythicPlanner) window.WBMythicPlanner.show($('rbPlanner'),()=>read('realms'),options);
      else $('rbPlanner').textContent='规划器资源加载失败，请刷新页面重试。';
      return;
    }
    $('rbModes').hidden=!mode;
    for (const link of $('rbModes').children) {
      if (link.dataset.mode===mode?.key) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    void load();
  }
  for (const m of modes) {
    const link=make('a',m.name);
    link.href='#/rankings/pvp/'+m.key;
    link.dataset.mode=m.key;
    $('rbModes').append(link);
  }
  $('rbKeys').addEventListener('click',event=>{
    const link=event.target.closest('a');
    if (event.defaultPrevented || link?.hash!=='#/rankings/keystone/plan' ||
        link.hasAttribute('aria-current') || $('rbKeys').hidden || !$('page-rankings').classList.contains('active')) return;
    try { window.WBTrack?.event('keystone_tab'); } catch {}
  });
  $('rbRetry').addEventListener('click',()=>void load());
  function changePage(direction) {
    page+=direction;
    paintPages();
    $('rbTitle').scrollIntoView({block:'center'});
  }
  $('rbPrev').addEventListener('click',()=>changePage(-1));
  $('rbNext').addEventListener('click',()=>changePage(1));
  window.CnLeaderboards={show};
  window.PortalHome?.plannerReady?.();
})();
