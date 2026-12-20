'use strict';
// Offline release gate. node --max-old-space-size=7168 audit-illusion-sources.cjs
// Load the complete local zhCN indexes once, independently of the fast worker.
// A build change requires a new manifest and review; never repin on request.
const assert = require('node:assert/strict');
const {auditClient, model, readBlade} = require('./illusion-input.cjs');
const {reader,extract} = require('./build-illusions.cjs');
const {files, visuals, build} = require('./illusion-sources.json');
const catalog = require('./illusions.json');

async function check() {
  const source = await auditClient();
  const {read} = await reader(source);
  const latest = await extract(read);
  assert.deepEqual(latest.illusions,catalog.illusions,'Client changed, recheck conditions and sources');
  assert.deepEqual(latest.illusions.filter(r=>r.classMask).map(r=>r.id),[35,51,52,53,54,55,56]);
  const transmog = await read('TransmogIllusion');
  const enchants = await read('SpellItemEnchantment');
  const view = await read('ItemVisuals');
  const bindings = [...(await read('ItemVisualsXEffect')).values()];
  const candidates = catalog.illusions.filter(row => row.models.length===1 && !row.kits.length);
  assert.equal(candidates.length, 40);
  const expected = [];
  const weapon = await readBlade(source);
  const assets = new Set([weapon.modelId, weapon.texture, 491426]);
  for (const {id,name,visualId,enchantId,models:[mid]} of candidates) {
    assert.equal(transmog.get(id).SpellItemEnchantmentID, enchantId);
    const enchant = enchants.get(enchantId);
    assert.deepEqual([enchant.Name_lang, enchant.ItemVisual], [name,visualId]);
    const v = view.get(visualId);
    const all = bindings.filter(r => r.ItemVisualsID === visualId);
    assert(!(v.SpellVisualKitId1 || v.SpellVisualKitId2 || all.some(x=>x.SpellVisualKitID)));
    const ids = [...v.ModelFileID,...all.map(x=>x.AttachmentModelFileID)].filter(n=>n>0);
    assert.deepEqual([...new Set(ids)], [mid], name);
    // 8 = 2H sword. 9 is the ranged-weapon binding, absent on this blade.
    const sword = all.filter(x=>[-1,8].includes(x.DisplayWeaponSubclassID) && x.AttachmentID!==9);
    assert(sword.length && sword.every(x=>x.Scale===1 && x.AttachmentModelFileID===mid));
    const slots = v.ModelFileID.flatMap((n,i)=>n===mid?[i]:[]);
    expected.push([id,visualId,mid,slots,sword.map(x=>x.AttachmentID)]);
    const {m} = await model(source,mid);
    assets.add(mid);
    if (m.vertices.length) assets.add(m.skins[0].fileDataID);
    for (const t of m.textures) assets.add(t.fileDataID);
  }
  assert.deepEqual(expected,visuals,'Illusion mapping changed');
  assert.deepEqual(new Set(Object.keys(files).map(Number)),assets,'File scope mismatch');
  // CASCSource.getFile resolves an encoding key; Local.getFile decodes the data.
  const base = Object.getPrototypeOf(Object.getPrototypeOf(source));
  for (const id of assets) {
    assert.equal(await base.getFile.call(source,id),files[id].at(-1),'Unverified client file '+id);
  }
  console.log('OK zhCN',build,expected.length,'mappings,',assets.size,'local files,',weapon.attachments.length,'blade points');
  const extra=require('./illusion-composite.json');
  const {auditKits,kitFor}=require('./illusion-kits.cjs');
  const rows=latest.illusions.filter(r=>!r.classMask&&(r.kits.length||r.models.length!==1));
  const unique=new Map();
  for(const item of rows){
    const key=item.visualId+'-'+item.name;
    if(!unique.has(key))unique.set(key,item);
  }
  assert.equal(unique.size,50);
  const parts=new Set(),deps=new Set();
  const mapping=[...unique.values()].map(row=>{
    const kit=kitFor(row.id);
    for(const tx of kit?.textureIds||[])deps.add(tx);
    const links=bindings.filter(b=>b.ItemVisualsID===row.visualId&&[-1,8].includes(b.DisplayWeaponSubclassID)&&b.AttachmentID!==9);
    assert(links.length);
    const items=links.map(b=>{
      if(b.AttachmentModelFileID)parts.add(b.AttachmentModelFileID);
      return [b.AttachmentID,b.AttachmentModelFileID,b.SpellVisualKitID,b.Scale];
    });
    return [row.id,row.visualId,items];
  });
  assert.deepEqual(mapping,extra.visuals,'Review composite and sword-specific bindings');
  assert.equal(await auditKits(source),31);
  for(const id of parts){
    const {m}=await model(source,id);
    deps.add(id);
    if(m.vertices.length)deps.add(m.skins[0].fileDataID);
    for(const t of m.textures)deps.add(t.fileDataID);
  }
  assert.deepEqual(new Set(Object.keys(extra.files).map(Number)),new Set([...deps].filter(id=>!assets.has(id))));
  for(const id of deps)assert.equal(await base.getFile.call(source,id),(files[id]||extra.files[id]).at(-1),'Changed resource '+id);
  console.log('OK composite',unique.size,'appearances, 31 kits,',parts.size,'models,',deps.size,'dependencies');
}
check().catch(error=>{console.error(error);process.exitCode=1});
