'use strict';
// Offline complement to export-fx.cjs. The first 24 colours keep their
// original release. Reconcile the other 915 against the actual assembled GLBs.
// node --max-old-space-size=6144 design-plans/req228-collection/season-fx.cjs [--check]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {outsideCheckout}=require('../../lib/trading-post/release.cjs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const build='12.1.7.71586',gearBuild='12.1.7.71535';
const directory=local=>path.join(local,'req228','season-fx-71586');
const anchors={头部:[11],肩部:[6,5],腰部:[53],背部:[12]};
const unique=rows=>[...new Set(rows)];

function shape(file){
  const fd=fs.openSync(file,'r');
  try{
    const head=Buffer.alloc(20);
    assert.equal(fs.readSync(fd,head),20);
    assert.equal(head.toString('ascii',0,4),'glTF');
    assert.equal(head.readUInt32LE(8),fs.fstatSync(fd).size);
    const chunk=Buffer.alloc(head.readUInt32LE(12));
    assert.equal(fs.readSync(fd,chunk),chunk.length);
    const g=JSON.parse(chunk);
    assert.equal(g.meshes.length,1);
    return g.meshes[0].primitives.map((p,i)=>{
      assert.equal(p.material,i);
      return [g.accessors[p.indices].count,g.materials[i].alphaMode];
    });
  }finally{fs.closeSync(fd)}
}

// Group equal parameters only AFTER matching each ordered draw to a real
// primitive. A glowing clasp must not illuminate an adjacent base or tabard.
function compact(slot,bindings){
  const groups=new Map(),layers={};
  for(const {body,materials,surfaces} of bindings){
    if(surfaces.length)layers[body]=surfaces;
    for(const m of materials){
      const key=JSON.stringify(m);
      if(!groups.has(key))groups.set(key,{...m,bodies:[]});
      groups.get(key).bodies.push(body);
    }
  }
  const result={slot},materials=[...groups.values()];
  for(const m of materials)if(m.bodies.length===bindings.length)delete m.bodies;
  if(materials.length===1)result.material=materials[0];
  else if(materials.length)result.materials=materials;
  if(Object.keys(layers).length){
    result.layers=bindings.every(b=>JSON.stringify(b.surfaces)===JSON.stringify(bindings[0].surfaces))
      ?{all:bindings[0].surfaces}:layers;
  }
  return result;
}

