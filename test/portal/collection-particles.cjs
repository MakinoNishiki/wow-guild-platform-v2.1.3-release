const {chromium}=require('playwright'),assert=require('node:assert/strict');
const port=Number(process.argv[2]);assert(Number.isInteger(port)&&port>1024&&port<65536);
const origin='http://127.0.0.1:'+port,options={channel:'chrome',args:['--enable-unsafe-swiftshader']};
(async()=>{
const browser=await chromium.launch(options),page=await browser.newPage();
try{
const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
await page.goto(origin+'/library/collection/');
const data=await page.evaluate(async()=>{
 const {prepareParticles}=await import('/collection/wardrobe/particles191.js?v=20261227.5'), T=await import('/js/vendor/three-r180/three.module.js');
 const r=new T.WebGLRenderer({antialias:false,alpha:true});r.setSize(110,90,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.2,1.2,1,-1,.01,12);camera.position.z=5;
 const raid=(await(await fetch('/collection/wardrobe/effects/index.json?v=20261227.5')).json()).refs.raid;
 const files=new Map(),tex=new Map(),counts={keys:0,parts:0,draws:0,frames:0},zero=[],problems=[];
 for(const [id,v] of Object.entries(raid))if(v.particles){
   counts.keys++;
   for(const p of v.particles)files.set(p.file,{id,p});
 }
 const load=async file=>{
   if(tex.has(file))return tex.get(file);
   const data=await fetch('/collection/wardrobe/assets/'+file+'?v=20261227.5');
   if(!data.ok)throw Error(file);
   if(file.endsWith('.json'))return data.json();
   const bit=await createImageBitmap(await data.blob());tex.set(file,bit);return bit
 };
 const jobs=Array.from(files),pose={attachment:()=>new T.Matrix4()},signal=new AbortController().signal;
 for(let i=0;i<jobs.length;i+=8){
  await Promise.all(jobs.slice(i,i+8).map(async([file,{id,p}])=>{
   const root=new T.Group();
   try{
    const obj=await prepareParticles({id:p.bodies?.[0]||'1-0'},[{id,point:1}],{[id]:{particles:[p]}},load,signal,{},root);
    if(!obj?.count)throw Error('empty');
    scene.add(root);counts.parts++;let seen=0;
    for(let t of [0,.41,1.6]){
      obj.step(t,pose,true);
      root.traverseVisible(m=>{
       if(!m.isMesh)return;
       const n=m.geometry.instanceCount??1;if(!t)counts.draws++;
       seen+=n;
       for(const a of Object.values(m.geometry.attributes))if(!a.array.every(Number.isFinite))throw Error('NaN');
      });
      r.render(scene,camera);counts.frames++;
    }
    if(!seen)zero.push(file);
    obj.step(2,pose,false);
    root.traverseVisible(m=>{if(m.isMesh)throw Error('toggle failed')});
    obj.dispose();if(root.children.length)throw Error('leak');
   }catch(e){problems.push([file,e.message])}finally{root.removeFromParent()}
  }));
 }
 for(const bit of tex.values())bit.close();r.dispose();
 return {counts,zero,problems};
});console.log(JSON.stringify({counts:data.counts,empty:data.zero.length,problems:data.problems.slice(0,6),errors:errors.slice(0,5)}));
assert.deepEqual(data.problems,[]);assert.deepEqual(data.zero,[]);assert.deepEqual(errors,[]);
assert.equal(data.counts.keys,467);assert.equal(data.counts.parts,1565);assert.equal(data.counts.frames,4695);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
