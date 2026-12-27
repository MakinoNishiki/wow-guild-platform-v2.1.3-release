// Type-1 armour layers are already in character space. They must use the
// fitted character skeleton, never a fixed shoulder/waist attachment.
import * as T from '/js/vendor/three-r180/three.module.js';
import {layeredMesh} from './store-effects.js?v=20261227.5';

// M2 texture rotations are quaternions about the UV centre. Interpolate the
// signed half angle, so a full turn does not collapse to an identity matrix.
function spin(track,updates){
  const matrix=new T.Matrix2();
  const end=track.at(-1)[0];
  updates.push(t=>{
    const ms=end?t*1000%end:0;
    let i=1;
    while(i<track.length-1&&track[i][0]<ms)i++;
    const [a,z,w]=track[i-1],[b,u,v]=track[i];
    const fraction=T.MathUtils.clamp((ms-a)/Math.max(1,b-a),0,1);
    const angle=2*(Math.atan2(z,w)+fraction*Math.atan2(u*w-v*z,v*w+u*z));
    const c=Math.cos(angle),s=Math.sin(angle);
    matrix.set(c,-s,s,c);
  });
  return {value:matrix};
}

function build(layer,textures,updates){
  const {geometry:g,material:m}=layeredMesh(layer,textures,updates);
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(layer.bones,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(layer.weights,4));
  const env=layer.shader===144,edge=layer.shader===32789||layer.shader===32801;
  if(env||edge)g.setAttribute('normal',new T.Float32BufferAttribute(layer.normals,3));
  const first=layer.images[0].spin,second=layer.images[1]?.spin;
  if(first)m.uniforms.turn1=spin(first,updates);
  if(second)m.uniforms.turn2=spin(second,updates);
  m.vertexShader=`
    #include <skinning_pars_vertex>
    ${layer.uv2?'attribute vec2 flowUV;':''}
    ${first?'uniform mat2 turn1;':''}
    ${second?'uniform mat2 turn2;':''}
    varying vec2 v,v2;
    varying float facing;
    void main(){
      #include <begin_vertex>
      #include <skinbase_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      v=uv;
      v2=${layer.uv2?'flowUV':'uv'};
      facing=1.;
      ${env||edge?`
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        vec3 N=normalize(normalMatrix*objectNormal);
        vec3 V=normalize(-mvPosition.xyz);
        ${env?'v=reflect(-V,N).xy*.5+.5;':'facing=abs(dot(V,N));'}`:''}
      ${first?'v=turn1*(v-.5)+.5;':''}
      ${second?'v2=turn2*(v2-.5)+.5;':''}
    }`;
  // Keep the same colour space, compositing and timeline as the mounted
  // layers, with the second colour map doubled for Mod_Mod2x passes.
  const doubled=[20,16404,32801].includes(layer.shader);
  if(edge||doubled)m.fragmentShader='varying float facing;\n'+m.fragmentShader
    .replace('vec4(color.rgb*tint,opacity)', 'vec4(color.rgb*tint*'+(doubled?'2.':'1.')+',opacity*facing)');
  m.side=layer.flags&4?T.DoubleSide:T.FrontSide;
  const mesh=new T.SkinnedMesh(g,m);
  mesh.normalizeSkinWeights();
  mesh.frustumCulled=false;
  mesh.bindMode=T.DetachedBindMode;
  return mesh;
}

export async function prepareSkin(character,entries,raid,load,signal,context,root){
  const selected=context.selection||entries.map(e=>e.id);
  // Long robes own group 13. Their matching trousers can refer to the same
  // pass, or to another colour of it. Do not double the glow of the skirt.
  const skirt=g=>g>=1300&&g<1400;
  const robe=selected.some(id=>{
    const ref=raid[id];
    return ref?.slot==='胸部'&&ref.skin?.b[character.id]&&ref.skin.g.some(skirt);
  });
  const layers=(await Promise.all(selected.map(async id=>{
    const ref=raid[id]?.skin,key=ref?.b[character.id];
    if(!key)return [];
    const geos=robe&&raid[id].slot==='腿部'?ref.g.filter(g=>!skirt(g)):ref.g;
    if(!geos.length)return [];
    const draws=await load('effects/'+key+'.json');
    return draws.filter(d=>geos.includes(d.geo)).map(d=>({
      ...d,images:d.images.map(img=>{
        const file=img.direct||ref.t[img.kind];
        if(!file)throw Error('装备随动层缺少贴图 '+id);
        return {...img,file:'t-'+file+'.webp'};
      })
    }));
  }))).flat();
  if(!layers.length||signal.aborted)return;
  const files=new Set(layers.flatMap(d=>d.images.map(img=>img.file)));
  const images=await Promise.all([...files].map(async file=>[file,await load('effects/'+file)]));
  if(signal.aborted)return;
  const group=new T.Group(),maps=new Map(),updates=[];
  function dispose(){
    group.removeFromParent();
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
    for(const map of maps.values())map.dispose();
  }
  try{
    for(const [file,image] of images){
      const map=new T.Texture(image);
      map.flipY=false;map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;map.needsUpdate=true;
      maps.set(file,map);
    }
    for(const layer of layers)group.add(build(layer,layer.images.map(img=>maps.get(img.file)),updates));
  }catch(e){dispose();throw e}
  return {
    get count(){return group.parent?group.children.length:0},
    bind(){
      // The body and overlays load in parallel. At bindMaterials() time the
      // rig has finished and its bones will update once for the whole outfit.
      let skeleton;
      context.body.traverse(o=>{if(o.isSkinnedMesh)skeleton=o.skeleton});
      if(!skeleton)return;
      for(const mesh of group.children)mesh.bind(skeleton,new T.Matrix4());
      root.add(group);
    },
    step(t,enabled){
      group.visible=enabled;
      if(enabled)for(const update of updates)update(t);
    },
    dispose
  };
}
