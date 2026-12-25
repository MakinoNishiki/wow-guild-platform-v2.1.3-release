// Wardrobe meshes, motions and their indexes change together under the same
// filenames. Keep the resource revision independent of the page's JS version.
export function fetchPreview(path,signal) {
  const url=path.startsWith('wardrobe/')?path+'?v=47d177ff23f6':path;
  // The gallery, shop and loot viewer each serve this module under their
  // own wardrobe/ directory, independently of the address of the page.
  return fetch(new URL('../'+url,import.meta.url),{signal});
}

// Local portrait choices. The client associates some faces with a specific
// skin/fur tone, and some hair or eyebrow textures with a specific dye.
export async function readCustom(character,signal) {
  const response=await fetchPreview('wardrobe/assets/custom/'+character.id+'.json',signal);
  if(!response.ok) return null;
  const defs=await response.json();
  if(defs?.id!==character.id||defs.mesh!=='custom/'+character.id+'.glb'||!defs.slots?.length||!defs.sections?.length) return null;
  return defs;
}

const tones=['肤色','毛皮颜色'];
const active=(choice,set)=>choice.rules.filter(r=>!r.when||set.has(r.when));

function candidates(defs,slot,selected) {
  if(slot.rank<0||slot.posture) return slot.choices;
  const face=tones.includes(slot.name)&&defs.slots.find(s=>s.name==='面部');
  const needsFace=face&&face.choices.some(c=>c.rules.some(r=>slot.choices.some(o=>o.id===r.when)));
  const toneIds=slot.name==='面部'&&new Set(defs.slots.filter(s=>tones.includes(s.name)).flatMap(s=>s.choices.map(c=>c.id)));
  const usesTone=toneIds&&slot.choices.some(c=>c.rules.some(r=>toneIds.has(r.when)));
  const seen=new Set();
  // Resolve each option only in the context of the current body. Multiple
  // records can collapse to one appearance when their conditions don't apply.
  const rows=[];
  for(const c of slot.choices) {
    const rules=active(c,selected);
    if(usesTone&&!rules.some(r=>r.layer!=null&&toneIds.has(r.when))) continue;
    if(c.id!==slot.initial) {
      if(!rules.length) continue;
      // Internal colour variants can have a texture but no selectable colour
      // in the client. Exclude these unlabelled swatches from the editor.
      if(slot.name.endsWith('色')&&!c.color) continue;
      if(c.rules.some(r=>r.part)&&!rules.some(r=>r.part)) continue;
      if(needsFace&&!face.choices.some(f=>f.rules.some(r=>r.when===c.id&&r.layer!=null))) continue;
      if(slot.name==='面部'&&!rules.some(r=>r.layer!=null)) continue;
      if(slot.name==='眼睛颜色'&&!rules.some(r=>defs.layers[r.layer]?.type===19)) continue;
    } else if(slot.name==='面部'&&!rules.some(r=>r.layer!=null)) continue;
    const signature=rules.map(r=>[r.shape,r.family,r.part,r.layer].join('.')).join('/');
    if(!seen.has(signature)) {
      rows.push(c);
      seen.add(signature);
    }
  }
  return rows.length?rows:slot.choices.filter(c=>c.id===slot.initial);
}

export function resolveCustom(defs,requested={}) {
  if(!defs) return null;
  const picks=new Map(defs.slots.map(s=>[s.id,s.choices.find(c=>c.id===s.initial)]));
  const selected=new Set([...picks.values()].map(c=>c.id));
  const choices={},options=[];
  // Apply base colours first. Changing a tone can invalidate a formerly
  // selected face. Never pair it with an unrelated face texture.
  const priority=s=>s.posture?-1:tones.includes(s.name)?0:s.name==='发色'?1:2;
  for(const s of [...defs.slots].sort((a,b)=>priority(a)-priority(b))) {
    const list=candidates(defs,s,selected);
    const pick=list.find(c=>c.id===Number(requested?.[s.id]))||list.find(c=>c.id===s.initial)||list[0];
    selected.delete(s.initial);
    selected.add(pick.id);
    picks.set(s.id,pick);
    if(s.rank<0||list.length<2) continue;
    choices[s.id]=pick.id;
    const labels=list.map(c=>c.name);
    options.push({id:s.id,name:s.name,value:pick.id,rank:s.rank,
      choices:list.map(({id,name,color},i)=>{
        if(/^新选项/.test(name)) name=s.name+' '+(i+1);
        else if(labels.indexOf(name)!==labels.lastIndexOf(name)) name+=' '+(i+1);
        return {id,name,color};
      })});
  }
  options.sort((a,b)=>a.rank-b.rank);
  const visible=new Set(defs.invariant),parts=new Set(),layers=[];
  for(const pick of picks.values()) {
    for(const r of active(pick,selected)) {
      if(r.family!=null) {
        if(r.family!==32) visible.delete(r.family*100+1);
        if(r.family===7) visible.delete(702);
      }
      if(r.part!=null) parts.add(r.part+'-'+r.shape);
      else if(r.shape!=null) visible.add(r.shape);
      if(r.layer!=null) layers.push(defs.layers[r.layer]);
    }
  }
  layers.sort((a,b)=>a.layer-b.layer);
  const sections=defs.sections.map(s=>({...s,base:s.part?parts.has(s.part+'-'+s.geo):visible.has(s.geo)}));
  const upright=[...picks.values()].some(p=>p.upright);
  return {options,choices,mesh:defs.mesh,materials:defs.materials,layers,sections,upright};
}

// One immutable base atlas per current material and viewport. Re-dressing a
// character can reuse all of them. A different face only rebuilds its atlas.
const atlases=new WeakMap();
export async function paintCustom(custom,load) {
  const maps={},current={},previous=atlases.get(load)||{};
  atlases.set(load,current);
  const types=new Set(custom.layers.map(t=>t.type));
  await Promise.all([...types].map(async type=>{
    const layers=custom.layers.filter(t=>t.type===type);
    const material=custom.materials[type];
    const key=JSON.stringify([material,layers]);
    if(previous[type]?.key===key) {
      current[type]=previous[type];
      maps[type]=current[type].canvas;
      return;
    }
    const images=await Promise.all(layers.map(t=>load('custom/t-'+t.fileId+'.webp')));
    const canvas=document.createElement('canvas');
    canvas.width=material.width;
    canvas.height=material.height;
    const ctx=canvas.getContext('2d');
    layers.forEach(({x,y,w,h},i)=>ctx.drawImage(images[i],x,y,w,h));
    maps[type]=canvas;
    current[type]={key,canvas};
  }));
  return maps;
}

export function switchTexture(mesh,image) {
  if(!image) return;
  const map=mesh.material.map;
  if(map.image===image) return;
  map.image?.close?.();
  map.image=image;
  map.needsUpdate=true;
}
