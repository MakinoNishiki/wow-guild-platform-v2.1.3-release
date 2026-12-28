'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {sourceKind}=require('./classes.cjs');
const {origin,disclosure,checkCalculations}=require('./provenance.cjs');

// Only the offline compiler needs the raw game tables. Keep version and IDs
// coupled to the icon catalogue; never combine two builds in one tooltip.
const costs=require('./costs.cjs');
function attach(root,rows,version,spec,catalogBytes){
  const file=path.join(root,'mechanics.json');
  if(!fs.existsSync(file))return;
  const bytes=fs.readFileSync(file);
  const digest=createHash('sha256').update(bytes).digest('hex');
  if(path.basename(root)==='12.1.7.71586-3ff9a9e8'&&digest!=='3ff9a9e8c7298eb9b2c5557762b3e4815bc1c3ac22453331cd29909d899314c9')
    throw Error('正式服技能公式包校验失败');
  const data=JSON.parse(bytes);
  if(data.schema!==1||(data.calculations!==undefined&&data.calculations!==1)||data.version!==version||data.catalog!==createHash('sha256').update(catalogBytes).digest('hex')||
      Object.keys(data.rows).length!==rows.length)throw Error('技能机制包与职业目录不匹配');
  const ids=new Set(rows.map(r=>Number(r.ref.id)));
  // BUG-174. Only the previously published CN package dropped the verified
  // -100% effects. Never carry its exceptions across builds or revisions.
  if(digest==='c18a99271e8da372ca9f470752f4d4af6e9dfbec0d1cf6b0275816ac685c09df'){
    data.rows[163201].facts.cooldownRemovedBy=[{id:316405,specs:[71]},{id:397708,specs:[73]}];
  }
  attachExecuteTiming(data.rows,version);
  const costsFile=path.join(root,'costs.json');
  const expense=costs.load(fs.existsSync(costsFile)?costsFile:null,version,ids);
  attachBlossomTiming(data.rows,expense,version);
  for(const row of rows){
    const item=data.rows[row.ref.id];
    if (item?.pendingReason !== undefined && (!item.partial || typeof item.pendingReason !== 'string' ||
        !item.pendingReason.trim() || item.pendingReason.length > 180 || /[<>$\x00-\x1f]/.test(item.pendingReason)))
      throw Error('待核说明无效 '+row.ref.id);
    const ranges=item?.facts?.range;
    if(ranges!==undefined&&(row.passive||!Array.isArray(ranges)||!ranges.length||ranges.length>2||
        new Set(ranges.map(r=>r.label)).size!==ranges.length||
        ranges.some(({min,max,label})=>!['施法距离','敌方距离','友方距离'].includes(label)||
          !Number.isFinite(min)||!Number.isFinite(max)||min<0||min>=max||max<=5||max>60)))
      throw Error('技能施法距离无效 '+row.ref.id);
    const used=new Set(row.sources.flatMap(s=>s.specIds));
    const linked=[...(item?.mentions||[]),...(item?.conditions||[]),...(item?.facts?.modifiers||[]).map(m=>m.id)];
    if(!item?.parts?.length)throw Error('技能机制缺少正文 '+row.ref.id);
    for(const part of item.parts){
      if(data.calculations||part.calculations)checkCalculations(part,row.ref.id);
      if(!part.specs.length||!part.text||/[<>$|{}]/.test(part.text)||part.specs.some(s=>!used.delete(s)))throw Error('专精机制不完整 '+row.ref.id);
      linked.push(...Object.values(part.links||{}));
    }
    if(used.size||linked.some(id=>!ids.has(id)||String(id)===row.ref.id))throw Error('无效的技能引用 '+row.ref.id);
    if(expense[row.ref.id])item.cost=expense[row.ref.id];
    row.mechanics=item;
    row.summary=item.parts.map(p=>(item.parts.length>1?p.specs.map(i=>spec.get(i).name).join('、')+' · ':'')+p.text).join('\n');
  }
}

