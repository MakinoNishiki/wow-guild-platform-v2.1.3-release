'use strict';
// 本机只读适配。HTML 当作数据读取，不执行其中的脚本。真实队员名只在适配过程中用于校验。
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { homedir } = require('node:os');
const dir = path.join(homedir(), 'Documents', 'ChatGPT', '正式服');
const read = file => fs.readFileSync(path.join(dir,file), 'utf8');
const check = value => { if (!value) throw Error('档案校验未通过'); };
const time = s => {
  check(/^\d+:\d\d\.\d{3}$/.test(s));
  const [m,sec] = s.split(':');
  return Number(m)*60000 + Math.round(Number(sec)*1000);
};
const alias = n => '队员 '+String(n).padStart(2,'0');
function source(html) {
  const url = html.match(/https:\/\/(?:www|cn)\.warcraftlogs\.com\/reports\/[A-Za-z0-9]{16}\b/)?.[0];
  check(url);
  return url;
}

function november(){
  const html=read('WCL灭团机制复盘-交互稿.html');
  const detail=read('11月28日_P2断链明细.html');
  const records=JSON.parse(html.match(/const sample=(\[.*?\]);/)[1]);
  const p2=JSON.parse(html.match(/const p2=(\[.*?\]);/)[1]);
  const labels=new Map();
  const original=[...detail.matchAll(/<tr><td>(.*?)<\/td><\/tr>/g)].map(m=>m[1].split('</td><td>'));
  check(original.length === records.flatMap(r=>r.rows).length);
  const pulls=Array.from({length:33},(_,i)=>({id:i+1,p2:p2.includes(i+1),rounds:[]}));
  for(const {f,n,rows} of records){
    const pull=pulls[f-1];
    check(pull.p2 && n===pull.rounds.length+1);
    const linked=rows.map(row=>{
      const [name,side,start,end,,,pair,flag]=row;
      const [onLine,offLine]=pair.split(' / ').map(Number);
      check(original.some(r=>r.every((v,i)=>row[i]===v)) && onLine<offLine);
      check(['同刻死亡','—'].includes(flag) && time(start)<=time(end));
      if(!labels.has(name))labels.set(name,alias(labels.size+1));
      return {name:labels.get(name),side,start:time(start),end:time(end),onLine,offLine,near:flag==='同刻死亡'};
    });
    check(new Set(linked.map(x=>x.name)).size===linked.length);
    pull.rounds.push({n,rows:linked});
  }
  return {date:'11 月 28 日',key:'nov',url:source(html),pulls};
}

