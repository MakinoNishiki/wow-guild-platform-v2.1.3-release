'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const R = require('../scripts/resources/core.cjs');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const font = 'font-manager/originals/example.ttf';
const icon = 'assets/decor-icons/1.png';
function manifest(entries) {
  return { schemaVersion: 1, release: '20261203-v1', baseUrl: 'https://example.test/static-resources/20261203-v1/',
    totalFiles: entries.length, totalBytes: entries.reduce((n, e) => n + e.bytes, 0), archives: [], files: entries };
}
const entry = (name, bytes, archive = 'main') => ({ path: name, group: name.startsWith('font-manager/') ? 'fonts' : 'housing', bytes: bytes.length, sha256: hash(bytes), archive });
async function temporary(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wb-res-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}
async function server(t, handle) {
  const instance = http.createServer(handle);
  await new Promise(resolve => instance.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { instance.closeAllConnections(); instance.close(resolve); }));
  return `http://127.0.0.1:${instance.address().port}/static-resources/20261203-v1/`;
}

test('清单拒绝越界、大小写重名、分类错误和可变版本地址', () => {
  const e = entry(font, Buffer.from('font'));
  assert.doesNotThrow(() => R.validateManifest(manifest([e])));
  for (const name of ['../x.ttf', '/font-manager/originals/x.ttf', 'font-manager/originals/../x.ttf', 'assets/decor-icons/a%2fb.png']) {
    assert.throws(() => R.validateManifest(manifest([{ ...e, path: name }])));
  }
  assert.throws(() => R.validateManifest(manifest([e, { ...e, path: font.replace('example', 'EXAMPLE') }])));
  assert.throws(() => R.validateManifest(manifest([{ ...e, group: 'housing' }])));
  assert.throws(() => R.validateManifest({ ...manifest([e]), baseUrl: 'https://example.test/latest/' }));
});

test('检查按组报告缺失和损坏，不改动本地文件', async t => {
  const root = await temporary(t);
  const bytes = Buffer.from('font');
  const m = manifest([entry(font, bytes), entry(icon, Buffer.from('png'))]);
  assert.equal((await R.checkFiles(root, m, 'fonts')).missing.length, 1);
  await fs.mkdir(path.dirname(path.join(root, font)), { recursive: true });
  await fs.writeFile(path.join(root, font), 'bad');
  const result = await R.checkFiles(root, m, 'fonts');
  assert.deepEqual(result.conflicts, [font]);
  assert.equal(await fs.readFile(path.join(root, font), 'utf8'), 'bad');
});

test('固定版本真实 HTTP 下载：正确内容落盘，已有内容跳过', async t => {
  const root = await temporary(t);
  const bytes = Buffer.from('font'); let requests = 0;
  const baseUrl = await server(t, (req, res) => { requests++; assert.equal(req.url, '/static-resources/20261203-v1/' + font); res.end(bytes); });
  const m = manifest([entry(font, bytes)]);
  assert.equal((await R.syncFiles(root, m, { baseUrl })).downloaded, 1);
  assert.equal(hash(await fs.readFile(path.join(root, font))), hash(bytes));
  assert.equal((await R.syncFiles(root, m, { baseUrl })).skipped, 1);
  assert.equal(requests, 1);
});

test('坏哈希、过量内容、404 和重定向均不留下目标或半文件', async t => {
  for (const mode of ['bad', 'oversize', '404', 'redirect', 'interrupted']) {
    const root = await temporary(t);
    const baseUrl = await server(t, (req, res) => {
      if (mode === '404') { res.writeHead(404); return res.end(); }
      if (mode === 'redirect') { res.writeHead(302, { Location: '/latest/file' }); return res.end(); }
      if (mode === 'interrupted') { res.writeHead(200, { 'Content-Length': '4' }); res.write('f'); return res.destroy(); }
      res.end(mode === 'oversize' ? 'font-extra' : 'fake');
    });
    const expected = { bad: /SHA-256|大小/, oversize: /超出/, '404': /HTTP 404/, redirect: /fetch failed/, interrupted: /fetch failed|terminated/ }[mode];
    await assert.rejects(R.syncFiles(root, manifest([entry(font, Buffer.from('font'))]), { baseUrl }), expected);
    await assert.rejects(fs.stat(path.join(root, font)), { code: 'ENOENT' });
    const files = await fs.readdir(path.dirname(path.join(root, font))).catch(() => []);
    assert.deepEqual(files, [], mode);
  }
});

