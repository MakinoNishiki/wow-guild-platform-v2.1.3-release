'use strict';
const RULE_VERSION='facts2',ALGORITHM_VERSION='4';
// 只保留死亡前五秒按技能汇总的次数，不保存逐条事件。
function deathFacts(row,names){
  const label=skill=>skill?.name||names.get(skill?.guid)||(skill?.guid?'#'+skill.guid:null);
  const groups=new Map();
  for(const e of Array.isArray(row.events)?row.events:[]){
    if(e?.type!=='damage'||e.targetID!==row.id||!Number.isFinite(e.timestamp))continue;
    const delta=row.timestamp-e.timestamp;
    if(delta<0||delta>5000)continue;
    const name=label(e.ability);
    if(!name)continue;
    const key=e.ability?.guid||name;
    const group=groups.get(key)||{name,hits:0};
    group.hits++;groups.set(key,group);
  }
  return {killingBlow:label(row.killingBlow),priorHits:[...groups.values()]};
}
function analyzer(fight,stopMs=Infinity){
  const roster=new Set(fight.friendlyPlayers), deaths=[], findings=[], windows=new Map();
  let partial=false,count=0,last=-1;
  function hit(actor,spell,time){
    if(!spell)return;
    const key=actor+'/'+spell;
    const list=windows.get(key)||[];
    while(list.length&&time-list[0]>4000)list.shift();
    list.push(time);windows.set(key,list);
    if(list.length<3)return;
    const prev=findings.findLast(f=>f.actor===actor&&f.spell===spell);
    if(prev&&prev.end>=list[0]){prev.end=time;prev.hits++;return}
    findings.push({actor,spell,start:list[0],end:time,hits:list.length,repeat:true,avoidability:'unknown',assignBlame:false});
  }
  function consume(e){
    count++;
    const time=e.timestamp-fight.startTime,actor=e.targetID;
    if(!Number.isFinite(e.timestamp)||time<last||time<0||e.timestamp>fight.endTime||
       (e.fight!=null&&e.fight!==fight.id)){partial=true;return}
    last=time;
    if(!roster.has(actor))return;
    if(e.type==='damage')hit(actor,e.abilityGameID,time);
    if(e.type==='death')deaths.push({actor,time,excluded:time>=stopMs});
  }
  // Deaths 表用 id 定位玩家，按行保留战复后的再次死亡。
  function loadDeaths(rows,names=new Map()){
    if(!Array.isArray(rows)||rows.length>=200)return false;
    for(const row of rows){
      if(row?.fight!==fight.id||!Number.isFinite(row.timestamp))return false;
      if(!roster.has(row.id))continue;
      const time=row.timestamp-fight.startTime;
      if(time<0||row.timestamp>fight.endTime)return false;
      deaths.push({actor:row.id,time,excluded:time>=stopMs,...deathFacts(row,names)});
    }
    deaths.sort((a,b)=>a.time-b.time);
    return !rows.length||deaths.length>0;
  }
  function finish(){
    const effective=deaths.filter(d=>!d.excluded);
    return {partial,count,deaths,findings,firstMs:effective[0]?.time??null,
      effectiveDeaths:effective.length,excluded:deaths.length-effective.length};
  }
  return {consume,loadDeaths,finish};
}
module.exports={analyzer,RULE_VERSION,ALGORITHM_VERSION};
