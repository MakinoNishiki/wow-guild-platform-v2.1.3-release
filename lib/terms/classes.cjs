'use strict';
const fs=require('node:fs'),path=require('node:path');
const norm=value=>String(value).normalize('NFKC').replace(/\s/g,'').toLowerCase();
const labels={class:'职业技能',spec:'专精技能',classTalent:'职业天赋',specTalent:'专精天赋',apex:'顶峰天赋',hero:'英雄天赋',set:'套装效果'};
const aliases={4:'盗贼',7:'萨满',6:'DK',12:'DH'};
const sourceKind=s=>s.kind==='trait'?(s.tree==='apex'?'apex':s.tree+'Talent'):s.kind;
const distinct=arr=>[...new Set(arr)];
function load(root, frost) {
  if(!root)return null;
  const catalogBytes=fs.readFileSync(path.join(root,'classes.json'));
  const data=JSON.parse(catalogBytes);
  const {classes,specs,heroes,version,spells}=data;
  const byId=rows=>new Map(rows.map(r=>[r.id,r]));
  const cls=byId(classes),spec=byId(specs),hero=byId(heroes),ids=byId(spells);
  if(data.locale!=='zhCN'||version!==frost.ref.version||cls.size!==13||spec.size!==40||
    hero.size!==41||ids.size!==spells.length||ids.get(49184)?.name!==frost.name)throw Error('职业资料版本或范围不符');
  const icons=new Set();
  function addIcon(id){
    if(!/^(?:hero-)?[1-9]\d*$/.test(id)||id===134400)throw Error('职业图标无效');
    icons.add(id+'.webp');
  }
  classes.forEach(c=>addIcon(c.iconId));
  specs.forEach(s=>addIcon(s.iconId));
  heroes.forEach(h=>addIcon('hero-'+h.id));
  const makeScope=s=>{
    const c=cls.get(s.classId),names=s.specIds.map(id=>spec.get(id).name);
    const all=specs.filter(x=>x.classId===s.classId).length===names.length;
    return [c.name,all?'通用':names.join('、'),s.heroId?hero.get(s.heroId).name:labels[sourceKind(s)]].join(' · ');
  };
  const rows=spells.map(r=>{
    if(!r.name||!Number.isSafeInteger(r.id)||!r.sources?.length||typeof r.passive!=='boolean')throw Error('职业资料缺少基础信息');
    addIcon(r.iconId);
    for(const s of r.sources){
      if(!cls.has(s.classId)||!labels[sourceKind(s)]||!s.specIds.length||
        !s.specIds.every(id=>spec.get(id)?.classId===s.classId)||
        (s.kind==='hero'&&(hero.get(s.heroId)?.classId!==s.classId||!s.specIds.every(id=>hero.get(s.heroId).specIds.includes(id)))))throw Error('职业资料来源不符 '+r.id);
    }
    const scope=distinct(r.sources.map(makeScope));
    const extra={sources:r.sources,iconId:r.iconId,passive:r.passive,aliases:r.aliases||[],visibleSpellId:r.visibleSpellId};
    if(r.id===49184)return Object.assign(frost,extra);
    return {...extra,name:r.name,en:r.en,scope:'国服正式服 · '+scope[0]+(scope.length>1?' 等':'')+(r.passive?' · 被动':''),
      summary:r.summary?.replace(/ (?=[^ ]+ · )/gu,'\n')||'客户端未提供可独立展示的说明，请以游戏内提示为准。',
      ref:{type:'spell',id:String(r.id),edition:'retail',branch:'live',version,revision:'cn-'+version.split('.').at(-1)+'-'+r.id+'-1'}};
  });
  require('./mechanics.cjs').attach(root,rows,version,spec,catalogBytes);
  const bySpell=new Map(rows.map(r=>[r.ref.id,r]));
  require('./learning.cjs').attachLearning(rows,{spec,bySpell,makeScope,cls},s=>labels[sourceKind(s)]);
  function selection(row,ctx){
    return row.sources.filter(s=>(!ctx.classId||String(s.classId)===ctx.classId)&&
      (!ctx.specId||s.specIds.some(i=>String(i)===ctx.specId))&&
      (!ctx.heroId||String(s.heroId||'')===ctx.heroId)&&(!ctx.kind||ctx.kind===sourceKind(s)));
  }
  function extras(row,ctx={}){
    const sources=selection(row,ctx);
    const groups=distinct(sources.map(makeScope));
    return {iconId:row.iconId,passive:row.passive,label:groups[0],extra:groups.length-1,en:row.en};
  }
  function keywords(r){
    return [r.name,r.en,...r.aliases,...r.sources.flatMap(s=>[
      makeScope(s),labels[sourceKind(s)],aliases[s.classId]||'',...s.specIds.map(id=>id===259?'刺杀':spec.get(id).name)
    ])].map(norm);
  }
  for(const r of rows)r.words=keywords(r);
  return {root,bySpell,classes,specs,heroes,version,rows,icons,selection,extras,makeScope,labels,hero,spec,cls};
}
module.exports={load,labels,norm,sourceKind};
