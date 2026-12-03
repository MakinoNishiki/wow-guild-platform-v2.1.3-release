'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const R = require('./core.cjs');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'data/static-resources/manifest.json');

// ---- 初始版本只登记已经校验过的原包；版本更新另行登记新包指纹 ----
const archives = [
  { id: 'main', name: 'wow-butler-server-resources-20261203.zip', bytes: 778614937, sha256: '3bbc845c3aaea47aa3f876327f40394461c26c827d7803470b041ee01c9d817e' },
  { id: 'decor-images', name: 'wow-butler-server-resources-decor-images-20261203.zip', bytes: 29220239, sha256: '6716c3766b0a4a5decbc501482a8f6e3120582dbd79d046fa02e742b7ef17269' }
];
async function walk(relative, result) {
  for (const entry of await fs.readdir(path.join(root, relative), { withFileTypes: true })) {
    const name = relative + '/' + entry.name;
    if (entry.isSymbolicLink()) throw new Error('资源目录不允许链接：' + name);
    if (entry.isDirectory()) await walk(name, result);
    else if (R.isManagedPath(name)) result.push(name);
  }
}
async function main() {
  if (process.argv[2] !== '--initial') throw new Error('仅用于初始已验收版本：node scripts/resources/inventory.cjs --initial');
  if (await fs.stat(output).catch(e => { if (e.code !== 'ENOENT') throw e; return null; })) throw new Error('固定版本已登记，不覆盖已发布清单。');
  const names = [];
  for (const [prefix] of R.families) await walk(prefix.slice(0, -1), names);
  const files = [];
  for (const name of names.sort()) {
    const file = await R.safeTarget(root, name), stat = await fs.stat(file);
    files.push({ path: name, group: R.groupOf(name), bytes: stat.size, sha256: await R.sha256(file), archive: /^assets\/decor-(icons|brand)\//.test(name) ? 'decor-images' : 'main' });
    if (files.length % 1000 === 0) console.log('清单进度 ' + files.length);
  }
  const manifest = { schemaVersion: 1, release: '20261203-v1', baseUrl: 'https://wow.ddctl.com/static-resources/20261203-v1/', sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), totalFiles: files.length, totalBytes: files.reduce((n, f) => n + f.bytes, 0), archives, files };
  R.validateManifest(manifest);
  if (manifest.totalFiles !== 4925 || manifest.totalBytes !== 1294408468) throw new Error('资源范围与已验收原件不符，未写入清单。');
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify(manifest) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ release: manifest.release, totalFiles: manifest.totalFiles, totalBytes: manifest.totalBytes }));
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
