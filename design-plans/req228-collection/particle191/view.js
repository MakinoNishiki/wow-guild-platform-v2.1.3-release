// Retain the item mount, including left/right hand and asymmetric shoulders.
// Share the existing renderer, atlas sampling, animation clock and light switch.
import * as T from '/js/vendor/three-r180/three.module.js';
import {makeEmitter,makePose} from '../illusion-viewer.js?v=20261227.5';
import {makeGeometry} from '../illusion-geometry.js?v=20261227.5';

export async function prepareParticles(character,entries,raid,load,signal,context,root){
  const maps=new Map(),tasks=new Map(),parts=[];
  const group=new T.Group();
  group.name='equipment-particles';
  const center=[{position:[0,0,0],scale:1}];
  let closed=false;
  function dispose(){
    closed=true;
    group.removeFromParent();
    group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    for(const texture of maps.values()){
      texture.dispose();
      texture.image.close();
    }
    maps.clear();
  }
  function texture(id){
    if(!tasks.has(id))tasks.set(id,(async()=>{
      const img=await load('effects/t-'+id+'.webp');
      if(closed||signal.aborted)return;
      // ImageBitmap ignores UNPACK_FLIP_Y. Only flip this copy; the other
      // material passes share the original bitmap and use the opposite UVs.
      const pixels=await createImageBitmap(img,{imageOrientation:'flipY'});
      if(closed||signal.aborted){pixels.close();return}
      const map=new T.Texture(pixels);
      map.flipY=false;
      map.needsUpdate=true;
      maps.set(id,map);
    })());
    return tasks.get(id);
  }
  try{
    const rows=await Promise.all(entries.flatMap(({id,point})=>
      (raid[id]?.particles||[]).filter(r=>!r.bodies||r.bodies.includes(character.id)).map(async r=>{
        const source=await load('effects/'+r.file+'.json');
        if(!closed&&!signal.aborted)await Promise.all(source.textures.map(texture));
        return {point:r.point||point,source};
      })));
    if(signal.aborted||!rows.length){dispose();return}
    for(const {point,source} of rows){
      const pose=makePose(source.bones),anchors=source.anchors||center;
      const node=new T.Group(),updates=[];
      node.matrixAutoUpdate=false;group.add(node);
      function add({mesh,update}){
        mesh.traverse(v=>{v.userData.previewParticle=true});
        node.add(mesh);updates.push(update);
      }
      for(const e of source.emitters)add(makeEmitter(e,anchors,maps,pose));
      for(const obj of makeGeometry(source,anchors,maps,pose))add(obj);
      parts.push({node,point,updates});
    }
    root.add(group);
    return {count:parts.length,dispose,step(seconds,motion,enabled){
      group.visible=enabled;
      if(!enabled)return;
      for(const {node,point,updates} of parts){
        const m=motion?.attachment(point);
        node.visible=!!m;
        if(!m)continue;
        node.matrix.copy(m);node.matrixWorldNeedsUpdate=true;
        for(const advance of updates)advance(seconds);
      }
    }};
  }catch(error){dispose();throw error}
}