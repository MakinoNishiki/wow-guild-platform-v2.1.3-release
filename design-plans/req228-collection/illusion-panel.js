import {asset} from './quick.js?v=20261227.3';
const $=selector=>document.querySelector(selector);

// Builds can differ. Never infer an effect from a shared model or a similar name.
function verifiedRows(catalog,data){
  const {weapon,illusions}=data;
  if(weapon?.id!==2801||weapon.name!=='汉娜之刃'||!Array.isArray(illusions)||
    !illusions.length||illusions.length>40)throw Error('Invalid preview pack');
  const seen=new Set();
  const rows=illusions.map(fx=>{
    const row=catalog.find(r=>r.id===fx.id);
    if(!row||seen.has(row.id)||fx.name!==row.name||fx.visualId!==row.visualId||
      row.models.length!==1||row.models[0]!==fx.modelId||row.kits.length||
      !Array.isArray(fx.emitters)||(!fx.emitters.length&&!(Array.isArray(fx.meshes)&&fx.meshes.length)))
      throw Error('Client mismatch');
    seen.add(row.id);
    return row;
  });
  for(const fx of data.deferred||[]){
    const row=catalog.find(r=>r.id===fx.id);
    if(!row||seen.has(fx.id)||fx.name!==row.name||fx.visualId!==row.visualId||
      !Array.isArray(fx.models)||!fx.models.every(id=>row.models.includes(id))||
      (row.kits.length?!row.kits.includes(fx.kitId):fx.kitId||!fx.models.length))throw Error('Composite mismatch');
    seen.add(fx.id);
    rows.push(row);
  }
  return rows.sort((a,b)=>a.id-b.id);
}

