'use strict';
const fs = require('node:fs');
const F = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createHash, randomUUID } = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { execFileSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);

// ---- 受管范围：仅二进制，许可证与说明继续由 Git 管理 ----
const families = [
  ['font-manager/originals/', /\.(ttf|otf)$/, 'fonts'],
  ['font-manager/office/', /\.(ttf|otf)$/, 'fonts'],
  ['assets/decor-models/', /\.glb$/, 'housing'],
  ['assets/decor-icons/', /\.png$/, 'housing'],
  ['assets/decor-brand/', /\.png$/, 'housing']
];
function groupOf(name) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_./-]+$/.test(name)) return null;
  if (name.split('/').some(part => !part || part === '.' || part === '..')) return null;
  return families.find(([prefix, extension]) => name.startsWith(prefix) && extension.test(name))?.[2] || null;
}
// 提交门禁覆盖实际文件名；恢复清单仍由 groupOf 严格校验路径。
function isManagedPath(name) {
  if (typeof name !== 'string') return false;
  const normalized = name.toLowerCase();
  return families.some(([prefix, extension]) => normalized.startsWith(prefix) && extension.test(normalized));
}
function baseAddress(value, release) {
  const url = new URL(value);
  const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!loopback && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/' + release + '/')) {
    throw new Error('资源地址必须是不带凭据的固定版本 HTTPS 目录（本机测试允许 HTTP）。');
  }
  return url;
}
function validateManifest(m) {
  if (!m || m.schemaVersion !== 1 || !/^\d{8}-v[1-9]\d*$/.test(m.release)) throw new Error('资源清单版本无效。');
  baseAddress(m.baseUrl, m.release);
  if (!Array.isArray(m.files) || !Array.isArray(m.archives) || m.totalFiles !== m.files.length) throw new Error('资源清单数量无效。');
  const seen = new Set(); let bytes = 0;
  for (const file of m.files) {
    const key = typeof file.path === 'string' ? file.path.toLowerCase() : '';
    if (!groupOf(file.path) || groupOf(file.path) !== file.group || seen.has(key)) throw new Error('无效或重复的资源路径：' + file.path);
    if (!Number.isSafeInteger(file.bytes) || file.bytes <= 0 || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('资源指纹无效：' + file.path);
    if (typeof file.archive !== 'string' || !/^[a-z-]+$/.test(file.archive)) throw new Error('资源包标识无效。');
    seen.add(key); bytes += file.bytes;
  }
  const ids = new Set();
  for (const archive of m.archives) {
    if (!/^[a-z-]+$/.test(archive.id) || ids.has(archive.id) || !Number.isSafeInteger(archive.bytes) || archive.bytes <= 0 || !/^[a-f0-9]{64}$/.test(archive.sha256)) throw new Error('资源包指纹无效。');
    ids.add(archive.id);
  }
  if (ids.size && m.files.some(f => !ids.has(f.archive))) throw new Error('资源引用了未登记的资源包。');
  if (!Number.isSafeInteger(bytes) || bytes !== m.totalBytes) throw new Error('资源总字节数不符。');
  return m;
}
function selected(m, group = 'all') {
  validateManifest(m);
  if (!['all', 'fonts', 'housing'].includes(group)) throw new Error('group 仅支持 all、fonts、housing。');
  return m.files.filter(f => group === 'all' || f.group === group);
}
async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function safeTarget(root, relative) {
  if (!groupOf(relative)) throw new Error('资源路径超出受管范围：' + relative);
  const actualRoot = await F.realpath(root);
  let current = actualRoot;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    const stat = await F.lstat(current).catch(e => { if (e.code !== 'ENOENT') throw e; return null; });
    if (stat?.isSymbolicLink()) throw new Error('资源路径包含链接，已停止：' + relative);
  }
  return current;
}
async function checkFiles(root, m, group = 'all') {
  const result = { verified: 0, missing: [], conflicts: [] };
  for (const file of selected(m, group)) {
    const target = await safeTarget(root, file.path);
    const stat = await F.stat(target).catch(e => { if (e.code !== 'ENOENT') throw e; return null; });
    if (!stat) result.missing.push(file.path);
    else if (!stat.isFile() || stat.size !== file.bytes || await sha256(target) !== file.sha256) result.conflicts.push(file.path);
    else result.verified++;
  }
  return result;
}
function rejectConflicts(status) {
  if (status.conflicts.length) throw new Error('本地资源存在改动，未覆盖：' + status.conflicts.slice(0, 5).join(', '));
}

