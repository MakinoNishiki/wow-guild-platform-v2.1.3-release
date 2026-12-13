'use strict';
// 只在回环地址预览。按请求读取原页，在响应中替换展示文字，不写入规划器目录。
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const root = path.resolve(__dirname, '../../..');
const base = '/design-plans/req219-tactics/';
const origin = 'http://127.0.0.1:55854';
const contentTypes = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg'};
const saved = '已保存出战名单、站位、分工和锁定人选。受击时间和指定减伤未保存。';
const changes = {
  'index.html': [
    ['</head>', '<link rel="stylesheet" href="scope.css"></head>'],
    ['<script src="planner.js', '<script src="scope.js"></script><script src="planner.js'],
    ['返回魔兽管家首页','魔兽管家 · 本机评审'],
    ['<div class="fm-setup"><label>战斗阶段', '<div id="fm-scope" class="save-scope"></div><div class="fm-setup"><label>战斗阶段'],
    ['<div id="raid-rows">','<div id="raid-scope" class="save-scope"></div><div id="raid-rows">'],
    ['<div class="brief-controls"><button type="button" id="brief-save">', '<div id="brief-scope" class="save-scope"></div><div class="brief-controls save-actions"><button type="button" id="brief-save">'],
    ['打法模板保存每步落点与职责。含名单方案可交给另一位团长，继续编辑同一批人的分工。','打法模板只带站位和职责。交接给另一位团长，请用「导出含名单方案」。两种文件都不含本页排轴。'],
    ['其他排轴调整保留在当前页面。','受击时间和指定减伤仅在本页有效。'],
  ],
  'planner.js': [
    ["$('preset').closest('.context').hidden", "PlannerScope.describe(d, presets[preset], time, view);\n    $('preset').closest('.context').hidden"],
    ["showView('formation');\n    } catch(e) { $('team-start-status')", "showView('formation'); PlannerScope.imported();\n    } catch(e) { $('team-start-status')"],
  ],
  'formation-model.js': [
    ['此方案已在另一页更新。请先导出当前模板，再刷新核对。','此方案已在另一页更新。请先「导出含名单方案」备份分工，再刷新核对。'],
  ],
  'formation-editor.js': [
    ['已保存到本机。再次打开此方案可继续编辑。', saved],
    ['本机保存失败，请导出模板和出战名单作为备份。','本机保存失败。请用「导出含名单方案」备份站位、分工和锁定人选。'],
    ['已导出可编辑的打法模板。','已导出站位和职责。模板不含名单、锁定人选或排轴。'],
    ['已导出含名单、锁定与站位的可编辑方案。','已导出名单、站位、分工和锁定人选。文件不含替补、受击时间或指定减伤。'],
    ['已载入完整出团方案，可继续编辑并保存。','已载入名单和站位。请点「保存本机方案」保留站位、分工和锁定人选。排轴未导入。'],
    ['载入后将使用文件里的 20 人名单、锁定和站位。继续？','将替换出战名单、站位、分工和锁定人选，文件不含排轴。继续载入？'],
  ],
  'phase-brief.js': [['本机方案已保存。',saved],['status.textContent=error.message;', "status.textContent=PlannerScope.failure(error);"]],
  'formation-handout.js': [['本机方案已保存。',saved],['status.textContent=e.message;', "status.textContent=PlannerScope.failure(e);"]],
};
function patch(name,text) {
  text = text.replaceAll('\r\n','\n');
  for (const [before,after] of changes[name]) {
    if (text.split(before).length !== 2) throw Error(name + ' 评审锚点已变化：' + before);
    text = text.replace(before, () => after);
  }
  return text;
}
const shared = /^\/(?:css\/(?:main|wb-glossary)\.css|js\/(?:wbGlossary|iconMap|wbRaidSpecs|wbSkillTags|masterDataSnapshot|track|cloud)\.js|assets\/(?:brand\/(?:wb-shield\.svg|favicon-32\.png)|vendor\/supabase-js-2\.js|icons\/(?:[a-z]+\/)?[\w-]+\.(?:png|svg)))$/i;
const asset = /^(?:index\.html|[a-z-]+\.(?:css|js)|art\/(?:formation\/)?[\w-]+\.(?:jpg|webp|png|svg))$/i;
async function handle(req,res) {
  function end(status,content='') { res.writeHead(status);res.end(content); }
  if ('http://'+req.headers.host !== origin || !['GET','HEAD'].includes(req.method)) return end(403);
  const url = new URL(req.url,origin);
  const file = url.pathname;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"connect-src 'self'; frame-ancestors 'none'");
  if (file === '/') {
    res.setHeader('Location',base+'?preset=practice#view-raid');
    return end(302);
  }
  if (file.startsWith('/api/')) {
    res.setHeader('Content-Type','application/json');
    return end(404,'{}');
  }
  const name=file.startsWith(base) ? file.slice(base.length) || 'index.html' : '';
  if (!(asset.test(name) || shared.test(file))) return end(404);
  const local=['scope.js','scope.css'].includes(name);
  const full=local ? path.join(__dirname,name) : path.join(root,name ? base+name : file);
  const body=await fs.readFile(full);
  res.setHeader('Content-Type',contentTypes[path.extname(full)]);
  end(200,changes[name] ? patch(name,body.toString('utf8')) : body);
}
async function start() {
  for (const name of Object.keys(changes)) patch(name,await fs.readFile(path.join(root,base,name),'utf8'));
  http.createServer((req,res)=>handle(req,res).catch(e=>{
    if (e.code!=='ENOENT') console.error(e.message);
    res.writeHead(e.code==='ENOENT' ? 404 : 500);res.end();
  })).listen(55854,'127.0.0.1',()=>console.log(origin));
}
start().catch(e=>{console.error(e.message);process.exitCode=1;});
