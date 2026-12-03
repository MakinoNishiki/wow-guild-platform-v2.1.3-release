'use strict';
const {HASH}=require('./storage.cjs');
const {fail}=require('./access.cjs');
const path=require('node:path'),{spawn}=require('node:child_process');
const slots={decor:['icon','preview','room','floor','model'],font:['original','sample','license'],brand:['image']};
const brands=new Set(['alliance','horde','wb-shield','alliance-v2','horde-v2','wb-shield-v2']);
const fields={decor:'record_id entry_type item_id name icon_file_id asset_id model_scene_id quality size placement_cost category_ids subcategory_ids source_text sources tags indoors outdoors can_customize first_acquisition_bonus client_version run_id collected_at',font:'name n t s b h l u pack bothHits hanCount style aliases sourceFile source license licenseUrl licenseText legacySource legacySampleName',brand:'name slot'};
function validateOptions(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw fail(400,'资源展示参数格式错误');
 for(const [key,item]of Object.entries(value)){
  if(['blendModes','hideBlendModes','hiddenPrimitiveIndices'].includes(key)){
   if(!Array.isArray(item)||item.length>4096||item.some(n=>!(key==='blendModes'&&n===null)&&(!Number.isInteger(n)||n<0||n>65535)))throw fail(400,'模型展示参数无效');
  }else if(key==='priority'){if(!Number.isInteger(item)||item<0||item>100)throw fail(400,'回退优先级无效');}
  else if(key==='display'){if(!['image','floor','model'].includes(item))throw fail(400,'预览方式无效');}
  else throw fail(400,'存在不支持的展示参数');
 }
 return value;
}
function validateEntry(input){
 if(!input||!slots[input.kind]||typeof input.key!=='string'||!input.key||input.key.length>160||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw fail(400,'资源类型、编号或修订号无效');
 const data=input.data;
 if(!data||Array.isArray(data)||typeof data!=='object'||JSON.stringify(data).length>200000||typeof(data.name||data.n)!=='string'||!(data.name||data.n).trim()||(data.name||data.n).length>160)throw fail(400,'请填写有效名称和资料');
 if(Object.keys(data).some(key=>!fields[input.kind].split(' ').includes(key)))throw fail(400,'存在不支持的资料字段');
 if(input.kind==='decor'){
  if(!/^[1-9]\d{0,9}$/.test(input.key)||Number(input.key)>2147483647||data.record_id!==Number(input.key))throw fail(400,'家具编号必须为一致的真实正整数');
  if(![1,2].includes(data.entry_type))throw fail(400,'请选择家具或房型');
  for(const key of ['placement_cost','item_id','icon_file_id','asset_id'])if(data[key]!=null&&(!Number.isSafeInteger(data[key])||data[key]<0))throw fail(400,'游戏编号和容量必须为非负整数');
  for(const key of ['category_ids','subcategory_ids'])if(data[key]!=null&&(!Array.isArray(data[key])||data[key].length>128||data[key].some(n=>!Number.isSafeInteger(n)||n<0)))throw fail(400,'家具分类格式无效');
  for(const key of ['indoors','outdoors','can_customize'])if(data[key]!=null&&typeof data[key]!=='boolean')throw fail(400,'摆放条件格式无效');
  for(const key of ['quality','size','placement_cost','first_acquisition_bonus'])if(data[key]!=null&&(!Number.isInteger(data[key])||data[key]<0||data[key]>32767))throw fail(400,'品质、尺寸或容量超出范围');
  if(data.quality>7)throw fail(400,'品质超出范围');
  if(data.tags!=null&&(typeof data.tags!=='object'||Array.isArray(data.tags)||Object.entries(data.tags).some(([key,value])=>!/^\d+$/.test(key)||typeof value!=='string'||value.length>160)))throw fail(400,'标签格式无效');
 }
 if(input.kind==='font'&&(!(data.license||data.l)||!(data.source||data.u||data.h)))throw fail(400,'请填写字体来源与许可');
 if(input.kind==='font'){
  if(!(data.licenseText||data.licenseUrl||data.u||data.legacySource?.[3]))throw fail(400,'请提供许可原文或许可网址');
  let url;try{url=new URL(data.source||data.u||data.h);}catch{throw fail(400,'字体来源请填写有效网址');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw fail(400,'字体来源网址格式不安全');
  for(const value of [data.source,data.h,data.licenseUrl,data.u].filter(Boolean)){
   let license;try{license=new URL(value);}catch{throw fail(400,'许可网址格式无效');}
   if(!['http:','https:'].includes(license.protocol)||license.username||license.password)throw fail(400,'许可网址格式不安全');
  }
 }
 if(input.kind==='brand'&&!brands.has(input.key))throw fail(400,'不支持的品牌槽位');
 if(!Array.isArray(input.bindings)||input.bindings.length>slots[input.kind].length)throw fail(400,'资源绑定格式无效');
 const seen=new Set();
 const bindings=input.bindings.map(binding=>{
  if(!binding||!slots[input.kind].includes(binding.slot)||binding.objectId!==null&&!HASH.test(binding.objectId||''))throw fail(400,'资源槽位或对象编号无效');
  if(seen.has(binding.slot))throw fail(400,'同一资源槽位不能重复绑定');seen.add(binding.slot);
  return {slot:binding.slot,objectId:binding.objectId,options:validateOptions(binding.options)};
 });
 return {...input,data,bindings};
}
function publicCatalog(snapshot){
 if(!snapshot?.managed)return {managed:false};
 const objects=(snapshot.objects||[]).map(object=>{
  const legacy=object.storage_key.startsWith('legacy/');
  const url=legacy?'/static-resources/20261203-v1/'+object.storage_key.slice(7):'/static-resources/'+snapshot.id+'/'+object.storage_key;
  return {id:object.id,kind:object.kind,mime:object.mime,bytes:object.bytes,url,metadata:object.metadata||{}};
 });
 return {managed:true,id:snapshot.id,generation:snapshot.generation||0,entries:snapshot.entries.map(({kind,key,data,deleted})=>({kind,key,data,deleted})),bindings:snapshot.bindings,objects};
}
function rawSource(text){
 if(text.includes('|cFFFFD200'))return text;
 return text.split(/\r?\n/).map(line=>{
  const match=/^(商人出售|商人|专业技能|任务|成就|掉落|商城|游戏商城|宝藏|事件|地区|价格|阵营|分类|名望)[：:]\s*(.*)$/.exec(line.trim());
  if(!match)return line.trim();
  let value=match[2];
  if(match[1]==='价格')value=value.replace(/(\d+)\s*金/g,'$1|TInterface/MoneyFrame/UI-GoldIcon:0|t').replace(/(\d+)\s*[×x]\s*货币\s*(\d+)/g,'$1|Hcurrency:$2|h|Tcurrency:0|t|h').replace(/(\d+)\s*[×x]\s*物品\s*(\d+)/g,'$1|Hitem:$2|h|Titem:0|t|h');
  return '|cFFFFD200'+match[1]+'：|r'+value;
 }).join('|n');
}
function parseSources(texts){
 const program='import importlib.util,json,sys; s=importlib.util.spec_from_file_location("wb_sources",sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); json.dump([m.parse_source_text(t) for t in json.load(sys.stdin)],sys.stdout,ensure_ascii=False)';
 return new Promise((resolve,reject)=>{
  const child=spawn(process.env.WB_RESOURCE_PYTHON||'python3',['-c',program,path.resolve(__dirname,'../../scripts/decor/parse_source.py')],{windowsHide:true,env:{...process.env,PYTHONUTF8:'1'},stdio:['pipe','pipe','pipe']});
  const chunks=[];let size=0;const timer=setTimeout(()=>child.kill(),30000);
  child.stdout.on('data',part=>{size+=part.length;if(size>8*1024*1024)child.kill();else chunks.push(part);});
  child.stderr.resume();child.once('error',()=>{clearTimeout(timer);reject(fail(503,'来源处理器暂不可用'));});
  child.once('close',code=>{clearTimeout(timer);if(code!==0)return reject(fail(503,'来源解析失败，请检查处理器配置'));try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{reject(fail(503,'来源解析结果无效'));}});
  child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(texts));
 });
}
async function normalizeSources(input,previous){
 if(input.kind!=='decor')return input;
 const data={...input.data};
 if((data.source_text||'')===(previous?.source_text||'')&&previous){
  if(JSON.stringify(data.sources||[])!==JSON.stringify(previous.sources||[]))throw fail(400,'请通过获取途径字段修改来源，避免资料不一致');
  return input;
 }
 data.source_text=rawSource(data.source_text||'');
 const [[sources,anomalies]]=await parseSources([data.source_text]);
 if(data.source_text.trim()&&!sources.length)throw fail(400,'来源请按“商人：姓名”或“任务：名称”等格式填写');
 if(anomalies.some(message=>message.includes('价格残差')))throw fail(400,'价格请填写“500 金”或“100 × 货币 824”');
 data.sources=sources;return {...input,data};
}
module.exports={validateEntry,validateOptions,publicCatalog,slots,brands,normalizeSources,parseSources,rawSource};
