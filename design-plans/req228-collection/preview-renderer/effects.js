// Layered accessory effects. Keep the original geometry, UV keys and alpha track.
// Add a light mist to the winter shoulder stones as a preview of their sparkle.
import * as T from '/js/vendor/three-r180/three.module.js';

function sample(track,t,j,defaultValue) {
  if(!track?.length) return defaultValue;
  const end=track.at(-1)[0];
  if(!end) return track[0][j];
  const ms=(t*1000)%end;
  let i=1;
  while(i<track.length-1&&track[i][0]<ms) i++;
  const left=track[i-1],right=track[i];
  return T.MathUtils.lerp(left[j],right[j],(ms-left[0])/(right[0]-left[0]||1));
}

function motes(mesh,parts,updates) {
  mesh.geometry.computeBoundingBox();
  const box=mesh.geometry.boundingBox;
  const center=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
  const cloud=new T.BufferGeometry();
  const N=10, pos=new T.BufferAttribute(new Float32Array(N*3),3);
  cloud.setAttribute('position',pos);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(14./max(.1,-p.z),2.,10.);}',
    fragmentShader:'void main(){float k=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.57,.94,1.,k*.8);}'});
  const stars=new T.Points(cloud,material);
  stars.frustumCulled=false;
  parts.add(stars);
  updates.push(t=>{
    for(let i=0;i<N;i++) {
      const phase=(t*.54+i*.618)%1;
      pos.setXYZ(i,center.x+Math.max(.025,size.x*.42)*Math.sin(3*phase+i*2.4),
        center.y+phase*.18,center.z+Math.max(.02,size.z*.48)*Math.cos(i*4.3+phase));
    }
    pos.needsUpdate=true;
  });
}

export function layeredMesh(layer,textures,updates) {
  const g=new T.BufferGeometry();
  const interleaved=new T.InterleavedBuffer(new Float32Array(layer.vertices),5);
  g.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(interleaved,2,3));
  if(layer.uv2) g.setAttribute('flowUV',new T.Float32BufferAttribute(layer.uv2,2));
  g.setIndex(layer.indices);
  const uniforms={tint:{value:new T.Vector3(...(layer.tint||[1,1,1]))},atlas:{value:textures[0]},flow:{value:textures[1]||textures[0]},
    strength:{value:1},offset1:{value:new T.Vector2()},offset2:{value:new T.Vector2()}};
  const additive=layer.blend>2;
  // Manaforge uses the same coloured ramp at two UVs. Multiplying colour
  // AND opacity twice crushes the middle of the blade to near-black.
  const omega=layer.uv2&&layer.blend===4&&[16401,32789].includes(layer.shader)&&
    layer.images[0].file===layer.images[1]?.file&&/^t-63779(?:2[135678]|3[01])\.webp$/.test(layer.images[0].file);
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    // The canvas floats over a CSS backdrop. Black texels of an additive
    // pass must contribute neither RGB nor coverage to the page compositor.
    blending:additive?T.CustomBlending:T.NormalBlending,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    vertexShader:(layer.uv2?'attribute vec2 flowUV;':'')+'varying vec2 v,v2;void main(){v=uv;v2='+(layer.uv2?'flowUV':'uv')+';gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 v,v2;
      uniform sampler2D atlas,flow;
      uniform vec2 offset1,offset2;
      uniform float strength;
      uniform vec3 tint;
      void main(){
        vec4 color=texture2D(atlas,v+offset1);
        vec4 glint=texture2D(flow,v2+offset2);
        float opacity=color.a*strength;
        ${omega?'opacity*=.24+.56*glint.a; color.rgb*=.52+1.25*glint.rgb;':
          textures.length>1?(layer.uv2?'opacity*=glint.a; color.rgb*=glint.rgb;':'opacity*=.38+.62*glint.a; color.rgb*=.6+glint.rgb;'):''}
        gl_FragColor=vec4(color.rgb*tint,opacity);
        #include <colorspace_fragment>
        ${additive?`gl_FragColor.rgb*=opacity;
          gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));`:''}
      }`});
  updates.push(t=>{
    const [a,b]=layer.images;
    uniforms.offset1.value.set(sample(a.move,t,1,0),sample(a.move,t,2,0));
    uniforms.offset2.value.set(sample(b?.move,t,1,0),sample(b?.move,t,2,0));
    uniforms.strength.value=sample(layer.alpha,t,1,1)*(layer.uv2?1:additive?.8:1);
  });
  const mesh=new T.Mesh(g,material);
  mesh.userData.energySurface=!!omega;
  return mesh;
}

export async function makeEffects(character,entries,refs,load,signal,enhance) {
  const updates=[],anchors=[],maps=new Map(),root=new T.Group();
  function dispose(){
    root.removeFromParent();
    root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    for(const map of maps.values()) map.dispose();
    maps.clear();
  }
  // Fetch before allocating any GPU resources so aborting a switch is harmless.
  const bundles=await Promise.all(entries.flatMap(({id,point})=>{
    const info=refs?.[id];
    return (info?.[character.id]||info?.all||[]).map(async r=>{
      const layers=await load('effects/'+r.key+'.json');
      const images=new Map();
      await Promise.all(layers.flatMap(l=>l.images.map(async img=>{
        images.set(img.file,await load('effects/'+img.file));
      })));
      return {id,layers,images,point:r.point||point};
    });
  }));
  if(signal.aborted) return;
  try {
    for(const {id,layers,images,point} of bundles) {
      const part=new T.Group();
      part.userData.appearance=id;
      part.userData.point=point;
      part.matrixAutoUpdate=false;
      anchors.push({point,part});root.add(part);
      for(const [i,layer] of layers.entries()) {
        const textures=layer.images.map(({file})=>{
          if(!maps.has(file)) {
            const t=new T.Texture(images.get(file));
            t.flipY=false;t.colorSpace=T.SRGBColorSpace;
            t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;
            maps.set(file,t);
          }
          return maps.get(file);
        });
        const mesh=layeredMesh(layer,textures,updates);
        mesh.userData.layer=i;
        part.add(mesh);
        enhance?.(T,id,part,mesh,layer,updates,character.id,textures);
        if(!i&&(id===249738||id===249728)) motes(mesh,part,updates);
      }
    }
  } catch(e){dispose();throw e}
  return {root,dispose,count:anchors.length,step(seconds,motion,enabled) {
    root.visible=enabled;
    if(!enabled) return;
    for(const {part,point} of anchors) {
      const matrix=motion?.attachment(point);
      part.visible=!!matrix;
      if(matrix) {part.matrix.copy(matrix);part.matrixWorldNeedsUpdate=true}
    }
    for(const fn of updates) fn(seconds);
  }};
}
