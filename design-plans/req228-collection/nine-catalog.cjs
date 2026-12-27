'use strict';
// Join by immutable item and appearance keys. Retain legacy helpers for illusions / saved outfits.
const assert=require('node:assert/strict');
function detailNote(note,fx,v,id) {
  if(!fx)return note;
  assert(fx.item===id && fx.source===v.source,'effect source '+v.key);
  const extra=new Set();
  for(const check of fx.checks){
    switch(check){
      case 'embedded-emitters':extra.add('粒子效果');break;
      case 'visual-or-particle-override':extra.add('额外特效');break;
      case 'skinned-layers':extra.add('随动作变化的附层');break;
      case 'untested-shader':extra.add('动态材质');break;
      case 'environment-uv':extra.add('环境反射');break;
      case 'missing-emissive-map':extra.add('附加发光贴图');break;
      default:throw Error('unclassified effect '+check);
    }
  }
  return (note||'')+[...extra].join('、')+'尚未完整核实。';
}
function combine(previous,index,models,notes={},fxNotes={}) {
  const seasons=['mid2','mid1','tww3','tww2','tww1','df4','df3','df2','df1'];
  const byId=new Map(models.items.map(i=>[i.id,i]));
  const old=new Map(previous.items.map(i=>[i.id,i]));
  const entries=new Set();
  const items=index.rows.map(r=>{
    const m=byId.get(r.id);
    assert(m && m.id===r.id && r.locations.length && r.locations.every(l=>seasons.includes(l.season)&&l.raid), 'location or model '+r.id);
    const variants=r.variants.map(v=>{
      const src=m.variants.find(x=>x.key===v.key);
      assert(src && src.source===v.source && v.appearance>0 && v.display>0 && (src.appearance==null||src.appearance===v.appearance) && (src.display==null||src.display===v.display) && src.difficulty===v.difficulty, 'variant '+v.key);
      assert(!entries.has(v.key) && v.key===1000000+v.source,'duplicate appearance '+v.key);
      entries.add(v.key);
      const merged={...src,...v};
      const note=detailNote(notes[v.key],fxNotes[v.key],v,r.id);
      if(note)merged.previewNote=note;
      return merged;
    });
    return {...old.get(r.id),...r,expanded:!!m.expanded,variants};
  });
  assert.equal(byId.size,items.length);
  for (const i of old.values())for(const v of i.variants)assert(entries.has(v.key),'lost old appearance '+v.key);
  return {...previous,items,seasons,raid:'副本装备外观',expansion:'巨龙时代、地心之战、至暗之夜',
    gearBuild:index.build,wardrobeItems:models.wardrobeItems,quick:1,enhanced:true};
}
module.exports={combine};
