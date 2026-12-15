// Run against the loopback preview after motion-export.cjs. Pass --custom
// for the additional face/hair meshes and optional body IDs for a subset.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const args=process.argv.slice(2);
const port=Number(args[0])||55741;
const ids=args.filter(s=>/^\d+-[01]$/.test(s));

async function main() {
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:'+port+'/wardrobe/index.json');
    const list=await page.evaluate(async()=> {
      const {createMotion}=await import('/wardrobe/motion.js');
      const {GLTFLoader}=await import('/js/vendor/three-r180/GLTFLoader.js');
      const T=await import('/js/vendor/three-r180/three.module.js');
      const data=await (await fetch('/wardrobe/index.json')).json();
      const loader=new GLTFLoader();
      async function load(src) {
        const {scene,parser}=await loader.loadAsync(src);
        scene.traverse(o=>{if(o.isMesh) o.userData.index=parser.associations.get(o.material).materials});
        return scene;
      }
      window.check=async(id,custom) => {
        const ch=data.characters.find(v=>v.id===id);
        const url='/wardrobe/assets/';
        const body=await load(url+(custom?'custom/':'')+ch.mesh);
        const control=new AbortController();
        const motion=await createMotion(ch,body,control.signal);
        const extras=await Promise.all(Object.entries(ch.equipment).filter(([,v])=>v.mesh)
          .map(async([key,v])=>({id:+key,root:await load(url+v.mesh)})));
        const hands=[1,2].map(point=>({point,root:new T.Group()}));
        extras.push(...hands);
        const ensure=(v,what)=>{if(!v)throw Error(id+': '+what)};
        const attachments=[1,2,5,6,11,30,31,32,33,53], initial=new Map();
        let skeleton;
        const seen=new Set(),missing=[];
        let count=0,checks=0,uprightChecks=0,gear=0;
        motion.apply(0,'stand',extras);
        for(const root of [body,...extras.map(o=>o.root)]) root.traverse(o=>{
          if(!o.isMesh) return;
          if(o.isSkinnedMesh) {
            skeleton=o.skeleton;
            const g=o.geometry, attr=g.attributes;
            if(seen.has(attr.position)) return;
            seen.add(attr.position);
            if(g.userData.unmatched) missing.push([root===body?'body':extras.find(e=>e.root===root).id,g.userData.unmatched,attr.position.count]);
            for(let v=0;v<attr.skinWeight.count;v++) {
              const w=attr.skinWeight.array,j=attr.skinIndex.array,n=v*4;
              ensure(Math.abs(w[n]+w[n+1]+w[n+2]+w[n+3]-1)<.0001,'weights');
              ensure(Math.max(j[n],j[n+1],j[n+2],j[n+3])<skeleton.bones.length,'bone');
            }
            count+=attr.position.count;
          } else {
            ensure(o.matrix.elements.every(Number.isFinite) && !o.matrixAutoUpdate,'rigid piece');
            gear++;
          }
        });
        for(const pt of attachments) {
          const a=motion.attachment(pt);
          ensure(a?.elements.every(Number.isFinite),'anchor '+pt);
          initial.set(pt,a.clone());
        }
        ensure(!initial.get(1).equals(initial.get(2)),'hands');
        ensure(!initial.get(30).equals(initial.get(32)),'sheathed');
        for(const action of motion.actions) {
          ensure(action.duration>0,'duration');
          let moved=false;
          for(const fraction of [.12,.42,.76]) {
            motion.apply(action.duration*fraction,action.id,extras);
            for(const b of skeleton.bones) ensure(b.matrixWorld.elements.every(Number.isFinite),action.id+' matrix');
            for(const pt of attachments) {
              const a=motion.attachment(pt);
              ensure(a?.elements.every(Number.isFinite),action.id+' anchor');
              if(pt===1 && !a.equals(initial.get(pt))) moved=true;
            }
            for(const h of hands) ensure(h.root.matrix.equals(motion.attachment(h.point)),'follow');
            checks++;
          }
          ensure(moved,action.id+' did not move');
        }
        if(id==='2-0'||id==='36-0') {
          const upright=motion.getActions(true);
          ensure(upright.length===motion.actions.length,'upright actions');
          for(const action of upright) {
            for(const fraction of [.12,.42,.76]) {
              const time=action.duration*fraction;
              motion.apply(time,action.id,extras);
              const original=motion.attachment(11).clone();
              motion.apply(time,action.id,extras,true);
              for(const b of skeleton.bones) ensure(b.matrixWorld.elements.every(Number.isFinite),'upright matrix');
              for(const h of hands) ensure(h.root.matrix.equals(motion.attachment(h.point)),'upright follow');
              // The parent skeleton supplies the same dance to both postures.
              ensure(original.equals(motion.attachment(11))===(action.id==='dance'),'upright '+action.id);
              if(action.id==='stand') {
                const head=motion.attachment(11).elements;
                ensure(head[13]>original.elements[13]+.1 && head[12]<original.elements[12]-.15,'head upright');
              }
              uprightChecks++;
            }
          }
          for(const first of [30,32]) {
            hands.forEach((e,i)=>e.point=first+i);
            motion.apply(0,'stand',extras,true);
            for(const h of hands) ensure(h.root.matrix.equals(motion.attachment(h.point)),'upright sheathe '+h.point);
          }
        }
        for(const first of [30,32]) {
          hands.forEach((e,i)=>e.point=first+i);
          motion.apply(0,'stand',extras);
          for(const h of hands) ensure(h.root.matrix.equals(initial.get(h.point)),'sheathe '+h.point);
        }
        for(const pt of attachments) ensure(motion.attachment(pt).equals(initial.get(pt)),'reset');
        control.abort();
        for(const root of [body,...extras.map(o=>o.root)]) root.traverse(o=>{
          if(!o.isMesh) return;
          o.material.map?.image?.close?.();
          o.material.map?.dispose();
          o.material.dispose();o.geometry.dispose();
        });
        return {id,count,gear,checks,missing,uprightChecks};
      };
      return data.characters.map(c=>c.id);
    });
    assert.equal(list.length,52);
    const custom=args.includes('--custom');
    let total=0,checks=0,unmatched=0,upright=0;
    for(const id of ids.length?ids:list) {
      const r=await page.evaluate(([id,custom])=>window.check(id,custom),[id,custom]);
      assert.equal(r.checks,18);
      assert.equal(r.uprightChecks,id==='2-0'||id==='36-0'?18:0);
      upright+=r.uprightChecks;
      checks+=r.checks;
      total+=r.count;
      if(r.missing.length) {
        console.log(id,JSON.stringify(r.missing));
        unmatched+=r.missing.reduce((n,[,m])=>n+m,0);
      }
    }
    console.log(custom?'custom':'base',checks,'samples',upright,'upright',total,'vertices',unmatched,'unmatched');
    assert.equal(unmatched,0);
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
