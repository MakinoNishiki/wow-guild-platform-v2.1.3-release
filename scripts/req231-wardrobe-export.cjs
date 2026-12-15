// Add verified previous-month wearable offers to the local, independent
// wardrobe. The output is an overlay, never an in-place update of a release.
// Run the scan, then bodies. For parallel export, run workers 0 4 ... 3 4
// and 'merge 4' after all finish. Run req231-wardrobe-check.cjs before use.
'use strict';
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {out,read,save}=require('./req231-wardrobe-scan.cjs');
const {body,modelFor,readMotion,json,bundle,bodies,cache:baseCache,inputs}=require('./req231-wardrobe-bodies.cjs');
const {openLocal,BUILD}=require('../design-plans/req231-trading-post/check-client.cjs');
const {coveredBySet,allowedSections}=require('../design-plans/req231-trading-post/history-worn.cjs');
const room='../design-plans/req229-dressing-room/';
const {bindings}=require(room+'motion-export.cjs');
const {createAttacher}=require(room+'attach.cjs');
const {resolve}=require(room+'clothes.cjs');
const {texture,compact,packStaticGroups}=require(room+'mesh.cjs');
const front=[212940,213084,234602,234603,233273,233274];
const {rows,clothes,offers}=inputs;
const byId=new Map(rows.map(r=>[r.itemId,r]));
const candidates=offers.filter(o=>!o.reason||o.reason==='alternate-parts');
const known=new Set(candidates.flatMap(o=>o.pieces.map(p=>p.itemId)));
const focus=new Set(candidates.filter(o=>front.includes(o.id)).flatMap(o=>o.pieces.map(p=>p.itemId)));
const siblings=new Map();
for(const o of candidates)if(o.setId)for(const p of o.pieces)siblings.set(p.itemId,o.pieces.map(i=>i.itemId));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const part=Number(process.argv[2]),count=Number(process.argv[3]);
const splitting=Number.isInteger(part)&&Number.isInteger(count);
const parallelDir=worker=>path.join(out,'work-'+count+'-'+worker);
const work=splitting?parallelDir(part):out;
const assets=splitting?path.join(work,'assets'):bodies;
const cache=splitting?path.join(work,'texture'):baseCache;

function wearableLayers(item,row,groups,ch) {
  // The necklace has its own gender-specific 2201 mesh and colour. Its
  // *separate* upper-torso map is a wrap authored for body 2 only. Only
  // omit that map when the necklace itself was resolved on this body.
  const wrap=row.sections[0];
  if(ch.sex===0&&item.part==='胸部'&&item.models.length===1&&item.models[0].modelResourceId===65069&&
    groups.length===1&&groups[0].geosets.includes(2201)&&row.sections.length===1&&
    wrap.section===3&&wrap.variants.length===1&&wrap.variants[0].gender===1&&
    wrap.variants[0].race===0&&wrap.variants[0].classId===0)return [];
  return resolve(clothes,item.itemId,ch.raceId,ch.sex,ch.textureFallback?.raceId);
}

