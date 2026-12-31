// One server-side tick. Never run the client scan on a production host.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {checkedFile} = require('../lib/trading-post/release.cjs');
const {saveMonth,readMonthly,date,directory,atomic,editionUrl} = require('../lib/trading-post/monthly.cjs');
const {news,discover,fromDirectory,fromArticle,directoryRows} = require('../lib/trading-post/monthly-source.cjs');
const {saveStatus,dueAt,localDate} = require('../lib/trading-post/monthly-status.cjs');

async function get(url) {
  const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if (response.status===404 && url.startsWith('https://db.damijing.com/trading/')) return '';
  assert(response.ok,'月单读取失败 HTTP '+response.status);
  let size=0;
  const parts=[];
  for await (const part of response.body) {
    size+=part.length;
    assert(size<=4*1024*1024,'响应过大');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}
function windowMonths(today) {
  assert(date(today),'日期错误');
  const [y,m]=today.split('-').map(Number);
  return [today.slice(0,7),new Date(Date.UTC(y,m,1)).toISOString().slice(0,7)];
}
function history() {
  const dir = path.join(__dirname,'../design-plans/req231-trading-post/data');
  return fs.readdirSync(dir).filter(f=>/^(?:archive-20\d\d|20\d\d-\d\d)\.json$/.test(f)).flatMap(f=>require(path.join(dir,f)));
}
async function collect({dir,privateDir=dir,today,write=false,article,fetchText=get,client,baseline=history(),now}) {
  const target = windowMonths(today);
  // Explicit clock is for isolated replay. A date-only replay defaults to noon in Beijing.
  const runAt=now ?? (today===localDate(new Date()) ? null : new Date(today+'T12:00:00+08:00'));
  const clock=()=>runAt===null?new Date():new Date(runAt);
  if (article) assert(!write && /^\d{8,10}$/.test(article),'手动指定公告仅供试跑');
  const issues=new Map(target.map(month=>[month,new Set()]));
  const problems = [];
  function problem(month,code,message) {
    problems.push(message);
    for (const key of month?[month]:target) issues.get(key).add(code);
  }
  let existing;
  try { existing=readMonthly(dir); }
  catch(e) {
    problem(null,'storage','读取月单 '+e.message);
    if (write) saveStatus({dir,client,target,issues,now:clock()});
    return {summary:[],problems};
  }
  const locked = new Set(baseline.map(m=>m.month));
  const links = new Map();
  if (article) {
    links.set(target[0],news+article+'/index.html');
  } else {
    for (const page of [news,news+'index_2.html']) {
      try {
        for (const [month,source] of discover(await fetchText(page))) {
          if (!target.includes(month)) continue;
          if (!links.has(month)) links.set(month,source);
          else if (links.get(month)!==source) {
            links.set(month,null);
            throw Error('同一期有多份公告 '+month);
          }
        }
      } catch(e) { problem(null,'index','国服索引 '+e.message); }
    }
  }
  const summary=[];
  for (const month of article?[target[0]]:target) {
    if (write && locked.has(month)) { summary.push({month,state:'archived'}); continue; }
    if (links.get(month)===null) continue;
    let step='directory';
    try {
      const previous = existing.find(m=>m.month===month);
      const source = links.get(month) || (previous && !previous.provisional && previous.source);
      let records;
      try {
        const page = await fetchText(editionUrl(month));
        records = page ? directoryRows(page,month) : null;
      } catch(e) {
        if (!source) throw e;
        problem(month,'directory',month+' 辅助目录 '+e.message);
      }
      if (!source && !records) {
        summary.push({month,state:'waiting'});
        if (month===target[0] && !previous && !locked.has(month) && +clock()>=dueAt(month+'-02')) {
          problems.push(month+' 尚未发现月单，需核查');
        }
        continue;
      }
      step='article';
      const body=source ? await fetchText(source) : '';
      step='verify';
      const data = source ? fromArticle(source,body,client,records||[]) :
        fromDirectory(month,today,records,client);
      assert(data.month===month && data.published<=today,'公告年月与目标不符');
      const seen = new Set([...baseline,...existing].filter(d=>d.month<month).flatMap(d=>d.items.map(i=>i.id).filter(Boolean)));
      for (const row of data.items) if (!row.status && seen.has(row.id)) row.status='返场';
      step='save';
      const state = write ? saveMonth(dir,data,privateDir) : 'dry-run';
      summary.push({month,state,source:data.source,provisional:data.provisional,rewards:data.rewards.map(i=>i.id||i.name),
        items:data.items.length,pending:data.items.filter(i=>!i.id).length});
    } catch(e) { problem(month,step,month+' '+e.message); }
  }
  if (write) {
    const status=saveStatus({dir,client,target,issues,now:clock()});
    for (const row of status.months) if (row.issues.includes('client')) problems.push(row.month+' 客户端奖励异常，需核查');
  }
  return {summary,problems};
}

async function main(args) {
  const dir=directory(process.env.WB_TRADING_POST_MONTHLY_DIR);
  const privateDir=directory(process.env.WB_TRADING_POST_PRIVATE_DIR || dir);
  if (args.includes('--client')) {
    assert(args.length===1,'--client 仅在安装客户端的电脑单独运行');
    const dict=await require('./trading-post-monthly-client.cjs').clientDictionary();
    atomic(privateDir,'client.json',Buffer.from(JSON.stringify(dict)),0o600);
    console.log('国服客户端',dict.build,dict.items.length,'个物品编号',Object.keys(dict.rewards).length,'期奖励');
    return;
  }
  const {values} = require('node:util').parseArgs({args,options:{write:{type:'boolean'},article:{type:'string'},date:{type:'string'}}});
  assert(!(values.write && (values.date || values.article)),'回放不允许写入');
  const today=values.date || new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  let client;
  try {
    client=JSON.parse(fs.readFileSync(checkedFile(privateDir,'client.json')));
    assert(Array.isArray(client.items) && client.items.length && client.rewards && client.aliases,'缺少客户端字典');
  } catch(e) {
    if (values.write) {
      const target=windowMonths(today);
      saveStatus({dir,target,issues:new Map(target.map(month=>[month,['client']])),now:new Date()});
    }
    throw e;
  }
  const result=await collect({dir,privateDir,today,client,write:values.write,article:values.article});
  console.log(JSON.stringify({today,build:client.build,...result}));
  if (result.problems.length) process.exitCode=1;
}
module.exports={collect,windowMonths};
if(require.main===module) main(process.argv.slice(2)).catch(e=>{console.error('商栈月更失败',e.message);process.exitCode=1});
