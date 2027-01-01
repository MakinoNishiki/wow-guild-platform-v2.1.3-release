// REQ-233. Activity list and decorations share one Beijing clock. No session or login required.
(() => {
  'use strict';
  const root=document.getElementById('homeCalendar');
  if(!root)return;
  // The CN version announcements remain usable if the separate holiday asset fails.
  const source=window.WBHolidayDates?.events?.length ? window.WBHolidayDates :
    {events:[],year:new Date(Date.now()+8*3600000).getUTCFullYear()};
  const page=root.closest('#page-home'), hero=root.closest('.home-hero');
  const toggle=root.querySelector('#calendarToggle'), panel=root.querySelector('#calendarPanel');
  const label=root.querySelector('#calendarFeast');
  const year=panel.querySelector('select'), months=panel.querySelector('.hc-months'), list=panel.querySelector('ul');
  const art=id=>'/trading-post/calendar/'+id+'.webp';
  const now=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,13);
  const events=source.events.map(([start,end,id,name,img,theme])=>({start,end,id,name,img,theme}));
  const active=(e,t)=>e.start<=t && t<e.end;
  const first=String(source.year), last=String(source.year+1);
  const lastWalk=events.filter(e=>e.name.startsWith('时空漫游')).at(-1)?.end;
  const foot=panel.querySelector(':scope > small'), legend=foot.textContent;
  let selected, holiday, timer, hover, leave, pinned=false, followToday=true;
  const format=s=>Number(s.slice(5,7))+'月'+Number(s.slice(8,10))+'日 '+s.slice(11)+':00';
  const el=(tag,text,cls)=>{
    const x=document.createElement(tag);
    if(cls)x.className=cls;
    if(text)x.textContent=text;
    return x;
  };
  for(const y of [first,last])year.add(new Option(y+' 年',y));
  for(let m=1;m<=12;m++){
    const b=el('button',m+'月');
    b.type='button';b.dataset.month=String(m).padStart(2,'0');
    months.append(b);
  }
  function draw(month,action=false){
    const time=now(), current=time.slice(0,7);
    const changed=month!==selected;
    if(action)followToday=month===current;
    foot.textContent=lastWalk && month>=lastWalk.slice(0,7)
      ?'时空漫游已收录至 '+lastWalk.slice(0,4)+' 年 '+format(lastWalk)+'。'+legend : legend;
    if(!Array.from(year.options).some(o=>o.value===month.slice(0,4)))year.add(new Option(month.slice(0,4)+' 年',month.slice(0,4)));
    selected=month;
    year.value=month.slice(0,4);
    for(const b of months.children){
      const key=year.value+'-'+b.dataset.month;
      b.setAttribute('aria-pressed',String(key===month));
      b.classList.toggle('hc-current',key===current);
    }
    const next=new Date(Date.UTC(+year.value,Number(month.slice(5)),1)).toISOString().slice(0,7);
    const rows=events.filter(e=>e.start<next && e.end>month+'-01T00');
    const state=e=>active(e,time)?0:e.start>time?1:2;
    rows.sort((a,b)=>Number(b===holiday)-Number(a===holiday)||state(a)-state(b)||Number(!!b.theme && !state(b))-Number(!!a.theme && !state(a))||a.start.localeCompare(b.start));
    const content=document.createDocumentFragment();
    for(const e of rows){
      const item=el('li',null,['hc-live','hc-next','hc-past'][state(e)]);
      const icon=el('img');icon.alt='';icon.width=42;icon.height=42;
      icon.onerror=()=>icon.replaceWith(el('span','✦','hc-mark'));
      if(e.img)icon.src=art(e.img);
      const info=el('div');
      info.append(el('strong',e.name),el('span',format(e.start)+' – '+format(e.end)));
      if(e===holiday){
        info.firstChild.append(el('span','首页主题','hc-theme-label'));
      }
      item.append(e.img?icon:el('span','✦','hc-mark'),info,el('small',['进行中','未开始','已结束'][state(e)]));
      content.append(item);
    }
    if(!rows.length)content.append(el('li',events.length?'本月暂无已收录活动。':'活动日历未加载，请刷新页面重试。'));
    list.replaceChildren(content);
    if(changed)list.scrollTop=0;
    if(action&&changed)try{window.WBTrack?.event('calendar_month',{});}catch{}
  }
  // The most recently opened holiday takes precedence. Both remain listed.
  function refresh(){
    clearTimeout(timer);
    if(document.hidden || !page.classList.contains('active')){
      close();
      if(!page.classList.contains('active') && season?.classList.contains('show'))closeSeason();
      return;
    }
    const t=now(), current=events.filter(e=>e.theme&&active(e,t)).at(-1);
    renderSeason(t.slice(0,10));
    if(holiday!==current){
      holiday=current;
      hero.querySelectorAll('.hc-curtain').forEach(node=>window.WBHolidayFlag?.detach(node));
      delete hero.dataset.feast;
      label.hidden=!holiday;
      label.querySelector('b').textContent=holiday?.name||'';
      if(holiday){
        hero.dataset.feast=holiday.theme;
        window.WBHolidayFlag?.mount(hero,holiday.theme);
      }
    }
    if(!panel.hidden){draw(followToday?t.slice(0,7):selected);place();}
    // Client schedules use whole hours. Refresh immediately on returning from a frozen tab.
    timer=setTimeout(refresh,3600000-Date.now()%3600000+30);
  }
  function place(){
    if(panel.hidden)return;
    const trigger=toggle.getBoundingClientRect();
    // Reserve the mobile navigation strip, and enough room to browse several entries.
    const compact=innerWidth<=768;
    const bottom=innerHeight-(compact?82:12);
    const top=Math.max(8,Math.min(trigger.bottom+6,bottom-(compact?440:320)));
    panel.style.top=top+'px';
    panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-10,trigger.right-panel.offsetWidth))+'px';
    panel.style.maxHeight=Math.max(100,bottom-top)+'px';
  }
  function open(resume=false){
    clearTimeout(hover);clearTimeout(leave);
    if(!panel.hidden || !page.classList.contains('active'))return;
    const t=now();
    if(!resume)followToday=true;
    draw(followToday?t.slice(0,7):selected);
    if(!resume)list.scrollTop=0;
    panel.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    place();
    try{window.WBTrack?.event('calendar_open',{});}catch{}
  }
  function close(){
    clearTimeout(hover);clearTimeout(leave);
    panel.hidden=true;pinned=false;
    toggle.setAttribute('aria-expanded','false');
  }
  function dismiss(){close();toggle.focus({preventScroll:true});}

  // REQ-254. ISO calendar days, never an inferred maintenance hour or season deadline.
  const season=document.getElementById('calendarSeasonModal');
  function closeSeason() {
    if(window.closeModal) window.closeModal(season.id);
    else season.classList.remove('show');
  }
  const banner=hero.querySelector('#calendarSeason'), jump=panel.querySelector('#calendarSeasonLink');
  let renderSeason=()=>{};
  if(season && banner && jump){
    const start=season.querySelector('.hc-season-range time'), release=season.querySelector('.hc-release time');
    const version=season.querySelector('.hc-release small span').textContent;
    const modalClose=season.querySelector('.modal-close'), back=season.querySelector('#calendarSeasonBack');
    const day=s=>{
      const ms=Date.parse(s+'T00:00:00Z');
      return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===s ? ms/86400000 : NaN;
    };
    const dateLabel=s=>s.slice(0,4)+' 年 '+Number(s.slice(5,7))+' 月 '+Number(s.slice(8))+' 日';
    renderSeason=today=>{
      const elapsed=day(today)-day(start.dateTime), left=day(release.dateTime)-day(today);
      const upcoming=left>=0;
      const short=left>0?'预计还有 '+left+' 天':left===0?'预计今天更新':'日期待确认';
      banner.querySelector('span').textContent=version+' '+season.querySelector('.hc-release h3').textContent;
      banner.querySelector('b').textContent=short;
      jump.querySelector('b').textContent=version+' · '+short;
      start.textContent=Number.isFinite(elapsed)?dateLabel(start.dateTime)+' 开赛':'开赛日期待公布';
      start.nextElementSibling.textContent=elapsed<0?'尚未开赛':elapsed===0?'今天开赛':
        elapsed>0 && upcoming?'已进行 '+elapsed+' 天':'';
      release.textContent=upcoming?'预计 '+dateLabel(release.dateTime):
        Number.isFinite(left)?'原计划 '+dateLabel(release.dateTime):'请查看版本公告';
      const count=season.querySelector('.hc-release strong');
      if(left>0)count.replaceChildren('约 ',el('em',String(left)),' 天');
      else count.textContent=short;
      banner.hidden=jump.hidden=false;
    };
    // The calendar can be used before the full application's modal stack exists.
    // app.js adopts a still-open dialog without another click or focus change.
    if(!window.openModal) {
      const early=new AbortController();
      const dismissEarly=e=>{
        if(window.openModal || !season.classList.contains('show'))return;
        if(e.type==='keydown' ? e.key==='Escape' : e.target===season)closeSeason();
      };
      season.addEventListener('click',dismissEarly,{signal:early.signal});
      document.addEventListener('keydown',dismissEarly,{signal:early.signal});
      document.addEventListener(document.documentElement?.dataset?.wbReady || 'DOMContentLoaded',()=>{
        if(window.openModal)early.abort();
      },{once:true});
    }
    let opener=null, scroll=0;
    function showSeason(from){
      if(season.classList.contains('show') || !page.classList.contains('active'))return;
      if(!window.openModal && window.PortalHome?.canReadHome?.()===false)return;
      opener=from;
      scroll=list.scrollTop;
      close();
      renderSeason(now().slice(0,10));
      if(window.openModal)window.openModal(season.id);
      else season.classList.add('show');
      if(!season.classList.contains('show'))return;
      season.querySelector('.modal-body').scrollTop=0;
      modalClose.focus({preventScroll:true});
      try{
        if(from===jump)window.WBTrack?.event('calendar_season_panel',{});
        else window.WBTrack?.event('calendar_season_banner',{});
      }catch{}
    }
    banner.onclick=()=>showSeason(banner);
    jump.onclick=()=>showSeason(jump);
    modalClose.onclick=()=>window.requestCloseModal ? window.requestCloseModal(season.id) : closeSeason();
    season.querySelector('.hc-sources').onclick=e=>{
      if(!e.target.closest('a') || !season.classList.contains('show'))return;
      try{window.WBTrack?.event('calendar_season_source',{});}catch{}
    };
    season.querySelector('footer a').onclick=e=>{
      if(!season.classList.contains('show'))return;
      try{window.WBTrack?.event('calendar_season_plan',{});}catch{}
      if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
      opener=null;
      closeSeason();
    };
    back.onclick=()=>{
      if(!season.classList.contains('show'))return;
      const resume=opener===jump;
      opener=null;
      closeSeason();
      open(resume);
      if(panel.hidden)return;
      pinned=true;
      if(resume)list.scrollTop=scroll;
      jump.focus({preventScroll:true});
      try{window.WBTrack?.event('calendar_season_back',{});}catch{}
    };
    season.addEventListener('keydown',e=>{
      if(e.key!=='Tab')return;
      if(e.shiftKey && e.target===modalClose){e.preventDefault();back.focus();}
      else if(!e.shiftKey && e.target===back){e.preventDefault();modalClose.focus();}
    });
    // Also restore focus after the application's shared Escape and backdrop handlers.
    new MutationObserver(()=>{
      if(!opener || season.classList.contains('show'))return;
      if(page.classList.contains('active'))(opener===jump?toggle:banner).focus({preventScroll:true});
      opener=null;
    }).observe(season,{attributes:true,attributeFilter:['class']});
  }
  root.addEventListener('pointerenter',e=>{
    clearTimeout(leave);
    if(e.pointerType==='mouse' && panel.hidden)hover=setTimeout(open,150);
  });
  root.addEventListener('pointerleave',()=>{
    clearTimeout(hover);
    if(!pinned)leave=setTimeout(close,220);
  });
  toggle.onclick=()=>{
    if(pinned)return close();
    open();pinned=true;
  };
  panel.onpointerdown=()=>{pinned=true;};
  panel.querySelector('[data-hide]').onclick=dismiss;
  panel.querySelector('[data-today]').onclick=()=>draw(now().slice(0,7),true);
  year.onchange=()=>draw(year.value+selected.slice(4),true);
  months.onclick=e=>{if(e.target.dataset.month)draw(year.value+'-'+e.target.dataset.month,true);};
  document.addEventListener('pointerdown',e=>{if(!root.contains(e.target))close();});
  document.addEventListener('focusin',e=>{if(!root.contains(e.target))close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)dismiss();});
  window.addEventListener('resize',place);
  document.addEventListener('scroll',e=>{
    if(panel.hidden || panel.contains(e.target))return;
    const rect=toggle.getBoundingClientRect();
    if(rect.bottom<0||rect.top>innerHeight)close();
    else place();
  },true);
  new MutationObserver(refresh).observe(page,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
  root.hidden=false;
  refresh();
})();
