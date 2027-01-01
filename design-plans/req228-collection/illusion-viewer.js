// Local preview only. The model, texture atlases and particle curves live in memory.
import * as T from '/js/vendor/three-r180/three.module.js';
import {OrbitControls} from '/js/vendor/three-r180/OrbitControls.js';
import {asset} from './quick.js?v=20270101.8';

import {makeGeometry} from './illusion-geometry.js?v=20261227.5';
import {makeSurface} from './illusion-surface.js?v=20261220.263';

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

// M2Loader has already converted the bone keys and pivots into viewer space.
// Local tracks can loop at a different speed than the idle animation.
export function makePose(bones) {
  const matrices=bones.map(()=>new T.Matrix4());
  const times=bones.map(()=>NaN);
  const translation=new T.Vector3(),pivot=new T.Vector3();
  const rotation=new T.Quaternion(),end=new T.Quaternion(),unit=new T.Vector3(1,1,1);
  function pose(index,seconds) {
    const m=matrices[index],b=bones[index];
    if(times[index]===seconds)return m;
    const parent=b.parent>=0?pose(b.parent,seconds):null;
    pivot.fromArray(b.pivot);
    if(b.rotation) {
      const {keys,period}=b.rotation,t=(seconds%period+period)%period;
      let i=0;
      while(i+1<keys.length&&keys[i+1][0]<=t)i++;
      const a=keys[i],next=keys[i+1];
      rotation.fromArray(a,1).normalize();
      if(next&&t>a[0])rotation.slerp(end.fromArray(next,1).normalize(),(t-a[0])/(next[0]-a[0]));
    } else rotation.identity();
    if(b.scale) {
      const {keys,period}=b.scale,t=(seconds%period+period)%period;
      unit.set(sample(keys,t),sample(keys,t,2),sample(keys,t,3));
    } else unit.set(1,1,1);
    translation.copy(pivot).multiply(unit).applyQuaternion(rotation).negate().add(pivot);
    if(b.translation) {
      const {keys,period}=b.translation,t=(seconds%period+period)%period;
      translation.x+=sample(keys,t);
      translation.y+=sample(keys,t,2);
      translation.z+=sample(keys,t,3);
    }
    m.compose(translation,rotation,unit);
    if(parent)m.premultiply(parent);
    times[index]=seconds;
    return m;
  }
  return pose;
}

