'use strict';
const $ = selector => document.querySelector(selector);
const base = 'https://wow.ddctl.com';
const key = 'wowbutler.req226.preview.v2';
const names = ['资源位 A','资源位 B','资源位 C'];
const realms = {all:'全部',forever:'无限服',retail:'正式服'};
function esc(value){return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function read(store,k,defaultValue){try{return JSON.parse(store.getItem(k))??defaultValue}catch{return defaultValue}}
function seed(){
  const now=Date.now(), make=(id,name,slot,target,img,live)=>{
    const draft={name,slot,target,img,notes:'',start:now-86400000,end:now+30*86400000,kind:'自营推荐'};
    return {id,draft,live:live?{...draft}:null,published:live?now:0};
  };
  const result = {weights:[90,60,30],items:[
    make('trial','雾中的车辙',0,'/trial/','../req175-trial/road.png',true),
    make('news','官方蓝帖',1,'/blue-news/','../req175-trial/scene-3.webp',true),
    make('partner','重返艾泽拉斯',2,'https://wow.blizzard.cn/','../req175-trial/scene-2.webp',true),
    make('font','字体管理器',2,'/font-manager/','../req175-trial/scene-2.webp',false)
  ]};
  const partner=result.items.find(row=>row.id==='partner');
  partner.draft.kind=partner.live.kind='商务合作';
  return result;
}
function readPlacements(){
  const stored=read(localStorage,key,null);
  if(!stored)return seed();
  // Older reviews used another title on the bundled news campaign.
  const news=stored.items.find(row=>row.id==='news');
  for(const version of [news?.draft,news?.live]){
    if(version && ['蓝帖资讯','双服蓝帖资讯','官方蓝帖资讯'].includes(version.name) && version.target==='/blue-news/')version.name='官方蓝帖';
  }
  return stored;
}
let db=readPlacements();
let reviewRole=read(sessionStorage,'226-role','admin');
let privileged=reviewRole==='admin';
const params=new URL(location.href).searchParams;
const view=params.get('view')||'home';
const notice=message=>{const node=$('#notice');node.textContent=message;node.hidden=false;clearTimeout(notice.timer);notice.timer=setTimeout(()=>node.hidden=true,3800)};
function persist(next){try{localStorage.setItem(key,JSON.stringify(next));db=next;return true}catch{notice('浏览器存储空间不足或不可用。请换用更小的图片后再保存。');return false}}
function change(apply){const next=structuredClone(db);apply(next);return persist(next)}
function validTarget(raw){
  if(typeof raw!=='string'||!raw||/[\s\\\u0000-\u001f]/.test(raw))return false;
  if(!(raw.startsWith('/')&&!raw.startsWith('//'))&&!/^https:\/\//i.test(raw))return false;
  try{const u=new URL(raw,base);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
}
function target(raw){
  if(!validTarget(raw))return '';
  const u=new URL(raw,base);
  if(u.origin===base && /^\/blue-news\/?$/.test(u.pathname))return 'reader.html';
  return u.href;
}
function a(label,url){return '<a href="'+esc(url)+'">'+esc(label)+'</a>'}
const status=(r,now=Date.now())=>!r.live?'未发布':now<r.live.start?'已排期':now>=r.live.end?'已到期':'展示中';
const dirty=r=>r.live && JSON.stringify(r.draft)!==JSON.stringify(r.live);
function winners(now=Date.now()){
  const order=db.items.filter(r=>status(r,now)==='展示中').sort((a,b)=>b.published-a.published || a.id.localeCompare(b.id));
  return slotOrder().map(slot=>order.find(r=>r.live.slot===slot)).filter(Boolean);
}
const stamp=ms=>new Date(ms).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function admin(){
 if(!privileged){$('#content').innerHTML='<h1>需要网站超管权限</h1><p>'+a('返回首页','index.html')+'</p>';return}
 const section=params.get('section')||'banners';
 if(section==='modules')drawModuleSettings();
 else if(section==='reports')drawReports();
 else if(section==='analytics')drawSiteAnalytics();
 else if(section==='library'||section==='data')drawExistingAdmin(section);
 else drawSchedule();
 mountAdminNav(section);
}
function cmd(action,r,label){return '<button data-action="'+action+'" data-id="'+esc(r.id)+'">'+label+'</button>'}
function localTime(ms){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function field(label,html){return '<label class="field">'+label+html+'</label>'}
function form(r){
 const now=Date.now(),d=r?.draft||{name:'',slot:slotOrder()[0],target:'',notes:'',kind:'自营推荐',start:now,end:now+7*86400000,img:''};
 const el=$('#editor');let img=d.img,uploading=false,uploadToken=0;
 el.innerHTML='<form id="campaignForm"><div class="heading"><h2>'+(r?'编辑广告':'创建广告')+'</h2><button type="button" data-close aria-label="关闭">×</button></div>'+field('广告名称','<input name="name" maxlength="72" required value="'+esc(d.name)+'">')+'<div class="pair">'+field('投放位置','<select name="slot">'+slotOrder().map((slot,i)=>'<option value="'+slot+'" '+(slot===d.slot?'selected':'')+'>'+names[i]+'</option>').join('')+'</select>')+field('推广类型','<select name="kind"><option value="自营推荐">自营推荐</option><option '+(d.kind==='商务合作'?'selected':'')+'>商务合作</option></select>')+'</div><div class="pair">'+field('开始时间（本机）','<input type="datetime-local" required name="start" value="'+localTime(d.start)+'">')+field('结束时间（本机）','<input type="datetime-local" required name="end" value="'+localTime(d.end)+'">')+'</div>'+field('跳转链接','<input required name="target" placeholder="/blue-news/ 或 https://…" value="'+esc(d.target)+'">')+field('横幅素材 · PNG / JPG / WebP，最多 1 MB','<input name="image" type="file" accept="image/png,image/jpeg,image/webp">')+'<img class="previewImage" alt="当前素材" '+(img?'src="'+esc(img)+'"':'hidden')+'>'+field('内部备注','<textarea name="notes" maxlength="600">'+esc(d.notes)+'</textarea>')+'<p role="alert" id="error"></p><div class="actions"><button class="primary" type="submit">保存草稿</button><button type="button" data-close>取消</button></div></form>';
 el.showModal();const f=$('#campaignForm'),err=$('#error'),save=f.querySelector('[type=submit]');
 function updateKindLabel(){
   const raw=f.elements.target.value.trim();
   const external=validTarget(raw) && new URL(raw,base).origin!==base;
   f.elements.kind.options[0].textContent=external?'站外推荐':'自营推荐';
 }
 f.elements.target.oninput=updateKindLabel;
 updateKindLabel();
 f.elements.image.onchange=async()=>{
   const token=++uploadToken,file=f.elements.image.files[0];if(!file)return;
   err.textContent='';img='';$('.previewImage').hidden=true;
   try{
     uploading=true;save.disabled=true;
     if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>1048576)throw Error('请使用 1 MB 以内的 PNG、JPG 或 WebP 图片。');
     const bitmap=await createImageBitmap(file);bitmap.close();
     const result=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
     if(token!==uploadToken)return;img=result;const preview=el.querySelector('.previewImage');preview.src=img;preview.hidden=false;
   }catch{if(token===uploadToken)err.textContent='图片读取失败，请重新选择 1 MB 以内的 PNG、JPG 或 WebP。'}finally{if(token===uploadToken){uploading=false;save.disabled=false}}
 };
 f.onsubmit=e=>{
   e.preventDefault();const fd=new FormData(f);const name=fd.get('name').trim(),start=new Date(fd.get('start')).getTime(),end=new Date(fd.get('end')).getTime(),raw=fd.get('target').trim();
   if(!name||!validTarget(raw)||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!img||uploading){err.textContent='请填写广告名、有效站内路径或 HTTPS 链接、先后有序的时间和可读取的素材。';return}
   const draft={name,slot:Number(fd.get('slot')),target:raw,img,notes:fd.get('notes'),kind:fd.get('kind'),start,end};
   if(change(n=>{if(r)n.items.find(x=>x.id===r.id).draft=draft;else n.items.unshift({id:crypto.randomUUID(),draft,live:null,published:0})})){el.close();admin();notice('草稿已保存')}
 };
}
function action(type,id){
 if(!privileged)return;
 if(type==='new'){form(null);return}
 const r=db.items.find(x=>x.id===id);if(!r)return;
 if(type==='edit'){form(r);return}
 if(type==='publish'&&r.draft.end<=Date.now()){notice('该草稿已到期，请先调整时间。');return}
 if(type==='delete'&&!confirm('删除「'+r.draft.name+'」？首页会移除此广告。'))return;
 if(type==='publish'&&r.live&&r.draft.start>Date.now()&&!confirm('未来稿发布后将替换当前版本，排期开始前由其他有效推广补位。继续发布？'))return;
 const ok=change(n=>{const row=n.items.find(x=>x.id===id);if(type==='publish'){row.live={...row.draft};row.published=Date.now()}if(type==='withdraw')row.live=null;if(type==='delete')n.items=n.items.filter(x=>x.id!==id)});
 if(ok){admin();notice(type==='delete'?'广告已删除':type==='withdraw'?'已撤下':status(db.items.find(x=>x.id===id))==='已排期'?'已排期，将在开始时间上线':'已发布，可前往首页查看')}
}
function show(){
  drawMast();
  if(view==='admin') admin();
  else if(view==='house') drawHouse();
  else if(view==='feedback') $('#content').innerHTML='<h1>问题反馈</h1><section class="panel section"><h2>魔兽管家用户群</h2><img src="../../assets/qq-group-qr.png" width="180" alt="魔兽管家用户群二维码"></section>';
  else home();
}
$('#identity').onchange=e=>{reviewRole=e.target.value;privileged=reviewRole==='admin';sessionStorage.setItem('226-role',JSON.stringify(e.target.value));show()};
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(button?.hasAttribute('data-close'))$('#editor').close();
 if(button?.dataset.action)action(button.dataset.action,button.dataset.id);
 for(const m of document.querySelectorAll('.bar details[open]'))if(!m.contains(e.target))m.open=false;
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){for(const m of document.querySelectorAll('.bar details[open]')){m.open=false;m.querySelector('summary').focus()}}});
if(view!=='article')document.title=({admin:params.get('section')==='modules'?'首页功能卡':'首页资源位',house:'家宅房屋',news:'官方蓝帖',home:'首页'}[view]||'首页')+' · 魔兽管家交互小样';
if (!localStorage.getItem(key)) persist(db);
show();
let clockState=db.items.map(r=>status(r)).join();
setInterval(()=>{const signature=db.items.map(r=>status(r)).join();if(signature!==clockState){clockState=signature;if(view==='home')home();if(view==='admin'&&(!params.has('section')||params.get('section')==='banners')&&!$('#editor').open&&!document.querySelector('.is-dragging'))admin()}},1000);
addEventListener('storage',e=>{if(e.key===key){db=readPlacements();if(view==='home')home();if(view==='admin'&&(!params.has('section')||params.get('section')==='banners')&&!$('#editor').open)admin()}});
addEventListener('pageshow',()=>{db=readPlacements();if(view==='home')home();if(view==='admin')admin()});