function time(ms){
  if(ms>=3600000&&ms%3600000===0)return ms/3600000+' 小时';
  if(ms>=120000&&ms%60000===0)return ms/60000+' 分钟';
  return ms/1000+' 秒';
}

// The class spell is replaced for Fury. A shared name or spell-family mask
// alone must never grant Fury either of the two cooldown removals.
function attachExecuteTiming(rows,version){
  if(version!=='12.1.7.71586')return;
  const shared=rows[163201],fury=rows[5308];
  if(!fury?.facts?.replaces?.some(r=>r.spec===72&&r.id===163201))return;
  const base=shared.facts,arms=316405,prot=397708;
  const removes=(id,spec)=>base.cooldownRemovedBy?.some(r=>r.id===id&&r.specs.includes(spec))&&
    rows[id]?.parts.some(p=>p.specs.includes(spec)&&p.links?.['斩杀']===163201&&p.text.includes('不再有冷却时间'));
  if(removes(arms,71)&&removes(prot,73)&&rows[prot].facts.learnLevel===10){
    const raw=time(base.cooldownMs)+(base.haste?'，受急速影响':'');
    shared.timing={
      metric:['独立冷却','无','武器需点强化斩杀'],
      summary:'武器点出强化斩杀、防护 10 级起均无独立冷却。武器未点时基础冷却 '+raw+'。',
      rules:[
        {id:arms,spec:'武器',text:'点出后无独立冷却。未点时基础冷却 '+raw+'。'},
        {id:prot,spec:'防护',text:'10 级自动习得，无独立冷却。'}
      ],
      note:'满足怒气和目标条件时，仍需等公共冷却结束才能再次施放。'
    };
  }
  const massacre=rows[206315]?.parts.find(p=>p.specs.includes(72)&&p.links?.['斩杀']===5308);
  if(massacre?.text.includes('冷却时间缩短1.5秒')&&fury.facts.cooldownMs===6000&&fury.facts.haste){
    const reduced=time(fury.facts.cooldownMs-1500);
    fury.timing={
      summary:'狂怒基础冷却 '+time(fury.facts.cooldownMs)+'，受急速影响。点出毁灭后为 '+reduced+'（未计急速）。',
      rules:[{id:206315,spec:'狂怒',text:'点出后冷却时间缩短至 '+reduced+'（未计急速）。强化斩杀只改变怒气获取与消耗。'}]
    };
  }
}

// BUG-175. The same spell has four mutually exclusive cost/cooldown pairs.
// Validate the exact source relationships instead of inferring from spell names.
function attachBlossomTiming(rows,expense,version){
  const id=355913,base=rows[id],cost=expense[id];
  if(version!=='12.1.7.71586'||!cost)return;
  const {cooldownMs,cooldownRemovedBy=[]}=base.facts;
  const valid=(source,spec,amount)=>cooldownRemovedBy.some(r=>r.id===source&&r.specs.length===1&&r.specs[0]===spec)&&
    rows[source]?.parts.some(p=>p.specs.includes(spec)&&p.links?.['翡翠之花']===id&&
      p.text.includes('消耗'+amount+'点精华')&&/不再(?:具)?有冷却时间/.test(p.text));
  if(cooldownMs!==30000||cooldownRemovedBy.length!==2||!valid(365262,1468,2)||!valid(414969,1473,3)||
     rows[365262].facts.learnLevel!==10)throw Error('翡翠之花的专精效果与资源包不匹配');
  const cd=time(cooldownMs);
  const rules=[
    {spec:'湮灭',text:cd},
    {spec:'恩护',id:365262,condition:'10 级习得',text:'无独立冷却'},
    {spec:'增辉（未点）',text:cd},
    {spec:'增辉（春晖梦晓）',id:414969,condition:'选取',text:'无独立冷却'}
  ];
  if(cost.rows.length!==rules.length||rules.some((t,i)=>t.spec!==cost.rows[i].label))
    throw Error('翡翠之花缺少专精消耗条件');
  base.timing={
    paired:true,metric:['独立冷却',cd+' / 无','按专精和天赋'],
    summary:'湮灭和未选春晖梦晓的增辉冷却 '+cd+'。恩护 10 级起、增辉选取春晖梦晓后无独立冷却。',
    rules,
    note:'恩护的精华消耗按强化翡翠之花说明。增辉选取春晖梦晓后，法力消耗由基础法力值的 15% × 60% 推算为 9%，待实机核实。'
  };
}

