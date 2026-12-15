// Requires the installed build, REQ-231 scan and clothes.cjs output.
// node design-plans/req229-dressing-room/attach-verify.cjs
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { openLocal, SRC } = require('../req231-trading-post/check-client.cjs');
const { folder } = require('../req231-trading-post/models.cjs');
const { buildBases } = require('./avatar-base.cjs');
const { createAttacher } = require('./attach.cjs');

async function verify() {
  const source = await openLocal();
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  const SKEL = require(path.join(SRC, '3D/loaders/SKELLoader.js'));
  const { characters } = await buildBases(source, [1, 2, 10]);
  const attach = await createAttacher(source);
  const { rows } = require(path.join(folder, 'appearances.json'));
  const clothing = rows.filter(r => r.part.endsWith('部'));
  assert.equal(clothing.filter(r => r.models.length).length, 34);
  const hatVariants = new Set();
  for (const { raceId, sex, modelId, name } of characters) {
    const model = new M2(await source.getFile(modelId, false, true, false));
    await model.load();
    const skel = new SKEL(await source.getFile(model.skeletonFileID, false, true, false));
    await skel.load();
    const wardrobe = new Map();
    for (const item of clothing) {
      const params = { model, raceId, sex, itemId: item.itemId };
      const groups = await attach(params);
      assert.equal(groups.length, item.models.length, name + ' ' + item.name);
      for (const g of groups) {
        assert(g.vertices.length > 0 && g.parts.length > 0);
        assert(g.vertices.length === g.normals.length && g.vertices.length * 2 === g.uv.length * 3);
        assert([g.vertices, g.normals, g.uv].every(values => values.every(Number.isFinite)));
      }
      if (item.part === '肩部') assert.deepEqual(groups.map(g => g.attachmentId), [6, 5]);
      if (item.itemId === 270280) assert.deepEqual(attach.hideGroups(params), []);
      if (item.itemId === 279429) assert(attach.hideGroups(params).includes(0));
      wardrobe.set(item.itemId, groups);
    }
    const hat = wardrobe.get(279429), alternate = wardrobe.get(279434);
    assert.deepEqual(hat.map(g => g.attachmentId), [11, null]);
    assert.deepEqual(hat[1].geosets, [2701]);
    const [x, y, z] = skel.getAttachmentById(11).position;
    for (const [i, g] of hat.entries()) {
      assert.equal(g.modelId, alternate[i].modelId);
      assert.notEqual(g.parts[0].id, alternate[i].parts[0].id);
      assert(!hatVariants.has(g.modelId), 'A different body reused this fitted model');
      hatVariants.add(g.modelId);
      const original = new M2(await source.getFile(g.modelId, false, true, false));
      await original.load();
      const delta = i === 0 ? [x, z, -y] : [0, 0, 0];
      assert(g.vertices.every((v, n) => v === original.vertices[n] + delta[n % 3]));
    }
    // These two garments share a client mesh, never expose the other section.
    assert.deepEqual(wardrobe.get(262820)[0].geosets, [1101]);
    assert.deepEqual(wardrobe.get(262838)[0].geosets, [1801]);
    assert.deepEqual(wardrobe.get(284008).map(g => g.attachmentId), [53, null]);
    assert.deepEqual(await attach({ model, raceId: 999, sex, itemId: 279429 }), []);
    console.log(name, sex, modelId, 'OK', clothing.length, '件衣装');
  }
  assert.equal(hatVariants.size, 12);
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