const kinds = {
  SPELL_DAMAGE:'受伤', SWING_DAMAGE:'受伤', SPELL_PERIODIC_DAMAGE:'持续伤害',
  SPELL_HEAL:'治疗', SPELL_PERIODIC_HEAL:'持续治疗', SPELL_CAST_SUCCESS:'施放',
  SPELL_CAST_START:'开始施放', SPELL_AURA_APPLIED:'获得光环', SPELL_AURA_REMOVED:'移除光环',
  UNIT_DIED:'死亡', SPELL_INSTAKILL:'致死'
};
function decodePull(d,f,actor){
  const p2=f.stages.find(x=>x[1]==='P2');
  const pull={id:f.id,clock:f.clock,p2:!!p2,rounds:[]};
  if (!p2) return pull;
  const stream=JSON.parse(gunzipSync(Buffer.from(f.events,'base64')).toString('utf8'));
  check(stream.length===f.cnt && new Set(stream.map(e=>e[5])).size===f.cnt);
  const rowsByLine=new Map(stream.map(e=>[e[5],e]));
  const deaths=stream.filter(e=>d.types[e[1]]==='UNIT_DIED' && d.players.includes(e[3]));
  check(deaths.length===f.deaths.length);
  for(const [t,target,,line] of f.deaths){
    const e=rowsByLine.get(line);
    check(e && e[0]===t && d.actors[e[3]]===target && d.types[e[1]]==='UNIT_DIED');
  }
  // 仅返回与所选人有关的前后 5 秒。施法查来源，承伤、受治疗、光环和死亡查目标。
  function context(who,at) {
    const events=[];
    for(const [t,k,a,b,s,line,amount] of stream){
      if(Math.abs(t-at)>5000)continue;
      const tag=d.types[k];
      if(!kinds[tag] || (tag.startsWith('SPELL_CAST') ? a : b)!==who)continue;
      const [id,skill]=d.spells[s];
      events.push({t,line,kind:kinds[tag],from:actor(a),to:actor(b),
        skill:tag==='UNIT_DIED'?'':skill,id:tag==='UNIT_DIED'?'':id,amount});
    }
    return events.sort((a,b)=>a.t-b.t||a.line-b.line);
  }
  if (deaths.length){
    const [t,,,who,,line]=deaths.reduce((x,y)=>x[0]<=y[0]?x:y);
    const lethal=f.deaths.find(d=>d[3]===line)[4];
    const events=context(who,t);
    const hit=lethal && events.find(e=>e.line===lethal[5] && e.t===lethal[0] &&
      e.t<=t && t-e.t<=250 && lethal[4]>=0);
    pull.first={t,line,name:actor(who),events,hit:hit?.line};
  }
  const links=stream.filter(e=>String(d.spells[e[4]][0])==='1311611' &&
    ['SPELL_AURA_APPLIED','SPELL_AURA_REMOVED'].includes(d.types[e[1]]));
  const checks=f.mechanics.filter(e=>e[6]==='1311611');
  check(checks.length===links.length);
  for(const [t,target,,kind,,line] of checks){
    const e=rowsByLine.get(line);
    check(e && e[0]===t && d.actors[e[3]]===target && d.types[e[1]]===kind &&
      String(d.spells[e[4]][0])==='1311611');
  }
  if(!links.length)return pull;
  // 12/04 档案只核实了每把一轮、两批共六人。遇到其他结构拒绝拼接，保留其他场次。
  const starts=links.filter(e=>d.types[e[1]]==='SPELL_AURA_APPLIED');
  const lastStage=f.stages.find(x=>x[0]>p2[0])?.[0]??Infinity;
  check(links.length===12 && starts.length===6 && new Set(starts.map(e=>e[3])).size===6);
  check(links.every(e=>e[0]>=p2[0] && e[0]<lastStage) &&
    Math.max(...starts.map(e=>e[0]))-Math.min(...starts.map(e=>e[0]))<=6000);
  const rows=starts.map(([start,,,who,,onLine])=>{
    const matches=links.filter(e=>e[3]===who && d.types[e[1]]==='SPELL_AURA_REMOVED');
    check(d.players.includes(who) && matches.length===1 && matches[0][0]>=start);
    const [end,,,,,offLine]=matches[0];
    const death=deaths.find(e=>e[3]===who && Math.abs(e[0]-end)<=100);
    return {name:actor(who),start,end,onLine,offLine,near:!!death,deathLine:death?.[5],
      events:context(who,end)};
  });
  pull.rounds.push({n:1,rows});
  return pull;
}

function december(){
  const html=read('12月4日_乌拉特克_全阶段复盘.html');
  const d=JSON.parse(html.split('id="payload">')[1].split('</script>')[0]);
  check(d.fights.length===26 && d.players.length===20);
  const actor=n=>d.players.includes(n) ? alias(d.players.indexOf(n)+1) : n===0?'乌拉特克':n===7?'未知':'其他单位';
  const pulls=d.fights.map(f=>{
    try{return decodePull(d,f,actor);}
    catch{return {id:f.id,clock:f.clock,p2:true,incomplete:true,rounds:[]};}
  });
  return {date:'12 月 4 日',key:'dec',url:source(html),pulls};
}
module.exports={nov:november,dec:december};