function basics(m){
  const facts=m?.facts||{}, data=[];
  if(facts.charges>1)data.push(['充能上限',facts.charges+' 次']);
  if(m?.timing?.metric)data.push(m.timing.metric);
  else if(facts.cooldownMs)data.push([facts.charges>1?'每次恢复':'基础冷却',time(facts.cooldownMs),facts.haste?'受急速影响':'']);
  if(facts.durationMs)data.push(['持续时间',time(facts.durationMs)]);
  if(m?.periodic)data.push(['基础间隔',m.periodic.interval+' 秒']);
  for(const {label,min,max} of facts.range||[])data.push([label,(min?min+'–':'')+max+' 码']);
  return data;
}

function metrics(m,esc){
  const facts=basics(m);
  const cost=costs.header(m?.cost,esc);
  return facts.length||cost?'<dl class="wt-facts">'+cost+facts.map(([label,value,note])=>'<div><dt>'+label+'</dt><dd>'+esc(value)+
    (note?'<small>'+note+'</small>':'')+'</dd></div>').join('')+'</dl>':'';
}

// The existing popover works from the same link data even on a slow network.
// Only include summaries for links actually present on this page.
function render(row,pack,esc,icon,panel){
  const m=row.mechanics;
  const cardData=new Map();
  const get=id=>pack.bySpell.get(String(id));
  function ref(id,word,talent=false,specIds=[]){
    const other=get(id);
    if(!other)return esc(word);
    const href='/library/terms/spell/'+id+'/';
    const variants=other.mechanics.parts;
    const match=variants.filter(p=>p.specs.some(i=>specIds.includes(i)));
    const one=variants.length>1&&match.length===1?match[0]:null;
    const key=id+(one?'-'+one.specs.join('-'):'');
    if(!cardData.has(key)){
      const stats=other.mechanics.timing?.summary||basics(other.mechanics).map(([key,val,note])=>key+' '+val+(note?'（'+note+'）':'')).join('　');
      const summary=one?one.specs.map(i=>pack.spec.get(i).name).join('、')+' · '+one.text:other.summary;
      cardData.set(key,{href,iconId:other.iconId,name:other.name,scope:other.scope,learn:other.learn,costs:costs.summary(other.mechanics.cost),stats,partial:other.mechanics.partial,
        summary,origin:origin(other,summary)});
    }
    return '<a class="wt-related" data-wt-ref="'+key+'"'+(talent?' data-wt-talent':'')+' href="'+href+'">'+
      icon(other.iconId,talent?24:19)+esc(word)+'</a>';
  }

  const diff=m.parts.length>1;
  const differentText=new Set(m.parts.map(p=>p.text)).size>1;
  const chunks=m.parts.map(p=>Array.from(p.text));
  // Never splice HTML. Determine shared edges on original characters, then
  // decorate only whole tokens; a repeated term remains keyboard reachable.
  function edge(side){
    if(!differentText)return 0;
    let n=0;
    while(chunks[0].at(side(n))&&chunks.every(c=>c.at(side(n))===chunks[0].at(side(n))))n++;
    return n;
  }
  const start=edge(n=>n),end=Math.min(edge(n=>-n-1),Math.min(...chunks.map(c=>c.length))-start);
  function body(p){
    const links=p.links||{};
    const labels=Object.keys(links).concat(p.skip||[]).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&'));
    const re=new RegExp([...labels,'〔[^〕]+〕','\\d+(?:\\.\\d+)?(?:%|秒|分钟|小时|码|次|层|个|点|名)?','.'].join('|'),'gu');
    let result='',at=0,highlight=false;
    const a=start,b=Array.from(p.text).length-end;
    for(const [token] of p.text.matchAll(re)){
      const next=at+Array.from(token).length;
      const different=differentText&&next>a&&at<b&&a<b;
      if(different!==highlight){result+=different?'<mark>':'</mark>';highlight=different;}
      if(Object.hasOwn(links,token))result+=ref(links[token],token,false,p.specs);
      else if(token.startsWith('〔'))result+='<strong class="wt-formula">'+esc(token)+'</strong>';
      else if(/^\d/.test(token))result+='<strong class="wt-num">'+esc(token)+'</strong>';
      else result+=esc(token);
      at=next;
    }
    return result+(highlight?'</mark>':'');
  }

  const mechanics=m.parts.map((part,i)=>{
    const label=diff?'<b>'+part.specs.map(id=>icon(pack.spec.get(id).iconId,22)).join('')+
      esc(part.specs.map(id=>pack.spec.get(id).name).join('、'))+'</b>':'';
    return '<div class="wt-mechanic wt-variant-'+i+'">'+label+'<p>'+body(part)+'</p></div>';
  }).join('');
  const tick=m.periodic;
  const equation=tick?'<p class="wt-tick">每跳 '+esc(tick.stat)+' × '+esc(tick.coefficient)+'%　·　基础 '+tick.count+' 跳</p>':'';
  const weapon=m.weaponPower?'<p class="wt-tick">折算攻击强度取决于武器。双手武器取攻击强度的 98%，双持取主手与副手攻击强度之和的 2/3。</p>':'';
  const note=m.partial?'<p class="wt-incomplete">'+(m.pendingReason?'部分数值尚未核实。'+esc(m.pendingReason):m.masteryScaling?'实际数值受精通加成影响，暂不展示未经核实的系数。':'部分数值尚未核实，只展示已确认的基础机制。')+'</p>':'';
  const learning=row.learningLinks||[];
  const modifiers=(m.facts?.modifiers||[]).filter(t=>!learning.some(e=>e.id===t.id));
  const covered=new Set(modifiers.map(t=>t.id));
  const timing=m.timing;
  const cooldown=timing?panel(timing.paired?'专精、冷却与消耗':'专精与冷却',timing.rules.map((t,i)=>{
    if(t.id)covered.add(t.id);
    if(timing.paired){
      const label=t.spec==='增辉（春晖梦晓）'?'增辉':t.spec;
      const condition=t.id?esc(t.condition)+' '+ref(t.id,get(t.id).name)+' · ':'';
      return '<div class="wt-cost-line"><b>'+esc(label)+'</b><div>'+condition+esc(t.text)+' · '+
        costs.amount(m.cost.rows[i].value,esc)+'</div></div>';
    }
    return '<div class="wt-cost-line"><b>'+esc(t.spec)+'</b><div>'+ref(t.id,get(t.id).name)+' '+esc(t.text)+'</div></div>';
  }).join('')+(timing.note?'<p class="wt-incomplete">'+esc(timing.note)+'</p>':'')):'';
  const conditions=(m.conditions||[]).filter(id=>!covered.has(id));
  conditions.forEach(id=>covered.add(id));
  for(const edge of learning)covered.add(edge.id);
  const mentions=(m.mentions||[]).filter(id=>!covered.has(id));
  function learningSection(title,kinds){
    const edges=learning.filter(e=>kinds.includes(e.kind));
    if(!edges.length)return '';
    return panel(title,edges.map(({id,kind,specs})=>{
      const target=get(id);
      const specsText=specs.map(i=>pack.spec.get(i).name).join('、');
      const common=target.sources.some(s=>s.kind==='class');
      let label=target.name,reason=target.learn.source.split(' · ').slice(1).join(' · ');
      if(kind==='variant'||kind==='replaces'){
        reason=kind==='variant'?specsText+'专精下生效':specsText+'专精下被替换';
        if(label===row.name)label+='（'+(kind==='variant'?specsText:common?'通用':'ID '+id)+'）';
      }else{
        label+=' · '+(target.learn.rank||'基础技能');
      }
      const modifier=m.facts?.modifiers?.find(t=>t.id===id);
      return '<div class="wt-progression">'+ref(id,label,!!modifier,specs)+
        (target.learn.level?'<span class="wt-learn">'+esc(target.learn.level)+'</span>':'')+
        '<span>'+esc(reason)+'</span></div>'+(modifier?'<p class="wt-incomplete">'+esc(modifier.text)+'</p>':'');
    }).join(''));
  }
  const progress=learningSection('技能进阶',['base','upgrade'])+learningSection('专精替换',['variant','replaces']);
  function collection(ids){
    const counts=new Map();
    for(const id of ids){const name=get(id).name;counts.set(name,(counts.get(name)||0)+1);}
    // Keep a single link per spell, using the sources of the actual referring
    // variants. A skill can belong to different trees across specializations.
    const groups=new Map(),order=Object.keys(pack.labels);
    for(const id of new Set(ids)){
      const {name,mechanics,sources}=get(id);
      const specs=mechanics.parts.filter(p=>Object.values(p.links||{}).includes(Number(row.ref.id))).flatMap(p=>p.specs);
      const relevant=sources.filter(s=>!specs.length||s.specIds.some(i=>specs.includes(i)));
      const kinds=[...new Set(relevant.map(sourceKind))].sort((a,b)=>order.indexOf(a)-order.indexOf(b));
      const branches=[...new Set(relevant.filter(s=>s.heroId).map(s=>pack.hero.get(s.heroId).name))].sort();
      const label=kinds.map(k=>pack.labels[k]).join(' / ');
      const branch=branches.join('、'),key=label+'|'+branch;
      if(!groups.has(key))groups.set(key,{label,branch,rank:order.indexOf(kinds[0]),items:[]});
      const title=counts.get(name)>1||name===row.name?name+' · ID '+id:name;
      groups.get(key).items.push(ref(id,title,true,specs));
    }
    return [...groups.values()].sort((a,b)=>a.rank-b.rank||a.branch.localeCompare(b.branch,'zh-CN')).map(g=>
      '<div class="wt-reference-group"><h3>'+esc(g.label)+(g.branch?'<span>'+esc(g.branch)+'</span>':'')+'</h3>'+
      '<div class="wt-mentions">'+g.items.join('')+'</div></div>').join('');
  }
  const changes=modifiers.length?panel('天赋与专精修正',(modifiers.length>1?'<p class="wt-incomplete">以下各项单独计算，不叠加。</p>':'')+modifiers.map(t=>'<div class="wt-modifier">'+
      ref(t.id,get(t.id).name,true)+'<span>'+esc(t.text)+'</span></div>').join('')):'';
  const related=conditions.length?panel('关联天赋',collection(conditions)):'';
  const reverse=mentions.length?panel('提及此技能的词条',collection(mentions)):'';
  const html=panel(differentText?'专精差异':diff?'分专精查看关联技能':'技能机制',mechanics+equation+weapon+note+disclosure(row,esc,pack.spec))+cooldown+(timing?.paired?'':costs.details(row,esc,ref,panel))+progress+changes+related+reverse;
  return html+'<template data-wt-peeks>'+esc(JSON.stringify(Object.fromEntries(cardData)))+'</template>';
}
module.exports={attach,metrics,render};
