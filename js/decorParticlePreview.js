// REQ-240: original, approximate effects in the local coordinates of the supplied GLBs.
// No sprite sheet, game executable, remote fetch, or per-particle DOM/canvas nodes.
import * as T from './vendor/three-r180/three.module.js';

const models = {
  15295: 'ccf59490327f348e590abf0fdc86df13cf1d4b8bc94f31e8b94b216158c4c17d',
  15296: '55d85fef2e404bb0b80d46db99f9d2a8ee47ac1b3188d9a7dd99bd44b39756ba',
  20937: 'a741e0ee2a254f93202067aff9f00f852c4cb6654eebb6e38bfdcc5ee8c10abd',
  21103: 'e2b9e72ee65f17424d9c273d9e6aa609050b69ced729b7f89a5b490d46e66823',
  21878: '76e80fa036afec3c36a4e3d0368f689255743e458469be9adce0b14423a2b311',
  31584: '6da4ba6f86b4e80c280091e99472ac0399c1b53729538bd5598f5fd1bc295347',
  31690: '4516bf822946e86aa0f15908b5c1c0b4888df91d7f84835dcb41fd39daf996a5',
  31693: 'e745434af011342e59086447ea174063904f15851cf449ec0d2872192200cce1',
  31702: '1d0dfa59cf93a4994a1444c3ba02f84030ef969f04aab9fde95df95f3e719c49',
  31703: '1cd5def1520bea17ab2fbdb441a5848d09ed9982fa78351d0d58d9689fb8df07',
  31704: '86c6f8bf35a316577c0c0bf2cc5b2e20e8ebcb1b330d24626b22560ec9a61115',
  31705: '802f89fcf698f63bde9c5b4d3f8e79fcf5c2c7b32d8c304ccddf5519c0ba0ec0',
  31706: '342a3d1c0d72ea82237c9c0980ca44f3475c16093eb774c78973a700396a77e7',
  31711: 'dff29550fa1e6d1f7d808038decb5353bf2ce372910b83d83c8b83dbcf15d485',
  31739: 'e23aadd8d578994a48bc231ac9441c6c7dda6d02040610700ed5d67429d290b6',
  31942: '8413bc52212c27b9334d1843dcfc3890a71c6c3f31a50ee74b434035a7180281',
  32033: '47ca40e34e889741ff9a1b3044615f1144b8ce7107595b53d3bc492e5e1364b9',
  32489: '46b34d735c8e49d19c40dfaa2918ecfd7f1b4954b19966d009f825aab0f6d9fd',
  32490: 'bcc62cf1486a85bd49258bbf81c3c6fcc5a2d1389fa3f67a6868ad1ea07bd5a4',
  32491: '31e1ce84341188859d515ab28038c37b622be603b7fed4aceb7308079948060e',
  32492: 'a1e972eb9a274937bdc30a4c2134e40e83bca15ce7a97e964391452ad7340c85',
  32493: '862e243bb1e62f3942e7553d9594bc546a6b6c2af1f8084fe554fd94f35aff03',
  32494: 'dadcfafbc5dfef733bfeaa427a2b727105abd430b3e76e109c622b66060d892a',
};
const eggs = [
  ['蓝焰', 0x479dff, 0xb8faff], ['赤焰', 0xff5232, 0xffdc76], ['绿焰', 0x3ee279, 0xe5ffa1],
  ['紫焰', 0x9a5bff, 0xff9eda], ['琥珀焰', 0xffab32, 0xfff3a0]
];
const mirrors = [
  ['青绿流光', 0x3be3af, 0xb8fffa], ['金色流光', 0xfca13b, 0xfff7ba], ['冰蓝流光', 0x49c2ff, 0xcefbff],
  ['猩红流光', 0xff3d55, 0xffac73], ['紫色流光', 0xbb6aff, 0xffc4fa], ['幽蓝流光', 0x577eff, 0xbbf4ff]
];

const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const frac = value => value - Math.floor(value);
const wickTips = [[-.09, 6.39, -.81], [-.47, 6.37, .42], [-1.22, 5.99, -.10], [-.01, 5.95, 1.12]];

