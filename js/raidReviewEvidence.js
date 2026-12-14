// REQ-224. Fight-relative milliseconds. Group first, then filter the evidence.
const RaidReviewEvidence = (() => {
  'use strict';
  const phaseAt = (f,t) => String(f.phases.findLast(p=>p.t<=t)?.id ?? '?');
  const reached = (f,phase,until) => !phase || (phase==='?' ? phaseAt(f,0)==='?' :
    f.phases.some(p=>String(p.id)===phase && p.t<=until));
  const present = (f,id) => !id || (f.participants ? f.participants.includes(id) :
    !!f.roles?.[id] || [...f.events,...f.deaths].some(e=>e.id===id) || f.chains.some(c=>c.group.some(e=>e.id===id)));
  // The service orders deaths by time. Preserve all people at the first timestamp.
  const firstDeaths = f => f.deaths.filter(d=>d.t===f.deaths[0].t);

  // P1 pickup waves observed on two nights, before and after 1:00. Never
  // promote a lone second wave to first or apply this assignment in later phases.
  function eggs(f,until,plan) {
    if (!f.special) return [];
    const waves = [[],[]];
    for (const e of f.events) {
      if (e.skill===1307612 && e.type==='applydebuff' && phaseAt(f,e.t)==='1')
        waves[e.t<60000 ? 0 : 1].push(e);
    }
    const ambiguous = waves[0].length && waves[1].length && waves[1][0].t-waves[0].at(-1).t<=30000;
    const result = [];
    for (const [i,wave] of waves.entries()) {
      const picks = wave.filter(e=>e.t<=until);
      if (!picks.length) continue;
      const ids = new Set(picks.map(e=>e.id));
      const reason = picks.length!==wave.length ? '跨统计截止' :
        ambiguous || picks.at(-1).t-picks[0].t>30000 ? '轮次不确定' :
        ids.size!==picks.length ? '有重复拿蛋记录' :
        ids.size!==8 ? '记录到 '+ids.size+' 人，需八人' :
        '';
      const complete = !reason;
      const expected = typeof plan==='function' ? plan(i+1) : plan;
      const available = expected?.size===8 && f.participants && [...expected].every(id=>present(f,id));
      const checked = !!(complete && available);
      result.push({number:i+1,picks,ids,expected,complete,checked,
        reason:reason || (expected && !available ? '参战名单不全或分工成员未参战' : ''),
        absent:checked ? [...expected].filter(id=>!ids.has(id)) : [],
        outside:checked ? [...ids].filter(id=>!expected.has(id)) : []});
    }
    return result;
  }

  // Index every mythic attempt, even an early wipe with no egg records.
  // The two indices never depend on member filters or on observed pickups.
  function slot(mode,index,number) {
    return mode==='wave' ? number-1 : mode==='alternate' ? index%2 : 0;
  }
  function teamIndex(plan,index,number) {
    const i = slot(plan.mode,index,number);
    return plan.mode==='alternate' && plan.swaps.has(index) ? 1-i : i;
  }
  function assignment(plan,index,number) {
    return plan?.teams[teamIndex(plan,index,number)];
  }
  function commonGroup(records) {
    const combinations = new Map();
    for (const w of records) {
      if (!combinations.has(w.key)) combinations.set(w.key,{key:w.key,ids:w.ids,n:0,pulls:new Set()});
      const group = combinations.get(w.key);
      group.n++;
      group.pulls.add(w.index);
    }
    return [...combinations.values()].find(g=>g.n*3>=records.length*2 && g.pulls.size>=2);
  }
  function roster(fights,until) {
    const counts = new Map(), records = [];
    const attempts = fights.filter(f=>f.special);
    attempts.forEach((f,index)=>{
      for (const w of eggs(f,until(f),null)) {
        if (!w.complete) continue;
        // Sorting identifies a set, never ranks individual players.
        records.push({...w,index,key:[...w.ids].sort((a,b)=>a-b).join(',')});
        for (const id of w.ids) counts.set(id,(counts.get(id)||0)+1);
      }
    });
    const total = records.length;
    let fixed = commonGroup(records);
    const candidates = [];
    for (const mode of ['wave','alternate']) {
      const pick = w=>slot(mode,w.index,w.number);
      const buckets = [0,1].map(i=>records.filter(w=>pick(w)===i));
      // A well-sampled slot must not drown out a different, sparse slot.
      if (fixed && buckets.some(list=>list.length &&
          list.filter(w=>w.key===fixed.key).length*2<list.length)) fixed = null;
      const pair = buckets.map(commonGroup);
      if (!pair[0] || !pair[1] || pair[0].key===pair[1].key) continue;
      // A missing wave must not make "different rounds" indistinguishable
      // from "different pulls". Require repeated directly observed pairs.
      const matches = records.filter(w=>w.key===pair[pick(w)].key);
      const paired = new Set();
      for (const w of matches) {
        if (mode==='wave' && w.number===1 && matches.some(v=>v.index===w.index && v.number===2))
          paired.add(w.index);
        if (mode==='alternate' && w.index%2===0 && matches.some(v=>v.index===w.index+1 && v.number===w.number))
          paired.add(w.index);
      }
      candidates.push({mode,pair,verified:paired.size>=2});
    }
    const choice = candidates.length===1 && candidates[0].verified ? candidates[0] : null;
    const mode = choice?.mode || (!candidates.length && fixed ? 'fixed' : null);
    const groups = choice?.pair || (mode==='fixed' ? [fixed] : []);
    const teams = groups.map(g=>new Set(g.ids));
    const coverage = groups.reduce((sum,g)=>sum+g.n,0);
    const others = new Map();
    if (mode) for (const w of records) {
      const team = teams[slot(mode,w.index,w.number)];
      for (const id of w.ids) if (!team.has(id)) others.set(id,(others.get(id)||0)+1);
    }
    return {attempts,counts,total,mode,teams,coverage,others};
  }

  // Classify timing, not intent. Start from the six-person comparison so
  // simultaneous first removals remain valid evidence for a grouped drop.
  function chainPattern(fights,until) {
    const counts = {split:0,all:0,total:0};
    const support = {split:new Set(),all:new Set()};
    for (const f of fights) {
      if (!f.special) continue;
      for (const c of chains(f,until(f),'2',0,true)) {
        if (c.reason) continue;
        counts.total++;
        const gap = c.entries[1].end-c.entries[0].end;
        const rest = c.span-gap;
        const mode = c.span<=2000 ? 'all' : gap>=5000 && rest<=3000 && gap>=rest*2 ? 'split' : null;
        if (mode) { counts[mode]++; support[mode].add(f.id); }
      }
    }
    const mode = ['split','all'].find(k=>support[k].size>=3 && counts[k]*4>=counts.total*3);
    return {...counts,mode:mode || null};
  }

  function chains(f,until,phase,member,together=false) {
    return f.chains.flatMap(({group,spread},i)=>{
      if (!group.length) return [];
      const t = Math.min(...group.map(e=>e.t));
      const stage = phaseAt(f,t);
      if (t>until || (phase && stage!==phase)) return [];
      const visible = group.filter(e=>e.t<=until);
      if (member && !visible.some(e=>e.id===member)) return [];
      const entries = visible.map(e=>{
        const late = e.end!=null && e.end>until;
        const died = !late && e.end!=null && f.deaths.some(d=>d.id===e.id && Math.abs(d.t-e.end)<=100);
        return {...e,end:late ? null : e.end,late,died};
      }).sort((a,b)=>(a.end??Infinity)-(b.end??Infinity));
      const lost = entries.filter(e=>e.died).length;
      const reason = stage!=='2' ? '非已确认的 P2 记录' :
        entries.length!==group.length || entries.some(e=>e.late) ? '跨统计截止' :
        entries.length!==6 || new Set(entries.map(e=>e.id)).size!==6 ? '未确认六名不同成员' :
        entries.some(e=>e.end==null || e.end<e.t) ? '移除记录不全' :
        f.phases.some(p=>p.t>t && p.t<=entries.at(-1).end && String(p.id)!==stage) ? '跨阶段移除' :
        lost ? lost+' 人移除时伴随阵亡' : spread==null ? '移除无法核实' :
        !together && entries[0].end===entries[1].end ? '多人同时最早移除' : '';
      return [{number:i+1,stage,t,entries,reason,
        span:reason ? null : entries[5].end-entries[together?0:1].end,
        ahead:reason || together ? null : entries[1].end-entries[0].end}];
    });
  }
  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a,b)=>a-b);
    const mid = Math.floor(sorted.length/2);
    return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
  }
  return {phaseAt,reached,present,firstDeaths,eggs,roster,teamIndex,assignment,chainPattern,chains,median};
})();
if (typeof module!=='undefined') module.exports = RaidReviewEvidence;
