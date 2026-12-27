// BUG-190. Relax only the free joints of reviewed head attachments.
// Angles are absolute offsets from each model's authored pose, in chain order.
// Keep the base of the two plumes upright and preserve rigid chain tips.
const pitch={
  82048:[40,110],78883:[42,42,42,102,102,102],82836:[21,21,83,83],
  64398:[11,50,84],79857:[5,14,58],73739:[26,62,98,117]
};

export function bindCrest(T,{id,root},fxRoot,rig,bodyId){
  const data=root.userData.wbTies;
  if(data?.type!=='crest')return;
  const angles=pitch[data.resource],attachment=rig.attachment(11);
  if(!attachment||angles?.length!==data.bones.length)return;
  const group=fxRoot?.children.find(o=>+o.userData.appearance===+id);
  const bases=[],targets=[],joints=new Map();
  root.traverse(o=>{if(o.isMesh)bases.push(o)});
  // A high shoulder line needs extra lift near the knot, while the
  // free end can still turn down once it clears the mane.
  const hunched=/^(6|28|22)-/.test(bodyId);
  const mane=/^(6|28)-0$/.test(bodyId);
  const highBack=hunched&&{
    82048:mane?[19,56]:[24,55],78883:mane?[-32,-32,-32,59,59,59]:[5,5,5,73,73,73],82836:[4,4,80,80],
    64398:[-7,21,70],79857:[2,8,58],73739:[16,34,51,72]
  }[data.resource];
  const scale=/^5-|^8-0$/.test(bodyId)?.72:1;
  for(const [i,[key,parent,x,y]] of data.bones.entries()){
    joints.set(key,{x,y,parent:joints.get(parent),angle:(highBack||angles)[i]*Math.PI/180*scale});
  }
  for(const [part,vertices,indices,ranges] of data.layers){
    const mesh=part<0?group?.children.find(m=>m.userData.layer===-1-part):bases[part];
    if(!mesh&&part<0&&!group)continue;
    const g=mesh?.geometry;
    if(!g||g.index?.count!==indices||g.attributes.position.count!==vertices)return;
    const {position,normal}=g.attributes,rows=[];
    // Mesh coordinates include the head pivot, light layers are already local.
    const [dx,dy]=part<0?[0,0]:data.bind;
    for(const [start,count,...weights] of ranges){
      const mix=[];
      for(let i=0;i<weights.length;i+=2){
        const joint=joints.get(weights[i]);
        if(!joint||start<0||start+count>vertices)return;
        mix.push({joint,w:weights[i+1]/255});
      }
      for(let i=start;i<start+count;i++)rows.push({i,mix,
        x:position.getX(i),y:position.getY(i),nx:normal?.getX(i),ny:normal?.getY(i),nz:normal?.getZ(i)});
    }
    targets.push({mesh,culled:mesh.frustumCulled,position,normal,rows,dx,dy});
  }
  if(!targets.length)return;
  const slope=m=>Math.atan2(m.elements[1],m.elements[0]);
  const rest=slope(attachment);
  let last;
  function apply(reset){
    const delta=T.MathUtils.clamp(slope(rig.attachment(11))-rest,-.32,.32);
    if(!reset&&last===delta)return;
    last=delta;
    for(const j of joints.values()){
      const {x,y,parent:p}=j;
      const a=j.angle-delta*Math.min(.8,j.angle*.62);
      j.c=Math.cos(a);j.s=Math.sin(a);
      j.tx=(p?p.c*x-p.s*y+p.tx:x)-j.c*x+j.s*y;
      j.ty=(p?p.s*x+p.c*y+p.ty:y)-j.s*x-j.c*y;
    }
    for(const {mesh,culled,position,normal,rows,dx,dy} of targets){
      mesh.frustumCulled=reset?culled:false;
      for(const {i,mix,x,y,nx,ny,nz} of rows){
        const u=x-dx,v=y-dy;
        let px=x,py=y,rx=nx,ry=ny;
        if(!reset)for(const {joint:j,w} of mix){
          px+=w*((j.c-1)*u-j.s*v+j.tx);
          py+=w*(j.s*u+(j.c-1)*v+j.ty);
          if(normal){
            rx+=w*((j.c-1)*nx-j.s*ny);
            ry+=w*(j.s*nx+(j.c-1)*ny);
          }
        }
        position.setXY(i,px,py);
        if(normal){
          const k=reset?1:1/(Math.hypot(rx,ry,nz)||1);
          normal.setXYZ(i,rx*k,ry*k,nz*k);
        }
      }
      position.needsUpdate=true;
      if(normal)normal.needsUpdate=true;
    }
  }
  return {update:()=>apply(false),dispose:()=>apply(true)};
}
