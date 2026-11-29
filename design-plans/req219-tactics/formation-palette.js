/* The same portrait URL is used on the board, in the palette and in exported pictures. */
const FormationPalette = (() => {
  const A = FormationArt;
  const areaNames = {soak:'分摊圈',bubble:'泡罩'};
  const byId = id => document.getElementById(id);
  function portrait(kind) {
    return {name:A.label(kind) || areaNames[kind], src:A.href(kind), color:A.color(kind) || '#ba9860', kind};
  }
  function player(person) {
    const [cls,spec] = (person?.spec || '').split('·');
    const icon = IconMap.specIcon(cls,spec === '狂暴' ? '狂怒' : spec) || IconMap.classIcon(cls);
    return {src:icon ? '../../'+icon : '', color:IconMap.classColor(cls) || '#bea878',kind:'player'};
  }
  function icon(item) {
    const face = document.createElement('span');
    face.className = 'fm-thumb';
    face.dataset.kind = item.kind;
    face.style.setProperty('--rim',item.color);
    if (A.markers.includes(item.kind)) face.classList.add('fm-worldmark');
    if (item.src) {
      const image = new Image();
      image.alt = '';
      image.draggable = false;
      image.src = item.src;
      face.append(image);
    } else if (item.kind === 'player') face.textContent='?';
    return face;
  }
  function tile(item, attr, id, compact) {
    const btn = document.createElement('button');
    btn.type='button';
    btn.className='fm-tile';
    btn.dataset[attr]=id;
    btn.draggable=true;
    btn.title=item.name+' · 拖动或点击放置';
    btn.setAttribute('aria-label',item.name);
    btn.append(icon(item));
    if (!compact) {
      const label = document.createElement('span');
      label.className='fm-tile-name';
      label.textContent=item.name;
      btn.append(label);
    }
    return btn;
  }
  function showTray(show) {
    byId('fm-bench').hidden=!show;
    byId('fm-enemies').hidden=show;
    byId('fm-enemies-tab').setAttribute('aria-pressed',String(!show));
    byId('fm-bench-tab').setAttribute('aria-pressed',String(show));
  }
  function mount(board,{arm,drop,canEdit}) {
    const types = {palette:'application/x-wowbutler-scene-kind',tray:'application/x-wowbutler-unit'};
    byId('fm-enemies').replaceChildren(...A.enemies.map(k=>tile(portrait(k),'palette',k,false)));
    byId('fm-markers').replaceChildren(...A.markers.map(k=>tile(portrait(k),'palette',k,true)));
    byId('fm-areas').replaceChildren(...Object.keys(areaNames).map(k=>tile({...portrait(k),name:areaNames[k]},'palette',k,true)));
    byId('fm-enemies-tab').onclick=()=>showTray(false);
    byId('fm-bench-tab').onclick=()=>showTray(true);
    const targets=['fm-markers','fm-areas','fm-enemies','fm-tray'].map(byId);
    for (const target of targets) {
      target.onclick = e => {
        const btn = e.target.closest('.fm-tile');
        if (btn && canEdit()) arm(btn.dataset.palette,btn.dataset.tray);
      };
      target.ondragstart = e => {
        const btn = e.target.closest('.fm-tile');
        if (!btn || !canEdit()) { e.preventDefault(); return; }
        const source = btn.dataset.palette ? 'palette':'tray';
        e.dataTransfer.setData(types[source],btn.dataset[source]);
        e.dataTransfer.effectAllowed = source==='palette' ? 'copy':'move';
        board.classList.add('fm-drop-ready');
      };
      target.ondragend=()=>board.classList.remove('fm-drop-ready');
    }
    board.ondragover = e => {
      if (canEdit() && Object.values(types).some(v=>e.dataTransfer.types.includes(v))) e.preventDefault();
    };
    board.ondrop = e => {
      board.classList.remove('fm-drop-ready');
      if (!canEdit()) return;
      for (const [source,type] of Object.entries(types)) {
        const id = e.dataTransfer.getData(type);
        if (!id || !targets.some(t=>Array.from(t.children).some(b=>b.dataset[source]===id))) continue;
        e.preventDefault();
        drop(source==='palette' ? id : null,source==='tray' ? id : null,e);
        break;
      }
    };
    return {
      showTray,
      waiting(items) {
        byId('fm-count').textContent=items.length;
        byId('fm-tray').replaceChildren(...items.map(item=>tile(item,'tray',item.id,false)));
        if (!items.length) byId('fm-tray').textContent='本步单位均已摆放。';
      },
      active(kind,id) {
        for (const t of targets) for (const b of t.children)
          b.setAttribute('aria-pressed',String(!!(kind && b.dataset.palette===kind || id && b.dataset.tray===id)));
      }
    };
  }
  return {mount,player,portrait,icon};
})();
