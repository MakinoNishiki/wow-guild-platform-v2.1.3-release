(() => {
'use strict';
const count=window.GuideMetrics.count;
const scenes=['团本','大秘境','PvP'],models=['单体','AOE','ADD','双目标','转火','多阶段'];
const tags=a=>[a.cls,a.spec,...(a.tags||[a.scene])].filter(Boolean);
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const aliases={'大秘境':['大米','钥石','mplus'],'团本':['团队副本'],'AOE':['群伤','多目标'],'ADD':['增援','小怪'],'圣骑士':['骑士','奶骑'],'武器':['武器战'],'PvP':['竞技场','战场']};
function terms(a){
 const t=tags(a);
 return [a.title,a.deck,a.by,a.credit,a.lead,...(a.terms||[]),'UID'+a.uid,...t,...t.flatMap(v=>aliases[v]||[])];
}
function match(a,q){
 return fuzzy(terms(a),q);
}
function fuzzy(values,q){
 const fields=values.map(norm);
 return q.trim().replace(/uid\s*[:：#]?\s*(?=\d)/ig,'UID').split(/\s+/).every(word=>{
  const k=norm(word);
  if(!k)return true;
  return fields.some(f=>{
   if(f.includes(k))return true;
   if(k.length<2||/\d/.test(k))return false;
   // Match short non-contiguous phrases within one field, with a bounded gap.
   for(let i=f.indexOf(k[0]);i>=0;i=f.indexOf(k[0],i+1)){
    let pos=i,j=1;
    for(;j<k.length;j++){
     pos=f.indexOf(k[j],pos+1);
     if(pos<0||pos-i>k.length+4)break;
    }
    if(j===k.length)return true;
   }
   return false;
  });
 });
}
const topics=a=>[a.cls,a.cls+' · '+a.spec,...tags(a).filter(t=>scenes.includes(t))];
function rank(rows,db,all){
 const weight=new Map();
 const bump=(t,v)=>weight.set(t,(weight.get(t)||0)+v);
 for(const t of db.prefs||[])bump(t,6);
 for(const a of all){
  const n=(db.saved[a.id]?4:0)+(db.likes.includes(a.id)?2:0)+(db.history.slice(0,10).includes(a.id)?1:0);
  if(n)topics(a).forEach(t=>bump(t,n));
 }
 return rows.map(a=>{
  const matched=topics(a).filter(t=>weight.has(t)).sort((x,y)=>weight.get(y)-weight.get(x));
  const score=matched.reduce((n,t)=>n+weight.get(t),0);
  return {...a,score,why:score?'匹配兴趣 · '+matched.slice(0,3).join(' / '):'近期发布'};
 }).sort((a,b)=>b.score-a.score);
}

window.GuideInsights={count,tags,scenes,models,rank,match,norm,fuzzy};
})();
