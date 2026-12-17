// Offline audit for this raid only. Compare the actual exported triangles and
// material slots against the active CN client. No writes to the wardrobe.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync} = require('node:zlib');
const {out,base} = require('./build-models.cjs');
const {openLocal,SRC,BUILD} = require('../req231-trading-post/check-client.cjs');
const {readTables} = require('../req229-dressing-room/base-db.cjs');
const {readVariants} = require('../req229-dressing-room/attach.cjs');
const {scan} = require('../req229-dressing-room/clothes.cjs');
const {modelFor} = require('../../scripts/req231-wardrobe-bodies.cjs');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const assets = path.join(out,'wardrobe/assets');
const subset = {1:0,5:2201,10:401,13:0,17:0};

function primitives(file) {
  const raw = fs.readFileSync(file);
  assert.equal(raw.toString('ascii',0,4),'glTF');
  const end = 20 + raw.readUInt32LE(12);
  const doc = JSON.parse(raw.toString('utf8',20,end));
  const buffer = raw.subarray(end+8);
  function bytes(index) {
    const {byteOffset=0,byteLength,byteStride} = doc.bufferViews[index];
    assert(!byteStride);
    return buffer.subarray(byteOffset,byteOffset+byteLength);
  }
  function attr(index,kind,components) {
    const a = doc.accessors[index], b = bytes(a.bufferView);
    const t = kind===5123 ? Uint16Array : Float32Array;
    assert.equal(a.componentType,kind);
    return new t(b.buffer,b.byteOffset+(a.byteOffset||0),a.count*components);
  }
  return doc.meshes.flatMap(m=>m.primitives.map(p=>{
    const texture = doc.materials[p.material].pbrMetallicRoughness.baseColorTexture.index;
    const image = doc.textures[texture].extensions.EXT_texture_webp.source;
    return {pos:attr(p.attributes.POSITION,5126,3),uv:attr(p.attributes.TEXCOORD_0,5126,2),
      indices:attr(p.indices,5123,1),image:bytes(doc.images[image].bufferView)};
  }));
}

function verifyBody(db,c) {
  const ch = modelFor(c.id), race = db.ChrRaces.get(c.raceId);
  const mapping = [...db.ChrRaceXChrModel.values()].find(r=>r.ChrRacesID===c.raceId&&r.Sex===c.sex);
  const model = db.ChrModel.get(mapping.ChrModelID);
  const display = db.CreatureDisplayInfo.get(model.DisplayID);
  assert.equal(c.id,c.raceId+'-'+c.sex);
  assert.equal(ch.chrModelId,model.ID);
  assert.equal(ch.modelId,db.CreatureModelData.get(display.ModelID).FileDataID);
  assert.equal(ch.layoutId,model.CharComponentTextureLayoutID);
  for(const kind of ['Model','Texture']) {
    const key = (c.sex?'Female':'Male')+kind+'Fallback';
    const raceId = race[key+'RaceID'], sex = race[key+'Sex'];
    const expected = raceId>0 && (sex===0||sex===1) ? {raceId,sex} : null;
    assert.deepEqual(kind==='Model'?ch.modelFallback:ch.textureFallback,expected);
  }
  assert.equal(!!(race.TransmogrifyDisabledSlotMask & (1<<9)),c.hiddenSlots.includes('手部'));
  return ch;
}

function selectModel(component,variants,c,fallback) {
  const available = component.modelIds.map(id=>variants.getRow(id));
  // This sample has only exact, sex-specific variants. Do not silently
  // choose a generic body, opposite sex, or the first model in the group.
  for(const pair of [c,fallback].filter(Boolean)) {
    const rows = available.filter(v=>v.raceId===pair.raceId&&v.sex===pair.sex&&v.classId===0&&v.side===-1);
    if(!rows.length) continue;
    assert.equal(rows.length,1);
    assert.equal(rows[0].sex,c.sex);
    return {id:rows[0].ID,shared:pair!==c};
  }
  throw Error('Missing compatible model for '+c.id);
}

function verifyLayers(c,ch,details,item,eq) {
  assert.equal(eq.layers.length,item.sections.length);
  const layout = details.layouts[ch.layoutId];
  for(const [k,{section,variants}] of item.sections.entries()) {
    const matches = variants.filter(t=>!t.race&&!t.classId&&(t.gender===c.sex||t.gender===3));
    assert.equal(matches.length,1);
    const {x,y,w,h} = layout.sections[section];
    const file = 't-'+matches[0].fileId+'.webp';
    assert.deepEqual(eq.layers[k],{file,rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height]});
    assert(fs.statSync(path.join(assets,file)).size>0);
  }
}

