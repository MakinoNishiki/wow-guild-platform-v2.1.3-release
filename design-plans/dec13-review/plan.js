'use strict';
const id = key => document.getElementById(key);
const storageKey = 'wb.dec13.203.pilot.v1';
const fields = ['authors','works','uv','reuse','repeat'];
const dates = [[0,'首日'],[6,'第 7 天'],[13,'第 14 天']];
const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'}).format(new Date());
const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '2026-12-13' && d <= today &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
const say = message => id('feedback').textContent = message;
let log, current;
const dateAt = n => new Date(Date.parse(log.first)+n*86400000).toISOString().slice(0,10);
const valid = num => num === null || (Number.isSafeInteger(num) && num>=0);
const values = () => fields.map(f=>id(f).value === '' ? null : id(f).valueAsNumber);
function keep(next) {
  try {
    if (localStorage.getItem(storageKey) !== current) return say('另一页的记录已更新。请刷新后再核对。');
    const json = JSON.stringify(next);
    localStorage.setItem(storageKey,json);
    if (localStorage.getItem(storageKey)!==json) throw Error();
    log = next;
    current = json;
    return true;
  } catch {say('无法保存到当前浏览器，请检查本地存储权限。');}
}
function advice(nums) {
  if (!nums) return '尚未记录这一节点。';
  if (nums.includes(null)) return '记录中有空项，先补齐样本。';
  const [a,w,u,r,b] = nums;
  if (a < 3 || w < 6) return '先确认作者意愿与公开作品数量。';
  if (u < 20) return '详情访客还少，先核实入口曝光。';
  if (r < 5 || b < 2) return (r<5 ? '检查收藏和清单保存步骤。':'')+(b<2 ? '回访作者，了解再次发布的阻力。':'');
  return '已达讨论门槛。到期先核实样本，再评估作者作品集。';
}
function select() {
  const saved = log.data[id('checkpoint').value];
  fields.forEach((f,i)=>id(f).value=saved?.[i]??'');
  id('decision').textContent = advice(saved);
  id('correct').hidden = Object.keys(log.data).length > 0;
  id('export').disabled = false;
  say('');
}
function draw() {
  const active = !!log.first;
  id('record').hidden = !active;
  id('start').hidden = active;
  id('phase').textContent = '等待首件授权作品';
  if (!active) return;
  const open = dates.filter(([n])=>dateAt(n)<=today);
  id('phase').textContent = open.length === 3 ? '已到第 14 天 · 待复议' : '观察中';
  id('dates').textContent = dates.map(([n,name])=>name+'　'+dateAt(n)).join('　 /　');
  id('checkpoint').replaceChildren(...open.map(([n,name])=>new Option(name,n)));
  id('checkpoint').value = String(open.at(-1)[0]);
  select();
}
function init(){
  id('first').max=today;
  try {
    current = localStorage.getItem(storageKey);
    log = current===null ? {data:{}} : JSON.parse(current);
    if (!log?.data || typeof log.data !== 'object' || (log.first && !validDate(log.first)) ||
        Object.values(log.data).some(a=>!Array.isArray(a) || a.length!==5 || !a.every(valid))) throw Error();
    draw();
  } catch {
    id('start').hidden = id('record').hidden = true;
    say('当前记录无法读取，保留原记录，不覆盖。');
  }
}
id('start').onsubmit = e => {
  e.preventDefault();
  const first = id('first').value;
  if (!validDate(first)) return say('请核对实际通过日期。');
  if (Object.keys(log.data).length && first !== log.first)
    return say('已有节点数据，不能直接改动起点。请先核实已有记录。');
  if (!confirm('确认首件真实作品已获授权，公开与撤回检查通过？只在本机记录。')) return;
  if (keep({first,data:log.data})) draw();
};
id('checkpoint').onchange = select;
for (const field of fields) id(field).oninput = () => {
  id('decision').textContent = '数字已变更，保存后更新判断并可导出。';
  id('export').disabled = true;
  say('');
};
id('counts').onsubmit = e => {
  e.preventDefault();
  const nums = values();
  const [a,,u,r,b] = nums;
  if (!nums.every(valid) || nums.every(v=>v===null)) return say('至少需要一项非负整数。');
  if (r!==null && (u===null || r>u)) return say('收藏或复用人数不能超过已记录的详情访客。');
  if (b!==null && (a===null || b>a)) return say('再发人数不能超过已记录的作者数。');
  const period = id('checkpoint').value;
  if (log.data[period] && !confirm('要更新该节点已有的汇总吗？')) return;
  if (keep({...log,data:{...log.data,[period]:nums}})) {select();say('已保存到本机。');}
};
id('correct').onclick = () => {
  if (Object.keys(log.data).length) return say('已有节点记录，起点已锁定，避免改动观察窗口。');
  id('first').value=log.first;
  id('start').hidden=false;
  id('first').focus();
};
id('export').onclick = () => {
  const lines = ['# 家宅公开试发记录','','日期 | 节点 | 授权作者 | 公开作品 | 详情访客 | 收藏或复用 | 主动再发作者','---|---|---|---|---|---|---'];
  for (const [n,name] of dates) {
    const row = log.data[n] || fields.map(()=>null);
    lines.push([dateAt(n),name,...row.map(v=>v??'未记录')].join(' | '));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
  a.download='家宅试发-'+log.first+'.md';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
init();
