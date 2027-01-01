// Gallery only. Share immutable responses within the page. The room mutates
// its picker, so it always receives a new copy of the menu and hand list.
// Static files live at the module's address (/collection/), even when the
// current page is /library/collection/. Keep the bundle together on cutover.
export const asset=file=>new URL(file+'?v=20261227.5',import.meta.url).href;
const jobs=new Map();
let expectedKeys;
export function registerGear(rows) {
  expectedKeys=new Set(rows.flatMap(row=>row.variants.map(v=>String(v.key))));
}
function read(path) {
  if(!jobs.has(path)){
    const task=fetch(asset('wardrobe/'+path),{priority:'high'}).then(async res=>{
      if(!res.ok)throw Error('无法加载试穿资料 '+path);
      const value=await res.json();
      if(path==='quick/index.json'&&(!value?.items||value?.characters?.length!==52))throw Error('体型索引不完整');
      if(path==='effects/index.json'){
        // The poster renderer can start without the gallery. In that case
        // validate against its own catalog, not a previous release's count.
        if(!expectedKeys){
          const catalog=await fetch(asset('catalog.json'));
          if(!catalog.ok)throw Error('无法核对装备光效');
          registerGear((await catalog.json()).items);
        }
        const refs=value?.refs?.raid||{};
        if(!expectedKeys.size||Object.keys(refs).length!==expectedKeys.size||
            [...expectedKeys].some(k=>!refs[k]))throw Error('装备光效索引不完整');
      }
      return value;
    });
    jobs.set(path,task);
    task.catch(()=>jobs.delete(path));
  }
  return jobs.get(path);
}
function menu(){return read('quick/index.json')}
export function effects(){return read('effects/index.json')}
async function body(id,menuTask=menu()){
  if(!/^\d+-[01]$/.test(id))throw Error('无效的角色体型');
  const [index,full]=await Promise.all([menuTask,read('quick/'+id+'.json')]);
  const summary=index.characters.find(c=>c.id===id);
  if(full?.id!==id||!full.equipment||!summary||summary.available.length!==Object.keys(full.equipment).length||
     !summary.available.every(key=>full.equipment[key]&&index.items[key])){
    jobs.delete('quick/'+id+'.json');
    throw Error('角色装备与体型不匹配');
  }
  for(const [key,part] of Object.entries(full.equipment))part.slot=index.items[key].slot;
  return full;
}
export async function garmentData(preview){
  const menuTask=preview?preview().catch(menu):menu();
  const [index,layers,human]=await Promise.all([menuTask,effects(),body('1-0',menuTask)]);
  if(index.build!==layers.build)throw Error('装备特效索引不匹配');
  return [index,layers,human];
}
export const roomData={
  async index(){
    const index=structuredClone(await menu());
    for(const c of index.characters){
      c.equipment=Object.fromEntries(c.available.map(id=>[id,true]));
    }
    return index;
  },
  effects:async()=>structuredClone(await effects()),body
};