export function mountIllusions(catalog,track,requested,catalogBuild,onChange,quick=false){
  const panel=$('#enchant'),choices=$('#fx-choices'),host=$('#fx-scene');
  const note=$('#fx-notice'),retry=$('#fx-retry'),toggle=$('#fx-toggle'),pause=$('#fx-pause');
  const controls=[...panel.querySelectorAll('.fx-control button')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width:740px)');
  const footnote=$('#footnote').textContent;
  let rows=[],active,viewer,controller,paused=reduced.matches,enabled=true;
  let thumbnails,hovered,selection=0,retryChoice;
  const timers=new Map();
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
    const still=viewer?.isStatic(active?.id);
    if(still)pause.removeAttribute('aria-pressed');
    else pause.setAttribute('aria-pressed',String(paused));
    pause.textContent=still?'静态':paused?'播放':'暂停';
    pause.title=still?'拖动武器查看不同角度的边缘光':'';
    pause.disabled=still||!enabled||panel.dataset.state!=='ready';
  }
  function reveal(){
    const button=choices.querySelector('[aria-pressed="true"]');
    if(!button)return;
    // Scroll only the picker. Loading a URL must not drag the whole page up.
    const offset=button.getBoundingClientRect().top-choices.getBoundingClientRect().top;
    if(offset<0)choices.scrollTop+=Math.floor(offset);
    else if(offset+button.offsetHeight>choices.clientHeight)
      choices.scrollTop+=Math.ceil(offset+button.offsetHeight-choices.clientHeight);
    return button;
  }
  const resize=new ResizeObserver(reveal);
  resize.observe(choices);
  async function choose(id,jump=false,fromLink=false){
    if(!viewer){if(fromLink)requested=id;return}
    const alias=fromLink&&catalog.find(r=>r.id===id);
    const found=rows.find(r=>r.id===id)||(alias&&rows.find(r=>r.visualId===alias.visualId&&r.name===alias.name));
    if(!found&&!fromLink)return;
    const row=found||rows.find(r=>r.id===4)||rows[0];
    const token=++selection;
    retryChoice=null;
    delete panel.dataset.extra;
    retry.hidden=true;
    const loading=viewer.prepare(row.id);
    if(loading){
      panel.dataset.extra='loading';
      note.textContent='正在加载「'+row.name+'」…';
      try{await loading}
      catch{
        if(selection!==token)return;
        // A bad shared URL bundle must not disable the other 82 choices.
        if(!active)await choose(undefined,false,true);
        if(!active||!viewer)return;
        panel.dataset.extra='error';
        note.textContent='「'+row.name+'」加载失败，仍展示「'+active.name+'」。';
        retry.hidden=false;
        retryChoice=()=>choose(row.id,jump,fromLink);
        track('error');
        return;
      }
      if(selection!==token)return;
      delete panel.dataset.extra;
    }
    note.textContent='';
    if(!viewer.select(row.id))return;
    requested=row.id;
    if(active!==row){
      if(active&&!fromLink)track('illusion_switch');
      active=row;
      for(const button of choices.children)button.setAttribute('aria-pressed',String(+button.dataset.spell===row.id));
      $('#fx-name').textContent=row.name;
      $('#fx-origin').textContent=row.caption;
      $('#fx-origin').title=row.caption;
    }
    const notice=$('#catalog-notice');
    if(!fromLink||found&&id!==found.id){
      notice.hidden=true;
      history.replaceState(null,'','#/illusions/'+row.id);
    }else if(id&&!found){
      history.replaceState(null,'','#/illusions');
      notice.textContent='链接中的幻象暂不支持实装，当前展示「'+row.name+'」。';
      notice.hidden=false;
    }
    if(!enabled){enabled=true;viewer.setEffects(true)}
    renderButtons();
    const button=reveal();
    if(button)paint(button);
    if(jump){
      button.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    }
  }
  function paint(button){
    const canvas=button.querySelector('canvas');
    if(!viewer||compact.matches||!canvas.hidden)return;
    try{
      // Full-resolution downloads are reserved for selection, hover or focus.
      canvas.hidden=!viewer.paintPreview(+button.dataset.spell,canvas);
    }
    catch{canvas.hidden=true} // A failed miniature still has its icon and name.
  }
  function stopPreview(){
    hovered=null;
    viewer?.preview();
  }
  function populate(signal){
    thumbnails=new IntersectionObserver(entries=>{
      if(signal.aborted)return;
      for(const {target,isIntersecting} of entries){
        clearTimeout(timers.get(target));
        timers.delete(target);
        if(isIntersecting)timers.set(target,setTimeout(()=>{timers.delete(target);paint(target)},160));
        else if(target===hovered)stopPreview();
      }
    });
    for(const row of rows){
      const button=document.createElement('button');
      button.dataset.spell=row.id;
      const img=new Image(38,38);
      img.alt='';
      img.loading='lazy';
      img.src=asset('illusions/'+row.icon+'.webp');
      img.onerror=()=>img.hidden=true;
      const title=document.createElement('b');
      title.textContent=row.name;
      const canvas=document.createElement('canvas');
      canvas.width=280;canvas.height=168;canvas.hidden=true;canvas.setAttribute('aria-hidden','true');
      button.append(img,title,canvas);
      button.onclick=()=>choose(row.id);
      const peek=async()=>{
        if(compact.matches||!viewer)return;
        hovered=button;
        try{await viewer.prepare(row.id)}catch{return}
        if(!viewer||hovered!==button)return;
        if(canvas.hidden)canvas.hidden=!viewer.paintPreview(row.id,canvas);
        if(viewer.isStatic(row.id))return;
        viewer.preview(row.id,canvas,()=>track('illusion_motion'));
      };
      button.onpointerenter=event=>{if(event.pointerType==='mouse')peek()};
      button.onfocus=()=>{if(button.matches(':focus-visible'))peek()};
      button.onpointerleave=button.onblur=()=>{
        if(hovered===button)stopPreview();
      };
      choices.append(button);
      thumbnails.observe(button);
    }
  }
  function release(){
    selection++;
    retryChoice=null;
    delete panel.dataset.extra;
    for(const timer of timers.values())clearTimeout(timer);
    timers.clear();
    controller?.abort();
    thumbnails?.disconnect();
    viewer?.destroy();
    viewer=active=hovered=null;
    rows=[];
    host.replaceChildren();
    choices.replaceChildren();
    $('#fx-name').textContent=$('#fx-origin').textContent=$('#fx-origin').title='';
  }
  async function start(){
    release();
    controller=new AbortController();
    const {signal}=controller;
    state('loading','正在读取武器与幻象…');
    function failed(){
      if(signal.aborted)return;
      const wasReady=panel.dataset.state==='ready';
      release();
      $('#footnote').textContent=footnote;
      state('error','无法加载实装预览。仍可在下方查阅幻象来源。');
      if(wasReady)onChange([]);
      track('error');
    }
    try{
      const [data,{createIllusionViewer}]=await Promise.all([
        fetch(asset(quick?'illusions/first.json':'illusion-preview.json'),{signal}).then(response=>{
          if(!response.ok)throw Error('Missing illusion data');
          return response.json();
        }),
        import('./illusion-viewer.js?v=20261227.3')
      ]);
      if(signal.aborted)return;
      const verified=verifiedRows(catalog,data);
      const scene=await createIllusionViewer({host,data,signal,onError:failed});
      if(signal.aborted){scene.destroy();return}
      rows=verified;
      viewer=scene;
      viewer.setPaused(paused);
      populate(signal);
      await choose(requested,false,true);
      if(signal.aborted)return;
      if(!active)throw Error('Missing preview');
      state('ready',retryChoice?note.textContent:'');
      if(retryChoice)retry.hidden=false;
      renderButtons();
      onChange(rows);
      track('illusion_ready');
      $('#footnote').textContent='图鉴 '+catalogBuild+'　·　实装 '+data.build+'　·　按客户端数据模拟，光效以游戏内为准。';
    }catch{failed()}
  }
  panel.hidden=false;
  function motionChanged(){
    paused=reduced.matches;
    viewer?.setPaused(paused);
    renderButtons();
  }
  function layoutChanged(){
    stopPreview();
    // Re-observe in case a hidden narrow-screen canvas is still in view.
    if(!compact.matches&&viewer)for(const button of choices.children){
      thumbnails.unobserve(button);
      thumbnails.observe(button);
    }
  }
  compact.addEventListener('change',layoutChanged);
  reduced.addEventListener('change',motionChanged);
  toggle.onclick=()=>{
    enabled=!enabled;viewer.setEffects(enabled);renderButtons();track('illusion_compare');
  };
  pause.onclick=()=>{
    paused=!paused;viewer.setPaused(paused);renderButtons();track('illusion_pause');
  };
  $('#fx-in').onclick=()=>{viewer.zoom(.85);track('illusion_camera')};
  $('#fx-out').onclick=()=>{viewer.zoom(1/.85);track('illusion_camera')};
  $('#fx-reset').onclick=()=>{viewer.reset();track('illusion_camera')};
  retry.onclick=()=>retryChoice?retryChoice():start();
  start();
  return {choose,destroy(){
    release();
    resize.disconnect();
    compact.removeEventListener('change',layoutChanged);
    reduced.removeEventListener('change',motionChanged);
    panel.hidden=true;
    for(const button of [...controls,retry])button.onclick=null;
  }};
}
