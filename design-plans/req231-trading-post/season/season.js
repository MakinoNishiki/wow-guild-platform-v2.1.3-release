'use strict';
// This file only runs at the loopback review URL. Keep the actual dates as text.
const palette=['spring','summer','autumn','winter'];
const seasons=['春','夏','秋','冬'];
const months=[4,7,10,12];
const designs=['花间小印','四季手书','旅者铭牌','节庆彩绘'];
const season=m=>Math.floor((m%12)/3+3)%4;
const six=(step,n,shape)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+i*step+' 16 16)">'+shape+'</g>').join('');
const bloom=six(72,5,'<path d="M16 17C10 13 7 6 13 3L16 5 18 2Q27 6 16 17" fill="#ffb3cd"/><path d="M16 16Q11 8 14 7L16 9 18 6Q21 11 16 16" fill="#f26f97"/><path d="M16 14V9" stroke="#ffe6bc" stroke-width=".9"/>')+
  '<circle cx="16" cy="16" r="3.2" fill="#ffcc66"/><circle cx="15" cy="15" r="1.7" fill="#fff5c8"/>';
const maple='<path d="M15 25L3 26 5 23 0 16 6 17 5 11 12 16 9 5 14 7 16 0 19 7 23 4 21 16 27 10 26 17 32 15 27 23 29 26 17 25Z" fill="#ff9f32"/><path d="M16 25V2L19 10 22 6 19 19 29 16 25 21 27 24Z" fill="#ed5530"/><path d="M16 31V10M16 23L7 18M16 23L24 18" stroke="#ffe490" fill="none" stroke-width="1.5"/>';
const ring='<circle cx="16" cy="16" r="11" fill="none" stroke="#b34339" stroke-width="9"/><circle cx="16" cy="15" r="11" fill="none" stroke="#f5f4e5" stroke-width="8"/><circle cx="16" cy="15" r="11" fill="none" stroke="#ff6c45" stroke-width="8" stroke-dasharray="8.64 8.64"/><path d="M12 4Q5 6 4 13M20 4Q24 5 26 10" fill="none" stroke="white" stroke-linecap="round" stroke-width="2"/>';
const crystal=six(60,6,'<path d="M16 16V1M12 5L16 9 20 5M13 12L16 14 19 12" fill="none" stroke="#b3e1ff" stroke-width="1.8" stroke-linecap="round"/>')+'<circle cx="16" cy="16" r="3" fill="#fff"/>';
const symbols=[bloom,ring,maple,crystal];
const group=(i,x,y,scale,angle=0)=>'<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+') translate(-16 -16)">'+symbols[i]+'</g>';
const paintings=[
  '<path d="M2 31Q16 24 33 6M16 23L14 11M20 20L33 17" stroke="#c18762" stroke-width="2" fill="none"/><path d="M13 25Q6 12 0 18Q4 25 13 25M23 19Q35 21 36 11Q29 10 23 19" fill="#81c878"/>'+group(0,27,9,.54,27)+group(0,11,14,.42,-8)+group(0,21,21,.76,14),
  '<g transform="rotate(-16 16 18)"><ellipse cx="15" cy="20" rx="15" ry="6" fill="#be6923"/><ellipse cx="15" cy="18.5" rx="15" ry="6" fill="#ffdf84"/><path d="M6 18Q5 5 13 5Q23 4 24 17Q17 22 6 18" fill="#ffb637"/><path d="M7 13Q15 16 23 11L24 16Q16 21 6 16Z" fill="#1fbc99"/><path d="M9 10Q12 5 17 7" fill="none" stroke="#fff2a9" stroke-width="2"/></g>'+group(1,27,22,.62,23),
  '<path d="M4 11Q15 21 28 11L29 17 15 23 12 31 5 29 9 20 3 18Z" fill="#bd3826"/><path d="M10 18L8 27 13 29 15 19 24 28 29 24 20 16" fill="#ff6741"/><path d="M10 22L14 24M8 25L13 27M21 24L26 20M23 26L28 22" stroke="#ffe091" stroke-width="1.8"/>'+group(2,19,11,.76,19)+group(2,5,16,.34,-45),
  '<path d="M13 21L4 16M27 21L33 16" stroke="#c4814d" stroke-width="2"/><ellipse cx="18" cy="24" rx="10" ry="8" fill="#b5d9ef"/><circle cx="17" cy="23" r="8" fill="#fbffff"/><path d="M10 17Q17 20 24 16M21 18L25 26" stroke="#ed4b39" stroke-width="3.6"/><circle cx="17" cy="12" r="7" fill="#fafbff"/><path d="M14 13L5 15 14 16" fill="#ff8b32"/><path d="M9 10Q15 -3 24 4L26 10Z" fill="#e9534b"/><path d="M10 9Q18 6 25 10" stroke="#c5edff" stroke-width="3" fill="none"/><g fill="#1c2a42"><circle cx="14" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="17" cy="23" r="1.2"/><circle cx="17" cy="27" r="1.2"/></g><circle cx="25" cy="3" r="2.6" fill="white"/>'+group(3,31,13,.34,25)
];
function svg(picture,cls){
  return '<svg class="'+cls+'" aria-hidden="true" viewBox="0 0 38 34">'+picture+'</svg>';
}
function lettering(style,m){
  const i=season(m);
  const painted=svg(paintings[i],'paint');
  const jewel=svg(group(i,19,17,.85,style===0?-15:18),'emblem');
  const specks=svg(group(i,12,20,.39,12)+'<path d="M24 2L26 8 31 10 26 12 24 18 22 12 17 10 22 8Z" fill="currentColor"/>','fleck');
  const date='<span class="digits"><span>2026 年</span> <b>'+m+' 月</b></span>';
  const tail='<svg aria-hidden="true" class="swash" viewBox="0 0 118 10" fill="currentColor"><path d="M0 7Q53 -2 118 4Q51 2 9 10L19 6Z"/><path d="M85 6L98 8 114 5Z"/></svg>';
  const content=[date+jewel,painted+date+tail,jewel+date,specks+date+painted][style];
  return '<span class="stamp s'+style+' '+palette[i]+'">'+content+'</span>';
}
const sheet=document.querySelector('#sheet');
const choose=document.querySelector('#choose');
const styles=document.querySelector('#styles');
let selectedStyle=1, selectedMonth=12;
const letter=i=>'ABCD'[i];
designs.forEach((name,i)=>{
  const b=document.createElement('button');
  b.type='button';
  b.textContent=letter(i);
  b.setAttribute('aria-label',letter(i)+' '+name);
  b.onclick=()=>{selectedStyle=i;refresh()};
  styles.append(b);
});
sheet.innerHTML='<div class="toprow"><span>样式</span>'+seasons.map((s,i)=>'<span class="'+palette[i]+'">'+s+'<small>'+['3 – 5 月','6 – 8 月','9 – 11 月','12 – 2 月'][i]+'</small></span>').join('')+'</div>'+
  designs.map((name,i)=>'<div class="version"><h2><span>'+letter(i)+'</span>'+name+'</h2>'+months.map(m=>
    '<button type="button" data-style="'+i+'" data-month="'+m+'" aria-label="'+name+'，'+seasons[season(m)]+'季">'+lettering(i,m)+'</button>').join('')+'</div>').join('');
for(let m=1;m<=12;m++) choose.add(new Option(m+' 月',m));
function refresh(){
  choose.value=String(selectedMonth);
  document.querySelector('#selection').textContent=designs[selectedStyle];
  for(const [i,button] of [...styles.children].entries())button.setAttribute('aria-pressed',String(i===selectedStyle));
  for(const b of sheet.querySelectorAll('button')){
    const active=Number(b.dataset.style)===selectedStyle&&season(Number(b.dataset.month))===season(selectedMonth);
    b.setAttribute('aria-pressed',String(active));
  }
  const date=document.querySelector('.tp-month');
  if(date){
    date.className='tp-month';
    date.removeAttribute('datetime');
    date.innerHTML=lettering(selectedStyle,selectedMonth);
  }
}
sheet.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  selectedStyle=Number(b.dataset.style);
  selectedMonth=Number(b.dataset.month);
  refresh();
});
choose.onchange=()=>{selectedMonth=Number(choose.value);refresh()};
new MutationObserver(refresh).observe(document.querySelector('#homeTradingPost'),{childList:true});
refresh();
