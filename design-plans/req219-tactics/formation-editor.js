(function formationEditor() {
  'use strict';
  const M = TacticsFormation;
  const el = (id) => document.getElementById(id);
  const board = el('fm-board');
  el('fm-open-log').onclick=()=>{
    const section=el('fm-log-reference').querySelector('details');
    if(!section) return;
    section.open=true;
    section.querySelector('summary').focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
  };
  const esc = (value) =>
    String(value ?? '').replace(
      /[<>&"']/g,
      (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const opt = (v, label) => `<option value="${esc(v)}">${esc(label)}</option>`;
  const impactNames = { first: '第一击', second: '第二击', hold: '留守首领' };
  const S = FormationScene;
  const sizeOf = id => TacticsFormationFloor.rangeRadius(st.template.pieces[id]?.kind,step);
  const handleX = (id, x) => sizeOf(id) ? Math.max(76,Math.min(884,x + (x < 480 ? -1 : 1)*sizeOf(id)*.78)) : x;
  const handleY = (id, y) => sizeOf(id) ? Math.max(34, y - sizeOf(id)*.63) : y;
  let st,
    draft,
    preset,
    applyPeople,
    step = 'pull',
    unit = 'p1',
    drag;
  let placing = false, newKind = null, peopleBySlot = {}, paintEggs, children = new Map();
  let linkLayer, linksByStep, endpointById;
  let skin = TacticsFormationFloor.preferred();
  let chapter='opening', steps=M.steps, lastStep=steps.length-1, roles;
  const chapters=FormationStages.chapters;
  for (const [key,c] of Object.entries(chapters)) el('fm-chapter').add(new Option(c.name,key));
  function selectChapter(key) {
    chapter=key; steps=chapters[key].steps || M.steps; lastStep=steps.length-1;
    el('fm-seek').max=lastStep; el('fm-chapter').value=key;
  }
  el('fm-chapter').onchange=e=>{FormationStages.selected.set(preset,e.target.value);selectChapter(e.target.value);
    const saved=FormationStages.selectedSteps.get(preset+'|'+chapter);
    editStep(Math.max(0,steps.findIndex(([id])=>id===saved)));};
  const isOpening=()=>chapter==='opening';
  const stepDuration = 2300;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let cursor = 0, raf = null, playbackNodes = null;
  const slot = () => st.template.slots.find((s) => s.id === unit);
  const frame = () => st.template.frames[step];
  const camera = FormationCamera.mount(board,{
    tools:el('fm-camera'),facing:el('fm-facing'),isPlacing:()=>placing,
    onFacing(angle) {
      frame().facings[unit]=angle; changed('已保存本步朝向到草稿。'); refresh();
    }
  });
  el('fm-seek').max=lastStep;
  function visible(id, phase) {
    if (isOpening() && FormationEggs.pickedUp(st.template,st.assigned,id,phase,pos)) return false;
    if (Object.hasOwn(st.template.frames[phase].positions, id) || st.template.pieces[id]?.at) return true;
    return !!M.markAt(st.template,phase,id);
  }
  const labelOf = s => isOpening()?M.slotLabel(s,st.template):FormationStages.job(st.template,step,s,roles);
  function pos(id, phase) {
    if (S.isOffspring(st.template.pieces,id)) {
      if(!isOpening())return null;
      const active=phase===step ? children : FormationEggs.offspring(st.template,st.assigned,phase,pos);
      if (!isOpening() || !active.has(id)) return null;
      const authored=st.template.frames[phase].positions;
      return Object.hasOwn(authored,id) ? authored[id] : active.get(id).at;
    }
    const s = st.template.slots.find(v=>v.id===id);
    return s ? M.slotAt(st.template,phase,s,peopleBySlot,roles) : M.markAt(st.template,phase,id);
  }
  function message(text) {
    st.notice = text;
    el('fm-status').textContent = text;
  }
  function changed(text) {
    st.dirty = true;
    if (text) message(text);
    el('fm-save').textContent = '保存本机方案 *';
  }
  const defs = '<defs><clipPath id="fm-portrait"><circle r="13"/></clipPath></defs>';
  function draw() {
    const t = st.template;
    const persons = new Map(draft.people.map((p) => [p.name, p]));
    peopleBySlot = Object.fromEntries(t.slots.map(row => [row.id, persons.get(st.assigned[row.id])]));
    roles=M.stageRoles(t,peopleBySlot);
    children=isOpening()?FormationEggs.offspring(t,st.assigned,step,pos):new Map();
    if (unit.startsWith('hatch-') && !children.has(unit)) setSelection('p1');
    const s = slot();
    const pieces = [];
    for (const [id,piece] of Object.entries(t.pieces)) {
      const [x, y] = pos(id,step) || [0,0];
      const egg = piece.kind === 'egg';
      const badge=FormationLinks.badge(id);
      let caption = piece.label;
      if (isOpening() && (id === 'first' || id === 'second')) {
        const phase = step === 'first' || step === 'second' ? step : id;
        const tail = pos('tail',phase), ring = pos(id,phase);
        if (tail && ring) {
          const side = (tail[0]-480)*(ring[1]-tail[1])-(tail[1]-370)*(ring[0]-tail[0]);
          if (Math.abs(side)>1) caption += side>0 ? ' · 面尾右' : ' · 面尾左';
        }
      }
      const tint = id === 'second' ? '#90d7df' : FormationArt.color(piece.kind) || '#eaca87';
      if (sizeOf(id))
        pieces.push(
          `<circle data-ring="${id}" cx="${x}" cy="${y}" r="${sizeOf(id)}" fill="${tint}" fill-opacity=".09" stroke="${tint}" stroke-dasharray="6 5" opacity=".8" pointer-events="none"/>`,
        );
      const href = FormationArt.href(piece.kind);
      const isMarker = FormationArt.markers.includes(piece.kind);
      let shape;
      if (isMarker) shape = `<image x="-15" y="-15" width="30" height="30" href="${esc(href)}"/>`;
      else if (href) shape = `<circle r="15" fill="#172326" stroke="${tint}" stroke-width="2.4"/><image x="-13" y="-13" width="26" height="26" clip-path="url(#fm-portrait)" href="${esc(href)}"/>`;
      else shape = `<circle r="9" fill="#302d23" stroke="${tint}" stroke-width="2"/><circle r="3" fill="${tint}"/>`;
      if(chapter==='halls' && badge) shape += '<text x="0" y="4" text-anchor="middle" fill="#fff4bf" stroke="#1a1b12" stroke-width="3" paint-order="stroke" font-size="15" font-weight="bold">'+badge+'</text>';
      // Ranges use an offset label so their handle remains reachable when the group stacks in the centre.
      pieces.push(`<g data-unit="${id}" transform="translate(${handleX(id,x)} ${handleY(id, y)})" class="fm-map-unit ${unit === id ? 'fm-selected' : ''}">
        <title>${esc(caption)} · 可拖动</title><circle r="19" class="fm-hit"/>${shape}${badge || egg || (isMarker && unit !== id) ? '' : `<text class="fm-map-label" y="${piece.kind === 'boss' && y<40 ? 30 : -18}">${esc(caption)}</text>`}</g>`);
    }
    for (const player of [...t.slots.filter((p) => p !== s), ...(s ? [s] : [])]) {
      const [x, y] = pos(player.id,step) || [0,0];
      const name = st.assigned[player.id],
        person = persons.get(name);
      const [cls, spec] = (person?.spec || '').split('·');
      const icon = IconMap.specIcon(cls, spec === '狂暴' ? '狂怒' : spec) || IconMap.classIcon(cls);
      const tint = IconMap.classColor(cls) || '#c8bd9a';
      const short = name ? name.split('-')[0] : '空位';
      pieces.push(`<g data-unit="${player.id}" transform="translate(${x} ${y})" class="fm-map-unit ${player === s ? 'fm-selected' : ''}">
        <title>${esc(name || '待补位')} · ${esc(labelOf(player))}</title><circle r="19" class="fm-hit"/>
        <circle r="15" fill="#172326" stroke="${tint}" stroke-width="2.4"/>${icon ? `<image x="-13" y="-13" width="26" height="26" clip-path="url(#fm-portrait)" href="../../${icon}"/>` : `<text y="4" class="fm-number">${player.id.slice(1)}</text>`}
        <text data-stage-duty="" y="-21" class="fm-map-label"></text>
        <image data-stage-carry="${player.id}" href="art/formation/egg.jpg" x="6" y="3" width="18" height="18" style="display:none"/>
        <text y="28" class="fm-map-label">${esc([...short].slice(0, player === s || step === 'pickup' ? 6 : 3).join(''))}</text></g>`);
    }
    board.innerHTML = defs + '<g id="fm-terrain">' + TacticsFormationFloor.layer(skin,'fm-',step,t) + '</g>' + pieces.join('');
    board.dataset.floorStep=step;
    paintEggs=isOpening()?FormationEggs.create(board,t,st.assigned):null;
    const selectedChild=board.querySelector('[data-egg-outcome][data-unit="'+unit+'"]');
    if (selectedChild) selectedChild.classList.add('fm-selected');
    camera.decorate();
    if (chapter==='halls' || chapter==='ascent') {
      for (const token of board.querySelectorAll('g[data-unit]')) {
        const glyph=document.createElementNS('http://www.w3.org/2000/svg','g');
        const kind=t.pieces[token.dataset.unit]?.kind;
        glyph.setAttribute('transform','scale('+(chapter==='ascent'?'.74':kind==='doomEgg'?'.63':'.45')+')');
        glyph.append(...token.childNodes);token.append(glyph);
      }
    }
    const terrain=el('fm-terrain');
    FormationLogReference.decorateBoard(board,step);
    linkLayer=['halls','ascent'].includes(chapter)?FormationLinks.create(board,terrain,t.slots):null;
    linksByStep=linkLayer?Object.fromEntries(steps.map(([id])=>[id,FormationLinks.assignments(t,id,roles,st.assigned)])):null;
    if(chapter==='ascent') board.insertAdjacentHTML('beforeend','<g id="fm-shard-overview" pointer-events="none">'+FormationShards.overview(t,step)+'</g>');
    const terrainImage = board.querySelector('#fm-terrain image');
    if (terrainImage) terrainImage.addEventListener('error', () => {
      skin = 'tactical';
      updateSkin();
      message('游戏场景未能载入，已显示同位置的战术底图。');
    }, { once: true });
    // Cache both DOM references and actual edited endpoints once per preview.
    playbackNodes = Array.from(board.querySelectorAll('[data-unit]:not([data-egg-outcome]),[data-ring]'), node => {
      const id = node.dataset.unit || node.dataset.ring;
      const player = t.slots.find(s => s.id === id);
      const positions = steps.map(([phase]) => pos(id,phase));
      return { node, id, player, badge:node.querySelector('[data-stage-carry]'), duty:node.querySelector('[data-stage-duty]'), ring: !!node.dataset.ring, positions };
    });
    endpointById=new Map(playbackNodes.filter(n=>!n.ring).map(n=>[n.id,n.positions]));
    paint(cursor);
  }
  function setSelection(id) {
    unit = id;
    el('fm-unit').value = id;
  }
  function updateGeometry() {
    const i = steps.findIndex(([phase]) => phase === step);
    for (const entry of playbackNodes) {
      entry.positions[i] = pos(entry.id,step);
    }
    paint(cursor);
  }
  function paint(value) {
    const a = Math.floor(value), b = Math.min(a + 1, lastStep);
    const u = value - a;
    const differentTile=chapter==='ascent' && st.template.stageOptions.tiles[a]!==st.template.stageOptions.tiles[b];
    const blend = (reducedMotion.matches || differentTile) ? Number(u >= .5) : u * u * (3 - 2 * u);
    const phase = steps[a][0], next = steps[b][0];
    const shown=blend>=.5?next:phase;
    const heat=board.querySelector('[data-log-overlay]');
    if(heat) heat.style.display=phase==='clutch' && (phase===next || u===0) ? '' : 'none';
    if (chapter==='ascent' && board.dataset.floorStep!==shown){
      el('fm-terrain').innerHTML=TacticsFormationFloor.layer(skin,'fm-',shown,st.template);
      board.dataset.floorStep=shown;
      el('fm-shard-overview').innerHTML=FormationShards.overview(st.template,shown);
    }
    for (const {node, id, player, badge,duty,ring, positions} of playbackNodes) {
      if(badge && !isOpening()){
        const carry=FormationStages.carry(st.template,shown,player,roles);
        badge.style.display=carry?'':'none';if(carry)badge.setAttribute('href',FormationArt.href(carry));
        const label=carry==='doomEgg'?roles.halls[id].duty:'';
        if(duty.textContent!==label)duty.textContent=label;
      }
      const start = positions[a], end = positions[b];
      const aVisible = start && (player || visible(id,phase)), bVisible = end && (player || visible(id,next));
      const alpha = Number(!!aVisible)*(1-blend) + Number(!!bVisible)*blend;
      node.style.display = alpha === 0 ? 'none' : '';
      if (!alpha) continue;
      const from = start || end, to = end || start;
      const x = from[0] + (to[0] - from[0]) * blend, y = from[1] + (to[1] - from[1]) * blend;
      node.style.opacity = alpha * (ring ? (phase === id ? 1 : .6) : 1);
      if (ring) {
        node.setAttribute('cx', x);
        node.setAttribute('cy', y);
      } else {
        node.setAttribute('transform', `translate(${handleX(id,x)} ${handleY(id, y)})`);
      }
    }
    if(linkLayer) {
      const point=id=>{
        const samples=endpointById.get(id), start=samples?.[a], end=samples?.[b];
        if(!(blend<.5?start:end)) return null;
        if(!start || !end) return start || end;
        return [start[0]+(end[0]-start[0])*blend,start[1]+(end[1]-start[1])*blend];
      };
      linkLayer.render(linksByStep[shown],point,st.template.pieces,unit);
    }
    camera.stage(st.template,shown,roles.halls);
    camera.paint(st.template,steps,a,b,blend);
    paintEggs?.(reducedMotion.matches ? Math.round(value) : value,pos);
  }
  function updatePlayer() {
    const from = Math.floor(cursor), to = Math.ceil(cursor);
    const label = from === to ? steps[from][1] : steps[from][1] + ' → ' + steps[to][1];
    el('fm-progress').textContent = label;
    el('fm-seek').value = cursor;
    el('fm-seek').setAttribute('aria-valuetext', label);
    el('fm-play').textContent = raf !== null ? '暂停推演' : cursor === lastStep ? '重新播放' : cursor ? '继续播放' : '播放站位变化';
    const previewing = raf !== null || from !== to;
    camera.preview(previewing);
    el('fm-image').disabled = previewing;
    el('fm-variant').disabled = previewing;
    for (const selector of ['#fm-detail','.fm-palette','.fm-manage','#fm-side-settings','#fm-markers','#fm-areas']) document.querySelector(selector).inert = previewing;
    el('fm-unit').disabled = previewing;
    board.classList.toggle('fm-previewing', previewing);
    el('fm-order').textContent = from !== to && raf === null
      ? `已暂停。点「${steps[from][1]}」或「${steps[to][1]}」可调整该步落点。`
      : FormationStages.instruction(st.template,steps[to]);
    for (const btn of el('fm-steps').children) btn.setAttribute('aria-pressed', String(btn.dataset.step === steps[from][0]));
  }
  function pause() {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
  }
  function editStep(index) {
    pause();
    cancelPlacement();
    cursor = index;
    step = steps[index][0];
    FormationStages.selectedSteps.set(preset+'|'+chapter,step);
    refresh();
  }
  function seek(value) {
    cursor = Math.max(0, Math.min(lastStep, value));
    if (Number.isInteger(cursor)) {
      step = steps[cursor][0];
      FormationStages.selectedSteps.set(preset+'|'+chapter,step);
      if (raf === null) { refresh(); return; }
    }
    paint(cursor);
    updatePlayer();
  }
  el('fm-seek').oninput = e => {
    pause();
    seek(Number(e.target.value));
  };
  el('fm-play').onclick = () => {
    if (raf !== null) {
      pause();
      updatePlayer();
      return;
    }
    cancelPlacement();
    const start = cursor === lastStep ? 0 : cursor;
    const time = performance.now();
    function tick(now) {
      const next = start + (now - time) / stepDuration;
      if (next >= lastStep) { editStep(lastStep); return; }
      raf = requestAnimationFrame(tick);
      seek(next);
    }
    raf = requestAnimationFrame(tick);
    seek(start);
  };
  function updateSkin() {
    for (const btn of el('fm-skins').children) btn.setAttribute('aria-pressed', String(btn.dataset.skin === skin));
    draw();
  }
  el('fm-skins').onclick = e => {
    const choice = e.target.closest('[data-skin]');
    if (!choice || choice.dataset.skin === skin) return;
    skin = choice.dataset.skin;
    try { localStorage.setItem('wb:req219:floor', skin); } catch {}
    updateSkin();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && raf !== null) { pause(); updatePlayer(); }
  });
  function slotWarnings(s, person) {
    const warnings = [];
    if (!person)
      warnings.push(st.locks[s.id] ? '锁定成员已离队，请选替补。' : '当前阵容缺少符合条件的人选。');
    else if (!M.requirements(s, person)) warnings.push('已人工指定，请核对该成员的专精与已确认技能。');
    if (s.egg && s.impact === 'hold')
      warnings.push('这个搬蛋人被安排留守，需另排破蛋时机。');
    return warnings;
  }
  function stageDetail(s,pane) {
    const t=st.template;
    const title=document.createElement('h3');title.textContent=labelOf(s);pane.replaceChildren(title);
    const person=document.createElement('p');person.textContent=(st.assigned[s.id] || '待补位')+' · '+(peopleBySlot[s.id]?.spec || '专精待确认');pane.append(person);
    const link=FormationStages.relation(t,step,s,roles);
    if(link) {
      const target=t.pieces[link.target]?.label;
      const note=document.createElement('p');
      note.textContent='本步目标 · '+(target || '已移除')+(target && !pos(link.target,step)?'（待摆位）':'');
      pane.append(note);
      if(Array.isArray(frame().positions[s.id])) {
        const follow=document.createElement('button');follow.type='button';follow.textContent='恢复跟随目标';
        follow.onclick=()=>{delete frame().positions[s.id];changed('已恢复随目标预排。');refresh();};
        pane.append(follow);
      }
    }
    if (!FormationStages.groups[chapter]) return;
    const field=document.createElement('label'); field.textContent='与谁对调本阶段职责';
    const select=document.createElement('select');select.id='fm-stage-partner';select.add(new Option('选择团员',''));
    for (const other of t.slots.filter(row=>row!==s)) select.add(new Option((st.assigned[other.id]||'待补位')+' · '+labelOf(other),other.id));
    field.append(select);pane.append(field);
    const button=document.createElement('button');button.type='button';button.textContent='对调本阶段分工';button.disabled=true;pane.append(button);
    select.onchange=()=>{button.disabled=!select.value;};
    button.onclick=()=>{
      const b=select.value, swaps=t.stageOptions.swaps[chapter] ||= {};
      [swaps[s.id],swaps[b]]=[swaps[b]||b,swaps[s.id]||s.id];
      // Edited positions and facings follow each job in this chapter.
      for(const [k] of steps) for(const map of [t.frames[k].positions,t.frames[k].facings]){
        const aValue=map[s.id],bValue=map[b];
        if(aValue===undefined)delete map[b];else map[b]=aValue;
        if(bValue===undefined)delete map[s.id];else map[s.id]=bValue;
      }
      changed('已对调本阶段分工与手调落点。');refresh();
    };
  }
  function detail() {
    const s = slot();
    const pane = el('fm-detail');
    const child=children.get(unit);
    if (child) {
      pane.innerHTML=`<h3>${esc(child.label)}</h3><small>${esc(child.owner)} 携带的蛋孵化。可拖动头像或指定本步朝向。</small>`;
      return;
    }
    if (s && !isOpening()) {stageDetail(s,pane);return;}
    if (!s) {
      const linked = st.template.slots.find((v) => v.egg === unit);
      const piece = st.template.pieces[unit];
      if (!piece) { pane.replaceChildren(); return; }
      pane.innerHTML = `<h3>${esc(piece.label)}</h3><label>单位名称<input id="fm-piece-name" maxlength="28" value="${esc(piece.label)}"></label>
        <small>${unit === 'tail' ? '自动模板中拖动响尾会同步移动两处参考圈位。' : unit === 'wretch' ? '自动泡罩以疫鳞畸体为中心。' : '拖动可调整本步位置。'}</small>`;
      if (linkLayer) {
        const members=st.template.slots.filter(row=>linksByStep[step]?.[row.id]?.target===unit && st.assigned[row.id]);
        if(members.length) {
          const note=document.createElement('p');note.textContent='本步对应团员 · '+members.map(row=>st.assigned[row.id]).join('、');pane.append(note);
        }
      }
      el('fm-piece-name').onchange = e => {
        piece.label = e.target.value.trim() || piece.label;
        changed('已更新场景单位名称。'); refresh();
      };
      if (isOpening() && piece.kind === 'egg') {
        const box = document.createElement('label');
        box.innerHTML = '搬运职责<select>' + opt('', '待分配') + st.template.slots.filter(row=>row.kind==='carrier').map(row=>opt(row.id,'搬运位 '+row.id.slice(1)+' · '+(st.assigned[row.id]||'待补位'))).join('')+'</select>';
        const picker = box.querySelector('select'); picker.value = linked?.id || '';
        picker.onchange = () => {
          if (linked) linked.egg = null;
          const who = st.template.slots.find(row=>row.id===picker.value);
          if (who) who.egg = unit;
          changed('已更新蛋与搬运职责的绑定。'); refresh();
        };
        pane.append(box);
      }
      if (linked) {
        const btn = document.createElement('button');
        btn.textContent = '查看搬运人';
        btn.onclick = () => {
          setSelection(linked.id);
          refresh();
        };
        pane.append(btn);
      }
      return;
    }
    const name = st.assigned[unit],
      person = draft.people.find((p) => p.name === name);
    const unbound = draft.people.filter((p) => !Object.values(st.assigned).includes(p.name));
    const recommended = M.candidates(s, unbound)[0];
    const ordered = [...M.candidates(s, draft.people), ...draft.people.filter((p) => !M.requirements(s, p))];
    const label = (p) => {
      const other = st.template.slots.find((v) => st.assigned[v.id] === p.name && v !== s);
      return p.name + ' · ' + p.spec + (other ? '（' + labelOf(other) + '）' : '');
    };
    pane.innerHTML = `<h3>${esc(labelOf(s))}</h3><p>${esc(name || '待补位')} <small>${esc(person?.spec || (st.locks[unit] ? '原指定 ' + st.locks[unit] : ''))}</small></p>
      <label for="fm-person">本场执行人</label><select id="fm-person">${opt('', '选择成员')}${ordered.map((p) => opt(p.name, label(p))).join('')}</select>
      <label class="fm-check"><input id="fm-lock" type="checkbox">锁定人选</label>
      <label for="fm-impact">分摊职责</label><select id="fm-impact">${Object.entries(impactNames)
        .map(([v, l]) => opt(v, l))
        .join('')}</select>
      <small>分摊和人选贯穿本轮。拖动仅调整当前步骤。</small>
      <details class="fm-rule"><summary>自动选人条件</summary><label for="fm-skill">须已确认的技能</label>
        <select id="fm-skill">${opt('', '不限技能')}${TacticsData.spells.map((sp) => opt(sp.id, sp.name)).join('')}</select>
        <small>${s.kind === 'carrier' ? '搬蛋优先远程输出，再选近战和治疗。团长可调整落点与人员。' : s.kind === 'tank' ? '仅自动选择坦克专精。' : s.kind === 'healer' ? '仅自动选择治疗专精。' : '优先沿用已在场的成员。'}</small></details>`;
    if (s.kind==='carrier') {
      const field = document.createElement('label');
      field.textContent='取蛋搜索区';
      const select=document.createElement('select');
      select.id='fm-sector';
      for (const region of S.sectors) select.add(new Option(region.name,region.key));
      select.value=s.sector;
      select.onchange=()=>{ s.sector=select.value; changed('已更新搬运人的搜索区。'); refresh(); };
      field.append(select); pane.querySelector('label').before(field);
    }
    const skill = el('fm-skill');
    skill.value = s.skill || '';
    skill.onchange = () => {
      if (skill.value) s.skill = Number(skill.value);
      else delete s.skill;
      M.solve(st, draft.people);
      changed('已按本位的技能要求核对阵容。');
      refresh();
      pane.querySelector('.fm-rule').open = true;
    };
    const sel = el('fm-person');
    sel.value = name || '';
    sel.options[0].disabled = true;
    function assign(value) {
      try {
        M.bind(st, s, value, draft.people);
        changed('已指定' + value + '，请核对各步站位。');
      } catch (error) {
        message(error.message);
      }
      refresh();
    }
    sel.onchange = () => assign(sel.value);
    const lock = el('fm-lock');
    lock.checked = !!st.locks[unit];
    lock.disabled = !name && !lock.checked;
    lock.onchange = () => {
      if (lock.checked) st.locks[unit] = name;
      else {
        delete st.locks[unit];
        M.solve(st, draft.people);
      }
      changed(lock.checked ? '已锁定执行人。' : '已解除锁定并核对空位。');
      refresh();
    };
    const impact = el('fm-impact');
    impact.value = s.impact;
    impact.onchange = () => {
      s.impact = impact.value;
      const moved = ['first', 'second'].some((id) => st.template.frames[id].positions[s.id]);
      changed('已更新本轮的分摊职责。' + (moved ? '请复核团长手调过的落点。' : ''));
      refresh();
    };
    for (const text of slotWarnings(s, person)) {
      const p = document.createElement('p');
      p.className = 'fm-warning';
      p.textContent = text;
      pane.append(p);
    }
    if (!person && recommended) {
      const btn = document.createElement('button');
      btn.textContent = '采用替补 · ' + recommended.name;
      btn.onclick = () => assign(recommended.name);
      pane.append(btn);
    }
  }
  function refresh() {
    const t = st.template;
    FormationLogReference.mount(el('fm-log-reference'),chapter,step);
    el('fm-open-log').hidden=el('fm-log-reference').hidden;
    if (!t.slots.some(s=>s.id===unit) && !t.pieces[unit] && !S.isOffspring(t.pieces,unit)) setSelection('p1');
    updateSkin();
    el('fm-unit').innerHTML =
      `<optgroup label="出战职责">${t.slots.map((s) => opt(s.id, labelOf(s) + ' · ' + (st.assigned[s.id] || '待补位'))).join('')}</optgroup>
      <optgroup label="场内标记">${Object.entries(t.pieces)
        .map(([k, v]) => opt(k, v.label))
        .join('')}</optgroup>` + (children.size ? '<optgroup label="本步孵化单位">'+
          [...children].map(([id,child])=>opt(id,child.label)).join('')+'</optgroup>' : '');
    el('fm-unit').value = unit;
    el('fm-name').value = t.name;
    el('fm-steps').innerHTML = steps
      .map(
        ([id, label], i) =>
          `<button data-step="${id}" aria-pressed="${step === id}"><span>${i + 1}</span>${label}</button>`,
      )
      .join('');
    el('fm-order').textContent = steps.find(([id]) => id === step)[2];
    el('fm-status').textContent = st.notice;
    el('fm-save').textContent = st.dirty ? '保存本机方案 *' : '保存本机方案';
    const gaps = t.slots.filter((s) => !st.assigned[s.id]);
    const missingSpecs = draft.people.filter(p => p.spec === '待确认').length;
    const missingNotice = el('fm-missing-specs');
    missingNotice.hidden = missingSpecs === 0;
    missingNotice.firstElementChild.textContent = missingSpecs + ' 人还需确认专精。补齐后系统会重算坦克、治疗、搬蛋人及开场落点。';
    const conflicts = t.slots.filter(s => {
      const person = draft.people.find(p => p.name === st.assigned[s.id]);
      return person && !M.requirements(s, person);
    });
    const attention = [...gaps, ...conflicts];
    const summary = el('fm-summary');
    const placed = t.slots.filter(s => st.assigned[s.id] && pos(s.id,step)).length;
    summary.textContent =
      t.name + ' · ' + Object.keys(st.assigned).length + '/20 人已分工 · 本步已摆 '+placed+' 人' + (gaps.length ? ' · 查看空位' : '') +
      (conflicts.length ? ' · '+conflicts.length+' 项条件冲突' : '');
    summary.disabled = !attention.length;
    summary.onclick = () => {
      const i = attention.findIndex(s => s.id === unit);
      setSelection(attention[(i+1) % attention.length].id);
      refresh();
    };
    detail();
    updateWorkshop();
    updatePlayer();
  }
  function localPosition(e) {
    const ctm = board.getScreenCTM();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  }
  function cancelPlacement() {
    placing = false;
    newKind = null;
    board.classList.remove('fm-aiming');
    el('fm-place').setAttribute('aria-pressed','false');
    el('fm-placement').hidden = true;
    ghost.hidden = true;
    palette.active();
  }
  function arm(id,kind) {
    newKind = kind || null;
    if (!kind) setSelection(id);
    placing = true;
    refresh();
    const item = kind ? FormationPalette.portrait(kind) : visual(id);
    ghost.replaceChildren(FormationPalette.icon(item));
    el('fm-placement').querySelector('span').textContent='正在放置「'+item.name+'」 · 点击地图选择位置';
    el('fm-placement').hidden=false;
    board.classList.add('fm-aiming');
    board.focus({preventScroll:true});
  }
  function placeAt(xy) {
    try {
      if (newKind) {
        const t=st.template;
        const id=S.add(t,newKind);
        for (const f of Object.values(t.frames)) f.positions[id]=null;
        // A newly placed egg stays on the ground until its carrier reaches it.
        if (newKind==='egg' && ['pull','shield','pickup'].includes(step)) {
          for (const [later] of steps.slice(cursor+1)) delete t.frames[later].positions[id];
        }
        setSelection(id);
      }
      moveTo(xy);
    } catch (e) {
      cancelPlacement(); message(e.message); refresh(); return;
    }
    cancelPlacement();
    changed('已放置到当前步骤。');
    refresh();
  }
  function visual(id) {
    const t=st.template, piece=t.pieces[id];
    if (piece) return {...FormationPalette.portrait(piece.kind),id,name:piece.label};
    const child=children.get(id);
    if (child) return {...FormationPalette.portrait(child.kind),id,name:child.label};
    const row=t.slots.find(s=>s.id===id);
    return {...FormationPalette.player(peopleBySlot[id]),id,name:st.assigned[id] || labelOf(row)};
  }
  const palette=FormationPalette.mount(board,{
    arm:(kind,id)=>arm(id,kind),
    canEdit:()=>raf===null && Number.isInteger(cursor),
    drop(kind,id,e) {
      newKind=kind;
      if (id) setSelection(id);
      placeAt(localPosition(e));
    }
  });
  const ghost=document.createElement('div');
  ghost.className='fm-cursor'; ghost.hidden=true; ghost.setAttribute('aria-hidden','true');
  document.body.append(ghost);
  board.addEventListener('pointermove',e=>{
    if (!placing) return;
    ghost.hidden=false; ghost.style.left=e.clientX+'px'; ghost.style.top=e.clientY+'px';
  });
  board.addEventListener('pointerleave',()=>{ghost.hidden=true;});
  el('fm-placement').querySelector('button').onclick=()=>{ cancelPlacement(); refresh(); };
  function updateWorkshop() {
    const t = st.template;
    el('fm-side').value = t.side;
    const carriers=t.slots.filter(s=>s.egg);
    const first=carriers.filter(s=>s.impact==='first').length;
    const second=carriers.filter(s=>s.impact==='second').length;
    const split=el('fm-split');
    split.querySelector('[value=manual]').textContent='自定 · 第一击 '+first+' 人 / 第二击 '+second+' 人';
    split.value=first===4 && second===4 ? 'split' : first===8 && !second ? 'together' : 'manual';
    split.disabled=carriers.length!==8;
    const open=isOpening(), rep=chapter==='repeat';
    el('fm-side').parentElement.hidden=!open;
    el('fm-split').parentElement.hidden=!open;
    el('fm-first-evidence').hidden=!open;el('fm-stage-evidence').hidden=open;
    const variant=el('fm-variant'),field=el('fm-variant-label'),o=t.stageOptions;
    field.hidden=!(rep||chapter==='slams'||chapter==='ascent');
    if (!field.hidden){
      const entries=rep?[['east','场地东侧'],['west','场地西侧']]:chapter==='slams'?
        [['star','星星'],['cross','叉子'],['triangle','三角']]:[['nw','西北'],['ne','东北'],['se','东南'],['sw','西南']];
      field.firstElementChild.textContent=rep?'本轮响尾':chapter==='slams'?'首击标记 · 预演':'本步碎台 · 预演';
      variant.replaceChildren(...entries.map(([v,l])=>new Option(l,v)));
      variant.value=rep?o.side:chapter==='slams'?o.pattern:o.tiles[cursor];
      variant.onchange=()=>{if(rep)o.side=variant.value;else if(chapter==='slams')o.pattern=variant.value;else o.tiles[cursor]=variant.value;
        changed('已更新预演分支，手摆落点请对照新位置核对。');refresh();};
    }
    const floor=chapters[chapter].floor;
    el('fm-floor-name').textContent={main:'乌拉特克 · 主平台',room:'乌拉特克 · 左右走廊',broken:'乌拉特克 · 当前碎台'}[floor];
    el('fm-board').parentElement.querySelector('.fm-caption a').href=TacticsFormationFloor.source(floor);
    el('fm-origin').textContent = frame().blank ? '自建站位 · 从待摆区拖入单位' :
      !open ? FormationStages.summary(t,step,roles,peopleBySlot) : '战术预排 · 响尾与畸体有日志取样，双圈按分摊者位置估算。';
    const names = t.slots.map(row=>[row.id,st.assigned[row.id] || labelOf(row)])
      .concat(Object.entries(t.pieces).map(([id,p])=>[id,p.label]),[...children].map(([id,p])=>[id,p.label]));
    const waiting = names.filter(([id]) => {
      if (!t.pieces[id]) return !pos(id,step);
      // Automatic units scheduled for a later moment remain in the template.
      return Object.hasOwn(frame().positions,id) && frame().positions[id]===null;
    });
    el('fm-count').textContent = String(waiting.length);
    palette.waiting(waiting.map(([id])=>visual(id)));
    palette.active(newKind,placing && !newKind ? unit : null);
    const onMap = !!pos(unit,step) && (!t.pieces[unit] || visible(unit,step));
    camera.select(t,step,unit,onMap);
    el('fm-park').disabled = !onMap;
    el('fm-copy-position').disabled = !onMap || cursor === lastStep;
    el('fm-delete').disabled = !t.pieces[unit];
    el('fm-delete').title = t.pieces[unit] ? '从模板的所有步骤删除这个单位' : '选中首领、蛋、标记等场景单位即可删除。团员可以移回待摆区。';
    el('fm-generate').hidden = !frame().blank;
    el('fm-place').setAttribute('aria-pressed',String(placing));
  }
  el('fm-place').onclick = () => arm(unit);
  el('fm-copy-position').onclick = () => {
    const target=steps[cursor+1], xy=position();
    if (!target || !xy) return;
    st.template.frames[target[0]].positions[unit]=[...xy];
    st.template.frames[target[0]].facings[unit]=FormationCamera.angle(st.template,step,unit);
    changed('已将所选单位的落点沿用到「'+target[1]+'」。'); editStep(cursor+1);
  };
  el('fm-park').onclick = () => {
    cancelPlacement();
    frame().positions[unit] = null;
    palette.showTray(true);
    changed('已移回本步待摆区。'); refresh();
  };
  el('fm-delete').onclick = () => {
    const p = st.template.pieces[unit];
    if (!p || !confirm('从本模板所有步骤删除「'+p.label+'」及其位置？')) return;
    S.remove(st.template,unit);
    cancelPlacement(); setSelection('p1');
    changed('已从各步删除，可通过单位库重新添加。'); refresh();
  };
  el('fm-side').onchange = e => {
    cancelPlacement(); st.template.side=e.target.value;
    changed('已换侧并重算响尾、参考圈与自动站位。团长手摆的落点请逐步核对。'); refresh();
  };
  el('fm-split').onchange = e => {
    M.setEggSplit(st.template,e.target.value);
    cancelPlacement(); changed('已更新两击分工。手摆过的落点可逐步复核。'); refresh();
  };
  el('fm-new').onclick = () => {
    if (!confirm('创建空白模板并沿用本场名单？当前编辑将被替换，已存入模板库的打法可再次套用。')) return;
    cancelPlacement(); pause(); st.template=M.base(true);
    M.solve(st,draft.people); setSelection('p1'); palette.showTray(true);
    changed('已创建空白模板。拖入出战职责，或从单位库添加首领、蛋和标记。'); editStep(0);
  };
  el('fm-generate').onclick = () => {
    frame().blank = false;
    changed('已按本步地图单位和出战职责补排，手摆及移回待摆区的位置已保留。');
    refresh();
  };
  const libraryKey='wb:req219:formation:library:1';
  function library() {
    const entries = JSON.parse(localStorage.getItem(libraryKey) || '[]');
    if (!Array.isArray(entries)) throw Error('本机模板库无法读取。');
    return entries;
  }
  function libraryOptions(preferred) {
    const list=library(), picker=el('fm-library');
    picker.replaceChildren(new Option('内置 · 全程站位',''), ...list.map(t=>new Option(t.name,t.name)));
    if (preferred && list.some(t=>t.name===preferred)) picker.value=preferred;
    el('fm-library-use').disabled=false;
  }
  el('fm-files').addEventListener('toggle', () => {
    if (el('fm-files').open) try { libraryOptions(el('fm-library').value); } catch(e){ message(e.message); }
  });
  el('fm-library-save').onclick=()=>{
    try {
      const t=st.template, list=library(), ix=list.findIndex(entry=>entry.name===t.name);
      if (ix>=0 && !confirm('用当前摆法更新同名模板「'+t.name+'」？')) return;
      if (ix>=0) list[ix]=t; else list.push(t);
      localStorage.setItem(libraryKey,JSON.stringify(list));
      libraryOptions(t.name); message('已存入本机模板库，可套用到其他名单。');
    } catch(e){ message('未能保存模板库，请导出文件备份。'); }
  };
  el('fm-library-use').onclick=async()=>{
    try {
      const name=el('fm-library').value;
      const t=name ? library().find(entry=>entry.name===name) : M.base();
      if (!t || (st.dirty && !confirm('用所选模板替换当前编辑，并沿用本场名单？'))) return;
      const {template}=await M.readFile(t);
      st.template=template; M.solve(st,draft.people); setSelection('p1'); changed('已套用模板，按当前出战名单分配职责。'); editStep(0);
    } catch(e){message(e.message);}
  };
  function moveTo(pos) {
    const at = M.point(...pos);
    if (unit === 'tail' && isOpening() && !frame().blank) {
      st.template.pieces.tail.at = st.template.side === 'west' ? M.point(960-at[0],740-at[1]) : at;
      delete frame().positions[unit];
    } else frame().positions[unit] = at;
  }
  function position() {
    return pos(unit,step);
  }
  board.onpointerdown = (e) => {
    if (e.button !== 0 || drag || raf !== null || !Number.isInteger(cursor)) return;
    const xy = localPosition(e);
    if (placing) { placeAt(xy); return; }
    const node = e.target.closest('[data-unit]');
    if (!node) return;
    setSelection(node.dataset.unit);
    drag = { pointer: e.pointerId, start: xy, origin: [...position()] };
    board.setPointerCapture(e.pointerId);
    board.focus({ preventScroll: true });
    detail();
    draw();
    e.preventDefault();
  };
  board.onpointermove = (e) => {
    if (drag?.pointer !== e.pointerId) return;
    const xy = localPosition(e);
    if (!drag.moved && Math.hypot(xy[0] - drag.start[0], xy[1] - drag.start[1]) < 2) return;
    drag.moved = true;
    moveTo(xy.map((v, i) => drag.origin[i] + v - drag.start[i]));
    updateGeometry();
  };
  function finish(e) {
    if (drag?.pointer !== e.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (board.hasPointerCapture(e.pointerId)) board.releasePointerCapture(e.pointerId);
    if (moved) changed('已调整当前步骤的位置。');
    refresh();
  }
  board.onpointerup = board.onpointercancel = board.onlostpointercapture = finish;
  board.onkeydown = (e) => {
    if (raf !== null || !Number.isInteger(cursor)) return;
    if (placing && e.key === 'Escape') { cancelPlacement(); message('已取消放置。'); refresh(); return; }
    if (placing && e.key === 'Enter') {
      const v=board.viewBox.baseVal;
      placeAt([v.x+v.width/2,v.y+v.height/2]); return;
    }
    if (!position()) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!delta) return;
    e.preventDefault();
    moveTo(position().map((v, i) => v + delta[i] * (e.shiftKey ? 10 : 2)));
    changed('已微调本步位置。');
    refresh();
  };
  el('fm-steps').onclick = (e) => {
    const next = e.target.closest('[data-step]');
    if (!next) return;
    editStep(steps.findIndex(([phase]) => phase === next.dataset.step));
    el('fm-steps').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  };
  el('fm-unit').onchange = (e) => {
    cancelPlacement();
    setSelection(e.target.value);
    refresh();
    board.focus({ preventScroll: true });
  };
  el('fm-name').onchange = (e) => {
    const value = e.target.value.trim();
    st.template.name = value || st.template.name;
    changed('已更新模板名称。');
    refresh();
  };
  el('fm-save').onclick = () => {
    try {
      M.save(preset, st, draft.people);
      message('已保存到本机。再次打开此方案可继续编辑。');
    } catch (e) {
      message(e.message.includes('另一页') ? e.message : '本机保存失败，请导出模板和出战名单作为备份。');
    }
    refresh();
  };
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/[\\/:*?"<>|]/g, '-');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function download(data, suffix) {
    downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}), st.template.name+'-'+suffix+'.json');
  }
  el('fm-image').onclick = async () => {
    const title = st.template.name+' · '+chapters[chapter].name, [,phase] = steps[cursor];
    const order=el('fm-order').textContent;
    try {
      const blob = await FormationImage.capture(board,title,phase,order);
      downloadBlob(blob,title+'-'+phase+'.png'); message('已导出本步站位图。');
    } catch { message('图片未能导出，请确认底图和图标均已载入后重试。'); }
  };
  el('fm-export').onclick = () => {
    download(st.template, '打法模板');
    message('已导出可编辑的打法模板。');
  };
  el('fm-share').onclick = () => {
    download(M.planFile(st, draft.people), '含名单方案');
    message('已导出含名单、锁定与站位的可编辑方案。');
  };
  el('fm-import').onclick = () => el('fm-file').click();
  el('fm-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const original = st;
    try {
      if (file.size > 192 * 1024) throw Error('文件过大，请选择单份站位模板。');
      const source = JSON.parse(await file.text());
      const incoming = await M.readFile(source);
      if (st !== original || el('formation').hidden) return;
      if (
        (st.dirty || incoming.people) &&
        !confirm(
          incoming.people
            ? '载入后将使用文件里的 20 人名单、锁定和站位。继续？'
            : '载入模板将替换未保存的站位与职责。继续载入？',
        )
      )
        return;
      cancelPlacement();
      pause();
      cursor = 0;
      step = steps[0][0];
      st.template = incoming.template;
      if (incoming.people) {
        st.assigned = incoming.assigned;
        st.locks = incoming.locks;
        applyPeople(incoming.people);
      }
      M.solve(st, draft.people);
      setSelection('p1');
      const result = incoming.people
          ? '已载入完整出团方案，可继续编辑并保存。'
          : '已载入模板并沿用本场人员，保存后可继续使用。';
      changed(result + ((source.template || source).version === 1 ? '旧版落点已换算，请逐步核对。' : ''));
      refresh();
    } catch (err) {
      if (st === original) message(err instanceof SyntaxError ? '无法读取 JSON 模板文件。' : err.message);
    }
  };
  window.TacticsFormationEditor = {
    leave() {
      cancelPlacement();
      pause();
      cursor = Math.round(cursor);
      step = steps[cursor][0];
      drag = null;
    },
    render(data, id, openRoster, applyRoster) {
      pause();
      cursor = Math.round(cursor);
      step = steps[cursor][0];
      const requestedChapter=FormationStages.selected.get(id) || 'opening';
      if (preset !== id || chapter!==requestedChapter) {
        selectChapter(requestedChapter); cancelPlacement();
        cursor = 0;
        step = steps[0][0];
        setSelection('p1');
        drag = null;
      }
      const saved=FormationStages.selectedSteps.get(id+'|'+chapter);
      const wanted=steps.findIndex(([key])=>key===saved);
      if(wanted>=0){cursor=wanted;step=steps[wanted][0];}
      draft = data;
      preset = id;
      applyPeople = applyRoster;
      st = M.sync(id, draft.people);
      el('fm-roster').onclick = openRoster;
      refresh();
    },
  };
})();
