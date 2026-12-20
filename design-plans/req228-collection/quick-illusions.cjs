'use strict';
const assert=require('node:assert/strict');

// Keep the approved pack for integrity checks and rollback. Each new chunk is
// a lossless projection onto the exact same part in the viewer's composite API.
function split(pack){
  const {build,weapon,illusions,deferred,textures}=pack;
  const used=new Set([weapon.texture]);
  function images(part,ids=new Set()){
    for(const layer of [...part.emitters,...part.meshes,...part.ribbons]){
      for(const id of [layer.texture,layer.texture2,layer.texture3,...(layer.masks||[])])if(id){
        assert(textures[id],'Missing texture '+id);
        used.add(id);
        ids.add(id);
      }
    }
    return Object.fromEntries([...ids].map(id=>[id,textures[id]]));
  }
  // Keep the default in the bootstrap so even a failed shared link can
  // recover locally. Also prevents a retry loop when offline.
  const initial=illusions.find(fx=>fx.id===4);
  assert(initial&&textures[weapon.texture]);
  const first={build,weapon,textures:images(initial,new Set([weapon.texture])),illusions:[initial],deferred:[...deferred]};
  const paths=new Map();
  for(const part of illusions){
    if(part===initial)continue;
    const {id,name,visualId,modelId}=part;
    const head={id,name,visualId,kitId:0,models:[modelId]};
    first.deferred.push(head);
    paths.set('illusions/fx-'+id+'.json',{build,...head,parts:[part],textures:images(part)});
  }
  assert.equal(used.size,Object.keys(textures).length,'Unmapped texture dependency');
  assert.equal(new Set([initial.id,...first.deferred.map(f=>f.id)]).size,83);
  assert.equal(paths.size,32);
  paths.set('illusions/first.json',first);
  return paths;
}
module.exports={split};
