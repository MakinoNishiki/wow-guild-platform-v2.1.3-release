(function () {
  'use strict';
  const { spells, presets, roster } = TacticsData;
  const { solve, remaining, candidates, spellById } = TacticsAssignment;
  const $ = (id) => document.getElementById(id);
  const html = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
    );
  const spellColor = (s) => IconMap.classColor(s.specs[0].split('·')[0]);
  const spellMarkup = (id) => {
    const spell = spellById.get(id);
    return `<span class="spell-name" style="--wb-spell-color:${spellColor(spell)}">${html(spell.name)}</span>`;
  };
  const opt = (v, t, spellId) =>
    `<option value="${html(v)}"${spellId ? ' style="color:' + spellColor(spellById.get(spellId)) + '"' : ''}>${html(t)}</option>`;
  const time = (ms) => {
    const s = Math.round(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const label = (key) => {
    if (!key) return '待补位';
    const [name, id] = JSON.parse(key);
    return `${name} · ${spellById.get(id).name}`;
  };
  const assignmentMarkup = (key) => {
    if (!key) return '待补位';
    const [name, id] = JSON.parse(key);
    return `<span data-wb-skip>${html(name)}</span> · ${spellMarkup(id)}`;
  };
  WBGlossary.register([
    ...TacticsData.journal.map((s) => ({
      id: 'encounter-spell.' + s.id, name: s.name, image: s.image, kind: '史诗 · 乌拉特克',
      href: '#mechanic-' + s.id,
      facts: s.facts, markers: s.markers.map((key) => TacticsData.flags[key]),
    })),
    ...spells.map((s) => ({
      id: 'spell.' + s.id,
      name: s.name,
      image: 'art/' + s.id + '.jpg',
      kind: s.group,
      detail: s.detail,
      ability: s,
      classColor: spellColor(s),
    })),
  ]);
  presets.team = { ...presets.practice, name:'我的团队', note:'按本团出战名单分配 · 预案时点可调整，请对照本团战斗核对' };
  let preset = 'team',
    view = 'plan',
    selected = 0;
  const drafts = new Map();
  const views = ['plan', 'raid', 'duties', 'roster', 'guide', 'brief', 'formation'];
  const evidenceKey = (id) => 'wb:req219:tank-evidence:v1:' + id;
  function savedTankEvidence(id) {
    try {
      return JSON.parse(localStorage.getItem(evidenceKey(id))) || undefined;
    } catch { return undefined; }
  }
  function saveTankEvidence() {
    renderTankRounds();
    try {
      localStorage.setItem(evidenceKey(preset), JSON.stringify(current().tankEvidence));
      return true;
    } catch { return false; }
  }
  function initial(id) {
    const saved = TacticsFormation.read(id).restored;
    const own = TacticsRoster.loadTeam(id);
    const samples = id==='team' ? [] : roster(presets[id].live);
    const people = own?.people || saved || samples;
    const practiceBench = [
      { name: '溪桥', spec: '德鲁伊·恢复', load: [{ id: 102342, cd: 90, charges: 1 }] },
      { name: '雾舟', spec: '武僧·织雾', load: [] },
      { name: '金穗', spec: '圣骑士·神圣', load: [{ id: 31821, cd: 180, charges: 1, devotion: true }] },
    ];
    const samplePool = id==='practice' ? [...samples,...practiceBench] : samples;
    const exampleRoster = own ? own.exampleRoster : !!samples.length && (!saved || saved.every(p=>samplePool.some(s=>s.name===p.name)));
    const bench = own?.bench || (exampleRoster && id==='practice' ? samplePool : []);
    const windows = presets[id].raidWindows.map((w) => ({ ...w }));
    return {
      people,
      exampleRoster,
      tankEvidence: savedTankEvidence(id),
      bench: bench.filter(b => !people.some(p => p.name === b.name)),
      rosterSource: own?.rosterSource || (saved ? '已保存的站位方案' : ''),
      locks: {},
      windows,
      raidLocks: {},
      raidPlan: TacticsAssignment.raidPlan(windows, people, {}),
      plan: solve(presets[id].times, people, {}),
      message: '',
    };
  }
  const current = () => drafts.get(preset),
    times = () => presets[preset].times;
  function saveRoster() {
    try { TacticsRoster.saveTeam(preset,current()); }
    catch { current().rosterStatus='浏览器未能保存，请在离开前导出配置。'; }
  }
  function corridorCarriers(template,assigned,people) {
    const byName=new Map(people.map(p=>[p.name,p]));
    const bySlot=Object.fromEntries(template.slots.map(s=>[s.id,byName.get(assigned[s.id])]));
    const {halls}=TacticsFormation.stageRoles(template,bySlot);
    const duties={};
    for (const [id,row] of Object.entries(halls)) {
      if (row.duty && bySlot[id]) duties[FormationStages.groups.halls[row.g]+row.duty]=bySlot[id].name;
    }
    return duties;
  }
  function reconcileRoster(delta, d) {
    const members = new Map(d.people.map(p => [p.name, p]));
    const member = old => members.get(delta.renamed.get(old) || old);
    const formation = TacticsFormation.sync(preset, delta.previousPeople);
    const previous = { ...formation.assigned };
    for (const slot of formation.template.slots) {
      const pinned = member(formation.locks[slot.id]);
      if (!pinned || (delta.changed.includes(pinned.name) && !TacticsFormation.requirements(slot,pinned)))
        delete formation.locks[slot.id];
      else formation.locks[slot.id] = pinned.name;
      if (member(previous[slot.id])) formation.assigned[slot.id] = member(previous[slot.id]).name;
    }
    TacticsFormation.sync(preset, d.people);
    const slots = formation.template.slots;
    const moved = slots.filter(s => formation.assigned[s.id] !== (delta.renamed.get(previous[s.id]) || previous[s.id])).length;
    const empty = slots.filter(s => !formation.assigned[s.id]).length;
    let released = 0;
    function refreshPin(record, field) {
      if (!record[field]) return;
      const [old, id] = JSON.parse(record[field]);
      const person = member(old);
      if (person && TacticsAssignment.availableLoad(person).some(s => s.id === id)) {
        record[field] = JSON.stringify([person.name,id]);
      } else {
        delete record[field];
        released++;
      }
    }
    for (const pins of [d.locks, d.raidLocks]) {
      for (const key of Object.keys(pins)) refreshPin(pins,key);
    }
    for (const sheet of Object.values(d.duties?.sheets || {})) {
      for (const edit of Object.values(sheet.edits)) {
        for (const key of ['primaryKey','backupKey']) refreshPin(edit,key);
        for (const key of ['blocked','recipient']) {
          if (edit[key] && member(edit[key])) edit[key] = member(edit[key]).name;
          else delete edit[key];
        }
      }
    }
    if (d.tankEvidence?.choices) {
      for (const [round,choice] of Object.entries(d.tankEvidence.choices)) {
        if (!choice.name) continue;
        const tank = member(choice.name);
        if (tank && tank.spec === choice.spec) choice.name = tank.name;
        else delete d.tankEvidence.choices[round];
      }
      try { localStorage.setItem(evidenceKey(preset),JSON.stringify(d.tankEvidence)); }
      catch { d.rosterStatus = '坦克保护安排未能保存到此浏览器。'; }
    }
    const remaining = d.people.filter(p => p.spec === '待确认').length;
    const note = [
      delta.previousPeople.length ? '上场 '+delta.added.length+' 人，下场 '+delta.removed.length+' 人，切专精 '+delta.switched.length+' 人' : '已按出战名单生成站位',
      moved ? moved+' 个位置更新' : '原站位可沿用',
      empty ? empty+' 个位置待补' : '所有位置已分配',
      remaining ? remaining+' 人专精待确认' : '',
      released ? released+' 个原指定技能需重新分配' : '',
    ].filter(Boolean);
    if (delta.previousPeople.length) {
      const before=corridorCarriers(formation.template,previous,delta.previousPeople);
      const after=corridorCarriers(formation.template,formation.assigned,d.people);
      for (const job of new Set([...Object.keys(before),...Object.keys(after)])) {
        if ((delta.renamed.get(before[job]) || before[job])!==after[job])
          note.push(job+' '+(before[job] || '待补位')+' → '+(after[job] || '待补位'));
      }
    }
    if (formation.saved && formation.dirty) {
      try { TacticsFormation.save(preset,formation,d.people); }
      catch (e) { note.push(e.message); }
    }
    d.rosterUpdate = note.join(' · ');
  }
  function annotate(container) {
    WBGlossary.decorate(container);
  }
  function diff(before, after) {
    return after.flatMap((key, i) =>
      before[i] === key
        ? []
        : [`${time(times()[i])}　${assignmentMarkup(before[i])} → ${assignmentMarkup(key)}`],
    );
  }
  function recalc(reason) {
    const d = current(),
      prev = d.plan;
    d.plan = solve(times(), d.people, d.locks, prev);
    const changes = diff(prev, d.plan);
    const oldRaid = d.raidPlan;
    TacticsRaid.prepare(d);
    d.raidPlan = TacticsAssignment.raidPlan(d.windows, d.people, d.raidLocks, oldRaid);
    d.raidPlan.forEach((k, i) => {
      if (k !== oldRaid[i])
        changes.push(
          time(d.windows[i].start) +
            ' 团队减伤　' +
            assignmentMarkup(oldRaid[i]) +
            ' → ' +
            assignmentMarkup(k),
        );
    });
    d.message = [html(reason), ...(changes.length ? changes : ['各轮原分配均可沿用。'])].join('\n');
    render();
  }
  function render() {
    WBGlossary.hide();
    const d = current();
    $('preset').closest('.context').hidden = view === 'guide';
    $('context-note').textContent = presets[preset].note;
    $('log-link').hidden = !presets[preset].url;
    if (presets[preset].url) $('log-link').href = presets[preset].url;
    const empty = !d.people.length && view!=='roster' && view!=='guide';
    $('team-empty').hidden=!empty;
    for (const section of views) $(section).hidden = empty || view !== section;
    if (view !== 'duties') $('duties').replaceChildren();
    if (view !== 'raid') {
      $('raid-rows').replaceChildren(); $('axis-extras-body').replaceChildren();
    }
    document.querySelector('.hero .kicker').textContent = view === 'duties' ? '团队战术' : '烈毒之渊 · 史诗 M8';
    document.querySelector('.hero h1').innerHTML = view === 'duties' ? '团队<span>应对排程</span>' : '乌拉特克<span>战术规划器</span>';
    document
      .querySelectorAll('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    if(empty) return;
    if (view === 'brief') {
      TacticsBrief.render(d, preset, TacticsTank.assignment(tankContext()), TacticsRaid.snapshot(d, preset));
      return;
    }
    if (view === 'formation') {
      $('formation-roster-update').textContent = d.rosterUpdate || '';
      $('formation-roster-update').hidden = !d.rosterUpdate;
      TacticsFormationEditor.render(d, preset, () => {
        showView('roster');
        openFormationRoster(() => {
          showView('formation');
          $('fm-roster').focus();
        });
      }, people => {
        TacticsRoster.apply(d,people,'可编辑站位方案');
        saveRoster();
        recalc('已载入站位方案的出战名单。');
      });
      return;
    }
    if (view === 'guide') {
      renderGuide();
      return;
    }
    if (view === 'roster') {
      renderRoster();
      return;
    }
    if (view === 'duties') {
      TacticsDuties.render($('duties'), d, { preset, openRoster: () => showView('roster'), openMechanic });
      return;
    }
    $(view === 'raid' ? 'raid-swap' : 'tank-swap').append($('swap-box'));
    const out = $('out').value,
      sub = $('in').value;
    $('out').innerHTML = d.people.map((p) => opt(p.name, p.name + ' · ' + p.spec)).join('');
    $('out').value = d.people.some((p) => p.name === out) ? out : d.people[2].name;
    $('in').innerHTML = d.bench.map((p) => opt(p.name, p.name + ' · ' + p.spec)).join('');
    $('bench-note').textContent=d.bench.length ? (d.exampleRoster ? '演练替补，仅供示例试换。' : '替补来自本团名单。') : '尚无可换入的替补。';
    if (d.bench.some((p) => p.name === sub)) $('in').value = sub;
    $('in').disabled = $('replace').disabled = !d.bench.length;
    $('changes').innerHTML = d.message;
    $('changes').querySelectorAll('.spell-name').forEach(annotate);
    $('changes').style.whiteSpace = 'pre-line';
    if (view === 'raid') {
      $('axis-source').textContent = presets[preset].live
        ? '时间取自本把 WCL，恶臭痛击只排首击。每窗分别安排受击前保护和受击后回血，按出战名单确认的技能计算。'
        : '按机制从上往下排。受击前开保护，受击后安排治疗；调整站位、时间或出战名单会重新计算可用技能。';
      TacticsRaid.display(d, { el: $, time, html, label, opt, preset, redraw:render, openRoster:()=>showView('roster') });
    } else {
      renderTankRounds();
      detail();
      TacticsTank.render($('tank-evidence'), tankContext());
    }
    swapPreview();
  }
  function tankContext() {
    return { draft: current(), presetId: preset, round: selected, times: times(), onChange: saveTankEvidence };
  }
  function renderTankRounds() {
    const work = TacticsTank.assignment(tankContext());
    $('coverage').textContent = work.assigned + ' / ' + work.rows.length + ' 轮已有安排' +
      (work.missing ? ' · ' + work.missing + ' 轮待处理' : '');
    $('coverage').classList.toggle('warn', work.missing > 0);
    $('tank-copy-state').textContent='';
    $('tank-copy-text').hidden=true;
    $('rounds').innerHTML = work.rows.map((row, i) => {
      const actions = row.actions.map(a=>`<span><span data-wb-skip>${html(a.name)}</span> ${a.self?'开':'给 '+html(a.target)} ${spellMarkup(a.spellId)}</span>`).join('');
      const status = row.gap || row.status;
      return `<button type="button" class="round tank-work-round" data-round="${i}" aria-pressed="${i === selected}" aria-controls="tank-evidence"><span><time>${row.timeText}</time><small>第 ${i+1} 轮 · 蛇母之怒</small></span><span class="tank-recipient">${html(row.tankName || '待定')}<small>承伤坦克</small></span><span class="tank-commands">${actions || '保护待补位'}${row.actions.length ? '<small>施放 '+row.atText+'</small>' : ''}</span><span class="tank-round-state ${row.gap?'warn':''}">${html(status)}</span></button>`;
    }).join('');
  }
  $('copy-tank-assignment').onclick = async () => {
    const work=TacticsTank.assignment(tankContext());
    const output=$('tank-copy-text'), state=$('tank-copy-state');
    try {
      await navigator.clipboard.writeText(work.text);
      if (work.text===TacticsTank.assignment(tankContext()).text) state.textContent='已复制 '+work.rows.length+' 轮作业';
    } catch {
      if (work.text!==TacticsTank.assignment(tankContext()).text) return;
      output.value=work.text; output.hidden=false; output.focus(); output.select();
      state.textContent='全轮作业已选中，可直接复制。';
    }
  };
  function swapReport() {
    return TacticsRaid.comparison(current(), $('out').value, $('in').value, presets[preset]);
  }
  function swapPreview() {
    $('copy-state').textContent = '';
    $('evidence-text').hidden = true;
    $('swap-preview').innerHTML = TacticsRaid.preview(swapReport(), {
      time,
      html,
      assignmentMarkup,
      spellMarkup,
    });
    $('swap-preview').querySelectorAll('.spell-name,.muted').forEach(annotate);
  }
  $('out').onchange = $('in').onchange = swapPreview;
  $('copy-evidence').onclick = async () => {
    const report = swapReport();
    if (!report) return;
    report.tank.recommendations = TacticsTank.summary(tankContext());
    report.teamDuties = TacticsDuties.snapshot(current(), preset);
    report.teamAxis = TacticsRaid.snapshot(current(), preset);
    const value = JSON.stringify(report, null, 2);
    try {
      await navigator.clipboard.writeText(value);
      $('copy-state').textContent = '已复制';
    } catch {
      $('evidence-text').hidden = false;
      $('evidence-text').value = value;
      $('evidence-text').select();
      $('copy-state').textContent = '可复制下方已选中的数据';
    }
  };
  $('raid-rows').onchange = (e) => {
    const d = current();
    if (e.target.matches('[data-position]'))
      d.windows[Number(e.target.dataset.position)].formation = e.target.value;
    else if (e.target.matches('[data-impact-time]')) {
      const i = Number(e.target.dataset.impactTime), row = d.windows[i];
      const at = TacticsDuties.parseAt(e.target.value);
      const original = {...row};
      const previousHeals=TacticsDuties.snapshot(d,preset,true).rows;
      if (at !== null) {
        const delta = at - row.start;
        row.start = at; row.end += delta;
        if (row.protectionAt != null) row.protectionAt += delta;
      }
      const trial = TacticsAssignment.raidPlan(d.windows,d.people,d.raidLocks,d.raidPlan);
      const lost = Object.keys(d.raidLocks).find(k=>d.raidPlan[k]===d.raidLocks[k] && trial[k]!==d.raidLocks[k]);
      const nextHeals=TacticsDuties.snapshot(d,preset,true).rows;
      const invalidRecovery=nextHeals.find(r=>{
        const old=previousHeals.find(s=>s.id===r.id);
        return old && ((old.canUse && !r.canUse && r.outcome!=='skip') ||
          (r.primaryKey && old.primary===r.primaryKey && r.primary!==r.primaryKey) ||
          (r.backupKey && old.backup===r.backupKey && r.backup!==r.backupKey));
      });
      if (at === null || lost !== undefined || invalidRecovery) {
        Object.assign(row,original);
        e.target.value=time(row.start);
        $('axis-error-'+i).textContent=at===null?'请输入分:秒，例如 02:15。': invalidRecovery ?
          '与 '+time(invalidRecovery.at)+' 已指定的团队支援冲突。'+invalidRecovery.coverage :
          '这个时间会占用第 '+(Number(lost)+1)+' 窗已锁定的保护。';
        e.target.focus(); return;
      }
    } else if (e.target.matches('[data-assignee]')) {
      const i = Number(e.target.dataset.assignee),
        key = e.target.value;
      if (key) {
        const trial = TacticsAssignment.raidPlan(
          d.windows,
          d.people,
          { ...d.raidLocks, [i]: key },
          d.raidPlan,
        );
        if (
          trial[i] !== key ||
          Object.keys(d.raidLocks).some(
            (j) => Number(j) !== i && d.raidPlan[j] && trial[j] !== d.raidLocks[j],
          )
        ) {
          const rows = TacticsRaid.describe(d.windows, d.people, d.raidPlan, d.raidLocks);
          const option = rows[i].choices.find((c) => c.key === key);
          const conflict = Object.keys(d.raidLocks).find((j) => Number(j) !== i && trial[j] !== d.raidLocks[j]);
          const reason = option?.reason || (conflict !== undefined ? '会占用 ' + time(d.windows[conflict].start) + ' 已指定的技能。' : '这个窗口缺少可用的人选。');
          d.message = '指定冲突。' + html(reason);
          render();
          const select = $('raid-rows').querySelector('[data-assignee="' + i + '"]');
          const notice = $('axis-error-' + i);
          notice.textContent = reason;
          select.setAttribute('aria-invalid', 'true');
          select.focus();
          return;
        }
        d.raidLocks[i] = key;
      } else delete d.raidLocks[i];
    } else return;
    recalc('已更新团队减伤预案。');
    const attr = ['data-position','data-assignee','data-impact-time'].find(name=>e.target.hasAttribute(name));
    if (attr) $('raid-rows').querySelector('['+attr+'="'+e.target.getAttribute(attr)+'"]')?.focus({preventScroll:true});
  };
  $('raid-rows').addEventListener('click', e=>{
    const legacy=e.target.closest('[data-clear-legacy]');
    if (legacy) {
      const d=current(), i=Number(legacy.dataset.clearLegacy), w=d.windows[i];
      delete w.skip; delete w.protectionAt; delete w.requiredGroup; delete w.legacyDuty; delete d.raidLocks[i];
      recalc('已恢复自动保护。'); return;
    }
    const remove=e.target.closest('[data-remove-window]');
    if (remove) {
      const d=current(), index=Number(remove.dataset.removeWindow);
      if (!d.windows[index]?.custom) return;
      const sheet=d.duties?.sheets?.m8;
      for (let i=index;i<d.windows.length;i++) {
        if (d.raidLocks[i+1]) d.raidLocks[i]=d.raidLocks[i+1]; else delete d.raidLocks[i];
        if (!sheet) continue;
        const next=sheet.edits['w'+(i+1)+'heal'], key='w'+i+'heal';
        if (next) sheet.edits[key]=next; else delete sheet.edits[key];
      }
      d.windows.splice(index,1); d.raidPlan.splice(index,1); d.openRecovery=null;
      recalc('已移除自设承伤窗口。'); return;
    }
    const button=e.target.closest('[data-edit-recovery]');
    if (!button) return;
    const d=current(), index=Number(button.dataset.editRecovery);
    d.openRecovery=d.openRecovery===index ? null : index;
    render();
    $('raid-rows').querySelector('[data-edit-recovery="'+index+'"]').focus({preventScroll:true});
  });
  $('axis-add-form').onsubmit=e=>{
    e.preventDefault();
    const form=e.currentTarget, fd=new FormData(form), d=current();
    const start=TacticsDuties.parseAt(fd.get('at')), end=fd.get('end') ? TacticsDuties.parseAt(fd.get('end')) : start;
    const spellId=Number(fd.get('mechanic')), formation=fd.get('formation');
    const error = form.querySelector('[role="alert"]');
    if (start===null || end===null || end<start || (spellId===1299010 && end===start)) {
      error.textContent='请填写有效的分:秒；连续两击的末击应晚于首击。';return;
    }
    if (d.windows.some(w=>w.spellId===spellId && w.start===start)) {error.textContent='此时已安排同一机制，请调整原窗口。';return;}
    d.windows.push({name:TacticsData.byEvent(spellId).name,spellId,start,end,formation,custom:true});
    error.textContent=''; form.reset();
    recalc('已添加承伤窗口。');
  };
  function detail() {
    const d = current(),
      i = selected,
      key = d.plan[i],
      t = times()[i],
      opts = candidates(d.people);
    $('detail-head').textContent = '第 ' + (i + 1) + ' 轮 · ' + time(t);
    $('detail-icon').src = key ? 'art/' + JSON.parse(key)[1] + '.jpg' : '../../assets/icons/terms/shield.svg';
    const past = d.plan.slice(0, i).map((k, j) => ({ key: k, time: times()[j] }));
    const rows = opts.map((c) => {
      const gap = remaining(c, past, t);
      const old = past.filter((u) => u.key === c.key).at(-1);
      const msg = gap
        ? `还差 ${gap} 秒，${time(t + gap * 1000)} 左右可用`
        : old
          ? '已恢复可用'
          : '已确认技能，可用';
      return `<div class="detail-row"><b>${assignmentMarkup(c.key)}</b><p class="${gap ? 'warn' : 'positive'}">${msg} · ${c.cd} 秒冷却 / ${c.charges} 层</p></div>`;
    });
    const lock = d.locks[i];
    $('details').innerHTML =
      `<p class="tank-call">${key ? assignmentMarkup(key) + ' → 当前坦克' : '当前坦克缺少外部减伤'}</p><p class="muted">${lock ? '团长已指定外援' : '可调用的外援'} · 按本轮机制时刻检查冷却。是否动用外援，请结合左侧的承伤依据。</p>${lock ? `<p>锁定位　${assignmentMarkup(lock)}${key ? '' : ' · <b class="warn">暂不可用</b>'}</p>` : ''}${rows.join('') || '<p class="detail-row warn">本名单尚无已确认的外部减伤。到「出战名单」核实专精与已点技能。</p>'}`;
    annotate($('details'));
    $('pick').innerHTML = opts.map((c) => opt(c.key, label(c.key), c.id)).join('');
    if (key) $('pick').value = key;
    $('pick').disabled = !!lock || !opts.length;
    $('lock').disabled = !lock && !opts.length;
    $('lock').textContent = lock ? '解除本轮锁定' : '锁定所选安排';
    forecast();
  }
  function forecast() {
    const d = current(),
      pick = $('pick').value;
    $('pick').style.color = $('pick').selectedOptions[0]?.style.color || '';
    $('pick').removeAttribute('aria-invalid');
    $('forecast').classList.remove('assignment-error');
    if (d.locks[selected]) {
      $('forecast').textContent = '重算会保留这项指定。角色离场或技能不可用时保留空缺。';
      return;
    }
    if (!pick) {
      $('forecast').textContent = '等待可用人选。';
      return;
    }
    const trial = solve(times(), d.people, { ...d.locks, [selected]: pick }, d.plan);
    const conflict = Object.keys(d.locks).find((i) => d.plan[i] === d.locks[i] && trial[i] !== d.locks[i]);
    const blocked = trial[selected] !== pick || conflict !== undefined;
    $('lock').disabled = blocked;
    if (blocked) {
      const member = candidates(d.people).find((c) => c.key === pick);
      const lockedCasts = times().slice(0, selected).flatMap((t, i) =>
        d.locks[i] === pick && d.plan[i] === pick ? [{ key: pick, time: t }] : []);
      const seconds = member ? remaining(member, lockedCasts, times()[selected]) : 0;
      $('forecast').textContent = seconds
        ? '冷却还差 ' + seconds + ' 秒，' + time(times()[selected] + seconds * 1000) + ' 可用。'
        :
        conflict !== undefined
          ? '会占用 ' + time(times()[conflict]) + ' 已锁定的技能，请改选人选。'
          : '已锁定轮次占用了这项技能，请改选人选。';
      $('pick').setAttribute('aria-invalid', 'true');
      $('forecast').classList.add('assignment-error');
      return;
    }
    const changes = diff(d.plan, trial);
    $('forecast').innerHTML = changes.length ? '锁定后 ' + changes.join(' / ') : '锁定后其余分工可沿用。';
    annotate($('forecast'));
  }
  function renderRoster() {
    const d = current();
    $('roster-title').textContent = d.people.length + ' 名出战角色';
    $('roster-note').textContent =
      (d.rosterSource ? '当前名单来自' + d.rosterSource + '。' : !d.people.length ? '先导入本团名单。' : presets[preset].live ? '上场专精取自本次日志，姓名已匿名。' : '当前使用演练阵容。') +
      ' 勾选本次出战可用的技能，供减伤、恢复、支援和主备分工使用。';
    $('roster-status').textContent = [d.rosterStatus, d.rosterUpdate].filter(Boolean).join(' ');
    $('team-position').disabled=!d.people.length;
    $('edit').disabled=$('save-roster').disabled=!d.people.length;
    $('bench-count').textContent=d.bench.length+' 人';
    $('bench-members').replaceChildren(...d.bench.map((p,i)=>{
      const row=document.createElement('details'),summary=document.createElement('summary'),remove=document.createElement('button');
      row.dataset.reserve=p.name;summary.textContent=p.name+' · '+p.spec;row.append(summary);
      const select=document.createElement('select');select.setAttribute('aria-label','替补 '+p.name+' 的专精');TacticsRoster.specOptions(select,p.classHint,p.spec);
      select.onchange=()=>{p.spec=select.value;if(p.spec!=='待确认')p.classHint=p.spec.split('·')[0];p.load=p.load.filter(l=>spellById.get(l.id)?.specs.includes(p.spec));saveRoster();renderRoster();$('bench-members').children[i].open=true;};
      const skills=document.createElement('div');
      skills.innerHTML=TacticsLibrary.rosterSkills(spells.filter(s=>s.specs.includes(p.spec)),p,i,html,true);
      skills.onchange=e=>{
        const input=e.target;
        if(input.hasAttribute('data-bench-aura')){
          const s=p.load.find(l=>l.id===31821);if(s)s.devotion=input.checked;
        }else if(input.hasAttribute('data-bench-skill')){
          const id=Number(input.dataset.spell);p.load=p.load.filter(l=>l.id!==id);
          if(input.checked)p.load.push({id,cd:TacticsData.baseCd(spellById.get(id),p.spec),charges:1});
        }else return;
        saveRoster();renderRoster();$('bench-members').children[i].open=true;
      };
      remove.type='button';remove.textContent='移除替补';remove.setAttribute('aria-label','移除替补 '+p.name);
      remove.onclick=()=>{d.bench.splice(i,1);saveRoster();renderRoster();};row.append(select,skills,remove);return row;
    }));
    $('members').innerHTML = d.people
      .map((p, i) => {
        const allowed = spells.filter((s) => s.specs.includes(p.spec));
        const [cls, spec] = p.spec === '待确认' ? [p.classHint || '', '待确认'] : p.spec.split('·');
        const specArt = IconMap.specIcon(cls, spec === '狂暴' ? '狂怒' : spec);
        const classArt = IconMap.classIcon(cls);
        const portrait = specArt || classArt;
        const icon = portrait ? '<span class="roster-portrait"><img src="../../' + portrait + '" width="32" height="32" alt="">' +
          (specArt && classArt ? '<img class="class-corner" src="../../' + classArt + '" alt="">' : '') + '</span>' : '';
        return `<div class="member"><div class="roster-identity">${icon}<div><strong data-wb-skip>${html(p.name)}</strong><small style="color:${IconMap.classColor(cls) || 'var(--dim)'}">${html(cls && spec === '待确认' ? cls + ' · 专精待确认' : p.spec)}</small></div></div><select data-member-spec="${i}" aria-label="修改${html(p.name)}的专精"></select>${TacticsLibrary.rosterSkills(allowed,p,i,html)}</div>`;
      })
      .join('');
    for(const select of $('members').querySelectorAll('[data-member-spec]')) {
      const p=d.people[Number(select.dataset.memberSpec)];
      TacticsRoster.specOptions(select,p.classHint,p.spec);
    }
    annotate($('members'));
  }
  function selectPreset(k) {
    stop();
    preset = k;
    selected = 0;
    if (!drafts.has(k)) drafts.set(k, initial(k));
    $('editor').hidden = true;
    $('error').textContent = '';
    render();
  }
  $('preset').innerHTML = opt('team', presets.team.name) + opt('practice', presets.practice.name);
  $('preset').onchange = () => {
    const url = new URL(location.href);
    {
      url.searchParams.set('preset', $('preset').value);
      history.replaceState(history.state, '', url);
    }
    selectPreset($('preset').value);
  };
  function showView(v, hash = '#view-' + v) {
    stop();
    if (view === 'formation' && v !== view) TacticsFormationEditor.leave();
    view = v;
    const libraryOnly = ['#view-skills', '#view-tags', '#view-enhancements'].includes(hash);
    $('guide').classList.toggle('library-only', libraryOnly);
    $('open-library').setAttribute('aria-pressed', String(libraryOnly));
    if (v !== 'guide') $('back-to-assignment').hidden = true;
    render();
    if (libraryOnly) $('tabs').querySelector('[data-view="guide"]').setAttribute('aria-pressed', 'false');
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }
  function openMechanic(id, navigate = true) {
    id = Number(id);
    if (!TacticsData.byId.has(id)) return false;
    const hash = '#mechanic-' + id;
    if (navigate && location.hash !== hash) {
      history.replaceState({ guide: view === 'guide' ? TacticsGuide.state() : null }, '', location.href);
      history.pushState(null, '', hash);
    }
    TacticsGuide.prepareMechanic(id);
    $('back-to-assignment').hidden = true;
    showView('guide', hash);
    const heading = $('mechanic-view').querySelector('h2');
    heading.focus({ preventScroll: true });
    $('mechanic-view').scrollIntoView({ block: 'start' });
    return true;
  }
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a.wb-term[href^="#mechanic-"]');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openMechanic(link.hash.slice(10));
  });
  addEventListener('hashchange', () => {
    const requested = location.hash.replace(/^#(?:view-)?/, '') || 'formation';
    if (requested.startsWith('mechanic-') && openMechanic(requested.slice(9), false)) return;
    if (['skills','tags','enhancements'].includes(requested)) {
      openSkills(requested);
      return;
    }
    if (requested === 'guide' && history.state?.guide) TacticsGuide.restore(history.state.guide);
    if (views.includes(requested)) showView(requested);
  });
  function openSkills(section = 'skills') {
    if (section === 'enhancements') $('skill-enhanced-only').checked = true;
    if (section === 'tags') $('skill-enhanced-only').checked = false;
    showView('guide', '#view-' + section);
    $('skill-dictionary').open = section === 'tags';
    if (section === 'tags') {
      $('skill-dictionary').querySelector('summary').focus({preventScroll:true});
    } else $('search').focus({ preventScroll: true });
    $('skill-library').scrollIntoView({ block: 'start' });
  }
  $('open-library').onclick = () => openSkills();
  $('tabs').onclick = (e) => {
    const b = e.target.closest('[data-view]');
    if (b) showView(b.dataset.view);
  };
  for (const page of ['plan', 'raid']) {
    $(page).addEventListener('click', (event) => {
      const b = event.target.closest('[data-study]');
      if (!b) return;
      const origin = b.dataset.window;
      openMechanic(b.dataset.study);
      const back = $('back-to-assignment');
      back.textContent = page === 'plan' ? '← 回到第 ' + (selected + 1) + ' 轮坦克保护' : '← 回到第 ' + (Number(origin) + 1) + ' 个团队减伤窗口';
      back.hidden = false;
      back.focus();
      back.onclick = () => {
        showView(page);
        const button = page === 'plan' ? $('plan').querySelector('[data-study]') : $('raid').querySelector('[data-window="' + origin + '"]');
        button?.focus();
      };
    });
  }
  $('rounds').onclick = (e) => {
    const b = e.target.closest('[data-round]');
    if (b) {
      selected = Number(b.dataset.round);
      render();
      $('rounds').children[selected].focus();
    }
  };
  $('pick').onchange = forecast;
  $('lock').onclick = () => {
    const d = current();
    if (d.locks[selected]) delete d.locks[selected];
    else if ($('pick').value) d.locks[selected] = $('pick').value;
    recalc('已更新本轮锁定。');
  };
  $('replace').onclick = () => {
    const d = current(),
      i = d.people.findIndex((p) => p.name === $('out').value),
      j = d.bench.findIndex((p) => p.name === $('in').value);
    if (i < 0 || j < 0) return;
    const removed = d.people[i],
      added = d.bench[j];
    const before = d.people.slice();
    d.people[i] = added;
    d.bench[j] = removed;
    reconcileRoster(TacticsRoster.changes(before,d.people),d);
    saveRoster();
    recalc(`${removed.name} 下场，${added.name} 上场。`);
  };
  const openFormationRoster = TacticsRoster.connect({
    current, recalc: message=>{saveRoster();recalc(message);}, onApply: reconcileRoster,
    editingRoster: () => view === 'roster', presetName: () => presets[preset].name,
  });
  $('team-start').onclick=()=>{showView('roster');openFormationRoster(()=>showView('formation'));};
  $('team-example').onclick=()=>{$('preset').value='practice';$('preset').onchange();};
  $('team-position').onclick=()=>showView('formation');
  $('team-open-plan').onclick=()=>$('team-plan-file').click();
  $('team-plan-file').onchange=async event=>{
    const file=event.target.files[0],d=current(),id=preset;event.target.value='';
    if(!file) return;
    try {
      if(file.size>192*1024) throw Error('请选择 192 KB 以内的含名单方案。');
      const loaded=await TacticsFormation.readFile(JSON.parse(await file.text()));
      if(!loaded.people) throw Error('请使用「导出含名单方案」生成的文件。');
      if(d!==current() || $('team-empty').hidden) return;
      const st=TacticsFormation.read(id);
      Object.assign(st,{template:loaded.template,assigned:loaded.assigned,locks:loaded.locks,dirty:true});
      TacticsRoster.apply(d,loaded.people,'含名单方案');saveRoster();recalc('已载入含名单方案。');showView('formation');
    } catch(e) { $('team-start-status').textContent=e.message; }
  };
  TacticsRoster.specOptions($('bench-spec'));
  $('manage-bench').onclick=e=>{e.preventDefault();showView('roster');$('bench-editor').open=true;$('bench-name').focus();};
  $('bench-add').onsubmit=e=>{
    e.preventDefault();const d=current(), name=$('bench-name').value.trim();
    if(!TacticsRoster.validName(name) || [...d.people,...d.bench].some(p=>p.name===name) || d.bench.length>=40){
      $('bench-status').textContent='请核对角色名与同名成员，替补最多 40 人。';return;
    }
    d.bench.push({name,spec:$('bench-spec').value,load:[]});saveRoster();$('bench-add').reset();
    renderRoster();$('bench-status').textContent='已添加 '+name+'。';
  };
  $('members').onchange = (e) => {
    if(e.target.matches('[data-member-spec]')) {
      const p=current().people[Number(e.target.dataset.memberSpec)];
      const before = current().people.map(person => person === p ? { ...p } : person);
      p.spec=e.target.value;if(p.spec!=='待确认')p.classHint=p.spec.split('·')[0];
      p.load=p.load.filter(l=>spellById.get(l.id)?.specs.includes(p.spec));
      reconcileRoster(TacticsRoster.changes(before,current().people),current());
      saveRoster();recalc('已更新 '+p.name+' 的专精。');
      $('members').querySelector('[data-member-spec="'+e.target.dataset.memberSpec+'"]')?.focus();
      return;
    }
    if (e.target.matches('[data-aura]')) {
      const i = e.target.dataset.aura,
        ability = current().people[i].load.find((l) => l.id === 31821);
      if (e.target.checked) ability.devotion = true;
      else delete ability.devotion;
      $('editor').hidden = true;
      saveRoster();recalc('已更新虔诚光环配置。');
      $('members')
        .querySelector('[data-aura="' + i + '"]')
        .focus();
      return;
    }
    if (!e.target.matches('[data-member]')) return;
    const p = current().people[Number(e.target.dataset.member)],
      id = Number(e.target.dataset.spell);
    p.load = p.load.filter((l) => l.id !== id);
    if (e.target.checked) p.load.push({ id, cd: TacticsData.baseCd(spellById.get(id), p.spec), charges: 1 });
    $('editor').hidden = true;
    saveRoster();recalc('已重新核对 ' + p.name + ' 的技能。');
    $('members')
      .querySelector(`[data-member="${current().people.indexOf(p)}"][data-spell="${id}"]`)
      ?.focus();
  };
  function stop() { TacticsGuide.suspend(); }
  function specBadges(spell) {
    const [cls] = spell.specs[0].split('·');
    return (
      '<div class="spec-family" style="--class-color:' +
      IconMap.classColor(cls) +
      '"><b><img src="../../' +
      IconMap.classIcon(cls) +
      '" alt="">' +
      cls +
      '</b><div>' +
      [...new Set(spell.specs.map((s) => s.replace('战士·狂暴', '战士·狂怒')))]
        .map((s) => {
          const [c, spec] = s.split('·');
          return (
            '<span class="spec-badge"><img src="../../' +
            IconMap.specIcon(c, spec) +
            '" alt="">' +
            spec +
            '</span>'
          );
        })
        .join('') +
      '</div></div>'
    );
  }
  function renderSkills() {
    TacticsLibrary.init(renderSkills);
    $('skills').innerHTML =
      TacticsLibrary.results()
        .map(
          (s) =>
            `<div class="skill" data-skill="${s.id}"><div class="skill-title"><img class="spicon" src="art/${s.id}.jpg" alt=""><b data-wb-icon-present>${s.name}</b></div>${specBadges(s)}<p>${s.detail}</p><p>${s.group} · ${s.cd ? '基础冷却 ' + s.cd + ' 秒' : '无独立冷却'}${s.duration > 0 ? ' · 持续 ' + s.duration + ' 秒' : ''}</p><a href="${s.source}" target="_blank" rel="noopener">技能 ${s.id} ↗</a></div>`,
        )
        .join('') || '<p>没有匹配的技能。</p>';
    TacticsLibrary.decorateCards($('skills'));
    annotate($('skills'));
  }
  function renderGuide() {
    const groups = [
      ['伤害系别', WBGlossary.terms.filter((e) => e.kind === '伤害系别')],
      ['效果与技能', WBGlossary.terms.filter((e) => e.kind !== '伤害系别')],
    ];
    $('terms').innerHTML = groups
      .map(
        ([title, items]) =>
          `<div class="term-group"><h3>${title}</h3><div>${items.map((e) => `<span>${e.name}</span>`).join('')}</div></div>`,
      )
      .join('');
    annotate($('terms'));
    TacticsGuide.mount();
    renderSkills();
  }
  $('search').oninput = renderSkills;
  document.querySelectorAll('.intro,[data-combat-text]').forEach(annotate);
  const initialView = location.hash.replace(/^#(?:view-)?/, '') || 'formation';
  view = views.includes(initialView) ? initialView : initialView.startsWith('mechanic-') ? 'guide' : 'plan';
  if (view === 'guide' && initialView.startsWith('mechanic-')) TacticsGuide.prepareMechanic(Number(initialView.slice(9)));
  const entry = new URLSearchParams(location.search);
  function restoreEarlierTeam(key) {
    if (!['local','pull4','pull5'].includes(key)) return false;
    if (TacticsRoster.loadTeam('team')?.people.length || TacticsFormation.read('team').restored) return false;
    const saved = TacticsRoster.loadTeam(key);
    const previous = TacticsFormation.read(key);
    // Historical pulls shipped with anonymised examples. Migrate only a real,
    // user-saved lineup; keep the original keys available to earlier versions.
    if (key !== 'local' && (!saved || saved.exampleRoster || !saved.rosterSource)) return false;
    const people = saved?.people || previous.restored;
    if (!people?.length) return false;
    const d = initial('team');
    TacticsRoster.apply(d,people,saved?.rosterSource || '上次保存的本团配置',saved?.bench);
    d.plan = solve(presets.team.times,people,d.locks);
    d.raidPlan = TacticsAssignment.raidPlan(d.windows,people,d.raidLocks);
    drafts.set('team',d);
    const formation = TacticsFormation.read('team');
    if (previous.restored) {
      Object.assign(formation,{template:previous.template,assigned:{...previous.assigned},locks:{...previous.locks}});
      TacticsFormation.sync('team',people);
    }
    try {
      TacticsRoster.saveTeam('team',d);
      if (previous.restored) TacticsFormation.save('team',formation,people);
    } catch { d.rosterStatus = '已载入旧阵容，请导出一份名单备份。'; }
    return true;
  }
  function enterPlanner() {
    const requested = entry.get('preset');
    const restored = restoreEarlierTeam(requested);
    const entryPreset = !restored && ['practice','pull4','pull5'].includes(requested) ? 'practice' : 'team';
    if (requested && requested !== entryPreset) {
      const url = new URL(location.href);
      url.searchParams.set('preset', entryPreset);
      history.replaceState(history.state, '', url);
    }
    const chapter=entry.get('chapter');
    if (chapter && Object.hasOwn(FormationStages.chapters,chapter)) {
      FormationStages.selected.set(entryPreset,chapter);
      const step=entry.get('step');
      if ((FormationStages.chapters[chapter].steps || TacticsFormation.steps).some(([id])=>id===step))
        FormationStages.selectedSteps.set(entryPreset+'|'+chapter,step);
    }
    selectPreset(entryPreset);
    $('preset').value = entryPreset;
    if (view === 'duties' && current().duties && entry.get('scenario') === 'm7') {
      current().duties.scenario = 'm7';
      render();
    }
    const entryRound = Number(entry.get('round'));
    if (view === 'plan' && Number.isInteger(entryRound) && entryRound > 1 && entryRound <= times().length) {
      selected = entryRound - 1;
      render();
    }
    if (['skills','tags','enhancements'].includes(initialView)) openSkills(initialView);
  }
  enterPlanner();
})();