// ---- 完整校验后通过硬链接原子发布；同名文件绝不覆盖 ----
async function publish(root, file, source) {
  const target = await safeTarget(root, file.path);
  await F.mkdir(path.dirname(target), { recursive: true });
  await safeTarget(root, file.path);
  const temporary = target + '.wb-resource-' + randomUUID() + '.part';
  const hash = createHash('sha256'); let bytes = 0;
  const verify = new Transform({ transform(chunk, encoding, done) {
    bytes += chunk.length;
    if (bytes > file.bytes) return done(new Error('资源响应超出登记大小：' + file.path));
    hash.update(chunk); done(null, chunk);
  } });
  try {
    await pipeline(source, verify, fs.createWriteStream(temporary, { flags: 'wx', mode: 0o644 }));
    if (bytes !== file.bytes || hash.digest('hex') !== file.sha256) throw new Error('资源 SHA-256 或大小不符：' + file.path);
    await safeTarget(root, file.path);
    await F.link(temporary, target);
  } finally { await F.unlink(temporary).catch(e => { if (e.code !== 'ENOENT') throw e; }); }
}
async function syncFiles(root, m, options = {}) {
  const files = selected(m, options.group);
  const base = baseAddress(options.baseUrl || m.baseUrl, m.release);
  const before = await checkFiles(root, m, options.group);
  rejectConflicts(before);
  const missing = new Set(before.missing), queue = files.filter(f => missing.has(f.path));
  let next = 0, completed = 0, failure;
  async function worker() {
    while (!failure && next < queue.length) {
      const file = queue[next++];
      try {
        const response = await fetch(new URL(file.path, base), { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(options.timeoutMs || 180000) });
        if (!response.ok || !response.body) throw new Error(`资源版本 ${m.release} 下载失败（HTTP ${response.status}）：${file.path}`);
        await publish(root, file, Readable.fromWeb(response.body));
        completed++;
        options.onProgress?.(completed, queue.length, file.path);
      } catch (error) { failure ||= error; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  if (failure) throw failure;
  return { verified: files.length, downloaded: completed, skipped: before.verified };
}

// ---- 本地排除仅追加，不修改 .gitignore 或全局配置 ----
async function ensureLocalExcludes(root, m, excludeFile) {
  validateManifest(m);
  if (!excludeFile) {
    const value = execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], { cwd: root, encoding: 'utf8' }).trim();
    excludeFile = path.resolve(root, value);
  }
  const previous = await F.readFile(excludeFile, 'utf8').catch(e => { if (e.code !== 'ENOENT') throw e; return ''; });
  const existing = new Set(previous.split(/\r?\n/));
  const add = m.files.map(f => '/' + f.path).filter(rule => !existing.has(rule));
  if (!add.length) return 0;
  await F.mkdir(path.dirname(excludeFile), { recursive: true });
  const separator = previous && !previous.endsWith('\n') ? '\n' : '';
  await F.appendFile(excludeFile, separator + '# REQ-220 ' + m.release + ' local resource cache\n' + add.join('\n') + '\n');
  return add.length;
}
async function extractKnown(archive, staging, names) {
  if (process.platform === 'win32') {
    const list = path.join(staging, 'files.txt');
    await F.writeFile(list, names.join('\n') + '\n');
    await execute('tar.exe', ['-xf', archive, '-C', staging, '-T', list], { windowsHide: true, maxBuffer: 8 << 20 });
  } else await execute('unzip', ['-q', archive, ...names, '-d', staging], { maxBuffer: 8 << 20 });
}
async function restoreArchives(root, m, archives, options = {}) {
  const files = selected(m, options.group), before = await checkFiles(root, m, options.group);
  rejectConflicts(before);
  const known = [];
  for (const archive of archives) {
    const stat = await F.stat(archive);
    const fingerprint = await sha256(archive);
    const record = m.archives.find(a => a.bytes === stat.size && a.sha256 === fingerprint);
    if (!record) throw new Error('资源包未登记或整包校验失败，未解压：' + path.basename(archive));
    known.push({ archive: path.resolve(archive), record });
  }
  const missing = new Set(before.missing);
  if (files.some(f => missing.has(f.path) && !known.some(k => k.record.id === f.archive))) throw new Error('缺少所选资源组的配套原包，请同时提供所需 --archive。');
  let restored = 0;
  for (const { archive, record } of known) {
    const needed = files.filter(f => missing.has(f.path) && f.archive === record.id);
    if (!needed.length) continue;
    const scratch = await F.mkdtemp(path.join(os.tmpdir(), 'wb-resource-archive-'));
    try {
      await (options.extract || extractKnown)(archive, scratch, needed.map(f => f.path));
      for (const file of needed) {
        const source = await safeTarget(scratch, file.path);
        await publish(root, file, fs.createReadStream(source));
        missing.delete(file.path); restored++;
        options.onProgress?.(restored, before.missing.length, file.path);
      }
    } finally {
      if (!scratch.startsWith(path.join(os.tmpdir(), 'wb-resource-archive-'))) throw new Error('临时目录边界异常。');
      await F.rm(scratch, { recursive: true, force: true });
    }
  }
  return { verified: files.length, restored, skipped: before.verified };
}
module.exports = { families, groupOf, isManagedPath, validateManifest, checkFiles, syncFiles, restoreArchives, ensureLocalExcludes, sha256, safeTarget };
