// 悟拳凝视, build 71586. Approximate a relaxed pose from the two cloth
// strips, without applying the hairstyle of one body to another.
const visors = new Set([1182639,1182640,1182641,1182642,1198980,1198981,1198982,1198983]);
export const hasRibbons = id => visors.has(+id);

// In all 33 authored heads, the last 85 vertices of the 3330-index section
// are weighted to the three cloth joints. UV islands and V rows survive the
// static export, including the reversed UVs on the separate flow layer.
function rows(T,mesh,glow){
  const {index,attributes:{position,normal,uv}}=mesh.geometry;
  if(!uv||!index||index.count!==(glow?480:3330))return;
  const last=glow?86:Math.max(...index.array);
  if(last>=position.count||last<84)return;
  const strips=[[],[]];
  // Flow vertices 0..2 belong to the knot, not the tails.
  for(let i=glow?3:last-84;i<=last;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const short=glow?u>.55065:u<.854;
    const [root,tip]=glow?(short?[.408588,.367487]:[.423383,.367862]):
      (short?[.274157,.991292]:[.016011,.984748]);
    const t=10*(v-root)/(tip-root),j=Math.round(t);
    if(!Number.isFinite(t)||j<0||j>10||Math.abs(t-j)>.002)return;
    const strip=strips[+short];
    (strip[j]??=[]).push({i,rest:new T.Vector3().fromBufferAttribute(position,i),
      n:normal&&new T.Vector3().fromBufferAttribute(normal,i)});
  }
  for(const strip of strips){
    if(strip.length!==11)return;
    // The short strip has a duplicated UV seam vertex on row 2.
    const seam=!glow&&strip===strips[1];
    for(let j=0;j<=10;j++)if(strip[j]?.length!==(j===0||(seam&&j===2)?5:j===10?1:4))return;
  }
  return {position,normal,strips};
}

// Approximate the shoulder / mane silhouette once on dressing. Only inspect
// visible vertices near the spine, never the horns, active weapon or arms.
// x is forward, y up, z lateral in the character's posed coordinates.
function backProfile(T,body,knot,length){
  const p=new T.Vector3(),seen=new Map(),bins=new Map();
  const bin=length/42;
  body.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    const {attributes:{position},index}=mesh.geometry;
    let used=seen.get(position);
    if(!used)seen.set(position,used=new Uint8Array(position.count));
    for(const i of index.array){
      if(used[i])continue;
      used[i]=1;
      mesh.getVertexPosition(i,p);
      if(!mesh.isSkinnedMesh)p.applyMatrix4(mesh.matrix);
      if(Math.abs(p.z-knot.z)>.17*length)continue;
      const x=(knot.x-p.x)/length,y=(p.y-knot.y)/length;
      if(x<.015||x>1.09||y< -1||y>.4)continue;
      const k=Math.ceil((knot.x-p.x)/bin);
      bins.set(k,Math.max(bins.get(k)??-Infinity,y));
    }
  });
  // A soft margin keeps the luminous material off the silhouette.
  const profile=[];
  for(const [k,y] of bins){
    for(const a of [0,.4,.8,1.2,Math.PI/2]){
      profile.push({x:(k/42+.04*Math.cos(a))*length,y:(y+.04*Math.sin(a))*length});
    }
  }
  return profile;
}

// Follow the upper tangent of the back until the tail can hang freely.
function clearBack(direction,profile,p){
  let slope=-Infinity;
  for(const q of profile){
    const run=q.x+p.x;
    if(run>0)slope=Math.max(slope,(q.y-p.y)/run);
  }
  if(slope===-Infinity||Math.atan2(direction.y,-direction.x)>=Math.atan(slope))return;
  const reach=Math.hypot(direction.x,direction.y)/Math.hypot(1,slope);
  direction.x=-reach;
  direction.y=slope*reach;
}

