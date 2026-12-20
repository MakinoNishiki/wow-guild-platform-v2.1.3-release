'use strict';
window.GuideFraming=(host,onPreview,onSave)=>{
 host.innerHTML='<div id="cropStage" hidden><div id="cropFrame" tabindex="0" role="group" aria-label="封面取景框，方向键移动，加减键放大缩小选区">'+
  ['nw','ne','se','sw'].map(c=>'<i data-corner="'+c+'"></i>').join('')+'</div></div>'+
  '<div class="line"><small id="slot"></small><button id="fit">重置此处</button></div>'+
  '<small id="cropHelp">拖四角缩放，拖框内移动。各位置独立保存。</small>';
 const $=s=>host.querySelector(s),stage=$('#cropStage'),frame=$('#cropFrame');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 let key,art,slot,data,crop,drag,ratio,fit;
 function draw(show=false){
  const {x,y,w,h}=crop;
  Object.assign(frame.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});
  const size=Math.round(w*art.naturalWidth)+' × '+Math.round(h*art.naturalHeight);
  $('#slot').textContent=({home:'首页 16∶9',guides:'专区 3∶2',mine:'收藏夹 1∶1'})[slot]+' · '+size;
  if(show)onPreview(slot,crop);
 }
 function load(){
  if(!art?.naturalWidth||!art.naturalHeight)return;
  stage.hidden=false;
  ratio=({home:16/9,guides:1.5,mine:1})[slot]*art.naturalHeight/art.naturalWidth;
  const w=Math.min(1,ratio),h=w/ratio;
  fit={w,h,x:(1-w)*((data.crop?.[slot]??(data.cover?50:100))/100),y:(1-h)*((data.crop?.[slot+'Y']??50)/100)};
  crop=data.frames?.[slot]||fit;
  draw();
 }
 function render(a,place,img){
  data=a;
  const k=img?.dataset.photo||img?.src;
  host.hidden=!k;
  if(!k){key='';return;}
  if(key===k&&place===slot&&!drag){if(!stage.hidden)load();return;}
  slot=place;drag=null;
  if(k!==key){
   key=k;stage.hidden=true;
   art?.remove();
   art=document.createElement('img');art.draggable=false;art.alt='取景原图';art.onload=load;
   stage.prepend(art);
   if(img.dataset.photo){art.dataset.photo=k;GuideMedia.hydrate(stage);}
   else art.src=k;
  }
  load();
 }
 function move(c,x,y){
  crop={...c,x:clamp(c.x+x,0,1-c.w),y:clamp(c.y+y,0,1-c.h)};
  draw(true);
 }
 function resize(c,corner,dx,dy){
  const west=corner.includes('w'),north=corner.includes('n');
  const x=west?c.x+c.w:c.x,y=north?c.y+c.h:c.y;
  const delta=Math.abs(dx)>=Math.abs(dy*ratio)?dx*(west?-1:1):dy*ratio*(north?-1:1);
  const w=clamp(c.w+delta,fit.w*.15,Math.min(west?x:1-x,(north?y:1-y)*ratio)),h=w/ratio;
  crop={w,h,x:west?x-w:x,y:north?y-h:y};
  draw(true);
 }
 frame.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  e.preventDefault();
  frame.focus({preventScroll:true});frame.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,crop,x:e.clientX,y:e.clientY,corner:e.target.dataset.corner,bounds:stage.getBoundingClientRect()};
 };
 frame.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {x,y,bounds,corner,crop:c}=drag;
  const dx=(e.clientX-x)/bounds.width,dy=(e.clientY-y)/bounds.height;
  if(corner)resize(c,corner,dx,dy);
  else if(c.w>.98&&c.h>.98){
   // An old focal point can fill the whole image. Make room on the first real drag.
   if(Math.hypot(dx*bounds.width,dy*bounds.height)<3)return;
   move({x:c.x+c.w*.05,y:c.y+c.h*.05,w:c.w*.9,h:c.h*.9},dx,dy);
  }else move(c,dx,dy);
 };
 frame.onpointerup=frame.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const changed=drag.crop!==crop;
  drag=null;if(changed)onSave();
 };
 frame.onkeydown=e=>{
  const key=e.key,step=e.shiftKey ? .05 : .01;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)){
   move(crop,({ArrowLeft:-step,ArrowRight:step})[key]||0,({ArrowUp:-step,ArrowDown:step})[key]||0);
  }else if(['+','=','-'].includes(key)){
   const w=clamp(crop.w+(key==='-'?-1:1)*fit.w*.05,fit.w*.15,fit.w),h=w/ratio;
   move({...crop,w,h},(crop.w-w)/2,(crop.h-h)/2);
  }else return;
  e.preventDefault();onSave();
 };
 $('#fit').onclick=()=>{if(fit){crop=fit;draw(true);onSave();}};
 return render;
};
