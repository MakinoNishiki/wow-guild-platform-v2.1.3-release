// REQ-231. Offline CN retail only. --write puts the validated GLBs and manifest
// in the external preview folder. Neither hotfixes nor availability are inferred.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {openLocal, SRC, BUILD} = require('./check-client.cjs');
const {vendorIndex, sameType, months} = require('./history-icons.cjs');
const {folder, models} = require('./models.cjs');
const out = path.join(folder,'history-creatures');
const cache = path.join(out,'texture');
const write = process.argv.includes('--write');
// Reviewed M2s where an additive pass draws real body geometry, not a flare
// billboard. Retain those parts with their own alpha in the static preview.
const additiveBody = new Set([3747331,4777667,4631092,7851766,326934,1367053,796750]);

// [WDC5 layout, ID column (-1 for external), count, named columns, array sizes,
//  relationship]. Only these columns enter the join. Check against all five
// existing December displays below before exporting any historical products.
const layouts = {
  ItemXItemEffect: ['96F083AD',-1,1,{0:'effect'},null,'item'],
  ItemEffect: ['4CA77678',-1,9,{6:'spell'}],
  Mount: ['E4B71B79',3,13,{0:'name',7:'spell'}],
  MountXDisplay: ['C05B05EF',-1,3,{0:'display',1:'condition'},null,'mount'],
  BattlePetSpecies: ['589BE282',2,12,{3:'creature',4:'spell'}],
  Creature: ['6E14C900',-1,11,{0:'name',8:'displays'},{8:4,9:4,10:3}],
  CreatureXDisplayInfo: ['2EA19FCF',-1,5,{0:'display'},null,'creature'],
  CreatureDisplayInfo: ['7275F5F6',0,28,{1:'model',7:'extra',27:'colors'},{27:4}],
  CreatureModelData: ['0F5449F8',-1,34,{2:'file',18:'geo'},{0:6,33:2}],
  CreatureDisplayInfoGeosetData: ['5E539080',-1,2,{0:'index',1:'value'},null,'display']
};

async function tables(source) {
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const types = require(path.join(SRC,'db/FieldType.js'));
  const files = new Map(require('../../scripts/decor/out/room-data/manifest.json').map(t=>[t.tableName,t.db2FileDataID]));
  source.getVirtualFileByName = name => source.getFile(files.get(path.basename(name,'.db2')),true,true,false);
  const db = {};
  for (const [name,[hash,id,n,columns,arrays,rel]] of Object.entries(layouts)) {
    const r = new WDC('DBFilesClient/'+name+'.db2');
    r.loadSchema = async actual => {
      assert.equal(actual.toUpperCase(),hash,'Changed layout '+name);
      r.idField = 'ID';
      if (id<0) r.schema.set('ID',types.NonInlineID);
      for (let i=0; i<n; i++) {
        const key = id===i ? 'ID' : columns[i] || 'unused'+i;
        const len = arrays?.[i];
        r.schema.set(key,key==='name' ? types.String : len ? [types.UInt32,len] : types.UInt32);
      }
      if (rel) r.schema.set(rel,types.Relation);
    };
    await r.parse();
    db[name] = r.getAllRows();
  }
  return db;
}

function unique(values, reason) {
  const ids = new Set(values);
  if (ids.size!==1) throw Error(reason+' ('+ids.size+')');
  return [...ids][0];
}

