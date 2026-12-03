'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const R = require('./core.cjs');
const root = path.resolve(__dirname, '../..');
const manifestPath = path.join(root, 'data/static-resources/manifest.json');

// ---- 命令入口：只管理固定版本资源，不写生产数据 ----
function argumentsOf(argv) {
  const [command = 'check', ...rest] = argv;
  const options = { group: 'all', archives: [] };
  const keys = { '--group': 'group', '--base-url': 'baseUrl', '--archive': 'archives' };
  for (let i = 0; i < rest.length; i += 2) {
    const key = keys[rest[i]], value = rest[i + 1];
    if (!key || !value || value.startsWith('--')) throw new Error('参数无效；支持 --group、--base-url、--archive。');
    if (key === 'archives') options.archives.push(value); else options[key] = value;
  }
  return { command, options };
}
function guardStaged(repository = root) {
  const paths = execFileSync('git', ['diff', '--cached', '--no-renames', '--name-only', '--diff-filter=ACMR', '-z'], { cwd: repository, encoding: 'utf8' }).split('\0');
  const offenders = paths.filter(R.isManagedPath);
  if (offenders.length) throw new Error('受管二进制不得重新提交；请先发布独立资源版本并更新清单：\n' + offenders.slice(0, 10).join('\n'));
  console.log('PASS 受管资源暂存检查');
}
function progress(done, total) {
  if (done === total || done % 100 === 0) console.log(`资源进度 ${done}/${total}`);
}
async function main() {
  const { command, options } = argumentsOf(process.argv.slice(2));
  if (command === 'guard-staged') return guardStaged();
  if (!['check', 'sync', 'restore'].includes(command)) throw new Error('命令仅支持 check、sync、restore、guard-staged。');
  const manifest = R.validateManifest(JSON.parse(await fs.readFile(manifestPath, 'utf8')));
  if (command === 'check') {
    const status = await R.checkFiles(root, manifest, options.group);
    console.log(JSON.stringify({ release: manifest.release, group: options.group, ...status, missing: status.missing.length, conflicts: status.conflicts.length }));
    if (status.missing.length || status.conflicts.length) throw new Error('资源缺失或有改动；先运行 sync --group ' + options.group + '，本地改动须先自行保留。');
    return;
  }
  if (command === 'restore' && !options.archives.length) throw new Error('restore 需要 --archive 原包路径。');
  await R.ensureLocalExcludes(root, manifest);
  console.log(`资源版本 ${manifest.release}，分组 ${options.group}；校验本地文件后仅补缺失项。`);
  const settings = { ...options, onProgress: progress };
  const result = command === 'sync' ? await R.syncFiles(root, manifest, settings) : await R.restoreArchives(root, manifest, options.archives, settings);
  console.log('PASS ' + JSON.stringify({ release: manifest.release, ...result }));
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { argumentsOf, guardStaged };
