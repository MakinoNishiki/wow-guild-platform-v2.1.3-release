// REQ-231. Offline history scan. --write builds static previews outside the repo.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {SRC, BUILD, openLocal} = require('./check-client.cjs');
const {vendorIndex, sameType, months} = require('./history-icons.cjs');
const {tableReader, resolveDisplays, groupFiles, sampleGeometry, sectionsFor} = require('./scan-appearances.cjs');
const {folder} = require('./models.cjs');
const out = path.join(folder,'history-models');
const cache = path.join(out,'texture');
const write = process.argv.includes('--write');

function catalog(vendor) {
  const audit = [];
  const products = new Map();
  for (const month of months) {
    const data = require('./data/'+month+'.json');
    assert.equal(data.month,month);
    for (const [index, item] of data.items.entries()) {
      if (item.id || (item.image&&['坐骑','宠物'].includes(item.type))) continue;
      const {name,type} = item;
      // The Chinese list groups the crossbow under bows. Check its exact vendor identity.
      const candidates = (vendor.get(name)||[]).filter(r=>sameType(type,r)||
        (name==='被诅咒的黄铜之弩'&&type==='弓'&&r.category===1&&r.item.ID===225993&&
          r.item.ClassID===2&&r.item.SubclassID===18&&r.item.InventoryType===26));
      const ids = [...new Set(candidates.map(c=>c.item.ID))];
      const record = {month,index,name,type,ids};
      audit.push(record);
      if (ids.length!==1) {
        record.status = ids.length ? 'ambiguous-item' : 'no-exact-vendor-item';
        continue;
      }
      record.id = ids[0];
      const entry = candidates[0];
      if (entry.category!==1) {
        record.status = entry.category===8 ? 'set-needs-components' : 'not-equipment';
        continue;
      }
      if (!products.has(record.id)) products.set(record.id, {
        itemId:record.id, parentId:null, name, part:type
      });
    }
  }
  return {audit, products};
}

function publish(name,bytes) {
  const file = path.join(out,name);
  if (fs.existsSync(file) && fs.readFileSync(file).equals(bytes)) return;
  const tmp = file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,bytes,{flag:'wx'});
  fs.renameSync(tmp,file);
  assert(fs.readFileSync(file).equals(bytes));
}

async function geometry(source,c) {
  const M2 = require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const model = new M2(await source.getFile(c.modelId,false,true,false));
  await model.load();
  const skin = await model.getSkin(0);
  const parts = [];
  for (const i of c.previewSections) {
    const section = skin.subMeshes[i];
    if (!section.triangleCount) continue;
    for (const draw of skin.textureUnits.filter(t=>t.skinSectionIndex===i)) {
      const blend = model.materials[draw.materialIndex].blendingMode;
      if (blend>1) continue;
      const slot = model.textureCombos[draw.textureComboIndex];
      const kind = model.textureTypes[slot];
      const id = kind===0 ? model.textures[slot].fileDataID : kind===2 ? c.textureIds[0] : null;
      assert(id,'missing-base-texture');
      const indices = skin.triangles.slice(section.triangleStart,section.triangleStart+section.triangleCount)
        .map(n=>skin.indices[n]);
      assert.equal(indices.length,section.triangleCount,'incomplete-skin');
      parts.push({id,blend,indices});
      break;
    }
  }
  assert(parts.length,'no-base-section');
  if (c.materialResourceId) assert(parts.some(p=>p.id===c.textureIds[0]),'variant-not-applied');
  c.baseTextureId = c.textureIds[0] || parts[0].id;
  return {vertices:model.vertices,normals:model.normals,uv:model.uv,parts};
}

async function render(source,row,seen) {
  if (!row.models.length) return row.status;
  if (row.models.length!==1) return 'multiple-attachments';
  const [c] = row.models;
  if (c.modelIds.length!==1) return c.modelIds.length ? 'body-variants' : 'no-model-file';
  if (c.materialResourceId && c.textureIds.length!==1) return 'unresolved-material';
  const [modelId] = c.modelIds;
  if (!seen.has(modelId)) seen.set(modelId,await sampleGeometry(source,modelId));
  Object.assign(c,seen.get(modelId));
  if (!c.hasSkin) return c.issue || 'no-skin';
  c.previewSections = sectionsFor(row,c);
  if (!c.previewSections.length) return 'requires-body';
  const group = await geometry(source,c);
  if (write) {
    const {packStaticGroups} = require('../../scripts/decor/export_catalog_models.cjs');
    const glb = await packStaticGroups(source,[group],cache);
    assert(glb.toString('ascii',0,4)==='glTF' && glb.readUInt32LE(8)===glb.length);
    publish(row.itemId+'.glb',glb);
    row.bytes = glb.length;
    row.sha256 = crypto.createHash('sha256').update(glb).digest('hex');
  }
  return 'ready';
}

function snapshot(audit,products) {
  const rows = [];
  const counts = {};
  for (const entry of audit) {
    const {month,index,name,type,id} = entry;
    const product = products.get(id);
    if (product) entry.status = product.result || 'pending';
    counts[entry.status] = (counts[entry.status]||0)+1;
    if (entry.status==='ready') rows.push({month,index,name,type,id,modelId:product.models[0].modelId,...(id===225993?{clientType:'弩',variant:'当期清单归在弓类，客户端的物品类型为弩。'}:{})});
  }
  const looks = [...products.values()].filter(p=>p.result==='ready');
  if (write) {
    // A failed export must not silently remove working history previews.
    const old = path.join(out,'map.json');
    if (fs.existsSync(old)) {
      const next = new Set(rows.map(r=>[r.month,r.index,r.id].join('/')));
      for (const r of JSON.parse(fs.readFileSync(old,'utf8')).rows)
        assert(next.has([r.month,r.index,r.id].join('/')),'Previously verified item failed: '+r.id);
    }
    const json = (file,data)=>publish(file,Buffer.from(JSON.stringify({build:BUILD,...data})));
    json('appearances.json',{rows:looks});
    json('audit.json',{counts,rows:audit});
    json('map.json',{rows});
  }
  console.log(counts,'distinct',looks.length);
}

async function main() {
  const source = await openLocal();
  const {audit,products} = catalog(await vendorIndex(source));
  const read = tableReader(source);
  const first = new Set(audit.filter(a=>a.month==='2025-12' && a.index>=14).map(a=>a.id));
  assert.equal(first.size,13);
  const rows = [...products.values()].sort((a,b)=>Number(first.has(b.itemId))-Number(first.has(a.itemId)));
  const components = await resolveDisplays(read,rows);
  const models = groupFiles(await read('ModelFileData'),new Set(components.map(c=>c.modelResourceId)));
  const textures = groupFiles(await read('TextureFileData'),new Set(components.map(c=>c.materialResourceId)),true);
  for (const c of components) {
    c.modelIds = models.get(c.modelResourceId)||[];
    c.variantCount = c.modelIds.length;
    c.textureIds = c.materialResourceId ? textures.get(c.materialResourceId)||[] : [];
  }
  if (write) fs.mkdirSync(cache,{recursive:true});
  const seen = new Map();
  for (const row of rows) {
    try { row.result = await render(source,row,seen); }
    catch (err) {
      if (err.code!=='ERR_ASSERTION') throw err;
      console.error(row.itemId,row.name,err.message);
      row.result = 'geometry-check-failed';
    }
    if (first.has(row.itemId)) assert.equal(row.result,'ready',row.name);
  }
  snapshot(audit,products);
}
module.exports = {catalog,render,publish};
if (require.main===module) main().catch(error=>{console.error(error);process.exitCode=1});
