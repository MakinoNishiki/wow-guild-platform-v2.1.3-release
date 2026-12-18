// Local preview only. The model, texture atlases and particle curves live in memory.
import * as T from '/js/vendor/three-r180/three.module.js';
import {OrbitControls} from '/js/vendor/three-r180/OrbitControls.js';

function sample(track,time,col=1) {
  let i=0;
  while (i+1<track.length && track[i+1][0]<=time) i++;
  const a=track[i], b=track[i+1];
  if(!b || time<=a[0])return a[col];
  return T.MathUtils.lerp(a[col],b[col],(time-a[0])/(b[0]-a[0]));
}

// An emission has the same random parameters regardless of frame rate or camera.
function random(seed) {
  let n=Math.imul(seed^(seed>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}

// One billboard batch per emitter, attached in weapon space and expanded in
// camera space. Keep the depth test so the blade can occlude the particles.
function makeEmitter(e,anchors,texture) {
  const capacity=anchors.length*(1+Math.ceil(e.lifetime*e.rate));
  const geometry=new T.InstancedBufferGeometry();
  // Particle scales are half-widths and half-heights, in model units.
  const quad=new T.PlaneGeometry(2,2);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  geometry.setAttribute('uv',quad.attributes.uv);
  function buffer(name,components) {
    const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*components),components);
    geometry.setAttribute(name,attr.setUsage(T.DynamicDrawUsage));
    return attr;
  }
  const center=buffer('origin',3),size=buffer('extent',2);
  const tint=buffer('tint',4),cell=buffer('cell',3);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    // Source alpha + one on RGB. Use separate coverage for the transparent
    // canvas so the black margins of the lightning atlas stay invisible.
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    uniforms:{
      atlas:{value:texture},
      grid:{value:new T.Vector2(e.cols,e.rows)},
      inset:{value:new T.Vector2(.5*e.cols/texture.image.width,.5*e.rows/texture.image.height)}
    },
    vertexShader:`
      attribute vec3 origin,cell;
      attribute vec2 extent;
      attribute vec4 tint;
      uniform vec2 grid,inset;
      varying vec2 st;
      varying vec4 color;
      void main() {
        st=(cell.xy+clamp(uv,inset,1.0-inset))/grid;
        color=tint;
        vec4 p=modelViewMatrix*vec4(origin,1.0);
        float c=cos(cell.z),s=sin(cell.z);
        p.xy+=mat2(c,s,-s,c)*(position.xy*extent);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 st;
      varying vec4 color;
      void main() {
        vec4 particle=texture2D(atlas,st)*color;
        // Preview exposure leaves room for the metal texture under overlapping flashes.
        vec3 rgb=particle.rgb*particle.a*.68;
        gl_FragColor=vec4(rgb,max(max(rgb.r,rgb.g),rgb.b));
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  const displacement=new T.Vector3();
  const orientation=new T.Quaternion().fromArray(e.orientation).normalize();
  const variable=e.rateTrack?.length>1;
  // Open the comparison at an active point of a pulsed track, even if paused.
  const peak=variable?e.rateTrack.reduce((a,b)=>a[1]>=b[1]?a:b)[0]:0;
  function update(seconds) {
    let count=0;
    const now=seconds+(variable ? e.duration+peak+.1*e.lifetime : e.lifetime);
    for(let a=0;a<anchors.length;a++) {
      const {position:p,scale}=anchors[a],offset=random(a+1);
      for(let n=Math.floor(now*e.rate-offset);;n--) {
        const born=(n+offset)/e.rate,age=now-born;
        if(age>=e.lifetime)break;
        const seed=(n*anchors.length+a)*8;
        if(variable && random(seed)*e.rate>=sample(e.rateTrack,born%e.duration))continue;
        const t=age/e.lifetime,alpha=sample(e.alphas,t);
        if(alpha<=0)continue;
        const azimuth=e.horizontalRange*random(seed+1);
        const up=1-(1-Math.cos(e.verticalRange))*random(seed+2);
        const distance=age*e.speed*(1+(random(seed+3)*2-1)*e.variation);
        const radial=Math.sqrt(1-up*up)*distance;
        // Rotate the emission plane about its pivot. On the blade, local +Y
        // points along +X, so the fiery and icy particles travel toward its tip.
        displacement.set((random(seed+4)-.5)*e.length+radial*Math.cos(azimuth),distance*up,
          (random(seed+5)-.5)*e.width+radial*Math.sin(azimuth)).applyQuaternion(orientation);
        center.setXYZ(count,
          p[0]+scale*(e.position[0]+displacement.x),
          p[1]+scale*(e.position[1]+displacement.y)-.5*e.gravity*age*age,
          p[2]+scale*(e.position[2]+displacement.z));
        size.setXY(count,scale*sample(e.scales,t),scale*sample(e.scales,t,2));
        tint.setXYZW(count,sample(e.colors,t),sample(e.colors,t,2),sample(e.colors,t,3),alpha);
        const frame=e.frames.length?Math.round(sample(e.frames,t)):0;
        cell.setXYZ(count,frame%e.cols,e.rows-1-Math.floor(frame/e.cols),
          (e.baseSpin??0)+age*(e.spinSpeed??0));
        count++;
      }
    }
    geometry.instanceCount=count;
    center.needsUpdate=size.needsUpdate=tint.needsUpdate=cell.needsUpdate=true;
    return count;
  }
  return {mesh,update};
}

function frame(camera,group,aspect,length) {
  const angle=Math.atan(.84/aspect)-.075;
  group.rotation.set(.22,0,angle,'ZYX');
  const half=Math.max(Math.cos(angle)/(.785*aspect),(Math.sin(angle)+.102*Math.cos(angle))/.695)*length/2;
  camera.aspect=aspect;
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(half/4));
  camera.updateProjectionMatrix();
}

export async function createIllusionViewer({host,data,signal,onError}) {
  const {weapon,illusions}=data;
  const textures=new Map(),layers=new Map();
  const scene=new T.Scene(),pivot=new T.Group(),object=new T.Group();
  const camera=new T.PerspectiveCamera(20,1,.05,16);
  camera.position.z=4;
  scene.add(pivot);
  pivot.add(object);
  const events=new AbortController();
  let renderer,controls,resize,visibility,raf=0,previous=0,elapsed=0;
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let effects=true,inView=true,disposed=false,selected=illusions[0].id;
  function destroy() {
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(raf);
    signal?.removeEventListener('abort',destroy);
    events.abort();
    resize?.disconnect();visibility?.disconnect();
    controls?.dispose();
    scene.traverse(node=>{
      node.geometry?.dispose();
      node.material?.dispose();
    });
    textures.forEach(t=>t.dispose());
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer?.domElement.remove();
  }
  try {
    signal?.throwIfAborted();
    if(!weapon.attachments.length || weapon.attachments.some(a=>!(a.scale>0)))throw Error('缺少武器挂点');
    const loader=new T.TextureLoader();
    await Promise.all(Object.entries(data.textures).map(async ([id,url])=>{
      if(!url.startsWith('data:image/png;base64,'))throw Error('贴图格式不支持');
      const texture=await loader.loadAsync(url);
      if(disposed){texture.dispose();return}
      textures.set(Number(id),texture);
    }));
    signal?.throwIfAborted();
    signal?.addEventListener('abort',destroy,{once:true});
    const map=textures.get(weapon.texture);
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(weapon.positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(weapon.normals,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(weapon.uv,2));
    geometry.setIndex(weapon.indices);
    geometry.computeBoundingBox();
    const length=geometry.boundingBox.getSize(new T.Vector3()).x;
    geometry.boundingBox.getCenter(object.position).negate();
    object.add(new T.Mesh(geometry,new T.MeshStandardMaterial({map,roughness:.64,metalness:.12,side:T.DoubleSide})));
    const key=new T.DirectionalLight(0xfff1db,2.6),edge=new T.DirectionalLight(0xa7dfff,2.3);
    key.position.set(-1,3,4);edge.position.set(1,2,-3);
    scene.add(key,edge,new T.HemisphereLight(0xe1eeff,0x9e9ab8,2.1));
    for(const illusion of illusions) {
      const layersForId=illusion.emitters.map(e=>{
        if(e.blend!==4 || !(e.lifetime>0 && e.rate>0))throw Error('幻象参数不支持');
        const layer=makeEmitter(e,weapon.attachments,textures.get(e.texture));
        object.add(layer.mesh);
        return layer;
      });
      layers.set(illusion.id,layersForId);
    }
    renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const canvas=renderer.domElement;
    Object.assign(canvas.style,{width:'100%',height:'100%',display:'block',cursor:'grab'});
    canvas.tabIndex=0;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',weapon.name+'三维预览。拖动或方向键旋转，滚轮或加减键缩放，Home 键复位。');
    host.appendChild(canvas);
    controls=new OrbitControls(camera,canvas);
    controls.enablePan=false;controls.rotateSpeed=.55;
    controls.minDistance=1.35;controls.maxDistance=6.2;
    controls.addEventListener('start',()=>canvas.style.cursor='grabbing');
    controls.addEventListener('end',()=>canvas.style.cursor='grab');

    function show(id,seconds) {
      let count=0;
      for(const [key,batch] of layers)for(const layer of batch) {
        layer.mesh.visible=key===id;
        if(layer.mesh.visible)count+=layer.update(seconds);
      }
      return count;
    }
    function draw() {
      if(disposed)return;
      const count=show(effects?selected:null,elapsed);
      const state={illusion:selected,fx:effects,paused,particles:count,
        zoom:(4/camera.position.length()).toFixed(3),
        angle:camera.position.toArray().map(n=>n.toFixed(3)).join(',')};
      for(const [key,value] of Object.entries(state))if(canvas.dataset[key]!==String(value))canvas.dataset[key]=value;
      renderer.render(scene,camera);
    }
    let hover;
    function preview(id,target,onPaint) {
      hover=target?{id,target,onPaint,next:0}:null;
    }
    function play(timestamp) {
      if(disposed)return;
      if(previous)elapsed+=Math.min(.1,(timestamp-previous)/1000);
      previous=timestamp;
      // Only the hovered miniature advances, using the main clock and GL context.
      if(hover&&timestamp>=hover.next&&hover.target.clientWidth){
        hover.next=timestamp+100;
        if(paintPreview(hover.id,hover.target,elapsed)){
          hover.onPaint?.();
          hover.onPaint=null;
        }else{hover=null;draw()}
      }else draw();
      raf=requestAnimationFrame(play);
    }
    function schedule() {
      cancelAnimationFrame(raf);previous=0;
      if(!disposed && effects && !paused && !document.hidden && inView)raf=requestAnimationFrame(play);
    }
    function setPaused(value) {if(paused!==!!value){paused=!!value;draw();schedule()}}
    function setEffects(value) {if(effects!==!!value){effects=!!value;draw();schedule()}}
    function select(id) {
      if(!layers.has(Number(id))||disposed)return false;
      if(selected!==Number(id)){selected=Number(id);draw()}
      return true;
    }
    function reset() {
      camera.position.set(0,0,4);
      controls.update();draw();
    }
    function zoom(factor) {
      camera.position.multiplyScalar(factor);
      controls.update();
    }
    function rotate(x,y) {
      const v=new T.Spherical().setFromVector3(camera.position);
      v.theta+=x;v.phi+=y;v.makeSafe();
      camera.position.setFromSpherical(v);
      controls.update();
    }
    function fit() {
      const w=host.clientWidth,h=host.clientHeight;
      if(disposed||!w||!h)return;
      renderer.setSize(w,h,false);
      frame(camera,pivot,w/h,length);draw();
    }
    // Reuse the one WebGL context. Copy a centered, aspect-correct crop in
    // this same tick, then restore the live view even if the copy failed.
    function paintPreview(id,target,time=0) {
      if(disposed||!layers.has(Number(id))||!target.width||!target.height)return false;
      const ctx=target.getContext('2d');
      if(!ctx)return false;
      const small=new T.PerspectiveCamera(20,1,.05,16);
      small.position.z=4;
      const aspect=target.width/target.height;
      const w=Math.min(target.width,canvas.width,canvas.height*aspect),h=w/aspect;
      const dpr=renderer.getPixelRatio(),angle=pivot.rotation.clone();
      try {
        frame(small,pivot,aspect,length);
        show(Number(id),time);
        renderer.setViewport(0,0,w/dpr,h/dpr);
        renderer.render(scene,small);
        ctx.clearRect(0,0,target.width,target.height);
        ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,target.width,target.height);
        return true;
      } finally {
        renderer.setViewport(0,0,canvas.width/dpr,canvas.height/dpr);
        pivot.rotation.copy(angle);
        draw();
      }
    }
    const options={signal:events.signal};
    controls.addEventListener('change',draw);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();destroy();onError?.()},options);
    canvas.addEventListener('keydown',e=>{
      const fn={ArrowLeft:()=>rotate(.15,0),ArrowRight:()=>rotate(-.15,0),
        ArrowUp:()=>rotate(0,-.15),ArrowDown:()=>rotate(0,.15),
        '+':()=>zoom(.85),'=':()=>zoom(.85),'-':()=>zoom(1.18),Home:reset}[e.key];
      if(fn){e.preventDefault();fn()}
    },options);
    document.addEventListener('visibilitychange',schedule,options);
    resize=new ResizeObserver(fit);resize.observe(host);
    visibility=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;schedule()});
    visibility.observe(host);
    fit();schedule();
    return {select,setEffects,setPaused,zoom,reset,paintPreview,preview,destroy};
  } catch(error) {destroy();throw error}
}
