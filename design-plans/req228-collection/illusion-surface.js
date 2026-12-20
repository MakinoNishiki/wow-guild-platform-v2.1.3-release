// CN retail 12.1.7.71586. Project in weapon space. The
// browser approximates the game's material blend; it never replaces a missing
// texture with an arbitrary colour. Scroll and scale are per DB2 texture layer.
import * as T from '/js/vendor/three-r180/three.module.js';

export function makeSurface(kit,blade,textures,bladeFade) {
  const uniforms={stamp:{value:0},base:{value:blade.material.map}};
  const vector=(name,data,n)=>{
    if(data?.length!==n||!data.every(Number.isFinite))throw Error('幻象材质参数无效');
    uniforms[name]={value:data};
  };
  const mode=kit.edge?12:kit.gradient?16:11;
  if(mode===11){
    if(kit.textureIds?.length!==3||kit.projection!==1||![1,2,3].includes(kit.ramp)
      ||![.5,1].includes(kit.effectScale))throw Error('幻象流光参数不支持');
    for(let i=0;i<3;i++){
      const map=textures.get(kit.textureIds[i]);
      if(!map?.isTexture)throw Error('幻象材质贴图缺失');
      uniforms['layer'+i]={value:map};
    }
    vector('repeatU',kit.scaleU,3);
    vector('repeatV',kit.scaleV,3);
    vector('rateU',kit.scrollU,3);
    vector('rateV',kit.scrollV,3);
    vector('strength',kit.mod,4);
    vector('shade',kit.rgba,4);
    vector('controls',[kit.effectScale,kit.ramp,kit.fresnel,kit.intensity],4);
  } else if(mode===16){
    const g=kit.gradient;
    vector('lowColor',g.low,3);
    vector('midColor',g.mid,3);
    vector('highColor',g.high,3);
    vector('edgeColor',g.edge,3);
    vector('stops',[g.start,g.end],2);
  } else {
    const e=kit.edge;
    vector('edgeColor',e.color,3);
    vector('edgeInfo',[e.alpha,e.multiplier,e.fresnel],3);
  }
  vector('tint',kit.tint||[1,1,1],3);
  uniforms.coverage={value:kit.opacity??1};
  uniforms.bladeFade={value:bladeFade};
  // Shared TextureBlendSet IDs, not a per-illusion colour override. These
  // families let the lit metal show through gaps in a moving dissolve.
  const blendSet=mode===11&&[1039,979,1178,1181,1385,5154,6959].includes(kit.blendId)?kit.blendId:0;
  const material=new T.ShaderMaterial({
    uniforms,defines:{MODE:mode,BLEND_SET:blendSet,BLADE_ONLY:bladeFade?1:0},side:T.DoubleSide,transparent:true,depthWrite:false,
    forceSinglePass:true,toneMapped:false,
    vertexShader:`
      varying vec2 coords;
      varying vec3 eye,n,p;
      void main(){
        coords=uv;
        n=normalMatrix*normal;
        p=position;
        vec4 v=modelViewMatrix*vec4(position,1.0);
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 coords;
      varying vec3 eye,n,p;
      uniform sampler2D base;
      uniform vec3 tint;
      uniform float coverage;
      #if BLADE_ONLY
        uniform vec2 bladeFade;
      #endif
      #if MODE == 11
        uniform sampler2D layer0,layer1,layer2;
        uniform vec3 repeatU,repeatV,rateU,rateV;
        uniform vec4 strength,shade,controls;
        uniform float stamp;
        // Keep atlas samplers unchanged if a BLP also feeds a particle layer.
        vec4 tiled(sampler2D tex,vec2 st) {
          return textureGrad(tex,fract(st),dFdx(st),dFdy(st));
        }
      #elif MODE == 16
        uniform vec3 lowColor,midColor,highColor,edgeColor;
        uniform vec2 stops;
      #else
        uniform vec3 edgeColor,edgeInfo;
      #endif
      void main(){
        // UV packing is not a reliable boundary between leather and steel.
        vec3 albedo=texture2D(base,coords).rgb;
        float metal=sqrt(dot(albedo,vec3(.2126,.7152,.0722)));
        float rim=clamp(1.0-abs(dot(normalize(n),normalize(eye))),0.,1.);
        vec3 rgb;
        float opacity;
        #if MODE == 11
          // Project in unrotated sword space to avoid sliding when orbiting.
          vec2 st=vec2(p.x-.165,p.y+p.z)/controls.x;
          #if BLEND_SET == 1039
            // Broad, oblique silhouettes in the dressing room. Preserve
            // the DB2 scroll rates independently of the projection scale.
            st=vec2(st.x*.24+st.y*.64,st.y*.8-st.x*.07);
          #endif
          vec3 u=st.x*repeatU+stamp*rateU;
          vec3 v=st.y*repeatV+stamp*rateV;
          vec4 a=tiled(layer0,vec2(u.x,v.x));
          vec4 b=tiled(layer1,vec2(u.y,v.y));
          vec4 c=tiled(layer2,vec2(u.z,v.z));
          vec3 first=a.rgb*a.a*strength.x;
          vec3 second=b.rgb*b.a*strength.y;
          vec3 third=c.rgb*c.a*strength.z;
          // Animated masks, overlaid patterns and monochrome dissolves use
          // distinct coverage curves. This is a preview, not the engine shader.
          float mask=clamp(a.a*strength.x,0.,1.);
          if(controls.y==1.){
            vec3 color=first-min(first.r,min(first.g,first.b));
            float accent=clamp(max(color.r,max(color.g,color.b))*3.,0.,1.);
            rgb=second*(.45+.66*mask)+third*(.88-.54*mask);
            rgb=mix(rgb,color,accent*.68)+first*.04;
          }else if(controls.y==2.){
            rgb=first*.7+second+third*.55;
          }else{
            rgb=mix(first,second,clamp(c.r,0.,1.));
          }
          float shine=sqrt(rim)*(.23+controls.z);
          float power=clamp(max(rgb.r,max(rgb.g,rgb.b))*strength.w,0.,1.);
          rgb*=mix(vec3(1.),shade.rgb,.79)*tint*controls.w;
          // Compress all channels by the same amount. Clamping each channel
          // independently turns bright cyan, bronze and gold into plain white.
          float peak=max(rgb.r,max(rgb.g,rgb.b));
          rgb*=(2.50+.66*metal+shine)/(1.0+2.40*peak);
          rgb+=.055*power*power+.16*shine;
          opacity=.72+.17*power;
          #if BLEND_SET == 1039
            // In the game, dark moving interruptions reveal silver between
            // them. The green smoke at the guard has its own emitter.
            float veil=smoothstep(.55,.71,.46*a.a+.31*b.a+.23*c.a);
            rgb=vec3(.002)+(.12*first+.20*second+.12*third)*(1.-.78*veil);
            opacity=.10+.89*veil;
          #elif BLEND_SET == 979
            // Keep highlights and the original wrap visible through the
            // transparent parts. The long red fan is a separate mesh.
            float flare=smoothstep(.48,1.1,max(first.r, max(second.r,third.r)));
            opacity=.12+.40*flare;
          #elif BLEND_SET != 0
            // The 624001 greyscale map gates the moving colours. Preserve
            // the original light and leather through this translucent film.
            float pattern=mix(c.a,b.a,mask);
            float reflection=smoothstep(.12,.64,metal);
            #if BLEND_SET == 6959
              // The pale highlight in layer 3 is neutral, not mint green.
              rgb=mix(c.rgb, b.rgb, mask*b.a*.60);
            #elif BLEND_SET == 1385 || BLEND_SET == 5154
              rgb=mix(c.rgb,b.rgb,smoothstep(.32,.7,mask));
            #endif
            rgb*=.64+.46*reflection+shine;
            opacity=.10+(.10+.18*reflection)*pattern;
            #if BLEND_SET == 6959 || BLEND_SET == 1178
              opacity+=.26*reflection;
            #elif BLEND_SET == 5154
              // The rift itself lights the hilt. Keep the surface wash
              // especially faint on dark wraps, stronger on polished edges.
              float neutral=min(albedo.r,albedo.b)/max(.01,max(albedo.r,albedo.b));
              float glint=smoothstep(.64,.86,b.a)*smoothstep(.14,.45,metal)*smoothstep(.30,.80,neutral);
              vec3 green=max(c.rgb-.58*min(c.g,c.r),vec3(0.));
              rgb=mix(rgb,green*vec3(1.45,1.98,1.),glint);
              opacity=opacity*(.47+.52*reflection)+.54*glint;
            #elif BLEND_SET == 1181
              // Let the two moving fire textures meet in short accents.
              float ember=smoothstep(.22,.48,b.a*c.a);
              rgb=mix(rgb,vec3(b.r,b.g*.79,b.b),ember);
              opacity=opacity*.85+.75*ember*reflection;
            #endif
          #endif
        #elif MODE == 16
          rgb=mix(lowColor,midColor,smoothstep(.0,stops.x,metal));
          rgb=mix(rgb,highColor,smoothstep(stops.x,stops.y,metal));
          rgb+=edgeColor*sqrt(rim);
          opacity=.82;
        #else
          float glow=pow(rim,max(.01,edgeInfo.z))*edgeInfo.x*edgeInfo.y;
          // EdgeGlowEffect retains a silver-blue reflection on the bright
          // side. There is no time track or particle animation on this kit.
          rgb=tint*(.025+1.16*metal*metal)+edgeColor*glow+vec3(.18,.18,.4)*smoothstep(.32,.68,metal);
          opacity=.94-.38*smoothstep(.38,.70,metal);
        #endif
        #if BLADE_ONLY
          opacity*=smoothstep(bladeFade.x,bladeFade.y,p.x);
        #endif
        gl_FragColor=vec4(clamp(rgb,0.,1.),opacity*coverage);
      }`
  });
  // Copy the 61-vertex mesh so the viewer can dispose layers independently.
  // Blade and kit maps remain owned by the common texture cache.
  const mesh=new T.Mesh(blade.geometry.clone(),material);
  mesh.renderOrder=-10;
  return { mesh,static:mode===12,update(seconds){uniforms.stamp.value=seconds;return 1} };
}
