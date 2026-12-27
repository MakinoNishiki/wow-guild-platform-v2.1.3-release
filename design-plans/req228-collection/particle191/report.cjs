'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const tags={ 'skinned-layers':'随动层','untested-shader':'动态材质','environment-uv':'环境反射','missing-emissive-map':'发光贴图','visual-or-particle-override':'额外特效','embedded-emitters':'粒子与拖尾' };
const states={fixed:'已补特效',verified:'保留原样',partial:'部分还原',inferred:'同源推断',blocked:'暂缺',recovered:'已恢复',extra:'一并修复'};
function summarize({catalog,effects,variant},dir,prior){
  const read=name=>JSON.parse(fs.readFileSync(path.resolve(dir,name+'.json'),'utf8'));
  const notes=read(path.join(prior,'index/fx-notes')),model=read(path.join(prior,'models/preview-notes'));
  const skin=read('skin/result'),shader=read('shader/result'),particles=read('particles/result');
  const body=read('body/result'),changes=read('body/changes'),rows=[],items=new Map(catalog.items.map(o=>[o.id,o]));
  const byKey=new Set([...Object.keys(skin),...Object.keys(shader),...Object.keys(particles)]);
  assert.deepEqual(byKey,new Set(Object.keys(notes)));assert.equal(byKey.size,1174);
  const stats={};
  const entry=(key,id)=>{
    const v=variant.get(+key),o=items.get(id);
    assert(v&&o.variants.includes(v)&&v.source+1000000===+key);
    const seasons=[...new Set(o.locations.map(t=>t.season))];
    return {key:+key,id,name:o.name,slot:o.slot,icon:o.icon+(o.expanded?'.png':'.webp'),difficulty:v.difficulty,seasons,
      href:'/library/collection/?era='+seasons[0]+'#/item/'+id+'/'+v.source};
  };
  for(const [key,n] of Object.entries(notes)){
    const item=entry(key,n.item),v=variant.get(+key),fx=effects.refs.raid[key],s=skin[key],p=particles[key],m=shader[key];
    assert.equal(n.source,v.source);assert(n.checks.every(t=>tags[t]));
    assert.equal(!!s,n.checks.includes('skinned-layers'));
    assert.equal(!!p,n.checks.some(t=>['embedded-emitters','visual-or-particle-override'].includes(t)));
    assert.equal(!!m,n.checks.some(t=>['untested-shader','environment-uv','missing-emissive-map'].includes(t)));
    if(p?.evidence.layers)assert(fx.particles?.length);
    if(s&&s.status!=='blocked')assert(fx.skin);
    const matched=[s,m,p].filter(Boolean);
    const reasons=matched.map(t=>t.reason.trim().replace(/。?$/,'。')).join('');
    const state=matched.some(o=>o.status==='blocked')?'blocked':s?.evidence.inference?'inferred':matched.some(o=>o.status==='partial')?
      (item.id===207182||item.id===250023||s&&![1181648,1182708,1198913].includes(+key)?'inferred':'partial'):
      matched.some(o=>o.status==='fixed')?'fixed':'verified';
    const userNotes=[model[key]||''];
    if(s?.status==='blocked')userNotes.push('侏儒、机械侏儒体型 2 的附层有两张候选贴图，无法确认本配色用哪张，保留原外观。');
    if(state==='inferred')userNotes.push(item.id===207182?'哈籁尼尔的单侧粒子贴图按同款头盔推断。':'附加流光按同配色、同模型部件的贴图推断。');
    if(m?.status==='partial'&&state!=='inferred')userNotes.push('已显示边缘流光，场景深度混合暂未还原。');
    if(p?.status==='partial'&&state!=='inferred')userNotes.push(...p.limits.map(l=>l+'。'));
    const text=[...new Set(userNotes)].join('');
    if(text)v.previewNote=text;else delete v.previewNote;
    if(['blocked','partial','inferred'].includes(state))assert(text,'missing user note '+key);
    rows.push({...item,group:'fx',kind:n.checks.map(t=>tags[t]).join(' · '),state,reason:reasons,display:v.display});
    stats[state]=(stats[state]||0)+1;
  }
  assert.equal(body.entries.length,16);assert.equal(body.entries.filter(e=>e.restored).length,6);
  for(const r of body.entries){
    const note=r.restored?'已找回原模型中 550 个腰带三角面，保留该体型原有顶点和骨骼。':r.id===212029?'模型 5424929 的四档精度都只有发光层，没有可显示的头盔实体。':'模型资源 65059 的 34 份映射均无熊猫人版本。此配色也没有手部底纹，不能借用其他种族的组件。';
    rows.push({...entry(r.key,r.id),group:'body',kind:r.race+' · 体型 '+r.bodyType,state:r.restored?'recovered':'blocked',reason:note,body:r.body});
  }
  for(const c of changes.filter(e=>!e.recovered)){
    rows.push({...entry(c.key,c.id),group:'extra',kind:(c.body==='7-0'?'侏儒':'机械侏儒')+' · 体型 1',state:'extra',body:c.body,
      reason:'已从同一模型中分离本部位的 '+c.triangles+' 个三角面，避免整套装备叠穿时串件。'});
  }
  assert.equal(rows.length,1212);
  const report={rows,stats,states,totals:body.totals};
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report));
  const csv=[['核对范围','名称','物品 ID','配色键','难度','项目或体型','结果','依据与限制','本机地址'],...rows.map(r=>[
    {fx:'附加特效',body:'缺件组合',extra:'关联修正'}[r.group],r.name,r.id,r.key,r.difficulty,r.kind,states[r.state],r.reason,'http://127.0.0.1:55983'+r.href])];
  fs.writeFileSync(path.join(dir,'full.csv'),'\uFEFF'+csv.map(line=>line.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'));
  console.log(stats);
}
module.exports={summarize};