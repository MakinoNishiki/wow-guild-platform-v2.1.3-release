import * as T from '/js/vendor/three-r180/three.module.js';

// Match the particle layer's additive RGB and transparent-canvas coverage.
// The scrolling mesh combines two different UV sets. Ribbons sample only one.
function glowMaterial(layer, textures) {
  const alphaStrip = layer.edgesPerSecond > 0 && layer.blend === 2 && !layer.texture2;
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, toneMapped: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: alphaStrip ? T.OneMinusSrcAlphaFactor : T.OneFactor,
    blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    defines: layer.texture2 ? { TWO_MAPS: 1 } : alphaStrip ? { ALPHA_STRIP: 1 } : {},
    uniforms: {
      primaryMap: { value: textures.get(layer.texture) },
      secondaryMap: { value: textures.get(layer.texture2) },
      offset: { value: new T.Vector2() },
      tint: { value: new T.Vector4(...layer.color, layer.opacity) }
    },
    vertexShader: `
      varying vec2 st;
      #ifdef TWO_MAPS
        attribute vec2 secondUV;
        varying float facing;
        varying vec2 st2;
      #endif
      void main() {
        st = uv;
        #ifdef TWO_MAPS
          st2 = secondUV;
          vec3 normalEye = normalize(normalMatrix * normal);
          vec3 viewDir = normalize(-(modelViewMatrix * vec4(position, 1.0)).xyz);
          facing = dot(normalEye, viewDir);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D primaryMap;
      uniform vec4 tint;
      varying vec2 st;
      #ifdef TWO_MAPS
        uniform vec2 offset;
        varying float facing;
        uniform sampler2D secondaryMap;
        varying vec2 st2;
      #endif
      void main() {
        #ifdef TWO_MAPS
          vec4 texel = 2.0 * texture2D(primaryMap, st + offset) * texture2D(secondaryMap, st2);
          // This open sleeve extends beyond both ends of its non-repeating
          // mask. Fade the last strip instead of stretching its border texels.
          texel.rgb *= smoothstep(0.0, 0.15, min(st2.y, 1.0 - st2.y));
          // Soften the silhouette of the translucent shell at grazing angles.
          texel.rgb *= smoothstep(0.0, 0.72, abs(facing));
        #else
          vec4 texel = texture2D(primaryMap, st);
        #endif
        #ifdef ALPHA_STRIP
          float alpha = min(1.0, texel.a * tint.a);
          gl_FragColor=vec4(texel.rgb*tint.rgb*alpha,alpha);
        #else
          vec3 rgb = texel.rgb * tint.rgb * min(1.0, texel.a * tint.a) * 0.68;
          gl_FragColor = vec4(rgb, max(max(rgb.r, rgb.g), rgb.b));
        #endif
      }`
  });
}

// Tracks in a single layer can use different global loops. Sampling by time
// also makes paused previews independent of which thumbnail was drawn last.
function sample(track, seconds, column = 1) {
  const {period, keys} = track, time = (seconds % period + period) % period;
  let i = 0, end = keys.length;
  while (end > i + 1) {
    const mid = (end + i) >>> 1;
    if (keys[mid][0] <= time) i = mid;
    else end = mid;
  }
  const a = keys[i], b = keys[i + 1];
  return b ? T.MathUtils.lerp(a[column], b[column], (time - a[0]) / (b[0] - a[0])) : a[column];
}

function animateMaterial(layer, material, seconds) {
  if (!layer.transforms) return;
  for (const [i, tr] of layer.transforms.entries()) {
    if (!tr) continue;
    const {translation, scale, angle} = tr;
    // Undo the loader's V flip, transform around the image centre, then
    // flip it back. Each profile is evaluated in source UV coordinates.
    const w = scale ? sample(scale, seconds) : 1;
    const h = scale ? sample(scale, seconds, 2) : 1;
    const x = translation ? sample(translation, seconds) : 0;
    const y = translation ? sample(translation, seconds, 2) : 0;
    const c = Math.cos(angle), s = Math.sin(angle);
    material.uniforms.tr.value[i].set(
      c*w, s*h, .5 + x - .5*(c*w + s*h),
      -s*w, c*h, .5 - y + .5*(s*w - c*h),
      0, 0, 1
    );
  }
  if (layer.alpha) material.uniforms.tint.value.w = sample(layer.alpha, seconds);
}

