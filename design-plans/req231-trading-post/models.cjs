// REQ-231. Static previews from a local CN retail installation. No network or uploads.
'use strict';
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { openLocal, SRC, BUILD } = require('./check-client.cjs');
const folder = path.join(process.env.LOCALAPPDATA || os.homedir(), 'WoWButler','preview','req231', BUILD);
const month = require('./data/2026-12.json');
const creatures = [
  // Product, CreatureDisplayInfo, CreatureModelData.FileDataID, texture variations 11–13.
  [252199,137218,7208228,[7277043,7277047]],
  [252200,137219,7208228,[7277044,7277046]],
  [248994,131998,7208224,[7233136,7233140]],
  [250105,136074,7208224,[7233137,7233145]],
  [229366,110489,4693094,[4693214]],
];
// [item, client display, skin submesh group]. A shared clothing mesh can contain
// several separate accessories. Never present the entire mesh as one product.
const wearables = [
  [248830,712103],[248827,712100],[248912,729941],[248915,729943],
  [248812,712096],[248733,712085],[248818,712099],[248736,712088],
  [282641,748629],[282563,748206],[285956,751184],[282273,748002],[282571,748214],
  [270280,733812],[270286,733817],[274621,739045],[274626,739050],
  // 279429/279434 require the character's attachment transform. Raw parts float apart.
  [252741,714342],
  [274051,737744,501],[274056,737749,501],
  [262843,720140,1801],[262838,720135,1801],[262820,720115,1101],[262825,720123,1101],
  // Individually viewable pieces only. Do not map a set's product ID to a piece.
  [249737,712548],[249727,712524],[284009,751022],[257760,716410],[257765,716415],
  [249740,712557],[249730,712559]
];
const models=[...creatures,...wearables];
const products=[...month.rewards,...month.items];

async function prepare() {
  const {packStaticGroups} = require('../../scripts/decor/export_catalog_models.cjs');
  const scan=JSON.parse(fs.readFileSync(path.join(folder,'appearances.json'),'utf8'));
  if(scan.build!==BUILD||scan.month!==month.month) throw Error('Re-run scan-appearances.cjs --write');
  const source=await openLocal();
  const M2 = require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const cache = path.join(folder,'texture');
  fs.mkdirSync(cache,{recursive:true});
  const output=[];
  async function geometry(modelId,colors,groupId) {
    const model = new M2(await source.getFile(modelId,false,true,false));
    await model.load();
    const skin = await model.getSkin(0);
    const parts = [];
    for (const [i,section] of skin.subMeshes.entries()) {
      if (!section.triangleCount || (groupId && section.submeshID!==groupId)) continue;
      for (const draw of skin.textureUnits.filter(t=>t.skinSectionIndex===i)) {
        const slot=model.textureCombos[draw.textureComboIndex], kind=model.textureTypes[slot];
        const id=kind===0?model.textures[slot].fileDataID:colors[kind===2?0:kind-11];
        const blend=model.materials[draw.materialIndex].blendingMode;
        if (!id || blend>1) continue;
        const indices=skin.triangles.slice(section.triangleStart,section.triangleStart+section.triangleCount).map(n=>skin.indices[n]);
        if (indices.length!==section.triangleCount) throw Error('Incomplete skin');
        parts.push({id,blend,indices});
        break;
      }
    }
    if (!parts.some(part=>part.id===colors[0])) throw Error('Missing texture variant: '+modelId);
    return {vertices:model.vertices,normals:model.normals,uv:model.uv,parts};
  }
  for(const [itemId,display,groupOrModel,colors] of models) {
    const row=scan.rows.find(r=>r.itemId===itemId);
    if(!row || (!colors && (row.displayId!==display || !row.models.length))) throw Error('Check display '+itemId);
    const groups=[];
    const input=colors ? [{modelId:groupOrModel,textureIds:colors}] : row.models;
    for(const component of input) {
      if(!colors && (!component.hasSkin||component.textureIds.length!==1)) throw Error('Unverified mesh '+itemId);
      if(!colors&&groupOrModel&&!component.geosetIds.includes(groupOrModel)) throw Error('Missing garment section '+itemId);
      groups.push(await geometry(component.modelId,component.textureIds,colors?null:groupOrModel));
    }
    const glb=await packStaticGroups(source,groups,cache);
    const basename=path.join(folder,itemId+'.glb');
    fs.writeFileSync(basename+'.tmp',glb);
    fs.renameSync(basename+'.tmp',basename);
    const textures=[...new Set(groups.flatMap(g=>g.parts.map(p=>p.id)))];
    const ids=input.map(c=>c.modelId);
    output.push({itemId,display,ids,textures,bytes:glb.length,sha256:crypto.createHash('sha256').update(glb).digest('hex')});
    console.log(itemId,row.name,glb.length);
  }
  const manifest=path.join(folder,'index.json');
  fs.writeFileSync(manifest+'.tmp',JSON.stringify(output,null,2));
  fs.renameSync(manifest+'.tmp',manifest);
}
module.exports={folder,models,products};
if (require.main===module) prepare().catch(err=>{console.error(err);process.exitCode=1});
