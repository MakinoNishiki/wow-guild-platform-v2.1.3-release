// REQ-229. Read-only local test after generating base.json and clothes.json.
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const { openLocal, SRC, BUILD } = require('../req231-trading-post/check-client.cjs');
const catalog = require('../req231-trading-post/data/2026-12.json');
const { resolve, target } = require('./clothes.cjs');

async function verify() {
  const data = require(target);
  const base = require(path.join(path.dirname(target), 'base.json'));
  assert.equal(data.build, BUILD);
  assert.equal(base.build, BUILD);
  assert(base.characters.length);
  const monthly = [...catalog.rewards,...catalog.items].flatMap(p => [p.id, ...(p.pieces || []).map(piece => piece.itemId)]);
  const defaults = Object.values(data.defaults);
  assert.equal(monthly.length, 69);
  assert(defaults.every(id => !monthly.includes(id) && data.items[id].base));
  const ids = [...monthly,...defaults];
  assert.deepEqual(new Set(Object.keys(data.items).map(Number)), new Set(ids));
  const files = new Set();
  let combinations = 0, capes = 0;
  for (const id of ids) {
    const item = data.items[id];
    if (!item.slot) continue;
    if (item.slot === 15) {
      assert(item.capeFileId && item.geosets.includes(1502));
      assert.deepEqual(item.modelTypes,[5,-1]);
      files.add(item.capeFileId);
      capes++;
    }
    if (item.slot === 1) {
      for (const vis of item.helmetVis) if (vis) assert(data.helmetRules[vis]);
    }
    if (!item.sections.length) continue;
    for (const {raceId,sex,layoutId,materials} of base.characters) {
      const atlas = data.layouts[layoutId];
      const layers = resolve(data,id,raceId,sex);
      assert.equal(atlas.width,materials[1].width);
      assert.equal(atlas.height,materials[1].height);
      assert.equal(layers.length,item.sections.length);
      for (const {section,fileId} of layers) {
        const {x,y,w,h} = atlas.sections[section];
        assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=atlas.width && y+h<=atlas.height);
        files.add(fileId);
      }
      combinations++;
    }
  }
  assert.equal(capes,5);
  const maps = (id,sex) => resolve(data,id,1,sex).map(t => t.fileId);
  assert.deepEqual(maps(262856,0),[7477646,7477630,7477566,7477534]);
  assert.deepEqual(maps(262861,1),[7477651,7477635,7477571,7477544]);
  assert.notDeepEqual(maps(data.defaults.shirt,0),maps(data.defaults.shirt,1));
  assert.deepEqual(maps(data.defaults.pants,0),maps(data.defaults.pants,1));
  const example = {items:{1:{sections:[{section:0,resource:42,variants:[
    {fileId:1,race:1,gender:0,classId:0}, {fileId:2,race:1,gender:1,classId:0}
  ]}]}}};
  assert.throws(() => resolve(example,1,2,1),/No unique/);
  assert.equal(resolve(example,1,2,1,1)[0].fileId,2);
  example.items[1].sections[0].variants.push({fileId:3,race:1,gender:1,classId:0});
  assert.throws(() => resolve(example,1,1,1),/No unique/);
  const source = await openLocal();
  const BLP = require(path.join(SRC,'casc/blp.js'));
  for (const fileId of files) {
    const image = new BLP(await source.getFile(fileId,false,true,false));
    const pixels = image.toUInt8Array(0);
    assert(image.scaledWidth > 0 && image.scaledHeight > 0);
    assert.equal(pixels.length,4*image.scaledWidth*image.scaledHeight,'Invalid BLP '+fileId);
  }
  console.log({monthly:monthly.length,defaults:defaults.length,characters:base.characters.length,
    clothingCombinations:combinations,capes,decodedBLP:files.size});
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
