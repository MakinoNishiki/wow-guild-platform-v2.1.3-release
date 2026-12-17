// Local fit for the four hood colours on the two Worgen rigs. In these bodies
// the mane also closes the neck. Preserve its roots and all of the face.
const hood = new Set([1311835,1311836,1311837,1311838]);
const profiles = {
  '22-0': {count:618, x:-.15, width:.27, y:2.34, height:.26, depth:.089},
  '22-1': {count:845, x:-.25, width:.40, y:2.00, height:.37, depth:.053}
};
function smooth(x) {
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
}

// Run after skin binding. The rig looks up weights by unmodified coordinates.
// Undo before dressing another outfit, including when it uses the same mesh.
export function applyFit(body,sections,character,selection) {
  const profile=profiles[character.id];
  if(!profile||!selection.some(id=>hood.has(id))) return;
  const meshes=[];
  body.traverse(o=>{if(o.isMesh) meshes.push(o)});
  const matches=meshes.filter(o=>{
    const s=sections[o.userData.index];
    return s?.geo===0&&s.type===8;
  });
  if(matches.length!==1) return;
  const target=matches[0].geometry;
  const pos=target.attributes.position;
  if(!target.index||pos?.itemSize!==3||!pos.array) return;
  const mane=new Set(target.index.array);
  if(mane.size!==profile.count) return;
  // Different sections can refer to the same position buffer. Refuse to
  // deform any vertices also referenced by a different body part.
  for(const mesh of meshes) {
    const {geometry}=mesh;
    if(mesh===matches[0]||geometry.attributes.position.array!==pos.array) continue;
    if(!geometry.index||geometry.index.array.some(i=>mane.has(i))) return;
  }
  const changed=[];
  for(const i of mane) {
    const k=i*3, x=pos.array[k], y=pos.array[k+1];
    const weight=smooth((y-profile.y)/profile.height)*smooth((x-profile.x)/profile.width);
    if(!weight) continue;
    changed.push([k+1,y]);
    pos.array[k+1]=y-weight*profile.depth;
  }
  pos.needsUpdate=true;
  return ()=>{
    for(const [k,y] of changed) pos.array[k]=y;
    pos.needsUpdate=true;
  };
}