function writeMotion(id,meta,weights,clothing) {
  const data=Buffer.from(JSON.stringify(meta)),header=Buffer.alloc(4);
  header.writeUInt32LE(data.length);
  // Preserve every bind used by an old look on coordinate collisions. The
  // loader stores the last matching entry for each position + normal pair.
  const extra=fs.readFileSync(path.join(out,'body',id+'.bin'));
  const packed=zlib.gzipSync(Buffer.concat([header,data,clothing,extra,weights]),{level:3});
  fs.writeFileSync(path.join(bundle,'motion',id+'.bin'),packed);
}
async function stage(){
  const index=read(path.join(out,'bodies.json'));
  assert(index.build===BUILD&&inputs.build===BUILD);
  if(splitting){
    assert(part>=0&&part<count&&count<17);
    for(const folder of [cache,assets])fs.mkdirSync(folder,{recursive:true});
    for(const name of fs.readdirSync(baseCache))if(/^\d+\.webp$/.test(name)){
      const file=path.join(cache,name);
      if(!fs.existsSync(file))fs.copyFileSync(path.join(baseCache,name),file);
    }
  }
  const source=await openLocal();
  const attach=await createAttacher(source,{scan:inputs,clothes,embedded:true,singleBack:true});
  const issues={},seen=new Map();
  const selection=rows.filter((r,i)=>(!splitting||i%count===part)&&known.has(r.itemId)&&!index.items[r.itemId]&&
    (!process.argv.includes('--focus')||focus.has(r.itemId)));
  const tags={};
  for(const row of selection){
    const id=row.itemId,gear=clothes.items[id];
    assert(gear&&Number.isSafeInteger(gear.layer)&&row.source>0);
    tags[id]={id,name:row.name,slot:row.part,source:row.source,inventory:row.inventory,layer:gear.layer,base:false};
  }
  for(const character of index.characters){
    const {id,raceId,sex,equipment,hiddenSlots}=character,ch=modelFor(id);
    const {model,bones,load}=await body(source,ch);
    const {meta,weights}=readMotion(id);
    assert.equal(meta.bones.length,bones.length);
    const skin=bindings(bones),collections=new Map();
    const layout=clothes.layouts[ch.layoutId];
    const available=new Set(character.sections.map(s=>s.geo));
    for(const item of selection){
      const {itemId,part}=item,row=clothes.items[itemId];
      if(hiddenSlots.includes(part))continue;
      try {
        const args={model,raceId,sex,itemId,modelFallback:ch.modelFallback};
        let covered=false;
        args.sections=config=>{
          const related=siblings.get(itemId);
          if(related&&coveredBySet(config,related,byId,clothes)){covered=true;return null}
          return allowedSections(config);
        };
        const groups=await attach(args);
        if(!groups.length&&item.models.length&&!covered)throw Error('missing model');
        const layers=[];
        for(const {fileId,section} of wearableLayers(item,row,groups,ch)){
          // Section 8 is an extra accessory patch on the Pandaren layouts
          // 129/130. Other bodies have no destination for this patch. Never
          // skip a required leg map or an unresolved colour variant.
          if(section===8&&!layout.sections[8]&&row.part==='腿部'&&
              [5,6].every(n=>row.sections.some(s=>s.section===n)))continue;
          if(!layout.sections[section])throw Error('missing texture section '+section);
          const {x,y,w,h}=layout.sections[section];
          layers.push({file:await texture(source,fileId,assets),rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height]});
        }
        const shapes=row.geosets.filter(g=>available.has(g));
        const cape=!groups.length&&row.capeFileId?await texture(source,row.capeFileId,assets):null;
        if(cape&&!shapes.some(g=>Math.floor(g/100)===15))throw Error('cape shape missing');
        if(!groups.length&&!layers.length&&!cape)throw Error('no garment');
        let mesh=null;
        if(groups.length){
          if(groups.some(g=>g.attachmentId!=null&&!meta.points[g.attachmentId]))throw Error('missing anchor');
          const bytes=await packStaticGroups(source,groups.map(compact),cache);
          const key=sha(bytes);
          mesh=seen.get(key);
          if(!mesh){
            mesh=id+'-'+itemId+'.glb';
            fs.writeFileSync(path.join(assets,mesh),bytes);
            seen.set(key,mesh);
          }
          meta.parts[itemId]=groups.flatMap(g=>{
            if(g.attachmentId==null){
              if(!collections.has(g.modelId))collections.set(g.modelId,new Set());
              const used=collections.get(g.modelId);
              for(const p of g.parts)for(const v of p.indices)used.add(v);
            }
            return g.parts.map(()=>g.attachmentId);
          });
        }
        equipment[itemId]={layers,mesh,cape,shapes,hide:attach.hideGroups(args)};
      }catch(e){
        if(e instanceof TypeError||e instanceof ReferenceError||['ENOSPC','EACCES','EPERM'].includes(e.code))throw e;
        (issues[itemId]||=[]).push([id,e.message.split('\n')[0]]);
      }
    }
    for(const [key,used] of collections)skin.add(await load(key),null,used);
    if(splitting) {
      fs.writeFileSync(path.join(work,id+'.bin'),skin.pack());
      json(path.join(work,id+'.json'),{parts:meta.parts,equipment});
    }else writeMotion(id,meta,weights,skin.pack());
    console.log(id,Object.keys(equipment).length,'ready',seen.size,'meshes',Object.keys(issues).length,'missing');
  }
  if(splitting)return json(path.join(work,'results.json'),{tags,issues});
  finish(index,tags,issues);
}
// These two late alias matches belong to the same client build but were
// verified separately. Pull in only their pure atlas entries. In particular
// never replace the new bodies or bindings with the previous full index.
const cloaks=path.join(out,'../matched17/cloaks/wardrobe');
function appendCloaks(index,added){
  const source=read(path.join(cloaks,'index.json'));
  assert.equal(source.build,BUILD);
  for(const id of [190428,190857]){
    const offer=source.offers.find(o=>o.id===id);
    assert.deepEqual(offer.items,[id]);
    assert(!index.items[id]&&source.items[id].slot==='背部');
    for(const c of index.characters){
      const eq=source.characters.find(ch=>ch.id===c.id).equipment[id];
      assert(eq.cape&&!eq.mesh&&!eq.layers.length&&eq.shapes.length&&
        eq.shapes.every(g=>c.sections.some(s=>s.geo===g)));
      c.equipment[id]=eq;
    }
    index.items[id]=source.items[id];
    index.offers.push(offer);
    added.push(id);
  }
}
function finish(index,tags,issues){
  // A missing mesh may restrict one body without invalidating others.
  // Missing equipment unaccounted for by a recorded failure is an export
  // error, not an excuse to silently change the compatibility list.
  for(const item of Object.values(tags)){
    const failed=new Set((issues[item.id]||[]).map(([id])=>id));
    const valid=index.characters.filter(c=>c.equipment[item.id]||c.hiddenSlots.includes(item.slot));
    assert(valid.every(c=>!failed.has(c.id))&&valid.length+failed.size===index.characters.length,
      'incomplete validation of '+item.id);
    if(failed.size)item.bodies=valid.map(c=>c.id);
  }
  const added=[],audit=[];
  for(const offer of candidates){
    const ids=offer.pieces.map(p=>p.itemId);
    const pieces=ids.map(id=>index.items[id]||tags[id]);
    const applied=new Map();
    for(const item of pieces){
      if(item&&!applied.has(item.slot))applied.set(item.slot,item);
    }
    // The default outfit wears only the first alternative in a slot, just
    // like offerGear(). Other variants carry their own item-level filters.
    const defaults=[...applied.values()];
    const valid=index.characters.filter(c=>defaults.every(x=>!x.bodies||x.bodies.includes(c.id)));
    const supported=valid.length>0&&pieces.every(item=>item&&item.bodies?.length!==0);
    audit.push({id:offer.id,name:offer.name,supported,pieces:ids,available:supported?valid.length:0});
    if(!supported)continue;
    for(const id of ids)if(tags[id])index.items[id]=tags[id];
    const entry={id:offer.id,name:offer.name.replace(/^套装：/,''),items:ids};
    if(valid.length<index.characters.length)entry.bodies=valid.map(c=>c.id);
    index.offers.push(entry);
    added.push(offer.id);
  }
  appendCloaks(index,added);
  for(const ch of index.characters){
    for(const id in ch.equipment)if(!index.items[id])delete ch.equipment[id];
    for(const item of Object.values(index.items)){
      assert.equal(!!ch.equipment[item.id]||ch.hiddenSlots.includes(item.slot),!item.bodies||item.bodies.includes(ch.id));
    }
  }
  save('result.json',{issues,audit});
  json(path.join(bundle,'index.json'),index);
  save('tryOn.json',added);
  console.log('new offers',added.length,'total items',Object.keys(index.items).length);
  for(const id of front)assert(added.includes(id),'sample '+id+' unavailable');
}
function merge(){
  assert(Number.isInteger(count)&&count>0&&count<17);
  const index=read(path.join(out,'bodies.json')),tags={},issues={},files=new Map();
  const folders=Array.from({length:count},(_,i)=>parallelDir(i));
  for(const [worker,dir] of folders.entries()) {
    const result=read(path.join(dir,'results.json'));
    const expected=rows.filter((r,i)=>i%count===worker&&known.has(r.itemId)&&!index.items[r.itemId]);
    assert.equal(Object.keys(result.tags).length,expected.length,dir+' incomplete');
    for(const row of expected) {
      const tag=result.tags[row.itemId];
      assert(tag&&tag.source===row.source&&tag.inventory===row.inventory&&tag.slot===row.part&&tag.name===row.name,
        dir+' stale item '+row.itemId);
    }
    Object.assign(tags,result.tags);
    Object.assign(issues,result.issues);
  }
  for(const c of index.characters) {
    const {id}=c, {meta,weights}=readMotion(id), binding=[];
    for(const dir of folders) {
      const stage=read(path.join(dir,id+'.json'));
      for(const [k,eq] of Object.entries(stage.equipment)) {
        if(!tags[k])continue;
        assert(!c.equipment[k],'duplicate body asset '+c.id+'/'+k);
        c.equipment[k]=eq;
        if(eq.mesh)meta.parts[k]=stage.parts[k];
        for(const file of [eq.mesh,eq.cape,...eq.layers.map(t=>t.file)])if(file)files.set(file,path.join(dir,'assets',file));
      }
      binding.push(fs.readFileSync(path.join(dir,id+'.bin')));
    }
    writeMotion(id,meta,weights,Buffer.concat(binding));
  }
  for(const [file,src] of files){
    const dest=path.join(bodies,file);
    if(!fs.existsSync(dest))fs.linkSync(src,dest);
    else assert.equal(sha(fs.readFileSync(src)),sha(fs.readFileSync(dest)),file);
  }
  finish(index,tags,issues);
}
if(require.main===module){
  if(process.argv[2]==='merge')merge();
  else stage().catch(e=>{console.error(e);process.exitCode=1});
}
