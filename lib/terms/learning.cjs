'use strict';

// One presentation for the detail page, local references and resolved guide
// citations. The saved spell reference stays independent of the current level.
function attachLearning(rows, {spec, bySpell, makeScope, cls}, kindOf) {
  const get=id=>bySpell.get(String(id));
  const names=ids=>ids.map(i=>spec.get(i).name).join('、');
  const native = s=>s.kind==='spec'||s.kind==='class';
  function connect(row,other,kind,ids){
    if(!other||other===row||!ids.length||ids.some(i=>!other.sources.some(s=>s.specIds.includes(i))))
      throw Error('技能习得关联无效 '+row.ref.id);
    const edges=row.learningLinks??=[];
    let edge=edges.find(x=>x.id===Number(other.ref.id)&&x.kind===kind);
    if(!edge){
      edge={kind,id:Number(other.ref.id),specs:[]};
      edges.push(edge);
    }
    if(ids.some(i=>edge.specs.includes(i)))throw Error('重复的习得关联 '+row.ref.id);
    edge.specs.push(...ids);
  }
  for(const row of rows){
    const f=row.mechanics?.facts||{};
    const active=row.sources.filter(native);
    const {learnLevel,skillRank,rankOf}=f;
    if(learnLevel!==undefined&&(!active.length||!Number.isInteger(learnLevel)||learnLevel>90||
       learnLevel<(active.some(s=>s.kind==='class')?1:10)))throw Error('习得等级无效 '+row.ref.id);
    if(skillRank!==undefined&&(!active.length||!Number.isInteger(skillRank)||skillRank<2||skillRank>9))
      throw Error('技能等级无效 '+row.ref.id);
    if(rankOf!==undefined){
      const base=get(rankOf);
      if(!skillRank||base?.name!==row.name||base.mechanics?.facts?.skillRank)
        throw Error('技能进阶无效 '+row.ref.id);
      const ids=[...new Set(active.flatMap(s=>s.specIds))].filter(i=>base.sources.some(s=>s.specIds.includes(i)));
      connect(row,base,'base',ids);
      connect(base,row,'upgrade',ids);
    }
    for(const edge of f.replaces||[]){
      if(!active.some(s=>s.kind==='spec'&&s.specIds.includes(edge.spec)))
        throw Error('专精替换无效 '+row.ref.id);
      const base=get(edge.id);
      connect(row,base,'replaces',[edge.spec]);
      connect(base,row,'variant',[edge.spec]);
    }
    const sourceLabels=[...new Set(row.sources.map(s=>makeScope(s)+(s.heroId?'英雄天赋':'')))];
    const jobs=new Set(row.sources.map(s=>s.classId));
    const ids=[...new Set(row.sources.flatMap(s=>s.specIds))];
    const mixed=new Set(row.sources.map(kindOf)).size>1;
    const source=sourceLabels.length===1||mixed?sourceLabels.join(' / '):[
      jobs.size===1?cls.get(row.sources[0].classId).name:jobs.size+' 个职业',
      ids.length>4?ids.length+' 个专精':names(ids),kindOf(row.sources[0])
    ].join(' · ');
    row.learn={source,kind:row.passive?'被动':'主动'};
    if(learnLevel)row.learn.level=learnLevel+' 级习得';
    if(skillRank)row.learn.rank='技能等级 '+skillRank;
  }
  // Do not recursively embed another entry or an unbounded chain of popovers.
  for(const row of rows){
    const notes=[];
    for(const edge of row.learningLinks||[]){
      const target=get(edge.id),specialty=names(edge.specs);
      if(edge.kind==='variant')notes.push(specialty+'专精改用'+(target.name===row.name?'专属版本':target.name));
      if(edge.kind==='replaces')notes.push(specialty+'专精下替换'+
        (target.name!==row.name?target.name:target.sources.some(s=>s.kind==='class')?'通用版':'同名技能'));
    }
    if(notes.length)row.learn.note=notes.join('，');
  }
}
module.exports={attachLearning};
