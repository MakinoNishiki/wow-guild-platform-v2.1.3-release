'use strict';
// Load the independently verified, versioned client snapshot. Missing costs are not zero.
const fs=require('node:fs'),{createHash}=require('node:crypto');
function load(file,version,ids) {
  if(!file)return {};
  const data=fs.readFileSync(file);
  if(version!=='12.1.7.71586'||createHash('sha256').update(data).digest('hex')!=='8525f33a0fb4e43c0bcf9e768f34433df91ee5c1eb84b3e1ec10679270f9706b')throw Error('消耗包版本或校验不符');
  const costs=JSON.parse(data);
  for(const id of Object.keys(costs))if(!ids.has(Number(id)))throw Error('未知技能 '+id);
  return costs;
}
// Use client power tokens, with the site's colors and icons.
const types=[
  ['真气','CHI','M12 2A10 10 0 1 0 12 22A10 10 0 0 0 12 2M12 6A6 6 0 1 1 6 12L11 14L9 9L14 11Z'],
  ['怒气','RAGE','M11 2C15 4 18 8 16 12L20 9Q24 20 13 22Q16 18 11 13Q7 18 10 22Q-1 19 5 7L8 11Q12 8 11 2Z'],
  ['恶魔之怒','FURY','M2 3L10 8L12 16L14 8L22 3L19 13L12 22L5 13Z'],
  ['基础法力值','MANA','M12 1Q21 12 20 16A8 8 0 0 1 4 16Q3 12 12 1M7 15Q6 20 13 20Q9 18 7 15'],
  ['法力值','MANA','M12 1Q21 12 20 16A8 8 0 0 1 4 16Q3 12 12 1Z'],
  ['符文能量','RUNIC_POWER','M12 1L21 9L12 23L3 9ZM12 6L8 10L12 17L16 10Z'],
  ['符文','RUNES','M5 2L19 8L11 12L19 17L5 22L5 18L12 16L5 12L12 8L5 6Z'],
  ['神圣能量','HOLY_POWER','M12 0L15 8L23 12L15 15L12 24L9 15L1 12L9 8Z'],
  ['星界能量','LUNAR_POWER','M18 2A10 10 0 1 0 22 16A9 9 0 0 1 18 2M17 4L19 8L23 10L19 11L17 15L16 11L12 10L16 8Z'],
  ['能量','ENERGY','M13 2H21L14 10H20L5 23L10 13H4Z'],
  ['集中值','FOCUS','M1 12L12 1L23 12L12 23ZM5 12L12 19L19 12L12 5ZM9 12L12 9L15 12L12 15Z'],
  ['灵魂碎片','SOUL_SHARDS','M6 7L18 1L20 15L10 23L4 16ZM8 9L7 16L15 5Z'],
  ['连击点数','COMBO_POINTS','M1 12L4 8L7 12L4 16ZM8 12L12 6L16 12L12 18ZM17 12L20 8L23 12L20 16Z'],
  ['狂乱值','INSANITY','M1 12Q12 -3 23 12Q12 27 1 12ZM6 12Q12 21 18 12Q12 3 6 12M12 7L14 12L12 17L10 12Z'],
  ['精华','ESSENCE','M12 0L20 12L12 24L4 12ZM12 5L8 12L12 19L16 12Z'],
  ['漩涡值','MAELSTROM','M2 13C2 -1 22 -1 22 11C22 21 6 21 9 11Q13 6 16 12Q14 11 13 14Q19 15 18 9Q12 1 4 14Q6 22 19 21Q2 27 2 13Z']
];
function pieces(value) {
  return value.split(/( \+ |，)/).filter(Boolean).map(text=>{
    const glyph=types.find(([key])=>text.endsWith(key));
    return glyph?{text,kind:glyph[1],shape:glyph[2]}:{text};
  });
}
function amount(value,esc){
  return pieces(value).map(({text,kind,shape})=>kind?
    '<span class="wt-resource" data-power="'+kind+'"><svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><path fill="currentColor" fill-rule="evenodd" d="'+shape+'"/></svg>'+esc(text)+'</span>':esc(text)).join('');
}
function chunks(cost) {
  const entries=cost?.rows||[];
  const compact=entries.filter(r=>!r.value.startsWith('不消耗')&&!r.note?.startsWith('仅在'));
  const dense=compact.length>2||compact.some(r=>r.value.includes('+')||r.value.includes('，'));
  return {entries,head:dense?[]:compact,dense};
}
function label(row){
  const who=row.label==='通用'?'':row.label;
  return (who||'资源')+(row.note?.startsWith('基础值')||row.note?.startsWith('未选')?'基础':'')+'消耗';
}
function header(cost,esc){
  return chunks(cost).head.map(r=>'<div class="wt-cost"><dt>'+esc(label(r))+'</dt><dd>'+amount(r.value,esc)+'</dd></div>').join('');
}
function summary(cost){
  if(!cost)return;
  return cost.rows.map(r=>({
    scope:r.note?.startsWith('法力为推算值')?r.label+' · 法力推算':r.note?.startsWith('仅在')?r.label+' · '+r.note.slice(0,-1):r.value.startsWith('不消耗')?r.label:label(r),
    amounts:pieces(r.value).map(({text,kind})=>({text,kind}))
  }));
}
const references={
  100784:{'踏风连击':137384,'猛虎掌':100780,'乾元之巅':1249625},
  163201:{'强化斩杀':316405,'同名被动':397708,'猝死':29725},
  5308:{'强化斩杀':316402,'处决者的愤怒':1265570},
  185123:{'愤怒投掷':393029},1217413:{'飓风腾跃':1248837}
};
function details(row,esc,ref,panel){
  const cost=row.mechanics.cost;
  if(!cost)return '';
  const {entries,head,dense}=chunks(cost);
  const links=references[row.ref.id]||{};
  const price='[0-9]+ (?:'+types.map(([name])=>name).join('|')+')';
  const rx=new RegExp('('+[...Object.keys(links),price,'[0-9]+(?:[.][0-9]+)?(?:%| 秒| 级| 点)?'].join('|')+')','g');
  const rich=text=>text.split(rx).map(t=>Object.hasOwn(links,t)?ref(links[t],t==='同名被动'?'强化斩杀':t,false):/^\d+ [^\d]+$/.test(t)&&types.some(([name])=>t.endsWith(name))?amount(t,esc):/^\d/.test(t)?'<strong class="wt-num">'+esc(t)+'</strong>':esc(t)).join('');
  const lines=[];
  function add(tag,content){lines.push('<div class="wt-cost-line"><b>'+esc(tag)+'</b><div>'+content+'</div></div>');}
  for(const item of entries){
    const {label,value,note}=item;
    if(!head.includes(item)){
      if(note?.startsWith('仅在'))add(label,rich(note.slice(0,-1))+' '+amount(value,esc)+'。');
      else if(label==='强化斩杀')add('天赋',rich('点出强化斩杀后，不消耗怒气，每次产生 20 怒气。'));
      else add(label,amount(value,esc)+(note?'。'+rich(note):''));
    }else if(note&&!note.startsWith('未选')){
      const title=note.includes('17 级')?'踏风进阶':note.startsWith('至少')?'额外消耗':note.startsWith('产生')?'获得':label;
      add(title,rich(note.replace('至少消耗 20 怒气，最多额外消耗 20 点。','基础消耗 20 怒气，最多再消耗 20 怒气。')));
    }
  }
  for(const note of cost.notes){
    const tag=note.includes('返还')?'返还':note.includes('免费')||note.includes('猝死')?'触发':note.includes('产生')?'获得':'天赋';
    add(row.ref.id==='100784'?'踏风'+tag:tag,rich(note));
  }
  return lines.length?panel(dense?(entries.length>1?'分专精消耗':'资源消耗'):head.length?'消耗变化':entries.some(x=>x.note?.startsWith('仅在'))?'条件消耗':'资源消耗',lines.join('')):'';
}
module.exports={load,header,summary,details,amount};