// One billboard batch per emitter, attached in weapon space and expanded in
// camera space. Keep the depth test so the blade can occlude the particles.
export function makeEmitter(e,anchors,textures,pose,wind) {
  // The two nearly stationary air layers pivot behind the first socket.
  // Centre their swirl between the first two blade sockets. Do not shift
  // the travelling wisps or leaves, even if they use the same atlas.
  const bladeFade=wind?.fade;
  const shiftX=wind&&Math.abs(e.speed)*e.lifetime<.01?wind.centerOffset-e.position[0]:0;
  const texture=textures.get(e.texture);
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
  const cutoff=e.alphaCutoff?buffer('threshold',1):null;
  const colorMult=e.colorMult??1,alphaMult=e.alphaMult??1;
  const scroll=buffer('shift',4);
  const masks=e.masks?.map(id=>textures.get(id));
  for(const mask of masks||[])mask.wrapS=mask.wrapT=T.RepeatWrapping;
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,
    blendDst:e.blend===2?T.OneMinusSrcAlphaFactor:T.OneFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    defines:{MULTI:masks?1:0,BLEND:e.blend,CUTOFF:cutoff?1:0,BLADE_ONLY:bladeFade?1:0,
      STATIC_MASKS:e.blend===2&&e.masks?.[0]===1002607&&e.masks[1]===982938&&
        e.scroll?.every(v=>v===0)?1:0},
    uniforms:{
      atlas:{value:texture},
      bladeFade:{value:bladeFade},
      maskA:{value:masks?.[0]},maskB:{value:masks?.[1]},
      tiles:{value:new T.Vector2(...(e.tile||[1,1]))},
      grid:{value:new T.Vector2(e.cols,e.rows)},
      inset:{value:new T.Vector2(.5*e.cols/texture.image.width,.5*e.rows/texture.image.height)}
    },
    vertexShader:`
      attribute vec3 origin,cell;
      attribute vec2 extent;
      attribute vec4 tint,shift;
      #if CUTOFF
        attribute float threshold;
        varying float minAlpha;
      #endif
      uniform vec2 grid,inset,tiles;
      varying vec2 st;
      varying vec4 color,noiseUV;
      #if BLADE_ONLY
        varying float alongBlade;
      #endif
      void main() {
        st=(cell.xy+clamp(uv,inset,1.0-inset))/grid;
        noiseUV=uv.xyxy*tiles.xxyy+shift;
        color=tint;
        #if CUTOFF
          minAlpha=threshold;
        #endif
        vec4 p=modelViewMatrix*vec4(origin,1.0);
        float c=cos(cell.z),s=sin(cell.z);
        vec2 offset=mat2(c,s,-s,c)*(position.xy*extent);
        #if BLADE_ONLY
          // Billboards face the camera. Project their expanded corners back
          // onto the weapon's local axis, including when the user orbits.
          vec3 axis=modelViewMatrix[0].xyz;
          alongBlade=origin.x+dot(offset,axis.xy)/dot(axis,axis);
        #endif
        p.xy+=offset;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D atlas,maskA,maskB;
      #if BLADE_ONLY
        uniform vec2 bladeFade;
        varying float alongBlade;
      #endif
      varying vec2 st;
      varying vec4 color,noiseUV;
      #if CUTOFF
        varying float minAlpha;
      #endif
      void main() {
        vec4 particle=texture2D(atlas,st);
        #if MULTI
          vec4 a=texture2D(maskA,noiseUV.xy);
          vec4 b=texture2D(maskB,noiseUV.zw);
          #if STATIC_MASKS
            // The neutral attenuation mask and white fallback are not
            // scrolling noise. Adding white cancels all alpha attenuation.
            particle.rgb*=a.rgb*b.rgb;
            particle.a*=a.a*b.a;
          #else
            particle.rgb*=a.rgb+b.rgb;
            particle.a*=min(1.0,a.a+b.a);
          #endif
        #endif
        #if CUTOFF
          // Estimate the silhouette from EXP2 before the lifetime fade.
          // Applying it after that fade chops off whole quads at once.
          if(particle.a<minAlpha)discard;
        #endif
        particle*=color;
        #if BLADE_ONLY
          particle.a*=smoothstep(bladeFade.x,bladeFade.y,alongBlade);
        #endif
        // Premultiplied output. Preserve smoke coverage on dark particles.
        #if BLEND == 2
          #if MULTI
            // Overlapping mist should still let the weapon show through.
            particle.a*=.60;
          #endif
          gl_FragColor=vec4(particle.rgb*particle.a,particle.a);
        #else
          #if BLEND == 7
            vec3 rgb=particle.rgb*particle.a*.74;
          #else
            vec3 rgb=particle.rgb*particle.a*.68;
          #endif
          gl_FragColor=vec4(rgb,max(max(rgb.r,rgb.g),rgb.b));
        #endif
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  const displacement=new T.Vector3();
  const origin=new T.Vector3().fromArray(e.position);
  const orientation=e.orientation?new T.Quaternion().fromArray(e.orientation).normalize():null;
  const gravity=e.gravityZ?-e.gravityZ*.04238648:e.gravity;
  const [frequency,duty,low,high]=e.twinkle||[0,1,1,1];
  if(![frequency,duty,low,high].every(Number.isFinite)||frequency<0||duty<0||duty>1||
    (e.gear ? low<0||high<=0||Math.max(low,high)>80 : Math.min(low,high)<=0||Math.max(low,high)>70))throw Error('幻象缩放参数异常');
  const drag=e.drag||0;
  const annulus=e.kind===2&&e.verticalRange===0&&e.horizontalRange>0&&e.width>0;
  const variable=e.rateTrack?.length>1;
  // Open the comparison at an active point of a pulsed track, even if paused.
  // Pick the middle of the strongest sustained burst. A single leading peak
  // can leave the paused frame in the long gap between two drops.
  let peak=0,best=0;
  if(variable)for(let i=1;i<e.rateTrack.length;i++){
    const [t0,v0]=e.rateTrack[i-1],[t1,v1]=e.rateTrack[i];
    const area=(t1-t0)*(v0+v1);
    if(area>best){best=area;peak=(t0+t1)/2}
  }
  function update(seconds) {
    let count=0;
    const now=seconds+(variable ? (e.ratePeriod||e.duration)+peak+.35*e.lifetime : e.lifetime);
    for(let a=0;a<anchors.length;a++) {
      const {position:p,scale}=anchors[a],offset=random(a+1);
      for(let n=Math.floor(now*e.rate-offset);;n--) {
        const born=(n+offset)/e.rate,age=now-born;
        if(age>=e.lifetime)break;
        const life=e.lifetimeTrack?sample(e.lifetimeTrack,born%e.lifetimePeriod):e.lifetime;
        if(age>=life)continue;
        const seed=(n*anchors.length+a)*16;
        if(e.enabled) {
          let gate=0;
          while(gate+1<e.enabled.length&&e.enabled[gate+1][0]<=born%(e.enabledPeriod||e.duration))gate++;
          if(!e.enabled[gate][1])continue;
        }
        if(variable && random(seed)*e.rate>=sample(e.rateTrack,born%(e.ratePeriod||e.duration)))continue;
        const t=age/life,alpha=sample(e.alphas,t);
        if(alpha<=0)continue;
        const phase=age*frequency+random(seed+13);
        if(phase%1>=duty)continue;
        const pulse=low===high?low:T.MathUtils.lerp(low,high,random(seed+15+Math.floor(phase)*65537));
        const azimuth=e.horizontalRange*random(seed+1);
        const up=1-(1-Math.cos(e.verticalRange))*random(seed+2);
        // Integrate velocity over the particle's age so seeking/pausing and
        // playback at different frame rates give the same position.
        const travel=drag?-Math.expm1(-drag*age)/drag:age;
        const velocity=e.speedTrack?sample(e.speedTrack,born%e.speedPeriod):e.speed;
        let distance=travel*velocity*(1+(random(seed+3)*2-1)*e.variation);
        // An axial stream with zero cone angle still has a launch annulus.
        // Adding its radius to travel collapses all motes into a single line
        // and pushes the oldest ones beyond the point.
        if(e.kind===2&&!annulus) {
          // Spherical emitters start inside a shell; negative speeds converge.
          distance+=T.MathUtils.lerp(e.length,e.width,random(seed+4));
        }
        const radial=Math.sqrt(Math.max(0,1-up*up))*distance;
        // Weapon-space cones can be authored along the bone's local Y
        // (viewer -Z). Select that axis only when it maps down the blade,
        // instead of letting local Z fire the entire plume below the guard.
        if(annulus){
          const r=T.MathUtils.lerp(e.length,e.width,random(seed+4)),theta=2*azimuth;
          displacement.set(r*Math.cos(theta),distance,r*Math.sin(theta));
        }else if(e.kind===2&&e.horizontalRange===0&&Math.abs(e.verticalRange-Math.PI)<1e-5){
          // A full planar ring. The unsigned radius of a sphere combined
          // with a fixed azimuth would emit only on the tip-facing side.
          const theta=2*Math.PI*random(seed+2);
          displacement.set(Math.sin(theta)*distance,Math.cos(theta)*distance,0);
        }else if(anchors[a].orient&&e.kind===2&&e.verticalRange<Math.PI/2&&
          pose(e.bone,seconds).elements[8]<-.98){
          // Narrow streams along the blade need signed yaw and pitch.
          // Using 0..20 degrees as a polar azimuth put the entire plume
          // behind the blade and left the near side without fire.
          const yaw=2*azimuth-e.horizontalRange;
          const pitch=(2*random(seed+2)-1)*e.verticalRange;
          displacement.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),
            -Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(distance);
        }else displacement.set(radial*Math.cos(azimuth),distance*up,radial*Math.sin(azimuth));
        if(e.kind===1){
          displacement.x+=(random(seed+4)-.5)*e.length;
          displacement.z+=(random(seed+5)-.5)*e.width;
        }
        if(orientation)displacement.applyQuaternion(orientation);
        displacement.add(origin);
        // World-space trails retain the transform at birth as the bone moves.
        if(pose)displacement.applyMatrix4(pose(e.bone,e.flags&0x10?seconds:seconds-age));
        if(anchors[a].orient)displacement.applyQuaternion(anchors[a].orient);
        const accel=e.gravityTrack?-sample(e.gravityTrack,born%e.gravityPeriod)*.04238648:gravity;
        const drop=(drag?(age-travel)/drag:.5*age*age)*(anchors[a].unitScale||1);
        if(e.force){
          const phase=born%e.gravityPeriod;
          displacement.x+=sample(e.force,phase,1)*drop;
          displacement.y+=sample(e.force,phase,2)*drop;
          displacement.z+=sample(e.force,phase,3)*drop;
        }
        center.setXYZ(count,p[0]+scale*displacement.x+shiftX,
          p[1]+scale*displacement.y-accel*drop,p[2]+scale*displacement.z);
        const v=e.scaleVariation||[0,0],delta=(2*random(seed+6)-1)*v[0];
        const w=scale*pulse*sample(e.scales,t)*(1+delta);
        // Some legacy records have a second variation of 3. Treat it as
        // uniform scaling until that axis is verified, avoiding inverted quads.
        const h=scale*pulse*sample(e.scales,t,2)*(1+(v[1]>0&&v[1]<=1?(2*random(seed+7)-1)*v[1]:delta));
        // Apply the exported half-extents in model units. A fixed limit in
        // weapon space flattened the peaks of unrelated particle curves.
        size.setXY(count,w,h);
        if(cutoff)cutoff.setX(count,sample(e.alphaCutoff,t));
        tint.setXYZW(count,colorMult*sample(e.colors,t),colorMult*sample(e.colors,t,2),
          colorMult*sample(e.colors,t,3),alphaMult*alpha);
        const frame=e.frames.length?Math.round(sample(e.frames,t))%(e.cols*e.rows):
          Math.floor(random(seed+8)*e.cols*e.rows);
        // Align elongated falling streaks with the vertical axis, instead
        // of drawing a stack of horizontal bars across the blade.
        const streak=(e.flags&4)&&w>h?Math.PI/2:0;
        cell.setXYZ(count,frame%e.cols,e.rows-1-Math.floor(frame/e.cols),
          streak+e.baseSpin+(e.baseJitter||0)*(random(seed+9)*2-1)+
          age*(e.spinSpeed+(e.spinJitter||0)*(random(seed+10)*2-1)));
        if(e.scroll) {
          for(let j=0;j<4;j++)scroll.array[count*4+j]=age*(e.scroll[j]+e.scroll[j+4]*(random(seed+11+j)*2-1));
        }
        count++;
      }
    }
    if(e.scroll)scroll.needsUpdate=true;
    if(cutoff)cutoff.needsUpdate=true;
    geometry.instanceCount=count;
    center.needsUpdate=size.needsUpdate=tint.needsUpdate=cell.needsUpdate=true;
    return count;
  }
  return {mesh,update};
}

function frame(camera,group,aspect,length) {
  // Leave space above the tip for the mist. Use the same projection for all
  // appearances so the camera does not jump when comparing two effects.
  const angle=Math.atan(.73/aspect)-.075;
  group.rotation.set(.22,0,angle,'ZYX');
  const half=Math.max(Math.cos(angle)/(.735*aspect),(Math.sin(angle)+.102*Math.cos(angle))/.64)*length/2;
  camera.aspect=aspect;
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(half/4));
  camera.updateProjectionMatrix();
}

export async function createIllusionViewer({host,data,signal,onError}) {
  const {weapon,illusions}=data;
  const textures=new Map(),layers=new Map();
  const deferred=new Map((data.deferred||[]).map(fx=>[fx.id,fx]));
  const pending=new Map(),cache=new Map();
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
    cache.forEach(maps=>maps.forEach(t=>t.dispose()));
    cache.clear();
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer?.domElement.remove();
  }
  try {
    signal?.throwIfAborted();
    if(!weapon.attachments.length || weapon.attachments.some(a=>!(a.scale>0)))throw Error('缺少武器挂点');
    const loader=new T.TextureLoader();
    async function readTextures(source,target) {
      const loaded=await Promise.allSettled(Object.entries(source).map(async ([id,url])=>{
        if(!url.startsWith('data:image/png;base64,'))throw Error('贴图格式不支持');
        const texture=await loader.loadAsync(url);
        if(disposed||signal?.aborted){texture.dispose();return}
        target.set(Number(id),texture);
      }));
      if(loaded.some(t=>t.status==='rejected'))throw Error('贴图加载失败');
      signal?.throwIfAborted();
    }
    await readTextures(data.textures,textures);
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
    const blade=new T.Mesh(geometry,new T.MeshStandardMaterial({map,roughness:.64,metalness:.12,side:T.DoubleSide}));
    object.add(blade);
    const key=new T.DirectionalLight(0xfff1db,2.6),edge=new T.DirectionalLight(0xa7dfff,2.3);
    key.position.set(-1,3,4);edge.position.set(1,2,-3);
    scene.add(key,edge,new T.HemisphereLight(0xe1eeff,0x9e9ab8,2.1));
    const [base,,,,tip]=weapon.attachments;
    const slope=Math.atan2(tip.position[1]-base.position[1],tip.position[0]-base.position[0]);
    // On Hanzo's 61-vertex mesh, the last vertex before the first blade
    // socket is the front face of the guard. Keep the bounds in model space.
    const elementalKits=new Set([1178,1195,1181,1192,1255]);
    let bladeFade,wind;
    if(weapon.id===2801){
      const first=base.position[0];
      let guard=-Infinity;
      for(let i=0;i<weapon.positions.length;i+=3){
        const x=weapon.positions[i];
        if(x<first&&x>guard)guard=x;
      }
      if(first-guard>0&&first-guard<.1){
        bladeFade=new T.Vector2(guard,first);
        // The broad air vortex needs a softer falloff than the thin coating.
        const second=weapon.attachments[1].position[0];
        wind={fade:new T.Vector2(guard,second),centerOffset:(second-first)/2};
      }
    }
    function free(batch){
      for(const {mesh} of batch){
        object.remove(mesh);
        mesh.traverse(node=>{
          if(node.geometry!==geometry)node.geometry?.dispose();
          node.material?.dispose();
        });
      }
    }
    function attach(fx,maps){
      const batch=[];
      try{
        const elemental=elementalKits.has(fx.kit?.blendId);
        if(fx.kit)batch.push(makeSurface(fx.kit,blade,maps,elemental?bladeFade:null));
        for(const part of fx.parts||[fx]){
          const anchors=part.anchors?.map(slot=>{
            const point=weapon.attachments[slot];
            if(!point||!(part.scale===undefined||part.scale>0&&part.scale<=2))throw Error('挂点无效');
            if(!part.whole)return {...point,scale:point.scale*(part.scale||1),unitScale:part.scale};
            const position=point.position.slice();
            if(part.guardOffset!=null){
              if(slot!==0||!(part.guardOffset<0&&part.guardOffset>-.1))throw Error('护手挂点无效');
              position[0]+=part.guardOffset;
              position[1]+=part.guardOffset*Math.tan(slope);
            }
            return {...point,position,scale:part.scale,unitScale:part.scale,rotation:[0,0,slope],
              orient:new T.Quaternion().setFromEuler(new T.Euler(0,0,slope))};
          })||weapon.attachments;
          const pose=part.bones?makePose(part.bones):null;
          for(const e of part.emitters){
            if(![2,4,7].includes(e.blend)||!(e.lifetime>0&&e.lifetime<=3&&e.rate>0&&e.rate<=150)
              ||!maps.has(e.texture)||e.masks?.some(id=>!maps.has(id)))throw Error('幻象参数不支持');
            batch.push(makeEmitter(e,anchors,maps,pose,fx.kit?.blendId===1178?wind:null));
          }
          batch.push(...makeGeometry(part,anchors,maps,pose));
        }
        if(!batch.length)throw Error('缺少特效层');
        for(const layer of batch){layer.mesh.visible=false;object.add(layer.mesh)}
        layers.set(fx.id,batch);
      }catch(error){free(batch);throw error}
    }
    for(const fx of illusions)attach(fx,textures);
    // Keep the current sword live when a new bundle is offline. Prefetch and
    // user selection share a request, and only the last selection may commit.
    async function loadExtra(row){
      const response=await fetch(asset('illusions/fx-'+row.id+'.json'),{signal});
      if(!response.ok)throw Error('找不到幻象资源');
      const fx=await response.json();
      if(fx.build!==data.build||fx.id!==row.id||fx.name!==row.name||fx.visualId!==row.visualId||
        (fx.kit?.kitId||0)!==row.kitId||(fx.kit&&fx.kit.visualId!==row.visualId)||
        fx.parts.length!==row.models.length||fx.parts.some((p,i)=>p.modelId!==row.models[i]||!p.anchors?.length))
        throw Error('幻象数据不匹配');
      const maps=new Map();
      try{
        await readTextures(fx.textures,maps);
        if(disposed){maps.forEach(t=>t.dispose());return}
        attach(fx,maps);
        cache.set(row.id,maps);
        if(cache.size>12){
          const oldest=[...cache.keys()].find(id=>id!==selected&&id!==row.id&&id!==hover?.id);
          free(layers.get(oldest));
          layers.delete(oldest);
          cache.get(oldest).forEach(t=>t.dispose());
          cache.delete(oldest);
        }
      }catch(error){maps.forEach(t=>t.dispose());throw error}
    }
    function prepare(id){
      if(layers.has(id)){
        if(cache.has(id)){
          const maps=cache.get(id);
          cache.delete(id);
          cache.set(id,maps);
        }
        return;
      }
      if(!deferred.has(id))throw Error('未收录的幻象');
      if(!pending.has(id))pending.set(id,loadExtra(deferred.get(id)).finally(()=>pending.delete(id)));
      return pending.get(id);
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
    const isStatic=id=>layers.get(Number(id))?.every(layer=>layer.static===true)===true;
    function preview(id,target,onPaint) {
      hover=target?{id,target,onPaint,next:0}:null;
      if(isStatic(selected))schedule();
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
      if(!isStatic(selected)||hover)raf=requestAnimationFrame(play);
    }
    function schedule() {
      cancelAnimationFrame(raf);previous=0;
      if(!disposed && effects && !paused && !document.hidden && inView && (!isStatic(selected)||hover))
        raf=requestAnimationFrame(play);
    }
    function setPaused(value) {if(paused!==!!value){paused=!!value;draw();schedule()}}
    function setEffects(value) {if(effects!==!!value){effects=!!value;draw();schedule()}}
    function select(id) {
      if(!layers.has(Number(id))||disposed)return false;
      if(selected!==Number(id)){selected=Number(id);elapsed=previous=0;draw();schedule()}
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
    return {prepare,select,isStatic,setEffects,setPaused,zoom,reset,paintPreview,preview,destroy};
  } catch(error) {destroy();throw error}
}