async function run(){
  const {auditClient}=require('./illusion-input.cjs');
  const {tableReader,groupFiles}=require('../req231-trading-post/scan-appearances.cjs');
  const {SRC}=require('../loot-refresh/build-sockets.cjs');
  const {candidates,fitAttachments}=require('../loot-refresh/appearance.armor.cjs');
  const {scan}=require('../req229-dressing-room/clothes.cjs');
  const {readVariants,variantFor}=require('../req229-dressing-room/attach.cjs');
  const {modelFor}=require('../../scripts/req231-wardrobe-bodies.cjs');
  const {texture}=require('../req229-dressing-room/mesh.cjs');
  const {track,surface}=require('./export-fx.cjs');
  const local=path.join(process.env.LOCALAPPDATA,'WoWButler/preview');
  const folder=path.join(local,'loot-refresh/appearance'),out=directory(local);
  const checking=process.argv.includes('--check'),repo=path.resolve(__dirname,'../..');
  if(!checking)fs.mkdirSync(out,{recursive:true});
  outsideCheckout(repo,fs.realpathSync.native(out));
  function save(file,value){
    const dest=path.join(out,file),bytes=Buffer.from(JSON.stringify(value));
    if(checking)assert(bytes.equals(fs.readFileSync(dest)),'Changed '+file);
    else fs.writeFileSync(dest,bytes);
  }
  const source=await auditClient();
  assert.equal(source.build.Version,build);
  console.log('Verified client',build);
  const db=tableReader(source);
  const armor=read(path.join(folder,'armor/index.json')),hand=read(path.join(folder,'index.json'));
  assert.equal(hand.build,gearBuild);
  assert.equal(armor.build,gearBuild);
  const graph=require('../loot-refresh/appearance.routes.cjs')(path.dirname(folder),null,g=>g);
  const wardrobe=JSON.parse(graph.json.get('/collection/wardrobe/index.json'));
  const menu=new Map(JSON.parse(graph.json.get('/appearance.json')).filter(r=>!r.collection).map(r=>[r.key,r]));
  const asset=url=>graph.assets.get('/collection/'+url);
  const chars=wardrobe.characters.map(c=>{
    const raw=gunzipSync(fs.readFileSync(asset('wardrobe/motion/'+c.id+'.bin')));
    const meta=JSON.parse(raw.subarray(4,4+raw.readUInt32LE(0)));
    assert.equal(meta.id,c.id);
    return {...c,modelFallback:modelFor(c.id).modelFallback,points:meta.points};
  });
  assert.equal(chars.length,52);
  const {rows}=await candidates(db);
  const valid=rows.filter(r=>armor.rows.some(a=>a.key===r.itemId));
  assert.equal(valid.length,630); assert.equal(hand.rows.length,285);
  const clothes=await scan({source,rows,additionalSlots:{腕部:[9,[]]}});
  const displays=await db('ItemDisplayInfo'),variants=await readVariants(source);
  const mods=(await db('ItemModifiedAppearance')).getAllRows(),looks=await db('ItemAppearance');
  const meshes=groupFiles(await db('ModelFileData'),new Set(hand.rows.map(r=>r.resource)));
  const rigid=hand.rows.map(r=>{
    const display=displays.getRow(r.display),slot=display.modelResources.indexOf(r.resource);
    assert.equal(display.modelMaterials[slot],r.material);
    assert.equal(meshes.get(r.resource).length,1);
    return {original:r.id,itemId:r.key,source:r.src,displayId:r.display,held:true,
      part:[14,23].includes(r.inv)?'副手':'主手',
      models:[{modelIds:meshes.get(r.resource),slot,modelResourceId:r.resource}]};
  });
  const gear=[...rigid,...valid];
  assert.equal(menu.size,gear.length);
  for(const r of gear){
    const mod=mods.get(r.source);
    assert.equal(mod.ItemID,r.original);
    assert.equal(looks.getRow(mod.ItemAppearanceID).ItemDisplayInfoID,r.displayId);
    assert.equal(menu.get(r.itemId).id,r.original);
    assert.equal(menu.get(r.itemId).source,r.source);
  }
  const WDC=require(path.join(SRC,'db/WDCReader.js')),T=require(path.join(SRC,'db/FieldType.js'));
  const links=new WDC('DBFilesClient/ItemDisplayInfoModelMatRes.db2');
  links.loadSchema=async hash=>{
    assert.equal(hash,'52510D63');links.idField='ID';
    for(const [k,t] of Object.entries({ID:T.NonInlineID,resource:T.UInt32,kind:T.UInt32,slot:T.UInt32,display:T.Relation}))
      links.schema.set(k,t);
  };
  await links.parse();
  const ids=new Set(gear.map(r=>r.displayId));
  const mapped=Array.from(links.getAllRows().values()).filter(r=>ids.has(r.display));
  const textures=groupFiles(await db('TextureFileData'),new Set(mapped.map(x=>x.resource)),true);
  const mapping=new Map(mapped.map(x=>{
    const files=textures.get(x.resource);
    assert.equal(files.length,1);
    return [[x.display,x.slot,x.kind].join('/'),files[0]];
  }));
  assert.equal(mapping.size,mapped.length);
  console.log('Verified appearance joins',gear.length,'material replacements',mapping.size);
  const images=new Set(),layers=new Map(),shapes=new Map(),models=new Map();
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  async function image(id){
    assert(Number.isSafeInteger(id)&&id>0,'Unresolved texture');
    const name='t-'+id+'.webp';
    if(!images.has(name)){
      if(!checking)await texture(source,id,out);
      const buf=fs.readFileSync(path.join(out,name));
      assert.equal(buf.toString('ascii',0,4),'RIFF');
      assert.equal(buf.toString('ascii',8,12),'WEBP');
      assert.equal(buf.readUInt32LE(4)+8,buf.length);
      images.add(name);
    }
    return name;
  }
  async function model(id){
    if(models.has(id))return models.get(id);
    const file=await source.getFile(id,false,true,false),m=new M2(file);
    await m.load();
    const skin=await m.getSkin(0);
    const [lights,ribbons,particles]=[264,288,296].map(of=>file.raw.readUInt32LE(m.md21Ofs+of));
    const draws=skin.textureUnits.map(unit=>{
      const si=unit.skinSectionIndex,sub=skin.subMeshes[si],geo=sub.submeshID,tri=sub.triangleCount;
      const {blendingMode:blend,flags}=m.materials[unit.materialIndex],shader=unit.shaderID;
      const alpha=n=>track(m.textureWeights[m.transparencyLookup[unit.textureWeightComboIndex+n]],true);
      const textures=Array.from({length:unit.textureCount},(_,i)=>{
        const slot=m.textureCombos[unit.textureComboIndex+i];
        return {kind:m.textureTypes[slot],direct:m.textures[slot]?.fileDataID};
      });
      const d={si,geo,tri,blend,shader,flags,textures};
      // 32768/32770 are environment passes. Only 32771 supplies the third
      // additive colour map on these active base meshes.
      if(blend<=1&&shader===32771){
        assert.equal(unit.textureCount,3);
        d.alpha=alpha(2);
      }
      if(blend>1&&tri){
        d.alpha=alpha(0);
        d.moves=textures.map((_,i)=>{
          const tr=m.textureTransforms[m.textureTransformsLookup[unit.textureTransformComboIndex+i]];
          assert(!track(tr?.scale)&&!track(tr?.rotation));
          return track(tr?.translation);
        });
        if(unit.colorIndex!==65535){
          const c=m.colors[unit.colorIndex];
          d.tint=c.color.values[0].some(rgb=>rgb.some(x=>x!==1))||c.alpha.values[0].some(a=>a!==32767);
        }
        d.active=blend>2||d.moves.some(t=>t?.length>1)||d.alpha?.length>1;
        if(d.active){
          d.surface=surface(m,skin,sub,unit.textureCount>1);
          if(shader===20)d.surface.uv2=d.surface.vertices.filter((_,i)=>i%5>=3);
        }
      }
      return d;
    }).filter(d=>d.tri>0);
    const info={draws,lights,ribbons,particles};
    models.set(id,info);
    return info;
  }

  const refs={},audit={};
  let bindings=0;
  for(const r of gear){
    const display=clothes.items[r.itemId],byBody=[],checks=new Set();
    const view=displays.getRow(r.displayId);
    if(view.unused1||view.unused2)checks.add('visual-or-particle-override');
    for(const ch of (r.held?[null]:chars)){
      const mesh=ch?.equipment[r.itemId]?.mesh;
      if(!r.held&&!mesh)continue;
      const file=asset(r.held?'models/'+r.itemId+'.glb':'wardrobe/assets/'+mesh);
      if(!shapes.has(file))shapes.set(file,shape(file));
      const observed=shapes.get(file),expected=[],groups=new Map(),surfaces=[];
      async function bind(ctx){
        const used=[];
        for(const c of r.models){
          const id=r.held?c.modelIds[0]:variantFor(c.modelIds,variants,ch.raceId,ch.sex,
            r.part==='肩部'?c.slot:-1,ch.modelFallback);
          const info=await model(id);
          const type=r.held||r.part==='背部'?0:display.modelTypes[c.slot];
          const point=r.held?0:type===0?anchors[r.part][r.part==='背部'?0:c.slot]:null;
          const belt=!r.held&&type===0&&r.part==='腰部'&&c.modelResourceId===77751&&display.attachmentGeosets.includes(1801);
          const standard=r.held?(c.modelResourceId===82039?[0,101]:[0]):type===0?[belt?1801:0]:display.attachmentGeosets;
          const skin={subMeshes:info.draws.map(d=>({submeshID:d.geo,triangleCount:d.tri}))};
          const allowed=r.held?standard:ctx.sections({row:r,display,skin,type,standard});
          if(!allowed)continue;
          used.push(id);
          if(info.lights||info.ribbons||info.particles)checks.add('embedded-emitters');
          const active=info.draws.filter(d=>allowed.includes(d.geo));
          const base=active.filter(d=>d.blend<=1);
          // Held meshes are packed by texture unit. Armor is packed by skin section.
          if(!r.held)base.sort((a,b)=>a.si-b.si);
          const textureId=({kind,direct})=>kind===0?direct:mapping.get([r.displayId,c.slot,kind].join('/'));
          for(const d of base){
            const part=expected.length;
            expected.push([d.tri,d.blend===1?'MASK':'OPAQUE']);
            if(d.shader!==32771)continue;
            if(c.textureIds?.length)assert.equal(textureId(d.textures[0]),c.textureIds[0]);
            if(d.alpha?.length&&!d.alpha.some(k=>k[1]>0))continue;
            const material={shader:d.shader,emissive:await image(textureId(d.textures[2])),
              env:await image(textureId(d.textures[1])),alpha:d.alpha};
            const signature=JSON.stringify(material);
            if(!groups.has(signature))groups.set(signature,{...material,parts:[]});
            groups.get(signature).parts.push(part);
          }
          const extra=active.filter(d=>d.active);
          if(!extra.length)continue;
          // Deforming armor needs its own skin binding. A free-floating duplicate
          // in bind pose or a view-dependent environmental pass is not a glow.
          if(point===null){checks.add('skinned-layers');continue}
          if(ch)assert(ch.points[point],'Missing attachment '+point+' for '+ch.id);
          const list=[];
          for(const d of extra){
            assert(!d.tint&&[2,4,7].includes(d.blend)&&[16,20,28,16401,16404,32789,32801].includes(d.shader),'Unknown shader '+d.shader);
            if(d.shader===28){checks.add('environment-uv');continue}
            if(d.alpha?.length&&!d.alpha.some(k=>k[1]>0))continue;
            const frames=await Promise.all(d.textures.map(async(t,i)=>({file:await image(textureId(t)),move:d.moves[i]})));
            list.push({...d.surface,blend:d.blend,shader:d.shader,flags:d.flags,images:frames,alpha:d.alpha});
          }
          if(list.length){
            const key=id+'-'+r.itemId;
            if(layers.has(key))assert.deepEqual(layers.get(key),list,'Ambiguous layer '+key);
            else{save(key+'.json',list);layers.set(key,list)}
            surfaces.push({key,point});
          }
        }
        return used;
      }
      const args={raceId:ch?.raceId,shinOnly:r.part==='脚部'&&display.geosets.includes(506)&&
        ch.sections.some(s=>s.geo===506)&&!ch.sections.some(s=>Math.floor(s.geo/100)===20)&&
        [6,7].every(k=>display.sections.some(s=>s.section===k))};
      if(r.held)await bind({});
      else await fitAttachments(bind,args,r.part,r.models);
      assert.deepEqual(observed,expected,'Recheck draw order '+r.itemId+' '+ch?.id);
      bindings++;
      const materials=[...groups.values()];
      for(const m of materials)if(m.parts.length===observed.length)delete m.parts;
      byBody.push({body:ch?.id||'all',materials,surfaces});
    }
    const ref=compact(r.part,byBody);
    if(ref.material||ref.materials||ref.layers)refs[r.itemId]=ref;
    audit[r.itemId]={item:r.original,source:r.source,display:r.displayId,bindings:byBody.length,checks:[...checks]};
  }
  const keys=Object.keys(refs);
  const count=keys=>[unique(keys.map(k=>audit[k].item)).length,keys.length];
  const stats={build,gearBuild,scanned:count(Object.keys(audit)),models:models.size,bindings,files:shapes.size,
    active:count(keys),materials:count(keys.filter(k=>refs[k].material||refs[k].materials)),
    surfaces:count(keys.filter(k=>refs[k].layers)),images:images.size,layers:layers.size};
  console.log(stats);
  assert.deepEqual(stats.scanned,[483,915]);
  assert.equal(stats.models,2452);
  assert.equal(stats.bindings,22691);
  assert.equal(stats.files,15241);
  assert.deepEqual(stats.active,[141,441]);
  save('audit.json',{stats,audit});
  save('index.json',{build,gearBuild,refs,files:[...images,...[...layers.keys()].map(key=>key+'.json')]});
}

