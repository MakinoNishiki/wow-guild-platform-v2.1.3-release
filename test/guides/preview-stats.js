// Local comparison only. No attributes are introduced by this view.
(() => {
  if (!window.WBGuidePreview || location.hostname!=='127.0.0.1') return;
  const bar=document.querySelector('#wbg-preview>div');
  const symbols={
    '基础冷却':'<img src="/assets/icons/terms/cooldown.svg" alt="">',
    '施法距离':'<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/>',
    '充能上限':'<path d="M7 4 2 12l5 8 5-8z" fill="#345979"/><path d="m16 3-5 9 5 9 5-9z" fill="#5996bd"/><path d="m16 7-2.5 5 2.5 4"/>',
    '每次恢复':'<path d="M4 10a8.2 8.2 0 1 1 1.2 7M3 5v6h6"/><path d="M12 7v5l3.5 2"/>'
  };
  const icons=[];
  for(const field of document.querySelectorAll('.wt-facts dt')){
    const key=field.textContent,shape=symbols[key];
    if(!shape)continue;
    field.style.minWidth='76px'; // Keep the numbers anchored when comparing the two states.
    const icon=document.createElement('span');
    icon.setAttribute('aria-hidden','true');
    icon.innerHTML=key==='基础冷却'?shape:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>';
    icon.style.cssText='display:inline-flex;vertical-align:-4px;margin-right:5px;color:'+
      ({施法距离:'#92d9df',充能上限:'#a6dafe',每次恢复:'#e9c580'}[key]||'inherit');
    const n=key==='基础冷却'?20:17;
    icon.firstChild.setAttribute('width',n);icon.firstChild.setAttribute('height',n);
    if(n===20)icon.style.margin='-2px 4px -1px -2px';
    field.prepend(icon);
    icons.push(icon);
  }
  const toggle=document.createElement('button');
  toggle.type='button';
  function show(enabled){
    toggle.textContent=enabled?'隐藏属性图标':'显示属性图标';
    toggle.setAttribute('aria-pressed',String(enabled));
    for(const icon of icons)icon.style.display=enabled?'inline-flex':'none';
  }
  show(true);
  toggle.onclick=()=>show(toggle.getAttribute('aria-pressed')!=='true');
  const next=document.createElement('a'),leap=location.pathname.includes('/6544/');
  next.href='/library/terms/spell/'+(leap?'109132':'6544')+'/?review=stats';
  next.textContent=(leap?'滚地翻':'英勇飞跃')+' →';
  bar.querySelector('span').after(toggle,next);
})();
