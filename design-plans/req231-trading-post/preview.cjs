// Loopback-only storefront preview. No application API, settings, or account data.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const {folder,models,products} = require('./models.cjs');
const files = new Map();
for (const name of ['index.html', 'shop.js', 'shop.css', 'display.js', 'archive-view.js', ...fs.readdirSync(path.join(__dirname,'data'))
  .filter(name => /^(?:\d{4}-\d{2}|archive-20(?:24|25|26))\.json$/.test(name)).map(name=>'data/'+name)]) {
  files.set('/'+name,path.join(__dirname,name));
}
for (const name of ['css/wb-home-link.css','js/tradingPostPicks.js','js/decorModelViewer.js',...['three.module','three.core','GLTFLoader','OrbitControls','BufferGeometryUtils']
  .map(n=>'js/vendor/three-r180/'+n+'.js'),'css/main.css','css/portal-home.css','assets/brand/wb-shield.svg','assets/brand/favicon-32.png',
  'assets/icons/nav/lootdrop.svg','assets/icons/nav/decor.svg']) {
  files.set('/'+name,path.join(root,name));
}
files.set('/', files.get('/index.html'));
const wardrobe=path.join(folder,'..','..','req229',path.basename(folder),'public');
function fittingIndex() {
  try {
    const index=JSON.parse(fs.readFileSync(path.join(wardrobe,'index.json'),'utf8'));
    if(index.build===path.basename(folder)&&index.characters.length) return index;
  } catch { /* Optional offline assets not built on this machine. */ }
}
for(const name of ['room.css','room.js','viewer.js','motion.js','custom.js','game.js','looks.js','effects.js']) {
  files.set('/wardrobe/'+name,path.join(__dirname,'../req229-dressing-room',name));
}
files.set('/wardrobe/index.json',path.join(wardrobe,'index.json'));
const looks=[262856,262861,279429,279434];
for(const id of looks) files.set('/models/'+id+'.jpg',path.join(wardrobe,'look-'+id+'.jpg'));
for(const {id} of products) files.set('/icons/'+id+'.webp',path.join(folder,'icons',id+'.webp'));
const pastIcons=require('./history-map.cjs')();
for(const [, ,iconId] of pastIcons) files.set('/icons/history-'+iconId+'.webp',path.join(folder,'history-icons',iconId+'.webp'));
const archived=require('./archive.cjs')();
const modelFiles=new Map([...models.map(([id])=>[id,'']),...archived.files]);
for (const [itemId,dir] of modelFiles) {
  for(const suffix of ['.glb','.jpg','-lit.jpg','.mp4']) files.set('/models/'+itemId+suffix,path.join(folder,dir,itemId+suffix));
}
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml','.glb':'model/gltf-binary','.jpg':'image/jpeg','.webp':'image/webp'};
types['.bin']='application/octet-stream';
types['.mp4']='video/mp4';
const port = Number(process.argv[2] || 55741);
http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/js/track.js') return res.writeHead(200,{'Content-Type':'application/javascript'}).end();
  if(url==='/models.json'&&req.method==='GET') {
    const available=ext=>[...modelFiles.keys()].filter(id=>fs.existsSync(files.get('/models/'+id+ext)));
    const icons=products.map(p=>p.id).filter(id=>fs.existsSync(files.get('/icons/'+id+'.webp')));
    const tryOn=fittingIndex()?.offers.map(o=>o.id)||[];
    if(tryOn.length) {
      try {
        const ext=JSON.parse(fs.readFileSync(path.join(wardrobe,'effects/index.json'),'utf8'));
        if(ext.build===path.basename(folder)) for(const item of ext.hands) {
          if(files.has('/models/'+item.id+'.glb')&&fs.existsSync(files.get('/models/'+item.id+'.glb'))) tryOn.push(item.id);
        }
      } catch { /* The previous preview does not need the optional effects cache. */ }
    }
    const posters=available('.jpg').concat(looks.filter(id=>tryOn.includes(id)&&fs.existsSync(files.get('/models/'+id+'.jpg'))));
    const clips=available('.mp4').filter(id=>fs.existsSync(files.get('/models/'+id+'-lit.jpg')));
    const {archive}=archived;
    const result={ids:available('.glb'),posters,icons,tryOn,clips,pastIcons,archive};
    return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));
  }
  const asset=/^\/wardrobe\/assets\/((?:[0-9]+-[01](?:-[0-9]+)?\.glb|t-[0-9]+\.webp))$/.exec(url);
  const addOn=/^\/wardrobe\/(?:assets\/)?(motion\/\d+-[01]\.bin|custom\/(?:\d+-[01]\.(?:glb|json)|t-\d+\.webp)|effects\/(?:index\.json|\d+-\d+\.json|t-\d+\.webp))$/.exec(url);
  const file = asset?path.join(wardrobe,asset[1]):addOn?path.join(wardrobe,addOn[1]):files.get(url);
  if (!file || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  fs.readFile(file,(err,data)=>{
    if (err) return res.writeHead(404).end();
    if(file.endsWith('index.html')) {
      // This single-module preview has neither the library router nor sibling pages.
      data=Buffer.from(data.toString('utf8')
        .replaceAll('="/trading-post/', '="')
        .replace(/^.*(?:library-nav\.css|libraryNav\.js|class="wb-library-nav").*$/gm,''));
    }
    if(file.endsWith('.mp4')) {
      const range=req.headers.range;
      const match=range&&/^bytes=(\d+)-(\d*)$/.exec(range);
      const first=match?Number(match[1]):0,last=match?.[2]?Math.min(Number(match[2]),data.length-1):data.length-1;
      if(first>last) return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
      if(match) res.setHeader('Content-Range','bytes '+first+'-'+last+'/'+data.length);
      return res.writeHead(match?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes',
        'Content-Length':last-first+1,'Cache-Control':'private,max-age=120'}).end(data.subarray(first,last+1));
    }
    res.writeHead(200,{
      'Content-Type':types[path.extname(file)],'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob: https://i.17173cdn.com https://wow.res.netease.com https://nie.res.netease.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
    });
    res.end(data);
  });
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