// Compare vertices in triangle order, not by compacted buffer index.
// Only the rigid helmet uses the model-space origin of attachment 11.
function verifyMesh(file,chunk,delta,texture) {
  const [mesh,...extra] = primitives(file);
  assert(!extra.length && mesh.indices.length===chunk.indices.length);
  assert(mesh.image.equals(fs.readFileSync(path.join(out,'cache',texture+'.webp'))));
  for(let k=0;k<mesh.indices.length;k++) {
    const src=chunk.indices[k], dst=mesh.indices[k];
    for(let axis=0;axis<3;axis++) {
      const pos=chunk.model.vertices[src*3+axis]+delta[axis];
      assert(Math.abs(pos-mesh.pos[dst*3+axis])<1e-6,'Position mismatch '+file);
    }
    const u=chunk.model.uv[2*src], v=chunk.model.uv[2*src+1];
    assert(Math.abs(u-mesh.uv[2*dst])<1e-6 && Math.abs(1-v-mesh.uv[2*dst+1])<1e-6,'UV mismatch '+file);
  }
  return mesh.indices.length/3;
}

// Count mane triangles with edges crossing the hood in the bind pose. This
// deliberately does not claim that every animation or hairstyle is clip-free.
function crossings(T,mane,hood) {
  const ray=new T.Ray(), point=new T.Vector3();
  function triangles({pos,indices}) {
    const list=[];
    for(let k=0;k<indices.length;k+=3) {
      const v=[0,1,2].map(j=>new T.Vector3().fromArray(pos,indices[k+j]*3));
      list.push({v,box:new T.Box3().setFromPoints(v)});
    }
    return list;
  }
  function intersects({v},target) {
    for(let i=0;i<3;i++) {
      ray.origin.copy(v[i]);
      ray.direction.subVectors(v[(i+1)%3],v[i]);
      const length=ray.direction.length();
      ray.direction.normalize();
      if(!ray.intersectTriangle(...target.v,false,point)) continue;
      const at=point.distanceTo(ray.origin);
      if(at>length*1e-5 && at<length*(1-1e-5)) return true;
    }
    return false;
  }
  const helmet=triangles(hood);
  return triangles(mane).filter(m=>helmet.some(h=>m.box.intersectsBox(h.box)&&
    (intersects(m,h)||intersects(h,m)))).length;
}

async function auditMane(index,rows) {
  const T=await import('../../js/vendor/three-r180/three.core.js');
  const {applyFit}=await import('./fit.js');
  const helmets=rows.filter(r=>r.inv===1).map(r=>r.itemId);
  for(const c of index.characters) {
    if(c.raceId!==22) {
      assert.equal(applyFit(null,null,c,helmets),undefined);
      continue;
    }
    const expected=c.sex?[117,75]:[56,0];
    for(const custom of [false,true]) {
      const dir=path.join(base,'wardrobe/assets',custom?'custom':'');
      const sections=custom?read(path.join(dir,c.id+'.json')).sections:c.sections;
      const meshes=primitives(path.join(dir,c.id+'.glb'));
      const body={traverse:fn=>meshes.forEach(({pos,indices},index)=>fn({isMesh:true,userData:{index},
        geometry:{attributes:{position:{array:pos,itemSize:3}},index:{array:indices}}}))};
      const i=sections.findIndex(s=>s.geo===0&&s.type===8);
      const mane=meshes[i], ids=new Set(mane.indices), original=mane.pos.slice();
      for(const [k,m] of meshes.entries()) {
        if(k===i||m.pos.byteOffset!==mane.pos.byteOffset) continue;
        assert(!m.indices.some(j=>ids.has(j)),'Mane shares vertices with a different body part');
      }
      assert.equal(applyFit(body,sections,c,[rows.find(r=>r.inv===5).itemId]),undefined);
      for(const key of helmets) {
        const [hood]=primitives(path.join(assets,c.equipment[key].mesh));
        assert.equal(crossings(T,mane,hood),expected[0]);
        const reset=applyFit(body,sections,c,[key]);
        assert.equal(typeof reset,'function');
        for(let j=0;j<original.length;j++) {
          if(mane.pos[j]!==original[j]) assert(j%3===1 && ids.has((j-1)/3) && mane.pos[j]<original[j]);
        }
        assert.equal(crossings(T,mane,hood),expected[1]);
        reset();
        assert.deepEqual(mane.pos,original);
      }
      console.log(c.id,custom?'custom':'base',helmets.length,'colours, bind crossings',expected,'reset OK');
    }
  }
}

