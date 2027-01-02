'use strict';
// Offline REQ-260 export. Only the checked PNGs under media/assets are public.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const recipes=require('../../js/decorRecipes.json');
const artwork=require('../../js/decorRecipeIcons.json');
const icons=Object.fromEntries(Object.entries(artwork).map(([item,[file]])=>[item,file]));

async function exportIcons(destination, auditClient, loadBLP){
  const target=path.resolve(destination);
  const outputPath=path.join(fs.realpathSync.native(path.dirname(target)),path.basename(target));
  const relative=path.relative(fs.realpathSync.native(path.resolve(__dirname,'../..')),outputPath);
  assert(path.isAbsolute(relative)||relative.startsWith('..'+path.sep),'Choose an external output folder');
  assert(!fs.existsSync(outputPath),'Each export needs a new folder');
  const ids=[...new Set(Object.values(icons))].sort((a,b)=>a-b);
  assert.deepEqual(Object.keys(icons),Object.keys(recipes.materials));
  assert.equal(ids.length,622);
  const source=await auditClient();
  assert.equal(source.build.Version,recipes.build);
  const BLP=loadBLP();
  const files=[];
  fs.mkdirSync(path.join(outputPath,'assets/decor-icons'),{recursive:true});
  for(const id of ids){
    assert(Number.isSafeInteger(id)&&id>0);
    const image=new BLP(await source.getFile(id,false,true,false));
    const bytes=image.toPNG().raw;
    assert(bytes.readUInt32BE()===0x89504e47 && bytes.length>128,'Bad image '+id);
    const key='assets/decor-icons/'+id+'.png';
    fs.writeFileSync(path.join(outputPath,key),bytes,{flag:'wx'});
    files.push({path:key,bytes:bytes.length,sha256:sha(bytes),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
  }
  const manifest={build:recipes.build,rows:Object.keys(icons).map(id=>({item_id:Number(id),icon_file_id:icons[id]})),files};
  const data=JSON.stringify(manifest)+'\n';
  fs.writeFileSync(path.join(outputPath,'manifest.json'),data,{flag:'wx'});
  console.log(manifest.rows.length,'items',files.length,'files',files.reduce((s,f)=>s+f.bytes,0),'bytes',sha(data));
}

if(require.main===module){
  const {auditClient}=require('../../design-plans/req228-collection/illusion-input.cjs');
  const loadBLP=()=>require('./out/wow.export-main/src/js/casc/blp.js');
  exportIcons(process.argv[2],auditClient,loadBLP).catch(e=>{console.error(e);process.exitCode=1});
}
module.exports={exportIcons};
