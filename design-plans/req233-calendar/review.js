// Local art direction review. All shapes below are drawn for the site, at display density.
(() => {
  'use strict';
  const hero=document.querySelector('#page-home .home-hero');
  const {events}=window.WBHolidayDates;
  const choices=new Map(events.filter(row=>row[5]).map(row=>[row[5],row]));
  const url=new URL(location.href), toolbar=document.createElement('section');
  toolbar.id='feastReview';
  toolbar.setAttribute('aria-label','节日外观对比');
  toolbar.innerHTML=`<label>节日外观预览 <select aria-label="切换节日"></select></label>
    <div role="group" aria-label="装饰版本"><button data-mode="original">客户端原版</button>
    <button data-mode="brand">原尺寸</button><button data-mode="long">手绘长旗</button><button data-mode="plain">日常</button></div>
    <button id="feastCompare" aria-expanded="false" aria-controls="feastSet">八节对照</button>
    <a href="/#/home">回到今天 ↗</a>
    <small>仅预览节日外观，活动日历仍按今天显示。</small>`;
  const select=toolbar.querySelector('select'), buttons=toolbar.querySelectorAll('[data-mode]');
  for(const [key,row] of choices)select.add(new Option(row[3],key));
  select.value=choices.has(url.searchParams.get('holiday'))?url.searchParams.get('holiday'):'winter';
  let mode=url.searchParams.get('festivals');
  if(!Array.from(buttons).some(b=>mode===b.dataset.mode))mode='brand';
  hero.before(toolbar);
  const compare=toolbar.querySelector('#feastCompare');
  const gallery=document.createElement('section');
  gallery.id='feastSet';gallery.hidden=true;
  gallery.setAttribute('aria-label','左边是原尺寸织旗，右边是手绘长旗');
  toolbar.after(gallery);
  const flag=window.WBHolidayFlag;
  compare.onclick=()=>{
    if(!gallery.childElementCount)for(const [key,row] of choices){
      const tile=document.createElement('button');
      tile.innerHTML='<strong></strong><img alt="原尺寸"><img alt="手绘长旗"><span>原尺寸</span><span>手绘长旗</span>';
      tile.firstElementChild.textContent=row[3];
      const [left,rightArt]=tile.querySelectorAll('img');
      left.src=flag(key);
      rightArt.src=flag(key,283);
      tile.onclick=()=>{
        select.value=key;
        mode='long';
        compare.click();show();select.focus();
      };
      gallery.append(tile);
    }
    gallery.hidden=!gallery.hidden;
    compare.setAttribute('aria-expanded',String(!gallery.hidden));
    if(gallery.hidden)url.searchParams.delete('compare');
    else url.searchParams.set('compare','1');
    history.replaceState(null,'',url.search+location.hash);
    compare.textContent=gallery.hidden?'八节对照':'收起对照';
  };
  if(url.searchParams.has('compare'))compare.click();
  function show(){
    const key=select.value, row=choices.get(key);
    for(const b of buttons)b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
    url.searchParams.set('festivals',mode);
    url.searchParams.set('holiday',key);
    history.replaceState(null,'',url.search+location.hash);
    hero.querySelectorAll('.hc-review').forEach(flag.detach);
    const current=hero.querySelector('.hc-curtain:not(.hc-review)');
    if(current)current.hidden=true;
    const label=document.getElementById('calendarFeast');
    hero.classList.toggle('hc-simulated',mode==='plain'||key!==current?.dataset.holiday);
    label.hidden=mode==='plain';
    label.querySelector('b').textContent=label.hidden?'':row[3];
    if(mode==='plain'){delete hero.dataset.feast;return;}
    hero.dataset.feast=key;
    if(mode==='long'){
      flag.mount(hero,key).classList.add('hc-review');
      return;
    }
    const img=document.createElement('img');
    img.alt='';
    img.className='hc-curtain hc-review hc-left hc-'+mode;
    img.dataset.holiday=key;
    hero.append(img);
    img.src=mode==='brand'?flag(key):'/trading-post/calendar/'+row[4]+'.webp';
  }
  select.onchange=show;
  for(const b of buttons)b.onclick=()=>{mode=b.dataset.mode;show();};
  show();
})();
