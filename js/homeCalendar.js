// REQ-233. Activity list and decorations share one Beijing clock. No session or login required.
(() => {
  'use strict';
  const root=document.getElementById('homeCalendar'), source=window.WBHolidayDates;
  if(!root || !source?.events?.length)return;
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
    if(!rows.length)content.append(el('li','本月暂无已收录活动。'));
    list.replaceChildren(content);
    if(changed)list.scrollTop=0;
    if(action&&changed)try{window.WBTrack?.event('calendar_month',{});}catch{}
  }
  // The most recently opened holiday takes precedence. Both remain listed.
  function refresh(){
    clearTimeout(timer);
    if(document.hidden || !page.classList.contains('active')){close();return;}
    const t=now(), current=events.filter(e=>e.theme&&active(e,t)).at(-1);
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
  function open(){
    clearTimeout(hover);clearTimeout(leave);
    if(!panel.hidden || !page.classList.contains('active'))return;
    const t=now();
    followToday=true;
    draw(t.slice(0,7));
    list.scrollTop=0;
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
