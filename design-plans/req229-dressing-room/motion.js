// Character-local pose player. No RAF here: the caller sets the exact instant
// displayed, including while the camera moves or clothes change on a still.
import * as T from '/js/vendor/three-r180/three.module.js';
import {fetchPreview} from './custom.js?v=20261225.7';

export async function animationData(id,signal,idle=false,preview=null) {
  if(idle&&id==='1-0'&&preview){
    try{return decodeMotion(id,await preview(signal))}
    catch{signal.throwIfAborted()}
  }
  const response=await fetchPreview(idle?'wardrobe/quick/idle.bin':'wardrobe/motion/'+id+'.bin',signal);
  if(!response.ok) throw Error('Missing character motion '+id);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=await new Response(stream).arrayBuffer();
  return decodeMotion(id,bytes);
}

function decodeMotion(id,bytes){
  const length=new DataView(bytes).getUint32(0,true);
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,length)));
  if(data.version!==2 || data.id!==id || !data.clips?.stand) throw Error('Motion version mismatch');
  const skin=new DataView(bytes,length+4);
  const offsets=new Map();
  for(let i=0;i<skin.byteLength;i+=18) {
    const high=skin.getUint16(i+16,true);
    offsets.set(skin.getUint32(i,true)+high*4294967296,i);
  }
  return {data,skin,offsets};
}

// Share a single pair of skin attributes between every material using the
// same positions. Hash the original normals too, to separate overlapping parts.
function bindGeometry(geometry, state, cache, head) {
  const {position,normal}=geometry.attributes;
  let pair=cache.get(position);
  if(!pair) {
    const {skin,offsets,eyes}=state;
    const count=position.count, indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    const coords=new Float32Array(6), bits=new Uint32Array(coords.buffer);
    let corrected=false,missing=0;
    for(let i=0;i<count;i++) {
      for(let k=0;k<3;k++) {
        coords[k]=position.array[3*i+k];
        coords[k+3]=normal.array[3*i+k];
      }
      let low=2166136261, high=0;
      for(let k=0;k<6;k++) {
        low=Math.imul(low^bits[k],16777619);
        high=Math.imul(high+(bits[k]>>>0),0x9e3779b1);
        high^=high>>>15;
      }
      const key=(low>>>0)+(high&65535)*4294967296;
      const at=offsets.get(key), eye=eyes.get(key);
      if(eye) {
        position.setXYZ(i,eye[1],eye[2],eye[3]);
        corrected=true;
      }
      if(at===undefined) {
        // A new separate hair mesh can still follow the head as a rigid part.
        indices[4*i]=head;
        weights[4*i]=1;
        missing++;
        continue;
      }
      let total=0;
      for(let k=0;k<4;k++) {
        indices[4*i+k]=skin.getUint16(at+4+2*k,true);
        total+=weights[4*i+k]=skin.getUint8(at+12+k);
      }
      for(let k=0;k<4;k++) weights[4*i+k]/=total;
    }
    if(corrected) position.needsUpdate=true;
    pair={index:new T.BufferAttribute(indices,4),weight:new T.BufferAttribute(weights,4),missing};
    cache.set(position,pair);
  }
  geometry.setAttribute('skinIndex',pair.index);
  geometry.setAttribute('skinWeight',pair.weight);
  geometry.userData.unmatched=pair.missing;
}

// Each channel stores keys [t, x, y, z] or [t, x, y, z, w] with time in ms.
function sample(track,ms,out,other=null) {
  const stride=other?5:4;
  let a=0,b=track.length-stride;
  while(b-a>stride) {
    const mid=Math.floor((a+b)/(2*stride))*stride;
    if(track[mid]<=ms) a=mid; else b=mid;
  }
  out.fromArray(track,a+1);
  if(other) out.normalize();
  if(ms<=track[a] || track[b]<=track[a]) return;
  const u=Math.min(1,(ms-track[a])/(track[b]-track[a]));
  if(other) out.slerp(other.fromArray(track,b+1).normalize(),u);
  else {
    out.x+=(track[b+1]-out.x)*u;
    out.y+=(track[b+2]-out.y)*u;
    out.z+=(track[b+3]-out.z)*u;
  }
}

