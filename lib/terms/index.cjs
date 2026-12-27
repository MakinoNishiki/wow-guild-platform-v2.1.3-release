'use strict';
const {origin}=require('./provenance.cjs');
// Curated public entries only. A changed article must be reviewed before it can acquire notes.
// Dates on the site use China Standard Time. The revision identifies the forum post, not a client build.
const sources = [
  {slug:'aee9d4d68852ea8535893fa415bdc278', date:'2026-12-04', label:'套装设计与测试反馈', revision:'us-2437755-1',
    original:'https://us.forums.blizzard.com/en/wow/t/feedback-midnight-season-3-tier-set-design/2437755/1'},
  {slug:'5aec14f19f4dcaf749a7d1260f311f4c', date:'2026-12-11', label:'测试服职业调整', revision:'us-2437748-9',
    original:'https://us.forums.blizzard.com/en/wow/t/midnight-eclipse-ptr-development-notes/2437748/9'}
];
const frost = {
  classId:'6', specId:'251', name:'凛风冲击', en:'Howling Blast', scope:'国服正式服 · 冰霜死亡骑士',
  summary:'对目标造成冰霜伤害，并使其感染冰霜疫病。通常也会波及目标周围的其他敌人，造成较低伤害并施加相同的疾病。',
  ref:{type:'spell',id:'49184',edition:'retail',branch:'live',version:'12.1.7.71586',revision:'cn-71586-49184-1'}
};
const effects = [
  {
    id:'midnight-s3-251-2-strength',skill:'血性大发',en:'Killing Streak',spellId:'1230153',
    classId:'6',specId:'251',spec:'冰霜死亡骑士',pieces:2,name:'血性大发的额外力量',
    summary:['血性大发每层额外提供 1.5% 力量。','血性大发每层额外提供 0.75% 力量。'],
    delta:'每层额外力量 1.5% → 0.75%',note:'下调的是套装每层追加的力量，角色的总力量不会因此减半。',
    lines:['2 件套：消耗杀戮机器会使符文武器增效的冷却时间缩短 1.0 秒。血性大发每层额外提供 1.5% 力量。',
      '第 3 赛季 2 件套：血性大发每层提供的力量改为 0.75%（原为 1.5%）。']
  },
  {
    id:'midnight-s3-251-4-echo',skill:'凛风冲击',en:'Howling Blast',spellId:frost.ref.id,
    classId:'6',specId:'251',spec:'冰霜死亡骑士',pieces:4,name:'凛风冲击的虚空回响',
    summary:['消耗白霜时，虚空会以 50% 的效果再施放一次凛风冲击。','消耗白霜时，虚空会以 30% 的效果再施放一次凛风冲击。'],
    delta:'回响效果 50% → 30%',note:'只调整消耗白霜时额外触发的回响，凛风冲击本身的基础伤害不在这条改动中。',
    lines:['4 件套：消耗白霜会获得杀戮机器，并使虚空以 50% 的效果再施放一次凛风冲击。杀戮机器最多可额外叠加 2 层。',
      '第 3 赛季 4 件套：凛风冲击的回响现在造成 30% 的效果（原为 50%）。']
  },
  {
    id:'midnight-s3-102-4-damage',skill:'虚空之火',en:'Voidfire',
    classId:'11',specId:'102',spec:'平衡德鲁伊',pieces:4,name:'虚空之火的增伤与回能',
    summary:['虚空之火的伤害提高 10%，产生 5 点星界能量。','虚空之火的伤害提高 20%，产生 6 点星界能量。'],
    delta:'伤害加成 10% → 20%，星界能量 5 → 6 点',note:'这里只对比四件套。蓝帖中的另一次虚空之火调整属于两件套。',
    lines:['4 件套：虚空之火的伤害提高 10%，并会产生 5 点星界能量，使日月之蚀的冷却时间缩短 1 秒。',
      '第 3 赛季 4 件套：现在使虚空之火的伤害提高 20%（原为 10%）。虚空之火现在产生 6 点星界能量（原为 5 点）。']
  }
];
function sourceHref(effect,index) {
  return '/blue-news/post/'+sources[index].slug+'/#wb-effect-'+effect.id;
}
function entry(row,index=1,{compact=false}={}) {
  const ref = row.ref ? {...row.ref} : {
    type:'set_effect',id:row.id,edition:'retail',branch:'ptr',version:'12.2',revision:sources[index].revision
  };
  const href = '/library/terms/'+ref.type+'/'+ref.id+'/';
  return row.ref ? {ref,name:row.name,scope:row.scope,summary:row.summary,href,...(row.iconId?{iconId:row.iconId}:{}),...(row.learn?{learn:row.learn}:{}),
       ...(!compact?{origin:origin(row),...(row.mechanics?.partial?{partial:true}:{})}:{}),
       ...(!compact&&row.mechanics?.timing?{stats:row.mechanics.timing.summary}:{}),
       ...(!compact&&row.mechanics?.cost?{costs:require('./costs.cjs').summary(row.mechanics.cost)}:{})}
    : {ref,name:row.name,scope:'12.2 PTR · 第 3 赛季 · '+row.spec+' '+row.pieces+' 件套',
       summary:row.summary[index],href:href+'?revision='+ref.revision,original:sources[index].original};
}
// Load the optional, verified client pack only once. The four original entries
// continue to work when the archive has not been installed.
const {load,norm}=require('./classes.cjs');
// The managed pack is installed before the corresponding code release.
const managed=process.env.WB_PORTAL_RESOURCE_ROOT;
const pack=managed&&require('node:path').join(managed,'terms','12.1.7.71586-a02625b3');
const root=process.env.WB_TERMS_ROOT || pack;
const classes=load(root,frost);
if(pack && root===pack && classes.rows.filter(r=>r.mechanics?.cost).length!==434)
  throw Error('正式服技能消耗包缺失或条数不符');