// Keep the release gate independent of the number of framing records. All
// weapons already had slots, even when the entire emissive index was absent.
function verifyCoverage(menu,raid){
  const visible=menu.filter(({key})=>{
    const ref=raid[key];
    assert(ref?.slot,'Missing slot '+key);
    return ref.material?.emissive||ref.materials?.some(m=>m.emissive)||Object.keys(ref.layers||{}).length;
  });
  assert.equal(visible.length,457,'Recheck active colours for this build');
  assert.equal(unique(visible.map(r=>r.id)).length,145);
  assert.equal(visible.filter(r=>r.collection).length,16);
  assert.equal(visible.filter(r=>!r.collection&&r.glb).length,214);
  assert.equal(visible.filter(r=>!r.collection&&!r.glb).length,227);
}

function merge(local,menu,effects,graph){
  const root=directory(local);
  const index=read(path.join(root,'index.json')),report=read(path.join(root,'audit.json'));
  assert.equal(index.build,build);
  assert.equal(index.gearBuild,gearBuild);
  assert.equal(report.stats.bindings,22691);
  assert.equal(report.stats.files,15241);
  const raid=effects.refs.raid,checked=new Set();
  for(const {key,id,source,slot,collection} of menu){
    if(collection){assert(raid[key]);continue}
    const row=report.audit[key];
    assert(row&&row.item===id&&row.source===source&&!checked.has(key),'Stale gear audit '+key);
    checked.add(key);
    const existing=raid[key]?.slot||slot;
    assert(existing);
    raid[key]=index.refs[key]||{slot:existing};
    assert.equal(raid[key].slot,existing);
  }
  assert.equal(checked.size,915);
  assert.equal(Object.keys(index.refs).length,report.stats.active[1]);
  verifyCoverage(menu,raid);
  for(const name of index.files){
    assert(/^(?:t-\d+\.webp|\d+-\d{7}\.json)$/.test(name));
    const url='/collection/wardrobe/assets/effects/'+name;
    const file=path.join(root,name),prior=graph.assets.get(url);
    assert(fs.statSync(file).size>0,'Missing season effects '+name);
    if(prior)assert(fs.readFileSync(file).equals(fs.readFileSync(prior)),'Texture conflict '+name);
    else graph.assets.set(url,file);
  }
  graph.json.set('/collection/wardrobe/effects/index.json',Buffer.from(JSON.stringify(effects)));
}
module.exports={compact,directory,merge};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});
