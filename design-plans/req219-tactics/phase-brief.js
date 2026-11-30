(function () {
  'use strict';
  const drafts = new WeakMap();
  const el = id => document.getElementById(id);
  const spell = id => TacticsAssignment.spellById.get(id)?.name;
  const clock = ms => {
    const tenths = Math.round(ms / 100);
    const seconds = Math.floor(tenths / 10);
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' +
      String(seconds % 60).padStart(2, '0') + (tenths % 10 ? '.' + tenths % 10 : '');
  };
  const groups = ['第一击', '第二击'];
  const instruction = '面向血腥响尾，看左右两处实际冲击点。每击进对应圈 10 码内，第二击换组。';

  function groupMembers(draft, formation) {
    let state = drafts.get(draft);
    if (!state) {
      state = { member: '' };
      drafts.set(draft, state);
    }
    const active = new Set(draft.people.map(p => p.name));
    state.teams = new Map(formation.template.slots.map(s =>
      [formation.assigned[s.id], ['first', 'second', 'hold'].indexOf(s.impact)]));
    if (!active.has(state.member)) state.member = draft.people[0]?.name || '';
    return state;
  }

  function instructions(tank, row) {
    const orders = [];
    for (const round of tank.rows.filter(r => r.time <= row.end)) {
      const names = [round.tankName, ...round.actions.map(a => a.name)].filter(Boolean);
      orders.push({ names, at: round.at, line: round.line });
    }
    const protect = row.chosen;
    const at = row.castAt ?? row.protectionAt ?? row.start;
    let protection = '待补位';
    if (row.skip) protection = '团长已跳过';
    else if (protect) protection = protect.actor + (protect.active ? ' 沿用 ' : ' 开 ') + protect.spell;
    else if (row.lock) {
      const [who, id] = JSON.parse(row.lock);
      protection = '待补位，原指定的' + who + ' · ' + spell(id) + '不可用';
    }
    orders.push({names: protect ? [protect.actor] : [], at, line: clock(at) + '  伤前保护 · ' + protection});
    const heal = row.recovery;
    const used = heal?.used ? JSON.parse(heal.used) : null;
    const backup = heal?.backup && used && heal.used !== heal.backup ? JSON.parse(heal.backup) : null;
    const recovery = heal?.outcome === 'skip' ? '团长已跳过' : used ? used[0] + ' 开 ' + spell(used[1]) : '待补位';
    orders.push({
      names: [used?.[0], backup?.[0]].filter(Boolean), at: heal?.at ?? row.end,
      line: clock(heal?.at ?? row.end) + '  伤后抬血 · ' + recovery +
        (backup ? '，备用 ' + backup[0] + ' · ' + spell(backup[1]) : ''),
    });
    return orders.sort((a, b) => a.at - b.at);
  }

  function textNode(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  const classColor = person => IconMap.classColor(person.spec.split('·')[0]) || '#bdc7ce';
  function updateOptions(select, people, preferred) {
    select.replaceChildren(...people.map(p => new Option(p.name, p.name)));
    if (people.some(p => p.name === preferred)) select.value = preferred;
  }
  function drawMap(sheet, formation, draft, state) {
    const caption = textNode('p', sheet.caption, 'brief-caption');
    const field = textNode('div', '', 'brief-field');
    const controls=textNode('div','','brief-controls');
    const maps=textNode('div','','brief-positions');
    const steps=['first','second'];
    const changeStep=(i)=>{
      state.step=i;
      Array.from(controls.children).forEach((button,index)=>button.setAttribute('aria-pressed',String(index===i)));
      Array.from(maps.children).forEach((panel,index)=>{panel.hidden=index!==i;});
    };
    steps.forEach((step,i)=>{
      const button=textNode('button',sheet.labels[i]);
      button.type='button';
      button.onclick=()=>changeStep(i);
      const panel=textNode('div','','brief-position');
      maps.append(panel);
      controls.append(button);
      BriefPosition.render(panel,formation,draft.people,step);
    });
    changeStep(state.step || 0);
    const zones = textNode('div', '', 'brief-groups');
    sheet.teams.forEach((people, i) => {
      const zone = textNode('section', '', 'brief-group');
      const carriers = people.filter(p => sheet.duties.get(p.name)?.egg).length;
      zone.append(textNode('h3', sheet.labels[i]), textNode('small', '冲击点 10 码内 · ' + people.length + ' 人 · 搬蛋 ' + carriers + ' 人'));
      const list = textNode('ul', '');
      for (const p of people) {
        const item = textNode('li', '');
        const nameButton=textNode('button', p.name,'brief-member-name');
        nameButton.type='button';
        nameButton.setAttribute('aria-label','查看'+p.name+'的个人分工');
        nameButton.onclick=()=>{
          const select=el('brief-member');
          select.value=p.name;
          select.dispatchEvent(new Event('change'));
        };
        item.append(nameButton);
        item.dataset.briefName = p.name;
        item.dataset.group = i;
        item.draggable = true;
        item.title = p.spec;
        const dot = textNode('i', '', 'brief-dot');
        dot.style.setProperty('--class', classColor(p));
        item.prepend(dot);
        const duty = sheet.duties.get(p.name);
        if (duty?.egg) item.append(textNode('small', ' · '+FormationScene.sectorOf(duty).name+'搬蛋'));
        list.append(item);
      }
      zone.append(list);
      zones.append(zone);
    });
    field.append(textNode('p','拖动一名团员到另一组的团员姓名上，可互换两人的分摊轮次。','muted'), zones);
    el('brief-map').replaceChildren(caption, controls, maps, field);
    return Array.from(maps.querySelectorAll('svg[data-brief-step]'));
  }

  function imageOf(sheet, maps) {
    const width = 880, margin = 32, gutter = 18, column = (width - margin * 2 - gutter) / 2;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = (size, bold = false) => (bold ? 'bold ' : '') + size + 'px "Microsoft YaHei", sans-serif';
    function wrap(value, limit, size) {
      ctx.font = font(size);
      const lines = [];
      let line = '';
      for (const char of value) {
        if (line && ctx.measureText(line + char).width > limit) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
      if (line) lines.push(line);
      return lines;
    }
    const entries = sheet.teams.map(people => people.map(p => {
      const duty=sheet.duties.get(p.name);
      const assignment=duty?.egg ? ' · '+FormationScene.sectorOf(duty).name+'搬蛋' : '';
      return {lines:wrap(p.name, column - 52, 22), spec:p.spec+assignment, color:classColor(p)};
    }));
    const entryHeight = e => e.lines.length * 29 + 31;
    const tableHeight = 72 + Math.max(...entries.map(team => team.reduce((n, e) => n + entryHeight(e), 0)));
    const orderLines = sheet.orders.map(o => wrap(o.line, width - margin * 2 - 16, 20));
    const mapWidth=width-2*margin, mapHeight=mapWidth*740/960;
    const mapBlock=mapHeight+46;
    const groupTop=178+maps.length*mapBlock;
    const orderTop = groupTop + tableHeight + 16;
    const height = orderTop + 96 + orderLines.reduce((n, l) => n + 30 * l.length + 10, 0);
    canvas.width = width * 2;
    canvas.height = height * 2;
    ctx.scale(2, 2);
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function label(value, x, y, size, color, bold) {
      ctx.font = font(size, bold);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    }
    rect(0, 0, width, height, '#121b20');
    rect(0, 0, width, 5, '#d6af64');
    label('魔兽管家   /   乌拉特克 · 史诗 · 第一阶段', margin, 42, 18, '#d6b67b');
    label('首轮幽魂盘卷分摊作业', margin, 89, 36, '#f0e8d5', true);
    label(sheet.caption, margin, 122, 17, '#b5c2c5');
    label(instruction, margin, 151, 18, '#d8e1df');
    maps.forEach((map,i)=>{
      const y=172+i*mapBlock;
      label(sheet.labels[i],margin,y+21,21,i?'#91c7d5':'#ddb879',true);
      ctx.drawImage(map,margin,y+28,mapWidth,mapHeight);
    });
    entries.forEach((team, i) => {
      const x = margin + i * (column + gutter);
      const accent = i ? '#91c7d5' : '#ddb879';
      rect(x, groupTop, column, tableHeight, i ? '#202f34' : '#29302a');
      rect(x, groupTop, column, 3, accent);
      label(sheet.labels[i] + '  ·  ' + team.length + ' 人', x + 18, groupTop+40, 24, accent, true);
      let y = groupTop+79;
      for (const entry of team) {
        rect(x + 18, y - 15, 6, 16, entry.color);
        for (const line of entry.lines) {
          label(line, x + 34, y, 22, '#eef1ef');
          y += 29;
        }
        label(entry.spec, x + 34, y - 7, 17, '#a6b9ba');
        y += 31;
      }
    });
    label('团队口令', margin, orderTop + 32, 24, '#e5c181', true);
    let y = orderTop + 68;
    for (const lines of orderLines) {
      for (const line of lines) {
        label(line, margin, y, 20, '#e2e7e6');
        y += 30;
      }
      y += 10;
    }
    return canvas;
  }

  function render(draft, presetId, tank, raid) {
    const preset = TacticsData.presets[presetId];
    const row = raid.windows.find(w => w.spellId === 1299010);
    const formation = TacticsFormation.sync(presetId, draft.people);
    const state = groupMembers(draft, formation);
    const chapter=el('brief-chapter'),catalog=FormationStages.chapters;
    if(!chapter.options.length) for(const [k,c] of Object.entries(catalog)) chapter.add(new Option(c.name,k));
    chapter.value=FormationStages.selected.get(presetId) || 'opening';
    chapter.onchange=()=>{FormationStages.selected.set(presetId,chapter.value);render(draft,presetId,tank,raid);};
    const opening=chapter.value==='opening', host=el('brief');
    host.querySelector('.brief-adjust').hidden=!opening;
    host.querySelector('article > .muted').hidden=!opening;
    host.querySelector('.over').textContent=catalog[chapter.value].name;
    host.querySelector('h2').textContent=opening?'首轮幽魂盘卷分摊作业':catalog[chapter.value].name+'分工';
    if(!opening){FormationHandout.render(draft,formation,chapter.value,presetId,state);return;}
    const reference=el('brief-log-reference');
    if(reference) FormationLogReference.mount(reference,'opening','pull');
    const teams = groups.map((_, i) => draft.people.filter(p => state.teams.get(p.name) === i));
    const original = preset.raidWindows.find(w => w.spellId === row.spellId);
    const logged = preset.live && original.start === row.start && original.end === row.end;
    const sheet = {
      caption: preset.name + ' · ' + (logged ? '日志受击时刻，分组由团长拟定' : '团长演练时刻') + ' · 两组跟随实际落点',
      labels: [groups[0] + '  ' + clock(row.start), groups[1] + '  ' + clock(row.end)],
      orders: instructions(tank, row), teams,
      duties: new Map(formation.template.slots.map(s=>[formation.assigned[s.id],s])),
    };
    const reserve = draft.people.filter(p => ![0,1].includes(state.teams.get(p.name)));
    if (reserve.length) sheet.orders.push({names:reserve.map(p=>p.name),line:'留守或待分配 · '+reserve.map(p=>p.name).join('、')});
    const gaps = formation.template.slots.filter(s=>!formation.assigned[s.id]);
    if (gaps.length) sheet.orders.push({names:[],line:'待补位 · '+gaps.map(s=>TacticsFormation.slotLabel(s,formation.template)).join('、')});
    const maps=drawMap(sheet,formation,draft,state);
    function orderItem(order) {
      const item = textNode('li', '');
      // Leave character names literal, even when a character shares the name of a spell.
      let tail = order.line;
      while (tail) {
        const match = draft.people.map(p => ({name:p.name, at:tail.indexOf(p.name)}))
          .filter(p => p.at >= 0).sort((a,b) => a.at - b.at || b.name.length - a.name.length)[0];
        if (!match) { item.append(tail); break; }
        const name = textNode('span', match.name);
        name.dataset.wbSkip = '';
        item.append(tail.slice(0, match.at), name);
        tail = tail.slice(match.at + match.name.length);
      }
      WBGlossary.decorate(item);
      return item;
    }
    el('brief-orders').replaceChildren(...sheet.orders.map(orderItem));
    updateOptions(el('brief-a'), teams[0], el('brief-a').value);
    updateOptions(el('brief-b'), teams[1], el('brief-b').value);
    updateOptions(el('brief-member'), draft.people, state.member);
    const status = el('brief-status');
    status.textContent = '';
    const save=el('brief-save');
    save.disabled=!formation.dirty;
    save.onclick=()=>{
      try {
        TacticsFormation.save(presetId,formation,draft.people);
        save.disabled=true;
        status.textContent='本机方案已保存。';
      } catch (error) { status.textContent=error.message; }
    };
    function selectMember() {
      state.member = el('brief-member').value;
      const lane = state.teams.get(state.member);
      const other = lane === 0 ? '第二击让位' : '第一击在圈外等候';
      const duty = formation.template.slots.find(s => formation.assigned[s.id] === state.member);
      const personal = [preset.name + ' · P1 幽魂盘卷 · ' + state.member,
        duty ? TacticsFormation.slotLabel(duty,formation.template) : '待团长分配',
        ...(duty?.egg ? ['负责区落蛋不足时就近支援邻区。等硬化盾打破再拾蛋，与其他持蛋人间距须大于 3 码。',
          duty.impact==='hold' ? '你被安排留守，持蛋如何处理请和团长确认。' : '按本组轮次进圈破蛋。'] : []),
        sheet.labels[lane] ? sheet.labels[lane] + '  进实际冲击点 10 码分摊，' + other + '。' : duty ? '留守首领。' : '等待补位。',
        ...sheet.orders.filter(o => o.names.includes(state.member)).map(o => o.line)];
      el('brief-personal').textContent = personal.join('\n');
      for (const item of el('brief-map').querySelectorAll('[data-brief-name]')) {
        item.setAttribute('aria-current', String(item.dataset.briefName === state.member));
      }
      for (const player of el('brief-map').querySelectorAll('[data-brief-player]')) {
        player.classList.toggle('brief-current-player',player.dataset.briefPlayer===state.member);
      }
      status.textContent = '';
    }
    selectMember();
    el('brief-member').onchange = selectMember;
    el('brief-swap').disabled = !teams[0].length || !teams[1].length;
    function swap(a,b) {
      const t=formation.template, left=sheet.duties.get(a), right=sheet.duties.get(b);
      if (left?.impact!=='first' || right?.impact!=='second') return;
      // Manual overrides for the impact steps follow the physical spot. Opening egg duties stay with their carriers.
      for (const phase of ['first','second','adds']) {
        const points=t.frames[phase].positions;
        const from = points[left.id], to = points[right.id];
        // An unset position must keep following the impact point when the tail changes sides.
        if (to === undefined) delete points[left.id];
        else points[left.id] = to;
        if (from === undefined) delete points[right.id];
        else points[right.id] = from;
      }
      left.impact='second';
      right.impact='first';
      formation.dirty = true;
      render(draft, presetId, tank, raid);
      status.textContent = b + ' 接第一击，' + a + ' 接第二击。';
    }
    el('brief-swap').onclick = () => swap(el('brief-a').value,el('brief-b').value);
    const zones=el('brief-map').querySelector('.brief-groups');
    let dragging;
    let target;
    function markTarget(next) {
      target?.classList.remove('brief-drop');
      target=next;
      target?.classList.add('brief-drop');
    }
    zones.ondragstart=e=>{
      dragging=e.target.closest('[data-brief-name]');
      if (!dragging) return;
      e.dataTransfer.setData('text/plain',dragging.dataset.briefName);
      e.dataTransfer.effectAllowed='move';
    };
    zones.ondragend=()=>{dragging=null;markTarget(null);};
    zones.ondragleave=e=>{if (!target?.contains(e.relatedTarget)) markTarget(null);};
    zones.ondragover=e=>{
      const dest=e.target.closest('[data-brief-name]');
      if (dragging && dest && dest.dataset.group!==dragging.dataset.group) {
        e.preventDefault();
        markTarget(dest);
        e.dataTransfer.dropEffect='move';
      }
    };
    zones.ondrop=e=>{
      const dest=e.target.closest('[data-brief-name]');
      if (!dragging || !dest || dest.dataset.group===dragging.dataset.group) return;
      e.preventDefault();
      const pair=[dragging,dest].sort((a,b)=>Number(a.dataset.group)-Number(b.dataset.group));
      swap(pair[0].dataset.briefName,pair[1].dataset.briefName);
    };
    el('brief-copy').onclick = async () => {
      const note = el('brief-personal');
      try {
        await navigator.clipboard.writeText(note.textContent);
        status.textContent = '已复制' + state.member + '的作业。';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(note);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = '已选中个人作业，可直接复制。';
      }
    };
    el('brief-png').onclick = async () => {
      try {
        const pictures=await Promise.all(maps.map(board=>FormationImage.rasterize(board)));
        imageOf(sheet,pictures).toBlob(blob => {
          if (!blob) { status.textContent = '长图生成失败，请重试。'; return; }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = '乌拉特克-P1-幽魂盘卷-' + preset.name + '.png';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
          status.textContent = '已生成含两击站位和 '+draft.people.length+' 人分工的长图。';
        }, 'image/png');
      } catch {status.textContent='站位图素材未能载入，请重试下载。';}
    };
  }
  window.TacticsBrief = { render };
})();
