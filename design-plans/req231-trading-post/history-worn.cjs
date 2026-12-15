// Offline static fitting samples. Run history-outfits.cjs --write first.
// Reuse the human body 1 mesh, bind-pose attachments and diffuse atlas from
// the existing fitting room. An unresolved item invalidates the whole offer.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {openLocal, BUILD, SRC} = require('./check-client.cjs');
const {root,publish} = require('./history-outfits.cjs');
const {createAttacher} = require('../req229-dressing-room/attach.cjs');
const {target,resolve} = require('../req229-dressing-room/clothes.cjs');
const {bodyGroup,compact,packStaticGroups} = require('../req229-dressing-room/mesh.cjs');
const {applyFace} = require('../req229-dressing-room/face.cjs');
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
const cache = path.join(root,'texture');
const write = process.argv.includes('--write');

// 12.1.7 wearable exceptions. Only accept a single section ID on the human
// variant, verified against its SKIN. Shared multi-part meshes use the normal
// slot selection; an unknown region never falls back to the entire model.
function allowedSections({row,display,skin,type,standard}) {
  const ids = new Set(skin.subMeshes.filter(s=>s.triangleCount).map(s=>s.submeshID));
  if (ids.size===1) {
    if (type===1 && row.part==='腕部' && ids.has(2301)) return [2301];
    if (type===0 && row.part==='头部' && ids.has(2701) && display.attachmentGeosets.includes(2701)) return [2701];
  }
  return standard;
}

// A garment can reference a shared collection model although all its submeshes
// belong to other pieces. Permit an atlas-only piece iff every nonempty region
// of that exact model and colour will be drawn elsewhere in the same outfit.
function coveredBySet({row,display,skin,type,standard},fit,items,clothes) {
  if (type!==1 || !display.sections.length || row.models.length!==1) return false;
  const regions = skin.subMeshes.filter(s=>s.triangleCount).map(s=>s.submeshID);
  if (!regions.length || regions.some(id=>standard.includes(id))) return false;
  const [model] = row.models;
  const drawn = new Set();
  for (const id of fit) {
    const sibling = items.get(id);
    if (!sibling || sibling===row || sibling.models.length!==1) continue;
    const [other] = sibling.models;
    const gear = clothes.items[id];
    if (gear.modelTypes[other.slot]===1 && other.modelResourceId===model.modelResourceId &&
        other.materialResourceId===model.materialResourceId) {
      for (const geo of gear.attachmentGeosets) drawn.add(geo);
    }
  }
  return regions.every(id=>drawn.has(id));
}

async function fitter(source,data,outputDir=root,body=0) {
  const cache = path.join(outputDir,'texture');
  const base = read(path.join(path.dirname(target),'base.json'));
  const start = read(target);
  const {clothes,rows} = data;
  for (const b of [data, clothes, start, base]) assert.equal(b.build,BUILD);
  for (const id of Object.values(start.defaults)) {
    assert(start.items[id].base);
    clothes.items[id] = start.items[id];
  }
  const ch = base.characters.find(c=>c.raceId===1 && c.sex===body);
  const {raceId,sex} = ch;
  const layout = clothes.layouts[ch.layoutId];
  assert.deepEqual({width:layout.width,height:layout.height},ch.materials[1]);
  const M2 = require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const model = new M2(await source.getFile(ch.modelId,false,true,false));
  await model.load();
  await applyFace(source,model,ch);
  const skin = await model.getSkin(0);
  const available = new Set(skin.subMeshes.filter(s=>s.triangleCount).map(s=>s.submeshID));
  const items = new Map(rows.map(r=>[r.itemId,r]));
  const options = {scan:{build:BUILD,rows},clothes,embedded:true,singleBack:true};
  const attach = await createAttacher(source,options);
  const hasModel = new Set(rows.filter(r=>r.models.length).map(r=>r.itemId));
  return async offer=>{
    const chosen = offer.selection || offer.pieces;
    const parts = new Set(chosen.map(p=>p.part));
    const ids = chosen.map(p=>p.itemId);
    const covered = new Set();
    const chooseSections = config=>{
      if (offer.setId && coveredBySet(config,ids,items,clothes)) {
        covered.add(config.row.itemId);
        return null;
      }
      return allowedSections(config);
    };
    const fit = ids.slice();
    if (!parts.has('胸部') && !parts.has('衬衣')) fit.push(start.defaults.shirt);
    if (!parts.has('腿部')) fit.push(start.defaults.pants);
    const item = id=>clothes.items[id];
    fit.sort((a,b)=>item(a).layer-item(b).layer);
    const groups = [], hidden = new Set(), overrides = new Map();
    const textures = ch.textures.slice();
    let cape;
    for (const itemId of fit) {
      const row = item(itemId);
      assert(row.slot && Number.isInteger(row.layer),'unknown-slot');
      const opts = {itemId,model,raceId,sex,modelFallback:ch.modelFallback,sections:chooseSections};
      const attachments = await attach(opts);
      if (hasModel.has(itemId)) assert(attachments.length || covered.has(itemId),'missing-attachment');
      groups.push(...attachments.map(compact));
      for (const g of attach.hideGroups(opts)) hidden.add(g);
      for (const g of row.geosets) if (available.has(g)) overrides.set(Math.floor(g/100),g);
      const layers = resolve(clothes,itemId,raceId,sex,ch.textureFallback?.raceId);
      for (const {section,fileId} of layers) {
        const rect = layout.sections[section];
        assert(rect,'missing-body-region');
        textures.push({type:1,fileId,...rect,blend:1});
      }
      if (row.slot===15 && !attachments.length) {
        assert(row.capeFileId && overrides.has(15),'missing-cape');
        cape = row.capeFileId;
      }
      assert(attachments.length || layers.length || (row.slot===15 && cape),'empty-item');
    }
    const visible = new Set(ch.geosets);
    for (const geo of visible) if (hidden.has(Math.floor(geo/100)) || overrides.has(Math.floor(geo/100))) visible.delete(geo);
    for (const [family,geo] of overrides) if (!hidden.has(family)) visible.add(geo);
    if (hidden.has(7) && available.has(701)) visible.add(701);
    visible.add(0);
    if (covered.size) offer.sharedMeshAtlasOnly = [...covered];
    if (!write) return;
    const sections = [];
    const group = await bodyGroup(source,{...ch,textures},model,visible,new Set(),cache,new Map(),sections);
    assert(sections.some(s=>s.geo===0 && s.type===1),'missing-base-body');
    assert.equal(sections.some(s=>s.type===2),!!cape,'inconsistent-cape');
    sections.forEach((s,i)=>{ if (s.type===2) group.parts[i].id=cape; });
    const bytes = await packStaticGroups(source,[group,...groups],cache);
    assert(bytes.toString('ascii',0,4)==='glTF' && bytes.readUInt32LE(8)===bytes.length);
    const dest = path.join(outputDir,offer.id+'.glb'), tmp = dest+'.'+process.pid+'.tmp';
    if (!fs.existsSync(dest) || !fs.readFileSync(dest).equals(bytes)) {
      fs.writeFileSync(tmp,bytes,{flag:'wx'});
      fs.renameSync(tmp,dest);
    }
    offer.bytes = bytes.length;
    offer.sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  };
}