// Multi-section enchantments have unlit dual-map surfaces and keyed,
// transparent or additive material passes. Ribbons can add two detail maps.
function sectionMaterial(layer, textures) {
  const {shader, blend} = layer;
  const maps = [layer.texture, layer.texture2, layer.texture3].map(id => textures.get(id));
  for (const [i, texture] of maps.entries()) {
    if (!texture) continue;
    const wrap = layer.texture3 ? (i ? 3 : 0) : (i ? layer.wrap2 : layer.wrap);
    if (wrap & 1) texture.wrapS = T.RepeatWrapping;
    if (wrap & 2) texture.wrapT = T.RepeatWrapping;
  }
  return new T.ShaderMaterial({
    transparent: blend !== 1, depthWrite: blend === 1, forceSinglePass: true, toneMapped: false,
    side: layer.doubleSided || layer.texture3 ? T.DoubleSide : T.FrontSide,
    blending: blend === 1 ? T.NoBlending : T.CustomBlending, blendSrc: T.OneFactor,
    blendDst: blend === 2 ? T.OneMinusSrcAlphaFactor : T.OneFactor,
    blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    defines: {
      TRAIL: layer.texture3 ? 1 : 0, MASK: layer.uv2 ? 1 : 0,
      EDGE: shader === 0x8021 || shader === 0x8022 ? 1 : 0,
      DOUBLE_RGB: shader === 0x4011 ? 0 : 1, KEEP_ALPHA: shader === 0x4016 ? 1 : 0,
      BLEND: blend
    },
    uniforms: {
      mapA: {value: maps[0]}, mapB: {value: maps[1]}, mapC: {value: maps[2]},
      tr: {value: [new T.Matrix3(), new T.Matrix3(), new T.Matrix3()]},
      tint: {value: new T.Vector4(...layer.color, layer.opacity)}
    },
    vertexShader: `
      uniform mat3 tr[3];
      varying vec2 a, b, c;
      varying float fade;
      #if MASK
        attribute vec2 secondUV;
      #endif
      #if !TRAIL
        attribute vec4 joint;
      #endif
      void main() {
        a = (tr[0] * vec3(uv, 1.)).xy;
        #if MASK
          b = (tr[1] * vec3(secondUV, 1.)).xy;
        #elif TRAIL
          b = (tr[1] * vec3(uv, 1.)).xy;
          c = (tr[2] * vec3(uv, 1.)).xy;
        #endif
        vec4 p = modelViewMatrix * vec4(position, 1.);
        fade = 1.;
        #if !TRAIL
          vec3 n = normalMatrix * normal;
          if (joint.w > 0.) {
            // M2 billboard bones either face the camera or rotate around
            // the local weapon axis. Preserve animated pivot and scale.
            mat3 basis = mat3(modelViewMatrix);
            vec3 scale = vec3(length(basis[0]), length(basis[1]), length(basis[2]));
            mat3 facing = mat3(0.,0.,1., 0.,1.,0., -1.,0.,0.);
            if (joint.w > 8.) {
              vec3 x = basis[0] / max(.00001, scale.x);
              vec3 z = vec3(-x.y, x.x, 0.);
              z = length(z) < .00001 ? vec3(0.,1.,0.) : normalize(z);
              facing = mat3(x, cross(z,x), z);
            }
            p = modelViewMatrix * vec4(joint.xyz, 1.);
            p.xyz += facing * (scale * (position - joint.xyz));
            n = facing * normal;
          }
          #if EDGE
            fade = smoothstep(0., .7, abs(dot(normalize(n), normalize(-p.xyz))));
          #endif
        #endif
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec4 tint;
      uniform sampler2D mapA, mapB, mapC;
      varying vec2 a, b, c;
      varying float fade;
      void main() {
        vec4 pixel = texture2D(mapA, a) * tint;
        #if MASK
          vec4 mask = texture2D(mapB, b);
          pixel.rgb *= mask.rgb;
          #if DOUBLE_RGB
            pixel.rgb *= 2.;
          #endif
          #if !KEEP_ALPHA
            pixel.a *= mask.a;
          #endif
        #elif TRAIL
          vec4 mask = texture2D(mapB, b) + texture2D(mapC, c);
          pixel.rgb *= mask.rgb;
          pixel.a *= min(1., mask.a);
        #endif
        pixel.a *= fade;
        #if BLEND == 1
          if (pixel.a < .5) discard;
          gl_FragColor = vec4(pixel.rgb, 1.);
        #elif BLEND == 2
          gl_FragColor = vec4(pixel.rgb * pixel.a, pixel.a);
        #else
          vec3 rgb = pixel.rgb * pixel.a * .68;
          gl_FragColor = vec4(rgb, max(max(rgb.r, rgb.g), rgb.b));
        #endif
      }`
  });
}

function modelMaterial(layer, textures) {
  if (layer.shader) return sectionMaterial(layer, textures);
  const map = textures.get(layer.texture);
  if (layer.wrap & 1) map.wrapS = T.RepeatWrapping;
  if (layer.wrap & 2) map.wrapT = T.RepeatWrapping;
  if (layer.blend === 4) return glowMaterial(layer, textures);
  map.colorSpace = T.SRGBColorSpace;
  const color = new T.Color().setRGB(...layer.color, T.SRGBColorSpace);
  return layer.unlit ? new T.MeshBasicMaterial({ map, color }) :
    new T.MeshStandardMaterial({ map, color, roughness: 1 });
}