test('冲突预检阻止网络访问，不覆盖本地原件', async t => {
  const root = await temporary(t);
  await fs.mkdir(path.dirname(path.join(root, font)), { recursive: true });
  await fs.writeFile(path.join(root, font), 'edited');
  let requests = 0;
  const baseUrl = await server(t, (req, res) => { requests++; res.end('font'); });
  await assert.rejects(R.syncFiles(root, manifest([entry(font, Buffer.from('font')), entry(icon, Buffer.from('png'))]), { baseUrl }));
  assert.equal(requests, 0);
  assert.equal(await fs.readFile(path.join(root, font), 'utf8'), 'edited');
});

test('目录链接不能将资源写到根目录之外', async t => {
  const root = await temporary(t), outside = await temporary(t);
  await fs.mkdir(path.join(root, 'font-manager'));
  try { await fs.symlink(outside, path.join(root, 'font-manager/originals'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (error.code === 'EPERM') return t.skip('当前系统不允许创建链接夹具'); throw error; }
  await assert.rejects(R.checkFiles(root, manifest([entry(font, Buffer.from('font'))])));
  assert.deepEqual(await fs.readdir(outside), []);
});

test('本地排除条目仅追加、可重复执行且不修改 .gitignore', async t => {
  const root = await temporary(t), exclude = path.join(root, '.git/info/exclude');
  await fs.mkdir(path.dirname(exclude), { recursive: true });
  await fs.writeFile(exclude, '# original\nkeep-local\n');
  await fs.writeFile(path.join(root, '.gitignore'), 'keep-rule\n');
  const m = manifest([entry(font, Buffer.from('font'))]);
  await R.ensureLocalExcludes(root, m, exclude);
  const first = await fs.readFile(exclude, 'utf8');
  await R.ensureLocalExcludes(root, m, exclude);
  assert.equal(await fs.readFile(exclude, 'utf8'), first);
  assert.ok(first.startsWith('# original\nkeep-local\n'));
  assert.ok(first.includes('/' + font + '\n'));
  assert.equal(await fs.readFile(path.join(root, '.gitignore'), 'utf8'), 'keep-rule\n');
});

test('ZIP 未登记或整包损坏时，在解压前拒绝', async t => {
  const root = await temporary(t), archive = path.join(root, 'bad.zip');
  await fs.writeFile(archive, 'not a zip');
  const m = manifest([entry(font, Buffer.from('font'))]);
  await assert.rejects(R.restoreArchives(root, m, [archive]));
  m.archives = [{ id: 'main', bytes: 9, sha256: hash(Buffer.from('different')) }];
  await assert.rejects(R.restoreArchives(root, m, [archive]));
  assert.deepEqual(await fs.readdir(root), ['bad.zip']);
});

test('只识别五类受管二进制，保留许可、说明及其他图片', () => {
  assert.ok(R.isManagedPath(font)); assert.ok(R.isManagedPath(icon));
  for (const p of ['font-manager/originals/licenses/font.txt', 'assets/decor-models/README.md', 'assets/brand/logo.png', 'docs/evidence/image.png']) assert.equal(R.isManagedPath(p), false);
});

// ---- 构造标准 ZIP 夹具，不依赖额外的打包软件 ----
function zipOf(entries) {
  const local = [], central = []; let offset = 0;
  for (const [name, body] of entries) {
    const filename = Buffer.from(name), data = Buffer.from(body); let crc = 0xffffffff;
    for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(filename.length, 26);
    const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(data.length, 24); directory.writeUInt16LE(filename.length, 28); directory.writeUInt32LE(offset, 42);
    local.push(header, filename, data); central.push(directory, filename); offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

test('真实 ZIP 按组恢复，只复制目标二进制，许可和其他组不覆盖', async t => {
  const root = await temporary(t), source = await temporary(t), archive = path.join(source, 'source.zip');
  const zip = zipOf([[font, 'font'], [icon, 'png'], ['font-manager/originals/licenses/x.txt', 'archive license']]);
  await fs.writeFile(archive, zip);
  const license = path.join(root, 'font-manager/originals/licenses/x.txt');
  await fs.mkdir(path.dirname(license), { recursive: true }); await fs.writeFile(license, 'local license');
  const m = manifest([entry(font, Buffer.from('font')), entry(icon, Buffer.from('png'))]);
  m.archives = [{ id: 'main', bytes: zip.length, sha256: hash(zip) }];
  const result = await R.restoreArchives(root, m, [archive], { group: 'fonts' });
  assert.equal(result.restored, 1); assert.equal(await fs.readFile(path.join(root, font), 'utf8'), 'font');
  assert.equal(await fs.readFile(license, 'utf8'), 'local license');
  await assert.rejects(fs.stat(path.join(root, icon)), { code: 'ENOENT' });
});

test('下载期间出现同名文件也不覆盖，临时文件被清理', async t => {
  const root = await temporary(t);
  const baseUrl = await server(t, async (req, res) => {
    await fs.mkdir(path.dirname(path.join(root, font)), { recursive: true });
    await fs.writeFile(path.join(root, font), 'concurrent edit'); res.end('font');
  });
  await assert.rejects(R.syncFiles(root, manifest([entry(font, Buffer.from('font'))]), { baseUrl }), { code: 'EEXIST' });
  assert.equal(await fs.readFile(path.join(root, font), 'utf8'), 'concurrent edit');
  assert.deepEqual(await fs.readdir(path.dirname(path.join(root, font))), ['example.ttf']);
});

test('下载超时明确失败，不产生文件', async t => {
  const root = await temporary(t), baseUrl = await server(t, () => {});
  await assert.rejects(R.syncFiles(root, manifest([entry(font, Buffer.from('font'))]), { baseUrl, timeoutMs: 30 }));
  await assert.rejects(fs.stat(path.join(root, font)), { code: 'ENOENT' });
});

test('真实 Git 暂存门禁拦截资源新增，放行许可及资源删除', async t => {
  const root = await temporary(t);
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '--initial-branch=fixture']);
  await fs.mkdir(path.dirname(path.join(root, font)), { recursive: true }); await fs.writeFile(path.join(root, font), 'font');
  git(['add', '--', font]);
  const { guardStaged } = require('../scripts/resources/manage.cjs');
  assert.throws(() => guardStaged(root), /受管二进制不得重新提交/);
  git(['rm', '--cached', '--', font]);
  const license = 'font-manager/originals/licenses/x.txt';
  await fs.mkdir(path.dirname(path.join(root, license)), { recursive: true }); await fs.writeFile(path.join(root, license), 'license');
  git(['add', '--', license]);
  assert.doesNotThrow(() => guardStaged(root));
  assert.equal(await fs.readFile(path.join(root, font), 'utf8'), 'font');
});

test('真实 Git 暂存门禁也拦截大写后缀、中文名和空格名', async t => {
  const root = await temporary(t);
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '--initial-branch=fixture']);
  const { guardStaged } = require('../scripts/resources/manage.cjs');
  for (const name of ['font-manager/originals/example.TTF', 'assets/decor-icons/新图.png', 'assets/decor-icons/new icon.png']) {
    assert.throws(() => R.validateManifest(manifest([entry(name, Buffer.from('fixture'))])), /无效/);
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), 'fixture'); git(['add', '--', name]);
    assert.throws(() => guardStaged(root), /受管二进制不得重新提交/, name);
    git(['rm', '--cached', '--', name]);
  }
});

