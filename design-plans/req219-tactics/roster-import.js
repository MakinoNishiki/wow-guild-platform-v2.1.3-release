(function () {
  'use strict';
  const { parseList, stringify, specClasses } = TacticsAssignment;
  const pending = '待确认';
  const limit = 65536;
  const specs = [...specClasses.keys()];
  const teamKey = 'wb:req219:team-roster:1';
  const namePattern = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’·]*(?:-[\p{L}\p{M}\p{N}'’·-]+(?:[（(][\p{L}]+[）)])?)?$/u;
  const identity = name => name.normalize('NFKC').toLowerCase();
  function validName(name) { return typeof name === 'string' && name.length <= 44 && namePattern.test(name); }
  function specOptions(select, cls, value=pending, allowClassCorrection=true) {
    select.add(new Option(cls ? cls + ' · 专精待确认' : '专精待确认', pending));
    for (const spec of specs) if (!cls || spec.startsWith(cls+'·')) select.add(new Option(spec,spec));
    if (cls && allowClassCorrection) {
      const other=document.createElement('optgroup');other.label='更正职业';
      for (const spec of specs) if (!spec.startsWith(cls+'·')) other.append(new Option(spec,spec));
      select.append(other);
    }
    select.value=value;
  }
  const classes = new Map();
  for (const c of MASTER_DATA_SNAPSHOT.classes) {
    classes.set(c.name_zh, c.name_zh);
    classes.set(c.name_en.toUpperCase(), c.name_zh);
  }
  classes.set('DEATHKNIGHT', '死亡骑士').set('DEMONHUNTER', '恶魔猎手').set('潜行者', '盗贼').set('萨满祭司', '萨满');

  function exportText(people,bench) {
    return JSON.stringify({ format: 'wowbutler-roster', version: 1, roster: people,bench }, null, 2);
  }

  function priorMember(person, current) {
    const key = identity(person.name);
    if (person.realmKnown === false && current.some(p => identity(p.name).startsWith(key + '-'))) return;
    return current.find(p => identity(p.name) === key);
  }

  function verifiedRows(rows, current) {
    if (!Array.isArray(rows) || rows.length !== 20)
      throw Error('当前阵容有 ' + (Array.isArray(rows) ? rows.length : 0) + ' 人，史诗站位方案需要 20 名出战角色。');
    const used = new Set(), people = [];
    for (const row of rows) {
      if (!row || typeof row.name !== 'string' || row.realm != null && typeof row.realm !== 'string')
        throw Error('角色或服务器字段格式有误。');
      const originalRealm = (row.realm || '').trim();
      const realm = originalRealm.replace(/\s+/g, '');
      const name = row.name.trim() + (realm ? '-' + realm : '');
      if (!validName(name)) throw Error('请在来源中核对角色与服务器名称。');
      const key = identity(name);
      if (used.has(key)) throw Error('角色「' + name + '」重复，跨服同名角色需要分别提供服务器。');
      used.add(key);
      const info = WBRaidSpecs.byId(row.specId);
      const cls = WBRaidSpecs.className(row.classFile) || '';
      if (info && cls && info.classFile !== row.classFile)
        throw Error('「' + name + '」的专精与职业不一致，请核对来源。');
      const spec = info?.name || pending;
      // Different realms are different characters. Missing spec evidence must be confirmed this time.
      const p = { name, spec, load: [], realmKnown:Boolean(realm) };
      if (originalRealm !== realm) p.realm = originalRealm;
      const prior = priorMember(p,current);
      if (prior && prior.spec === spec && spec !== pending) p.load = prior.load.map(l => ({ ...l }));
      if (cls || info) p.classHint = cls || WBRaidSpecs.className(info.classFile);
      if (Number.isInteger(row.group) && row.group >= 1 && row.group <= 8) p.group = row.group;
      people.push(p);
    }
    return people;
  }
  function changes(previousPeople, people) {
    const old = new Map(previousPeople.map(p => [identity(p.name), p]));
    const next = new Set(people.map(p => identity(p.name)));
    const delta = { previousPeople, added: [], removed: previousPeople.filter(p => !next.has(identity(p.name))).map(p => p.name),
      changed: [], switched: [], unchanged: [], renamed: new Map() };
    for (const p of people) {
      const prior = old.get(identity(p.name));
      if (prior && prior.name !== p.name) delta.renamed.set(prior.name,p.name);
      if (!prior) delta.added.push(p.name);
      else if (prior.spec !== p.spec) {
        delta.changed.push(p.name);
        if (p.spec !== pending && prior.spec !== pending) delta.switched.push(p.name);
      }
      else delta.unchanged.push(p.name);
    }
    return delta;
  }
  function read(text, current = []) {
    if (text.length > limit) throw Error('配置超过 64 KB，请只导入一份阵容。');
    let data;
    try { data = JSON.parse(text.trim()); } catch { throw Error('请粘贴魔兽管家插件导出的完整配置。'); }
    if (data?.format === 'wowbutler-raid' && data.version === 1)
      return { people: verifiedRows(data.roster,current), origin: '魔兽管家插件' };
    const backup = data?.format === 'wowbutler-roster' && data.version === 1;
    const oldEvidence = !data?.format && Array.isArray(data?.before) && Array.isArray(data?.after) && typeof data?.source === 'string';
    if (!backup && !oldEvidence)
      throw Error('无法识别这份配置，请使用魔兽管家插件导出或名单备份。');
    const people = checkedPeople(data.roster,20);
    if (people.length !== 20) throw Error('这份备份需要包含 20 名出战角色。');
    const bench = !backup || data.bench === undefined ? undefined : checkedPeople(data.bench,40);
    const active = new Set(people.map(p => identity(p.name)));
    if (bench?.some(p => active.has(identity(p.name)))) throw Error('同一角色不能同时出战和替补。');
    return { people, origin:'魔兽管家备份', bench };
  }
  function reportLink(value) {
    let url;
    try { url = new URL(value.trim()); } catch { throw Error('请粘贴完整的 WCL 报告或战斗链接。'); }
    const path = /^\/reports\/([A-Za-z0-9]{16})\/?$/.exec(url.pathname);
    if (url.protocol !== 'https:' || !/^(?:[a-z]{2,3}\.)?warcraftlogs\.com$/i.test(url.hostname) || !path)
      throw Error('请使用 warcraftlogs.com 的 /reports/ 战斗日志链接。');
    const hash = new URLSearchParams(url.hash.slice(1));
    return { code: path[1], fight: url.searchParams.get('fight') || hash.get('fight') || '' };
  }
  function apply(draft, people, source, bench) {
    const used = new Set(people.map(p => identity(p.name)));
    // Only keep reserves explicitly entered for this team. Example members and a
    // previously replaced roster do not constitute an attendance/availability list.
    draft.bench = (bench || (draft.exampleRoster ? [] : draft.bench)).filter(p => !used.has(identity(p.name)));
    draft.exampleRoster = false;
    draft.people = people;
    draft.rosterSource = source;
  }
  function checkedPeople(rows, max) {
    if (!Array.isArray(rows) || rows.length > max || rows.some(p => !validName(p?.name) || !Array.isArray(p.load) ||
      p.load.some(l => !l || !Number.isInteger(l.id) || !Number.isInteger(l.cd) || !Number.isInteger(l.charges))) ||
      new Set(rows.map(p => identity(p.name))).size !== rows.length) throw Error('名单格式或重复角色有误。');
    const people = parseList(stringify(rows),rows.length);
    people.forEach((p,i) => {
      if (p.spec !== pending) p.classHint = p.spec.split('·')[0];
      else if (classes.has(rows[i].classHint)) p.classHint = classes.get(rows[i].classHint);
      if (typeof rows[i].realmKnown === 'boolean') p.realmKnown = rows[i].realmKnown;
      if (typeof rows[i].realm === 'string' && rows[i].realm.length <= 64) p.realm = rows[i].realm;
      if (Number.isInteger(rows[i].group) && rows[i].group >= 1 && rows[i].group <= 8) p.group = rows[i].group;
    });
    return people;
  }
  function loadTeam(id) {
    try {
      const data=JSON.parse(localStorage.getItem(teamKey+':'+id));
      if (!data || data.version!==1) return;
      const people=checkedPeople(data.people,20), bench=checkedPeople(data.bench,40);
      if (people.length && people.length!==20 || new Set([...people,...bench].map(p=>p.name)).size!==people.length+bench.length) return;
      return {people, bench, rosterSource:typeof data.source === 'string' ? data.source : data.exampleRoster?'本机演练名单':'本机团队名单', exampleRoster:data.exampleRoster===true};
    } catch { return; }
  }
  function saveTeam(id,d) {
    localStorage.setItem(teamKey+':'+id,JSON.stringify({version:1,source:d.rosterSource,people:d.people,bench:d.bench,exampleRoster:!!d.exampleRoster}));
  }
  function connect({ current, recalc, editingRoster, presetName, onApply }) {
    const el = id => document.getElementById(id);
    const raw = el('raw'), editor = el('editor'), preview = el('import-preview');
    const summary = el('import-summary'), error = el('error'), diff = el('import-diff');
    const fight = el('roster-fight'), link = el('roster-wcl-url'), submit = el('apply-roster');
    let mode, result, returnToMap, reportCode, request, generation = 0;
    function reset(message = '') {
      generation++;
      request?.abort();
      result = null;
      error.textContent = '';
      summary.textContent = message;
      diff.replaceChildren();
      preview.replaceChildren();
      submit.disabled = true;
    }
    const active = (id, data) => id === generation && data === current() && editingRoster() && !editor.hidden;
    const currentPeople = d => d.exampleRoster ? [] : [...d.people, ...d.bench];
    function renderChanges() {
      const { people, origin, draft } = result;
      const delta = changes(draft.people,people);
      const unknown = people.filter(p => p.spec === pending).length;
      const missingRealm = people.filter(p => p.realmKnown === false).length;
      summary.textContent = origin + ' · ' + people.length + ' 人 · ' + unknown + ' 人专精待确认' +
        (missingRealm ? ' · ' + missingRealm + ' 人缺少服务器' : '');
      const rows = [];
      if (unknown && origin === '魔兽管家插件') rows.push('这份导出缺少部分成员的专精。可在游戏内集合后重新读取并粘贴，或在下方逐人确认。');
      if (draft.people.length) {
        rows.push('沿用 ' + delta.unchanged.length + ' 人');
        if (delta.added.length) rows.push('新上场 ' + delta.added.length + ' 人：' + delta.added.join('、'));
        if (delta.removed.length) rows.push('下场 ' + delta.removed.length + ' 人：' + delta.removed.join('、'));
        const switched = delta.switched.map(name => {
          const prior = draft.people.find(p => identity(p.name) === identity(name));
          const person = people.find(p => p.name === name);
          return name + '（' + prior.spec + ' → ' + person.spec + '）';
        });
        if (switched.length) rows.push('专精变化 ' + switched.length + ' 人：' + switched.join('、'));
      }
      if (origin === '魔兽管家插件' || origin.startsWith('WCL · ')) {
        const reused = people.filter(p => p.load.length).map(p => p.name);
        if (reused.length) rows.push('沿用上次确认的技能配置：' + reused.join('、') +
          '。若本场更换天赋，请在出战名单里核对技能和冷却。');
      }
      diff.replaceChildren(...rows.map(s => {
        const p = document.createElement('p'); p.textContent = s; return p;
      }));
    }
    function show(parsed, draft) {
      result = { ...parsed, draft };
      preview.replaceChildren(...result.people.map(person => {
        const cell = document.createElement('div'), name = document.createElement('b');
        name.textContent = person.realm ? person.name.split('-')[0] + '-' + person.realm : person.name; cell.append(name);
        if (person.realmKnown === false) {
          const note = document.createElement('small');
          note.textContent = '来源未提供服务器'; cell.append(note);
        }
        if (person.spec === pending) {
          const select = document.createElement('select');
          select.setAttribute('aria-label', person.name + '的本次专精');
          specOptions(select, person.classHint, pending, parsed.origin !== '魔兽管家插件');
          const prior = priorMember(person,currentPeople(draft));
          if (prior && prior.spec !== pending) {
            const note = document.createElement('small'); note.textContent = '上次为' + prior.spec + '，请确认本次专精'; cell.append(note);
          }
          select.onchange = () => {
            person.spec = select.value;
            person.load = prior?.spec === person.spec ? prior.load.map(l => ({...l})) : [];
            renderChanges();
          };
          cell.append(select);
        } else {
          const spec = document.createElement('small'); spec.textContent = person.spec; cell.append(spec);
        }
        return cell;
      }));
      renderChanges();
      submit.disabled = false;
    }
    function readInput() {
      reset();
      if (!raw.value.trim()) return;
      const draft = current();
      try {
        let parsed;
        if (mode === 'edit') {
          const rows = parseList(raw.value);
          const old = new Map(draft.people.map(p => [p.name,p]));
          parsed = { people: checkedPeople(rows.map(p => ({...old.get(p.name), ...p})),20), origin:'手动编辑' };
        } else parsed = read(raw.value,currentPeople(draft));
        show(parsed,draft);
      } catch (err) { error.textContent = err.message; }
    }
    function clearFights() {
      reportCode = '';
      fight.replaceChildren();
      el('roster-fight-label').hidden = true;
    }
    function selectMode(next) {
      reset();
      mode = next;
      el('roster-sources').hidden = mode === 'edit';
      el('roster-addon-pane').hidden = mode === 'wcl';
      el('roster-wcl-pane').hidden = mode !== 'wcl';
      link.disabled = mode !== 'wcl';
      el('roster-backup').hidden = mode !== 'addon';
      el('source-addon').setAttribute('aria-pressed', String(mode === 'addon'));
      el('source-wcl').setAttribute('aria-pressed', String(mode === 'wcl'));
      el('roster-editor-title').textContent = mode === 'edit' ? '编辑当前名单' : '导入出战名单';
      el('raw-label').textContent = mode === 'edit' ? '角色名、职业·专精、已确认技能' : '粘贴插件导出的团队配置';
      el('raw-help').textContent = mode === 'edit' ? '每行一人。同名角色带服务器；保留原技能列可沿用冷却设置。' :
        '游戏内脱战输入 /wbc roster，保持窗口开启。专精读取结束后点「复制到网页」。';
      el('addon-download').hidden = mode !== 'addon';
      if (mode === 'wcl') { clearFights(); link.focus(); }
      else { readInput(); raw.focus(); }
    }
    async function fetchReport(code, fightId) {
      const query = new URLSearchParams({code});
      if (fightId) query.set('fight', fightId);
      request = new AbortController();
      const response = await fetch('/api/wcl/planner-roster?' + query, { signal: request.signal });
      let data;
      try { data = await response.json(); } catch { throw Error('暂时无法读取 WCL 日志，请稍后重试。'); }
      if (!response.ok) throw Error(data.message || data.error || '读取日志失败，请核对战斗链接后重试。');
      return data;
    }
    async function readFight() {
      reset(fight.value ? '正在读取本场出战角色…' : '');
      if (!fight.value) return;
      const id = generation, draft = current(), selected = fight.selectedOptions[0].text;
      try {
        const data = await fetchReport(reportCode,fight.value);
        if (!active(id,draft)) return;
        show({people:verifiedRows(data.roster,currentPeople(draft)),origin:'WCL · ' + selected},draft);
      } catch (err) { if (active(id,draft)) { summary.textContent = ''; error.textContent = err.message; } }
    }
    async function readFights() {
      reset('正在读取战斗列表…'); clearFights();
      const id = generation, draft = current();
      try {
        const url = reportLink(link.value);
        const data = await fetchReport(url.code);
        if (!active(id,draft)) return;
        if (!Array.isArray(data.fights) || !data.fights.length) throw Error('报告中没有可导入的首领战斗。');
        reportCode = url.code;
        fight.add(new Option('选择一场战斗',''));
        for (const f of data.fights) {
          const outcome = f.kill === true ? ' · 击败' : f.kill === false ? ' · 未击败' : '';
          fight.add(new Option('第 ' + f.id + ' 把 · ' + f.name + outcome, String(f.id)));
        }
        el('roster-fight-label').hidden = false;
        const preferred = url.fight === 'last' ? String(Math.max(...data.fights.map(f => f.id))) : url.fight;
        fight.value = preferred || (data.fights.length === 1 ? String(data.fights[0].id) : '');
        if (fight.value) await readFight();
        else {
          fight.value = '';
          summary.textContent = preferred ? '链接里的场次不在可用列表，请选择一场战斗。' : '请选择要使用的那一场战斗。';
          fight.focus();
        }
      } catch (err) { if (active(id,draft)) { summary.textContent = ''; error.textContent = err.message; } }
    }
    el('source-addon').onclick = () => selectMode('addon');
    el('source-wcl').onclick = () => selectMode('wcl');
    el('roster-wcl-read').onclick = readFights;
    link.oninput = () => { reset(); clearFights(); };
    link.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); readFights(); } };
    fight.onchange = readFight;
    raw.oninput = readInput;
    function open(edit, afterClose) {
      returnToMap = afterClose;
      editor.hidden = false;
      raw.value = edit ? stringify(current().people) : '';
      link.value = '';
      el('roster-backup').open = false;
      submit.textContent = afterClose ? '应用并重算站位与排轴' : '应用名单并重算';
      selectMode(edit ? 'edit' : 'addon');
    }
    function finish() {
      reset();
      editor.hidden = true;
      const back = returnToMap;
      returnToMap = null;
      if (back) back(); else el('import-roster').focus();
    }
    el('import-roster').onclick = () => open(false);
    el('edit').onclick = () => open(true);
    el('cancel-edit').onclick = finish;
    el('read-roster').onclick = () => el('roster-file').click();
    el('roster-file').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      reset(); raw.value = '';
      const id = generation, draft = current();
      try {
        if (file.size > limit) throw Error('文件超过 64 KB，请选择单份团队配置。');
        const text = await file.text();
        if (active(id,draft)) { raw.value = text; readInput(); }
      } catch (err) { if (active(id,draft)) error.textContent = err.message; }
    };
    el('save-roster').onclick = () => {
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([exportText(current().people,current().bench)], { type:'application/json' }));
      a.href = url; a.download = '魔兽管家-' + presetName() + '-出战名单.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url),10000);
      el('roster-status').textContent = '已导出名单，可在「魔兽管家插件 → 恢复魔兽管家备份」中打开。';
    };
    editor.onsubmit = e => {
      e.preventDefault();
      if (!result || result.draft !== current()) return;
      const { draft, people, origin, bench } = result;
      const delta = changes(draft.people,people);
      apply(draft,people,origin,bench);
      onApply?.(delta,draft);
      draft.rosterStatus = '已应用 ' + origin + ' 的 20 人名单。';
      recalc(draft.rosterStatus);
      if (location.pathname === '/raid-planner/') window.WBTrack?.event('raid_roster_apply');
      finish();
    };
    return afterClose => open(false,afterClose);
  }
  window.TacticsRoster = { read, exportText, apply, connect, loadTeam, saveTeam, validName, specOptions, changes };
})();
