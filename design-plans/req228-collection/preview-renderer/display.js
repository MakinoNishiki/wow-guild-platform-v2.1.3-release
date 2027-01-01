// Handheld appearance viewer and offline card renderer share the same geometry,
// motion of the texture layers, initial camera and lighting. Never loaded by the grid.
import {bindWeaponDrape} from './wardrobe/weapon-drape.js?v=20261227.5';
import * as T from '/js/vendor/three-r180/three.module.js';
import {GLTFLoader} from '/js/vendor/three-r180/GLTFLoader.js';
import {OrbitControls} from '/js/vendor/three-r180/OrbitControls.js';
import {makeEffects} from './wardrobe/effects.js?v=20270102.1';
import {fetchPreview} from './wardrobe/custom.js?v=20261227.5';

async function resources(itemId,signal,quick,pending) {
  const cache=new Map();
  let model,effect;
  function read(url) {
    if(!cache.has(url)) cache.set(url,fetchPreview(url,signal).then(async res=>{
      if(!res.ok) throw Error('外观载入失败');
      if(url.endsWith('.json')) return res.json();
      if(url.endsWith('.webp')) return createImageBitmap(await res.blob());
      return res.arrayBuffer();
    }));
    return cache.get(url);
  }
  function release(){
    effect?.dispose();
    model?.traverse(o=>{
      if(!o.isMesh)return;
      o.material.map?.image?.close?.();
      o.material.map?.dispose();o.material.dispose();o.geometry.dispose();
    });
    for(const task of cache.values())task.then(v=>v.close?.(),()=>{});
  }
  try {
    const index=quick?import('./quick.js?v=20270102.1').then(m=>m.itemEffects(itemId,pending)):read('wardrobe/effects/index.json');
    index.catch(()=>{});
    const src=await read('models/'+itemId+'.glb');
    model=(await new GLTFLoader().parseAsync(src,'')).scene;
    signal.throwIfAborted();
    let missing=false;
    try {
      const {refs}=await index;
      effect=await makeEffects({},[{id:itemId,point:1}],refs,
        path=>read('wardrobe/assets/'+path),signal,{mounts:[model]});
      effect?.bindMaterials?.();
    } catch {missing=true}
    signal.throwIfAborted();
    return {model,effect,missing,release};
  } catch(e) {release();throw e}
}

