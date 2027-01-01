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
// One immutable export per art revision. Only the main mannequin and single
// item preview use it. The room still requests every body and every effect.
const LOOK='f47f9731043f3da25fc252e78678f658e342d19c6bedd494f8d925044ce1c41d';
const CATALOG='0f358475e8824a4ae866deb511d6dc10e375e58c01fa68872934974db200610f';
const HUMAN='0874ef12556d77b1d08f7687a7c0b81de2eff712c5cfb0ee474b4c4af54ee36d';
const lookPath='wardrobe/quick/look-'+LOOK.slice(0,12)+'/';
async function checkedFile(name,hash,signal){
  if(!globalThis.crypto?.subtle)throw Error('无法核对预览资源');
  const res=await fetch(asset(lookPath+name),{signal});
  if(res.status!==200)throw Error('预览资源暂不可用');
  const bytes=await res.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(!digest.every((b,i)=>b===Number.parseInt(hash.slice(2*i,2*i+2),16)))throw Error('预览资源版本不匹配');
  return bytes;
}
const decode=bytes=>JSON.parse(new TextDecoder().decode(bytes));
export async function catalogData(){
  try{return decode(await checkedFile('catalog.json',CATALOG,AbortSignal.timeout(20000)))}
  catch{
    const res=await fetch(asset('catalog.json'));
    if(!res.ok)throw Error('缺少图鉴索引');
    return res.json();
  }
}
// Keep just the verified source bytes (699 kB) for the next item. Each
// renderer owns its parsed model, typed arrays, materials and disposal.
let bodyBytes;
export async function mannequin(signal){
  signal.throwIfAborted();
  if(bodyBytes)return bodyBytes.slice(0);
  try{
    const bytes=await checkedFile('1-0.glb',HUMAN,AbortSignal.any([signal,AbortSignal.timeout(20000)]));
    signal.throwIfAborted();
    bodyBytes=bytes;
    return bytes.slice(0);
  }catch{
    signal.throwIfAborted();
    const res=await fetch(asset('wardrobe/assets/1-0.glb'),{signal});
    if(!res.ok)throw Error('体型暂不可用');
    return res.arrayBuffer();
  }
}
// Share in-flight buckets, retain only a few parsed records across selections.
// A failed optional resource never prevents use of the original full indexes.
let manifest;
const buckets=new Map();
async function look(key){
  if(!expectedKeys?.has(String(key))||!Number.isSafeInteger(+key)||+key<=0)return null;
  const n=key%32;
  if(!buckets.has(n)){
    const task=(async()=>{
      const signal=AbortSignal.timeout(15000);
      manifest??=checkedFile('index.json',LOOK,signal).then(decode).catch(e=>{
        manifest=null;
        throw e;
      });
      const index=await manifest;
      if(index.version!==1||index.catalog!==CATALOG||index.body!==HUMAN||index.parts?.length!==32)
        throw Error('外观目录版本不匹配');
      const part=decode(await checkedFile('part-'+n+'.json',index.parts[n],signal));
      if(part.body?.id!=='1-0'||!part.refs?.raid)throw Error('外观资料不完整');
      return part;
    })().catch(()=>{
      if(buckets.get(n)===task)buckets.delete(n);
      return null;
    });
    if(buckets.size>=4)buckets.delete(buckets.keys().next().value);
    buckets.set(n,task);
  }
  const part=await buckets.get(n);
  return part?.refs.raid[key]?part:null;
}
export async function itemEffects(key,pending){
  return await (pending||look(key))||effects();
}
export function warmLook(key){
  // Return this selection's promise, including a failed prefetch. A retry is
  // only for the next user selection, never two attempts on the critical path.
  return look(key);
}
export async function garmentData(preview,key,pending){
  const part=await (pending||look(key));
  if(part&&[key,part.defaults.shirt,part.defaults.pants].every(id=>part.items[id]&&part.body.equipment[id])){
    return [part,part,part.body];
  }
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