// One camera-facing instanced quad batch. The vertex is view-aligned but its center
// follows the model in 3D and depth testing keeps it behind intervening solids.
function particleLayer() {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  const limit = 160;
  function channel(name, stride) {
    const a = new T.InstancedBufferAttribute(new Float32Array(limit * stride), stride);
    geometry.setAttribute(name, a.setUsage(T.DynamicDrawUsage));
    return a;
  }
  const center = channel('origin', 3), radius = channel('radiusKind', 3), tint = channel('tint', 4);
  const material = new T.ShaderMaterial({
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec3 origin, radiusKind;
      attribute vec4 tint;
      varying vec4 vColor;
      varying vec3 vShape;
      void main(){
        vColor = tint;
        vShape = vec3(position.xy, radiusKind.z);
        vec4 p = modelViewMatrix * vec4(origin, 1.);
        p.xy += position.xy * radiusKind.xy;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec4 vColor;
      varying vec3 vShape;
      void main(){
        vec2 q = vShape.xy;
        float d = dot(q,q);
        float a = exp(-4.2*d);
        if (vShape.z > 2.5) {
          float ring = length(q) - .68;
          a = .14 + .82*exp(-65.*ring*ring) + exp(-35.*dot(q-vec2(-.35,.32),q-vec2(-.35,.32)));
        } else if (vShape.z > 1.5) {
          q.x *= 1.6 + q.y;
          a = 1. - smoothstep(.05, .93, dot(q,q));
        } else if (vShape.z > .5) {
          a = exp(-13.*d) + .85*exp(-19.*abs(q.x*q.y) - 2.2*d);
        }
        float opacity = min(1.,a) * (1.-smoothstep(.63,1.,d)) * vColor.a;
        gl_FragColor = vec4(vColor.rgb, opacity);
      }`
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 20; mesh.frustumCulled = false; mesh.visible = false;
  let count = 0;
  function add(x, y, z, w, h, rgb, a, kind = 0) {
    if (a <= .001 || count >= limit) return;
    center.setXYZ(count, x, y, z);
    radius.setXYZ(count, w, h, kind);
    tint.setXYZW(count++, (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, a);
  }
  function update(paint, time, id) {
    count = 0;
    paint(add, time, id);
    geometry.instanceCount = count;
    mesh.visible = count > 0;
    center.needsUpdate = radius.needsUpdate = tint.needsUpdate = true;
  }
  return { mesh, update, dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); } };
}

function flame(add, t, x, y, z, size, blue = false, torch = false) {
  const base = blue ? 0x3f9bff : 0xff6625, mid = blue ? 0x55efff : 0xffb322;
  const h = size * (.94 + .08*sin(8*t) + .05*cos(13*t));
  add(x, y + h*.34, z, h*.84, h, base, .48);
  const n = torch ? 28 : 9;
  for (let i = 0; i < n; i++) {
    const p = frac(t*1.26 + i/n), r = h*p*(torch ? .22 : .075);
    add(x + r*sin(9*t + 4*i), y + h*(.11 + .74*p), z + r*cos(6*t + i),
      h*(.31 - .19*p), h*.33, i%3 ? mid : base, .68*(1-p*p), 2);
  }
  add(x, y + .23*h, z, .17*h, .29*h, blue ? 0xe3ffff : 0xfff9bc, .94, 2);
  if (torch) for (let i = 0; i < 12; i++) {
    const p = frac(t*.68 + i/12);
    add(x + .52*p*sin(i*2 + t), y + h*(.4 + 1.24*p), z + .45*p*cos(i), .036, .091, mid, sin(PI*p));
  }
}

function distill(add, t) {
  for (let i = 0; i < 33; i++) {
    const p = frac(i*.643 + t*(.40 + .063*(i%5))), a = i*2.4 + .2*sin(t*2 + i);
    const r = .18 + .33*frac(i*.83), s = .047 + .068*frac(i*.47);
    add(-.077 + r*cos(a), 1.755 + p*(1.13 + .22*sin(i)), r*sin(a), s, s, 0xbaffec, .92*sin(PI*p), 3);
  }
  for (let i = 0; i < 9; i++) {
    const p = frac(t*.35 + i/9);
    add(-.19 + .14*sin(t + 7*p), 2.94 + p*1.31, 2.23, .26 + .28*p, .36, 0x94efff, .26*sin(PI*p));
  }
}

function crystal(add, t) {
  for (let i = 0; i < 37; i++) {
    const a = i*2.4 + t, p = frac(.31*t + i*.379), r = .52 + .36*sin(p*PI);
    add(r*cos(a), 1.92 + 2.68*p, .068 + r*sin(a), .155, .227,
      i%3 ? 0xc3ffdc : 0xfffcb7, sin(PI*p)*(.73 + .26*sin(t*4+i)), 1);
  }
}

function lectern(add, t) {
  for (let i = 0; i < 41; i++) {
    const side = i%2 ? 1 : -1, p = frac(.32*t + i*.38), a = i*2.41 + 2*p;
    add(.126 + .61*cos(a), 3.97 + 3.04*p + .37*sin(a), side*(1.04 + 2.06*p + .59*sin(a)),
      .225, .30, i%3 ? 0x6ddfff : 0xd485ff, .95*sin(PI*p), 1);
  }
}

function loom(add, t) {
  for (let i = 0; i < 72; i++) {
    const thread = i%3, p = frac(t*.37 + Math.floor(i/3)/24 + thread/3);
    const a = t*1.4 + thread*TAU/3 + p*8;
    add(-.25 + .89*sin(a), 1.55 + p*3.74, -.16 + .98*cos(a), .126, .172,
      thread === 1 ? 0xdfff7d : 0x74fff0, .92*sin(p*PI));
  }
}

function fountain(add, t) {
  // Six strands, not the native 700/s density. The falls accelerate to the basin.
  for (let i = 0; i < 120; i++) {
    const a = i%6*TAU/6 + .11*sin(i*2.4 + t);
    const u = frac(t*.98 + Math.floor(i/6)/20 + (i%6)*.11);
    const r = 1.14 + .28*u, v = u*u;
    add(.06 + r*cos(a), 4.9 - v*2.66, .05 + r*sin(a), .119, .21 + .35*u,
      i%4 ? 0x53caff : 0xe1fffa, .81*sin(PI*u));
  }
  for (let i = 0; i < 32; i++) {
    const a = 2.4*i, p = frac(i*.618 + 1.2*t), r = 1.22 + p*.88;
    add(.06 + r*cos(a), 2.25 + .35*p*(1-p)*4, .05 + r*sin(a), .115, .145, 0xcdffff, .95*sin(p*PI));
  }
}

function basin(add, t) {
  for (let i = 0; i < 40; i++) {
    const p = frac(i*.57 + t*.46), a = i*2.4 + t*.63, r = .27 + .48*frac(i*.74);
    add(r*cos(a), 1.65 + p*.69, r*sin(a), .044, .074, i%3 ? 0x6cc8ff : 0xc2fffd, sin(PI*p), 1);
    if (i%5 === 0) add(r*cos(a), 1.68, r*sin(a), .21, .064, 0x77afff, .31*sin(PI*p));
  }
}

function charm(add, t) {
  for (let i = 0; i < 29; i++) {
    const p = frac(.28*t + i*.62), a = 2.4*i + p*2 + sin(t);
    add(-.067 + .59*sin(a), -2.4 - p*1.62, -.04 + .59*cos(a), .063, .093,
      i%4 ? 0x69d6ef : 0xefffd2, sin(p*PI)*.88, 1);
  }
}

function mirror(add, t, id) {
  const variant = id - 32489, [, hue, white] = mirrors[variant];
  for (let i = 0; i < 68; i++) {
    const side = i%2 ? 1 : -1;
    const p = frac(t*(.22 + variant*.013) + i*.617), y = .03 + p*5.1;
    const a = p*(11 + variant) + t + side;
    const z = -.04 - .48*(y - 2.59) + side*(.23 + .63*sin(PI*p) + .19*sin(a));
    const x = .38*cos(a), k = sin(PI*p);
    add(x, y, z, .084, .127, i%4 ? hue : white, k*(.77 + .21*sin(3*t+i)), i%4 ? 0 : 1);
    if (i%5 === 0) add(x, y, z, .36, .39, hue, k*.25);
  }
}

function cannon(add, seconds) {
  const t = seconds / (5/3);
  const flash = Math.max(0, 1 - t*4);
  add(5.56, 3.2, 0, 1.2, .92, 0xffab40, flash);
  add(5.61, 3.2, 0, .56, .56, 0xfff5b0, flash);
  for (let i = 0; i < 32; i++) {
    const a = i*2.4, r = t*(.28 + .77*frac(i*.361));
    const d = t*(.78 + 1.7*frac(i*.71)), s = .18 + .66*t;
    add(5.44 + d, 3.2 + .06*d + r*sin(a) + 1.34*t*t, r*cos(a), s, s, 0xcac1b9, .34*(1-t));
    add(5.46 + 1.8*d, 3.2 + .12*d + 1.92*r*sin(a) - 1.75*t*t, 1.92*r*cos(a),
      .132, .062, i%3 ? 0xff892f : 0xffed75, Math.max(0, 1 - t*1.65));
  }
}

function egg(add, seconds, id) {
  const t = seconds / 2.5, [, hue, white] = eggs[id-31702];
  for (let i = 0; i < 71; i++) {
    const p = (t - .25*frac(i*.71)) / .75;
    if (p < 0 || p > 1) continue;
    const a = 2.4*i + (id%2 ? -1 : 1)*p*2.2, r = .87 + .43*sin(PI*p);
    const y = .29 + p*(1.39 + .78*frac(i*.389)), k = sin(PI*p);
    add(r*cos(a), y, r*sin(a), .048, .095, i%3 ? hue : white, k*.95, i%3 ? 0 : 1);
    if (i%5 === 0) add(r*cos(a), y, r*sin(a), .24, .23, hue, .31*k);
  }
}

function recipe(id) {
  if (id >= 32489 && id <= 32494) return [mirrors[id-32489][0], mirror];
  if (id >= 31702 && id <= 31706) return [eggs[id-31702][0], egg, 2.5];
  switch (id) {
    case 15295: return ['气泡与蒸汽', distill];
    case 15296: return ['宝石微光', crystal];
    case 20937: return ['书页星光', lectern];
    case 21103: return ['萤光丝线', loom];
    case 21878: return ['火焰与余烬', (add, t) => flame(add, t, 0, 3.6, 0, 1.15, false, true)];
    case 31584: return ['暖色烛火', (add, t) => flame(add, t, .009, .406, -.021, .21)];
    case 31690: return ['炮口火花', cannon, 5/3];
    case 31693: return ['水流与飞溅', fountain];
    case 31711: return ['泉面微光', basin];
    case 31739: return ['垂落萤光', charm];
    case 31942: return ['四点烛火', (add, t) => {
      for (let i = 0; i < wickTips.length; i++) {
        const [x, y, z] = wickTips[i];
        flame(add, t + i*.51, x, y, z, .49);
      }
    }];
    case 32033: return ['蓝色烛火', (add, t) => flame(add, t, .035, .33, .02, .14, true)];
  }
}

export function createEffect({ recordId, sha, renderer, model, render, onState, onFailure }) {
  if (!sha || models[recordId] !== sha) throw new Error('型号或文件版本未经核对');
  const [label, paint, duration] = recipe(recordId);
  const canvas = renderer.domElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = particleLayer();
  let disposed = false, started = false, pageActive = true, inView = true, observer;
  let state = duration ? 'armed' : motion.matches ? 'reduced' : 'playing';
  let time = 0, frame = 0, last = 0;

  function stop() {
    cancelAnimationFrame(frame); frame = last = 0;
  }
  function destroy() {
    if (disposed) return;
    disposed = true;
    stop();
    observer?.disconnect();
    motion.removeEventListener('change', reduce);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pagehide', page);
    window.removeEventListener('pageshow', page);
    layer.dispose();
  }
  function fail() {
    destroy();
    try { render(); } finally { onFailure(); }
  }
  function change(next) {
    state = next; onState(next, label);
  }
  function draw() {
    layer.update(paint, time, recordId);
    if (started || !layer.mesh.visible) return render();
    // Three reports some shader errors via its debug callback, without throwing.
    const previous = renderer.debug.onShaderError;
    let failed = false;
    renderer.debug.onShaderError = () => { failed = true; };
    try { render(); } finally { renderer.debug.onShaderError = previous; }
    if (failed) throw new Error('粒子着色器不可用');
    started = true;
  }
  function visible() {
    return pageActive && !document.hidden && inView && canvas.isConnected;
  }
  function tick(now) {
    frame = 0;
    if (disposed || state !== 'playing' || !visible()) return;
    if (!last || now - last >= 1000/30 - 1) {
      if (last) time += Math.min((now - last) / 1000, .1);
      last = now;
      if (duration && time >= duration) {
        time = last = 0; layer.mesh.visible = false;
        change('armed'); render(); return;
      }
      try { draw(); } catch { fail(); return; }
    }
    if (!disposed) frame = requestAnimationFrame(tick);
  }
  function sync() {
    stop();
    if (!disposed && state === 'playing' && visible()) frame = requestAnimationFrame(tick);
  }
  function page(event) { pageActive = event.type === 'pageshow'; sync(); }
  function reduce() {
    // The user must explicitly resume even when the OS preference changes back.
    if (motion.matches && state === 'playing') { change('reduced'); sync(); }
    else if (!motion.matches && state === 'reduced') change('paused');
  }
  function toggle() {
    if (disposed) return;
    if (state === 'playing') { change('paused'); sync(); return 'pause'; }
    const action = state === 'armed' ? 'trigger' : 'play';
    change('playing'); sync(); return action;
  }
  try {
    model.add(layer.mesh);
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        inView = entries[entries.length-1].isIntersecting;
        sync();
      });
      observer.observe(canvas);
    }
    motion.addEventListener('change', reduce);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', page);
    window.addEventListener('pageshow', page);
    if (state === 'playing' && visible()) draw();
    change(state); sync();
    return { toggle, destroy };
  } catch (error) {
    destroy(); render(); throw error;
  }
}