export async function createViewer({host,itemId,metadata,signal,onError,capture=false,quick=false,pending}) {
  const {model,effect,missing,release}=await resources(itemId,signal,quick,pending);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
  const object=new T.Group(), pivot=new T.Group();
  const fixed=new T.Matrix4(),anchor={attachment:()=>fixed};
  object.add(model);
  if(effect) {object.add(effect.root);effect.step(0,anchor,true)}
  pivot.add(object);scene.add(pivot);
  const key=new T.DirectionalLight(0xfff2db,2.45);
  const edge=new T.DirectionalLight(0x8adbff,2.6);
  key.position.set(3,5,4);edge.position.set(-1,2,-3);
  scene.add(key,edge,new T.HemisphereLight(0xe1eeff,0x9e9ab8,2.1));
  const box=new T.Box3(),vertex=new T.Vector3(),samples=[],halos=[];
  const drape=bindWeaponDrape(T,itemId,model,effect?.root,1);
  let tilt=.115;
  const shield=metadata.type==='盾牌', reverse=shield||metadata.type==='弓';
  const orient=phase=>pivot.rotation.set((reverse?-.25:.59)+.38*Math.sin(phase),
    (reverse?Math.PI:0)+.19*Math.sin(phase),(shield?-1.46:tilt)+.045*Math.sin(phase),'ZXY');
  if(drape){
    // Measure in the relaxed pose, keeping the sampled coordinates local.
    const size=new T.Box3().setFromObject(model,true).getSize(vertex);
    tilt=size.x>2.2*size.y?.215:.115;
    orient(0);pivot.updateMatrix();drape.update(pivot.matrix);
    pivot.rotation.set(0,0,0);
  }
  // BUG-189: a Manaforge blade can be entirely additive. Measure its indexed
  // geometry at the mount, not just the hilt. Exclude free-moving particles.
  object.updateWorldMatrix(true,true);
  object.traverseVisible(o=>{
    if(!o.isMesh||o.isSprite||o.userData.previewParticle)return;
    const soft=o.material.blending===T.CustomBlending&&!o.userData.energySurface;
    const {index,attributes}=o.geometry;
    let glowCenter;
    if(o.userData.glowBounds){
      o.geometry.computeBoundingBox();
      glowCenter=o.geometry.boundingBox.getCenter(new T.Vector3());
    }
    const indices=index?new Set(index.array):Array(attributes.position.count).keys();
    for(const i of indices){
      vertex.fromBufferAttribute(attributes.position,i);
      if(glowCenter)vertex.lerp(glowCenter,1-o.userData.glowBounds);
      vertex.applyMatrix4(o.matrixWorld);
      if(soft)halos.push(vertex.clone());
      else {box.expandByPoint(vertex);samples.push(vertex.clone())}
    }
  });
  const center=box.getCenter(new T.Vector3());
  object.position.copy(center).negate();
  for(const v of samples)v.sub(center);
  for(const v of halos)v.sub(center);
  const long=box.max.x-box.min.x;
  if(!drape)tilt=long/(box.max.y-box.min.y)>2.2?.215:.115;
  // Keep a fixed fit while the texture plays. Reproject only when the player
  // changes the orbit or resizes the stage. Explicit zoom remains independent.
  const lastRotation=new T.Quaternion(0,0,0,0),inverse=new T.Quaternion();
  const orientation=new T.Quaternion(),saved=new T.Quaternion();
  let ratio=0,topMargin=.62,bottomMargin=.73;
  function fit(){
    if(!ratio||lastRotation.equals(camera.quaternion))return;
    inverse.copy(camera.quaternion).invert();
    lastRotation.copy(camera.quaternion);
    saved.copy(pivot.quaternion);
    let half=0,outer=0;
    for(const phase of capture&&!metadata.expanded?[0,Math.PI/2,-Math.PI/2]:[0]){
      orient(phase);
      orientation.multiplyQuaternions(inverse,pivot.quaternion);
      for(const point of samples){
        const {x,y}=vertex.copy(point).applyQuaternion(orientation);
        // The two action groups occupy the top corners, the note the lower left.
        const corner=x>0?.31:.6;
        const clearance=y>0?Math.min(y/topMargin,Math.abs(x)/(corner*ratio)):x<0?-y/bottomMargin:0;
        half=Math.max(half,Math.abs(x)/(.86*ratio),Math.abs(y)/.81,clearance);
      }
      for(const point of halos){
        const {x,y}=vertex.copy(point).applyQuaternion(orientation);
        outer=Math.max(outer,Math.abs(x)/(.95*ratio),Math.abs(y)/.92);
      }
    }
    // Unrelated glare can be a single large quad with transparent corners.
    // Only let it add padding. Never constrain the actual blade this way.
    half=Math.max(half,Math.min(outer,half*1.18));
    pivot.quaternion.copy(saved);
    camera.left=-half*ratio;camera.right=half*ratio;camera.top=half;camera.bottom=-half;
    camera.updateProjectionMatrix();
  }
  let renderer,controls,observer,frame=0,time=0,disposed=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function destroy(){
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();drape?.dispose();release();
    renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();
  }
  try {
    signal.throwIfAborted();
    signal.addEventListener('abort',destroy,{once:true});
    renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:capture});
    const canvas=renderer.domElement;
    renderer.setPixelRatio(capture?1:Math.min(devicePixelRatio,1.5));
    canvas.tabIndex=0;canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',metadata.name+'三维预览。方向键旋转，加减键缩放，Home 键复位。');
    host.appendChild(canvas);
    controls=new OrbitControls(camera,canvas);
    controls.minZoom=.65;controls.maxZoom=3.2;controls.enablePan=false;
    function draw(){if(!disposed){fit();renderer.render(scene,camera)}}
    let lighting=true;
    const pose=(seconds,phase=0)=>{
      orient(phase);
      if(drape){pivot.updateMatrix();drape.update(pivot.matrix)}
      effect?.step(seconds,anchor,lighting);
      draw();
    };
    function reset() {
      camera.position.set(0,0,6);camera.zoom=1;camera.updateProjectionMatrix();
      controls.target.set(0,0,0);controls.update();pose(time);
    }
    function rotate(dx,dy=0) {
      const v=new T.Spherical().setFromVector3(camera.position);
      v.theta+=dx;v.phi+=dy;v.makeSafe();
      camera.position.setFromSpherical(v);controls.update();
    }
    function zoom(factor){
      camera.zoom=T.MathUtils.clamp(camera.zoom/factor,controls.minZoom,controls.maxZoom);
      camera.updateProjectionMatrix();draw();
    }
    controls.addEventListener('change',draw);
    const resize=()=>{
      if(!host.clientWidth||!host.clientHeight)return;
      renderer.setSize(host.clientWidth,host.clientHeight,false);
      ratio=host.clientWidth/host.clientHeight;
      if(host.id==='model'){
        topMargin=T.MathUtils.clamp(1-100/host.clientHeight,.36,.72);
        bottomMargin=T.MathUtils.clamp(1-76/host.clientHeight,.5,.78);
      }
      lastRotation.set(0,0,0,0);draw();
    };
    resize();reset();
    let restart;
    function setEffects(value) {
      if(lighting===!!value)return;
      lighting=!!value;pose(time);
      restart?.();
    }
    if(!capture) {
      observer=new ResizeObserver(resize);observer.observe(host);
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();destroy();onError()},{signal});
      canvas.addEventListener('keydown',e=>{
        const fn={ArrowLeft:()=>rotate(.15),ArrowRight:()=>rotate(-.15),ArrowUp:()=>rotate(0,-.15),ArrowDown:()=>rotate(0,.15),'+':()=>zoom(.85),'=':()=>zoom(.85),'-':()=>zoom(1.18),Home:reset}[e.key];
        if(fn){e.preventDefault();fn()}
      },{signal});
      const start=performance.now();
      function play(){
        cancelAnimationFrame(frame);
        if(disposed||!lighting||!effect?.count||motion.matches||document.hidden)return;
        time=(performance.now()-start)/1000;
        pose(time);
        frame=requestAnimationFrame(play);
      }
      document.addEventListener('visibilitychange',play,{signal});
      motion.addEventListener('change',play,{signal});
      restart=play;
      play();
    }
    return {isShowpiece:true,destroy,reset,rotate,zoom,pose,setEffects,missing,layers:effect?.count||0};
  } catch(e) {destroy();throw e}
}
