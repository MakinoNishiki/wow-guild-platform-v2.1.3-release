(function () {
  'use strict';
  const { parseList, stringify, specClasses } = TacticsAssignment;
  const pending = '待确认';
  const limit = 65536;
  const specs = [...specClasses.keys()];
  const classes = new Map();
  for (const c of MASTER_DATA_SNAPSHOT.classes) {
    classes.set(c.name_zh, c.name_zh);
    classes.set(c.name_en.toUpperCase(), c.name_zh);
  }
  classes.set('DEATHKNIGHT', '死亡骑士').set('DEMONHUNTER', '恶魔猎手').set('潜行者', '盗贼').set('萨满祭司', '萨满');

  function exportText(people) {
    return JSON.stringify({ format: 'wowbutler-roster', version: 1, roster: people }, null, 2);
  }

  // DFT 2026.11.02 RaidGroups writes sparse 1-based slot numbers (8 parties of 5).
  // Its printable alphabet stores the least significant six bits first.
  async function fromDft(text) {
    const match = /^(?:MRTRGR|EXRTRGR)([01])([A-Za-z0-9()]+)$/.exec(text);
    if (!match) throw Error('阵容字符串不完整，请从 DFT 的「导出阵容」重新复制。');
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789()';
    const bytes = [];
    let bits = 0, buffer = 0;
    for (const ch of match[2]) {
      buffer |= alphabet.indexOf(ch) << bits;
      bits += 6;
      if (bits >= 8) {
        bytes.push(buffer & 255);
        buffer >>>= 8;
        bits -= 8;
      }
    }
    if (buffer || bits === 6) throw Error('阵容字符串末尾不完整，请重新复制。');
    let data = Uint8Array.from(bytes);
    if (match[1] === '1') {
      if (!window.DecompressionStream) throw Error('此浏览器无法解压 MRT 字符串，可在 DFT 改选「竖排」复制。');
      try {
        const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = [];
        let size = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > limit) {
            await reader.cancel();
            throw Error();
          }
          chunks.push(value);
        }
        data = new Uint8Array(await new Blob(chunks).arrayBuffer());
      } catch {
        throw Error('无法读取压缩阵容。请重新复制，或从 DFT 导出「竖排」名单。');
      }
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(data);
    const payload = /^0,\{(.*)\}$/.exec(decoded);
    if (!payload) throw Error('这个字符串未包含支持的阵容格式。');
    const slots = [];
    const field = /\[(\d+)\]=("(?:[^"\\]|\\["\\])*")(,|$)/y;
    while (field.lastIndex < payload[1].length) {
      const row = field.exec(payload[1]);
      if (!row) throw Error('阵容有无法读取的角色位置。');
      const pos = Number(row[1]) - 1;
      if (pos < 0 || pos >= 40 || pos in slots) throw Error('阵容有重复或超出范围的位置。');
      slots[pos] = JSON.parse(row[2]);
    }
    return slots.filter(Boolean);
  }

  function exportGrid(lines) {
    const grid = lines.map((line) => line.split('\t').map((s) => s.trim()));
    const columns = Math.max(...grid.map((row) => row.length));
    if (grid.length === 5 && columns >= 3 && columns <= 8)
      return Array.from({ length: 8 }, (_, i) => grid.map((r) => r[i])).flat().filter(Boolean);
    if (columns === 2 && grid.length <= 20 && grid.length % 5 === 0 &&
      grid.every((r) => !knownSpec(r[1] || '') && !classes.has(r[1]) && r[1] !== pending)) {
      const names = [];
      for (let i = 0; i < 20; i += 5) {
        const pair = grid.slice(i, i + 5);
        names.push(...pair.map((r) => r[0]), ...pair.map((r) => r[1]));
      }
      return names.filter(Boolean);
    }
    return null;
  }

  function knownSpec(value) {
    if (specClasses.has(value)) return value;
    const alias = value.replace(/^潜行者·/, '盗贼·').replace(/^萨满祭司·/, '萨满·').replace(/^盗贼·奇袭$/, '盗贼·刺杀');
    return specClasses.has(alias) ? alias : null;
  }

  function rosterRows(current, hints) {
    const byName = new Map(current.map((p) => [p.name, p]));
    // A roster export only provides names. Reuse an exact member's checked skills, never a fuzzy name.
    function nameRow(name, cls, spec) {
      if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’·-]{0,43}$/u.test(name)) throw Error('请核对角色名「' + name.slice(0, 45) + '」。每位角色保留一个名字，同名带服务器。');
      const prior = byName.get(name);
      if (cls || prior?.classHint) hints.set(name, cls || prior.classHint);
      if (prior && (!cls || prior.spec.split('·')[0] === cls) && (!spec || prior.spec === spec)) return stringify([prior]);
      return name + '\t' + (spec || pending) + '\t-';
    }
    function readLine(line) {
      line = line.trim().replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*/, '');
      if (!line) return [];
      const words = line.split(/\s+/);
      if (words[1] === pending || knownSpec(words[1] || '')) {
        const spec = knownSpec(words[1]) || pending;
        if (words.length === 2 && spec !== pending) return [nameRow(words[0], spec.split('·')[0], spec)];
        if (spec === pending && byName.get(words[0])?.classHint) hints.set(words[0], byName.get(words[0]).classHint);
        return [[words[0], spec, ...words.slice(2)].join('\t')];
      }
      const cols = line.split(/[\s,，]+/);
      const cls = classes.get((cols[1] || '').toUpperCase());
      if (cls) {
        const spec = cols[2] && knownSpec(cls + '·' + cols[2]);
        if (cols.length > 3 || (cols[2] && !spec)) throw Error('请核对「' + cols[0] + '」的职业和专精。');
        return [nameRow(cols[0], cls, spec)];
      }
      return cols.map((name) => nameRow(name));
    }
    return { nameRow, readLine };
  }

  async function read(text, current, screenshot = false) {
    if (text.length > limit) throw Error('文件或文本超过 64 KB，请只导入一份出战名单。');
    const raw = text.replace(/^\uFEFF/, '').replace(/\r/g, '');
    const trimmed = raw.trim();
    if (!trimmed) throw Error('请先粘贴名单或打开配置文件。');
    let rows, origin;
    const hints = new Map();
    const { nameRow, readLine } = rosterRows(current, hints);
    if (screenshot) {
      rows = raw.split('\n').map((s) => s.replace(/\s/g, '')).filter(Boolean).map((name) => nameRow(name));
      origin = '截图提取的文字';
    } else if (/^(?:EXRT|MRT)RGR/.test(trimmed)) {
      rows = (await fromDft(trimmed)).map((name) => nameRow(name));
      origin = 'DFT 阵容';
    } else if (/^\{/.test(trimmed)) {
      let evidence;
      try { evidence = JSON.parse(trimmed); } catch { throw Error('JSON 内容不完整。'); }
      if (evidence?.format && (evidence.format !== 'wowbutler-roster' || evidence.version !== 1))
        throw Error('此配置版本尚未支持。');
      if (!Array.isArray(evidence?.roster)) throw Error('该文件缺少出战名单，可打开魔兽管家导出的名单或排轴依据。');
      for (const person of evidence.roster) {
        if (typeof person?.name !== 'string' || /[\s\x00-\x1f]/.test(person.name) ||
          typeof person.spec !== 'string' || !(knownSpec(person.spec) || person.spec === pending) || !Array.isArray(person.load) ||
          person.load.some((s) => !Number.isInteger(s?.id) || !Number.isInteger(s.cd) || !Number.isInteger(s.charges) || (s.devotion !== undefined && typeof s.devotion !== 'boolean')))
          throw Error('排轴依据中的角色或技能格式不完整。');
        if (classes.has(person.classHint)) hints.set(person.name, classes.get(person.classHint));
      }
      rows = stringify(evidence.roster).split('\n');
      origin = evidence.format === 'wowbutler-roster' ? '魔兽管家配置' : '魔兽管家排轴依据';
    } else {
      const lines = raw.replace(/\n$/, '').split('\n');
      const names = exportGrid(lines);
      rows = names ? names.map((name) => nameRow(name)) : lines.flatMap(readLine);
      origin = names ? 'DFT 分组文本' : '名单文本';
    }
    const people = parseList(rows.join('\n'));
    for (const p of people) if (p.spec === pending && hints.has(p.name)) p.classHint = hints.get(p.name);
    return { people, origin };
  }

  function apply(draft, people, source) {
    const used = new Set(people.map(p => p.name));
    draft.bench = [...draft.bench, ...draft.people].filter(p => !used.has(p.name) && used.add(p.name));
    draft.people = people;
    draft.rosterSource = source;
  }
  function connect({ current, recalc, editingRoster, presetName }) {
    const el = (id) => document.getElementById(id);
    const raw = el('raw'), editor = el('editor'), preview = el('import-preview');
    const summary = el('import-summary'), error = el('error');
    let serial = 0, result = null;
    function active(version, data) {
      return version === serial && data === current() && editingRoster() && !editor.hidden;
    }
    function reset(message) {
      result = null;
      preview.replaceChildren();
      error.textContent = '';
      summary.textContent = message;
    }
    function stats() {
      const unknown = result.people.filter((p) => p.spec === pending).length;
      const confirmed = result.people.reduce((n, p) => n + p.load.length, 0);
      summary.textContent = result.origin + ' · ' + result.people.length + ' 人 · ' + unknown + ' 人专精待确认 · ' + confirmed + ' 项已确认技能';
    }
    function card(p) {
      const cell = document.createElement('div'), name = document.createElement('b');
      name.textContent = p.name;
      cell.append(name);
      if (p.spec === pending) {
        const select = document.createElement('select');
        select.setAttribute('aria-label', p.name + '的专精');
        select.add(new Option(p.classHint ? p.classHint + ' · 专精待确认' : '专精待确认', pending));
        for (const spec of specs) if (!p.classHint || spec.startsWith(p.classHint + '·')) select.add(new Option(spec, spec));
        select.onchange = () => { p.spec = select.value; stats(); };
        cell.append(select);
      } else {
        const spec = document.createElement('small');
        spec.textContent = p.spec;
        cell.append(spec);
      }
      return cell;
    }
    async function update() {
      const version = ++serial, text = raw.value, data = current();
      reset(text.trim() ? '正在核对名单…' : '');
      if (!text.trim()) return;
      try {
        const parsed = await read(text, data.people, el('roster-ocr').checked);
        if (!active(version, data)) return;
        result = { ...parsed, text, data };
        preview.replaceChildren(...result.people.map(card));
        stats();
      } catch (err) {
        if (!active(version, data)) return;
        summary.textContent = '';
        error.textContent = err.message;
      }
    }
    let returnToMap;
    function open(editing, afterClose) {
      returnToMap = afterClose;
      el('apply-roster').textContent = afterClose ? '应用名单并返回站位图' : '应用 20 人名单';
      editor.hidden = false;
      el('roster-ocr').checked = false;
      el('roster-help').open = false;
      raw.value = editing ? stringify(current().people) : '';
      update();
      raw.focus();
      if (editing) raw.select();
    }
    el('edit').onclick = () => open(true);
    el('import-roster').onclick = () => open(false);
    el('roster-screenshot').onclick = () => {
      el('roster-help').open = true;
      el('roster-ocr').checked = true;
      update();
      raw.focus();
    };
    el('roster-ocr').onchange = update;
    raw.oninput = update;
    raw.onpaste = (event) => {
      if (event.clipboardData?.files.length && !event.clipboardData.getData('text/plain')) {
        event.preventDefault();
        el('roster-help').open = true;
        el('roster-ocr').checked = true;
        ++serial;
        reset('');
        error.textContent = '请先在截图工具选择「文本操作 → 复制所有文本」，再粘贴角色名单。';
      }
    };
    el('read-roster').onclick = () => el('roster-file').click();
    el('roster-file').onchange = async (event) => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      el('roster-ocr').checked = false;
      const version = ++serial, data = current();
      raw.value = '';
      reset('正在读取文件…');
      try {
        if (file.size > limit) throw Error('文件超过 64 KB，请选择单份出战配置。');
        const text = await file.text();
        if (!active(version, data)) return;
        raw.value = text;
        await update();
      } catch (err) {
        if (!active(version, data)) return;
        reset('');
        error.textContent = err.message;
      }
    };
    el('save-roster').onclick = () => {
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([exportText(current().people)], { type: 'application/json' }));
      a.href = url;
      a.download = '魔兽管家-' + presetName() + '-出战名单.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      current().rosterStatus = '已生成名单文件。下次在「导入阵容 → 打开配置文件」恢复专精和已确认的技能。';
      el('roster-status').textContent = current().rosterStatus;
    };
    function finish() {
      editor.hidden = true;
      const resume = returnToMap;
      returnToMap = null;
      if (resume) resume();
      else el('import-roster').focus();
    }
    el('cancel-edit').onclick = () => {
      ++serial;
      finish();
    };
    editor.onsubmit = async (e) => {
      e.preventDefault();
      const d = current();
      if (!result || result.text !== raw.value || result.data !== d) {
        await update();
        if (!raw.value.trim()) error.textContent = '请先粘贴名单或打开配置文件。';
        return;
      }
      apply(d,result.people,result.origin);
      d.rosterStatus = '已应用 20 人名单。核对下方技能后，可以查看轮次分配和团队减伤轴。';
      result = null;
      editor.hidden = true;
      recalc('已应用 20 人出战名单。');
      finish();
    };
    return afterClose => open(false,afterClose);
  }
  window.TacticsRoster = { read, exportText, apply, connect };
})();