function resolve(db,id,type,variant) {
  const spells = new Set();
  for (const link of db.ItemXItemEffect.values()) {
    if (link.item===id) spells.add(db.ItemEffect.get(link.effect)?.spell);
  }
  spells.delete(undefined);
  const isMount = type==='坐骑';
  const list = isMount ? db.Mount : db.BattlePetSpecies;
  const entry = unique([...list.values()].filter(x=>spells.has(x.spell)),'unresolved-summon');
  const links = isMount ? [...db.MountXDisplay.values()].filter(x=>x.mount===entry.ID)
    : [...db.CreatureXDisplayInfo.values()].filter(x=>x.creature===entry.creature);
  if (variant) {
    assert(isMount && links.some(x=>x.display===variant.display && x.condition===variant.condition),
      'unknown conditional appearance');
  } else if (isMount && links.length && links.every(x=>x.condition)) {
    throw Error('conditional-mount: '+links.map(x=>x.display+'@'+x.condition).join(','));
  }
  const display = variant ? variant.display : unique(links.map(x=>x.display),'unresolved-display');
  if (!isMount) {
    const ids = db.Creature.get(entry.creature)?.displays || [];
    assert.equal(unique(ids.filter(Boolean),'pet-variants'),display,'pet-display-mismatch');
  }
  const appearance = db.CreatureDisplayInfo.get(display);
  assert(appearance && !appearance.extra,'missing-or-composite-display');
  const model = db.CreatureModelData.get(appearance.model);
  assert(model?.file,'missing-model');
  // Same geoset selection as the local wow.export DBCreatures and tab_creatures.
  const sections = model.geo ? [...db.CreatureDisplayInfoGeosetData.values()]
    .filter(x=>x.display===display).map(x=>(x.index+1)*100+x.value) : null;
  const look = {id,spell:entry.spell,entry:entry.ID,display,modelId:model.file,colors:appearance.colors,sections};
  if (variant) {
    look.approximation = 'conditional-appearance';
    look.variants = links.map(x=>[x.display,x.condition]);
  }
  return look;
}

async function geometry(source, look) {
  const M2 = require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const model = new M2(await source.getFile(look.modelId,false,true,false));
  await model.load();
  const skin = await model.getSkin(0);
  const parts = [];
  // Two spectral mounts use only additive passes. Their own textures have
  // alpha, so the static viewer can retain transparency without the glow.
  const spectral = additiveBody.has(look.modelId) ||
    skin.textureUnits.every(u=>model.materials[u.materialIndex].blendingMode===4);
  if (spectral) look.approximation = 'alpha-without-additive-glow';
  const {colors,sections} = look;
  for (const [i,section] of skin.subMeshes.entries()) {
    const {submeshID:geo,triangleStart:start,triangleCount:count} = section;
    if (!count) continue;
    // CN 12.1.7.71423. The first 13 sections are spawn effects around
    // the pet. In the bind pose they dwarf the actual body (sections 13–17).
    if (look.modelId===5770793 && i<13) {
      assert.equal(skin.subMeshes.length,18);
      look.approximation='skip-spawn-effects';
      continue;
    }
    if (sections ? geo>0 && geo<900 && !sections.includes(geo) : geo%10!==0 && geo%100!==1) continue;
    let base = false;
    for (const unit of skin.textureUnits.filter(u=>u.skinSectionIndex===i)) {
      const slot = model.textureCombos[unit.textureComboIndex];
      const kind = model.textureTypes[slot];
      const blend = model.materials[unit.materialIndex].blendingMode;
      // Alpha-blended body parts (e.g. the flying fox) matter. Additive effects
      // have no glTF equivalent in the current static viewer.
      if (blend>2 && !(spectral && blend===4)) continue;
      // The crab applies its colour as an alpha overlay over layer 0.
      if (base && !(unit.materialLayer===1 && blend===2 && kind>=11 && kind<=14)) continue;
      const id = kind===0 ? model.textures[slot].fileDataID : colors[kind-11];
      // Only the two translucent effect passes of this mount have an
      // unbound texture slot. A missing body texture remains a hard failure.
      if (look.modelId===985565 && (i===2||i===4) && !id && kind===11 && blend===2) {
        look.approximation='skip-empty-vfx';
        continue;
      }
      assert(id,'missing-texture');
      const indices = skin.triangles.slice(start,start+count).map(n=>skin.indices[n]);
      assert(indices.length===count && count%3===0,'invalid-skin');
      const glow = blend===2 && [155,159].includes(unit.shaderID) && unit.textureCount===2;
      parts.push({id,blend:blend===4 ? 2 : blend,indices,glow});
      base = true;
    }
  }
  assert(parts.length,'additive-only');
  if (colors.some(Boolean)) assert(parts.some(p=>colors.includes(p.id)),'variant-not-applied');
  look.textures = [...new Set(parts.map(p=>p.id))];
  if (parts.some(p=>p.glow)) look.approximation = 'static-emission-in-place-of-reflection';
  return {vertices:model.vertices,normals:model.normals,uv:model.uv,parts};
}