function snapshot({offers,entries}) {
  const byId = new Map(offers.map(o=>[o.id,o]));
  const rows = [], counts = {};
  for (const row of entries) {
    const offer = byId.get(row.id);
    const status = offer.ready ? 'ready' : offer.reason || 'pending';
    counts[status] = (counts[status]||0)+1;
    if (!offer.ready) continue;
    const chosen = offer.selection || offer.pieces;
    const items = chosen.map(p=>p.itemId);
    const back = chosen.length===1 && chosen[0].part==='背部';
    const variant = row.clientType ? '月单标为'+row.type+'，按国服客户端的'+row.clientType+'展示。' : offer.variant;
    rows.push({...row,items,back,variant});
  }
  if (write) {
    const file = path.join(root,'map.json');
    if (fs.existsSync(file)) {
      const next = new Set(rows.map(r=>[r.month,r.index,r.id].join('/')));
      for (const r of read(file).rows)
        assert(next.has([r.month,r.index,r.id].join('/')),'Previously verified outfit failed: '+r.id);
    }
    publish('audit.json',{build:BUILD,counts,offers,entries});
    publish('map.json',{build:BUILD,rows});
  }
  console.log(counts, 'distinct',offers.filter(o=>o.ready).length);
}

async function main() {
  const data = read(path.join(root,'inputs.json'));
  const source = await openLocal();
  const render = await fitter(source,data);
  if (write) fs.mkdirSync(cache,{recursive:true});
  let n=0;
  for (const offer of data.offers) {
    if (offer.reason==='alternate-parts') {
      // One verified appearance per occupied slot. Preserve all alternatives
      // for the audit and expose an explicit disclosure with every example.
      const groups = [...new Set(offer.pieces.map(p=>p.part))].map(slot=>offer.pieces.filter(p=>p.part===slot));
      const alternatives = groups.filter(g=>g.length>1);
      offer.selection = groups.map(g=>g[0]);
      offer.variant = alternatives.map(([used,...rest])=>'本例佩戴'+used.name+'，另可选'+
        rest.map(p=>p.name).join('、')+'。').join('');
      delete offer.reason;
    }
    if (offer.reason) continue;
    try {
      await render(offer);
      offer.ready = true;
      n++;
    } catch (err) {
      if (err instanceof TypeError || err instanceof ReferenceError || (err.code && err.code!=='ERR_ASSERTION')) throw err;
      offer.reason = err.message.split('\n')[0];
      console.log(offer.id,offer.name,offer.reason);
    }
  }
  assert(n>0);
  snapshot(data);
}
module.exports={fitter,allowedSections,coveredBySet};
if (require.main===module) main().catch(err=>{console.error(err);process.exitCode=1});
