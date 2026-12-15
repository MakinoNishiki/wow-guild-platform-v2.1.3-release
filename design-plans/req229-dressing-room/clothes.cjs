// REQ-229 · local CN retail fitting room. Run after REQ-231 scan-appearances.cjs --write.
// Only writes a compact lookup outside the checkout. No client files are changed.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { openLocal, SRC, BUILD } = require('../req231-trading-post/check-client.cjs');

const preview = path.join(process.env.LOCALAPPDATA || os.homedir(), 'WoWButler', 'preview');
const target = path.join(preview, 'req229', BUILD, 'clothes.json');
const dbDir = path.resolve(__dirname, '../../scripts/decor/out/room-data');
const defaults = { shirt: 3428, pants: 6835 };

// WDC5 layout guards for 12.1.7.71423. Relation fields in the index do not
// consume an inline column. Read diffuse maps only (TextureFileData usage 0).
const schemas = {
  ItemDisplayInfoMaterialRes: ['AA462C0E', ['section','resource'], 'displayId'],
  ComponentTextureFileData: ['B32B030A', ['gender','classId','race']],
  TextureFileData: ['BD7C74C2', ['ID','usage','resource']],
  CharComponentTextureSections: ['2173BA71', ['layout','section','x','y','w','h','flags']],
  CharComponentTextureLayouts: ['0B9AF134', ['width','height']],
  ItemDisplayInfo: ['9F3AB8A9', [
    ...Array.from({length:10}, (_, i) => 'column'+i), ['models',2], ['materials',2],
    ['components',2], ['geosetGroup',6], ['attachmentGeosetGroup',6], ['helmetVis',2]
  ]],
  HelmetGeosetData: ['103B3B37', ['race','group','flags','mask'], 'vis']
};

function reader(source) {
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const types = require(path.join(SRC, 'db/FieldType.js'));
  const files = new Map(require(path.join(dbDir, 'manifest.json')).map(t => [t.tableName, t.db2FileDataID]));
  return async name => {
    const file = 'DBFilesClient/' + name + '.db2';
    const id = files.get(name);
    assert(id, 'Unknown DB2 file ' + name);
    const table = new WDC(file);
    const [expected, columns, relation] = schemas[name];
    table.loadSchema = async hash => {
      assert.equal(hash, expected, 'Unexpected DB2 layout for '+name);
      table.idField = 'ID';
      if (!columns.includes('ID')) table.schema.set('ID', types.NonInlineID);
      for (const col of columns) {
        if (Array.isArray(col)) table.schema.set(col[0], [types.UInt32, col[1]]);
        else table.schema.set(col, types.UInt32);
      }
      if (relation) table.schema.set(relation, types.Relation);
    };
    const previous = source.getVirtualFileByName;
    source.getVirtualFileByName = (key,...args) => key === file
      ? source.getFile(id,true,true,false) : previous.call(source,key,...args);
    try {
      await table.parse();
    } finally {
      source.getVirtualFileByName = previous;
    }
    return table;
  };
}

// Section coordinates are measured from the top left of the full diffuse
// material. Face-only and other non-clothing sections are omitted.
async function readLayouts(read) {
  const sizes = await read('CharComponentTextureLayouts');
  const layouts = {};
  for (const {layout, section, x, y, w, h} of (await read('CharComponentTextureSections')).getAllRows().values()) {
    if (section > 8) continue;
    const {width,height} = sizes.getRow(layout);
    const row = layouts[layout] ||= {width,height,sections:{}};
    assert(!row.sections[section], 'Ambiguous atlas section '+layout+'/'+section);
    assert(w > 0 && h > 0 && x+w <= width && y+h <= height, 'Atlas section out of bounds '+layout+'/'+section);
    row.sections[section] = {x,y,w,h};
  }
  return layouts;
}

// Slot and layer order follow wow.export DBItemGeosets and EquipmentSlots.
// Intersect the generated IDs with the target SKIN. Group 20 is special:
// body feet use the value directly (zero means 2), collection models use +1.
const slots = {
  '头部': [1, [27,21]], '肩部': [3, [26]], '衬衣': [4, [8,10]],
  '胸部': [5, [8,10,13,22,28]], '腰部': [6, [18]], '腿部': [7, [11,9,13]],
  '脚部': [8, [5,20]], '手部': [10, [4,23]], '背部': [15, [15]]
};

function products() {
  const data = JSON.parse(fs.readFileSync(path.join(preview,'req231',BUILD,'appearances.json'), 'utf8'));
  assert.equal(data.build, BUILD);
  assert.equal(data.month, '2026-12');
  assert.equal(data.rows.length, 69, 'Missing monthly items or set pieces');
  // Separate starter clothing from all items on sale. IDs/displays were
  // matched using the default ItemModifiedAppearance -> ItemAppearance.
  return data.rows.concat([
    {itemId:defaults.shirt, part:'衬衣', name:'普通的灰衬衣', displayId:10798, base:true},
    {itemId:defaults.pants, part:'腿部', name:'黑色礼服短裤', displayId:11308, base:true}
  ]);
}