// Diffuse_Env_Env + Mod_Add[NA] uses reflections which the static viewer
// cannot reproduce. Approximate with self-lit client textures on those parts
// only, leaving the original alpha, material base colour and mesh untouched.
function staticGlow(glb,parts) {
  if (!parts.some(p=>p.glow)) return glb;
  const bin = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8',20,bin));
  assert.equal(doc.materials.length,parts.length);
  doc.extensionsUsed.push('KHR_materials_emissive_strength');
  for (const [i,part] of parts.entries()) {
    if (!part.glow) continue;
    const material = doc.materials[i];
    material.emissiveTexture = material.pbrMetallicRoughness.baseColorTexture;
    material.emissiveFactor = [1,1,1];
    material.extensions = {KHR_materials_emissive_strength:{emissiveStrength:6}};
  }
  const json = Buffer.from(JSON.stringify(doc));
  const length = Math.ceil(json.length/4)*4;
  const result = Buffer.concat([glb.subarray(0,20),json,Buffer.alloc(length-json.length,32),glb.subarray(bin)]);
  result.writeUInt32LE(result.length,8);
  result.writeUInt32LE(length,12);
  return result;
}

function publish(name,data) {
  const file = path.join(out,name);
  if (fs.existsSync(file) && fs.readFileSync(file).equals(data)) return;
  const tmp = file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,data,{flag:'wx'});
  fs.renameSync(tmp,file);
  assert(fs.readFileSync(file).equals(data));
}

async function exportOne(source,db,id,type) {
  const look = resolve(db,id,type);
  const group = await geometry(source,look);
  if (write) {
    const {packStaticGroups} = require('../../scripts/decor/export_catalog_models.cjs');
    const glb = staticGlow(await packStaticGroups(source,[group],cache),group.parts);
    assert(glb.toString('ascii',0,4)==='glTF' && glb.readUInt32LE(8)===glb.length);
    publish(id+'.glb',glb);
    look.bytes = glb.length;
    look.sha256 = crypto.createHash('sha256').update(glb).digest('hex');
  }
  return look;
}

async function main() {
  const source = await openLocal();
  const vendor = await vendorIndex(source);
  const db = await tables(source);
  const current = new Map();
  for (const [id,display,file,colors] of models) {
    if (!colors) continue;
    const type = require('./data/2026-12.json').items.find(p=>p.id===id).type;
    const look = resolve(db,id,type);
    assert.deepEqual([look.display,look.modelId,look.colors.filter(Boolean)],[display,file,colors]);
    current.set(id,look);
  }
  assert.equal(current.size,5);
  if (write) fs.mkdirSync(cache,{recursive:true});
  const rows = [], audit = [], seen = new Map();
  for (const month of months) {
    const data = require('./data/'+month+'.json');
    assert.equal(data.month,month);
    for (const [index,item] of data.items.entries()) {
      const {name,type} = item;
      if (!['坐骑','宠物'].includes(type)) continue;
      const record = {month,index,name,type};
      audit.push(record);
      try {
        const matches = (vendor.get(name)||[]).filter(c=>sameType(type,c));
        const id = unique(matches.map(x=>x.item.ID),'unresolved-vendor-item');
        record.id = id;
        if (item.id) {
          assert(item.id===id && current.has(id),'existing-id-mismatch');
          record.status = 'existing';
          continue;
        }
        if (!seen.has(id)) seen.set(id,current.get(id) || await exportOne(source,db,id,type));
        const {modelId} = seen.get(id);
        rows.push({...record,modelId});
        record.status = 'ready';
      } catch (error) {
        record.status = error.message;
        console.warn(month,index,name,record.status);
      }
    }
  }
  assert(rows.some(r=>r.id===212228 && r.modelId===5479346),'Check flying fox');
  const looks = [...seen.values()];
  if (write) {
    // A broken local cache or toolchain must not publish a partial replacement
    // for the three reviewed editions. Only conditioned mounts are expected.
    const failed = audit.filter(r=>!['ready','existing'].includes(r.status) && !r.status.startsWith('conditional-mount:'));
    assert(!failed.length,'Unexpected extraction failures: '+failed.map(r=>r.name).join(', '));
    publish('audit.json',Buffer.from(JSON.stringify({build:BUILD,rows:audit,looks})));
    publish('map.json',Buffer.from(JSON.stringify({build:BUILD,rows})));
  }
  console.log(rows.length,'historical listings,',seen.size,'distinct products,',audit.length,'total checks');
}
module.exports={tables,resolve,geometry,staticGlow};
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1});
