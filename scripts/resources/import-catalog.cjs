'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
function variable(file,name){const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context);return JSON.parse(JSON.stringify(context.window[name]));}
function buildSeed(rows){
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'data/static-resources/manifest.json'),'utf8'));
 const files=new Map(manifest.files.map(f=>[f.path,f]));
 const models=variable('js/decorModelManifest.js','DecorModelManifest');
 const dict=require('../../js/decorDict.js');
 const objects=new Map(),entries=[];
 function binding(slot,file,options={}){
  const found=files.get(file);if(!found)return null;
  const kind=file.endsWith('.glb')?'model':/\.(ttf|otf)$/i.test(file)?'font':'image';
  const mime=kind==='model'?'model/gltf-binary':kind==='image'?'image/png':file.endsWith('.otf')?'font/otf':'font/ttf';
  if(!objects.has(found.sha256))objects.set(found.sha256,{id:found.sha256,kind,mime,bytes:found.bytes,storage_key:'legacy/'+file,status:'ready',metadata:{}});
  return {slot,objectId:found.sha256,options};
 }
 for(const row of rows){
  const bindings=[],special=dict.MODEL_ICON_OVERRIDES[row.record_id],room=dict.ROOM_ICON_OVERRIDES[row.record_id],floor=dict.ROOM_FLOOR_PREVIEWS[row.record_id];
  const icon=row.icon_file_id??special?.fallbackIconId;
  if(icon!=null)bindings.push(binding('icon','assets/decor-icons/'+icon+'.png',{priority:10,display:'image'}));
  if(special)bindings.push(binding('preview',special.src,{priority:row.icon_file_id==null||Number(row.icon_file_id)===special.fallbackIconId?0:20,display:'image'}));
  if(room)bindings.push(binding('room',room,{priority:row.icon_file_id==null?0:20,display:'image'}));
  if(floor)bindings.push(binding('floor',floor,{priority:row.icon_file_id==null&&!room?1:20,display:'floor'}));
  const model=row.entry_type===1&&models[row.record_id];
  if(model){
   const options=model.blendModes?{blendModes:model.blendModes,hideBlendModes:row.record_id===28559?[4]:[]}:{};
   const file='assets/decor-models/'+(model.blendModes?'task084/'+row.record_id:'catalog/'+model.assetId)+'.glb';
   const link=binding('model',file,options);if(!link)throw Error('缺少家具模型：'+row.record_id);bindings.push(link);
  }
  entries.push({kind:'decor',key:String(row.record_id),data:row,bindings:bindings.filter(Boolean)});
 }
 const fonts=variable('font-manager/font-review-data.js','FONT_REVIEW'),sources=variable('font-manager/font-install-sources.js','WBFontSources');
 for(const font of fonts){
  const source=sources[font.n];if(!source)throw Error('字体缺少安装源：'+font.n);
  const original=binding('original','font-manager/'+source[2]);if(!original)throw Error('字体原件未纳入固定清单：'+font.n);
  const key=crypto.createHash('sha256').update(font.n).digest('hex').slice(0,24);
  entries.push({kind:'font',key,data:{...font,name:font.n,source:font.h||font.u,license:font.l,legacySource:source,legacySampleName:font.n},bindings:[original]});
 }
 for(const key of ['alliance','horde','wb-shield','alliance-v2','horde-v2','wb-shield-v2']){
  const image=binding('image','assets/decor-brand/wm-'+key+'.png');
  const name=({'alliance':'联盟水印','horde':'部落水印','wb-shield':'管家水印','alliance-v2':'联盟水印（当前样式）','horde-v2':'部落水印（当前样式）','wb-shield-v2':'管家水印（当前样式）'})[key];
  if(image)entries.push({kind:'brand',key,data:{name,slot:key},bindings:[image]});
 }
 return {objects:[...objects.values()],entries,summary:{entries:entries.length,objects:objects.size,decor:rows.length,fonts:fonts.length}};
}
async function importSeed(command,actor,seed){
 for(let i=0;i<seed.objects.length;i+=100)await command(actor,'import',{objects:seed.objects.slice(i,i+100)});
 for(let i=0;i<seed.entries.length;i+=20)await command(actor,'import',{entries:seed.entries.slice(i,i+20)});
 return seed.summary;
}
if(require.main===module){
 const catalog=process.argv[2];
 if(!catalog){console.error('用法：node scripts/resources/import-catalog.cjs <已核对的家具快照.json> [输出.json]；仅生成导入资料，不读取凭据或自动写生产。');process.exitCode=1;}
 else{const seed=buildSeed(JSON.parse(fs.readFileSync(path.resolve(catalog),'utf8')));if(process.argv[3])fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify(seed));console.log(JSON.stringify(seed.summary));}
}
module.exports={buildSeed,importSeed};