// One set of local nodes per weapon attachment, sharing buffers and materials.
function attach(anchors, parts) {
  const root = new T.Group();
  for (const anchor of anchors) {
    const slot = new T.Group();
    slot.position.fromArray(anchor.position);
    slot.scale.setScalar(anchor.scale);
    if (anchor.rotation) slot.rotation.fromArray(anchor.rotation);
    for (const part of parts) {
      const node = new T.Mesh(part.geometry, part.material);
      node.matrixAutoUpdate = false;
      slot.add(node);
      part.nodes.push(node);
    }
    root.add(slot);
  }
  return root;
}

function makeModel(layer, anchors, textures, pose) {
  const material = modelMaterial(layer, textures);
  const position = new T.Float32BufferAttribute(layer.positions, 3);
  const normal = new T.Float32BufferAttribute(layer.normals, 3);
  const uv = new T.Float32BufferAttribute(layer.uv, 2);
  const second = layer.uv2 && new T.Float32BufferAttribute(layer.uv2, 2);
  const joints = layer.shader && new T.BufferAttribute(new Float32Array(position.count * 4), 4);
  if (joints) for (const {pivot, facing, indices} of layer.parts) {
    if (facing) for (const v of indices) joints.setXYZW(v, ...pivot, facing);
  }
  const parts = layer.parts.map(({ bone, indices }) => {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('uv', uv);
    if (second) geometry.setAttribute('secondUV', second);
    if (joints) geometry.setAttribute('joint', joints);
    return { bone, geometry, material, nodes: [] };
  });
  const mesh = attach(anchors, parts);
  function update(seconds) {
    animateMaterial(layer, material, seconds);
    for (const part of parts) {
      const matrix = pose(part.bone, seconds);
      for (const node of part.nodes) {
        node.matrix.copy(matrix);
        node.matrixWorldNeedsUpdate = true;
      }
    }
    if (layer.scroll) {
      const { duration, keys: [a, b] } = layer.scroll;
      const t = (seconds % duration) / duration;
      material.uniforms.offset.value.set(T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t));
    }
    return 0;
  }
  return { mesh, update };
}

function makeRibbon(layer, anchors, textures, pose) {
  const { edgesPerSecond, duration, lifetime } = layer;
  const segments = Math.ceil(edgesPerSecond * lifetime);
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3);
  geometry.setAttribute('position', positions.setUsage(T.DynamicDrawUsage));
  const uv = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    const u = Math.min(1, i / (edgesPerSecond * lifetime));
    uv.push(u, 1, u, 0);
    const j = 2 * i;
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const nodes = [];
  const material = layer.texture3 ? sectionMaterial(layer, textures) : glowMaterial(layer, textures);
  const mesh = attach(anchors, [{ geometry, material, nodes }]);
  for (const node of nodes) node.frustumCulled = false;
  const [x, y, z] = layer.position;
  const point = new T.Vector3();
  function update(seconds) {
    animateMaterial(layer, material, seconds);
    // Sample the trail backwards from this exact frame. Replaying a thumbnail
    // or seeking across a loop must never change the main preview's history.
    for (let i = 0; i <= segments; i++) {
      const age = Math.min(lifetime, i / edgesPerSecond);
      const time = layer.texture3 ? seconds - age : ((seconds - age) % duration + duration) % duration;
      const matrix = pose(layer.bone, time);
      // In viewer space the emitter's local vertical is +Y.
      const top = layer.top ? sample(layer.top, time) : layer.above;
      const bottom = layer.bottom ? sample(layer.bottom, time) : layer.below;
      const fall = (layer.gravity || 0) * age * age / 2;
      point.set(x, y + top, z).applyMatrix4(matrix);
      point.y += fall;
      point.toArray(positions.array, i * 6);
      point.set(x, y - bottom, z).applyMatrix4(matrix);
      point.y += fall;
      point.toArray(positions.array, i * 6 + 3);
    }
    positions.needsUpdate = true;
    return 0;
  }
  return { mesh, update };
}

export function makeGeometry(illusion, anchors, textures, pose) {
  const { meshes = [], ribbons = [] } = illusion;
  for (const layer of [...meshes, ...ribbons]) {
    if (!pose || !textures.has(layer.texture) || (layer.uv2 && !textures.has(layer.texture2)) ||
        (layer.texture3 && (!textures.has(layer.texture2) || !textures.has(layer.texture3)))) {
      throw Error('缺少幻象模型骨骼或贴图');
    }
  }
  return [
    ...meshes.map(layer => makeModel(layer, anchors, textures, pose)),
    ...ribbons.map(layer => makeRibbon(layer, anchors, textures, pose))
  ];
}
