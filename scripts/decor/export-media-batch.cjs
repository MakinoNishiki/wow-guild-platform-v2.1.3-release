'use strict';
// Offline only. Keep original textures, intermediate M2 caches and QA outside the checkout.
// node --max-old-space-size=6144 scripts/decor/export-media-batch.cjs <evidence directory> <new external directory> [new.json]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { auditClient } = require('../../design-plans/req228-collection/illusion-input.cjs');
const { exportModel } = require('./export_catalog_models.cjs');
const { inspectM2 } = require('./scan_model_effects.cjs');
const load = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/,''));
const pos = n => Number.isSafeInteger(n) && n>0;
const sha = b => createHash('sha256').update(b).digest('hex');
const file = (out, rel, bytes) => {
  const f=path.join(out,rel);
  fs.mkdirSync(path.dirname(f),{recursive:true});
  fs.writeFileSync(f,bytes,{flag:'wx'});
};
function index(rows, key) {
  const map = new Map(rows.map(row=>[row[key],row]));
  assert(rows.length && rows.length===map.size && [...map.keys()].every(pos),'Invalid or duplicated '+key);
  return map;
}
function select(dir, requested) {
  const read = key => load(path.join(dir,key+'.json'));
  const current=fs.existsSync(path.join(dir,'client.json')) ? read('client') : null;
  const table=index(current?.houses||read('HouseDecor'),'ID'), items=index(current?.items||read('sparse'),'id');
  if(current){
    assert.equal(current.build,'12.1.7.71586','Review new client version before exporting');
    requested ||= path.join(dir,'new.json');
  }else{
    const hot=read('decor-hotfix');
    assert.equal(hot.build,71586,'Review the current CN client before exporting');
    for(const {id,delta} of hot.changes) Object.assign(table.get(id),delta);
  }
  const selected = requested ? load(requested) : read('official').map(e=>({record_id:e.record,item_id:e.item}));
  index(selected,'record_id');
  const rows=selected.map(e=>{
    const row=table.get(e.record_id), item=items.get(e.item_id);
    assert(row && item && row.ItemID===item.id && row.ModelType===1,'Missing or unsupported M2 '+e.record_id);
    const keys={record_id:row.ID,item_id:row.ItemID,asset_id:row.ModelFileDataID,icon_file_id:row.ThumbnailFileDataID};
    for(const [k,v] of Object.entries(keys)) assert(pos(v)&&(!requested||v===e[k]),'Unmatched '+k+' '+row.ID);
    assert(pos(item.icon),'Invalid item icon '+row.ID);
    return {...keys,item_icon_id:item.icon,name:row.Name_lang};
  });
  return rows;
}
function external(dir) {
  const target=path.resolve(dir), repo=fs.realpathSync(path.resolve(__dirname,'../..'));
  let base=target;
  while(!fs.existsSync(base))base=path.dirname(base);
  const rel=path.relative(repo,fs.realpathSync(base));
  assert(path.isAbsolute(rel)||rel.startsWith('..'+path.sep)||rel==='..','Use external storage');
  assert(!fs.existsSync(target),'Choose a new directory for every batch');
  return target;
}
// Static M2 policy for verified CN 71586 sections. Omit the animation-only
// volumes around the lectern, treasure chest and mirrors; retain their meshes.
function choose(recordId,model,section,units){
  const texture=u=>model.textures[model.textureCombos[u.textureComboIndex]]?.fileDataID;
  const id=texture(units[0]||{});
  if(recordId===20937&&[8505731,8505739,8505747,8505755,8505763,8505771,8125103,8505779].includes(id))return [];
  if(recordId===31708&&id===7216425)return [];
  if(recordId===25132&&[7558113,7558116,7558118,7558107].includes(id))return [];
  if(recordId>=32489&&recordId<=32494&&section.triangleCount<=12)return [];
  if((recordId===31943||recordId===31944)&&id===3037296)return [];
  // The crack decal encodes the dark fissure in alpha, and its edge in RGB.
  if(recordId===31945&&id===8517630)return units.map(unit=>({...unit,keepAlpha:true}));
  // Secondary page artwork is the actual colour texture, not the shadow pass.
  if(id===7499969&&units.some(u=>texture(u)===7499965))return units.filter(u=>texture(u)===7499965);
  return units;
}
async function main([dir,destination,requested]) {
  assert(dir&&destination,'Expected evidence directory, new external directory, and optionally a list of new rows');
  const out=external(destination),rows=select(dir,requested);
  const source=await auditClient();
  assert.equal(source.build.Version,'12.1.7.71586');
  const BLP=require('./out/wow.export-main/src/js/casc/blp.js');
  const scratch=path.join(out,'private','textures');
  fs.mkdirSync(scratch,{recursive:true});
  const files=new Map(),issues=[],effects=[];
  async function icon(id,rel,publicAsset) {
    if(files.has(rel)) return;
    const image=new BLP(await source.getFile(id,false,true,false));
    const buf=image.toPNG().raw;
    assert(buf.readUInt32BE()===0x89504e47 && buf.length>128);
    file(out,(publicAsset?'media/':'private/')+rel,buf);
    if(publicAsset)files.set(rel,{path:rel,bytes:buf.length,sha256:sha(buf),width:image.width,height:image.height});
  }
  for(const row of rows){
    try{
      await icon(row.icon_file_id,'assets/decor-icons/'+row.icon_file_id+'.png',true);
      await icon(row.item_icon_id,'item-icons/'+row.item_icon_id+'.png',false);
      const rel='assets/decor-models/catalog/'+row.asset_id+'.glb';
      const raw=await source.getFile(row.asset_id,false,true,false);
      raw.processAllBlocks();
      const fx=inspectM2(raw.raw);
      effects.push({record_id:row.record_id,asset_id:row.asset_id,status:fx.status,particles:fx.particles.count,ribbons:fx.ribbons.count});
      if(!files.has(rel)){
        const b=await exportModel(source,row.asset_id,false,scratch,choose.bind(null,row.record_id));
        assert(b.readUInt32LE(8)===b.length && b.toString('ascii',0,4)==='glTF');
        file(out,'media/'+rel,b);
        files.set(rel,{path:rel,bytes:b.length,sha256:sha(b)});
      }
    }catch(e){
      issues.push({record_id:row.record_id,error:e.message});
      if(issues.length<=3)console.error(row.record_id,e.stack);
    }
    if((issues.length+files.size)%20===0)console.log('Generated',files.size,'errors',issues.length);
  }
  file(out,'private/missing.json',JSON.stringify(issues,null,2));
  file(out,'private/effects.json',JSON.stringify(effects,null,2));
  assert.equal(issues.length,0,'Incomplete export, see private/missing.json');
  const manifest={build:source.build.Version,rows,files:[...files.values()]};
  file(out,'media/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  console.log(rows.length,'items',files.size,'files',manifest.files.reduce((s,f)=>s+f.bytes,0),'bytes');
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e); process.exitCode=1});
module.exports={select, external};