async function scan(options = {}) {
  const rows = options.rows || products();
  const source = options.source || await openLocal();
  const read = reader(source);
  const {get_slot_layer} = require(path.join(SRC, 'wow/EquipmentSlots.js'));
  const layouts = await readLayouts(read);
  const displays = await read('ItemDisplayInfo');
  const items = {}, byDisplay = new Map(), wanted = new Map(), helmetRules = {};
  const add = resource => {
    if (!wanted.has(resource)) wanted.set(resource, []);
    return wanted.get(resource);
  };
  for (const {itemId,name,part,displayId,parentId,base} of rows) {
    const [slot,groups] = slots[part] || options.additionalSlots?.[part] || [null,[]];
    const item = items[itemId] = {name,part,displayId,parentId:parentId||null,slot,
      layer:slot ? get_slot_layer(slot) : null, sections:[]};
    if (base) item.base = true;
    if (!displayId) continue;
    const display = displays.getRow(displayId);
    assert(display, 'Missing display '+displayId);
    const {geosetGroup,attachmentGeosetGroup,helmetVis,materials} = display;
    // Signed model types preserve empty slots (-1) and distinguish attached
    // pieces (0), fitted collection meshes (1) and body cloaks (5).
    item.modelTypes = display.components.map(value => value | 0);
    item.geosetGroup = geosetGroup;
    item.attachmentGeosetGroup = attachmentGeosetGroup;
    item.geosets = groups.map((g,i) => g*100+(g===20 ? geosetGroup[i] || 2 : geosetGroup[i]+1));
    item.attachmentGeosets = groups.map((g,i) => g*100+attachmentGeosetGroup[i]+1);
    if (slot===1) {
      item.helmetVis = helmetVis;
      for (const id of helmetVis) if (id) helmetRules[id] ||= {};
    }
    if (slot===15 && materials[0]) {
      item.capeResource = materials[0];
      item.capeVariants = add(materials[0]);
    }
    if (!byDisplay.has(displayId)) byDisplay.set(displayId, []);
    byDisplay.get(displayId).push(item);
  }
  for (const {vis,race,group} of (await read('HelmetGeosetData')).getAllRows().values()) {
    if (helmetRules[vis]) (helmetRules[vis][race] ||= []).push(group);
  }
  for (const {displayId,section,resource} of (await read('ItemDisplayInfoMaterialRes')).getAllRows().values()) {
    for (const item of byDisplay.get(displayId) || []) item.sections.push({section,resource,variants:add(resource)});
  }
  const filters = await read('ComponentTextureFileData');
  for (const {ID,resource,usage} of (await read('TextureFileData')).getAllRows().values()) {
    if (usage !== 0 || !wanted.has(resource)) continue;
    const {race=0,gender=3,classId=0} = filters.getRow(ID) || {};
    wanted.get(resource).push({fileId:ID,race,gender,classId});
  }
  for (const [resource,variants] of wanted) assert(variants.length, 'No diffuse texture for material '+resource);
  for (const item of Object.values(items)) {
    item.sections.sort((a,b) => a.section-b.section);
    if (item.capeVariants?.length===1) item.capeFileId = item.capeVariants[0].fileId;
  }
  return {build:BUILD,defaults,items,layouts,helmetRules};
}

// Never silently use the first texture from a different body. A generic
// component may have gender index 2 or 3. Prefer exact race and body first.
function resolve(clothes, itemId, race, gender, fallbackRace=0, classId=0) {
  const item = clothes.items[itemId];
  if (!item) throw Error('Unknown clothing item '+itemId);
  return item.sections.map(({section,resource,variants}) => {
    const ranks = [...new Set([race, fallbackRace, 0])];
    const matches = variants.filter(t => ranks.includes(t.race) && (!t.classId || t.classId===classId)
      && (t.gender===gender || t.gender===2 || t.gender===3));
    const priority = t => ranks.indexOf(t.race)*4 + (t.gender===gender?0:2) + (t.classId===classId?0:1);
    matches.sort((a,b) => priority(a)-priority(b));
    if (!matches.length || (matches[1] && priority(matches[0])===priority(matches[1]))) {
      throw Error('No unique clothing texture for item '+itemId+', section '+section);
    }
    return {section,resource,...matches[0]};
  });
}

function save(result) {
  fs.mkdirSync(path.dirname(target), {recursive:true});
  const tmp = target+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp, JSON.stringify(result), {flag:'wx'});
  fs.renameSync(tmp,target);
  console.log(target);
}
module.exports = { scan, resolve, target };
if (require.main===module) scan().then(save).catch(error => {
  console.error('服饰贴图读取失败',error);
  process.exitCode = 1;
});
