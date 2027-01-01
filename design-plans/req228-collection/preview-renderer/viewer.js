// On-demand retail preview. A single clock drives the avatar and optional light layers.
import {createMotion,animationData} from './motion.js?v=20270102.1';
import {fetchPreview,paintCustom,switchTexture} from './custom.js?v=20261227.5';
import {makeEffects,warmEffects} from './effects.js?v=20270102.1';
import {bindRibbons,hasRibbons} from './monk-ribbons.js?v=20261227.5';
import {bindCrest} from './head-trims.js?v=20261227.5';
import {bindTrims} from './armor-trims.js?v=20261227.5';
import {bindWeaponDrape} from './weapon-drape.js?v=20261227.5';
import * as T from '/js/vendor/three-r180/three.module.js';
import { GLTFLoader } from '/js/vendor/three-r180/GLTFLoader.js';
import { OrbitControls } from '/js/vendor/three-r180/OrbitControls.js';

const asset = name => name.startsWith('hand/')?'models/'+name.slice(5):'wardrobe/assets/'+name;

function release(root) {
  const textures=new Set();
  root.traverse(o=>{
    if(!o.isMesh) return;
    o.geometry.dispose();
    textures.add(o.userData.original || o.material.map);
    o.material.dispose();
  });
  for(const map of textures) {
    map?.image?.close?.();
    map?.dispose();
  }
}

// A fitted outfit can mix client atlas sections, body geosets, a cape and rigid parts.
function wardrobeAssets(signal,mannequin) {
  const cache=new Map(), loader=new GLTFLoader();
  function load(name,copy='') {
    const key=name+copy;
    if(!cache.has(key)) {
      const task=(async()=>{
        const sharedBody=mannequin&&name==='1-0.glb';
        const response=sharedBody?null:await fetchPreview(asset(name),signal);
        if(response&&!response.ok) throw Error('Missing preview '+name);
        if(name.endsWith('.json')) return response.json();
        if(name.endsWith('.glb')) {
          const bytes=sharedBody?await mannequin(signal):await response.arrayBuffer();
          signal.throwIfAborted();
          const {scene,parser}=await loader.parseAsync(bytes,'');
          scene.traverse(o=>{
            if(!o.isMesh) return;
            o.userData.index=parser.associations.get(o.material)?.materials;
            o.userData.original=o.material.map;
          });
          return scene;
        }
        return createImageBitmap(await response.blob());
      })();
      cache.set(key,task);
      task.catch(()=>cache.delete(key));
    }
    return cache.get(key);
  }
  signal.addEventListener('abort',()=>{
    for(const task of cache.values()) task.then(v=>v.isObject3D?release(v):v.close?.(),()=>{});
    cache.clear();
  },{once:true});
  load.trimPortrait=layers=>{
    const keep=new Set(layers.map(t=>'custom/t-'+t.fileId+'.webp'));
    for(const [file,job] of cache) {
      if(!file.startsWith('custom/t-')||keep.has(file)) continue;
      cache.delete(file);
      job.then(bitmap=>bitmap.close(),()=>{});
    }
  };
  // Each hand has its own scene transform. Retain only equipped instances
  // while browsing the archive, not every mesh the player tried this session.
  load.trimHands=hands=>{
    const keep=new Set(hands.map(({id,slot})=>'hand/'+id+'.glb'+slot));
    for(const [key,task] of cache) {
      if(!key.startsWith('hand/')||keep.has(key)) continue;
      cache.delete(key);
      task.then(release,()=>{});
    }
  };
  return load;
}

function surface(image) {
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.flipY=false;
  map.needsUpdate=true;
  return map;
}

