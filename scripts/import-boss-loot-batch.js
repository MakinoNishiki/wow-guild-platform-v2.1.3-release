'use strict';
// BUG-160. The single-use #78 writer is retired. Its public command now runs
// the same offline checks as the converter, including all previously loaded
// bosses. It never reads server credentials or writes to the database.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.error('旧版批量写入已停用。仅核对本地文件，未连接数据库。');
  console.error('node scripts/import-boss-loot-batch.js --input <导出文件> --dict <字典> --existing <存量> --outdir <新目录>');
  process.exitCode = args.length ? 0 : 2;
} else {
  const run = spawnSync('python', ['-B', path.join(__dirname, 'wjdc_convert.py'),
    '--strict', '--loot-only', ...args], {
    stdio: 'inherit',
    env: { ...process.env, PYTHONUTF8: '1' }
  });
  if (run.error) console.error('无法运行本地核对程序。请检查 Python 3 和 Node.js。');
  process.exitCode = run.status ?? 2;
}
