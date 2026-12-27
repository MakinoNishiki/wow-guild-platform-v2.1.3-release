// Preview only. The fitted halo and glint masks are procedural. Anchors,
// per-appearance colours, cadence, lifetime, spin and scale come from the
// equipped model, with no web requests for external sprite atlases.
export function addOmega(T,part,updates,emitters){
  if(!emitters?.length)return;
  for(const {p,r,t,scale,halo,c,m} of emitters){
    const count=Math.ceil(r*t),g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('order',new T.InstancedBufferAttribute(Float32Array.from({length:count},(_,i)=>i),1));
    g.instanceCount=count;
    const clock={value:0};
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.FrontSide,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
      uniforms:{clock,scale0:{value:scale},life:{value:t},rate:{value:r},mid:{value:m},
        startColor:{value:new T.Color(c[0])},middleColor:{value:new T.Color(c[1])},endColor:{value:new T.Color(c[2])}},
      vertexShader:`
        attribute float order;
        uniform float clock,scale0,life,rate,mid;
        uniform vec3 startColor,middleColor,endColor;
        varying vec2 coord;
        varying vec4 tint;
        void main(){
          float phase=mod((clock+.037)*rate+order,${count.toFixed(1)})/(life*rate);
          float t=clamp(phase,0.,1.);
          vec3 color=mix(mix(startColor,middleColor,min(1.,t/mid)),endColor,max(0.,(t-mid)/(1.-mid)));
          float seed=fract(order*.61803+.21);
          ${halo?`
          float radius=(.23*t+1.0584*t*t*t)*scale0*(.7+.6*seed);
          float alpha=.197*smoothstep(0.,.1963,t)*(1.-smoothstep(.7963,1.,t));
          float angle=3.14159*t+seed*6.28318;`:`
          float radius=(.007+.0046*smoothstep(0.,.55,t))*scale0;
          float alpha=smoothstep(0.,.0717,t)*(1.-smoothstep(.3725,1.,t));
          float angle=seed*6.28318;`}
          float co=cos(angle),si=sin(angle);
          coord=mat2(co,si,-si,co)*position.xy;
          tint=vec4(color,alpha);
          vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
          center.xy+=length(modelViewMatrix[0].xyz)*radius*position.xy;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader:`
        varying vec2 coord;
        varying vec4 tint;
        void main(){
          float len=length(coord);
          ${halo?`float mask=exp(-4.5*len*len)*(.42+.11*cos(10.*coord.y+4.*coord.x));`:`
          float mask=.53*exp(-5.*len*len)+.66*exp(-35.*min(abs(coord.x),abs(coord.y)));`}
          mask*=1.-smoothstep(.6,1.,len);
          gl_FragColor=tint;
          #include <colorspace_fragment>
          gl_FragColor.rgb*=mask*tint.a;
          gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
        }`
    });
    const cloud=new T.Mesh(g,material);
    cloud.userData.previewParticle=true;
    cloud.position.fromArray(p);
    cloud.frustumCulled=false;
    cloud.renderOrder=1;
    part.add(cloud);
    updates.push(seconds=>{clock.value=seconds});
  }
}

const mace=new Set([1293124,1286926,1293125,1293126]);
const daggers=new Set([1293160,1286918,1293161,1293162,1293173,1286930,1293174,1293175]);
// Only the outer transparent margin of these lightning sheets is empty.
// Leave the geometry, opaque surfaces and every other glow at full scale.
export function glowBounds(id,layer){
  if(layer.blend!==4||layer.shader!==16401)return;
  if(mace.has(+id)&&layer.indices.length===840)return .54;
  if(daggers.has(+id)&&[444,1500].includes(layer.indices.length))return .86;
}

// The mask of the overclocked mace has its own UV scroll. Base UVs select
// a near-white ramp. TEXCOORD_1 selects the coloured energy in the same map.
export function bindOmegaRing(mount,id,restore,updates){
  if(!mace.has(+id))return;
  mount?.traverse(o=>{
    if(!o.isMesh||o.geometry.index?.count!==744||!o.geometry.attributes.uv1||!o.material.map)return;
    const mat=o.material,compile=mat.onBeforeCompile,cache=mat.customProgramCacheKey;
    const time={value:0};
    mat.customProgramCacheKey=()=>cache.call(mat)+'-omega-mask-v1';
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      shader.uniforms.omegaScroll=time;
      shader.vertexShader='#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 vOmega;\n'+shader.vertexShader
        .replace('#include <uv_vertex>','#include <uv_vertex>\nvOmega=uv1;');
      shader.fragmentShader='varying vec2 vOmega; uniform float omegaScroll;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          vec4 maskSample=texture2D(map,fract(vOmega+vec2(0.,omegaScroll)));
          diffuseColor.rgb*=.025+maskSample.rgb*.68;
          diffuseColor.a*=maskSample.a;
        `);
    };
    mat.needsUpdate=true;
    updates.push(t=>{time.value=(t%13.333)*(4/13.333)});
    restore.push(()=>{mat.onBeforeCompile=compile;mat.customProgramCacheKey=cache;mat.needsUpdate=true;});
  });
}