export function bindRibbons(T,extras,fx,rig,body){
  const item=extras.find(o=>hasRibbons(o.id));
  if(!item||!rig)return;
  let cloth;
  item.root.traverse(o=>{if(o.isMesh&&o.geometry.index?.count===3330)cloth=o});
  const part=fx?.root.children.find(o=>+o.userData.appearance===+item.id);
  const shell=part?.children.find(o=>o.geometry?.attributes.position?.count===87);
  const base=cloth&&rows(T,cloth,false),light=shell&&rows(T,shell,true);
  const attachment=rig.attachment(11);
  if(!base||!attachment||(shell&&!light))return;

  // The opaque mesh already includes attachment 11's bind translation.
  // Bring both surfaces into that same space before rotating their rings.
  const inverse=new T.Matrix4().copy(cloth.matrix).invert();
  const offset=new T.Vector3().setFromMatrixPosition(inverse.clone().multiply(attachment));
  const tails=base.strips.map((strip,side)=>{
    const centers=strip.map(row=>{
      const c=new T.Vector3();
      const unique=row.filter((v,i)=>row.findIndex(p=>p.rest.equals(v.rest))===i);
      for(const v of unique)c.add(v.rest);
      return c.divideScalar(unique.length);
    });
    const axis=centers[10].clone().sub(centers[0]).normalize();
    const lengths=centers.map((c,j)=>j?c.distanceTo(centers[j-1]):0);
    return {side,centers,axis,lengths};
  });
  const origin=tails[0].centers[0].clone().applyMatrix4(cloth.matrix);
  const length=tails[0].lengths.reduce((sum,l)=>sum+l,0);
  const profile=backProfile(T,body,origin,length);
  const directions=Array.from({length:10},()=>new T.Vector3());
  const twist=new T.Quaternion(),travel=new T.Vector3(),p=new T.Vector3();
  const down=new T.Vector3(),target=new T.Vector3(),center=new T.Vector3();
  const delta=new T.Vector3(),point=new T.Vector3();
  const bend=new T.Quaternion(),turn=new T.Quaternion();
  const layers=light?[base,light]:[base];
  function write(layer,v){
    layer.position.setXYZ(v.i,point.x,point.y,point.z);
    if(v.n){
      point.copy(v.n).applyQuaternion(turn);
      layer.normal.setXYZ(v.i,point.x,point.y,point.z);
    }
  }
  function publish(){
    for(const layer of layers){
      layer.position.needsUpdate=true;
      if(layer.normal)layer.normal.needsUpdate=true;
    }
  }
  function update(){
    // Follow gravity in HEAD space. Orbiting the camera never changes the pose.
    down.set(0,-1,0).transformDirection(inverse.copy(cloth.matrix).invert());
    origin.copy(tails[0].centers[0]).applyMatrix4(cloth.matrix);
    for(const {side,centers,axis,lengths} of tails){
      target.copy(down);
      target.z+=side?-.15:.14;
      bend.setFromUnitVectors(axis,target.normalize());
      center.copy(centers[0]);
      // The shorter, inner strip turns earlier. Integrate the tangent at
      // each interval midpoint to retain length, then rotate the cross section.
      const curve=t=>1-Math.pow(1-t,side?4.4:3.6)+.105*Math.sin(Math.PI*t)**2;
      const tangent=t=>{
        turn.identity().slerp(bend,curve(t));
        delta.copy(axis).applyQuaternion(turn);
        if(profile.length){
          travel.copy(delta).transformDirection(cloth.matrix);
          travel.z+= (side?-.1:.1)*Math.min(1,t*3);
          travel.normalize();
          clearBack(travel,profile,p.copy(center).applyMatrix4(cloth.matrix).sub(origin));
          delta.copy(travel).transformDirection(inverse);
        }
      };
      for(let j=1;j<=10;j++){
        tangent((j-.5)/10);
        directions[j-1].copy(delta);
        center.addScaledVector(delta,lengths[j]);
      }
      // Soften changes of direction from the low-poly shoulders. Renormalize
      // every interval so that smoothing never shortens the strip.
      center.copy(centers[0]);
      for(let j=1;j<=10;j++){
        const before=directions[Math.max(0,j-2)],current=directions[j-1],after=directions[Math.min(9,j)];
        delta.copy(current).multiplyScalar(2).add(before).add(after).normalize();
        center.addScaledVector(delta,lengths[j]);
        delta.add(after).normalize();
        const roll=(side?-.57:.65)*Math.sin(Math.PI*.074*j);
        turn.setFromUnitVectors(axis,delta).premultiply(twist.setFromAxisAngle(delta,roll));
        for(const layer of layers)for(const v of layer.strips[side][j]){
          point.copy(v.rest);
          if(layer===light)point.add(offset);
          point.sub(centers[j]).applyQuaternion(turn).add(center);
          if(layer===light)point.sub(offset);
          write(layer,v);
        }
      }
    }
    publish();
  }
  function dispose(){
    // The fitting room reuses the same cached GLB on re-equip.
    turn.identity();
    for(const layer of layers)for(const strip of layer.strips)for(const row of strip)for(const v of row){
      point.copy(v.rest);write(layer,v);
    }
    publish();
  }
  return {update,dispose};
}
