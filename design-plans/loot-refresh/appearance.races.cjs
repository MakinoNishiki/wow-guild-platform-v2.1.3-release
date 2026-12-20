'use strict';
// A separate offline overlay. The reviewed human mannequin, original wardrobe,
// existing custom looks and official client are never rewritten by this job.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {openLocal,BUILD,SRC}=require('./build-sockets.cjs');
const {tableReader}=require('../req231-trading-post/scan-appearances.cjs');
const {scan,resolve}=require('../req229-dressing-room/clothes.cjs');
const {createAttacher}=require('../req229-dressing-room/attach.cjs');
const {bindings}=require('../req229-dressing-room/motion-export.cjs');
const {compact,packStaticGroups,texture}=require('../req229-dressing-room/mesh.cjs');
const {outsideCheckout}=require('../../lib/trading-post/release.cjs');
const {body,modelFor}=require('../../scripts/req231-wardrobe-bodies.cjs');
const {candidates,fitAttachments}=require('./appearance.armor.cjs');
const local=path.join(process.env.LOCALAPPDATA,'WoWButler');
const appearance=path.join(local,'preview/loot-refresh/appearance');
const released=path.join(local,'releases/req228/766c44dc56a1/public/wardrobe');
const root=path.join(appearance,'races'),wardrobe=path.join(root,'wardrobe');
const assets=path.join(wardrobe,'assets'),motion=path.join(wardrobe,'motion');
const work=path.join(root,'work'),cache=path.join(work,'texture');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const hash=data=>createHash('sha256').update(data).digest('hex');
function write(file,data){
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,Buffer.isBuffer(data)?data:JSON.stringify(data));
  fs.renameSync(tmp,file);
}
function prepare(){
  for(const dir of [assets,motion,cache]){
    fs.mkdirSync(dir,{recursive:true});
    outsideCheckout(path.resolve(__dirname,'../..'),fs.realpathSync.native(dir));
  }
  for(const [folder,target,pattern] of [['',assets,/^t-\d+\.webp$/],['cache',cache,/^\d+\.webp$/]]){
    const src=path.join(appearance,'armor',folder);
    for(const name of fs.readdirSync(src)){
      if(!pattern.test(name)||fs.existsSync(path.join(target,name)))continue;
      fs.copyFileSync(path.join(src,name),path.join(target,name));
    }
  }
}
// Read the current client, independent of which slots existed when the
// source wardrobe was made. Same ChrRaces schema as REQ-229 base-db.cjs.
async function nativeSlots(source,index){
  const WDC=require(path.join(SRC,'db/WDCReader.js')),T=require(path.join(SRC,'db/FieldType.js'));
  const table=new WDC('DBFilesClient/ChrRaces.db2');
  table.loadSchema=async hash=>{
    assert.equal(hash,'4F44C796');
    table.idField='ID';table.schema.set('ID',T.NonInlineID);
    for(let i=0;i<51;i++){
      const type=i===2?T.String:i>=34?T.Int8:T.UInt32;
      table.schema.set(i===29?'TransmogrifyDisabledSlotMask':'field'+i,
        [23,24,30,32,33].includes(i)?[type,3]:type);
    }
  };
  await table.parse();
  const masks={};
  for(const ch of index.characters){
    const mask=table.getRow(ch.raceId).TransmogrifyDisabledSlotMask;
    assert.equal(mask,ch.raceId===37?0x380:0,'Recheck native slot mapping');
    if(!mask)continue;
    masks[ch.raceId]=mask;
    ch.hiddenSlots=['脚部','腕部','手部'].filter((_,i)=>mask&(1<<(7+i)));
    // Only change the private overlay. Keep the set and its saved item IDs,
    // omitting the hidden component from the actual character renderer.
    for(const key of Object.keys(ch.equipment)){
      if(ch.hiddenSlots.includes(index.items[key]?.slot))delete ch.equipment[key];
    }
  }
  return masks;
}
async function exportBody(source,character,rows,clothes,attach,retry){
  const {id,raceId,sex}=character,ch=modelFor(id);
  const {model,bones,load}=await body(source,ch);
  const raw=gunzipSync(fs.readFileSync(path.join(retry?motion:path.join(released,'motion'),id+'.bin')));
  const offset=4+raw.readUInt32LE(0),meta=JSON.parse(raw.toString('utf8',4,offset));
  assert(meta.id===id&&meta.bones.length===bones.length&&meta.version===2);
  const skin=bindings(bones),used=new Map(),available=new Set(character.sections.map(s=>s.geo));
  const layout=clothes.layouts[ch.layoutId];
  const equipment=retry?.equipment||{},issues=[],hidden=[];
  for(const {itemId,part,models} of rows){
    if(character.hiddenSlots.includes(part)){hidden.push(itemId);continue}
    if(equipment[itemId])continue;
    try{
      const piece=clothes.items[itemId],args={model,raceId,sex,itemId,modelFallback:ch.modelFallback};
      args.shinOnly=part==='脚部'&&piece.geosets.includes(506)&&available.has(506)&&
        !character.sections.some(s=>Math.floor(s.geo/100)===20)&&
        [6,7].every(section=>piece.sections.some(s=>s.section===section));
      const groups=await fitAttachments(attach,args,part,models);
      const layers=[];
      for(const {fileId,section} of resolve(clothes,itemId,raceId,sex,ch.textureFallback?.raceId)){
        const {x,y,w,h}=layout.sections[section];
        layers.push({file:await texture(source,fileId,assets),rect:[x/layout.width,y/layout.height,w/layout.width,h/layout.height]});
      }
      const shapes=piece.geosets.filter(g=>available.has(g));
      const cape=!groups.length&&piece.capeFileId?await texture(source,piece.capeFileId,assets):null;
      assert(!cape||shapes.some(g=>Math.floor(g/100)===15),'missing cape shape');
      assert(groups.length||layers.length||cape,'empty armor');
      let mesh=null;
      if(groups.length){
        const glb=await packStaticGroups(source,groups.map(compact),cache);
        assert(glb.toString('ascii',0,4)==='glTF'&&glb.readUInt32LE(8)===glb.length);
        mesh='a-'+hash(glb)+'.glb';
        const file=path.join(assets,mesh);
        if(!fs.existsSync(file))write(file,glb);
        meta.parts[itemId]=groups.flatMap(g=>{
          if(g.attachmentId==null){
            if(!used.has(g.modelId))used.set(g.modelId,new Set());
            const set=used.get(g.modelId);
            for(const p of g.parts)for(const v of p.indices)set.add(v);
          }else assert(meta.points[g.attachmentId],'missing rig point');
          return g.parts.map(()=>g.attachmentId);
        });
      }
      equipment[itemId]={layers,mesh,cape,shapes,hide:attach.hideGroups(args)};
    }catch(e){
      if(e instanceof TypeError||e instanceof ReferenceError||['ENOSPC','EACCES','EPERM'].includes(e.code))throw e;
      issues.push({itemId,why:e.message.split('\n')[0]});
    }
  }
  for(const [modelId,vertices] of used)skin.add(await load(modelId),null,vertices);
  const header=Buffer.alloc(4),data=Buffer.from(JSON.stringify(meta));
  header.writeUInt32LE(data.length);
  // Retain every existing clip and binding. On ties, the old binding wins.
  write(path.join(motion,id+'.bin'),gzipSync(Buffer.concat([header,data,skin.pack(),raw.subarray(offset)]),{level:3}));
  return {id,equipment,issues,hidden};
}
async function build(){
  const start=Date.now();
  prepare();
  const index=read(path.join(released,'index.json'));
  const fixed=read(path.join(appearance,'armor/index.json'));
  assert(fixed.build===BUILD&&fixed.avatar===index.build&&index.characters.length===52);
  const source=await openLocal();
  const db=tableReader(source);
  const masks=await nativeSlots(source,index);
  const usable=new Map(fixed.rows.map(x=>[x.key,x]));
  const rows=(await candidates(db)).rows.filter(r=>usable.has(r.itemId));
  assert.equal(rows.length,630);
  const clothes=await scan({source,rows,additionalSlots:{腕部:[9,[]]}});
  assert.equal(clothes.build,index.build);
  const attach=await createAttacher(source,{clothes,scan:{build:index.build,rows},embedded:true,singleBack:true});
  const signature=hash(JSON.stringify([BUILD,index.build,rows]));
  const menu=rows.map(r=>{
    const {id,key,name,slot,difficulty,src,layer}=usable.get(r.itemId);
    assert(id===r.original&&src===r.source&&r.part===slot&&clothes.items[key].layer===layer);
    assert(!index.items[key]&&!index.offers.some(o=>o.id===key));
    return {id,key,name,slot,difficulty,src,layer,inventory:r.inventory,bodies:[]};
  });
  const issues=[],hidden=[];
  const byId=new Map(menu.map(r=>[r.key,r]));
  for(const ch of index.characters){
    const file=path.join(work,ch.id+'.json');
    const current=process.argv.includes('--resume')&&fs.existsSync(file)?read(file):null;
    let partial=current;
    const sameBody=current?.signature===signature&&
      current.hidden.length===rows.filter(r=>ch.hiddenSlots.includes(r.part)).length;
    if(!sameBody||current.issues.length||!fs.existsSync(path.join(motion,ch.id+'.bin'))){
      const retry=sameBody&&fs.existsSync(path.join(motion,ch.id+'.bin'))?current:null;
      partial=await exportBody(source,ch,rows,clothes,attach,retry);
      write(file,{signature,...partial});
    }
    assert.equal(partial.id,ch.id);
    for(const [id,piece] of Object.entries(partial.equipment)){
      byId.get(+id).bodies.push(ch.id);
      ch.equipment[id]=piece;
    }
    for(const issue of partial.issues)issues.push({body:ch.id,...issue});
    for(const key of partial.hidden)hidden.push({body:ch.id,key});
    console.log(ch.id,Object.keys(partial.equipment).length,'equipped',partial.issues.length,'issues',
      Math.round((Date.now()-start)/1000)+'s',Math.round(process.memoryUsage().rss/1048576)+'MiB');
  }
  for(const {key,name,difficulty,slot,src,layer,inventory,bodies} of menu){
    assert(bodies.length>0,'No valid body for '+key);
    const label=name+' · '+difficulty;
    index.items[key]={id:key,name:label,slot,source:src,layer,inventory,bodies};
    index.offers.push({id:key,name:label,items:[key],bodies});
  }
  write(path.join(wardrobe,'index.json'),index);
  write(path.join(root,'issues.json'),{masks,issues,hidden});
  write(path.join(root,'items.json'),{build:BUILD,avatar:index.build,rows:menu});
  console.log('Finished',menu.length,'variants',issues.length,'issues',hidden.length,'intentionally hidden');
}
module.exports={read,hash,root,assets,work,motion,wardrobe,released};
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
