// Gallery previews use only one body and one look. The full wardrobe still
// loads its own 52-body menu and action set. Keep the full preview as fallback.
import {asset} from './quick.js?v=20270101.8';

const INDEX='179d80184fb47ce97215840089cd5475f2a22754d2f6f62e7cf5d07f211643b1';
const SOURCE='7cc839fb8f43fdc02b1f67a30b64869f8ec75dba6f2405e9ddd37bd51cd2cc91';
const MENU='0d144604b00914ca3b0c5d64a49d3318c6d32223c9f8766a89be29535a664510';
const BASE='a2501a1ec4e1f1bbc1837011b48120395bcd62744d1107663dc60c90e4e55da3';

// Shared small immutable assets survive a rapid change of selection. Never
// cache a failed fetch, a mutable skeleton, or every model viewed this session.
const common=new Map();
async function checked(name,sha,signal){
  if(!globalThis.crypto?.subtle)throw Error('无法验证动作数据');
  const res=await fetch(asset('wardrobe/quick/skin-v1/'+name),{signal,priority:'high'});
  if(!res.ok)throw Error('外观分片加载失败');
  const bytes=await res.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(!digest.every((b,i)=>b===Number.parseInt(sha.slice(2*i,2*i+2),16)))throw Error('外观分片校验失败');
  return bytes;
}
function shared(name,sha,decode){
  if(!common.has(name)){
    const job=checked(name,sha,AbortSignal.timeout(20000)).then(decode);
    common.set(name,job);
    job.catch(()=>common.delete(name));
  }
  return common.get(name);
}
const json=bytes=>JSON.parse(new TextDecoder().decode(bytes));
const inflate=bytes=>new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
function manifest(){
  return shared('index.json',INDEX,json).then(index=>{
    if(index.version!==1||index.id!=='1-0'||index.source!==SOURCE||index.base!==BASE||index.menu!==MENU)
      throw Error('动作分片版本不匹配');
    return index.models;
  });
}
export async function previewMenu(){
  const [,menu]=await Promise.all([manifest(),shared('menu.json',MENU,json)]);
  return menu;
}
export async function previewMotion(itemId,signal){
  const models=await manifest();
  signal.throwIfAborted();
  if(!Object.hasOwn(models,itemId))throw Error('此装备需要完整动作数据');
  const sha=models[itemId];
  if(sha!==null&&!/^[0-9a-f]{64}$/.test(sha))throw Error('动作分片索引错误');
  const [base,part]=await Promise.all([
    shared('base.bin',BASE,inflate),
    sha===null?null:checked('skin-'+sha+'.bin',sha,
      AbortSignal.any([signal,AbortSignal.timeout(20000)])).then(inflate)
  ]);
  signal.throwIfAborted();
  if(!part)return base;
  if(!part.byteLength||part.byteLength%18)throw Error('动作分片不完整');
  const bytes=new Uint8Array(base.byteLength+part.byteLength);
  bytes.set(new Uint8Array(base));
  bytes.set(new Uint8Array(part),base.byteLength);
  return bytes.buffer;
}
