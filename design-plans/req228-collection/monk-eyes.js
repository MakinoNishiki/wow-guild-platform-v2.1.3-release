// 悟拳凝视 (DF S1 and S4). Local enhancement of the authored paired visor
// mask, not a client emitter. Use the existing head anchor, texture and clock.
const visors=new Set([1182639,1182640,1182641,1182642,1198980,1198981,1198982,1198983]);

// The same bright texel occurs twice on this mirrored mask. Vertex order
// changes between bodies. Recover the two points in each mesh's local space.
function eyeCenters(T,geometry){
  const {position,uv}=geometry.attributes,hits=[];
  const target=new T.Vector3(154.5/512,191.5/512,0);
  const weights=new T.Vector3();
  const texel=i=>new T.Vector3(uv.getX(i),uv.getY(i),0);
  const vertex=i=>new T.Vector3().fromBufferAttribute(position,i);
  const index=geometry.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(!T.Triangle.getBarycoord(target,texel(a),texel(b),texel(c),weights)||
       Math.min(weights.x,weights.y,weights.z)<0)continue;
    hits.push(vertex(a).multiplyScalar(weights.x).addScaledVector(vertex(b),weights.y).addScaledVector(vertex(c),weights.z));
  }
  return hits;
}

export function addMonkEyes(T,id,part,mesh,layer,updates,bodyId){
  if(!visors.has(+id)||layer.shader!==20||layer.blend!==4||mesh.geometry.attributes.position.count!==18)return;
  const eyes=eyeCenters(T,mesh.geometry);
  if(eyes.length!==2||eyes[0].z*eyes[1].z>=0)return;
  const span=eyes[0].distanceTo(eyes[1]);
  // The forward-leaning heads otherwise bury the glow beneath the brow.
  // Keep the visor depth-tested even on these models. Offset the local
  // mask and its paired glints together, never the helmet or the body.
  if(/^(6|28|22)-[01]$/.test(bodyId)){
    const wolf=bodyId.startsWith('22-');
    mesh.position.set(.17*span,-(wolf ? .205 : .27)*span,0);
    mesh.scale.z=wolf?1.2:1.16;
    for(const center of eyes)center.multiply(mesh.scale).add(mesh.position);
  }
  const material=mesh.material;
  // Both samplers refer to the same non-moving colour/alpha. Squaring them
  // in the general flow shader darkens the lids and almost erases the rim.
  material.fragmentShader=`
    varying vec2 v;
    uniform sampler2D atlas;
    uniform float strength;
    void main(){
      vec4 c=texture2D(atlas,v);
      gl_FragColor=vec4(c.rgb,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb*=strength*smoothstep(.015,.65,c.a);
      gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
    }`;
  material.forceSinglePass=true;
  // One pass for both tiny halos and glints. They remain depth-tested and
  // take the colour directly from the selected difficulty's head texture.
  const positions=[],uv=[],seeds=[],triangles=[];
  for(const center of eyes)for(let s=0;s<4;s++){
    const k=positions.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      positions.push(center.x,center.y,center.z);
      uv.push(x,y);seeds.push(s);
    }
    triangles.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  geo.setIndex(triangles);
  const time={value:0};
  const glow=new T.ShaderMaterial({
    uniforms:{atlas:material.uniforms.atlas,strength:material.uniforms.strength,time,span:{value:span}},
    transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute float seed;
      uniform float time,span;
      varying vec2 coord;
      varying float brightness;
      void main(){
        float side=sign(position.z);
        vec3 p=position;
        mat3 axes=mat3(modelViewMatrix);
        float face=normalize(axes*vec3(1.,.06,side*.55)).z;
        float power=smoothstep(.08,.65,face);
        float r=.58;
        p.x+=.095*span;
        if(seed>0.){
          float t=fract(time*.78+seed*.347+side*.13);
          p+=span*vec3(.02,.32*t*t+.035*sin(t*9.+seed),side*(.11+.58*t));
          power*=sin(t*3.141593)*.76;
          r=.08+.025*sin(seed*6.7+t*5.);
        }else power*=.47+.07*sin(time*4.);
        vec4 center=modelViewMatrix*vec4(p,1.);
        center.xy+=uv*r*span*length(axes[1]);
        gl_Position=projectionMatrix*center;
        coord=uv;
        brightness=power;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      uniform float strength;
      varying vec2 coord;
      varying float brightness;
      void main(){
        vec3 tint=texture2D(atlas,vec2(166.,188.5)/512.).rgb;
        float f=max(0.,1.-length(coord));
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=brightness*strength*f*f;
        gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
      }`
  });
  const lights=new T.Mesh(geo,glow);
  lights.frustumCulled=false;
  part.add(lights);
  updates.push(t=>{time.value=t});
}
