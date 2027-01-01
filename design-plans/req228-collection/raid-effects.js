// Loaded only by the enhanced dossier. The public storefront has its own module.
import * as T from '/js/vendor/three-r180/three.module.js';
import {makeEffects as accessoryLayers} from './store-effects.js?v=20261227.5';
import {bindLayerShader} from './shader191.js?v=20261227.5';
import {applyFit} from './fit.js?v=20261217.2';
import {addMonkEyes} from './monk-eyes.js?v=20261227.5';
import {addOmega,bindOmegaRing,glowBounds} from './omega.js?v=20261227.5';

// The tip of Terros's blade is carried by the additive layers as well.
const terros=new Set([1183265,1181162,1183263,1183264]);
function enhanceLayer(three,id,part,mesh,layer,updates,bodyId,textures){
  if(layer.shader191)bindLayerShader(three,mesh,layer,textures,updates);
  // BUG-192: rigid emissive overlays can reuse the armour's exact triangles.
  // The GLB bakes in the attachment offset, while this layer applies it at
  // draw time. Rounding can swap their depth order every pose. Bias only
  // this surface pass, keeping depth tests against the rest of the outfit.
  // Shoulder, helm and belt attachments only. Exclude free-standing
  // translucent head details and the two independent weapon overlays.
  if(layer.blend===7 && layer.shader===16 && layer.flags===17 &&
      layer.alpha?.length===1 && layer.alpha[0][1]===1 &&
      [5,6,11,53].includes(part.userData.point)){
    mesh.material.polygonOffset=true;
    mesh.material.polygonOffsetFactor=-.25;
    mesh.material.polygonOffsetUnits=-4;
  }
  addMonkEyes(three,id,part,mesh,layer,updates,bodyId);
  if(terros.has(+id))mesh.userData.energySurface=true;
  mesh.userData.glowBounds=glowBounds(id,layer);
  if(layer.omega)mesh.renderOrder=-1;
  if(layer.omegaParticles)addOmega(three,part,updates,layer.omegaParticles);
}

function weight(track,seconds){
  if(!track?.length) return 1;
  const end=track.at(-1)[0];
  if(!end||track.length===1)return track[0][1];
  const t=seconds*1000%end;
  const i=track.findIndex(k=>k[0]>=t);
  if(i<1)return track[0][1];
  const [a,l]=track[i-1],[b,r]=track[i];
  return T.MathUtils.lerp(l,r,(t-a)/Math.max(1,b-a));
}
function texture(image,linear=false){
  const t=new T.Texture(image);
  t.flipY=false;
  if(!linear)t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.needsUpdate=true;
  return t;
}
// Fit a sphere about the orbit target once when framing the outfit.
// Every orientation sees the same field of view, including after a wheel zoom.
function handFraming(entries,context,raid,parts){
  const points=[];
  function measure(mesh,matrix){
    if(!mesh.isMesh||mesh.userData.previewParticle)return;
    const {index,attributes:{position}}=mesh.geometry;
    const indices=index?new Set(index.array):Array(position.count).keys();
    for(const j of indices)points.push(new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(matrix));
  }
  entries.forEach(({id,point},i)=>{
    if(point==null||!raid[id])return;
    const hand=context.mounts[i];
    hand.updateWorldMatrix(true,true);
    hand.traverseVisible(o=>measure(o,o.matrixWorld));
    // The rig has posed the hand, but the first effect tick is still pending.
    // Use the matching hand matrix for this item's authored blade layers too.
    for(const part of parts)if(part.userData.appearance===id){
      for(const mesh of part.children)if(mesh.userData.energySurface||mesh.material.blending!==T.CustomBlending)
        measure(mesh,hand.matrixWorld);
    }
  });
  if(!points.length)return null;
  return (camera,target)=>{
    let radiusSq=0;
    for(const point of points)radiusSq=Math.max(radiusSq,point.distanceToSquared(target));
    const tan=.92*Math.min(1,camera.aspect)*Math.tan(camera.fov*Math.PI/360);
    return Math.sqrt(radiusSq*(1+1/(tan*tan)));
  };
}

const reflection=[
  'vec3 facing = reflect(-normalize(vViewPosition),normal);',
  'vec3 metal = texture2D(raidEnv,facing.xy*.5+.5).rgb;',
  'float lacquer = texture2D(map,vMapUv).a;',
  'outgoingLight *= mix(vec3(1.),clamp(metal*2.,vec3(.64),vec3(1.6)),.58*lacquer);'
].join('\n');

