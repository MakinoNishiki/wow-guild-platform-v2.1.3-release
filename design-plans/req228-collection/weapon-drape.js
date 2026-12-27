// BUG-190. Only the weighted vertices of audited, free-hanging joints are
// deformed. The blade, shaft and mounting points remain in the bind pose.
// Each joint rotates about its original pivot. The last rigid charm follows
// its whole joint instead of being bent along its length.
export function bindWeaponDrape(T,id,model,fxRoot,point){
  const data=model?.userData?.wbTies;
  if(!data||data.id!==Number(id)||!Array.isArray(data.c)||!data.c.length)return;
  const V=()=>new T.Vector3();
  const groups=fxRoot?.children.filter(g=>+g.userData.appearance===+id&&
    (point==null||g.userData.point==null||g.userData.point===point))||[];
  const layers=groups.length===1?groups[0].children.filter(g=>g.isMesh&&!g.userData.previewParticle):[];
  const bases=new Map(),dirty=new Set(),seen=new Map();
  model.traverse(o=>{
    const a=o.geometry?.attributes;
    if(!o.isMesh||a?.position?.count!==data.n)return;
    if(!bases.has(a.position))bases.set(a.position,a.normal);
  });
  if(!bases.size)return;
  const chains=data.c.map(c=>{
    const joints=c.p.map(p=>({p:V().fromArray(p),anchor:V(),q:new T.Quaternion()}));
    const direction=V().fromArray(c.d).normalize(),targets=[];
    function collect(position,normal,runs){
      const stride=2+joints.length;
      if(runs.length%stride)return;
      const rows=[];
      for(let i=0;i<runs.length;i+=stride){
        const start=runs[i],end=start+runs[i+1];
        if(start<0||end>position.count)return;
        const weights=runs.slice(i+2,i+stride).map(n=>n/255),rest=1-weights.reduce((s,w)=>s+w,0);
        for(let j=start;j<end;j++){
          rows.push({j,weights,rest,p:V().fromBufferAttribute(position,j),n:normal?V().fromBufferAttribute(normal,j):null});
        }
      }
      if(!rows.length)return;
      targets.push({position,normal,rows});
      dirty.add(position);
      if(normal)dirty.add(normal);
    }
    for(const [p,n] of bases)collect(p,n,c.v);
    for(const [idx,count,indices,w] of c.f||[]){
      const g=layers[idx]?.geometry;
      if(g?.attributes?.position?.count===count&&g.index?.count===indices)collect(g.attributes.position,null,w);
    }
    return {joints,direction,targets,side:c.side};
  });
  for(const o of [...layers]){
    if(dirty.has(o.geometry?.attributes?.position)){seen.set(o,o.frustumCulled);o.frustumCulled=false;}
  }
  const inv=new T.Matrix4(),down=V(),prev=V(),goal=V(),temp=V(),out=V(),norm=V(),turn=new T.Quaternion();
  let disposed=false;
  function mark(){for(const attr of dirty)attr.needsUpdate=true;}
  function update(matrix){
    if(disposed||!matrix)return;
    down.set(0,-1,0).transformDirection(inv.copy(matrix).invert());
    if(down.lengthSq()<.99||down.distanceToSquared(prev)<1e-9)return;
    prev.copy(down);
    for(const {direction,joints,targets,side} of chains){
      goal.copy(down);
      if(side){
        // Opposing chains take different paths around the rigid staff.
        const separation=(1-Math.max(0,down.dot(direction)))*side;
        goal.x-=.16*separation;goal.z+=.29*separation;
        goal.normalize();
      }
      const angle=Math.acos(T.MathUtils.clamp(direction.dot(goal),-1,1));
      turn.setFromUnitVectors(direction,goal);
      let parent;
      for(const [i,joint] of joints.entries()){
        const u=joints.length===1?1:i/(joints.length-1);
        const follow=side?.6+.36*u:.54+.34*u;
        joint.q.identity().slerp(turn,Math.min(follow,(1.05+.62*u)/(angle||1)));
        joint.anchor.copy(joint.p);
        if(parent)joint.anchor.sub(parent.p).applyQuaternion(parent.q).add(parent.anchor);
        parent=joint;
      }
      for(const {position,normal,rows} of targets)for(const {j,p,n,weights,rest} of rows){
        out.copy(p).multiplyScalar(rest);
        if(n)norm.copy(n).multiplyScalar(rest);
        for(let i=0;i<joints.length;i++){
          const weight=weights[i];
          if(!weight)continue;
          const joint=joints[i];
          temp.copy(p).sub(joint.p).applyQuaternion(joint.q).add(joint.anchor);
          out.addScaledVector(temp,weight);
          if(n)norm.addScaledVector(temp.copy(n).applyQuaternion(joint.q),weight);
        }
        position.setXYZ(j,out.x,out.y,out.z);
        if(n){norm.normalize();normal.setXYZ(j,norm.x,norm.y,norm.z);}
      }
    }
    mark();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const chain of chains)for(const {position,normal,rows} of chain.targets)for(const {j,p,n} of rows){
      position.setXYZ(j,p.x,p.y,p.z);
      if(n)normal.setXYZ(j,n.x,n.y,n.z);
    }
    for(const [o,v] of seen)o.frustumCulled=v;
    mark();
  }
  return {update,dispose};
}
