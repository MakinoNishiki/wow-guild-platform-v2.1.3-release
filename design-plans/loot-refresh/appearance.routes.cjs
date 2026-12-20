'use strict';
// Serve a private overlay from the validated wardrobe release. Never expose a
// caller-supplied filename, the client archive, or a production analytics route.
const path=require('node:path'),fs=require('node:fs');
const {gzipSync}=require('node:zlib');
const repo=path.resolve(__dirname,'../..');
const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
const release=path.join(local,'releases/req228/766c44dc56a1');
const shop=path.join(local,'preview/req231-expansion/candidate-4inhfv');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const api='/collection/';
const wardrobe=api+'wardrobe/';
const validKey=({id,key,src})=>Number.isSafeInteger(key)&&Number.isSafeInteger(src)&&key===1000000+src&&src>0&&Number.isSafeInteger(id)&&id>0;
// Scope these changes to this local origin. The game code and the slot
// picker MUST share the same inventory rules. A main-hand axe is never type 13.
function localRoom(json,scope){
  function overlay(name,...changes){
    let source=fs.readFileSync(path.join(__dirname,'../req229-dressing-room',name),'utf8');
    for(const [from,to] of changes){
      if(source.split(from).length!==2)throw Error('Recheck local wardrobe adapter: '+name);
      source=source.replace(from,to);
    }
    json.set(wardrobe+name,Buffer.from(source));
  }
  overlay('game.js',["['主手',[13,15,17,26]]","['主手',[13,15,17,21,26]]"]);
  // A gallery rollback must never let its outdated picker edit a new loot look.
  const storage=scope?[["const storageKey='wb.trial.wardrobe.v1';","const storageKey='wb.loot.wardrobe.v1';"]]:[];
  overlay('looks.js',["['/trading-post/','/collection/'].some(path=>location.pathname.startsWith(path))","false"],...storage);
  overlay('room.js',
    ['机械四肢无法单独展示手套或鞋靴','机械四肢无法展示护腕、手套或鞋靴'],
    ['手套和鞋靴只保留选择','护腕、手套和鞋靴无法显示']);
}
// items.json is written last by the exporter. A partially written pack must
// not be advertised. Only mount files referenced by a validated body.
function multiRace(dir,{assets,json,menu,catalog,scope}){
  const manifest=path.join(dir,'items.json');
  if(!fs.existsSync(manifest))return false;
  const {build,avatar,rows}=read(manifest);
  const index=read(path.join(dir,'wardrobe/index.json'));
  if(build!=='12.1.7.71535'||avatar!==catalog.build||index.build!==avatar)throw Error('Unknown appearance pack');
  const characters=new Map(index.characters.map(c=>[c.id,c]));
  if(scope){
    // Remove other loot from the picker AND the WB1/game importer, retaining
    // the base wardrobe. Never write the filtered index back to the asset pack.
    const excluded=new Set(rows.filter(r=>!scope.has(r.id)).map(r=>r.key));
    index.offers=index.offers.filter(o=>!excluded.has(o.id));
    for(const key of excluded){
      delete index.items[key];
      for(const c of characters.values())delete c.equipment[key];
    }
  }
  const offers=new Map(index.offers.map(o=>[o.id,o]));
  const taken=new Set(menu.map(m=>m.key)),samples=new Map(),verified=new Set();
  const {defaults}=index;
  const layers=Object.fromEntries([defaults.pants,defaults.shirt].map(id=>[id,index.items[id].layer]));
  // Also disable individual shop items in the picker when a race's native
  // slot mask prevents rendering them. Do not disable entire legacy sets.
  for(const old of catalog.wardrobeItems){
    const eligible=index.characters.filter(c=>!c.hiddenSlots?.includes(old.slot));
    if(eligible.length!==characters.size){
      old.bodies=eligible.filter(c=>!old.bodies||old.bodies.includes(c.id)).map(c=>c.id);
    }
  }
  function register(file,pattern){
    if(verified.has(file))return true;
    if(!pattern.test(file))return false;
    const localFile=path.join(dir,'wardrobe',file);
    if(!fs.statSync(localFile,{throwIfNoEntry:false})?.size)return false;
    if(file.startsWith('motion/')||!assets.has(wardrobe+file))assets.set(wardrobe+file,localFile);
    verified.add(file);
    return true;
  }
  for(const row of rows){
    if(scope&&!scope.has(row.id))continue;
    const {id,key,src,name,slot,difficulty,layer,inventory}=row;
    const piece=index.items[key],offer=offers.get(key);
    if(!validKey(row)||taken.has(key)||piece?.id!==key||piece.source!==src||piece.slot!==slot||
      piece.inventory!==inventory||piece.layer!==layer||offer?.items?.length!==1||offer.items[0]!==key)throw Error('Invalid wardrobe entry '+key);
    taken.add(key);
    const bodies=row.bodies.filter(body=>{
      const c=characters.get(body),equipment=c?.equipment[key];
      if(!equipment||c.hiddenSlots?.includes(slot)||!piece.bodies.includes(body)||!offer.bodies.includes(body))return false;
      const files=[equipment.mesh,equipment.cape,...equipment.layers.map(x=>x.file)].filter(Boolean);
      return files.length>0&&register('motion/'+body+'.bin',/^motion\/\d+-[01]\.bin$/)&&
        files.every(file=>register('assets/'+file,/^assets\/(?:a-[a-f0-9]{64}\.glb|t-\d+\.webp)$/));
    });
    // Both the room's selection and game/shared code validation use this list.
    piece.bodies=offer.bodies=bodies;
    if(!bodies.length)continue;
    const sample=bodies.includes('1-0')?'1-0':bodies[0];
    const character=characters.get(sample);
    if(!samples.has(sample)){
      const equipment=Object.fromEntries([defaults.shirt,defaults.pants].map(id=>[id,character.equipment[id]]));
      samples.set(sample,{...character,equipment});
    }
    samples.get(sample).equipment[key]=character.equipment[key];
    menu.push({id,key,name,slot,source:src,difficulty,layer,sample,tryOn:true,bodyCount:bodies.length});
    catalog.wardrobeItems.push({id,key,name:piece.name,slot,bodies:bodies.length===characters.size?undefined:bodies});
  }
  for(const [body,avatar] of samples){
    json.set(api+'mannequin/'+body+'.json',Buffer.from(JSON.stringify({avatar,defaults,layers})));
  }
  json.set(wardrobe+'index.json',Buffer.from(JSON.stringify(index)));
  return true;
}
module.exports=(external,scope=null,inventory=null,extendPreview=null)=>{
  const assets=new Map(),json=new Map();
  const menu=[];
  const extra=path.join(external,'appearance');
  const handle=require('../../lib/collection/routes.cjs').createCollectionRoutes(repo);
  if(fs.existsSync(path.join(release,'release-inventory.json'))){
    const manifest=read(path.join(release,'release-inventory.json'));
    const allowed=new RegExp(fs.readFileSync(path.join(repo,'scripts/resources/collection.caddy'),'utf8').match(/path_regexp wb_collection_assets (.+)/)[1].trim());
    for (const {url,source} of manifest.files){
      if(allowed.test(api+url)&&/^(models|wardrobe)\//.test(url)){
        assets.set(api+url,path.join(source==='shop'?shop:path.join(release,'public'),url));
      }
    }
    const catalog=read(path.join(release,'public/catalog.json'));
    const effects=read(assets.get(api+'wardrobe/effects/index.json'));
    localRoom(json,scope);
    for(const row of catalog.items){
      if(scope&&!scope.has(row.id))continue;
      for(const v of row.variants){
        if(v.tryOn)menu.push({id:row.id,key:v.key,name:row.name,type:row.type,slot:row.slot,source:v.source,
          difficulty:v.difficulty,glb:v.glb,cloth:v.cloth,tryOn:true,collection:true,
          bodyCount:catalog.wardrobeItems.find(g=>g.key===v.key)?.bodies?.length});
      }
    }
    if(fs.existsSync(path.join(extra,'index.json'))){
      const {build,rows}=read(path.join(extra,'index.json'));
      if(build!=='12.1.7.71535')throw Error('Unknown item appearance build');
      for(const {id,key,name,type,inv,sheath,src,difficulty} of rows){
        if(scope&&!scope.has(id))continue;
        if(!Number.isSafeInteger(key)||!Number.isSafeInteger(src)||key!==1000000+src||
          !Number.isSafeInteger(id)||id<=0||menu.some(m=>m.key===key)||!fs.existsSync(path.join(extra,key+'.glb')))continue;
        const tryOn=[13,14,15,17,21,23,26].includes(inv);
        const label=name+' · '+difficulty;
        assets.set(api+'models/'+key+'.glb',path.join(extra,key+'.glb'));
        menu.push({id,key,name,type,difficulty,glb:true,tryOn,inv,source:src});
        if(tryOn){
          effects.hands.push({id:key,name:label,type,inv,sheath,source:src});
          // Enable camera framing of held models, without inventing FX layers.
          effects.refs.raid[key]={slot:[14,23].includes(inv)?'副手':'主手'};
          catalog.wardrobeItems.push({id,key,name:label,type,inv});
        }
      }
    }
    const armor=path.join(extra,'armor');
    if(!multiRace(path.join(extra,'races'),{assets,json,menu,catalog,scope})&&!scope&&fs.existsSync(path.join(armor,'index.json'))){
      const {build,avatar,rows}=read(path.join(armor,'index.json'));
      const index=read(assets.get(api+'wardrobe/index.json'));
      if(build!=='12.1.7.71535'||index.build!==avatar)throw Error('Unknown armor or avatar build');
      const human=index.characters.find(x=>x.id==='1-0');
      const motion=path.join(armor,'1-0.bin');
      if(!fs.existsSync(motion))throw Error('Missing armor motion bindings');
      assets.set(api+'wardrobe/motion/1-0.bin',motion);
      for(const {id,key,name,slot,difficulty,src,layer,equipment} of rows){
        if(!Number.isSafeInteger(key)||!Number.isSafeInteger(src)||key!==1000000+src||
          !Number.isSafeInteger(id)||id<=0||menu.some(m=>m.key===key)||human.equipment[key])continue;
        const files=[equipment.mesh,equipment.cape,...equipment.layers.map(x=>x.file)].filter(Boolean);
        if(!files.length||files.some(x=>!(/^(?:1-0-\d+\.glb|t-\d+\.webp)$/.test(x)&&fs.existsSync(path.join(armor,x)))))continue;
        for(const file of files){
          const url=api+'wardrobe/assets/'+file;
          if(!assets.has(url))assets.set(url,path.join(armor,file));
        }
        human.equipment[key]=equipment;
        menu.push({id,key,name,slot,difficulty,layer,fixed:true});
      }
      // Separate index: fixed mannequins must never appear as wearable items
      // in the multi-race wardrobe or in its shared looks.
      const defaults=index.defaults;
      const layers=Object.fromEntries([defaults.pants,defaults.shirt].map(id=>[id,index.items[id].layer]));
      json.set(api+'mannequin.json',Buffer.from(JSON.stringify({human,defaults,layers})));
    }
    json.set(api+'wardrobe/effects/index.json',Buffer.from(JSON.stringify(effects)));
    json.set(api+'gear.json',Buffer.from(JSON.stringify(catalog.wardrobeItems)));
  }
  if(scope){
    const variants=new Map(),keys=new Set();
    let fits=0;
    for(const m of menu){
      const r=scope.get(m.id);
      if(!r||r.item_name!==m.name||!m.tryOn||keys.has(m.key)||!validKey({...m,src:m.source}))throw Error('D1 item mismatch '+m.id);
      keys.add(m.key);
      Object.assign(m,{seasonId:r.season_id,instance:r.instance_name,boss:r.boss_name});
      m.bodyCount??=52;
      fits+=m.bodyCount;
      if(!variants.has(m.id))variants.set(m.id,new Set());
      variants.get(m.id).add(m.difficulty);
    }
    for(const [id,colors] of variants){
      const expected=[271092,271093].includes(id)?['基础']:['随机','普通','英雄','史诗'];
      if(colors.size!==expected.length||!expected.every(c=>colors.has(c)))throw Error('D1 colour mismatch '+id);
    }
    if(variants.size!==77||keys.size!==302||fits!==15568)throw Error('Incomplete D1 wardrobe '+[variants.size,keys.size,fits]);
  }
  json.set('/appearance.json',Buffer.from(JSON.stringify(menu)));
  // A packer may request the whole verified graph. The D1 checks above still
  // apply whenever a season scope was supplied. Never expose this map via HTTP.
  if(inventory)return inventory({assets,json});
  if(extendPreview)extendPreview({assets,json});
  for(const file of ['appearance.html','appearance.viewer.js','appearance.viewer.css','appearance.js','appearance.css'])assets.set(api+file,path.join(__dirname,file));
  for(const file of ['css/main.css',...['three.module','three.core','GLTFLoader','OrbitControls','BufferGeometryUtils'].map(name=>'js/vendor/three-r180/'+name+'.js')]){
    assets.set('/'+file,path.join(repo,file));
  }
  const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json',
    '.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
  const zipped=new Map();
  return (req,res,url)=>{
    let body=json.get(url);
    const file=assets.get(url);
    if(!body&&!file){
      if(/^\/collection\/(?:wardrobe\/[a-z-]+|clothes|display|wardrobe-search|shop)\.(js|css)$/.test(url))return handle(req,res,url);
      return false;
    }
    if(body?.length>65536&&path.extname(url)==='.json'){
      res.setHeader('Vary','Accept-Encoding');
      if(/(?:^|,\s*)gzip(?:,|$)/.test(req.headers['accept-encoding']||'')){
        if(!zipped.has(url))zipped.set(url,gzipSync(body,{level:3}));
        body=zipped.get(url);
        res.setHeader('Content-Encoding','gzip');
      }
    }
    const size=body?.length||fs.statSync(file,{throwIfNoEntry:false})?.size;
    if(!size){res.writeHead(404).end();return true}
    res.writeHead(200,{'Content-Type':types[path.extname(url)],'Content-Length':size,
      'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-cache',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"});
    if(req.method==='HEAD'||body)res.end(req.method==='HEAD'?undefined:body);
    else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    return true;
  };
};
