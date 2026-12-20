// Local REQ-228 effect overlay. Reads the same CN build and variant IDs as
// build-models.cjs. Never change the shop, its motion files or its textures.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { out, guard } = require('./build-models.cjs');
const { BUILD, SRC, openLocal } = require('../req231-trading-post/check-client.cjs');
const { tableReader, groupFiles } = require('../req231-trading-post/scan-appearances.cjs');
const { texture } = require('../req229-dressing-room/mesh.cjs');
const { readVariants, variantFor } = require('../req229-dressing-room/attach.cjs');
const { modelFor } = require('../../scripts/req231-wardrobe-bodies.cjs');
const directory = path.join(out, 'fx');
const read = relative => JSON.parse(fs.readFileSync(path.join(out, relative), 'utf8'));
const round = v => Math.round(v*1e6)/1e6;
const checking = process.argv.includes('--check');
function save(file, value) {
  const bytes = Buffer.from(JSON.stringify(value));
  const dest = path.join(directory,file);
  if (checking) assert(bytes.equals(fs.readFileSync(dest)),file+' differs');
  else fs.writeFileSync(dest,bytes);
}

// Only consume these layouts. Relation keys follow the inline columns.
// https://github.com/wowdev/WoWDBDefs/tree/master/definitions
async function extraTables() {
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const T = require(path.join(SRC,'db/FieldType.js'));
  async function readTable(name, expected, fields) {
    const t = new WDC('DBFilesClient/'+name+'.db2');
    t.loadSchema = async hash => {
      assert.equal(hash.toUpperCase(), expected, name+' layout');
      t.idField = 'ID';
      t.schema.set('ID', T.NonInlineID);
      for (const [field, type] of Object.entries(fields)) t.schema.set(field,type);
    };
    await t.parse();
    return t.getAllRows();
  }
  const materials = await readTable('ItemDisplayInfoModelMatRes','52510D63',{
    resource:T.UInt32, kind:T.UInt32, slot:T.UInt32, display:T.Relation
  });
  const links = await readTable('ItemXItemEffect','96F083AD',{effect:T.UInt32,item:T.Relation});
  const spells = await readTable('ItemEffect','4CA77678',{
    slot:T.UInt8,trigger:T.Int8,charges:T.Int16,cooldown:T.Int32,catCD:T.Int32,
    category:T.UInt16,spell:T.Int32,spec:T.UInt16
  });
  return { materials, links, spells };
}

function track(raw, alpha=false) {
  const times = raw?.timestamps?.[0], values = raw?.values?.[0];
  if (!values?.length) return undefined;
  assert.equal(times.length,values.length);
  return times.map((t,i) => {
    const frames = alpha ? [values[i]/32767] : values[i].slice(0,2);
    assert(frames.every(Number.isFinite) && (i===0 || t>=times[i-1]));
    return [t,...frames.map(round)];
  });
}

// The M2 loader flips both UV sets. Undo that flip for bitmap textures in
// the existing effect shader. UVs may extend outside [0,1] and must repeat.
function surface(m, skin, section, second) {
  const vertices = [], indices = [], uv2 = second ? [] : undefined;
  const slots = new Map();
  const end = section.triangleStart+section.triangleCount;
  for (let i=section.triangleStart; i<end; i++) {
    const n = skin.indices[skin.triangles[i]];
    assert(Number.isInteger(n) && n>=0 && 3*n<m.vertices.length);
    if (!slots.has(n)) {
      slots.set(n,slots.size);
      vertices.push(...m.vertices.slice(3*n,3*n+3).map(round),round(m.uv[2*n]),round(1-m.uv[2*n+1]));
      if (second) uv2.push(round(m.uv2[2*n]),round(1-m.uv2[2*n+1]));
    }
    indices.push(slots.get(n));
  }
  assert(indices.length%3===0 && vertices.every(Number.isFinite) && (!second || uv2.every(Number.isFinite)));
  return {vertices,indices,uv2};
}

