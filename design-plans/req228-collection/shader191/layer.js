// Only newly exported rigid M2 layers opt in. Keep ordinary shop and raid
// surfaces unchanged and share the prepared mesh, atlas and disposal path.
function sample(keys,ms,i,fallback){
  if(!keys?.length)return fallback;
  const end=keys.at(-1)[0];
  if(!end||keys.length===1)return keys[0][i];
  const t=ms%end;
  let lo=0,hi=keys.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(keys[mid][0]<=t)lo=mid;
    else hi=mid;
  }
  const a=keys[lo],b=keys[hi];
  return a[i]+(b[i]-a[i])*Math.max(0,t-a[0])/Math.max(1,b[0]-a[0]);
}
function affine(m,uv,ms){
  const x=sample(uv.scale,ms,1,1),y=sample(uv.scale,ms,2,1);
  const z=sample(uv.rotation,ms,3,0),w=sample(uv.rotation,ms,4,1);
  const norm=z*z+w*w||1,c=(w*w-z*z)/norm,s=2*z*w/norm;
  const u=sample(uv.move,ms,1,0),v=sample(uv.move,ms,2,0);
  m.set(c*x,-s*y,u+.5*(1-c*x+s*y),s*x,c*y,v+.5*(1-c*y-s*x),0,0,1);
}
function sampler(uv,flags){
  // Other materials may reuse this atlas with a different wrap mode.
  const clamp=(axis,bit)=>flags&bit?uv+'.'+axis:'clamp('+uv+'.'+axis+',.0005,.9995)';
  return 'vec2('+clamp('x',1)+','+clamp('y',2)+')';
}

// M2 bone flag 0x08 faces the camera, 0x40 keeps the client Z axis
// (Y in the converted mesh) fixed. Non-billboard vertices share this draw.
const faceVertex=`
  if(joint.w>0.){
    mat3 source=mat3(modelViewMatrix);
    vec3 scale=vec3(length(source[0]),length(source[1]),length(source[2]));
    mat3 basis=mat3(0.,0.,1., 0.,1.,0., -1.,0.,0.);
    if(joint.w>8.){
      vec3 y=normalize(source[1]);
      vec3 z=vec3(-y.y,y.x,0.);
      z=length(z)<.00001?vec3(1.,0.,0.):normalize(z);
      basis=mat3(cross(y,z),y,z);
    }
    p=modelViewMatrix*vec4(joint.xyz,1.);
    p.xyz+=basis*(scale*(billboardPose*(position-joint.xyz)));
    n=normalize(basis*billboardPose*normal);
  }
`;

