// Verify only the body overlay with the original release. No source data is changed.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{gunzipSync}=require('node:zlib');
const wb=path.join(process.env.LOCALAPPDATA,'WoWButler');
const root=path.join(wb,'preview/nine-check-191/body'),base=path.join(wb,'releases/req228/4aa20137ccd2/public');
const read=f=>JSON.parse(fs.readFileSync(f));
const local=f=>read(path.join(root,f));
const asset=f=>read(path.join(base,f));
const hash=b=>createHash('sha256').update(b).digest('hex');
const dir=path.join(root,'public/wardrobe');
const assets=path.join(dir,'assets'),motion=path.join(dir,'motion'),released=path.join(base,'wardrobe');
const source=fs.readFileSync(path.resolve(__dirname,'../../loot-refresh/appearance.races.verify.cjs'),'utf8');
const {geometry,readSkin}=Function('assets','motion','released','assert','path','fs','hash','gunzipSync',
  source.slice(source.indexOf('const finite='),source.indexOf('function verify('))+'return {geometry,readSkin}')(assets,motion,released,assert,path,fs,hash,gunzipSync);
const changes=local('changes.json'),patch=local('catalog-patch.json'),materials=local('fx-patch.json');
const index=local('public/wardrobe/index.json'),quick=local('public/wardrobe/quick/index.json');
const catalog=asset('catalog.json'),fx=asset('wardrobe/effects/index.json');
assert.deepEqual(index.items,quick.items);
assert.deepEqual(index.offers,quick.offers);
for(const {key,addBodies} of materials){
  const m=fx.refs.raid[key].material;
  for(const id of addBodies){assert(!m.bodies.includes(id));m.bodies.push(id);}
  for(const image of [m.emissive,m.env])assert(fs.existsSync(path.join(released,'assets/effects',image)));
}
const counts={rigid:0,skinned:0,draws:0};
const uncapped=new Set(patch.map(p=>p.key));
for(const c of index.characters){
  const alt='wardrobe/quick/'+c.id+'.json',prior=asset(alt),mods=changes.filter(t=>t.body===c.id);
  if(mods.length){
    const rig=readSkin(c.id);
    for(const t of mods){
      const eq=c.equipment[t.key];
      assert.equal(eq.mesh,t.mesh);assert.equal(t.recovered,!prior.equipment[t.key]);
      assert(eq.shapes.every(g=>c.sections.some(s=>s.geo===g)));
      const m=fx.refs.raid[t.key].material;
      assert(!m.bodies||m.bodies.includes(c.id));
      const ids=rig.meta.parts[t.key];
      assert.equal(ids.length,t.sections.length);assert(ids.every(p=>p===null));
      geometry(eq.mesh,ids,rig,counts);
      const glb=fs.readFileSync(path.join(assets,eq.mesh));
      const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
      assert.equal(doc.meshes[0].primitives.reduce((n,p)=>n+doc.accessors[p.indices].count,0),t.triangles*3);
      counts.draws+=ids.length;
      if(t.recovered)assert(uncapped.has(t.key));
      else assert.deepEqual({...prior.equipment[t.key],mesh:eq.mesh},eq);
      prior.equipment[t.key]=eq;
    }
    assert.deepEqual(c,local('public/'+alt));
  }
  assert.deepEqual(c,prior);
  assert.deepEqual(quick.characters.find(q=>q.id===c.id).available,Object.keys(c.equipment).map(Number));
}
assert.equal(counts.draws,32);
const totals={available:0,hidden:0,missing:0};
const entries=[];
for(const item of catalog.items)for(const v of item.variants){
  if(v.glb){totals.available+=52;continue}
  const key=v.key,gear=index.items[key],match=patch.find(p=>p.key===key);
  assert.equal(gear.bodies.length,match?.bodyCount??v.bodyCount);
  if(match)assert.deepEqual(gear.bodies,index.offers.find(o=>o.id===key).bodies);
  for(const c of index.characters){
    const t=changes.find(t=>t.body===c.id&&t.key===key);
    const ok=!!c.equipment[key];assert.equal(gear.bodies.includes(c.id),ok);
    if(ok)totals.available++;
    else if(c.hiddenSlots.includes(gear.slot)){totals.hidden++;continue}
    else totals.missing++;
    if(ok&&!t?.recovered)continue;
    const belt=!!t,head=item.id===212029;
    if(!belt&&!head)assert.equal(c.raceId,24);
    entries.push({id:item.id,name:item.name,difficulty:v.difficulty,key,source:v.source,display:v.display,
      body:c.id,race:c.name,bodyType:c.sex+1,restored:ok,
      cause:belt?'客户端将侏儒多部位合并到分组 2201，缺少单独腰部分组 1801。':
        head?'该体型的头盔只有发光层，没有实体层。':'熊猫人无该手套部件模型，随机难度未配置底纹。',
      evidence:belt?{...t,method:'原始 4930 面按两个独立分组样本的三角形 UV 精确判定，全部匹配且无歧义。使用原始侏儒顶点和绑定，机械侏儒按客户端回退关系。'}:
        head?{modelResource:72344,modelId:5424929,skins:[5636168,5636169,5636170,5636171],textureTypes:[3],blend:4,solidDraws:0}:
          {modelResource:65059,candidates:34,matchingVariants:0,modelFallback:null,displaysWithoutMaterialSections:[661019,660963],materialResource:766342}});
  }
}
assert.deepEqual(totals,{available:297518,hidden:2824,missing:10});
assert.equal(entries.length,16);
const report={build:'12.1.7.71586',base:'4aa20137ccd2',totals,counts,entries};
fs.writeFileSync(path.join(root,'result.json'),JSON.stringify(report,null,2));
console.log({totals,counts,checked:entries.length});
