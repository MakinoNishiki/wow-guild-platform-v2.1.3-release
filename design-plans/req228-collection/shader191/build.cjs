'use strict';
// node build.cjs NINE_LOOKS RELEASE_PUBLIC PRIVATE_SHADER_DIRECTORY
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [looks,base,out]=process.argv.slice(2).map(x=>path.resolve(x));
const read=(dir,f)=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const save=(f,v)=>fs.writeFileSync(path.join(out,f),JSON.stringify(v));
const dir='wardrobe/assets/effects/',target='public/'+dir;
const notes=read(looks,'index/fx-notes.json'),audit=read(out,'audit.json');
const equivalent=read(out,'equivalents.json'),armor=read(looks,'models/armor.json');
const {characters}=read(base,'wardrobe/index.json'),{raid}=read(base,'wardrobe/effects/index.json').refs;
const items=new Map(read(base,'catalog.json').items.map(i=>[i.id,i]));
const result={},additions={},materials={},samples=new Map(),files=new Map();
const imageIDs=new Set();
const build='12.1.7.71586';
fs.mkdirSync(path.join(out,target),{recursive:true});
function frames(t){
  if(!t)return;
  assert(t.keys.length===1||!t.step&&t.duration===t.keys.at(-1)[0],'Unknown track');
  return t.keys;
}
function resolveReplacement(key,draws){
  // Type 3 is replaceable. Neither an arbitrary fallback nor using a nearby
  // file ID is reliable. Require two independent DisplayInfo links at the
  // same difficulty and an identical merged model for every body.
  const row=armor.find(r=>r.itemId===+key),info=equivalent[key];
  assert.deepEqual(info.links,[{kind:2,resource:info.materialResourceId,files:row.models[0].textureIds}]);
  assert(draws.every(d=>d.shader===32771&&d.maps[0].image===info.links[0].files[0]&&
    d.maps[1].direct===1390458&&d.maps[2].kind===3&&!d.maps[2].image&&d.maps[2].direct===0));
  const peers=[250027,250025].map(id=>{
    const matches=armor.filter(r=>r.original===id&&r.difficulty===row.difficulty);
    assert.equal(matches.length,1);
    assert.deepEqual(matches[0].models,row.models);
    return matches[0].itemId;
  });
  const [chest,hands]=peers.map(k=>equivalent[k]);
  assert.deepEqual(chest.links,hands.links);
  assert.deepEqual(info.links,chest.links.filter(x=>x.kind===2));
  const maps=chest.links.filter(x=>x.kind===3);
  assert.equal(maps.length,1);
  assert.equal(maps[0].files?.length,1);
  assert.equal(characters.length,52);
  for(const {equipment} of characters){
    assert(equipment[key]?.mesh);
    assert.equal(equipment[key].mesh,equipment[peers[0]].mesh);
  }
  const material={shader:32771,emissive:'t-'+maps[0].files[0]+'.webp',env:'t-1390458.webp'};
  assert.deepEqual(material,raid[peers[0]].material);
  assert.equal(material.emissive,raid[peers[1]].material.emissive);
  for(const f of [material.emissive,material.env])assert(fs.existsSync(path.join(base,dir,f)),f);
  materials[key]=material;
  return {...info,derived:true,matchingGlb:characters.length,donorDisplays:[chest.display,hands.display],emissive:maps[0]};
}
function compile(d){
  const geometry=read(out,'draws/'+d.name);
  const {joints,bones,single}=geometry;
  delete geometry.joints;delete geometry.bones;delete geometry.single;
  // Only animate rigid geometry. Non-rigid weapon skins must retain their
  // original bind pose until the base mesh can bend with the same skeleton.
  if(joints?.some(j=>j.flags||j.rotation&&single)){
    const bone=new Map(joints.map(b=>[b.index,b]));
    // Mixed meshes include rigid billboards and unrelated skinned sections.
    // Ensure no triangle ever crosses that boundary.
    geometry.indices.forEach((i,n)=>{
      const left=bone.get(bones[i]),right=bone.get(bones[geometry.indices[n-n%3]]);
      if(left.flags||right.flags)assert.equal(left.index,right.index);
    });
    geometry.facing=bones.flatMap(i=>{
      const b=bone.get(i);
      assert([0,8,64].includes(b.flags));
      return [...b.pivot,b.flags||(single&&b.rotation?-1:0)];
    });
    const animated=joints.filter(b=>(b.flags||single)&&(b.translate||b.rotation||b.scale));
    if(animated.length){
      const [joint]=animated;
      assert(animated.length===1&&single);
      if(!joint.flags)geometry.spinMount=true;
      geometry.faceShift=frames(joint.translate);
      geometry.faceScale=frames(joint.scale);
      geometry.faceSpin=frames(joint.rotation);
    }
  }
  const env1=d.vs==='Diffuse_Env',env2=d.vs==='Diffuse_T1_Env',edge=d.vs.includes('EdgeFade');
  if(!edge&&!env1&&!env2)delete geometry.normals;
  if(!d.vs.endsWith('T2'))delete geometry.uv2;
  const images=d.maps.map(t=>{
    const file='t-'+t.image+'.webp';
    assert(t.image&&(fs.existsSync(path.join(base,dir,file))||fs.existsSync(path.join(out,target,file))),file);
    imageIDs.add(t.image);
    return {file,move:frames(t.move),scale:frames(t.scale),rotation:frames(t.rotation),wrap:t.flags&3};
  });
  assert(!d.tint||d.tint.keys.length===1);
  return {...geometry,shader:d.shader,flags:d.flags,blend:d.blend,images,tint:d.tint?.keys[0].slice(1),
    shader191:{env1,env2,edge,op:d.ps.replace('Combiners_',''),colorAlpha:frames(d.alpha),
      weight:frames(d.maps[0].weight),secondary:frames(d.maps[1]?.weight)}};
}
for(const [key,{display,components,byBody}] of Object.entries(audit)){
  const {item:id,source}=notes[key],item=items.get(id);
  const draws=Object.values(components).flatMap(c=>c.draws);
  assert(draws.length,key);
  const shaders=[...new Set(draws.map(d=>d.shader))];
  const evidence={build,display,source,shaders,models:[...new Set(Object.values(components).map(c=>c.id))],
    bodies:Object.keys(byBody).length,maps:[...new Set(draws.flatMap(d=>d.maps.map(t=>t.image).filter(Boolean)))]};
  const set=(status,reason)=>{result[key]={status,reason,evidence}};
  if(draws.every(d=>d.missing)){
    assert(id===250023&&draws.every(d=>d.maps[2].kind===3&&!d.maps[2].image));
    evidence.replacement=resolveReplacement(key,draws);
    if(!samples.has(32771))samples.set(32771,{id,key:+key,source,slot:item.slot,shader:32771});
    set('partial','腿部显示记录 '+display+' 缺类型 3 发光图，M2 无默认图。已按同档同模型、同材质的胸部和手部一致记录补图，52 个体型的附件与胸部完全相同。属于同源推断，仍待实机对照。');
    continue;
  }
  const inactive=d=>d.alpha&&!d.alpha.other&&d.alpha.keys.every(k=>k[1]===0);
  if(draws.every(inactive)){
    assert([178692,178694].includes(id));
    evidence.colorAlpha=[0];
    set('verified','客户端该附层所有颜色透明度关键帧均为 0，原预览不显示此层符合记录。');
    continue;
  }
  const groups={},bodyRows={};
  let depth=false;
  for(const [ref,{id:model,point,draws:units}] of Object.entries(components)){
    const layers=[];
    for(const d of units){
      if(inactive(d))continue;
      if(d.ps==='Combiners_Mod_Depth'){depth=true;continue}
      assert(!d.missing&&Number.isInteger(point)&&d.ps&&d.vs);
      const layer=compile(d);
      // 195505 has a physical hilt but the blade lives in its emissive draw.
      if(id===195505&&d.shader===32803)layer.shader191.frameBlade=true;
      layers.push(layer);
      if(!samples.has(d.shader))samples.set(d.shader,{id,key:+key,source,slot:item.slot,shader:d.shader,
        body:Object.keys(byBody).find(b=>byBody[b].includes(ref))});
    }
    if(!layers.length)continue;
    // Some flashes start fully transparent. Preserve the timing between all
    // layers, even if the animation is paused at its first visible peak.
    if(layers.every(l=>l.shader191.colorAlpha?.[0][1]===0)){
      const [time,alpha]=layers.flatMap(l=>l.shader191.colorAlpha).sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0];
      assert(alpha>0);
      for(const layer of layers)layer.shader191.still=time;
    }
    const name='9'+model+'-'+key;
    assert(!files.has(name)&&!fs.existsSync(path.join(base,dir,name+'.json')),name);
    files.set(name,layers.length);
    save(target+name+'.json',layers);
    groups[ref]={key:name,point};
  }
  for(const [body,refs] of Object.entries(byBody)){
    const rows=refs.map(r=>groups[r]).filter(Boolean);
    assert(rows.length,'Missing layer '+key+'/'+body);
    bodyRows[body]=rows;
  }
  const first=Object.values(bodyRows)[0];
  additions[key]=Object.values(bodyRows).every(rows=>JSON.stringify(rows)===JSON.stringify(first))?{all:first}:bodyRows;
  evidence.layerGroups=Object.keys(groups).length;
  if(depth)set('partial','已补双层边缘流光。另有 32787 深度混合层依赖场景深度，当前独立预览没有该输入，未用平面发光替代。');
  else set('fixed','已按客户端挂点、网格、贴图和动画轨补回'+(shaders.some(s=>[144,28,30,32779].includes(s))?'环境反射':'动态材质')+'附层。');
}
assert.equal(Object.keys(result).length,148);
save('result.json',result);
save('samples.json',[...samples.values()]);
save('index.json',{build,additions,materials});
console.log('Layer groups',files.size,'draws',[...files.values()].reduce((a,b)=>a+b,0),'images',imageIDs.size);
console.log(Object.values(result).reduce((m,r)=>(m[r.status]=(m[r.status]||0)+1,m),{}));
