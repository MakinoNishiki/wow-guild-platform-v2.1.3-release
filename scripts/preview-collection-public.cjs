'use strict';
// Local replica of the app + Caddy split. No credentials, tracking or API proxy.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const rules=fs.readFileSync(path.join(root,'scripts/resources/collection.caddy'),'utf8');
const release=rules.match(/root \* \/srv\/wowbutler-resources\/collection-([a-f0-9]{12})\/public/)[1];
function replica(target=path.join(process.env.LOCALAPPDATA,'WoWButler/releases/req228',release)){
  const handle=require('../lib/collection/routes.cjs').createCollectionRoutes(root);
  const manifest=JSON.parse(fs.readFileSync(path.join(target,'release-inventory.json'),'utf8'));
  const match=new RegExp(rules.match(/path_regexp wb_collection_assets (.+)/)[1].trim());
  const files=new Map();
  const shop=process.env.REQ228_BASE||path.join(process.env.LOCALAPPDATA,'WoWButler/preview/req231-expansion/candidate-4inhfv');
  for(const {url,source} of manifest.files){
    assert(match.test('/collection/'+url),url);
    files.set('/collection/'+url,path.join(source==='shop'?shop:path.join(target,'public'),url));
  }
  const type={'.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.glb':'model/gltf-binary','.json':'application/json','.bin':'application/octet-stream'};
  console.log('Ready',files.size);
  return function serve(req,res,url) {
    let file=files.get(url);
    if(!file && handle(req,res,url))return;
    if(/^\/(css\/(?:main|wb-home-link|library-nav)[.]css|js\/(?:track|libraryNav)[.]js|assets\/brand\/(wb-shield[.]svg|favicon-32[.]png)|js\/vendor\/three-r180\/[a-zA-Z.0-9-]+[.]js)$/.test(url))file=path.join(root,url);
    if(!file || !fs.existsSync(file))return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':type[path.extname(file)],'Content-Length':fs.statSync(file).size});
    if(req.method==='HEAD')return res.end();
    fs.createReadStream(file).pipe(res);
  };
}
module.exports=replica;
if(require.main===module){
  const serve=replica(process.argv[3]);
  const {libraryRoute}=require('../lib/library-routes.cjs');
  http.createServer((req,res)=>{
    const url=libraryRoute(req,res,req.url.split('?')[0]);
    if(!url)return;
    if(url==='/')return res.writeHead(302,{Location:'/library/collection/'}).end();
    if(url==='/api/track')return res.writeHead(204).end();
    serve(req,res,url);
  }).listen(Number(process.argv[2]||55876),'127.0.0.1');
}
