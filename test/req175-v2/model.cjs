'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname,'../../design-plans/req175-trial');
const ctx = vm.createContext({});
for (const name of ['scenes','profiles','model']) {
  vm.runInContext(fs.readFileSync(path.join(root,'journey-v2-'+name+'.js'),'utf8'),ctx);
}
const [model,profiles,scenes] = vm.runInContext('[TravelModel,travelProfiles,travelScenes]',ctx);
const abc = 'ABCD';
const history = key => [...key].map((v,i)=>({q:i+5,c:abc.indexOf(v)}));
const ids = m => m.groups.flatMap(g=>g.candidates.map(r=>r.profile.id)).sort().join(',');
const signature = m => [m.state,ids(m),Object.values(m.counts).join()].join('|');
const counter = (table,key,n=1) => {table[key]=(table[key]||0)+n;};
const stats = {historical:{},story:{},groups:{},ask:{},preferences:{},clear:{},reachable:{},fixed:{},confusions:{}};
const cases = require('./v1-fixed.json');
const keys = fs.readFileSync(path.join(__dirname,'historical-paths.txt'),'utf8').trim().split(/\r?\n/);
assert.equal(keys.length,1024);
const pairs = {};
const sizes={story:{},combined:{}};
let tighter=0, same=0, wider=0;
const permutations = [];
for (let role=-1;role<4;role++) for (let i=0;i<81;i++) {
  let k=i; const pref=[role];
  for (let a=0;a<4;a++) {pref.push(k%3-1);k=Math.floor(k/3);}
  permutations.push(pref);
}
for (const line of keys) {
  const [key, suffixes] = line.split(' ');
  const h=history(key),m=model.analyze(h);
  const reverse=[...profiles].reverse();
  assert.equal(signature(model.analyze(h,[],reverse)),signature(m));
  assert.equal(signature(model.analyze(h,[-1,-1,-1,-1,-1])),signature(m));
  assert.equal(model.followup(h,reverse),model.followup(h));
  for (const c of [0,1,2,3]) {
    const extra=[1,2,3,4,10,11,12,13,14,15,16,17].map(q=>({q,c}));
    assert.equal(signature(model.analyze([...extra,...h])),signature(m));
  }
  if (key.slice(-2)==='CC') assert.equal(m.events.H.get(8).length,2);
  for (const suffix of suffixes) {
    const log = suffix==='-' ? h : [...h,{q:10,c:abc.indexOf(suffix)}];
    const r=model.analyze(log);
    assert.equal(signature(r),signature(m));
    counter(stats.historical,r.state);
    const heads=r.groups.filter(g=>r.leaders.includes(g.role)).flatMap(g=>g.head.map(a=>a.profile.id)).sort();
    const specTie=r.groups.some(g=>r.leaders.includes(g.role)&&g.head.length>1);
    counter(stats.groups,(r.leaders.length>1?'职责并列':'职责唯一')+'、'+(specTie?'组内并列':'组内唯一'));
    heads.forEach((a,i)=>heads.slice(i+1).forEach(b=>counter(pairs,a+' / '+b)));
  }
  counter(stats.story,m.state);
  counter(stats.ask,model.followup(h)||'skip');
  m.groups.forEach(g=>g.candidates.forEach(r=>counter(stats.reachable,r.profile.id)));
  const initialSize=m.groups.reduce((n,g)=>n+g.candidates.length,0);
  counter(sizes.story,initialSize);
  for (const pref of permutations) {
    const result=model.analyze(h,pref);
    assert.ok(result.groups.length && result.groups.every(g=>g.candidates.length));
    assert.ok(result.groups.every(g=>g.head.every(t=>g.candidates.includes(t))));
    if (pref[0]===1 && pref[2]===1 && pref[4]===0) {
      assert.equal(signature(model.analyze(h,pref,reverse)),signature(result));
      const renamed=reverse.map(p=>({...p,id:'x'+profiles.indexOf(p)}));
      const copy=model.analyze(h,pref,renamed);
      const restored=copy.groups.flatMap(g=>g.candidates.map(r=>profiles[Number(r.profile.id.slice(1))].id)).sort().join(',');
      assert.equal(restored,ids(result));assert.equal(copy.state,result.state);
    }
    if (result.state==='明确推荐') {
      const [group]=result.groups;
      assert.equal(group.candidates.length,1);
      const row=group.candidates[0];
      assert.ok(result.reliable && row.agrees.length>=2 && row.scenes.length>=2);
      counter(stats.clear,row.profile.id);
    }
    const count=result.groups.reduce((n,g)=>n+g.candidates.length,0);
    counter(sizes.combined,count);
    if (count<initialSize) tighter++; else if (count>initialSize) wider++; else same++;
    counter(stats.preferences,result.state);
  }
}
assert.equal(Object.values(stats.historical).reduce((a,b)=>a+b),3802);
assert.equal(Object.keys(stats.reachable).length,40);
assert.equal(new Set(profiles.map(p=>p.id)).size,40);
assert.equal(Object.keys(scenes).length,17);
for (const s of Object.values(scenes)) {
  assert.equal(s.choices.length,4);
  assert.doesNotMatch([s.intro,s.question,...s.choices.flatMap(row=>row.slice(0,2))].join(''),/〔|怒气|圣能|法力|冷却时间|输出循环|魔法值/);
}
stats.confusions=Object.fromEntries(Object.entries(pairs).sort((a,b)=>b[1]-a[1]).slice(0,8));
for (const [wanted,ballot] of Object.entries(cases)) {
  const key=ballot.steps.slice(4,9).map(a=>abc[a.index-1]).join('');
  const m=model.analyze(history(key));
  assert.equal(ballot.result[0].id,'paladin_holy');
  assert.ok(ids(m).split(',').includes(wanted));
  assert.equal(m.state,'多种可能');
  const synthetic=wanted==='paladin_protection' ? [0,0,-1,1,-1] : [2,-1,1,-1,-1];
  const explored=model.analyze(history(key),synthetic);
  assert.ok(ids(explored).split(',').includes(wanted));
  stats.fixed[wanted]={key,state:m.state,roles:m.counts,candidates:ids(m),synthetic,explored:ids(explored),exploredState:explored.state};
}
// Test all control-flow choices (including re-entry) at each branch-bearing node.
const routes=new Set();
for (const combat of ['AAAAA','ADBBB','ADABB']) for (let ditch=0;ditch<4;ditch++) for (let door=0;door<4;door++) {
  const h=[],visited=[];
  for (let q=model.next(h);q;q=model.next(h)) {
    assert.ok(!visited.includes(q));
    visited.push(q);
    h.push({q,c:q===3?ditch:q===12?door:q>=5&&q<=9?abc.indexOf(combat[q-5]):0});
  }
  const chapel=[0,3].includes(door)?13:ditch===1?15:14;
  assert.equal(visited.at(-2),chapel);
  assert.equal(visited.at(-1),chapel===13?17:16);
  routes.add(visited.join('-'));
}
stats.routes=[...routes];
stats.sizes={...sizes,tighter,same,wider};
console.log(JSON.stringify(stats,null,2));
