// Check the local overlay together with the existing wardrobe without
// modifying either. The catalog, motion and body assets are separate files.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const {out,prev,read,save}=require('./req231-wardrobe-scan.cjs');
const {loadOld,bundle,bodies,inputs,readMotion}=require('./req231-wardrobe-bodies.cjs');
const cloakDir=path.join(out,'../matched17/cloaks/wardrobe');
const cloaks=read(path.join(cloakDir,'index.json'));
const assetPaths=new Map(),meshParts=new Map();
const recovered=new Set([210865,210867,210869,221832,190086,241644,238408,238429,
  238947,238950,258785,271443,271446,271589,271590,271598,271599]);
const bindings={meshes:0,vertices:0};

// Replay motion.js bindGeometry's lookup for every referenced vertex on
// recovered soft parts. A missing lookup would attach that vertex to the
// head at runtime even if the bind-pose preview looked correct.
function checkBindings(file,points,keys){
  if(!points.includes(null))return; // rigid accessories use verified anchors
  const bytes=fs.readFileSync(path.join(bodies,file)),end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,end)),bin=bytes.subarray(end+8);
  function offset(index){
    const attr=doc.accessors[index],view=doc.bufferViews[attr.bufferView];
    assert(!view.byteStride,'recheck interleaved vertices');
    return (view.byteOffset||0)+(attr.byteOffset||0);
  }
  bindings.meshes++;
  for(const [i,p] of doc.meshes.flatMap(m=>m.primitives).entries()){
    if(points[i]!=null)continue;
    const pos=offset(p.attributes.POSITION),normal=offset(p.attributes.NORMAL);
    const indices=offset(p.indices),{count,componentType}=doc.accessors[p.indices];
    assert([5123,5125].includes(componentType));
    const vertices=new Set();
    for(let j=0;j<count;j++)vertices.add(componentType===5123?
      bin.readUInt16LE(indices+2*j):bin.readUInt32LE(indices+4*j));
    for(const v of vertices){
      let low=2166136261,high=0;
      for(let k=0;k<6;k++){
        const word=bin.readUInt32LE((k<3?pos:normal)+v*12+(k%3)*4);
        low=Math.imul(low^word,16777619);
        high=Math.imul(high+word,0x9e3779b1);
        high^=high>>>15;
      }
      assert(keys.has((low>>>0)+(high&65535)*4294967296),'missing skin weights '+file+'/'+v);
      bindings.vertices++;
    }
  }
}
function validateAsset(file){
  if(assetPaths.has(file))return;
  assert(/^(?:custom\/)?[0-9-]+\.glb$|^t-\d+\.webp$/.test(file),file);
  const local=path.join(bodies,file);
  const fallback=path.join(prev,'public',file);
  const cloak=path.join(cloakDir,'assets',file);
  const src=fs.existsSync(local)?local:fs.existsSync(cloak)?cloak:fallback;
  const buf=fs.readFileSync(src);
  assetPaths.set(file,buf.length);
  if(file.endsWith('.webp')){
    assert.equal(buf.toString('ascii',0,4),'RIFF',file);
    assert.equal(buf.toString('ascii',8,12),'WEBP',file);
    assert.equal(buf.readUInt32LE(4)+8,buf.length,file);
    return;
  }
  assert.equal(buf.toString('ascii',0,4),'glTF',file);
  assert.equal(buf.readUInt32LE(4),2,file);
  assert.equal(buf.readUInt32LE(8),buf.length,file);
  const json=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
  const count=json.meshes.flatMap(mesh=>mesh.primitives).length;
  assert(count>0,file);
  meshParts.set(file,count);
}
function verifyBody(c,old,items) {
  const id=c.id;
  assert.equal(c.id,old.id);
  const {sections,equipment,...rest}=c;
  const {sections:before,equipment:gear,...prior}=old;
  assert.deepEqual(rest,prior);
  for(const [item,entry] of Object.entries(gear))assert.deepEqual(equipment[item],entry);
  const hasSection=(list,s)=>list.some(t=>s.geo===t.geo&&s.part===t.part&&s.type===t.type&&s.base===t.base);
  for(const s of before)assert(hasSection(sections,s));
  validateAsset(c.mesh);
  assert.equal(meshParts.get(c.mesh),sections.length);
  const custom=read(path.join(bodies,'custom',id+'.json'));
  const oldCustom=read(path.join(prev,'public/custom',id+'.json'));
  const {sections:customSections,...settings}=custom;
  const {sections:oldSections,...oldSettings}=oldCustom;
  assert.deepEqual(settings,oldSettings);
  for(const s of oldSections)assert(hasSection(customSections,s));
  validateAsset('custom/'+c.mesh);
  assert.equal(meshParts.get('custom/'+c.mesh),customSections.length);
  const raw=zlib.gunzipSync(fs.readFileSync(path.join(bundle,'motion',id+'.bin')));
  const end=raw.readUInt32LE(0)+4;
  const {parts,...data}=JSON.parse(raw.toString('utf8',4,end));
  const {meta,weights}=readMotion(id);
  const {parts:oldParts,...oldData}=meta;
  assert.deepEqual(data,oldData);
  assert(raw.subarray(raw.length-weights.length).equals(weights));
  assert.equal((raw.length-end)%18,0);
  const keys=new Set();
  for(let i=end;i<raw.length;i+=18)keys.add(raw.readUInt32LE(i)+raw.readUInt16LE(i+16)*4294967296);
  for(const [item,anchors] of Object.entries(oldParts))assert.deepEqual(parts[item],anchors);
  for(const gear of Object.values(items)){
    const eq=equipment[gear.id];
    if(gear.bodies&&!gear.bodies.includes(id)){
      assert(!eq,id+' must not receive blocked item '+gear.id);
      continue;
    }
    if(!eq){assert(c.hiddenSlots.includes(gear.slot),id+' '+gear.id);continue}
    if(eq.mesh){
      validateAsset(eq.mesh);
      assert.equal(meshParts.get(eq.mesh),parts[gear.id].length,eq.mesh);
      for(const index of parts[gear.id])assert(index==null||data.points[index]);
      if(recovered.has(gear.id))checkBindings(eq.mesh,parts[gear.id],keys);
    }
    if(eq.cape)validateAsset(eq.cape);
    for(const layer of eq.layers)validateAsset(layer.file);
    for(const g of eq.shapes)assert(sections.some(s=>s.geo===g)&&customSections.some(s=>s.geo===g));
  }
}
function verifyAvailability(index){
  const {characters,items,offers}=index;
  const bodyIds=characters.map(c=>c.id);
  assert.equal(new Set(bodyIds).size,52);
  const restricted={};
  for(const item of Object.values(items)){
    const valid=characters.filter(c=>c.equipment[item.id]||c.hiddenSlots.includes(item.slot)).map(c=>c.id);
    assert(valid.length);
    assert.deepEqual(item.bodies??bodyIds,valid,'incorrect availability '+item.id);
  }
  for(const o of offers){
    const slots=new Map();
    for(const id of o.items){
      const item=items[id];
      if(!slots.has(item.slot))slots.set(item.slot,item);
    }
    const valid=bodyIds.filter(id=>[...slots.values()].every(item=>!item.bodies||item.bodies.includes(id)));
    assert(valid.length);
    assert.deepEqual(o.bodies??bodyIds,valid,'incorrect offer '+o.id);
    if(o.bodies)restricted[o.id]=valid.length;
  }
  // Known gaps for the pinned 12.1.7 client. A change is a signal to
  // re-audit the underlying models before updating these expectations.
  const expected=new Map([
    [190095,c=>c.id!=='31-0'],[241644,c=>c.raceId!==35],
    [221832,c=>![6,8,11,22,24,28,30,31,35].includes(c.raceId)]
  ]);
  for(const [id,pass] of expected){
    assert.deepEqual(offers.find(o=>o.id===id)?.bodies,characters.filter(pass).map(c=>c.id));
  }
  for(const id of [238438,238418,238947,238950,258793,271594,271450,271603,210865,210867,210869]){
    const offer=offers.find(o=>o.id===id);
    assert(offer&&!offer.bodies&&offer.items.every(k=>!items[k].bodies),'regressed '+id);
  }
  for(const c of characters){
    for(const [k,wrap] of [[210865,4562690],[210867,4562688],[210869,4562686]]){
      assert(c.equipment[k]?.mesh,'missing necklace '+c.id+'/'+k);
      assert.deepEqual(c.equipment[k].layers.map(l=>l.file),c.sex===1?['t-'+wrap+'.webp']:[]);
    }
    for(const k of [238408,238429,238947,238950,258785,271443,271446,271589,271590,271598,271599]){
      if(!c.hiddenSlots.includes(items[k].slot))assert(c.equipment[k]?.mesh,'missing attachment '+c.id+'/'+k);
    }
    const layers=c.equipment[273867].layers;
    assert.equal(layers.length,c.raceId===24?3:2);
    assert(layers.find(l=>l.file==='t-7751498.webp')&&layers.find(l=>l.file==='t-7751523.webp'));
    if(c.raceId===24)assert.equal(layers[2].file,c.sex===0?'t-589310.webp':'t-589522.webp');
  }
  return restricted;
}
async function main(){
  const baseline=loadOld(),index=read(path.join(bundle,'index.json'));
  const added=read(path.join(out,'tryOn.json'));
  assert.equal(baseline.build,index.build);
  assert.equal(baseline.characters.length,index.characters.length);
  assert.deepEqual(baseline.defaults,index.defaults);
  assert.deepEqual(baseline.offers,index.offers.slice(0,baseline.offers.length));
  for(const [k,v] of Object.entries(baseline.items))assert.deepEqual(v,index.items[k]);
  // The earlier 578-offer preview includes the two late cloak matches.
  // No prior attachment, shape or saved outfit may disappear in this patch.
  for(const o of cloaks.offers)assert.deepEqual(index.offers.find(v=>v.id===o.id),o);
  for(const [k,v] of Object.entries(cloaks.items))assert.deepEqual(index.items[k],v);
  for(const c of cloaks.characters){
    const current=index.characters.find(ch=>ch.id===c.id);
    for(const [id,eq] of Object.entries(c.equipment))assert.deepEqual(current.equipment[id],eq,c.id+'/'+id);
  }
  assert.deepEqual(index.offers.slice(baseline.offers.length).map(o=>o.id),added);
  assert.equal(new Set(index.offers.map(o=>o.id)).size,index.offers.length);
  for(const id of [212940,213084,234602,234603,233273,233274])assert(added.includes(id));
  for(const o of index.offers)assert(o.items.length&&o.items.every(id=>index.items[id]));
  const restricted=verifyAvailability(index);
  const sourceText=fs.readFileSync(path.join(__dirname,'../design-plans/req229-dressing-room/game.js'));
  const game=await import('data:text/javascript;base64,'+sourceText.toString('base64'));
  game.setHandSources([],index.items);
  const refs=new Map(inputs.rows.map(r=>[r.itemId,r]));
  let roundTrips=0;
  for(const gear of Object.values(index.items)){
    if(gear.base)continue;
    if(!baseline.items[gear.id]){
      const row=refs.get(gear.id)||cloaks.items[gear.id];
      assert.equal(gear.source,row.source);
      assert.equal(gear.inventory,row.inventory);
    }
    const slots={[gear.slot]:gear.id};
    const {code}=game.exportGame(slots);
    assert.deepEqual(game.importGame(code),{slots,warnings:[]});
    roundTrips++;
  }
  for(const [i,c] of index.characters.entries())verifyBody(c,baseline.characters[i],index.items);
  const report={build:index.build,bodies:index.characters.length,existing:baseline.offers.length,
    added:added.length,offers:index.offers.length,restricted,bindings,roundTrips,assets:assetPaths.size,meshes:meshParts.size,
    bytes:[...assetPaths.values()].reduce((sum,n)=>sum+n,0)};
  save('verification.json',report);
  console.log(report);
}
if(require.main===module)main().catch(error=>{console.error(error.message,error.stack?.split('\n').slice(1,3).join('\n').slice(0,350));process.exitCode=1});
