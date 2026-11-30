(function () {
  'use strict';
  const { candidates, remaining, spellById } = TacticsAssignment;
  const needs = {
    heal: { name: '团队抬血', groups: ['团队治疗'], aim: '还魂术可瞬发抬血、驱散。神圣赞美诗和宁静需要连续引导，施放时预留站定时间。' },
    mana: { name: '治疗回蓝', groups: ['法力支援'], aim: '为指定治疗者恢复法力，提前与对方确认用蓝节奏。' },
    kick: { name: '打断读条', groups: ['打断'], aim: '主断先手，备断待命。优先使用专门打断，保留可兼作沉默控制的技能。' },
    cc: { name: '群体控制', aim: '用范围击退隔开目标，或用范围昏迷接控。以目标能否被击退、昏迷为前提。' },
  };
  const healerSpecs = new Set(['武僧·织雾', '德鲁伊·恢复', '牧师·戒律', '牧师·神圣', '圣骑士·神圣', '萨满·恢复', '唤魔师·恩护']);
  function handle(key) {
    const [name, id] = JSON.parse(key);
    return name + ' · ' + spellById.get(id).name;
  }
  const fmt = (ms) => {
    const s = Math.round(ms / 1000);
    return Math.floor(s / 60).toString().padStart(2, '0') + ':' + (s % 60).toString().padStart(2, '0');
  };
  const escape = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const opt = (key, label, value) => '<option value="' + escape(key) + '"' + (key === value ? ' selected' : '') + '>' + escape(label) + '</option>';
  const row = (id, at, need, name, spellId) => ({ id, at, need, name, spellId });
  const patterns = {
    malice: row('malice', 216000, 'kick', 'P2 · 恶意', 1290779),
    echo: row('echo', 411000, 'kick', 'P3 · 险恶回音', 1310764),
    mana: row('mana', 90000, 'mana', '治疗资源窗口'),
    heal: row('heal', 49000, 'heal', '团队受击后'),
    cc: row('cc', 45000, 'cc', '心控目标出现'),
  };
  const impactRules = {
    1287265: '幽魂盘卷对全团造成自然伤害；按本轮分摊站位预留保护，最后一击后再抬血。',
    1296301: '恶臭痛击对内外圈均造成自然伤害，外圈另有持续伤害。按此窗口记录的冲击排前置保护和后续回血。',
  };
  function impactRows(window, index) {
    const ability = TacticsData.byEvent(window.spellId);
    if (!ability || !impactRules[ability.id]) return [];
    return [{ ...row('w' + index + 'heal', window.end + 1000, 'heal', window.name, ability.id),
      start: window.start, end: window.end, formation: window.formation, reason: impactRules[ability.id], timing: 'after' }];
  }
  function initialRows(d, scenario, preset) {
    if (scenario === 'm7') return [
      { ...row('cc1', 45000, 'cc', '心控 · 第一轮'), preferred: 116844, reason: '集合时先用平心之环隔开被控目标，战士留控补位。' },
      { ...row('cc2', 70000, 'cc', '心控 · 第二轮'), preferred: 119381, controlGroup: '群体昏迷', reason: '第二轮需要昏迷接控，优先武僧扫堂腿，武僧被点名时由战士震荡波接手。' },
    ];
    const windows = (d.windows || []).flatMap(impactRows);
    if (!['team','practice'].includes(preset)) return windows;
    return [...windows, patterns.mana, patterns.malice, { ...patterns.malice, id: 'malice2', at: 226000 }, patterns.echo];
  }
  function workspace(d, raid = false) {
    if (!d.duties) d.duties = { scenario: 'm8', sheets: {} };
    const state = d.duties;
    const scenario = raid ? 'm8' : state.scenario;
    if (!state.sheets[scenario]) state.sheets[scenario] = { edits: {}, added: [], selected: null, error: '', next: 1 };
    return { state, sheet: state.sheets[scenario], scenario };
  }
  function rowCandidates(d, event) {
    if (event.need !== 'cc') {
      const options = candidates(d.people, needs[event.need].groups);
      if (event.need === 'heal') options.sort((a,b) => spellById.get(a.id).duration - spellById.get(b.id).duration);
      if (event.need === 'kick') {
        const alsoControls = (c) => Number(TacticsTags.has(spellById.get(c.id), 'role.control'));
        options.sort((a, b) => alsoControls(a) - alsoControls(b));
      }
      return options;
    }
    const accepted = event.controlGroup === '群体昏迷' ? ['effect.stun'] :
      event.controlGroup === '群体驱离' ? ['effect.knockback'] : ['effect.knockback','effect.stun'];
    const requirements = ['role.control','target.enemy','shape.area','count.many'];
    const spells = TacticsData.spells.filter((s) => requirements.every((tag) => TacticsTags.has(s, tag)) &&
      accepted.some((tag) => TacticsTags.has(s, tag)));
    const ids = new Set(spells.map((s) => s.id));
    const options = candidates(d.people, [...new Set(spells.map((s) => s.group))]).filter((c) => ids.has(c.id));
    const priority = [...new Set([event.preferred || 116844, 46968, 119381, 116844])];
    const rank = (id) => priority.includes(id) ? priority.indexOf(id) : priority.length;
    return options.sort((a, b) => rank(a.id) - rank(b.id));
  }
  function evaluate(d, preset, raid = false) {
    const { scenario, sheet } = workspace(d, raid);
    const history = [], rows = [];
    const events = [...initialRows(d, scenario, preset), ...sheet.added]
      .filter(r => raid ? ['heal','mana'].includes(r.need) : ['kick','cc'].includes(r.need))
      .map((base) => ({...base,...sheet.edits[base.id]}))
      .sort((a, b) => a.at - b.at);
    const healers = d.people.filter((p) => healerSpecs.has(p.spec));
    for (const event of events) {
      const options = rowCandidates(d, event);
      const ready = options.filter((c) => !remaining(c, history, event.at));
      // Leave a later leader assignment available when this round is automatic.
      const reserved = (candidate) => {
        const uses = [...history, {key:candidate.key,time:event.at}];
        for (const next of events.slice(events.indexOf(event)+1)) {
          const pin = next.outcome === 'skip' ? null : next.outcome === 'backup' ? next.backupKey : next.primaryKey;
          if (pin !== candidate.key) continue;
          if (remaining(candidate,uses,next.at)) return true;
          uses.push({key:pin,time:next.at});
        }
        return false;
      };
      const coverage = coverageIssue(event);
      const canUse = !coverage;
      const manualPrimary = options.find((c) => c.key === event.primaryKey);
      const manualBackup = options.find((c) => c.key === event.backupKey);
      // Evaluate a pinned key again when the roster, time, or an earlier actual cast changes.
      const primary = canUse && (event.primaryKey ? ready.find((c) => c === manualPrimary) :
        ready.find((c) => c.name !== manualBackup?.name && !reserved(c)));
      const backups = ready.filter((c) => c.name !== primary?.name && c.name !== event.blocked &&
        (event.backupKey || event.outcome !== 'backup' && primary && primary.name !== event.blocked || !reserved(c)));
      const secondChoice = event.need === 'cc' && [116844, 119381].includes(primary?.id) ?
        backups.find((c) => c.id === 46968) || backups[0] : backups[0];
      const backup = canUse && (event.backupKey ? backups.find((c) => c === manualBackup) : secondChoice);
      const target = event.need === 'mana' ? (healers.some((p) => p.name === event.recipient) ? event.recipient : healers[0]?.name) : null;
      let used = null;
      if (canUse && event.outcome !== 'skip' && (event.need !== 'mana' || target)) {
        if (event.outcome === 'backup' || !primary || primary.name === event.blocked) used = backup || null;
        else used = primary;
      }
      rows.push({ ...event, options, before: history.slice(), primary: primary?.key || null, backup: backup?.key || null,
        used: used?.key || null, target, canUse, coverage, healers });
      if (used) history.push({ key: used.key, time: event.at, id: event.id });
    }
    return { scenario, rows, history };
  }
  function snapshot(d, preset, raid = false) {
    const { scenario, rows, history } = evaluate(d, preset, raid);
    return { scenario, history, rows: rows.map(({ options, before, healers, ...r }) => r) };
  }
  function coverageIssue(event) {
    if (event.timing === 'after' && event.at < event.end)
      return '本轮安排在受击后恢复生命，最早可在 ' + fmt(event.end) + ' 施放。';
    return '';
  }
  function whyUnavailable(event, key) {
    if (!key) return '';
    const candidate = event.options.find((c) => c.key === key);
    if (!candidate) return '该成员已离开阵容或未确认此技能。';
    const left = remaining(candidate, event.before, event.at);
    if (left) return handle(key) + ' 还差 ' + left + ' 秒，' + fmt(event.at + left * 1000) + ' 转好。';
    if (!event.canUse) return event.coverage;
    if (event.blocked === candidate.name) return candidate.name + ' 本轮被心控，无法接手。';
    return '主责和备份需选择不同的出战成员。';
  }
  function parseAt(text) {
    const match = /^(\d{1,3}):([0-5]\d)$/.exec(text.trim());
    return match ? (Number(match[1]) * 60 + Number(match[2])) * 1000 : null;
  }
  function displayCast(key) {
    if (!key) return '<span class="duty-missing">待补位</span>';
    const [name, id] = JSON.parse(key), spell = spellById.get(id);
    return '<span class="duty-cast"><img width="17" height="17" alt="" src="art/' + id + '.jpg"><span data-wb-skip>' +
      escape(name) + '</span><b data-wb-icon-present style="color:' + IconMap.classColor(spell.specs[0].split('·')[0]) + '">' + spell.name + '</b></span>';
  }
  function render(root, d, options = {}) {
    const preset = options.preset || 'practice', raid = Boolean(options.raid), { state, sheet, scenario } = workspace(d, raid);
    const { rows } = evaluate(d, preset, raid), selection = raid ? 'supportSelected' : 'selected';
    const shown = !raid ? rows : options.eventId ? rows.filter(r=>r.id===options.eventId) :
      rows.filter(r=>r.timing!=='after' && (!options.needFilter || r.need===options.needFilter));
    const event = shown.find((r) => r.id === sheet[selection]) || shown[0];
    if (event && !options.eventId) sheet[selection] = event.id;
    const isM7 = scenario === 'm7';
    const intro = isM7 ? '独立心控演练。假设被控队友可作为敌方目标接受本轮效果；具体免疫和递减需在实战确认。阵容沿用当前名单。' :
      preset === 'practice' ? '乌拉特克演练。时间由团长设定，按本场阵容和已确认技能分配。' :
      '此日志样本没有已核实的打断时点，可按团长指令添加轮次。';
    root.innerHTML =
      (raid ? '' : '<div class="duty-heading"><div><h3>按机制排打断与控制</h3><p>' + intro + '</p></div>' +
      '<label>应对场景<select data-duty-scenario>' + opt('m8', 'M8 乌拉特克', state.scenario) + opt('m7', 'M7 盘卷祭坛 · 心控演练', state.scenario) +
      '</select></label></div>') + (options.eventId ? '<div class="duty-editor"></div>' :
      '<div class="duty-board"><div class="duty-list" role="group" aria-label="应对轮次">' +
      shown.map((r) => '<button type="button" class="duty-round" data-duty-row="' + r.id + '" aria-pressed="' + (r === event) +
        '"><time>' + fmt(r.at) + '</time><span><strong>' + escape(r.name) + '</strong><small>' + needs[r.need].name + '</small></span><span>' +
        (r.outcome === 'skip' ? '本轮跳过' : displayCast(r.used)) + (r.used && r.used === r.backup ? '<small>备份接手</small>' : '') + '</span></button>').join('') +
      '</div><div class="duty-editor"></div></div><form class="duty-add"><label>新增应对<select data-duty-template>' +
      (raid ? (options.needFilter ? [options.needFilter] : ['mana','heal']) : isM7 ? ['cc'] : ['malice','echo']).map((key) => opt(key, patterns[key].name + ' · ' + needs[patterns[key].need].name)).join('') +
      '</select></label><label>开怪后 <input data-duty-newtime value="' + fmt((rows.at(-1)?.at || 0) + 15000) + '" placeholder="分:秒"></label>' +
      '<button type="submit">添加轮次</button><span class="duty-error" role="alert" data-add-error></span></form>');
    const draw = () => render(root, d, options);
    const scenarioSelect = root.querySelector('[data-duty-scenario]');
    if (scenarioSelect) scenarioSelect.onchange = (e) => { state.scenario = e.target.value; draw(); };
    const list = root.querySelector('.duty-list');
    if (list) list.onclick = (e) => {
      const button = e.target.closest('[data-duty-row]');
      if (button) { sheet[selection] = button.dataset.dutyRow; sheet.error = ''; draw(); root.querySelector('[data-duty-row="' + sheet[selection] + '"]').focus({preventScroll:true}); }
    };
    const add = root.querySelector('.duty-add');
    if (add) add.onsubmit = (e) => {
      e.preventDefault();
      const at = parseAt(root.querySelector('[data-duty-newtime]').value);
      if (at === null) { root.querySelector('[data-add-error]').textContent = '请输入分:秒，例如 03:15。'; return; }
      const base = patterns[root.querySelector('[data-duty-template]').value];
      const id = 'extra' + sheet.next++;
      sheet.added.push({ ...base, id, at }); sheet[selection] = id; sheet.error = ''; if (options.onChange) options.onChange(); else draw();
    };
    if (!event) {
      root.querySelector('.duty-editor').textContent = raid ? '可在下方添加资源支援或额外回血的时间。' : '本方案尚无已确认的打断轮次，可在下方添加。';
      return;
    }
    const panel = root.querySelector('.duty-editor');
    const chosen = (role) => opt('', '自动推荐', event[role + 'Key'] || '') + event.options.map((c) => {
      const left = remaining(c, event.before, event.at);
      return opt(c.key, handle(c.key) + ' · ' + (left ? '还差 ' + left + ' 秒' : c.cd + ' 秒冷却'), event[role + 'Key']);
    }).join('');
    const recovering = event.options.map((c) => ({ key: c.key, left: remaining(c, event.before, event.at) }))
      .filter((c) => c.left).sort((a, b) => a.left - b.left);
    const issue = event.outcome === 'skip' ? '' : !event.canUse ? event.coverage :
      event.primaryKey && !event.primary ? whyUnavailable(event, event.primaryKey) :
      event.backupKey && !event.backup ? whyUnavailable(event, event.backupKey) :
      !event.options.length ? '本轮缺少已确认的适用技能。到出战名单勾选成员实装的技能后自动重排。' :
      !event.used && recovering.length === event.options.length ? '可选技能均在冷却，最早可用的' + whyUnavailable(event, recovering[0].key) : '';
    panel.innerHTML = '<h4>' + escape(event.name) + ' · ' + needs[event.need].name + '</h4><p>' + (event.reason || needs[event.need].aim) + '</p>' +
      '<label>施放时间（开怪后）<input data-duty-at value="' + fmt(event.at) + '"></label>' +
      '<div class="duty-pair"><label>主责<select data-duty-role="primary">' + chosen('primary') + '</select>' + displayCast(event.primary) +
      '</label><label>备份 · 待命<select data-duty-role="backup">' + chosen('backup') + '</select>' + displayCast(event.backup) + '</label></div>' +
      (isM7 ? '<label>本轮可用的控制效果<select data-duty-control>' + opt('', '可驱离或昏迷', event.controlGroup || '') +
        opt('群体昏迷','只可昏迷',event.controlGroup) + opt('群体驱离','只可驱离',event.controlGroup) +
        '</select></label><label>本轮被心控<select data-duty-blocked>' + opt('', '无人 / 尚未点名', event.blocked || '') +
        d.people.map((p) => opt(p.name, p.name, event.blocked)).join('') + '</select></label>' : '') +
      (event.need === 'mana' ? '<label>激活给谁<select data-duty-target>' + (event.healers.length ? event.healers.map((p) => opt(p.name,p.name,event.target)).join('') : opt('','缺少已确认专精的治疗者')) + '</select></label>' : '') +
      '<label>模拟本轮执行<select data-duty-outcome>' + opt('primary',isM7?'主责优先（被控时备份接手）':'主责优先',event.outcome || 'primary') + opt('backup','主责无法出手，启用备份',event.outcome) + opt('skip','本轮无人出手', event.outcome) + '</select></label>' +
      '<p class="duty-result">' + (event.used ? '计入冷却　' + displayCast(event.used) + ' · ' +
        fmt(event.at) + ' 施放' : '本轮未安排施放') + (event.target ? ' → ' + escape(event.target) : '') + '</p>' +
      '<p class="duty-error" role="alert">' + escape((sheet.errorRow===event.id && sheet.error) || issue) + '</p><div class="duty-tools">' +
      (options.openRoster ? '<button type="button" data-duty-roster>核对成员技能</button>' : '') +
      (event.spellId && options.openMechanic ? '<button type="button" data-duty-guide>查看机制</button>' : '') +
      (event.id.startsWith('extra') ? '<button type="button" data-duty-remove>移除此轮</button>' : '') + '</div>';
    function update(changes, focus, validate) {
      const previous = sheet.edits[event.id];
      sheet.edits[event.id] = { ...previous, ...changes };
      sheet.errorRow=event.id;
      sheet.error = '';
      const after = evaluate(d, preset, raid).rows;
      if (validate) {
        for (const updated of after) {
          const old = rows.find((r) => r.id === updated.id);
          if (updated.id === event.id && !updated.canUse && old.canUse) { sheet.error = updated.coverage; break; }
          for (const role of ['primary','backup']) {
            const key = updated[role + 'Key'];
            if (!key || updated[role] === key || (updated.id !== event.id && old[role] !== old[role + 'Key'])) continue;
            sheet.error = fmt(updated.at) + ' ' + updated.name + ' · ' + whyUnavailable(updated, key);
            break;
          }
          if (sheet.error) break;
        }
        if (sheet.error) {
          if (previous) sheet.edits[event.id] = previous;
          else delete sheet.edits[event.id];
        }
      }
      if (options.onChange && !sheet.error) options.onChange(); else draw();
      root.querySelector(focus)?.focus({preventScroll:true});
    }
    for (const select of panel.querySelectorAll('[data-duty-role]')) select.onchange = () => {
      const role = select.dataset.dutyRole;
      update({ [role + 'Key']: select.value || null }, '[data-duty-role="' + role + '"]', true);
    };
    panel.querySelector('[data-duty-at]').onchange = (e) => {
      const at = parseAt(e.target.value);
      if (at === null) { sheet.errorRow=event.id; sheet.error = '请输入分:秒，例如 03:15。'; draw(); return; }
      update({ at }, '[data-duty-at]', true);
    };
    panel.querySelector('[data-duty-outcome]').onchange = (e) => update({ outcome: e.target.value }, '[data-duty-outcome]', true);
    const blocked = panel.querySelector('[data-duty-blocked]'), recipient = panel.querySelector('[data-duty-target]');
    const control = panel.querySelector('[data-duty-control]');
    if (control) control.onchange = () => update({ controlGroup: control.value, primaryKey: null, backupKey: null }, '[data-duty-control]');
    if (blocked) blocked.onchange = () => update({ blocked: blocked.value }, '[data-duty-blocked]');
    if (recipient) recipient.onchange = () => update({ recipient: recipient.value }, '[data-duty-target]');
    const rosterButton = panel.querySelector('[data-duty-roster]'), guideButton = panel.querySelector('[data-duty-guide]'), remove = panel.querySelector('[data-duty-remove]');
    if (rosterButton) rosterButton.onclick = options.openRoster;
    if (guideButton) guideButton.onclick = () => options.openMechanic(event.spellId);
    if (remove) remove.onclick = () => { sheet.added = sheet.added.filter((r) => r.id !== event.id); delete sheet.edits[event.id]; sheet[selection] = null; sheet.error = ''; if (options.onChange) options.onChange(); else draw(); };
    window.WBGlossary?.decorate(root);
  }
  window.TacticsDuties = { render, snapshot, displayCast, parseAt };
})();
