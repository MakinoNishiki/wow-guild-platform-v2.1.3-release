'use strict';
// Dedicated loopback origin. Only read public preview files, never site APIs or credentials.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
if(!isMainThread){
  // Only this fixed set can be loaded. No client paths or IDs come from the request.
  require('./illusion-input.cjs').loadIllusions().then(result=>parentPort.postMessage(result));
  return;
}
let packRequest,splitPack;
async function previewPart(url,id){
  if(url==='/illusion-preview.json')return illusionPack();
  if(!splitPack)splitPack=require('./quick-illusions.cjs').split(JSON.parse(await illusionPack()));
  const part=splitPack.get(url.slice(1));
  return part?JSON.stringify(part):illusionPack(id);
}
async function illusionPack(id){
  if(!packRequest)packRequest=new Promise((resolve,reject)=>{
    const worker=new Worker(__filename);
    const timer=setTimeout(()=>{worker.terminate();reject(Error('Client read timeout'))},60000);
    worker.once('message',body=>{clearTimeout(timer);resolve(body);worker.terminate()});
    worker.once('error',reject);
    worker.once('exit',()=>{clearTimeout(timer);reject(Error('Client read stopped'))});
  }).catch(error=>{packRequest=null;throw error});
  const {index,chunks}=await packRequest;
  return id===undefined?index:chunks[id];
}
const repo=path.resolve(__dirname,'../..');
const build='12.1.7.71423';
const local=path.join(process.env.LOCALAPPDATA,'WoWButler','preview');
const pack=path.join(local,'req228',build);
const port=Number(process.argv[2]||55759);
const enhanced=require.main!==module||port!==55758;
const base=process.env.REQ228_BASE||path.join(local,'req231-expansion','candidate-4inhfv');
const files=new Map();
for(const f of ['index.html','collection.css','collection.js','quick.js','wardrobe-search.js','wardrobe-search.css','illusions.json',
  'illusion-panel.js','illusion-panel.css','illusion-viewer.js','illusion-geometry.js','illusion-surface.js']) {
  files.set('/'+f,path.join(__dirname,f));
}
files.set('/',files.get('/index.html'));
for(const f of ['css/main.css','css/wb-home-link.css','css/library-nav.css','assets/brand/wb-shield.svg','assets/brand/favicon-32.png',
  ...['three.module','three.core','GLTFLoader','OrbitControls','BufferGeometryUtils'].map(n=>'js/vendor/three-r180/'+n+'.js')]) {
  files.set('/'+f,path.join(repo,f));
}
// The gallery's framing and shaders are preview-only. Public shop routes stay on their approved renderer.
files.set('/shop.css',path.join(__dirname,'../req231-trading-post/shop.css'));
for(const f of ['display.js','wardrobe/viewer.js','wardrobe/effects.js']) {
  files.set('/'+f,path.join(__dirname,'preview-renderer',path.basename(f)));
}
for(const f of ['room.css','room.js','looks.js','game.js','custom.js','motion.js']) {
  files.set('/wardrobe/'+f,path.join(__dirname,'../req229-dressing-room',f));
}
if(enhanced) {
  files.set('/wardrobe/store-effects.js',files.get('/wardrobe/effects.js'));
  files.set('/wardrobe/effects.js',path.join(__dirname,'raid-effects.js'));
  for(const name of ['omega.js','monk-eyes.js','monk-ribbons.js','head-trims.js','armor-trims.js','weapon-drape.js'])files.set('/wardrobe/'+name,path.join(__dirname,name));
  files.set('/wardrobe/fit.js',path.join(__dirname,'fit.js'));
  files.set('/clothes.js',path.join(__dirname,'clothes.js'));
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg',
  '.png':'image/png','.svg':'image/svg+xml','.bin':'application/octet-stream'};
