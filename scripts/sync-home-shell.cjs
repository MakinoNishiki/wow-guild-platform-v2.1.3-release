'use strict';
// 同页样式只有 main.css 一处维护。提交已生成的小样式表，静态站无需构建。
// 修改带标记的区段后运行 node scripts/sync-home-shell.cjs --write。
const fs = require('node:fs');
const path = require('node:path');
const css = path.resolve(__dirname, '../css');
const output = path.join(css, 'home-shell.css');

function homeShell() {
  const main = fs.readFileSync(path.join(css, 'main.css'), 'utf8').replace(/\r\n/g, '\n');
  let copying = false;
  const lines = ['/* Derived from main.css. Update with node scripts/sync-home-shell.cjs --write. */'];
  for (const line of main.split('\n')) {
    if (line === '/* home-shell */' || line === '/* /home-shell */') {
      if (copying === (line === '/* home-shell */')) throw Error('Unpaired home-shell marker');
      copying = !copying;
    } else if (copying) {
      lines.push(line.trimEnd());
    }
  }
  if (copying || lines.length === 1) throw Error('Missing or incomplete home-shell CSS');
  // Keep each rule in source order. Skip development notes in the first response.
  const header = lines.shift();
  const rules = lines.join('\n').replace(/\/\*[\s\S]*?\*\//g,'').split('\n');
  return [header,...rules.map(s=>s.trim()).filter(Boolean)].join('\n')+'\n';
}
if (require.main === module) {
  if (process.argv[2] === '--write') fs.writeFileSync(output, homeShell());
  else if (fs.readFileSync(output,'utf8').replace(/\r\n/g,'\n') !== homeShell()) {
    throw Error('Run node scripts/sync-home-shell.cjs --write');
  }
}
module.exports = {homeShell};
