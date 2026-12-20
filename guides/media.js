(() => {
'use strict';
const urls=new Map(), valid=k=>/^photo-[a-z0-9-]{10,55}$/.test(k);
let connection;
function open(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const r=indexedDB.open('wb-guide-author-images-v1',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('photos');
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(r.error);
 });
 return connection;
}
async function access(k,file){
 k=GuideClient.actor+":"+k;
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('photos',file?'readwrite':'readonly');
  const store=tx.objectStore('photos'),r=file?store.put(file,k):store.get(k);
  tx.oncomplete=()=>resolve(r.result);
  tx.onabort=tx.onerror=()=>reject(tx.error);
 });
}
async function add(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片。');
 if(file.size>5*1024*1024)throw Error('单张图片不能超过 5 MB。');
 const img=await createImageBitmap(file).catch(()=>null);
 if(!img)throw Error('无法读取这张图片，请换一张。');
 const {width,height}=img;img.close();
 if(width*height>24000000)throw Error('图片超过 2400 万像素，请先缩小。');
 const id='photo-'+crypto.randomUUID();
 await access(id,{file}).catch(()=>{throw Error('图片未保存，请检查浏览器存储空间。');});
 urls.set(id,URL.createObjectURL(file));
 return {id,width,height};
}

async function sync(doc){
 const photos=new Set([doc.cover]);
 for(const match of doc.rich.matchAll(/data-photo="([^"]+)"/g))photos.add(match[1]);
 for(const id of photos){
  if(!valid(id))continue;
  const item=await access(id);
  if(!item||item.uploaded)continue;
  const {file}=item,size=512*1024,total=Math.ceil(file.size/size);
  for(let index=0;index<total;index++){
   const part=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file.slice(index*size,(index+1)*size));
   });
   await GuideClient.cloudCrud('upload',{id,index,total,part},null);
  }
  await access(id,{file,uploaded:true});
 }
}
function hydrate(root){
 root.querySelectorAll('img[data-photo]').forEach(async el=>{
  const k=el.dataset.photo;
  if(!valid(k)||el.src.startsWith('blob:'))return;
  if(!el.closest('.compose-grid,.inspection')){
   if(!el.src)el.src='/api/guides/media?id='+k;
   return;
  }
  try{
   if(!urls.has(k)){
    const local=await access(k).catch(()=>null);
    const file=local?.file||await GuideClient.read('media',{id:k});
    if(!urls.has(k))urls.set(k,URL.createObjectURL(file));
   }
   if(el.dataset.photo===k)el.src=urls.get(k);
  }catch{el.alt='图片暂不可用';}
 });
}
function release(){urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();}
window.GuideMedia={add,hydrate,valid,sync,release};
})();