export async function createMotion(character,body,signal,pending=null) {
  const state=await (pending||animationData(character.id,signal));
  signal?.throwIfAborted();
  const {data}=state;
  state.eyes=new Map(data.eyes.map(e=>[e[0],e]));
  const list=clips=>Object.entries(clips).filter(([id])=>id!=='grip')
    .map(([id,c])=>({id,name:c.name,duration:c.duration/1000}));
  const actions=list(data.clips);
  const uprightActions=data.upright?list({...data.clips,...data.upright.clips}):null;
  function getActions(upright=false) {
    // A stale asset bundle must not silently show the default stance.
    if(upright && !uprightActions) throw Error('缺少直背动作数据');
    return upright?uprightActions:actions;
  }
  const bones=data.bones.map(()=>new T.Bone());
  const skeleton=new T.Skeleton(bones);
  const head=data.points[11][0];
  const bound=new WeakMap(), skinCache=new WeakMap();
  let disposed=false;
  const translations=new T.Vector3(),scales=new T.Vector3(),rotation=new T.Quaternion(),next=new T.Quaternion();
  function makePivots(coords,offset) {
    const pivots=coords.map(b=>new T.Vector3().fromArray(b,offset));
    const pivotInv=pivots.map(p=>new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z));
    return {pivots,pivotInv};
  }
  const base=makePivots(data.bones,2);
  const alternate=data.upright&&makePivots(data.upright.pivots,0);

  function bind(root,partIds=[]) {
    if(bound.has(root)) return bound.get(root);
    const rigid=[], meshes=[];
    root.traverse(o=>{if(o.isMesh) meshes.push(o)});
    for(const o of meshes) {
      const point=partIds[o.userData.index];
      if(point!=null && data.points[point]) {
        o.matrixAutoUpdate=false;
        rigid.push([o,bones[data.points[point][0]]]);
      } else {
        bindGeometry(o.geometry,state,skinCache,head);
        const mesh=new T.SkinnedMesh(o.geometry,o.material);
        mesh.name=o.name;
        mesh.userData=o.userData;
        mesh.visible=o.visible;
        mesh.frustumCulled=false;
        mesh.bindMode=T.DetachedBindMode;
        mesh.bind(skeleton,new T.Matrix4());
        const parent=o.parent;
        parent.children[parent.children.indexOf(o)]=mesh;
        mesh.parent=parent;
        o.parent=null;
      }
    }
    bound.set(root,rigid);
    return rigid;
  }
  bind(body);

  // M2 vertices are already in model space. Each bone matrix rotates/scales
  // about its pivot, then composes with its parent's model-space transform.
  const order=[],visited=new Set();
  function visit(i) {
    if(i<0 || visited.has(i)) return;
    visited.add(i);
    visit(data.bones[i][0]);
    order.push(i);
  }
  bones.forEach((_,i)=>visit(i));
  const anchors=new Map(Object.entries(data.points).map(([id,[i,x,y,z]])=>[
    Number(id),{bone:bones[i],offset:new T.Matrix4().makeTranslation(x,y,z),pose:new T.Matrix4()}
  ]));
  function attachment(point) {
    const a=anchors.get(point);
    return a ? a.pose.multiplyMatrices(a.bone.matrixWorld,a.offset) : null;
  }
  function apply(seconds,action='stand',extras=[],upright=false) {
    if(disposed) return;
    const right=extras.some(e=>e.point===1), left=extras.some(e=>e.point===2);
    const override=upright && data.upright?.clips[action];
    const {pivots,pivotInv}=override?alternate:base;
    const stand=override?data.upright.clips.stand:data.clips.stand;
    const clip=override||data.clips[action]||stand;
    const grip=data.clips.grip;
    const ms=Math.max(0,seconds*1000)%clip.duration;
    for(const i of order) {
      const [parent,id]=data.bones[i], bone=bones[i];
      const closed=(right && id>=8 && id<=12)||(left && id>=13 && id<=17);
      const [t,r,s]=(closed?grip:clip).tracks[i]||stand.tracks[i];
      const time=closed?0:ms;
      if(t) sample(t,time,translations); else translations.set(0,0,0);
      if(r) sample(r,time,rotation,next); else rotation.identity();
      if(s) sample(s,time,scales);
      else if(stand.tracks[i][2]) sample(stand.tracks[i][2],0,scales);
      else scales.set(1,1,1);
      bone.matrixWorld.compose(translations.add(pivots[i]),rotation,scales).multiply(pivotInv[i]);
      if(parent>=0) bone.matrixWorld.premultiply(bones[parent].matrixWorld);
    }
    for(const {id,root,point} of extras) {
      if(point!=null) {
        const matrix=attachment(point);
        root.visible=!!matrix;
        if(matrix) {
          root.matrixAutoUpdate=false;
          root.matrix.copy(matrix);
          root.matrixWorldNeedsUpdate=true;
        }
      } else {
        // Accessory GLBs already have bind-position offsets. Only apply the
        // bone delta. The two shoulders are separate groups, not a single rig.
        for(const [mesh,bone] of bind(root,data.parts[id])) {
          mesh.matrix.copy(bone.matrixWorld);
          mesh.matrixWorldNeedsUpdate=true;
        }
      }
    }
  }
  function dispose() {
    if(disposed) return;
    disposed=true;
    signal?.removeEventListener('abort',dispose);
    skeleton.dispose();
    state.offsets.clear();
    state.eyes.clear();
  }
  signal?.addEventListener('abort',dispose,{once:true});
  return {actions,getActions,hasUpright:!!uprightActions,apply,attachment,dispose};
}