// These hand trims carry their own dark, RGB intensity mask. The ordinary
// variant has 95% of texels at <=12/255. Decoding it like a sword's colour
// texture leaves almost no visible difference at thumbnail size. Keep the
// original hue and timing, suppress compression noise near black and roll
// off the gain at bright texels. No light is added outside the trim.
const trimEmission=`
  vec3 trim = texture2D(raidTrim,vMapUv).rgb;
  float peak = max(trim.r,max(trim.g,trim.b));
  float gain = 10.0 / (1.0 + 9.0 * peak * raidPulse);
  totalEmissiveRadiance += raidPower * raidPulse * trim * smoothstep(.008,.032,peak) * gain;
`;

// Modify a material only for the current selection. Do not detach a mesh or
// transform it twice. This preserves skin weights, rigid hooks and hand poses.
// Preserve hue and bright texels. Raise low-contrast emissive details only
// within the authored mask. Near-black compression noise stays black.
const softEmission=`
  vec3 glow = texture2D(raidDetail,vMapUv).rgb;
  float level = max(glow.r,max(glow.g,glow.b));
  float boost = 1.0 + 4.0 * (1.0-level) / (1.0 + 7.0*level);
  totalEmissiveRadiance += raidPower*raidPulse*glow*boost*smoothstep(.001,.006,level);
`;
function decorate(material,maps,power,pulse,restore){
  const old=material.onBeforeCompile,oldKey=material.customProgramCacheKey;
  const additions=Object.keys(maps);
  if(!additions.length||!material.map)return false;
  const glue=additions.map(name=>'uniform sampler2D '+name+';').join('\n');
  material.customProgramCacheKey=()=>oldKey.call(material)+'-raid-'+additions.join('.');
  material.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer);
    for(const [key,value] of Object.entries(maps))shader.uniforms[key]={value};
    Object.assign(shader.uniforms,{raidPower:power,raidPulse:pulse});
    shader.fragmentShader=glue+'\nuniform float raidPower,raidPulse;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',['#include <emissivemap_fragment>',
        maps.raidTrim?trimEmission:'',
        maps.raidDetail?softEmission:'',
        maps.raidEmission?'totalEmissiveRadiance += raidPower*raidPulse*texture2D(raidEmission,vMapUv).rgb;':''
      ].join('\n'))
      .replace('#include <opaque_fragment>',(maps.raidEnv?reflection+'\n':'')+'#include <opaque_fragment>');
  };
  material.needsUpdate=true;
  restore.push(()=>{material.onBeforeCompile=old;material.customProgramCacheKey=oldKey;material.needsUpdate=true});
  return true;
}
// BUG-168. A shared atlas can contain emissive texels exclusively outside
// one piece's UVs. At 480×325 and 640×410 on the default 1-0 mannequin
// these 7 items showed no reliable detail even across angles. Recheck the
// exact appearance keys on the next export. Never infer other races from 1-0.
const unconfirmedHuman=new Set([
  1296172,1296173,1296174,1296175, // 虚侵踢靴
  1296164,1296165,1296166,1296167, // 寄生虫践踏靴
  1296080,1296081,1296082,1296083, // 光血护胫
  1296064,1296065,1296066,1296067, // 余烬之子护手
  1304357,1304358,1304359,1304360, // 内克扎莉的御魂长靴
  1304509,1304510,1304511,1304512, // 鳞魔战靴
  1307732,1307733,1307734,1307735  // 觉醒恐牙胸甲
]);
const darkTrims=new Set([1311827,1311828,1311829,1311830,
  1304421,1304422,1304423,1304424,1304429,1304430,1304431,1304432]);
