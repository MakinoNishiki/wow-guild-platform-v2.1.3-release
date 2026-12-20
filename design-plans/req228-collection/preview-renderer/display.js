// Handheld appearance viewer and offline card renderer share the same geometry,
// motion of the texture layers, initial camera and lighting. Never loaded by the grid.
import * as T from '/js/vendor/three-r180/three.module.js';
import {GLTFLoader} from '/js/vendor/three-r180/GLTFLoader.js';
import {OrbitControls} from '/js/vendor/three-r180/OrbitControls.js';
import {makeEffects} from './wardrobe/effects.js?v=20261220.268';
import {fetchPreview} from './wardrobe/custom.js?v=20261216.240';

async function resources(itemId,signal,quick) {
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
    const index=quick?import('./quick.js?v=20261220.268').then(m=>m.effects()):read('wardrobe/effects/index.json');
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

export async function createViewer({host,itemId,metadata,signal,onError,capture=false,quick=false}) {
  const {model,effect,missing,release}=await resources(itemId,signal,quick);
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
  const box=new T.Box3(),vertex=new T.Vector3(),samples=[];
  object.traverse(o=>{
    // Translucent ice extends past the solid part. Include its silhouette
    // when fitting the frame, but exclude low-opacity glare billboards.
    if(!o.isMesh||o.material.blending===T.CustomBlending)return;
    const {index,attributes}=o.geometry;
    for(const i of new Set(index.array)){
      vertex.fromBufferAttribute(attributes.position,i);
      box.expandByPoint(vertex);
      samples.push(vertex.clone());
    }
  });
  const center=box.getCenter(new T.Vector3());
  object.position.copy(center).negate();
  for(const v of samples)v.sub(center);
  const long=box.max.x-box.min.x;
  const tilt=long/(box.max.y-box.min.y)>2.2?.285:.115;
  const shield=metadata.type==='盾牌', reverse=shield||metadata.type==='弓';
  const orient=phase=>pivot.rotation.set((reverse?-.25:.59)+.38*Math.sin(phase),
    (reverse?Math.PI:0)+.19*Math.sin(phase),(shield?-1.46:tilt)+.045*Math.sin(phase),'ZXY');
  // Fit the full orbit to avoid zoom pumping or slicing the ends of the silhouette.
  const bounds=new T.Box3();
  for(const phase of [0,Math.PI/2,Math.PI*1.5]){
    orient(phase);
    for(const point of samples) bounds.expandByPoint(vertex.copy(point).applyQuaternion(pivot.quaternion));
  }
  samples.length=0;
  const w=Math.max(-bounds.min.x,bounds.max.x),h=Math.max(-bounds.min.y,bounds.max.y);
  let renderer,controls,observer,frame=0,time=0,disposed=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function destroy(){
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();release();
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
    function draw(){if(!disposed)renderer.render(scene,camera)}
    let lighting=true;
    const pose=(seconds,phase=0)=>{
      orient(phase);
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
      const ratio=host.clientWidth/host.clientHeight,half=Math.max(h/.81,w/.845/ratio);
      camera.left=-half*ratio;camera.right=half*ratio;camera.top=half;camera.bottom=-half;
      camera.updateProjectionMatrix();draw();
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