if(pack && root===pack && classes.rows.flatMap(r=>r.mechanics.parts)
    .reduce((n,p)=>n+(p.calculations?.[0]?.items.length||0),0)!==1078)
  throw Error('正式服技能包缺少公式推导或数量不符');
const spells=classes?.rows||[frost];
const spellMap=new Map(spells.map(row=>[row.ref.id,row]));
const catalog=[...spells,...effects];
const fields=['edition','branch','version','type','seasonId','difficultyId'];
function matches(row,context){
  const scope=row.ref||{edition:'retail',branch:'ptr',version:'12.2',type:'set_effect',seasonId:'3'};
  if(fields.some(k=>context[k]&&context[k]!==scope[k]))return false;
  if(row.sources){
    if(context.mode&&context.mode!==(row.passive?'passive':'active'))return false;
    return classes.selection(row,context).length>0;
  }
  return !context.mode && !context.heroId && (!context.kind||context.kind===(row.ref?'class':'set'))&&
    ['classId','specId'].every(k=>!context[k]||context[k]===row[k]);
}
function search(q='',context={}){
  const query=norm(q),hits=[],numeric=/^\d+$/.test(query);
  const offset=Math.min(100000,Math.max(0,parseInt(context.offset,10)||0)),limit=24;
  for(const row of catalog){
    if(!matches(row,context))continue;
    const id=row.ref?.id||row.spellId;
    const terms=row.words||[row.name,row.en,row.skill,row.scope,row.spec,row.id,row.ref?'职业技能':'套装效果'].filter(Boolean).map(norm);
    let rank=0;
    if(query){
      if(numeric){if(id!==query)continue;}
      else if(terms[0]===query||terms[1]===query)rank=0;
      else if(terms[0].startsWith(query)||terms[1]?.startsWith(query))rank=1;
      else if(terms[0].includes(query)||terms[1]?.includes(query))rank=2;
      else if(terms.some(s=>s.includes(query)))rank=3;
      else continue;
    }
    hits.push({row,rank});
  }
  hits.sort((a,b)=>a.rank-b.rank);
  const items=hits.slice(offset,offset+limit).map(({row})=>{
    const result=entry(row,1,{compact:true});
    if(row.sources&&context.browse==='1')Object.assign(result,classes.extras(row,context));
    return result;
  });
  const result={items,hasMore:offset+limit<hits.length};
  if(context.browse==='1')Object.assign(result,{total:hits.length,offset,limit});
  return result;
}
function resolveOne(ref) {
  const missing = {status:'unavailable'};
  if (!ref || typeof ref!=='object' || Array.isArray(ref)) return missing;
  const row = ref.type==='spell'?spellMap.get(ref.id):effects.find(e=>e.id===ref.id);
  if (!row) return missing;
  const index = row.ref ? 1 : sources.findIndex(s=>s.revision===ref.revision);
  if (index<0) return missing;
  const item = entry(row,index);
  if (Object.keys(ref).length!==Object.keys(item.ref).length || Object.entries(item.ref).some(([k,v])=>v!==ref[k])) return missing;
  const result = {status:'ok',entry:item};
  if (index===0) result.change={date:sources[1].date,delta:row.delta,note:row.note,href:sourceHref(row,1)};
  return result;
}
function resolve(refs) {
  return {items:refs.map(resolveOne)};
}
function notes(slug) {
  const index=sources.findIndex(x=>x.slug===slug);
  if(index<0)return [];
  return effects.map(row=>({
    line:row.lines[index],word:row.skill,anchor:'wb-effect-'+row.id,
    result:resolveOne(entry(row,index).ref)
  }));
}
module.exports={classes,spellMap,search,resolve,notes,entry,catalog,frost,effects,sources,sourceHref};