// Resolve exactly the same layers for early I/O and for rendering.
function effectPlan(character,entries,refs){
  const raid=refs.raid;
  const combined={...refs},files=new Set();
  const materials=entries.map(({id})=>{
    const info=raid[id];
    if(!info||character.id==='1-0'&&unconfirmedHuman.has(+id))return [];
    if(info.layers)combined[id]=info.layers;
    const list=(info.materials||(info.material?[info.material]:[]))
      .filter(mat=>!mat.bodies||mat.bodies.includes(character.id));
    for(const mat of list){
      if(mat.emissive)files.add(mat.emissive);
      if(mat.env)files.add(mat.env);
    }
    return list;
  });
  return {combined,files,materials};
}
export function warmEffects(character,entries,refs,load,signal){
  if(!refs?.raid)return;
  const {combined,files}=effectPlan(character,entries,refs);
  // load() is owned by this mannequin. The real render awaits the same
  // promises and can retry a failed read. Never construct a second scene.
  for(const file of files)load('effects/'+file).catch(()=>{});
  for(const {id} of entries){
    const layers=combined[id];
    for(const {key} of layers?.[character.id]||layers?.all||[]){
      load('effects/'+key+'.json').then(data=>{
        if(!signal.aborted)for(const layer of data)for(const img of layer.images)
          load('effects/'+img.file).catch(()=>{});
      }).catch(()=>{});
    }
  }
}
export async function makeEffects(character,entries,refs,load,signal,context){
  const raid=refs?.raid;
  if(!raid||!context)return accessoryLayers(character,entries,refs,load,signal);
  const {combined,files,materials}=effectPlan(character,entries,refs);
  const seen=new Set(),raw=new Map();
  await Promise.all([...files].map(async file=>raw.set(file,await load('effects/'+file))));
  if(signal.aborted)return;
  const base=await accessoryLayers(character,entries,combined,load,signal,enhanceLayer);
  if(!base||signal.aborted){base?.dispose();return}
  let skin,particles;
  const releaseLayers=()=>{particles?.dispose();skin?.dispose();base.dispose()};
  try{
    const args=[character,entries,raid,load,signal,context,base.root];
    if(context.body && context.selection?.some(id=>raid[id]?.skin)){
      const {prepareSkin}=await import('./skin191.js?v=20261227.5');
      if(!signal.aborted)skin=await prepareSkin(...args);
    }
    if(!signal.aborted && entries.some(e=>raid[e.id]?.particles)){
      const {prepareParticles}=await import('./particles191.js?v=20261227.5');
      if(!signal.aborted)particles=await prepareParticles(...args);
    }
    if(signal.aborted){releaseLayers();return}
  }catch(e){releaseLayers();throw e}
  const restore=[],textures=new Map(),power={value:1},tracks=[],ringUpdates=[];
  function get(file,linear){
    if(!textures.has(file))textures.set(file,texture(raw.get(file),linear));
    return textures.get(file);
  }
  let painted=0;
  function paint(o,maps,pulse){
    if(seen.has(o.material)||!decorate(o.material,maps,power,pulse,restore))return;
    seen.add(o.material);
    if(maps.raidTrim||maps.raidEmission||maps.raidDetail)painted++;
  }
  return {
    root:base.root,
    unconfirmed:character.id==='1-0'&&entries.some(({id})=>unconfirmedHuman.has(+id)),
    fitHeld:()=>context.body?handFraming(entries,context,raid,base.root.children):null,
    get count(){return base.count+painted+(skin?.count||0)+(particles?.count||0)},
    bindMaterials(){
      skin?.bind();
      entries.forEach(({id},i)=>bindOmegaRing(context.mounts[i],id,restore,ringUpdates));
      if(context.body){
        const reset=applyFit(context.body,context.sections,character,context.selection);
        if(reset)restore.push(reset);
      }
      entries.forEach(({id},i)=>materials[i].forEach(mat=>{
        const maps={},pulse={value:1};
        if(mat.emissive){
          if(darkTrims.has(+id)) maps.raidTrim=get(mat.emissive,true);
          else if(!Number.isInteger(raid[id].tier))maps.raidDetail=get(mat.emissive,false);
          else maps.raidEmission=get(mat.emissive,false);
        }
        if(mat.env) maps.raidEnv=get(mat.env,true);
        tracks.push({pulse,alpha:mat.alpha});
        // Indices refer to the exported mesh order, excluding group nodes.
        let index=0;
        context.mounts[i].traverse(o=>{
          if(!o.isMesh)return;
          if(!mat.parts||mat.parts.includes(index))paint(o,maps,pulse);
          index++;
        });
      }));
    },
    dispose(){
      for(const fn of restore)fn();
      for(const map of textures.values())map.dispose();
      releaseLayers();
    },
    step(t,motion,enabled){
      power.value=enabled?1:0;
      for(const advance of ringUpdates)advance(enabled?t:0);
      for(const {pulse,alpha} of tracks)pulse.value=weight(alpha,t);
      base.step(t,motion,enabled);
      skin?.step(t,enabled);
      particles?.step(t,motion,enabled);
    }
  };
}
