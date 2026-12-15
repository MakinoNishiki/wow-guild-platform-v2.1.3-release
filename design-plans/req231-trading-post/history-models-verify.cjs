// Offline regression after building history-models, history-outfits, history-worn.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {BUILD} = require('./check-client.cjs');
const {folder} = require('./models.cjs');
const groups=JSON.parse(fs.readFileSync(path.join(folder,'history-models','groups.json')));
assert.equal(groups.build,BUILD);
const grouped=new Map(groups.appearances.map(p=>[p.itemId,p]));
for(const [id,part] of grouped) checkGlb(path.join(folder,'history-models',id+'.glb'),part);
for(const row of groups.rows) for(const p of row.pieces){
  const ref=grouped.get(p.itemId);
  assert(ref.appearanceId===p.appearanceId&&ref.appearanceId===ref.expected&&ref.sha256===p.sha256&&ref.parentId===row.id);
}
console.log('groups',groups.rows.length,'rows',grouped.size,'validated GLB files');
function checkGlb(file,record) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.length,record.bytes);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),record.sha256);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const end = bytes.readUInt32LE(12)+20;
  const g = JSON.parse(bytes.toString('utf8',20,end));
  assert.equal(g.asset.version,'2.0');
  const bin = bytes.subarray(end+8);
  assert.equal(g.buffers[0].byteLength,bin.length);
  assert(!g.buffers[0].uri && g.buffers.length===1);
  const views = g.bufferViews.map(({buffer,byteOffset=0,byteLength})=>{
    assert(buffer===0 && byteOffset>=0 && byteLength>0 && byteOffset+byteLength<=bin.length);
    return bin.subarray(byteOffset,byteOffset+byteLength);
  });
  for (const image of g.images) {
    const data = views[image.bufferView];
    assert(!image.uri && image.mimeType==='image/webp');
    assert(data.toString('ascii',0,4)==='RIFF' && data.toString('ascii',8,12)==='WEBP');
    assert.equal(data.readUInt32LE(4)+8,data.length);
  }
  for (const mesh of g.meshes) {
    assert(mesh.primitives.length);
    for (const part of mesh.primitives) {
      const texture = g.materials[part.material].pbrMetallicRoughness.baseColorTexture.index;
      assert(g.images[g.textures[texture].extensions.EXT_texture_webp.source]);
      const n = g.accessors[part.attributes.POSITION].count;
      for (const [field,width] of [['POSITION',3],['NORMAL',3],['TEXCOORD_0',2]]) {
        const a = g.accessors[part.attributes[field]];
        assert(a.count===n && a.componentType===5126 && views[a.bufferView].length===4*n*width);
      }
      const a = g.accessors[part.indices], data = views[a.bufferView];
      assert(a.count>0 && a.count%3===0 && a.componentType===5123 && data.length===2*a.count);
      for (let i=0;i<data.length;i+=2) assert(data.readUInt16LE(i)<n);
    }
  }
}

const linked = new Set();
for (const dir of ['history-models','history-worn']) {
  const root = path.join(folder,dir);
  const lookup = file=>{
    const data = JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
    assert.equal(data.build,BUILD);
    return data;
  };
  const {rows} = lookup('map.json');
  const worn = dir==='history-worn';
  const records = worn ? lookup('audit.json').offers.filter(r=>r.ready) : lookup('appearances.json').rows;
  const byId = new Map(records.map(r=>[worn?r.id:r.itemId,r]));
  if (worn) {
    assert.equal(byId.get(242471)?.setId,4535,'Retail set link for 玫瑰运动服');
    assert.equal(byId.get(242471)?.unlockSpell,1232443);
    assert.equal(byId.get(212221)?.pieces.length,7);
    assert.equal(rows.filter(r=>r.id===221527 && r.clientType==='手部' && r.type==='腕部').length,2);
    assert.equal(rows.filter(r=>r.id===262862 && r.clientType==='胸部' && r.type==='腿部').length,1);
  }
  assert.equal(byId.size,new Set(rows.map(r=>r.id)).size);
  for (const [id,record] of byId) checkGlb(path.join(root,id+'.glb'),record);
  for (const row of rows) {
    const product = require('./data/'+row.month+'.json').items[row.index];
    assert.equal(product.name,row.name);
    assert.equal(product.type,row.type);
    const key = row.month+':'+row.index;
    assert(!linked.has(key));
    linked.add(key);
    const item = byId.get(row.id);
    assert.equal(item.name,row.name);
    if (worn) {
      const parts = item.selection || item.pieces;
      if (item.setId) assert(item.unlockSpell && item.clientSetName && parts.every(p=>p.appearanceId));
      assert.deepEqual(row.items,parts.map(p=>p.itemId));
      assert.deepEqual(new Set(parts.map(p=>p.part)),new Set(item.pieces.map(p=>p.part)));
      assert.equal(new Set(parts.map(p=>p.part)).size,parts.length);
      if (item.selection || row.clientType) assert(row.variant);
      if (row.clientType) assert.equal(parts[0].part,row.clientType);
    } else {
      assert.equal(item.models.length,1);
      assert.equal(item.models[0].modelId,row.modelId);
      assert(item.models[0].baseTextureId && item.appearanceId && item.displayId);
    }
  }
  console.log(dir,rows.length,'rows',byId.size,'validated GLB files');
}
for (const i of [3,4,5,6,7,8,9,10,11,13,14,15,16,20,21,22,24,25,26,27,28,29,30])
  assert(linked.has('2025-12:'+i),'Missing item #'+i);