async function run() {
  assert.equal(BUILD,'12.1.7.71423');
  const rows = read('variants.json'), index = read('wardrobe/index.json');
  assert.equal(index.build,BUILD);
  assert.equal(rows.length,24);
  guard(out);
  if (!checking) fs.mkdirSync(directory,{recursive:true});
  guard(directory);
  const source = await openLocal(), db = tableReader(source);
  const displays = await db('ItemDisplayInfo');
  const extra = await extraTables();
  const wanted = new Set(rows.map(r=>r.displayId));
  const mappings = Array.from(extra.materials.values()).filter(m=>wanted.has(m.display));
  const files = groupFiles(await db('TextureFileData'),new Set(mappings.map(m=>m.resource)),true);
  const variants = await readVariants(source);
  const M2 = require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const refs = {}, materials = {}, summary = {}, emitted = new Map();
  const models = new Map();
  const names = new Map();
  const image = async id => {
    assert(Number.isInteger(id) && id>0, 'Unresolved effect texture');
    if (!names.has(id)) {
      const file = checking ? 't-'+id+'.webp' : await texture(source,id,directory);
      const img = fs.readFileSync(path.join(directory,file));
      assert.equal(img.toString('ascii',0,4),'RIFF');
      assert.equal(img.toString('ascii',8,12),'WEBP');
      assert.equal(img.readUInt32LE(4)+8,img.length);
      names.set(id,file);
    }
    return names.get(id);
  };
  async function geometry(id) {
    if (!models.has(id)) {
      const file = await source.getFile(id,false,true,false);
      const m = new M2(file);
      await m.load();
      const skin = await m.getSkin(0);
      // MD21 embeds an MD20 header. Read array counts, not file offsets.
      for (const offset of [264,288,296]) {
        assert.equal(file.raw.readUInt32LE(m.md21Ofs+offset),0,'Review light/ribbon/particle '+id);
      }
      models.set(id,{m,skin});
    }
    return models.get(id);
  }
  async function layers(row, modelId, replacement, geo) {
    const {m,skin} = await geometry(modelId);
    const list = [];
    let base;
    for (const unit of skin.textureUnits) {
      const sub = skin.subMeshes[unit.skinSectionIndex];
      if (!sub.triangleCount || sub.submeshID!==geo) continue;
      const mat = m.materials[unit.materialIndex];
      const blend = mat.blendingMode, shader = unit.shaderID;
      const alpha = n => track(m.textureWeights[m.transparencyLookup[unit.textureWeightComboIndex+n]],true);
      const file = n => {
        const slot = m.textureCombos[unit.textureComboIndex+n], kind = m.textureTypes[slot];
        const id = kind===0 ? m.textures[slot].fileDataID : replacement.get(kind);
        assert(id,'Missing replacement '+row.itemId+' / '+modelId+' type '+kind);
        return id;
      };
      if (blend===0) {
        assert(!base && [32768,32771].includes(shader) && unit.textureCount===(shader===32771?3:2));
        assert.equal(file(0),replacement.get(2));
        base = {env:await image(file(1)),shader};
        if (shader===32771) {
          assert.equal(file(2),replacement.get(3));
          base.emissive = await image(file(2));
          base.alpha = alpha(2);
          assert(base.alpha?.length>1);
        }
        continue;
      }
      assert([2,4,7].includes(blend) && [16,16400,16401].includes(shader));
      assert.equal(unit.colorIndex,65535);
      const images = [];
      for (let i=0; i<unit.textureCount; i++) {
        const tr = m.textureTransforms[m.textureTransformsLookup[unit.textureTransformComboIndex+i]];
        assert(!track(tr?.scale) && !track(tr?.rotation));
        images.push({file:await image(file(i)),move:track(tr?.translation)});
      }
      list.push({...surface(m,skin,sub,unit.textureCount>1),blend,shader,flags:mat.flags,images,alpha:alpha(0)});
    }
    assert(base,'No active material for '+modelId);
    if (materials[row.itemId]) assert.deepEqual(materials[row.itemId],base);
    else materials[row.itemId] = base;
    return list;
  }
  for (const r of rows) {
    const display = displays.getRow(r.displayId);
    const gear = index.items[r.itemId];
    const hand = !gear && [13,17].includes(r.inv);
    assert(hand || gear?.source===r.source);
    const linked = [...extra.links.values()].filter(v=>v.item===r.original)
      .map(v=>extra.spells.get(v.effect).spell);
    assert.deepEqual(linked,hand?[r.inv===17?1309762:1310252]:[],'Check equipment spell '+r.original);
    // ItemVisual, particle override, passive/sheathed/unsheathed visual kits.
    for (const n of [1,2,6,7,8]) assert.equal(display['unused'+n],0,'Check separate effect '+r.displayId);
    const audit = summary[r.itemId] = {original:r.original,display:r.displayId,linked,bodyCount:0};
    if (!r.models.length) {
      assert.equal(r.inv,7);
      assert(index.characters.every(c=>!c.equipment[r.itemId].mesh && c.equipment[r.itemId].layers.length));
      audit.bodyCount=index.characters.length;
      continue;
    }
    assert.equal(r.models.length,1);
    const c = r.models[0], replacement = new Map();
    for (const entry of mappings.filter(x=>x.slot===c.slot && x.display===display.ID)) {
      const ids = files.get(entry.resource);
      assert(ids?.length===1 && !replacement.has(entry.kind));
      replacement.set(entry.kind,ids[0]);
    }
    assert.equal(replacement.get(2),c.textureIds[0]);
    audit.textures=Object.fromEntries(replacement);
    const geo = hand || r.inv===1 ? 0 : r.inv===5 ? 2201+display.attachment[3] : 401+display.attachment[0];
    assert(display.attachment.every(v=>v===0));
    audit.geoset=geo;
    for (const ch of (hand ? [null] : index.characters)) {
      if (ch && !gear.bodies.includes(ch.id)) continue;
      const modelId = hand ? c.modelIds[0] :
        variantFor(c.modelIds,variants,ch.raceId,ch.sex,-1,modelFor(ch.id).modelFallback);
      assert(modelId);
      const key = modelId+'-'+replacement.get(2);
      if (!emitted.has(key)) {
        const list = await layers(r,modelId,replacement,geo);
        assert.equal(list.length,hand?(r.inv===17?4:3):r.inv===1?3:0);
        if (list.length) save(key+'.json',list);
        emitted.set(key,list.length);
      }
      if (emitted.get(key)) {
        assert(hand || r.inv===1);
        (refs[r.itemId] ||= {})[ch?.id || 'all']=[{key,point:hand?0:11}];
      }
      audit.bodyCount+=hand?index.characters.length:1;
    }
    assert.equal(audit.bodyCount,r.inv===10?50:52);
    console.log(r.itemId,r.name,audit.bodyCount,'bodies',Object.keys(refs[r.itemId]||{}).length,'references');
  }
  assert.equal(Object.keys(refs).length,12);
  assert.equal(Object.keys(materials).length,20);
  assert.equal(Object.values(materials).filter(x=>x.emissive).length,12);
  save('audit.json',summary);
  save('index.json',{build:BUILD,refs,materials});
  console.log('Checked models',models.size,'effect files',[...emitted.values()].filter(Boolean).length,'textures',names.size);
}
module.exports={surface,track};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});
