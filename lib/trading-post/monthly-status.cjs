// REQ-231. Only projections below are for HTTP. Never expose status.json, client data or job output.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {atomic,directory,readMonthly,date} = require('./monthly.cjs');
const {checkedFile} = require('./release.cjs');
const filename='status.json', maxBytes=32*1024;
const day=86400000, grace=10*60000;
const localDate = now=>new Date(+now+8*3600000).toISOString().slice(0,10);
const midnight = d=>Date.parse(d+'T00:00:00+08:00');
const validTime = t=>typeof t==='string' && Number.isFinite(Date.parse(t)) && new Date(t).toISOString()===t;
const text = s=>typeof s==='string' && s.length<=128 && s.trim() && !/[<>\x00-\x1f]/.test(s);
const buildOK = s=>typeof s==='string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}\.\d{1,8}$/.test(s);
const shape = (o,keys)=>o && !Array.isArray(o) && typeof o==='object' &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
const errors = {
  index:'国服新闻列表读取失败或公告有冲突，请核对来源。',
  directory:'辅助目录读取失败或结构已变化，请核对商品目录。',
  article:'国服商栈公告读取失败，请核对公告页面。',
  verify:'清单或奖励未通过对账，请核对商品编号、价格和来源。',
  client:'客户端字典缺失或奖励编号异常，请核对字典版本。',
  save:'月单未能安全更新，请检查变动和采集日志。',
  storage:'月单文件读取失败，请检查数据目录和上次备份。'
};
function validateRewards(rewards) {
  assert(Array.isArray(rewards) && rewards.length<=8);
  const ids=new Set();
  for (const r of rewards) {
    assert(shape(r,['id','name','type']) && Number.isSafeInteger(r.id) && r.id>0 && !ids.has(r.id));
    assert(text(r.name) && text(r.type));
    ids.add(r.id);
  }
  return rewards;
}
function verifiedRewards(client,month) {
  assert(buildOK(client.build) && Array.isArray(client.items) && client.items.length && client.rewards);
  const ids=client.rewards[month] ?? [];
  assert(Array.isArray(ids) && ids.length<=8);
  return validateRewards(ids.map(id=>{
    const matches=client.items.filter(r=>r.id===id);
    assert(matches.length===1);
    return {id,name:matches[0].name,type:matches[0].type};
  }));
}
function validateStatus(data) {
  assert(shape(data,['schema','at','build','months']) && data.schema===1 && validTime(data.at));
  assert(data.build===null || buildOK(data.build));
  assert(Array.isArray(data.months) && data.months.length===2);
  const first=data.months[0].month;
  const at=Date.parse(data.at);
  assert(date(first+'-01') && [localDate(at),localDate(at-grace)].some(s=>s.slice(0,7)===first));
  const second=new Date(Date.parse(first+'-01')+31*day).toISOString().slice(0,7);
  for (const [i,row] of data.months.entries()) {
    assert(shape(row,['month','checkedAt','rewards','issues']) && row.month===(i?second:first));
    assert(row.checkedAt===null || (validTime(row.checkedAt) && row.checkedAt<=data.at));
    assert(Array.isArray(row.issues) && new Set(row.issues).size===row.issues.length);
    assert(row.issues.every(k=>typeof k==='string' && Object.hasOwn(errors,k)));
    validateRewards(row.rewards);
    assert(data.build || !row.rewards.length);
  }
  return data;
}
function readStatus(dir) {
  if (!dir || !fs.existsSync(path.join(dir,filename))) return;
  const file=checkedFile(directory(dir),filename);
  assert(fs.statSync(file).size<=maxBytes);
  return validateStatus(JSON.parse(fs.readFileSync(file,'utf8')));
}
// Serialize a checked, small snapshot separately from the canonical item lists.
// A failed run preserves prior reward identity and last successful check for this month only.
function saveStatus({dir,client,target,issues,now}) {
  const at=new Date(now).toISOString();
  let old;
  try { old=readStatus(dir); } catch { /* A clean tick can repair a corrupt snapshot. */ }
  if (old?.at>at) old=undefined;
  const build=buildOK(client?.build)?client.build:old?.build||null;
  const months=target.map(month=>{
    const previous=old?.months.find(row=>row.month===month);
    const codes=new Set(issues.get(month));
    let rewards=[];
    try {
      rewards=verifiedRewards(client,month);
      if (previous?.rewards.length && !rewards.length) codes.add('client');
    } catch { codes.add('client'); }
    if (codes.size && previous?.rewards.length) rewards=previous.rewards;
    const checkedAt=codes.size ? previous?.checkedAt||null : at;
    return {month,checkedAt,rewards,issues:[...codes]};
  });
  const status=validateStatus({schema:1,at,build,months});
  const bytes=Buffer.from(JSON.stringify(status));
  assert(bytes.length<=maxBytes);
  atomic(directory(dir),filename,bytes);
  return status;
}
// Same Beijing slots as wow-butler-trading-post.timer. Leave time for the one-shot task to finish.
function slots(d) {
  const n=Number(d.slice(-2));
  return (n<=3 || n>=25 ? [1,9,17] : [9]).map(h=>midnight(d)+(h*60+15)*60000);
}
function dueAt(startsOn) { return slots(startsOn).at(-1); }
function schedule(now) {
  const ticks=[-1,0,1].flatMap(n=>slots(localDate(+now+n*day)));
  return {previous:ticks.filter(t=>t+grace<=now).at(-1),next:ticks.find(t=>t>now)};
}
function snapshot(dir,now,admin) {
  const month=localDate(now).slice(0,7);
  const alerts=[];
  const alert=(code,message,target=month)=>alerts.push({code,message,month:target});
  let state,edition;
  try {
    state=readStatus(dir);
    if (state && Date.parse(state.at)>+now+60000) throw Error('invalid time');
    if (!state) alert('missing','尚无采集记录，请检查定时任务是否运行。');
  } catch { state=undefined; alert('invalid','采集记录损坏或时间异常，请检查最近一次任务。'); }
  try { edition=readMonthly(dir).find(m=>m.month===month); }
  catch { alert('storage',errors.storage); }
  const row=state?.months.find(m=>m.month===month);
  let rewards=row?.rewards||[];
  if (edition) {
    // Keep the HTTP summary bounded even if a syntactically valid catalog carries excessive data.
    try {
      rewards=validateRewards(edition.rewards.filter(r=>r.id).map(({id,name,type})=>({id,name,type})));
      assert(buildOK(edition.build));
    } catch { rewards=[]; alert('verify',errors.verify); }
  }
  const stage=edition ? edition.provisional?'provisional':'official' : rewards.length?'preview':'waiting';
  const startsOn=edition?.startsOn||month+'-02';
  const estimated=!edition || edition.provisional || edition.availableFrom.startsWith('预计');
  const build=edition ? buildOK(edition.build)?edition.build:null : row?state.build:null;
  const result={month,stage,rewards,checkedAt:row?.checkedAt||null,startsOn,estimated,build};
  if (!admin) return result;
  const {previous,next}=schedule(now);
  const cutoff=dueAt(startsOn);
  if (state) {
    if (!row || Date.parse(state.at)<previous) alert('stale','已过采集时间，未收到本轮结果，请检查定时任务。');
    for (const r of state.months) {
      if (r.month<month) continue;
      for (const code of r.issues) {
        if (!alerts.some(a=>a.code===code && (a.month===r.month || ['index','client','storage'].includes(code)))) alert(code,errors[code],r.month);
      }
    }
  }
  if (!edition && (+now>=cutoff+grace || Date.parse(state?.at)>=cutoff)) {
    alert('overdue','已过预计更新日的最后一轮采集，仍缺本月商品清单，请核对国服公告和辅助目录。');
  }
  const pending=edition ? [...edition.items,...edition.rewards].filter(r=>!r.id).length : 0;
  const failed=alerts.length>0;
  if (pending) alert('pending','仍有商品或奖励未匹配到客户端编号，请核对。');
  return {...result,health:failed?'error':alerts.length?'warning':'ok',alerts,
    lastAttemptAt:state?.at||null,nextCheckAt:new Date(next).toISOString(),deadlineAt:new Date(cutoff).toISOString(),
    items:edition?.items.length||0,pending};
}
function publicStatus(dir=process.env.WB_TRADING_POST_MONTHLY_DIR,now=new Date()) { return snapshot(dir,now,false); }
function adminStatus(dir=process.env.WB_TRADING_POST_MONTHLY_DIR,now=new Date()) { return snapshot(dir,now,true); }
module.exports={publicStatus,adminStatus,saveStatus,dueAt,localDate};
