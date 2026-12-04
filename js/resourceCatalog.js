// REQ-221：公开发布目录与绑定单一读取口，失败时不能复活旧源码映射。
(() => {
  'use strict';
  let view=null,pending=null;
  let entries=new Map(),objects=new Map(),bindings=new Map();
  const key=(kind,id)=>kind+':'+id;
  function accept(next){
    if(!next||typeof next.managed!=='boolean')throw Error('资源目录格式无效');
    if(next.managed&&(!next.id||!Array.isArray(next.entries)||!Array.isArray(next.bindings)||!Array.isArray(next.objects)))throw Error('资源目录不完整');
    const previous=view?.id;
    const nextEntries=new Map(),nextObjects=new Map(),nextBindings=new Map();
    for(const entry of next.entries||[])nextEntries.set(key(entry.kind,entry.key),entry);
    for(const object of next.objects||[]){if(typeof object.url!=='string'||!object.url.startsWith('/static-resources/'))throw Error('资源网址不属于受控版本目录');nextObjects.set(object.id,object);}
    for(const binding of next.bindings||[]){const id=key(binding.kind,binding.key);if(!nextBindings.has(id))nextBindings.set(id,[]);nextBindings.get(id).push(binding);}
    entries=nextEntries;objects=nextObjects;bindings=nextBindings;
    view=next;
    if(previous!==next.id)window.dispatchEvent(new CustomEvent('resource-catalog-change',{detail:{id:next.id}}));
    return view;
  }
  async function load(force=false){
    if(pending)return pending;
    if(view&&!force)return view;
    pending=(async()=>{
      try{
        const response=await fetch('/api/resources/catalog',{cache:'no-cache',headers:view?.id?{'If-None-Match':'"'+view.id+':'+(view.generation||0)+'"'}:{}});
        if(response.status===304&&view)return view;
        if(!response.ok)throw Error('HTTP '+response.status);
        return accept(await response.json());
      }catch{
        window.dispatchEvent(new CustomEvent('resource-catalog-error'));
        if(view)return view;
        throw Error('资源目录暂时无法读取，请重试');
      }finally{pending=null;}
    })();
    return pending;
  }
  function slot(kind,id,name){
    const binding=(bindings.get(key(kind,id))||[]).find(b=>b.slot===name);
    if(!binding?.objectId)return null;
    const object=objects.get(binding.objectId);
    return object?{...object,options:binding.options||{},slot:name}:null;
  }
  function images(id){
    return (bindings.get(key('decor',id))||[]).filter(b=>['icon','preview','room','floor'].includes(b.slot)&&b.objectId)
      .map(b=>{const object=objects.get(b.objectId);return object?{...object,options:b.options||{},slot:b.slot}:null;}).filter(Boolean)
      .sort((a,b)=>(a.options.priority??10)-(b.options.priority??10));
  }
  window.ResourceCatalog={load,current:()=>view,managed:()=>view?.managed===true,
    rows:kind=>[...entries.values()].filter(e=>e.kind===kind),entry:(kind,id)=>entries.get(key(kind,id)),slot,images,
    model:id=>slot('decor',id,'model'),brand:id=>slot('brand',id,'image')};
})();
