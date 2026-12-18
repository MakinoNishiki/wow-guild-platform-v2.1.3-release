// Local catalogue only. The catalogue and the model reader may use different client
// builds, so check the model, visual and name before linking any effect to an entry.
export const previewIds=[4,5,6,13];
const $=selector=>document.querySelector(selector);

export function mountIllusions(catalog,track,requested,catalogBuild){
  const panel=$('#enchant'),choices=$('#fx-choices'),host=$('#fx-scene');
  const note=$('#fx-notice'),retry=$('#fx-retry'),toggle=$('#fx-toggle'),pause=$('#fx-pause');
  const rows=previewIds.map(id=>catalog.find(row=>row.id===id)).filter(Boolean);
  const controls=[...panel.querySelectorAll('.fx-control button')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active,viewer,controller,paused=reduced.matches,enabled=true;
  function state(value,text=''){
    panel.dataset.state=value;
    for(const button of controls)button.disabled=value!=='ready';
    retry.hidden=value!=='error';
    note.textContent=text;
  }
  function renderButtons(){
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.textContent=enabled?'附魔开':'附魔关';
    toggle.title=enabled?'关闭附魔，看武器原貌':'开启附魔';
    pause.setAttribute('aria-pressed',String(paused));
    pause.textContent=paused?'播放':'暂停';
    pause.disabled=!enabled||panel.dataset.state!=='ready';
  }
  function choose(id,jump=false,fromLink=false){
    const row=rows.find(r=>r.id===id)||rows[0];
    if(!row)return;
    if(active!==row){
      if(active&&viewer&&!fromLink)track('illusion_switch');
      active=row;
      viewer?.select(row.id);
      for(const button of choices.children)button.setAttribute('aria-pressed',String(+button.dataset.spell===row.id));
      $('#fx-name').textContent=row.name;
      $('#fx-origin').textContent=row.source;
    }
    if(!fromLink){
      history.replaceState(null,'','#/illusions/'+row.id);
      if(!enabled){enabled=true;viewer?.setEffects(true)}
    }
    renderButtons();
    if(jump){
      choices.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    }
  }
  function release(){
    controller?.abort();
    viewer?.destroy();
    viewer=null;
    host.replaceChildren();
  }
  async function start(){
    release();
    controller=new AbortController();
    const {signal}=controller;
    state('loading','正在读取武器与幻象…');
    function failed(){
      if(signal.aborted)return;
      release();
      state('error','无法加载实装预览。仍可在下方查阅幻象来源。');
      track('error');
    }
    try{
      const [data,{createIllusionViewer}]=await Promise.all([
        fetch('illusion-preview.json',{signal}).then(response=>{
          if(!response.ok)throw Error('Missing illusion data');
          return response.json();
        }),
        import('./illusion-viewer.js?v=20261219.250')
      ]);
      if(signal.aborted)return;
      if(data.weapon.id!==2801||data.weapon.name!=='汉娜之刃'||rows.length!==previewIds.length||
        !rows.every(row=>data.illusions.some(fx=>fx.id===row.id&&fx.name===row.name&&
          fx.visualId===row.visualId&&row.models.includes(fx.modelId)&&fx.emitters.length)))throw Error('Client mismatch');
      const scene=await createIllusionViewer({host,data,signal,onError:failed});
      if(signal.aborted){scene.destroy();return}
      viewer=scene;
      viewer.select(active.id);
      viewer.setEffects(enabled);
      viewer.setPaused(paused);
      for(const button of choices.children){
        const canvas=button.querySelector('canvas');
        canvas.hidden=!viewer.paintPreview(+button.dataset.spell,canvas);
      }
      if(signal.aborted)return;
      state('ready');
      renderButtons();
      track('illusion_ready');
      $('#footnote').textContent='图鉴 '+catalogBuild+'　·　实装 '+data.build+'　·　按客户端数据模拟，光效以游戏内为准。';
    }catch{failed()}
  }
  choices.replaceChildren();
  for(const row of rows){
    const button=document.createElement('button');
    button.dataset.spell=row.id;
    const img=new Image(38,38);
    img.alt='';
    img.src='illusions/'+row.icon+'.webp';
    img.onerror=()=>img.hidden=true;
    const title=document.createElement('b');
    title.textContent=row.name;
    const canvas=document.createElement('canvas');
    canvas.width=280;canvas.height=168;canvas.hidden=true;canvas.setAttribute('aria-hidden','true');
    button.append(img,title,canvas);
    button.onclick=()=>choose(row.id);
    const peek=()=>viewer?.preview(row.id,canvas,()=>track('illusion_motion'));
    button.onpointerenter=event=>{if(event.pointerType==='mouse')peek()};
    button.onfocus=()=>{if(button.matches(':focus-visible'))peek()};
    button.onpointerleave=button.onblur=()=>viewer?.preview();
    choices.append(button);
  }
  panel.hidden=false;
  function motionChanged(){
    paused=reduced.matches;
    viewer?.setPaused(paused);
    renderButtons();
  }
  reduced.addEventListener('change',motionChanged);
  choose(requested,false,true);
  toggle.onclick=()=>{
    enabled=!enabled;viewer.setEffects(enabled);renderButtons();track('illusion_compare');
  };
  pause.onclick=()=>{
    paused=!paused;viewer.setPaused(paused);renderButtons();track('illusion_pause');
  };
  $('#fx-in').onclick=()=>{viewer.zoom(.85);track('illusion_camera')};
  $('#fx-out').onclick=()=>{viewer.zoom(1/.85);track('illusion_camera')};
  $('#fx-reset').onclick=()=>{viewer.reset();track('illusion_camera')};
  retry.onclick=start;
  start();
  return {choose,destroy(){
    release();
    reduced.removeEventListener('change',motionChanged);
    panel.hidden=true;
    choices.replaceChildren();
    for(const button of [...controls,retry])button.onclick=null;
  }};
}
