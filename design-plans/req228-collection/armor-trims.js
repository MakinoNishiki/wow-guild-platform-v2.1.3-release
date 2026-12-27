// 美猴王流苏护肩 (271517). The original rigid shoulder and its glow
// stay unchanged. Both shoulder attachments carry six independent tassels.
export function bindTrims(T,id,root,fxRoot){
  const data=root?.userData?.wbTies;
  if(data?.type!=='tassels'||!Array.isArray(data.parts)||data.parts.length!==2)return;
  const meshes=[];
  root.traverse(o=>{if(o.isMesh)meshes.push(o)});
  const sides=[];
  for(const {part,vertices,indices,blocks} of data.parts){
    const mesh=meshes.find(o=>o.userData?.index===part)??meshes[part];
    const g=mesh?.geometry;
    if(!g||g.index?.count!==indices||g.attributes.position.count!==vertices||
        !Array.isArray(blocks)||blocks.length!==6)return;
    const {position,normal}=g.attributes;
    const tassels=[];
    for(const [first,count,x,y,z,dx,dy,dz] of blocks){
      if(!Number.isInteger(first)||first<0||count!==46||first+count>vertices||
          ![x,y,z,dx,dy,dz].every(Number.isFinite)||Math.hypot(dx,dy,dz)<.001)return;
      const pivot=new T.Vector3(x,y,z),axis=new T.Vector3(dx,dy,dz).normalize();
      const points=[];
      for(let i=first;i<first+count;i++){
        const rest=new T.Vector3().fromBufferAttribute(position,i);
        points.push({i,rest,offset:rest.clone().sub(pivot),
          n:normal&&new T.Vector3().fromBufferAttribute(normal,i)});
      }
      tassels.push({pivot,axis,points});
    }
    sides.push({mesh,position,normal,tassels});
  }
  const inverse=new T.Matrix4(),down=new T.Vector3(),p=new T.Vector3();
  const bend=new T.Quaternion(),turn=new T.Quaternion();
  function apply(reset){
    for(const {mesh,position,normal,tassels} of sides){
      // Work in bone space, independent of camera pan, zoom and orbit.
      down.set(0,-1,0).transformDirection(inverse.copy(mesh.matrix).invert());
      for(const {pivot,axis,points} of tassels){
        // Keep a little of the splay sculpted into the six cords. Limiting
        // the swing also keeps the inner strands clear of the upper arm.
        const angle=axis.angleTo(down);
        if(!reset){
          bend.setFromUnitVectors(axis,down);
          turn.identity().slerp(bend,Math.min(.62,.42/Math.max(.001,angle)));
        }
        for(const {i,rest,offset,n} of points){
          if(reset)p.copy(rest);
          else p.copy(offset).applyQuaternion(turn).add(pivot);
          position.setXYZ(i,p.x,p.y,p.z);
          if(n){
            p.copy(n);
            if(!reset)p.applyQuaternion(turn);
            normal.setXYZ(i,p.x,p.y,p.z);
          }
        }
      }
      position.needsUpdate=true;
      if(normal)normal.needsUpdate=true;
    }
  }
  return {update(){apply(false)},dispose(){apply(true)}};
}