export function bindLayerShader(T,mesh,layer,textures,updates){
  const {shader191:data,images,blend,normals}=layer;
  const mat=mesh.material,u=mat.uniforms;
  if(data.frameBlade)mesh.userData.energySurface=true;
  const extra=images.length===2,modulate=blend===5;
  if(normals)mesh.geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  if(layer.facing){
    mesh.geometry.setAttribute('joint',new T.Float32BufferAttribute(layer.facing,4));
    u.facePose={value:new T.Matrix3()};
    if(layer.spinMount)u.faceShift={value:new T.Vector3()};
  }
  Object.assign(u,{matrixA:{value:new T.Matrix3()},matrixB:{value:new T.Matrix3()},
    flowWeight:{value:1},coverage:{value:1}});
  mat.side=(layer.flags&4)?T.DoubleSide:T.FrontSide;
  if(modulate){
    mat.blending=T.CustomBlending;
    mat.blendSrc=T.DstColorFactor;
    mat.blendDst=T.ZeroFactor;
    mat.blendSrcAlpha=T.ZeroFactor;
    mat.blendDstAlpha=T.OneFactor;
  }
  mat.vertexShader=`
    varying vec2 firstUV,secondUV;
    varying float facing;
    uniform mat3 matrixA,matrixB;
    ${layer.facing?'attribute vec4 joint;uniform mat3 facePose;':''}
    ${layer.spinMount?'uniform vec3 faceShift;':''}
    ${layer.uv2?'attribute vec2 flowUV;':''}
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*normal);
      ${layer.facing?'mat3 billboardPose='+(layer.spinMount?'mat3(1.)':'facePose')+';'+faceVertex:''}
      ${layer.spinMount?`
        if(joint.w<0.){
          p=modelViewMatrix*vec4(joint.xyz+faceShift+facePose*(position-joint.xyz),1.);
          n=normalize(normalMatrix*facePose*normal);
        }`:''}
      facing=1.;
      ${normals?`
        vec3 eye=isOrthographic?vec3(0.,0.,-1.):normalize(p.xyz);
        vec2 env=reflect(eye,n).xy*.5+.5;
        facing=abs(dot(eye,n));`:''}
      firstUV=(matrixA*vec3(${data.env1?'env':'uv'},1.)).xy;
      secondUV=(matrixB*vec3(${data.env2?'env':layer.uv2?'flowUV':'uv'},1.)).xy;
      gl_Position=projectionMatrix*p;
    }`;
  const operations={
    Mod:'',
    Mod_Mod:'color*=detail;',
    Mod_Mod2x:'color*=2.*detail;',
    Mod_Mod2xNA:'color.rgb*=2.*detail.rgb;',
    Mod_Add_Alpha:'color.rgb+=detail.rgb*color.a;',
    Mod_AddAlpha_Wgt:'color.rgb+=detail.rgb*detail.a*flowWeight;'
  };
  if(!Object.hasOwn(operations,data.op))throw Error('未知图鉴材质 '+layer.shader);
  mat.fragmentShader=`
    varying vec2 firstUV,secondUV;
    varying float facing;
    uniform sampler2D atlas,flow;
    uniform vec3 tint;
    uniform float coverage,flowWeight;
    void main(){
      vec4 color=texture2D(atlas,${sampler('firstUV',images[0].wrap)});
      ${extra?'vec4 detail=texture2D(flow,'+sampler('secondUV',images[1].wrap)+');':''}
      ${operations[data.op]}
      float opacity=clamp(color.a*coverage${data.edge?'*facing':''},0.,1.);
      gl_FragColor=vec4(color.rgb*tint,opacity);
      #include <colorspace_fragment>
      ${modulate?'gl_FragColor.rgb=mix(vec3(1.),gl_FragColor.rgb,opacity);':
        blend>2?`gl_FragColor.rgb*=opacity;
        gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));`:''}
    }`;
  const motion=data.still?globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'):null;
  const animated=layer.faceScale||layer.faceSpin;
  const rotation=animated&&new T.Quaternion(),scale=animated&&new T.Vector3(),matrix=animated&&new T.Matrix4();
  const update=t=>{
    const ms=motion?.matches?data.still:t*1000;
    if(animated){
      const {faceSpin:q,faceScale:s}=layer;
      rotation.set(sample(q,ms,1,0),sample(q,ms,2,0),sample(q,ms,3,0),sample(q,ms,4,1)).normalize();
      scale.set(sample(s,ms,1,1),sample(s,ms,2,1),sample(s,ms,3,1));
      u.facePose.value.setFromMatrix4(matrix.makeRotationFromQuaternion(rotation).scale(scale));
      if(layer.spinMount){
        const tr=layer.faceShift;
        u.faceShift.value.set(sample(tr,ms,1,0),sample(tr,ms,2,0),sample(tr,ms,3,0));
      }
    }
    affine(u.matrixA.value,images[0],ms);
    if(extra)affine(u.matrixB.value,images[1],ms);
    u.coverage.value=sample(data.colorAlpha,ms,1,1)*sample(data.weight,ms,1,1);
    u.flowWeight.value=sample(data.secondary,ms,1,1);
  };
  update(0);
  updates.push(update);
}
