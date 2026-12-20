(() => {
'use strict';
let actor='',name='',sdk;
async function session(){
 sdk ||=await CloudSync.init();
 return (await sdk?.auth.getSession())?.data?.session;
}
async function init(){
 const current=await session().catch(()=>null);
 actor=current?.user.id||'';
 window.__wbUid=actor||null; // 统计只认本次会话，离线草稿身份不可沿用。
 name=current?.user.user_metadata?.display_name||'攻略作者';
 try{
  // Only restore this tab's recovery namespace when the same cached account remains signed in.
  const last=sessionStorage.getItem('wb.guides.account');
  if(!sdk&&last&&last===JSON.parse(localStorage.getItem('wow_raid_supabase'))?.user?.id)actor=last;
  if(sdk)sessionStorage.setItem('wb.guides.account',actor);
 }catch{}
 window.addEventListener('storage',e=>{
  if(e.key==='wow_raid_supabase'&&(!e.newValue||JSON.parse(e.newValue)?.user?.id!==actor))location.reload();
 });
 sdk?.auth.onAuthStateChange?.((event,s)=>{
  if(['SIGNED_OUT','SIGNED_IN'].includes(event)&&(s?.user.id||'')!==actor)location.reload();
 });
}
async function request(action,input={},write=false){
 const headers={};
 if(actor&&!['catalog','references'].includes(action)){
  const s=await session();
  if(!s||s.user.id!==actor)throw Error('登录状态已变化，请重新登录后再同步。');
  headers.Authorization='Bearer '+s.access_token;
 }
 if(write)headers['Content-Type']='application/json';
 const url='/api/guides/'+action+(write?'':'?'+new URLSearchParams(input));
 const res=await fetch(url,{method:write?'POST':'GET',headers,cache:'no-store',body:write?JSON.stringify(input):undefined,signal:AbortSignal.timeout(20000)})
  .catch(()=>{throw Error('网络暂不可用，请稍后重试。');});
 if(res.ok&&action==='media')return res.blob();
 const data=await res.json();
 if(!res.ok)throw Object.assign(Error(data.message||'读取失败，请刷新重试。'),{status:res.status});
 return data;
}
const read=(action,input)=>request(action,input);
async function verify(action,input,receipt){
 const {id,folder,commentId}=input;
 if(action==='upload'){
  if(input.index+1<input.total)return receipt.next===input.index+1;
  return receipt.id===id&&(await read('media',{id})).size>0;
 }
 if(action==='withdraw'&&input.review)return !(await read('queue')).rows.some(r=>r.id===id&&r.hasPublic);
 if(action==='delete')return !(await read('drafts')).rows.some(r=>r.id===id);
 if(receipt.revision){
  const staff=['approve','publish','return','withdraw'].includes(action);
  const row=await read(staff&&input.review?'inspect':'work',{id});
  return row.revision===receipt.revision&&row.state===receipt.state;
 }
 if(['comment','uncomment'].includes(action)){
  const {comments}=await read('post',{id});
  return comments.some(c=>c.id===commentId)===(action==='comment');
 }
 if(action==='view'&&!actor)return !!(await read('post',{id})).article;
 const me=await read('mine');
 switch(action){
  case 'view':return me.history.includes(id);
  case 'like':case 'unlike':return me.likes.includes(id)===(action==='like');
  case 'move':return me.saved[id]===folder;
  case 'folder':return !me.folders.includes(folder)&&!Object.values(me.saved).includes(folder);
  case 'remove':return !me.saved[id];
  case 'forget':return !me.history.includes(id);
  case 'clear':return !me.history.length;
  case 'prefs':return JSON.stringify(me.prefs)===JSON.stringify(input.prefs);
 }
}
// Standalone guide routes use the same write → reload → verify rule as team cloudCrud.
async function cloudCrud(action,input={},event=action){
 try{
  const result=await request(action,input,true);
  if(!await verify(action,input,result)&&!await verify(action,input,result))throw Error('云端回读未确认，请刷新核对。');
  if(event&&!result.replayed&&(action!=='view'||result.recorded))GuideMetrics.count(event);
  return result;
 }catch(e){GuideMetrics.count(e.status===409?'conflict':'failure');throw e;}
}
const prefix=()=>'wb.guides.recovery.'+actor+'.';
const recovery={
 get(id){try{return JSON.parse(localStorage.getItem(prefix()+id));}catch{return null;}},
 put(record){try{localStorage.setItem(prefix()+record.id,JSON.stringify(record));return true;}catch{return false;}},
 clear(id){try{localStorage.removeItem(prefix()+id);}catch{}},
 list(){try{return Object.keys(localStorage).filter(k=>k.startsWith(prefix())).map(k=>this.get(k.slice(prefix().length))).filter(Boolean);}catch{return [];}}
};
// Flush a recovery copy even when the writer left the editor before the debounce fired.
async function flush(record){
 if(!record||!navigator.onLine)return;
 const {id,revision,doc}=record;
 await GuideMedia.sync(doc);
 const now=recovery.get(id);
 if(!now||now.updated!==record.updated)return;
 const result=await cloudCrud('save',{id,revision,doc:GuideEquipment.encode(doc)},revision?'auto':'create');
 if(recovery.get(id)?.updated===record.updated)recovery.clear(id);
 return result;
}
window.GuideClient={init,read,cloudCrud,recovery,flush,get actor(){return actor;},get name(){return name;}};
})();
