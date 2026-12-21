'use strict';
// Disposable examples for the loopback preview only. Seed via the public HTTP contracts.
const {randomUUID}=require('node:crypto');
const specs=require('../../js/wbRaidSpecs.js');
module.exports=async function examples(t){
 const response=await fetch(t.origin+'/api/terms/search?q='+encodeURIComponent('凛风冲击'));
 const items=response.ok?(await response.json()).items:[];
 // Select the historical reference from the same catalogue the integration server serves.
 const {effects,entry}=require('../../lib/terms/index.cjs');
 const ref=(row,key)=>({tag:'ref',ref:row.ref,key,text:row.name});
 const spell=items.find(r=>r.ref.type==='spell');
 const echo=effects.find(e=>e.spellId===spell?.ref.id);
 const fire=effects.find(e=>e.specId==='102');
 if(!spell||!echo||!fire)throw Error('Missing approved term fixtures');
 const samples=[
  [71,'转火前十秒，怎么安排下一轮爆发？','先用一次首领战的记录，找出真正能用来打小怪的时间。',['团本','转火'],
   '从小怪真正可攻击的时刻倒推',['打开战斗日志，标出小怪第一次受到伤害、你切换目标、首个高伤害技能命中这三个时间点。先算第一段耗时，再看第二段。'],
   '如果时间主要花在跑位，下一次提前站到集合点附近。如果人已就位却没有资源，就在转火前少打一次填充技能，比较两次结果。'],
  [102,'虚空之火的额外回能，怎么测？','先固定战斗环境，再对照四件套带来的伤害和星界能量。',['团本'],
   '分开记录每次命中的两个数值',['查阅',ref(entry(fire),'voidfire'),'，确认自己在看四件套。把单次伤害和本次产生的星界能量分别记下。'],
   '比较同一版本、同一目标的样本。接近能量上限时会有溢出，单看能量条的净增量可能会误判。'],
  [251,'凛风冲击与套装回响，复盘时怎么分开看？','同一行日志里看见技能名，先判断这是主动施放，还是消耗白霜触发的回响。',['团本','大秘境'],
   '先区分两种伤害',['打开',ref(spell,'howling-blast'),'看正式服的技能机制，再看测试服四件套的',ref(entry(echo,0),'echo'),'。初稿中，消耗白霜触发的额外施放按 50% 的效果计算。'],
   '如果只想知道主动技能有没有削弱，先把额外施放单列，再比较相同目标上的普通命中。把鼠标移到有标记的套装效果上，可查看后续蓝帖怎样调整了这部分数值。'],
  [65,'治疗换武器时，先看哪三项？','记下难度、武器组合和同一场战斗中的施法表现。',['团本'],
   '先把主副手算在一起',['不要拿一把单手武器直接和双手武器比较。先把主手与副手的属性相加，确认装等和升级阶段。'],
   '再按同一段高压治疗记录比较技能覆盖和法力消耗，最后决定是否值得投入纹章。']
 ];
 for(const [i,[specId,title,deck,tags,heading,body,summary]] of samples.entries()){
  const [cls,spec]=specs.byId(specId).name.split('·');
  const id=randomUUID();let revision=0;
  async function write(role,op,input={}){
   const result=await t.api(role,op,{id,revision,...input});
   if(result.status!==200)throw Error(result.data.message);
   revision=result.data.revision;
  }
  const blocks=[{tag:'p',id:'intro',children:[deck]},
   {tag:'h2',id:'what',children:[heading]},
   {tag:'p',id:'body',children:body},
   {tag:'p',id:'summary',children:[summary]},
   {tag:'blockquote',id:'note',children:['隔离测试稿，仅供体验排版和审阅流程。']}];
  await write('author','save',{doc:{cls,spec,specId,title,deck,blocks,tags,origin:'original'}});
  await write('author','submit');
  if(i!==3){await write('staff','approve',{checks:[true,true,true]});await write('staff','publish');}
 }
};