export function createFittingView(host,signal,onLost,state,crop=null) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.01,90);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','试穿效果。拖动或按方向键旋转，加减键缩放，Home 复位');
  host.append(canvas);
  const key=new T.DirectionalLight(0xffe6ce,1.85);
  key.position.set(4,5,3);
  const rim=new T.DirectionalLight(0xc4dfff,2.2);
  rim.position.set(-3,3,-4);
  const group=new T.Group();
  const sky=new T.HemisphereLight(0xfff7ed,0xc9d8fa,1.85);
  scene.add(group,key,rim,sky);
  const palettes={
    dusk:[0xffe6ce,0xc4dfff,0xfff7ed,0xc9d8fa,1.85],
    sun:[0xffdfab,0xffbd77,0xfff6da,0xd0a194,2.16],
    night:[0xbcbcff,0x83dfff,0xb9cfff,0xb39acd,1.42]
  };
  function light() {
    const [k,r,s,g,power]=palettes[state.light]||palettes.dusk;
    key.color.setHex(k);rim.color.setHex(r);sky.color.setHex(s);sky.groundColor.setHex(g);
    sky.intensity=power;
    host.parentNode.dataset.light=state.light;
    render();
  }
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;
  orbit.minPolarAngle=.62;
  orbit.maxPolarAngle=Math.PI-.62;
  let fitHeld=null,activeMesh;
  const render=()=>{
    if(signal.aborted)return;
    renderer.render(scene,camera);
  };
  orbit.addEventListener('change',render);
  let height=2, width=1, bottom=0, portrait=false, revision=0, active, wardrobe, load, bodyMap, capeMap;
  const trims=[];
  function clearTrims(){
    for(const trim of trims)trim.dispose();
    trims.length=0;
  }
  function bindOutfit(body,bodyId){
    if(!rig||!extras.some(x=>hasRibbons(x.id)||x.root.userData.wbTies))return;
    rig.apply(0,'stand',extras,upright);
    const ribbons=bindRibbons(T,extras,fx,rig,body);
    if(ribbons)trims.push(ribbons);
    for(const item of extras){
      const {id,root,point}=item;
      if(!root.userData.wbTies)continue;
      const trim=point!=null?bindWeaponDrape(T,id,root,fx?.root,point):
        bindCrest(T,item,fx?.root,rig,bodyId)||bindTrims(T,id,root,fx?.root);
      if(trim)trims.push({update:()=>trim.update(root.matrix),dispose:()=>trim.dispose()});
    }
  }
  let rigTask,rig,fx,extras=[],request=0,last=0,loading=true,upright=false,actions=[];
  const scrub=host.closest('dialog')?.querySelector('.wr-time input');
  function stop() { cancelAnimationFrame(request);last=0;request=0 }
  function tick(now) {
    if(signal.aborted||loading||document.hidden) {stop();return}
    if(!now) {stop();now=performance.now()}
    const playing=!state.editing&&state.play&&rig;
    if(playing&&last) state.time+=Math.min(.1,(now-last)/1000);
    const act=actions.find(a=>a.id===state.action);
    if(act?.duration>0) state.time%=act.duration;
    if(playing&&scrub&&scrub.offsetParent) scrub.value=state.time;
    rig?.apply(state.editing?0:state.time,state.editing?'stand':state.action,extras,upright);
    for(const trim of trims)trim.update();
    fx?.step(state.time,rig,state.fx);
    canvas.dataset.pose=state.action;
    canvas.dataset.fx=String(state.fx&&!!fx?.count);
    render();
    if(playing) {last=now;request=requestAnimationFrame(tick)}
    else stop();
  }
  document.addEventListener('visibilitychange',()=>tick(),{signal});
  function recycle() {
    stop();fitHeld=null;clearTrims();fx?.dispose();fx=null;rig?.dispose();rig=null;rigTask=null;
    extras=[];group.clear();wardrobe?.abort();
  }
  function snapshot() {
    render();
    const image=document.createElement('canvas');
    image.width=canvas.width;image.height=canvas.height;
    const ctx=image.getContext('2d'),center=image.width/2,h=image.height/2;
    const bg=ctx.createRadialGradient(center,h,0,center,h,Math.max(center,h)*1.35);
    bg.addColorStop(0,({dusk:'#435872',sun:'#765637',night:'#373469'})[state.light]);
    bg.addColorStop(1,'#101822');
    ctx.fillStyle=bg;ctx.fillRect(0,0,image.width,image.height);
    ctx.drawImage(canvas,0,0);
    const a=document.createElement('a');
    a.href=image.toDataURL('image/png');a.download='魔兽管家-试衣间.png';a.click();
  }
  const frame=(angle=orbit.getAzimuthalAngle())=>{
    const reach=extras.some(e=>e.point!=null);
    const span=['wave','cheer','dance'].includes(state.action)?(reach?1.8:1.49):(reach?1.35:1.19);
    const extent=portrait ? height*.47 : Math.max(height*span,width*1.12/camera.aspect);
    const distance=extent/(2*Math.tan(Math.PI/12));
    orbit.minDistance=height*.6; orbit.maxDistance=height*6;
    orbit.target.set(0,bottom+height*(portrait?.835:span>1.4?.56:.5),0);
    // A gallery may frame a particular part of the outfit on the same rig.
    // Leave the full-size wardrobe and its portrait controls unchanged.
    if(crop&&!portrait){
      orbit.target.y=bottom+height*crop.center;
      orbit.minDistance=height*.27;
    }
    // Head position changes independently of the bind pose, especially on a hunched character.
    const head=portrait&&rig?.attachment(11);
    if(head)orbit.target.setFromMatrixPosition(head);
    let radius=crop&&!portrait?height*crop.height/(2*Math.tan(Math.PI/12)):distance;
    if(fitHeld&&!portrait){
      radius=Math.max(radius,fitHeld(camera,orbit.target));
      orbit.maxDistance=Math.max(orbit.maxDistance,radius*1.25);
    }
    camera.position.copy(orbit.target).add(new T.Vector3(Math.sin(angle),.025,Math.cos(angle)).multiplyScalar(radius));
    orbit.update();render();
  };
  function view(mode) {
    const theta=orbit.getAzimuthalAngle();
    switch(mode) {
      case 'front': return frame(Math.PI/2);
      case 'back': return frame(-Math.PI/2);
      case 'posture': portrait=false;return frame(.42);
      case 'closeup': portrait=!portrait;return frame(theta);
      case 'reset': portrait=false;return frame(crop?.angle??(Math.PI/2-.24));
    }
    const p=new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
    if(mode==='left'||mode==='right') p.theta+=mode==='left'?.24:-.24;
    else if(mode==='up'||mode==='down') p.phi+=mode==='up'?.15:-.15;
    else p.radius*=mode==='in'?.82:1.22;
    camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(p));
    orbit.update();
  }
  const resize=()=>{
    if(!host.clientWidth||!host.clientHeight||signal.aborted) return;
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    camera.aspect=host.clientWidth/host.clientHeight;
    camera.updateProjectionMatrix();
    frame(active?orbit.getAzimuthalAngle():Math.PI/2-.24);
  };
  const observer=new ResizeObserver(resize);
  observer.observe(host);resize();
  canvas.addEventListener('keydown',event=>{
    const op={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out',Home:'reset'}[event.key];
    if(op){event.preventDefault();view(op)}
  },{signal});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();onLost()},{signal});
  signal.addEventListener('abort',()=>{
    recycle(); observer.disconnect(); orbit.dispose();
    bodyMap?.dispose();capeMap?.dispose();scene.clear();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  },{once:true});

  async function dress(character,selection,custom,hands,refs) {
    stop();loading=true;
    const token=++revision;
    const mesh=custom?.mesh||character.mesh;
    if(active!==character||activeMesh!==mesh) {
      recycle();
      wardrobe=new AbortController();
      load=wardrobeAssets(wardrobe.signal,state.mannequin);
      active=character;activeMesh=mesh;
    }
    const outfit=selection.map(id=>character.equipment[id]).filter(Boolean);
    const layers=outfit.flatMap(x=>x.layers);
    const cloak=outfit.find(x=>x.cape)?.cape;
    const mounted=selection.filter(id=>character.equipment[id]?.mesh);
    const info=mounted.map(id=>({id,slot:character.equipment[id].slot})).concat(hands);
    const sections=custom?.sections||character.sections;
    const current=wardrobe.signal;
    // Start the rig with its model. If the player changes body, recycle()
    // cancels both transfers, including an unconsumed preparation.
    const motion=rigTask?null:animationData(character.id,current,state.quick,state.previewMotion);
    motion?.catch(()=>{});
    if(state.mannequin)warmEffects(character,info,refs,load,current);
    const [body,mounts,images,cape,maps]=await Promise.all([
      load(mesh),Promise.all(info.map(({id,point,slot})=>point!=null?load('hand/'+id+'.glb',slot):load(character.equipment[id].mesh))),
      Promise.all(layers.map(x=>load(x.file))),cloak?load(cloak):null,
      custom?paintCustom(custom,load):{}
    ]);
    if(token!==revision||signal.aborted) return;
    if(!rigTask) rigTask=createMotion(character,body,current,motion).catch(e=>{
      if(!current.aborted) console.warn('动作载入失败',e);
      return null;
    });
    const [nextRig,nextFX]=await Promise.all([rigTask,
      makeEffects(character,info,refs,load,current,{body,mounts,selection,sections}).catch(e=>{
        if(!current.aborted) console.warn('特效载入失败',e);
        return null;
      })]);
    if(token!==revision||signal.aborted) {nextFX?.dispose();return}
    clearTrims();fx?.dispose();fx=nextFX;rig=nextRig;
    upright=!!custom?.upright;
    if((!rig&&(state.quick||hands.length))||(upright&&!rig?.hasUpright)) throw Error('缺少角色动作数据');
    actions=rig?.getActions(upright)??[];
    if(rig&&!actions.some(a=>a.id===state.action)) state.action='stand';
    extras=mounts.map((root,i)=>({...info[i],root}));
    const overrides=new Map(), hide=new Set(outfit.flatMap(x=>x.hide||[]));
    for(const item of outfit) for(const geo of item.shapes) {
      if(!sections.some(section=>section.geo===geo)) throw Error('角色与服装预览版本不匹配');
      overrides.set(Math.floor(geo/100),geo);
    }
    const meshes=[];
    body.traverse(o=>{if(o.isMesh) meshes.push(o)});
    const source=maps[1]||meshes.find(o=>{
      const s=sections[o.userData.index];
      return s.geo===(character.bodyGeo??0)&&s.type===1;
    }).userData.original.image;
    const atlas=document.createElement('canvas');
    atlas.width=source.width;atlas.height=source.height;
    const ctx=atlas.getContext('2d');
    ctx.drawImage(source,0,0);
    layers.forEach(({rect:[x,y,w,h]},i)=>ctx.drawImage(images[i],x*atlas.width,y*atlas.height,w*atlas.width,h*atlas.height));
    bodyMap?.dispose();capeMap?.dispose();
    bodyMap=surface(atlas); capeMap=cape?surface(cape):null;
    for(const o of meshes) {
      const {type,geo,base}=sections[o.userData.index];
      const family=Math.floor(geo/100);
      const earCap=geo===701&&hide.has(7)&&sections.some(s=>s.base&&s.geo>701&&s.geo<800);
      o.visible=geo===0||earCap||(!hide.has(family)&&(overrides.has(family)?overrides.get(family)===geo:base));
      if(type===1) o.material.map=bodyMap;
      else if(type!==2&&custom) switchTexture(o,maps[type]);
      if(type===2) {
        o.visible=o.visible&&!!capeMap;
        o.material.map=capeMap||o.userData.original;
      }
    }
    fx?.bindMaterials?.();
    group.clear();group.add(body,...mounts);
    if(fx)group.add(fx.root);
    bindOutfit(body,character.id);
    rig?.apply(state.editing?0:state.time,state.editing?'stand':state.action,extras,upright);
    for(const trim of trims)trim.update();
    const wasFitted=!!fitHeld;
    fitHeld=fx?.fitHeld?.()||null;
    // Use only referenced, visible vertices. Body variants share a single position buffer.
    const bounds=new T.Box3(), point=new T.Vector3();
    body.traverseVisible(o=>{
      if(!o.isMesh) return;
      const {index,attributes}=o.geometry;
      for(const i of index.array) bounds.expandByPoint(point.fromBufferAttribute(attributes.position,i));
    });
    if(bounds.isEmpty()) throw Error('Empty preview');
    const baseHeight=bounds.max.y-bounds.min.y;
    for(const m of mounts) bounds.expandByObject(m);
    const h=Math.max(baseHeight,Math.min(bounds.max.y-bounds.min.y,baseHeight*1.35));
    const w=Math.min(2*Math.max(-bounds.min.z,bounds.max.z),baseHeight*1.45);
    const refit=Math.abs(height-h)>.035||Math.abs(width-w)>.08||canvas.dataset.character!==character.id;
    bottom=bounds.min.y; height=h; width=w;
    if(refit||state.editing||fitHeld||wasFitted) frame();else render();
    canvas.dataset.character=character.id;
    canvas.dataset.upright=String(upright);
    canvas.dataset.equipment=selection.concat(hands.map(h=>h.id)).join(',');
    canvas.dataset.handPoints=hands.map(h=>h.point).join(',');
    canvas.dataset.custom=JSON.stringify(custom?.choices||{});
    load.trimHands(hands);
    load.trimPortrait(custom?.layers||[]);
    loading=false;light();tick();
    return {actions,fx:fx?.count??0,fxError:!fx,unconfirmed:fx?.unconfirmed};
  }
  return {dress,view,light,snapshot,reframe:()=>frame(),update:()=>tick()};
}
