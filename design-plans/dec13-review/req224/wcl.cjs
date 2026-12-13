'use strict';
// 仅适配运营提供的 12/13 快照，四份只读查询结果保留在仓库外。真实 WCL 没有游戏日志文件行号。
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {homedir}=require('node:os');
const {strict:assert}=require('node:assert');
const dir=join(homedir(),'Documents','WoWButler','REQ-224-复盘核对-20261213');
const load=part=>JSON.parse(readFileSync(join(dir,'wcl-'+part+'.json'),'utf8'));
const labels={damage:'受伤',heal:'治疗',cast:'施放',applydebuff:'获得光环',removedebuff:'移除光环',
  applydebuffstack:'光环叠层',death:'死亡'};
const clock=ts=>new Date(ts+8*3600000).toISOString().slice(11,19);
function latest(){
  const source=load('source'), d=load('meta'), locale=load('locale'), all=load('aura'), detail=load('events');
  assert.match(source.code,/^[A-Za-z0-9]{16}$/);
  assert.equal(d.startTime,source.startTime);
  assert.equal(locale.startTime,d.startTime);
  assert.equal(d.visibility,'public');
  assert.equal(locale.visibility,'public');
  assert.equal(new Date(d.startTime+28800000).toISOString().slice(0,10),'2026-12-13');
  assert.equal(d.fights.length,25);
  const ids=d.masterData.actors.map(a=>a.id);
  assert.equal(new Set(ids).size,20);
  const name=id=>ids.includes(id)?'队员 '+String(ids.indexOf(id)+1).padStart(2,'0'):'其他单位';
  const abilities=new Map(locale.masterData.abilities.map(a=>[a.gameID,a.name]));
  const pulls=d.fights.map(f=>{
    const p2=f.phaseTransitions.find(p=>p.id===2);
    const pull={id:f.id,clock:clock(d.startTime+f.startTime),duration:f.endTime-f.startTime,p2:!!p2,rounds:[]};
    try{
      assert.ok(f.encounterID===3492 && f.difficulty===5 && f.kill===false);
      const stream=all.filter(e=>e.fight===f.id && ids.includes(e.targetID)).sort((x,y)=>x.timestamp-y.timestamp);
      const links=stream.filter(e=>e.abilityGameID===1311611);
      if(!p2){assert.equal(links.length,0);return pull;}
      const deaths=stream.filter(e=>e.type==='death');
      const es=detail[f.id];
      assert.ok(es?.length && deaths.length);
      const context=point=>{
        const entries=es.filter(e=>Math.abs(e.timestamp-point.timestamp)<=5000 &&
          (e.type==='cast'?e.sourceID:e.targetID)===point.targetID);
        const marker=entries.findIndex(e=>e.timestamp===point.timestamp&&e.type===point.type&&e.abilityGameID===point.abilityGameID);
        assert.ok(marker>=0);
        const events=entries.map((e,i)=>({
          t:e.timestamp-f.startTime,kind:labels[e.type],from:e.type==='death'?'—':name(e.sourceID),
          to:name(e.targetID),id:e.abilityGameID,skill:e.type==='death'?'—':abilities.get(e.abilityGameID)||'未知',
          amount:e.amount??e.stack,line:i+1
        }));
        return {events,line:marker+1};
      };
      const death=deaths[0];
      const base=context(death);
      const over=es.filter(e=>e.targetID===death.targetID && e.type==='damage' && e.overkill>0 &&
        death.timestamp>=e.timestamp && death.timestamp-e.timestamp<=250);
      const hit=over.length===1?base.events.find(e=>e.t===over[0].timestamp-f.startTime &&
        e.id===over[0].abilityGameID&&e.amount===over[0].amount)?.line:undefined;
      pull.first={...base,t:death.timestamp-f.startTime,name:name(death.targetID),hit};
      if(!links.length)return pull;
      const stop=f.phaseTransitions.find(p=>p.startTime>p2.startTime)?.startTime??f.endTime;
      const applied=links.filter(e=>e.type==='applydebuff');
      const removed=links.filter(e=>e.type==='removedebuff');
      assert.ok(applied.length===6 && removed.length===6 && new Set(removed.map(e=>e.targetID)).size===6);
      assert.ok(links.every(e=>e.timestamp>=p2.startTime && e.timestamp<=stop));
      const rows=removed.map(off=>{
        const on=applied.find(e=>e.targetID===off.targetID);
        assert.ok(on && on.timestamp<=off.timestamp);
        const adjacent=deaths.find(e=>e.targetID===off.targetID && Math.abs(e.timestamp-off.timestamp)<=100);
        const evidence=context(off);
        return {name:name(off.targetID),start:on.timestamp-f.startTime,end:off.timestamp-f.startTime,
          events:evidence.events,offLine:evidence.line,near:!!adjacent,deathAt:adjacent?.timestamp-f.startTime};
      });
      const [one,two]=removed, last=removed.at(-1);
      const wave=stream.filter(e=>e.abilityGameID===1311609);
      const unique=events=>new Set(events.map(e=>e.targetID)).size;
      const cleared=unique(wave.filter(e=>e.type==='removedebuff'&&e.timestamp>=one.timestamp&&e.timestamp<two.timestamp));
      const stack5=unique(wave.filter(e=>e.type==='applydebuffstack'&&e.stack===5&&
        e.timestamp>=two.timestamp-100&&e.timestamp<=last.timestamp+1000));
      const through=last.timestamp+5000;
      const died=through<=f.endTime?deaths.filter(e=>e.timestamp>=one.timestamp&&e.timestamp<=through).length:null;
      pull.rounds.push({n:1,rows,cleared,stack5,died});
    }catch{pull.incomplete=true;delete pull.first;}
    return pull;
  });
  return {date:'12 月 13 日',key:'tonight',url:'https://cn.warcraftlogs.com/reports/'+source.code,pulls};
}
module.exports={latest};
