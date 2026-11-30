(function () {
  'use strict';
  const { raidGroups, candidates, remaining, windowIssue, protectionTime, schoolFor, continues, spellById, raidPlan } = TacticsAssignment;
  const formationNames = { stack: '同一集合点', spread: '分散 · 光环范围内' };
  const effectNames={all:'全部用途',reduce:'伤害减免',life:'提高生命上限',chance:'概率规避',heal:'团队抬血',mana:'法力支援'};
  const filterByDraft=new WeakMap();
  function protectionEffect(group) {
    if (group==='团队生命上限') return 'life';
    if (group==='区域概率规避') return 'chance';
    return 'reduce';
  }
  // Older reviews let a leader pin the same pre-impact slot in either workspace.
  // A main-axis pin remains authoritative. Keep the original sheet for readback.
  function prepare(d) {
    if (d.axisMigrated) return;
    const sheet = d.duties?.sheets?.m8;
    if (sheet) {
      for (const old of sheet.added || []) {
        if (!['magic','life'].includes(old.need)) continue;
        const event = {...old,...sheet.edits[old.id]};
        d.windows.push({ name:event.name, start:event.at,end:event.at,formation:event.need==='magic'?'stack':'spread',
          school:event.need==='magic'?'自然':'待核', requiredGroup:event.need==='magic'?'区域魔法减伤':'团队生命上限', legacyId:event.id,custom:true });
      }
      d.windows.forEach((w,i) => {
        const prev = sheet.edits?.[w.legacyId || 'w'+i];
        if (!prev) return;
        w.legacyDuty = {...prev};
        if (d.raidLocks[i]) return;
        w.skip = prev.outcome === 'skip';
        if (Number.isFinite(prev.at)) w.protectionAt = prev.at;
        if (prev.need) w.requiredGroup = prev.need==='magic' ? '区域魔法减伤' : '团队生命上限';
        const pin = prev.outcome === 'backup' ? prev.backupKey : prev.primaryKey;
        if (pin) d.raidLocks[i] = pin;
      });
    }
    d.axisMigrated = true;
    d.raidPlan = raidPlan(d.windows,d.people,d.raidLocks,d.raidPlan);
  }
  function describe(windows, people, plan, locks) {
    const pool = candidates(people, raidGroups),
      casts = [], rows = [];
    const order = windows.map((w,i)=>i).sort((a,b)=>protectionTime(windows[a])-protectionTime(windows[b]));
    for (const i of order) {
      const w = windows[i], at = protectionTime(w);
      const choices = pool.map((c) => {
        const s = spellById.get(c.id);
        const active = continues(c, casts, w);
        const gap = remaining(c, casts, at);
        let reason = windowIssue(c,w);
        if (!reason && !active && gap) {
          const readySecond = Math.ceil(at / 1000) + gap;
          const readyAt = [Math.floor(readySecond / 60), readySecond % 60].map((n) => String(n).padStart(2, '0')).join(':');
          reason = '冷却还差 ' + gap + ' 秒，' + readyAt + ' 可用';
        }
        return {
          key: c.key,
          actor: c.name,
          id: c.id,
          spell: s.name,
          source: s.source,
          effect: s.detail,
          cooldownSeconds: c.cd,
          baseCooldownSeconds: s.cd,
          charges: c.charges,
          durationSeconds: s.duration,
          group:s.group,
          condition: s.group === '团队生命上限' ? '提高40码内队友生命上限，不降低伤害' :
            s.group === '区域概率规避' ? '队员须留在8码黑暗内，每次受击有15%几率规避，仍需准备承伤' :
            s.group === '团队光环' ? '已确认虔诚光环，队员须在光环范围内' :
            s.group === '区域魔法减伤' ? '队员留在领域内，仅减免魔法伤害' : '队员全程站在技能区域内',
          active,
          reason,
        };
      });
      const chosen = choices.find((c) => c.key === plan[i]);
      let castAt = null;
      if (chosen) {
        if (!chosen.active) casts.push({ key: chosen.key, time: at });
        castAt = casts.filter((x) => x.key === chosen.key).at(-1).time;
      }
      rows[i] = {
        ...w,
        index:i,
        school:schoolFor(w),
        position: formationNames[w.formation],
        lock: locks[i] || null,
        chosen: chosen || null,
        castAt,
        choices,
      };
    }
    return rows;
  }
  function snapshot(d,preset) {
    prepare(d);
    const support = TacticsDuties.snapshot(d,preset,true);
    const windows = describe(d.windows,d.people,d.raidPlan,d.raidLocks).map((w,i)=>({
      ...w,recovery:support.rows.find(r=>r.id==='w'+i+'heal') || null,
    }));
    const pre = windows.filter(w=>w.chosen && !w.chosen.active).map(w=>({ key:w.chosen.key,time:w.castAt,id:'w'+w.index }));
    return {windows, resources:support.rows.filter(r=>r.need==='mana'), extras:support.rows.filter(r=>r.need==='heal'&&!r.timing),
      history:[...pre,...support.history].sort((a,b)=>a.time-b.time) };
  }
  const count = (plan) => plan.filter(Boolean).length;
  function comparison(d, out, sub, sample) {
    prepare(d);
    const replaced = d.people.find((p) => p.name === out),
      arrival = d.bench.find((p) => p.name === sub);
    if (!replaced || !arrival) return null;
    const people = d.people.map((p) => (p === replaced ? arrival : p));
    const after = raidPlan(d.windows, people, d.raidLocks, d.raidPlan);
    const tank = TacticsAssignment.solve(sample.times, people, d.locks, d.plan);
    const preset = Object.keys(TacticsData.presets).find(k=>TacticsData.presets[k]===sample);
    const beforeAxis=snapshot(d,preset), afterAxis=snapshot({...d,people,raidPlan:after},preset);
    return {
      source: sample.url || '团长演练时间',
      version: '国服正式服 · 至暗之夜 S2',
      checked: '2026-11-29',
      out: replaced,
      in: arrival,
      roster: d.people,
      positions: '站位按团长选择。日志记录机制施放，区域覆盖取决于目标实际位置。',
      before: beforeAxis.windows,
      after: afterAxis.windows,
      resources:{before:beforeAxis.resources,after:afterAxis.resources},
      tank: { times: sample.times, before: d.plan, after: tank },
      coverage: {
        before: count(d.raidPlan),
        after: count(after),
        tankBefore: count(d.plan),
        tankAfter: count(tank),
      },
    };
  }
  function display(d, helpers) {
    const { el, time, html, label, opt } = helpers;
    const {windows:rows} = snapshot(d,helpers.preset);
    const protectionRows=rows.filter(r=>!r.skip), protectionSkipped=rows.length-protectionRows.length;
    const recoveryRows=rows.filter(r=>r.recovery && r.recovery.outcome!=='skip');
    const recoverySkipped=rows.filter(r=>r.recovery?.outcome==='skip').length;
    const recovered=recoveryRows.filter(r=>r.recovery.used).length;
    el('raid-coverage').textContent = '伤前保护 ' + count(d.raidPlan) + ' / ' + protectionRows.length +
      (protectionSkipped ? '（跳过 '+protectionSkipped+'）' : '') + ' · 伤后抬血 ' + recovered + ' / ' + recoveryRows.length +
      (recoverySkipped ? '（跳过 '+recoverySkipped+'）' : '');
    el('raid-coverage').classList.toggle('warn', count(d.raidPlan) < protectionRows.length || recovered < recoveryRows.length);
    const filter=filterByDraft.get(d) || 'all';
    const box=el('raid-rows');
    const picker='<label>筛选用途 <select data-axis-filter>'+Object.entries(effectNames).map(([key,name])=>opt(key,name)).join('')+'</select></label>';
    box.innerHTML = picker + (filter==='mana'?'':rows
      .slice().sort((a,b)=>a.start-b.start).map((r) => {
        const i=r.index;
        const chosen = r.chosen;
        const assigned = chosen
          ? '<span class="axis-actor">' +
            html(chosen.actor) +
            '</span> · <span data-axis-term>' +
            chosen.spell +
            '</span>'
          : '待补位';
        const info = chosen
          ? (chosen.active ? '沿用 ' + time(r.castAt) + ' 已开的技能' : '在 ' + time(r.castAt) + ' 开启') +
            '，可持续至 ' +
            time(r.castAt + chosen.durationSeconds * 1000) +
            '。' +
            chosen.condition +
            '。'
          : r.lock
            ? '原指定人员或技能在本窗不可用，解除指定后可重新匹配。'
            : '请核对人选、天赋与站位。';
        const matching = r.choices.filter(c => filter==='all' || protectionEffect(c.group)===filter);
        const alternatives = matching
          .map(
            (c) =>
              '<li>' +
              html(c.actor) +
              ' · <span data-axis-term>' +
              c.spell +
              '</span>　' +
              (c.reason || '可用') +
              ' <small>' +
              c.cooldownSeconds +
              ' 秒冷却，持续 ' +
              c.durationSeconds +
              ' 秒。' +
              c.effect +
              '</small></li>',
          )
          .join('');
        const opts = [
          opt('', '自动分配'),
          ...matching.map((c) => opt(c.key, c.actor + ' · ' + c.spell, c.id)),
        ];
        if (r.lock && !r.choices.some((c) => c.key === r.lock))
          opts.push(opt(r.lock, label(r.lock) + ' · 已离场', JSON.parse(r.lock)[1]));
        else if (r.lock && !matching.some(c=>c.key===r.lock))
          opts.push(opt(r.lock, label(r.lock) + ' · 当前指定', JSON.parse(r.lock)[1]));
        const mechanic = TacticsData.byEvent(r.spellId);
        const healing = r.recovery ? '<div class="axis-recovery"><b>受击后 · 团队抬血</b><time>'+time(r.recovery.at)+'</time> '+
          (r.recovery.outcome==='skip'?'本轮跳过':TacticsDuties.displayCast(r.recovery.used))+
          ' <button type="button" data-edit-recovery="'+i+'" aria-expanded="'+(d.openRecovery===i)+'">调整回血</button></div>'+
          (d.openRecovery===i?'<div data-recovery-editor="'+i+'"></div>':'') : '';
        if (filter==='heal') return r.recovery ? '<article class="axis-row"><div class="axis-head"><time>'+time(r.end)+'</time><h3>'+html(r.name)+'</h3></div>'+healing+'</article>' : '';
        return (
          '<article class="axis-row"><div class="axis-head"><time>' +
          time(r.start) +
          (r.end > r.start ? '–' + time(r.end) : '') +
          '</time><h3 data-axis-term>' +
          html(r.name) +
          '</h3><span>'+html(r.school)+'伤害</span><span data-axis-term>' + (mechanic?TacticsGuide.badges(mechanic):'') + '</span></div><p class="' +
          (chosen ? 'positive' : 'warn') +
          '"><span class="axis-decision">受击前 · ' + (chosen?.group === '团队生命上限' ? '提高生命上限' : chosen?.group === '区域概率规避' ? '概率规避' : '伤害减免') + ' · ' + (r.lock ? '团长指定' : '自动安排') + '</span> <b>' +
          assigned +
          '</b></p><p class="muted">' +
          info +
          '</p><div class="axis-controls"><label>这时全团怎么站<select data-position="' +
          i +
          '">' +
          Object.entries(formationNames)
            .map(([k, v]) => opt(k, v))
            .join('') +
          '</select></label><label>受击前由谁保护<select aria-describedby="axis-error-' + i + '" data-assignee="' + i +
          '">' +
          opts.join('') +
          '</select></label><label>受击时间<input data-impact-time="'+i+'" value="'+time(r.start)+'" aria-label="第'+(i+1)+'窗受击时间"></label></div><p id="axis-error-' + i + '" class="assignment-error" role="status"></p>' +
          (r.legacyDuty ? '<p>已沿用原方案的施放时间与指定。 <button type="button" data-clear-legacy="'+i+'">恢复自动保护</button></p>' : '') +
          (filter==='all'?healing:'') + (r.custom ? '<button type="button" data-remove-window="'+i+'">移除此窗口</button> ' : '') + (mechanic ? '<button type="button" class="study-mechanic" data-study="' +
          mechanic.id + '" data-window="' + i + '">查看机制推演 →</button>' : '') +'<details><summary>候选与冷却依据</summary><ul>' +
          (alternatives || '<li>此用途尚无可选技能。请核对本次出战成员与天赋。</li>') +
          '</ul></details></article>'
        );
      })
      .join(''));
    const select=box.querySelector('[data-axis-filter]');
    select.value=filter;
    select.onchange=()=>{
      filterByDraft.set(d,select.value);
      display(d,helpers);
      box.querySelector('[data-axis-filter]').focus({preventScroll:true});
    };
    el('raid-rows')
      .querySelectorAll('[data-axis-term]')
      .forEach((node) => WBGlossary.decorate(node));
    rows.forEach((r, i) => {
      const box = el('raid-rows');
      const assignee = box.querySelector('[data-assignee="' + i + '"]');
      if (!assignee) return;
      box.querySelector('[data-position="' + i + '"]').value = r.formation;
      assignee.value = r.lock || '';
      assignee.style.color = assignee.selectedOptions[0]?.style.color || '';
    });
    const dutyOptions = {raid:true,preset:helpers.preset,onChange:helpers.redraw,openRoster:helpers.openRoster};
    const editor = el('raid-rows').querySelector('[data-recovery-editor]');
    if (editor) TacticsDuties.render(editor,d,{...dutyOptions,eventId:'w'+editor.dataset.recoveryEditor+'heal'});
    const extras=el('axis-extras');
    extras.hidden=!['all','mana','heal'].includes(filter);
    el('axis-add').hidden=filter==='mana' || filter==='heal';
    const extraNeed=filter==='mana'||filter==='heal' ? filter : null;
    extras.querySelector('summary').textContent=extraNeed==='mana'?'法力支援':extraNeed==='heal'?'额外回血':'资源支援与额外回血';
    if(extraNeed) extras.open=true;
    const extraOptions={...dutyOptions,needFilter:extraNeed};
    if(extras.open) TacticsDuties.render(el('axis-extras-body'),d,extraOptions);
    else el('axis-extras-body').replaceChildren();
    extras.ontoggle = () => {
      if (extras.open) TacticsDuties.render(el('axis-extras-body'),d,extraOptions);
      else el('axis-extras-body').replaceChildren();
    };
  }
  function preview(report, helpers) {
    if (!report) return '';
    const { html, time, assignmentMarkup, spellMarkup } = helpers,
      c = report.coverage;
    const changes = [];
    for (const [i, row] of report.after.entries()) {
      const old = report.before[i],
        from = old.chosen?.key || null,
        to = row.chosen?.key || null;
      if (old.recovery?.used !== row.recovery?.used)
        changes.push(time(row.recovery.at)+' 团队抬血：'+assignmentMarkup(old.recovery.used)+' → '+assignmentMarkup(row.recovery.used));
      if (from !== to)
        changes.push(
          time(row.start) +
            ' ' +
            html(row.name) +
            '：' +
            assignmentMarkup(from) +
            ' → ' +
            assignmentMarkup(to),
        );
      else {
        const reserve = (r) => r.choices.filter((v) => !v.reason && v.key !== r.chosen?.key).length;
        if (reserve(row) !== reserve(old))
          changes.push(time(row.start) + ' 可用备选 ' + reserve(old) + ' → ' + reserve(row) + ' 名');
      }
    }
    for (const [i, key] of report.tank.after.entries())
      if (key !== report.tank.before[i])
        changes.push(
          time(report.tank.times[i]) +
            ' 坦克保护：' +
            assignmentMarkup(report.tank.before[i]) +
            ' → ' +
            assignmentMarkup(key),
        );
    const missing = report.after.filter((r) => !r.chosen);
    const toolsOf = (p) =>
      p.load
        .filter((l) => raidGroups.includes(spellById.get(l.id)?.group))
        .map((l) => spellMarkup(l.id) + (l.id === 31821 && !l.devotion ? '（虔诚光环待确认）' : ''))
        .join('、') || '尚无已确认团减';
    const oldTools = toolsOf(report.out),
      newTools = toolsOf(report.in);
    if (oldTools !== newTools)
      changes.push(
        html(report.out.name) +
          ' 提供「' +
          oldTools +
          '」，' +
          html(report.in.name) +
          ' 上场后为「' +
          newTools +
          '」。',
      );
    const advice = missing.length
      ? '优先核对 ' +
        time(missing[0].start) +
        ' 的空缺。' +
        (missing[0].lock
          ? '原指定仍保留，团长可更换执行者。'
          : missing[0].position === formationNames.spread
            ? '此处分散，可换入已确认虔诚光环和光环掌握的神圣圣骑士，并核对光环距离。'
            : '检查候选冷却，或换入已确认区域减伤的角色。')
      : '各团队窗口都有可用安排，开打前核对队员是否在技能范围内。';
    return (
      '<h3>换人前后</h3><p>团队减伤 <b>' +
      c.before +
      ' → ' +
      c.after +
      ' 窗</b>　坦克保护 <b>' +
      c.tankBefore +
      ' → ' +
      c.tankAfter +
      ' 轮</b></p><ul>' +
      (changes.length
        ? changes.map((x) => '<li>' + x + '</li>').join('')
        : '<li>各轮人员和可用备选数均可沿用。</li>') +
      '</ul><p class="muted">' +
      html(advice) +
      '</p>'
    );
  }
  window.TacticsRaid = { comparison, display, preview, describe, prepare, snapshot };
})();
