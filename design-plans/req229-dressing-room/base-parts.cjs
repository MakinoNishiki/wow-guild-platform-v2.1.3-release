// In the bind pose, skinned customization collections use the body's frame.
// An ID can occur in several draws, e.g. both hair and its metal ornament.
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const { SRC } = require('../req231-trading-post/check-client.cjs');

async function bodyParts(source, ch, model) {
  const result = [{ model, geosets: ch.geosets }];
  if (!ch.parts?.length) return result;
  const M2 = require(path.join(SRC, '3D/loaders/M2Loader.js'));
  for (const part of ch.parts) {
    const collection = new M2(await source.getFile(part.modelId, false, true, false));
    await collection.load();
    const skin = await collection.getSkin(0);
    for (const id of part.geosets) {
      assert(id > 0 && skin.subMeshes.some(s => s.submeshID === id && s.triangleCount > 0),
        'Missing customization geometry ' + part.modelId + '/' + id);
    }
    result.push({ model: collection, geosets: part.geosets });
  }
  return result;
}

module.exports = { bodyParts };
