// REQ-229. Local, versioned preview directory, never the app's public asset tree.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {openLocal,SRC,BUILD}=require('../req231-trading-post/check-client.cjs');
const {folder,products}=require('../req231-trading-post/models.cjs');
const {createAttacher}=require('./attach.cjs');
const {applyFace}=require('./face.cjs');
const {resolve,target}=require('./clothes.cjs');
const {texture,exportBody,compact,packStaticGroups}=require('./mesh.cjs');
const dir=path.dirname(target), output=path.join(dir,'public'), cache=path.join(dir,'textures');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));

async function run() {
  const source=await openLocal();
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const base=json(path.join(dir,'base.json')), clothes=json(target);
  const scan=json(path.join(folder,'appearances.json'));
  assert([base,clothes,scan].every(v=>v.build===BUILD));
  const models=new Set(scan.rows.filter(r=>r.models.length).map(r=>r.itemId));
  const attach=await createAttacher(source);
  for(const d of [output,cache]) fs.mkdirSync(d,{recursive:true});
  const items={}, shapes=new Set([701]), offers=[], characters=[];
  for(const [key,item] of Object.entries(clothes.items)) {
    if(!item.slot) continue;
    item.geosets.forEach(g=>shapes.add(g));
    items[key]={id:Number(key),slot:item.part,name:item.name,layer:item.layer,base:!!item.base};
  }
  for(const p of products) {
    const ids=p.pieces?p.pieces.map(i=>i.itemId):[p.id];
    if(ids.every(id=>items[id])) offers.push({id:p.id,name:p.name.replace(/^套装：/,''),items:ids});
  }
  const extra=json(path.join(dir,'base-extra.json')), special=json(path.join(dir,'base-special.json'));
  assert([extra,special].every(d=>d.build===BUILD));
  // Dracthyr's draconic form has its own slot rules, not this humanoid atlas.
  const candidates=[...base.characters,...extra.characters.filter(c=>c.raceId!==52),...special.characters];
  for(const ch of candidates) {
    const {raceId,name,sex,modelId}=ch, id=raceId+'-'+sex;
    const model=new M2(await source.getFile(modelId,false,true,false));
    await model.load();
    await applyFace(source,model,ch);
    const mesh=id+'.glb';
    const sections=await exportBody(source,ch,model,cache,path.join(output,mesh),shapes);
    const layout=clothes.layouts[ch.layoutId], equipment={}, hiddenSlots=new Set();
    const available=new Set(sections.map(s=>s.geo));
    for(const item of Object.values(items)) {
      const itemId=item.id, row=clothes.items[itemId], layers=[];
      if(ch.disabledSlots?.includes(row.slot)) { hiddenSlots.add(item.slot); continue; }
      const args={model,raceId,sex,itemId,modelFallback:ch.modelFallback};
      const groups=await attach(args);
      if(!groups.length&&models.has(itemId)) continue;
      const geometry=groups.length?id+'-'+itemId+'.glb':null;
      if(geometry) {
        const bytes=await packStaticGroups(source,groups.map(compact),cache);
        fs.writeFileSync(path.join(output,geometry),bytes);
      }
      for(const {fileId,section} of resolve(clothes,itemId,raceId,sex,ch.textureFallback?.raceId)) {
        const {x,y,w,h}=layout.sections[section];
        layers.push({file:await texture(source,fileId,output),rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height]});
      }
      const cape=row.capeFileId?await texture(source,row.capeFileId,output):null;
      const variants=row.geosets.filter(g=>available.has(g));
      if(cape&&!variants.some(g=>Math.floor(g/100)===15)) continue;
      if(!geometry&&!layers.length&&!cape) continue;
      equipment[itemId]={layers,mesh:geometry,cape,shapes:variants,hide:attach.hideGroups(args)};
    }
    assert(Object.values(clothes.defaults).every(k=>equipment[k]?.layers.length));
    const missing=Object.keys(items).filter(k=>!equipment[k]&&!hiddenSlots.has(items[k].slot));
    console.log(name,sex+1,'sections',sections.length,'items',Object.keys(equipment).length,'missing',missing);
    characters.push({id,raceId,name,sex,mesh,sections,equipment,hiddenSlots:[...hiddenSlots],bodyGeo:ch.bodyGeoset??0});
  }
  assert(characters.length);
  const data={build:BUILD,defaults:clothes.defaults,offers,items,characters};
  const file=path.join(output,'index.json');
  fs.writeFileSync(file+'.tmp',JSON.stringify(data));
  fs.renameSync(file+'.tmp',file);
  console.log(offers.length,'offers',characters.length,'bodies',output);
}
run().catch(error=>{console.error(error);process.exitCode=1});
