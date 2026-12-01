/* One selected zhCN slot at a time. Keep the original outside the game's font slots. */
window.WBFontInstall = (() => {
  // File names are also the keys of existing on-disk backups. Multiple widgets share a file.
  const slots = new Map([
    ['ARKai_T.TTF', '中文界面、姓名与任务'],
    ['ARHei.TTF', '中文聊天与提示正文'],
    ['ARKai_C.TTF', '中文战斗与界面数字'],
    ['FRIZQT__.TTF', '西文界面与姓名'],
    ['ARIALN.TTF', '西文聊天与数字']
  ]);
  const uses = {
    'ARKai_T.TTF':'角色选择、世界中的中文姓名、任务标题及部分界面文字共用此文件。使用默认界面字体的插件也可能跟随。',
    'ARHei.TTF':'默认中文聊天正文和部分物品、技能提示正文共用此文件。插件可自行指定聊天或提示字体。',
    'ARKai_C.TTF':'用于部分战斗飘字、价格和带轮廓的界面数字。战斗文字插件可另设字体。',
    'FRIZQT__.TTF':'用于西文字母的部分界面和世界姓名。简中客户端会按文字和控件选择字体。',
    'ARIALN.TTF':'用于西文聊天及部分数字字体。简中客户端的数字也可能使用中文字体文件。'
  };
  const backupName = 'WoWButler-FontBackups';
  const fingerprint = /^[a-f0-9]{64}$/;
  async function hash(file) {
    if (!file) return null;
    const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  }
  async function optional(request) {
    try { return await request(); }
    catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  }
  async function fileAt(dir, name) {
    return optional(async () => (await dir.getFileHandle(name)).getFile());
  }
  async function write(dir, name, data) {
    const handle = await dir.getFileHandle(name, {create:true});
    const stream = await handle.createWritable();
    try { await stream.write(data); await stream.close(); }
    catch (e) { await stream.abort().catch(() => {}); throw e; }
  }
  function validEntry(entry) {
    return entry === null || (entry && typeof entry.name === 'string' && fingerprint.test(entry.hash));
  }
  function checkSlot(slot) {
    if (!slots.has(slot)) throw new Error('请选择一个国服字体用途。');
  }
  async function readRecord(backup, slot) {
    const file = backup && await fileAt(backup, slot + '.json');
    if (!file) return null;
    const invalid = new Error('字体备份记录无法核对，已停止操作。');
    let rec;
    try { rec = JSON.parse(await file.text()); } catch { throw invalid; }
    if (!rec || rec.version !== 1 || rec.slot !== slot ||
        (rec.original !== null && !fingerprint.test(rec.original)) ||
        !validEntry(rec.current) || !validEntry(rec.next) || typeof rec.pending !== 'boolean') throw invalid;
    return rec;
  }
  function resolve(record, disk) {
    if (!record) return null;
    if (record.pending && disk === (record.next?.hash ?? record.original)) return record.next;
    if (disk === (record.current?.hash ?? record.original)) return record.current;
    throw new Error('此文件已在其他地方改动。为保留现有字体，已停止操作。');
  }
  const backupFile = (slot, digest) => slot + '.' + digest + '.bak';
  async function inspect(dir, slot) {
    checkSlot(slot);
    if (!dir) return null;
    const backup = await optional(() => dir.getDirectoryHandle(backupName));
    const rec = await readRecord(backup, slot);
    if (!rec) return null;
    const entry = rec.pending ? resolve(rec, await hash(await fileAt(dir, slot))) : rec.current;
    return entry && {...entry, original:rec.original};
  }
  async function change(dir, slot, desired, expected) {
    checkSlot(slot);
    const previousFile = await fileAt(dir, slot);
    const previousHash = await hash(previousFile);
    const existingBackup = await optional(() => dir.getDirectoryHandle(backupName));
    const record = await readRecord(existingBackup, slot);
    const current = resolve(record, previousHash);
    if ((current?.hash ?? null) !== expected) throw new Error('此用途的字体已更新，请重新确认。');
    if (!desired && !current) throw new Error('此用途没有由魔兽管家应用的字体。');
    const original = current ? record.original : previousHash;
    const next = desired && {name:desired.name, hash:await hash(desired.blob)};
    if (next && next.hash === current?.hash && next.name === current.name) return;
    const backup = existingBackup || await dir.getDirectoryHandle(backupName, {create:true});
    let savedFile;
    if (original !== null) {
      const name = backupFile(slot, original);
      savedFile = await fileAt(backup, name);
      if (!savedFile && !current) {
        await write(backup, name, previousFile);
        savedFile = await fileAt(backup, name);
      }
      if (await hash(savedFile) !== original) throw new Error('原字体备份缺失或校验失败，已停止操作。');
    }
    // The on-disk intent makes a completed write recoverable if the tab closes
    // before its receipt is saved. Compare both sides again before mutating.
    const rec = {version:1, slot, original, current, next, pending:true};
    await write(backup, slot + '.json', JSON.stringify(rec));
    if (await hash(await fileAt(dir, slot)) !== previousHash) throw new Error('目标文件刚刚发生变化，请检查后重试。');
    const output = desired ? desired.blob : savedFile;
    if (output) await write(dir, slot, output);
    else await dir.removeEntry(slot);
    if (await hash(await fileAt(dir, slot)) !== (next?.hash ?? original)) throw new Error('目标文件回读不一致，已保留原字体备份。');
    if (next) await write(backup, slot + '.json', JSON.stringify({...rec, current:next, next:null, pending:false}));
    else await backup.removeEntry(slot + '.json');
  }
  async function getSource(font) {
    if (font.file) return font.file;
    const [digest,,file] = window.WBFontSources[font.n];
    const response = await fetch(file + '?v=' + digest, {mode:'same-origin', signal:AbortSignal.timeout(300000)});
    if (!response.ok) throw new Error('暂时无法取得站内字体。');
    const blob = await response.blob();
    if (await hash(blob) !== digest) throw new Error('站内字体文件校验失败。');
    return blob;
  }
  return {slots, uses, inspect, getSource, change:(dir, slot, desired, expected) => {
    const run = () => change(dir, slot, desired, expected);
    return navigator.locks ? navigator.locks.request('wb-font-installer-' + slot, run) : run();
  }};
})();
