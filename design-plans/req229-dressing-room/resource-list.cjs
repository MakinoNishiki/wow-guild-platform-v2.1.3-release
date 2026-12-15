// Prepare an offline inventory for one future resource release. Never upload
// anything, walk the client install or include saved looks or test pictures.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {folder:shop,models,products}=require('../req231-trading-post/models.cjs');
const build=path.basename(shop);
const room=path.resolve(shop,'../../req229',build,'public');
const root=fs.realpathSync(path.resolve(__dirname,'../..'));
const target=path.resolve(room,'../release-inventory.json');
const files=[];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const dir of [room,shop]) {
  const relative=path.relative(root,fs.realpathSync(dir));
  assert(path.isAbsolute(relative)||relative.startsWith('..'+path.sep),'资源必须放在代码仓库外');
}
function add(base,relative,url) {
  const file=path.join(base,relative);
  assert(fs.lstatSync(file).isFile()&&fs.realpathSync(file).startsWith(fs.realpathSync(base)+path.sep),relative);
  const data=fs.readFileSync(file);
  assert(data.length>0,relative);
  files.push({group:base===shop?'req231':'req229',relative,url,bytes:data.length,sha256:digest(data)});
}
// Keep unused intermediate layers out of the future resource upload.
const effects=JSON.parse(fs.readFileSync(path.join(room,'effects/index.json')));
const referenced=new Set(['index.json']);
for(const ref of Object.values(effects.refs)) for(const {key} of Object.values(ref).flat()) {
  assert(/^\d+-\d+$/.test(key));
  const file=key+'.json';
  if(referenced.has(file)) continue;
  referenced.add(file);
  const layers=JSON.parse(fs.readFileSync(path.join(room,'effects',file)));
  for(const layer of layers) for(const image of layer.images) referenced.add(image.file);
}
function scan(dir,pattern) {
  for(const entry of fs.readdirSync(path.join(room,dir),{withFileTypes:true})) {
    if(!dir&&['effects','motion','custom'].includes(entry.name)&&entry.isDirectory()) continue;
    if(!dir&&entry.name==='index.json') continue;
    if(!dir&&/^look-(262856|262861|279429|279434)\.jpg$/.test(entry.name)) {
      add(room,entry.name,'models/'+entry.name.slice(5));
      continue;
    }
    assert(entry.isFile()&&pattern.test(entry.name),'未登记的资源 '+entry.name);
    if(dir==='effects/'&&!referenced.delete(entry.name)) continue;
    const relative=dir+entry.name;
    add(room,relative,'wardrobe/'+(dir==='motion/'||relative==='effects/index.json'?'':'assets/')+relative);
  }
}
for(const file of ['index.json','effects/index.json']) assert.equal(JSON.parse(fs.readFileSync(path.join(room,file))).build,build);
add(room,'index.json','wardrobe/index.json');
scan('',/^(\d+-[01](-\d+)?\.glb|t-\d+\.webp)$/);
scan('custom/',/^(\d+-[01]\.(json|glb)|t-\d+\.webp)$/);
scan('effects/',/^(index\.json|\d+-\d+\.json|t-\d+\.webp)$/);
assert.equal(referenced.size,0,'缺少光效资源 '+[...referenced].join(', '));
scan('motion/',/^\d+-[01]\.bin$/);
for(const [id] of models) for(const ext of ['glb','jpg']) add(shop,id+'.'+ext,'models/'+id+'.'+ext);
for(const {id} of products) add(shop,'icons/'+id+'.webp','icons/'+id+'.webp');
for(const {id} of effects.hands.filter(h=>!h.archive)) for(const suffix of ['.mp4','-lit.jpg']) add(shop,id+suffix,'models/'+id+suffix);
const archived=require('../req231-trading-post/archive.cjs')({strict:true});
const {archive}=archived;
for(const [id,dir] of archived.files) {
  const suffixes=['.glb','.jpg'];
  if(fs.existsSync(path.join(shop,dir,id+'.mp4'))) suffixes.push('.mp4','-lit.jpg');
  for(const suffix of suffixes) add(shop,dir+'/'+id+suffix,'models/'+id+suffix);
}
for(const h of effects.hands) if(h.archive) assert(archived.files.has(h.id),'缺少往期手持物 '+h.id);
const pastIcons=require('../req231-trading-post/history-map.cjs')({required:true});
for(const iconId of new Set(pastIcons.map(row=>row[2]))) add(shop,'history-icons/'+iconId+'.webp','icons/history-'+iconId+'.webp');
const urls=new Set(files.map(f=>f.url));
assert.equal(urls.size,files.length);
for(const {id} of JSON.parse(fs.readFileSync(path.join(room,'index.json'))).characters) {
  for(const part of ['motion/'+id+'.bin','assets/custom/'+id+'.glb','assets/custom/'+id+'.json']) assert(urls.has('wardrobe/'+part),part);
}
files.sort((a,b)=>a.url<b.url?-1:1);
const bytes=files.reduce((n,f)=>n+f.bytes,0);
const result=JSON.stringify({build,bytes,files,pastIcons,archive},null,2);
if(process.argv.includes('--check')) assert(fs.readFileSync(target,'utf8')===result,'清单与当前资源不一致，请先复查来源');
else fs.writeFileSync(target,result);
console.log(build,files.length,'files',bytes,'bytes',digest(result));
