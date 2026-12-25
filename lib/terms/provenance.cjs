'use strict';

// Keep the label tied to the text actually shown, including a single spec
// in an inline reference and the older catalogue without mechanics.json.
function origin(row,summary=row.summary) {
  const client='国服客户端 '+row.ref.version;
  if(!row.mechanics)return client+' · 机制摘要';
  return client+(/〔[^〕]+〕/u.test(summary)?' · 本站换算':' · 本站整理');
}

// A proof belongs to a position and spec, not to a rounded percentage.
function checkCalculations(part,id){
  const expected=part.text.match(/〔[^〕]+〕/gu)||[];
  if(!expected.length&&!part.calculations)return;
  const unmatched=new Set(part.specs);
  const invalid=()=>{throw Error('技能公式与说明不符 '+id)};
  if(!expected.length||!Array.isArray(part.calculations))invalid();
  for(const g of part.calculations){
    if(!Array.isArray(g.specs)||!g.specs.length||g.specs.some(i=>!unmatched.delete(i))||
       !Array.isArray(g.items)||g.items.length!==expected.length)invalid();
    g.items.forEach((item,i)=>{
      const value=expected[i].split(' × ')[1].slice(0,-1);
      if(item.result!==expected[i]||typeof item.equation!=='string'||!item.equation.endsWith(' ≈ '+value)||
         !Array.isArray(item.sources)||!item.sources.length||
         [item.equation,...item.sources].some(s=>typeof s!=='string'||!s||/[<>{}$]|NaN|Infinity/.test(s)))invalid();
    });
  }
  if(unmatched.size)invalid();
}

// Fallback for the already installed package without generated calculations.
function legacyExample(row) {
  const {id,version}=row.ref,m=row.mechanics;
  if(m.partial)return '';
  if(version==='12.1.7.71586'){
    if(id==='163201'&&row.summary.includes('最多〔攻击强度 × 484.25%〕'))
      return '<p>斩杀（163201）引用法术 260798 的第 1 个效果，将它的攻击强度系数乘以 2。</p>'+
        '<p class="wt-working">242.125% × 2 ≈ 484.25%</p>'+
        '<p>这是消耗 40 点怒气时的基础伤害上限。消耗较少时，伤害也会降低。</p>';
    if(id==='5308'&&row.summary.includes('〔攻击强度 × 770.54%〕'))
      return '<p>狂怒专精的斩杀（5308）把法术 280849 和 163558 的第 1 个效果相加。两项攻击强度系数各约为 385.268%。</p>'+
        '<p class="wt-working">385.268% + 385.268% ≈ 770.54%</p>';
  }
  const t=m.periodic;
  if(t){
    // Use the published total, never replace it with a sum of rounded ticks.
    const total=Number((Number(t.coefficient)*t.count).toFixed(2));
    if(row.summary.includes('〔'+t.stat+' × '+total+'%〕'))
      return '<p>基础总量按每跳系数乘以跳数计算。跳数取基础持续时间除以每跳间隔。</p>'+
        '<p class="wt-working">'+Number(t.coefficient)+'% × '+Number(t.count)+' 跳 ≈ '+total+'%</p>';
  }
  return '';
}

function caption(part,i){
  const matches=[...part.text.matchAll(/〔([^〕]+)〕/gu)];
  const current=matches[i],before=part.text.slice(0,current.index);
  const after=part.text.slice(current.index+current[0].length);
  if(matches.length===1)return current[1];
  const point=before.match(/(\d+)点：在(\d+)秒内造成$/u);
  const empower=before.match(/\b(I{1,3}|IV)：(?:(立即造成)|[^。]*?并在(\d+)秒内造成)$/u);
  const damage=after.match(/^的(物理|冰霜|火焰|暗影|自然|神圣|奥术)伤害/u);
  const hint=point?point[1]+' 连击点 · '+point[2]+' 秒':empower?'蓄力 '+empower[1]+' · '+(empower[2]?'立即':empower[3]+' 秒内'):damage?damage[1]+'伤害':'';
  return (hint||'第 '+(i+1)+' 项')+' · '+current[1];
}

function walkthrough(row,esc,spec){
  const {parts}=row.mechanics;
  const groups=parts.flatMap(p=>(p.calculations||[]).map(g=>({p,g})));
  if(!groups.length)return legacyExample(row);
  const multiple=parts.length>1||groups.length>1;
  const long=groups.length>1&&groups.reduce((n,{g})=>n+g.items.length,0)>6;
  const html=groups.map(({p,g},index)=>{
    const label=esc(g.specs.map(id=>spec.get(id).name).join('、'));
    const list=g.items.map((item,i)=>
      '<div class="wt-step"><b>'+esc(caption(p,i))+'</b>'+
      '<p class="wt-working">'+esc(item.equation)+'</p>'+
      '<small>'+item.sources.map(esc).join('<br>')+'</small></div>').join('');
    if(long)return '<details class="wt-derivation"'+(index===0?' open':'')+'><summary><b>'+label+'</b> '+g.items.length+' 项</summary>'+list+'</details>';
    return '<div class="wt-derivation">'+(multiple?'<h3>'+label+'</h3>':'')+list+'</div>';
  }).join('');
  const note=row.ref.version==='12.1.7.71586'&&({
    163201:'这是消耗 40 点怒气时的基础伤害上限。消耗较少时，伤害也会降低。',
    1079:'先按 24 秒算出 12 跳的总量，再按连击点对应的持续时间折算。1 点持续 8 秒，取总量的 2/6。',
    49020:'本页按双持计算。两段伤害的系数相同，各自引用不同的武器效果。',
    49143:'本页展示双持分支。'
  })[row.ref.id];
  return (note?'<p>'+note+'</p>':'')+html;
}

function disclosure(row,esc,spec){
  const count=row.mechanics.parts.reduce((n,p)=>n+(p.text.match(/〔/g)||[]).length,0);
  const formula=count>0;
  const steps=formula?walkthrough(row,esc,spec):'';
  return '<details class="wt-origin"><summary><b>'+(formula?'公式来源':'资料来源')+'</b> <span>'+esc(origin(row))+'</span></summary>'+
    '<div>'+steps+
    '<p>提取自国服客户端 DB2 数据表'+(row.ref.version==='12.1.7.71586'?'（含本机热修）':'')+'。'+
    (formula?'本站按技能说明和效果数据计算。算式中的中间值为近似值，最终结果按原始精度计算后舍入。':'本站依据技能说明和相关数据表整理机制。')+
    '</p><p>基础值未计入角色属性、光环和额外天赋修正。'+(row.mechanics.partial?'未核实的部分仅保留机制说明。':'')+'</p></div></details>';
}
module.exports={origin,disclosure,checkCalculations};
