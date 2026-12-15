// Per-body variant geometry and compact choice rules. No player data and
// no network fallback. The default 52 preview bodies stay untouched.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {openLocal,SRC}=require('../req231-trading-post/check-client.cjs');
const {readTables}=require('./base-db.cjs');
const {customization}=require('./avatar-base.cjs');
const {applyFace}=require('./face.cjs');
const {exportBody}=require('./mesh.cjs');
const {dir,output,features,roster}=require('./custom-assets.cjs');

// The orc posture switch is marked 0x20, unlike a normal geometric choice.
// Keep the DB2 IDs in the shared look. The alternate model supplies a rig
// for the same bind pose, so neither posture adds any portrait textures.
function postureFor(ch,db) {
  const slotId=ch.chrModelId===3?24:ch.chrModelId===71?353:null;
  if(!slotId) return;
  const slot=db.ChrCustomizationOption.get(slotId);
  assert.equal(slot.ChrModelID,ch.chrModelId);
  const choices=[...db.ChrCustomizationChoice.values()]
    .filter(c=>c.ChrCustomizationOptionID===slotId)
    .sort((a,b)=>a.OrderIndex-b.OrderIndex);
  assert.deepEqual(choices.map(c=>c.Name_lang),['驼背','直立']);
  const condition=[...db.ChrCustomizationElement.values()].find(e=>e.ChrCustomizationChoiceID===choices[1].ID);
  assert.equal(condition?.ChrCustomizationCondModelID,ch.raceId===2?1:2);
  return {id:slot.ID,name:'站姿',rank:0,initial:choices[0].ID,posture:true,
    choices:choices.map((c,i)=>({id:c.ID,name:i?'直背':'驼背',upright:!!i,rules:[]}))};
}

function catalogFor(ch,db) {
  const slots=[], layers=[], indices=new Map();
  const posture=postureFor(ch,db);
  if(posture) slots.push(posture);
  // Only include collection models present on this body. They have already
  // been checked against the character and its corresponding skeleton.
  const collections=new Map(ch.parts?.map(p=>[p.modelId,new Set(p.geosets)]));
  const shapes=new Set(ch.geosets);
  function layerIndex(layer) {
    const key=JSON.stringify(layer);
    if(!indices.has(key)) indices.set(key,layers.push(layer)-1);
    return indices.get(key);
  }
  function option(o,initial,list,elements,texture) {
    const name=o.Name_lang;
    const choices=[];
    const rank=features.indexOf(name);
    for(const c of [...list].sort((a,b)=>a.OrderIndex-b.OrderIndex)) {
      const base=c.ID===initial.ID;
      if(!base&&(rank===-1||c.Name_lang==='幻化')) continue;
      const rules=[];
      let unsupported=false;
      for(const e of elements(c.ID)) {
        const r={};
        if(e.RelatedChrCustomizationChoiceID) r.when=e.RelatedChrCustomizationChoiceID;
        const part=db.ChrCustomizationSkinnedModel.get(e.ChrCustomizationSkinnedModelID);
        if(part&&part.GeosetID>0) {
          const group=collections.get(part.CollectionsFileDataID);
          if(group) {
            r.part=part.CollectionsFileDataID;
            r.shape=part.GeosetType*100+part.GeosetID;
            group.add(r.shape);
          } else if(!base) unsupported=true;
        }
        const geo=db.ChrCustomizationGeoset.get(e.ChrCustomizationGeosetID);
        if(geo) {
          r.family=geo.GeosetType;
          if(geo.GeosetID>=0) {
            r.shape=geo.GeosetType*100+geo.GeosetID;
            shapes.add(r.shape);
          }
        }
        if(e.ChrCustomizationMaterialID) {
          const t=texture(e.ChrCustomizationMaterialID);
          if(t) r.layer=layerIndex(t);
          else if(t===null) unsupported=true;
        }
        if(r.layer!=null||r.family!=null||r.shape!=null) rules.push(r);
      }
      if(unsupported&&!base) continue;
      const color=c.unused10?.[0];
      const label=c.Name_lang&&!/^New\b/i.test(c.Name_lang)?c.Name_lang:String(c.OrderIndex+1).padStart(2,'0');
      const choice={id:c.ID,name:label,rules};
      if(color&&/色$/.test(name)) choice.color='#'+(color&0xffffff).toString(16).padStart(6,'0');
      choices.push(choice);
    }
    slots.push({id:o.ID,name,rank,initial:initial.ID,choices});
  }
  return {option,slots,layers,shapes,collections};
}

async function run() {
  const source=await openLocal(), db=await readTables(source);
  const describe=customization(db);
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const preview=JSON.parse(fs.readFileSync(path.join(dir,'public','index.json'),'utf8'));
  fs.mkdirSync(output,{recursive:true});
  const cache=path.join(dir,'textures');
  const args=process.argv.slice(2);
  const errors=[];
  for(const ch of roster()) {
    const id=ch.raceId+'-'+ch.sex;
    if(args.length&&!args.includes(id)) continue;
    try {
      const model=new M2(await source.getFile(ch.modelId,false,true,false));
      await model.load();
      await applyFace(source,model,ch);
      const skin=await model.getSkin(0);
      const cat=catalogFor(ch,db);
      const base=describe(db.ChrModel.get(ch.chrModelId),skin.subMeshes.map(s=>s.submeshID),cat);
      assert.deepEqual(base.choiceIds,ch.choiceIds);
      assert.deepEqual(base.textures,ch.textures);
      const parts=[...cat.collections].map(([modelId,set])=>({modelId,geosets:[...set]}));
      const character=preview.characters.find(c=>c.id===id);
      const outfit=new Set(character.sections.map(s=>s.geo));
      const mesh=id+'.glb';
      const file=path.join(output,mesh);
      const sections=await exportBody(source,{...ch,geosets:[...cat.shapes],parts,customParts:true},model,cache,file+'.part',outfit);
      const selectable=new Set(cat.slots.flatMap(s=>s.choices.map(c=>c.id)));
      const used=new Map();
      for(const slot of cat.slots) for(const choice of slot.choices) {
        choice.rules=choice.rules.filter(r=>!r.when||selectable.has(r.when));
        for(const rule of choice.rules) if(rule.layer!=null) {
          if(!used.has(rule.layer)) used.set(rule.layer,used.size);
          rule.layer=used.get(rule.layer);
        }
      }
      const layers=[...used.keys()].map(k=>cat.layers[k]);
      assert(layers.every(t=>fs.existsSync(path.join(output,'t-'+t.fileId+'.webp'))),'Run custom-assets.cjs before exporting');
      const defs={id,mesh:'custom/'+mesh,sections,parts,materials:ch.materials,
        invariant:cat.invariant,slots:cat.slots,layers};
      const manifest=path.join(output,id+'.json');
      fs.writeFileSync(manifest+'.part',JSON.stringify(defs));
      fs.renameSync(file+'.part',file);
      fs.renameSync(manifest+'.part',manifest);
      console.log(id,ch.name,'sections',sections.length,'layers',layers.length);
    } catch(err) {
      console.error(id,ch.name,err);
      errors.push(id);
    }
  }
  assert.deepEqual(errors,[]);
}
if(require.main===module) run().catch(err=>{console.error(err);process.exitCode=1});
