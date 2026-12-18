// Loaded only by the enhanced dossier. The public storefront has its own module.
import * as T from '/js/vendor/three-r180/three.module.js';
import {makeEffects as accessoryLayers} from './store-effects.js?v=20261217.2';
import {applyFit} from './fit.js?v=20261217.2';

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
function handFraming(entries,context,raid){
  const points=[];
  entries.forEach(({id,point},i)=>{
    if(point==null||!raid[id])return;
    const hand=context.mounts[i];
    hand.updateWorldMatrix(true,true);
    hand.traverseVisible(o=>{
      if(!o.isMesh)return;
      const pos=o.geometry.attributes.position;
      for(let j=0;j<pos.count;j++)points.push(new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld));
    });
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
function decorate(material,maps,power,pulse,restore){
  const old=material.onBeforeCompile,oldKey=material.customProgramCacheKey;
  const additions=Object.keys(maps);
  if(!additions.length||!material.map)return;
  const glue=additions.map(name=>'uniform sampler2D '+name+';').join('\n');
  material.customProgramCacheKey=()=>oldKey.call(material)+'-raid-'+additions.join('.');
  material.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer);
    for(const [key,value] of Object.entries(maps))shader.uniforms[key]={value};
    Object.assign(shader.uniforms,{raidPower:power,raidPulse:pulse});
    shader.fragmentShader=glue+'\nuniform float raidPower,raidPulse;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',['#include <emissivemap_fragment>',
        maps.raidTrim?trimEmission:'',
        maps.raidEmission?'totalEmissiveRadiance += raidPower*raidPulse*texture2D(raidEmission,vMapUv).rgb;':''
      ].join('\n'))
      .replace('#include <opaque_fragment>',(maps.raidEnv?reflection+'\n':'')+'#include <opaque_fragment>');
  };
  material.needsUpdate=true;
  restore.push(()=>{material.onBeforeCompile=old;material.customProgramCacheKey=oldKey;material.needsUpdate=true});
}
export async function makeEffects(character,entries,refs,load,signal,context){
  const raid=refs?.raid;
  if(!raid||!context)return accessoryLayers(character,entries,refs,load,signal);
  const combined={...refs},files=new Set(),seen=new Set();
  for(const {id} of entries){
    const info=raid[id];
    if(!info)continue;
    if(info.layers)combined[id]=info.layers;
    if(info.material?.emissive)files.add(info.material.emissive);
    if(info.material?.env)files.add(info.material.env);
  }
  const raw=new Map();
  await Promise.all([...files].map(async file=>raw.set(file,await load('effects/'+file))));
  if(signal.aborted)return;
  const base=await accessoryLayers(character,entries,combined,load,signal);
  if(!base||signal.aborted){base?.dispose();return}
  const restore=[],textures=new Map(),power={value:1},tracks=[];
  function get(file,linear){
    if(!textures.has(file))textures.set(file,texture(raw.get(file),linear));
    return textures.get(file);
  }
  function paint(o,maps,pulse={value:1}){
    if(!o.isMesh||seen.has(o.material))return;
    seen.add(o.material);decorate(o.material,maps,power,pulse,restore);
  }
  return {
    root:base.root,
    fitHeld:()=>context.body?handFraming(entries,context,raid):null,
    count:base.count+entries.filter(e=>!!raid[e.id]?.material?.emissive).length,
    bindMaterials(){
      if(context.body){
        const reset=applyFit(context.body,context.sections,character,context.selection);
        if(reset)restore.push(reset);
      }
      entries.forEach(({id},i)=>{
        const mat=raid[id]?.material;
        if(!mat)return;
        const maps={},pulse={value:1};
        if(mat.emissive){
          if(raid[id].slot==='手部') maps.raidTrim=get(mat.emissive,true);
          else maps.raidEmission=get(mat.emissive,false);
        }
        if(mat.env) maps.raidEnv=get(mat.env,true);
        tracks.push({pulse,alpha:mat.alpha});
        context.mounts[i].traverse(o=>paint(o,maps,pulse));
      });
    },
    dispose(){
      for(const fn of restore)fn();
      for(const map of textures.values())map.dispose();
      base.dispose();
    },
    step(t,motion,enabled){
      power.value=enabled?1:0;
      for(const {pulse,alpha} of tracks)pulse.value=weight(alpha,t);
      base.step(t,motion,enabled);
    }
  };
}