function resolve(url) {
  if(files.has(url)) return files.get(url);
  if(/^\/illusions\/\d+\.webp$/.test(url))return path.join(pack,'illusions',path.basename(url));
  if(enhanced&&/^\/models\/\d{7}-(?:(?:lit|plain)\.jpg|motion\.webp)$/.test(url))return path.join(pack,'fx',path.basename(url));
  if(enhanced&&/^\/wardrobe\/assets\/effects\/(?:\d+-\d+\.json|t-\d+\.webp)$/.test(url)){
    const f=path.join(pack,'fx',path.basename(url));
    if(fs.existsSync(f)) return f;
  }
  if(/^\/(?:828089[678]\.webp|icons\/\d+\.webp|wardrobe\/(?:effects\/)?index\.json)$/.test(url)) return path.join(pack,url);
  if(/^\/(?:models\/\d+\.(?:jpg|glb)|wardrobe\/(?:motion\/\d+-[01]\.bin|assets\/(?:\d+-[01](?:-\d+)?\.glb|t-\d+\.webp|custom\/(?:\d+-[01]\.(?:glb|json)|t-\d+\.webp)|effects\/(?:\d+-\d+\.json|t-\d+\.webp))))$/.test(url)) {
    const file=path.join(pack,url);
    // Never substitute a store item's model for a missing raid appearance.
    return fs.existsSync(file)||/^\/models\/\d{7}/.test(url)?file:path.join(base,url);
  }
}
const indexes=new Map();
function index(file) {
  const src=file.startsWith('/')?resolve(file):path.join(pack,file),stamp=fs.statSync(src,{throwIfNoEntry:false})?.mtimeMs;
  if(!stamp) return null;
  if(indexes.get(src)?.stamp!==stamp) {
    const data=JSON.parse(fs.readFileSync(src,'utf8'));
    if(file==='/wardrobe/effects/index.json'&&data.build===build){
      // The archived pack predates the zhCN ItemSparse correction.
      const eye=data.hands.find(hand=>hand.id===190710);
      if(eye)eye.name='观察者的笼中之眼';
    }
    indexes.set(src,{stamp,data});
  }
  return indexes.get(src).data;
}
function effectsIndex(){
  const original=index('/wardrobe/effects/index.json');
  if(!enhanced)return original;
  const fx=index('fx/index.json');
  if(original?.build!==build||fx&&fx.build!==build) throw Error('Resource version mismatch');
  const raid={},catalog=JSON.parse(fs.readFileSync(path.join(__dirname,'catalog.json'),'utf8'));
  for(const row of catalog.items)for(const v of row.variants)if(v.source){
    const key=1000000+v.source;
    raid[key]={slot:row.slot,tier:catalog.difficulties.indexOf(v.difficulty),
      layers:fx?.refs?.[key],material:fx?.materials?.[key]};
  }
  return {...original,refs:{...original.refs,raid}};
}
function catalog() {
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'catalog.json'),'utf8'));
  // The source journal still covers the boss. The gallery exposes appearances only.
  data.items=data.items.filter(row=>row.variants.some(v=>v.appearance&&v.source));
  if(enhanced)data.enhanced=true;
  const wardrobe=index('/wardrobe/index.json'),effects=index('/wardrobe/effects/index.json');
  const fits=new Set(wardrobe?.build===build?wardrobe.offers.map(o=>o.id):[]);
  const hands=new Set(effects?.build===build?effects.hands.map(h=>h.id):[]);
  for(const item of data.items) {
    for(const v of item.variants) {
      if(!v.appearance||!v.source) continue;
      v.key=1000000+v.source;
      v.poster=fs.existsSync(resolve('/models/'+v.key+'.jpg'));
      v.glb=fs.existsSync(resolve('/models/'+v.key+'.glb'));
      v.tryOn=wardrobe?.build===build&&(fits.has(v.key)||v.glb&&hands.has(v.key));
      if(enhanced){
        v.lit=fs.existsSync(resolve('/models/'+v.key+'-lit.jpg'));
        v.plain=fs.existsSync(resolve('/models/'+v.key+'-plain.jpg'));
        v.motion=fs.existsSync(resolve('/models/'+v.key+'-motion.webp'));
        v.cloth=['胸部','腿部'].includes(item.slot);
      }
    }
  }
  // Local rendering keys in saved outfits are not client Item IDs. Build the
  // mapping from the item, never from its parent set or an offset calculation.
  const raidIds=new Map(data.items.flatMap(row=>row.variants.map(v=>[v.key,row.id])));
  const pieces=new Set(wardrobe?.offers.flatMap(o=>o.items));
  data.wardrobeItems=[];
  if(wardrobe?.build===build && effects?.build===build){
    for(const piece of [...Array.from(pieces,id=>wardrobe.items[id]),...effects.hands]){
      const {id:key,name,slot,inv,type,bodies}=piece;
      const id=raidIds.get(key)??key;
      if(!Number.isSafeInteger(id)||id<=0||id>=1000000)throw Error('Unmapped wardrobe item');
      const entry={key,id,name,slot,inv,type};
      if(bodies&&bodies.length<wardrobe.characters.length)entry.bodies=bodies;
      data.wardrobeItems.push(entry);
    }
  }
  return data;
}
// Keep the release packer and the reviewed loopback preview on the same resource graph.
if(require.main!==module){
  module.exports={resolve,catalog,effectsIndex,illusionPack};
  return;
}
const seasons=process.argv.includes('--seasons')?require('./seasons.cjs')(local,catalog):null;
http.createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)||req.headers.host!=='127.0.0.1:'+port) return res.writeHead(404).end();
  const url=req.url.split('?')[0];
  const mime=types[path.extname(url||'')]||types['.html'];
  const headers={'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"};
  if(seasons?.(req,res,url,headers))return;
  const effect=/^\/illusions\/fx-([1-9]\d{0,2})\.json$/.exec(url);
  if(enhanced&&(url==='/illusion-preview.json'||url==='/illusions/first.json'||effect)){
    if((req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)||
      (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return res.writeHead(403).end();
    headers['Cross-Origin-Resource-Policy']='same-origin';
    previewPart(url,effect?.[1]).then(body=>body?res.writeHead(200,headers).end(body):res.writeHead(404).end()).catch(error=>{
      console.error('Illusion preview:',error.message);
      res.writeHead(503,headers).end('{}');
    });
    return;
  }
  if(url==='/catalog.json'||url==='/wardrobe/effects/index.json'||url==='/illusions.json') {
    try {
      const data=url==='/illusions.json'?require('./illusion-catalog.cjs').publicCatalog():
        url==='/catalog.json'?catalog():effectsIndex();
      return res.writeHead(200,headers).end(JSON.stringify(data));
    }
    catch(e) {console.error(e.message);return res.writeHead(503).end()}
  }
  const file=resolve(url);
  if(!file) return res.writeHead(404).end();
  fs.readFile(file,(err,content)=>{
    if(err) return res.writeHead(404).end();
    if(file.endsWith('index.html'))content=Buffer.from(content.toString('utf8').replace('<!-- public-analytics -->',
      '<link rel="stylesheet" href="/css/wb-home-link.css"><link rel="stylesheet" href="/css/library-nav.css">'));
    res.writeHead(200,{...headers,'Content-Length':content.length}).end(content);
  });
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