async function audit() {
  const rows=read(path.join(out,'variants.json')), index=read(path.join(out,'wardrobe/index.json'));
  assert.equal(index.build,BUILD);
  assert.equal(new Set(index.characters.map(c=>c.id)).size,52);
  assert.equal(rows.length,24);
  await auditMane(index,rows);
  if(process.argv.includes('--mane-only')) return;
  const source=await openLocal(), db=await readTables(source), variants=await readVariants(source);
  const details=await scan({source,rows:rows.filter(r=>![13,17].includes(r.inv))});
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const cache=new Map();
  async function chunk(id,group) {
    const key=id+'-'+group;
    if(cache.has(key)) return cache.get(key);
    const model=new M2(await source.getFile(id,false,true,false));
    await model.load();
    const skin=await model.getSkin(0);
    const chunks=skin.textureUnits.filter(t=>model.materials[t.materialIndex].blendingMode<2)
      .map(t=>skin.subMeshes[t.skinSectionIndex]).filter(s=>s.submeshID===group&&s.triangleCount);
    if(group!=null) assert.equal(chunks.length,1,key);
    const indices=chunks.flatMap(sub=>Array.from(skin.triangles.slice(sub.triangleStart,sub.triangleStart+sub.triangleCount),i=>skin.indices[i]));
    const data={model,indices};
    cache.set(key,data);
    return data;
  }
  let triangles=0, layers=0, blocked=0, valid=0;
  const bySlot={};
  for(const row of rows.filter(r=>[13,17].includes(r.inv))) {
    const [component]=row.models;
    assert.equal(component.modelIds.length,1);
    const part=await chunk(component.modelIds[0],0);
    triangles+=verifyMesh(path.join(out,'models',row.itemId+'.glb'),part,[0,0,0],component.textureIds[0]);
  }
  for(const c of index.characters) {
    const ch=verifyBody(db,c);
    const raw=gunzipSync(fs.readFileSync(path.join(out,'wardrobe/motion',c.id+'.bin')));
    const rig=JSON.parse(raw.toString('utf8',4,4+raw.readUInt32LE(0)));
    const custom=read(path.join(base,'wardrobe/assets/custom',c.id+'.json'));
    const {model}=await chunk(ch.modelId,null);
    const skin=await model.getSkin(0);
    const all=new Set(skin.subMeshes.filter(s=>s.triangleCount).map(s=>s.submeshID));
    for(const row of rows) {
      const {itemId,inv,part}=row;
      if([13,17].includes(inv)) {
        assert(rig.points[1]&&rig.clips.grip);
        valid++;
        continue;
      }
      const eq=c.equipment[itemId], item=details.items[itemId];
      const slot=bySlot[part]||={native:0,shared:0,atlasOnly:0};
      if(c.hiddenSlots.includes(part)) {
        assert(c.raceId===37&&inv===10&&!eq);
        blocked++;
        continue;
      }
      assert(eq && index.items[itemId].bodies.includes(c.id));
      const shapes=item.geosets.filter(g=>all.has(g));
      assert.deepEqual(eq.shapes,shapes,c.id+' / '+itemId);
      for(const geo of shapes) assert(custom.sections.some(s=>s.geo===geo));
      verifyLayers(c,ch,details,item,eq);
      layers+=eq.layers.length;
      if(inv===1) {
        assert.deepEqual(item.helmetVis,[446,447]);
        assert.deepEqual(eq.hide,details.helmetRules[item.helmetVis[c.sex]][c.raceId]);
        assert.deepEqual(rig.parts[itemId],[11]);
        if(c.raceId===35) assert(!eq.hide.includes(2));
        if([6,28].includes(c.raceId)) assert(!eq.hide.includes(24));
      }
      valid++;
      if(inv===7) {
        assert(!eq.mesh&&!row.models.length);
        assert.deepEqual(item.sections.map(s=>s.section),[5,6]);
        slot.atlasOnly++;
        continue;
      }
      const [component]=row.models;
      const match=selectModel(component,variants,c,ch.modelFallback);
      slot[match.shared?'shared':'native']++;
      const modelPart=await chunk(match.id,subset[inv]);
      const delta=inv===1?rig.points[11].slice(1):[0,0,0];
      triangles+=verifyMesh(path.join(assets,eq.mesh),modelPart,delta,component.textureIds[0]);
    }
  }
  assert.equal(valid,1240);
  assert.equal(blocked,8);
  console.log({build:BUILD,valid,blocked,triangles,layers,bySlot});
}

if(require.main===module) audit().catch(error=>{console.error(error);process.exitCode=1;});