// ---- 真 shell 钩子：只在隔离 Git 内注入读取故障，不包含真实凭据 ----
async function hookFixture(t, filename = 'note.txt', body = 'safe text') {
  const root = await temporary(t);
  execFileSync('git', ['init', '--initial-branch=fixture'], { cwd: root, stdio: 'pipe' });
  await fs.mkdir(path.join(root, 'scripts/resources'), { recursive: true });
  for (const file of ['core.cjs', 'manage.cjs']) await fs.copyFile(path.join(__dirname, '../scripts/resources', file), path.join(root, 'scripts/resources', file));
  await fs.writeFile(path.join(root, filename), body);
  execFileSync('git', ['add', '--', filename], { cwd: root, stdio: 'pipe' });
  const hook = path.resolve(__dirname, '../.githooks/pre-commit');
  const shell = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
  return fault => require('node:child_process').spawnSync(shell, ['-c',
    'git() { case " $* " in *" ' + fault + ' "*) echo "injected Git read failure" >&2; return 37;; esac; command git "$@"; }; . "$1"',
    'hook-test', hook], { cwd: root, encoding: 'utf8' });
}
test('完整钩子在枚举暂存文件失败时拒绝提交', async t => {
  const hook = await hookFixture(t), result = hook('diff');
  assert.notEqual(result.status, 0, result.stderr);
  assert.match(result.stderr, /injected Git read failure/);
});
test('完整钩子在读取暂存内容失败时拒绝提交', async t => {
  const hook = await hookFixture(t), result = hook('show');
  assert.notEqual(result.status, 0, result.stderr);
  assert.match(result.stderr, /injected Git read failure/);
});
test('完整钩子扫描中文空格文件名，拦截合成密钥而放行安全文本', async t => {
  const synthetic = 'eyJ' + 'a'.repeat(14) + '.' + 'b'.repeat(24) + '.' + 'c'.repeat(8);
  const deny = await hookFixture(t, '中文 note.txt', synthetic);
  const blocked = deny('no-fault');
  assert.notEqual(blocked.status, 0, blocked.stderr);
  assert.match(blocked.stderr, /中文 note.txt/);
  const allow = await hookFixture(t);
  assert.equal(allow('no-fault').status, 0);
});
