// Loopback-only storefront preview. No application API, settings, or account data.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const {folder,models,products} = require('./models.cjs');
const files = new Map();
for (const name of ['index.html', 'shop.js', 'shop.css', ...fs.readdirSync(path.join(__dirname,'data'))
  .filter(name => /^\d{4}-\d{2}\.json$/.test(name)).map(name=>'data/'+name)]) {
  files.set('/'+name,path.join(__dirname,name));
}
for (const name of ['js/decorModelViewer.js',...['three.module','three.core','GLTFLoader','OrbitControls','BufferGeometryUtils']
  .map(n=>'js/vendor/three-r180/'+n+'.js'),'css/main.css','css/portal-home.css','assets/brand/wb-shield.svg','assets/brand/favicon-32.png',
  'assets/icons/nav/lootdrop.svg','assets/icons/nav/decor.svg']) {
  files.set('/'+name,path.join(root,name));
}
files.set('/', files.get('/index.html'));
for(const {id} of products) files.set('/icons/'+id+'.webp',path.join(folder,'icons',id+'.webp'));
for (const [itemId] of models) {
  for(const ext of ['glb','jpg']) files.set('/models/'+itemId+'.'+ext,path.join(folder,itemId+'.'+ext));
}
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml','.glb':'model/gltf-binary','.jpg':'image/jpeg','.webp':'image/webp'};
const port = Number(process.argv[2] || 55741);
http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/models.json'&&req.method==='GET') {
    const available=ext=>models.map(([id])=>id).filter(id=>fs.existsSync(path.join(folder,id+ext)));
    const icons=products.map(p=>p.id).filter(id=>fs.existsSync(files.get('/icons/'+id+'.webp')));
    const result={ids:available('.glb'),posters:available('.jpg'),icons};
    return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));
  }
  const file = files.get(url);
  if (!file || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  fs.readFile(file,(err,data)=>{
    if (err) return res.writeHead(404).end();
    res.writeHead(200,{
      'Content-Type':types[path.extname(file)],'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob: https://i.17173cdn.com https://wow.res.netease.com https://nie.res.netease.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
    });
    res.end(data);
  });
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
