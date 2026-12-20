'use strict';
// Offline preparation for both the loopback review and the immutable release.
// Only the resulting catalogue and referenced public assets leave this machine.
const fs=require('node:fs'), path=require('node:path');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function prepare(local, original, forRelease=false) {
  const root=path.join(local,'loot-refresh'),posters=path.join(root,'appearance','gallery');
  const routes=require('../loot-refresh/appearance.routes.cjs')(root,null,forRelease?graph=>graph:null);
  function index(url) {
    if(forRelease)return JSON.parse(routes.json.get(url));
    let answer;
    routes({method:'GET',headers:{}},{setHeader(){},writeHead(){},end(body){answer=JSON.parse(body)}},url);
    if(!answer)throw Error('Missing appearance data '+url);
    return answer;
  }
  const data=original();
  const menu=index('/appearance.json');
  const rows=read(path.join(root,'reviewed-B.json')),lookup=new Map();
  const seasonNames=new Map(read(path.join(root,'raw.json')).seasons.map(s=>[s.id,s.name]));
  for(const row of rows){
    const id=Number(row.official_item_id);
    if(!lookup.has(id))lookup.set(id,[]);
    lookup.get(id).push(row);
  }
  const items=new Map(data.items.map(item=>[item.id,item]));
  const icons=new Map();
  const keys=new Set();
  for(const entry of menu){
    const {id,name,key,source,difficulty,inv}=entry, matches=lookup.get(id);
    if(!entry.tryOn||!Number.isInteger(source)||key!==1000000+source||keys.has(key)||matches?.length!==1)
      throw Error('Invalid verified appearance '+id);
    const [row]=matches;
    if(row.item_name!==name || !row.boss_name || !row.instance_name || !Number.isInteger(row.icon_id))
      throw Error('Check archive source '+id);
    keys.add(key);
    const season=seasonNames.get(row.season_id);
    if(!['S1','S2'].includes(season))throw Error('Check archive season '+id);
    if(!items.has(id)){
      const image=path.join(root,'icons',row.icon_id+'.png');
      if(!fs.statSync(image).size)throw Error('Missing item icon '+id);
      icons.set('/icons/'+row.icon_id+'.png',image);
      items.set(id,{id,name,inv,slot:entry.slot||row.slot,type:inv===23?'副手物品':row.item_type,
        icon:row.icon_id, variants:[], expanded:true});
    }
    const item=items.get(id);
    Object.assign(item,{season,raid:row.instance_name,boss:row.boss_name,category:row.source==='raid'?'团队副本':'地下城'});
    if(entry.collection){
      if(!item.variants.some(v=>v.key===key&&v.source===source&&v.difficulty===difficulty))throw Error('Legacy key '+key);
    }else{
      item.variants.push({difficulty,key,source,glb:entry.glb,tryOn:true,others:[],sample:entry.sample,bodyCount:entry.bodyCount||52});
    }
  }
  data.items=Array.from(items.values());
  if(data.items.length!==489||keys.size!==939||data.items.some(row=>!row.season))throw Error('Partial release');
  for(const item of data.items)item.variants.sort((a,b)=>data.difficulties.indexOf(a.difficulty)-data.difficulties.indexOf(b.difficulty));
  data.wardrobeItems=index('/collection/gear.json');
  data.seasons=['S2','S1'];
  data.raid='副本装备外观';
  data.gearBuild='12.1.7.71535';
  function updatePosters(){
    for(const row of data.items)if(row.expanded)for(const v of row.variants)
      v.poster=fs.existsSync(path.join(posters,v.key+'.jpg'));
  }
  if(forRelease){
    updatePosters();
    const files=new Map(icons);
    for(const row of data.items)if(row.expanded)for(const v of row.variants)
      files.set('/models/'+v.key+'.jpg',path.join(posters,v.key+'.jpg'));
    return {
      data,
      wardrobe:index('/collection/wardrobe/index.json'),
      effects:index('/collection/wardrobe/effects/index.json'),
      resolve:url=>files.get(url)||routes.assets.get('/collection'+url)
    };
  }
  return function serve(req,res,url,headers){
    if(url==='/catalog.json'){
      updatePosters();
      res.writeHead(200,headers).end(JSON.stringify(data));
      return true;
    }
    const id=/^\/models\/(\d{7})\.jpg$/.exec(url)?.[1];
    const file=icons.get(url)||(id&&keys.has(+id)&&path.join(posters,id+'.jpg'));
    if(file&&fs.existsSync(file)){
      res.writeHead(200,headers);
      if(req.method==='HEAD')res.end();else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
      return true;
    }
    if(/^\/(?:wardrobe\/(?:(?:effects\/)?index\.json|(?:motion|assets)\/|(?:room|looks|game)\.js)|models\/\d{7}\.glb$)/.test(url))
      return routes(req,res,'/collection'+url);
    return false;
  };
}
module.exports=(local,original)=>prepare(local,original);
module.exports.release=(local,original)=>prepare(local,original,true);
