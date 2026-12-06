// ---- REQ-221：统一网站超管后台，元数据写入统一经cloudCrud并回读 ----
(() => {
 'use strict';
 const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const slotNames={decor:{icon:'图标 / 主图',preview:'特殊预览图',room:'房型图',floor:'地板预览',model:'3D 模型'},font:{original:'字体原件',sample:'生成样张'},brand:{image:'水印图片'}};
 const viewerModule=new URL('decorModelViewer.js',document.currentScript.src);viewerModule.search=new URL(document.currentScript.src).search;
 let owner=null,epoch=0,forbidden=false,state=null,kind='decor',filter='',query='',page=0,editing=null,bindings=[],dirty=false,busy=false,timer=null,previewUrls=[],previewViewer=null,previewGeneration=0;
 const active=()=>!!owner&&window.CloudSync?.getCachedUser()?.id===owner&&window.MasterData?.isSuperadmin()&&!forbidden;
 const visible=()=>$('resourceAdminBody')?.closest('.page.active');
 const showMessage=message=>window.showToast?showToast(message,'info'):console.info(message);
 const status=e=>e.revision!==e.published_revision?(e.deleted?'待删除发布':'待发布'):(e.deleted?'已移除':'已发布');
 async function request(action,input,method){
  const requestEpoch=epoch,identity=CloudSync.getCachedUser()?.id,token=await CloudSync.getAccessToken();
  if(!identity||!token)throw Error('请登录后管理资源');
  const read=['state'].includes(action)||action.startsWith('jobs/')&&!action.endsWith('/retry')&&!action.endsWith('/cancel')||action.startsWith('objects/');
  const response=await fetch('/api/resources/admin/'+action,{method:method||(read?'GET':'POST'),headers:{Authorization:'Bearer '+token,...(method==='PUT'?{}:{'Content-Type':'application/json'})},...(read&&!method?{}:{body:method==='PUT'?input:JSON.stringify(input||{})})});
  if(requestEpoch!==epoch||identity!==CloudSync.getCachedUser()?.id)throw Error('账号或编辑状态已变化，本次旧请求结果已忽略');
  if(action.startsWith('objects/')&&response.ok)return response.blob();
  const value=await response.json();
  if(!response.ok){if(response.status===403){reset();forbidden=true;syncAccess();}throw Object.assign(Error(value.message||'资源请求失败'),{status:response.status});}
  return value;
 }
 const write=(operation,input)=>cloudCrud('resourceAdmin',operation,input,{renderFn:()=>{},silentError:true});
 async function readBack(payload){
  if(payload.operation==='references')return payload.receipt;
  if(payload.receipt?.id&&['uploads','releases'].includes(payload.operation)||payload.operation?.startsWith('uploads/')||payload.operation?.startsWith('jobs/')){
   const row=await request('jobs/'+payload.receipt.id);return {...row,chunkSize:payload.receipt.chunkSize};
  }
  const snapshot=await request('state');
  if(payload.operation==='entries/save'){
   const row=snapshot.entries.find(e=>e.kind===payload.kind&&e.key===payload.key);
   if(!row||row.revision!==payload.receipt.revision)throw Error('资料已更新，请保留输入后重新核对');
   if(JSON.stringify(row.data)!==JSON.stringify(payload.receipt.data))throw Error('资料回读不一致，请保留输入');
  }
  if(payload.operation==='entries/delete'){
   const row=snapshot.entries.find(e=>e.kind===payload.kind&&e.key===payload.key);
   if(!row?.deleted||row.revision!==payload.receipt.revision)throw Error('删除状态回读不一致');
  }
  if(payload.operation==='rollback'&&snapshot.activeRelease!==payload.receipt.id)throw Error('回退结果尚未确认');
  return snapshot;
 }
 function reset(){
  disposePreview();
  epoch++;state=null;editing=null;bindings=[];dirty=false;busy=false;clearTimeout(timer);timer=null;
  for(const url of previewUrls)URL.revokeObjectURL(url);previewUrls=[];
  if($('resourceEditorModal')?.classList.contains('show'))closeModal('resourceEditorModal');
  if($('resourceReleaseModal')?.classList.contains('show'))closeModal('resourceReleaseModal');
  $('resourceAdminBody')?.replaceChildren();
  $('raFields')?.replaceChildren();$('raSlots')?.replaceChildren();$('raReleaseBody')?.replaceChildren();
 }
 function syncAccess(){
  const user=CloudSync.getCachedUser(),next=user?.app_metadata?.role==='superadmin'?user.id:null;
  if(next!==owner){reset();owner=next;forbidden=false;}
  const button=$('resourcesTab');if(button)button.hidden=!active();
  if(forbidden&&$('resourceAdminBody')?.closest('#portalAdminBody'))$('resourceAdminBody').textContent='仅网站超管可管理素材与版本。';
  if(!active()&&$('page-resources')?.classList.contains('active')){iaSetHash('#/home');iaApplyRoute();}
 }
 function ensureModals(){
  if($('resourceEditorModal'))return;
  document.body.insertAdjacentHTML('beforeend',`<div class="modal-overlay" id="resourceEditorModal"><div class="modal"><div class="modal-header"><div class="modal-title" id="raEditorTitle">编辑资源</div><button class="btn" id="raEditorClose" type="button">关闭</button></div><form id="raForm"><div class="modal-body"><div class="ra-fields" id="raFields"></div><div class="ra-slots-header">资源绑定</div><p class="ra-help">选择已有资源或上传新文件。保存草稿后预览并发布，才会改变前台。</p><div id="raSlots" class="ra-slot-grid"></div><div id="raModelPreview"></div><p class="ra-form-error" id="raFormError" role="alert"></p></div><div class="modal-footer"><button class="btn" id="raEditorCancel" type="button">取消</button><button class="btn btn-primary" id="raSave" type="submit">保存草稿</button></div></form></div></div><div class="modal-overlay" id="resourceReleaseModal"><div class="modal"><div class="modal-header"><div class="modal-title" id="raReleaseTitle">发布前核对</div><button class="btn" id="raReleaseClose" type="button">返回</button></div><div class="modal-body" id="raReleaseBody"></div><div class="modal-footer"><button class="btn btn-primary" id="raReleaseConfirm" type="button">确认发布</button></div></div></div>`);
  $('raEditorClose').onclick=$('raEditorCancel').onclick=()=>requestCloseModal('resourceEditorModal');
  $('raReleaseClose').onclick=()=>requestCloseModal('resourceReleaseModal');
  $('resourceEditorModal').onclick=event=>{if(event.target===$('resourceEditorModal'))requestCloseModal('resourceEditorModal');};
  $('resourceReleaseModal').onclick=event=>{if(event.target===$('resourceReleaseModal'))requestCloseModal('resourceReleaseModal');};
  $('raForm').oninput=()=>{dirty=true;};$('raForm').onsubmit=save;
  for(const [id,title] of [['resourceEditorModal','raEditorTitle'],['resourceReleaseModal','raReleaseTitle']]){
   const dialog=$(id).querySelector('.modal');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby',title);dialog.tabIndex=-1;
   dialog.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const controls=[...dialog.querySelectorAll('button,input,select,textarea,[tabindex="0"]')].filter(el=>!el.disabled&&el.offsetParent);if(!controls.length)return;const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){last.focus();event.preventDefault();}else if(!event.shiftKey&&document.activeElement===last){first.focus();event.preventDefault();}});
  }
 }
 async function mount(){
  syncAccess();if(!active())return;ensureModals();const generation=epoch;
  $('resourceAdminBody').innerHTML='<div class="card ra-muted">正在读取资源资料…</div>';
  try{const next=await request('state');if(generation!==epoch||!active())return;state=next;render();schedule();}
  catch(error){if(generation!==epoch||!active())return;$('resourceAdminBody').innerHTML=`<div class="card"><p class="ra-error">${esc(error.message)}</p><button class="btn" id="raRetryLoad">重试</button></div>`;$('raRetryLoad').onclick=mount;}
 }
 async function refresh(){if(!visible())return;const generation=epoch;const next=await request('state');if(generation!==epoch||!active()||!visible())return;state=next;render();}
 function schedule(){clearTimeout(timer);if(!visible()||!active()||!state?.jobs.some(j=>['queued','processing','uploading'].includes(j.status)))return;timer=setTimeout(async()=>{try{await refresh();}catch{/* 已显示错误的操作保留输入，下一轮重试。 */}schedule();},2500);}
 function render(){
  if(!state||!active())return;
  const pending=state.entries.filter(e=>e.revision!==e.published_revision).length;
  const list=state.entries.filter(e=>e.kind===kind&&(!query||(e.data.name||e.data.n||'').includes(query)||e.key.includes(query))&&(!filter||status(e)===filter));
  const selected=list.slice(page*30,page*30+30);
  const body=$('resourceAdminBody');
  const title=body.closest('#portalAdminBody')?'':'<h1 data-page-heading="resources">资源管理</h1>';
  body.innerHTML=`<div class="ra-heading"><div>${title}<p class="ra-note">统一维护资料、图片与模型，预览确认后发布。</p></div><div class="ra-actions"><button class="btn" id="raHistory">版本记录</button><button class="btn btn-primary" id="raPublish">预览并发布（${pending}）</button></div></div><div class="ra-tools">${Object.entries({decor:'家具与房型',font:'字体',brand:'品牌水印'}).map(([key,label])=>`<button class="btn ${kind===key?'btn-primary':''}" data-ra-kind="${key}">${label}</button>`).join('')}<input class="form-input" id="raQuery" placeholder="搜索名称或业务编号" value="${esc(query)}"><select class="form-input" id="raFilter">${['','已发布','待发布','待删除发布','已移除'].map(value=>`<option ${filter===value?'selected':''} value="${value}">${value||'全部状态'}</option>`).join('')}</select><button class="btn btn-primary" id="raAdd">新增${kind==='decor'?'家具':kind==='font'?'字体':'槽位'}</button></div><div class="card"><table class="ra-table"><thead><tr><th style="width:27%">名称 / 业务编号</th><th style="width:24%">资源绑定</th><th>状态</th><th>修订</th><th style="width:180px">操作</th></tr></thead><tbody>${selected.map(entry=>{
   const links=state.bindings.filter(b=>b.kind===entry.kind&&b.key===entry.key&&b.objectId);
   return `<tr><td><strong>${esc(entry.data.name||entry.data.n)}</strong><small>${esc(entry.key)}</small></td><td>${links.map(b=>esc(slotNames[kind][b.slot]||b.slot)).join('、')||'未绑定'}</td><td class="ra-state ${status(entry)==='已发布'?'ra-ready':''}">${status(entry)}</td><td>${entry.revision}</td><td><button class="btn" data-ra-edit="${esc(entry.key)}">${entry.deleted?'恢复并编辑':'编辑'}</button><button class="btn" data-ra-delete="${esc(entry.key)}" ${entry.deleted?'disabled':''}>删除</button></td></tr>`;
  }).join('')||'<tr><td colspan="5" class="ra-muted">没有符合条件的资源</td></tr>'}</tbody></table><div class="ra-summary"><span>共 ${list.length} 条 · 活动版本 ${esc(state.activeRelease?.slice(0,8)||'尚未接管')}</span><span><button class="btn" id="raPrev" ${page?'':'disabled'}>上一页</button> ${page+1} <button class="btn" id="raNext" ${(page+1)*30>=list.length?'disabled':''}>下一页</button></span></div></div><div class="ra-jobs card"><h3>上传与发布任务</h3>${state.jobs.slice(0,8).map(job=>`<div class="ra-job"><strong>${job.type==='publish'?'版本发布':'文件上传'}</strong> · ${esc(({uploading:'上传中',queued:'等待处理',processing:'处理中',ready:'已完成',failed:'失败',cancelled:'已取消'})[job.status])} <small>${esc(job.id.slice(0,8))}</small>${job.type==='upload'?`<progress value="${job.received||0}" max="${job.input.bytes||1}"></progress>`:''}${job.error?`<p class="ra-error">${esc(job.error)}</p>`:''}${job.status==='failed'?`<button class="btn" data-ra-retry="${job.id}">重试</button>`:''}${job.status==='uploading'?`<button class="btn" data-ra-resume="${job.id}">选择原文件续传</button><button class="btn" data-ra-cancel="${job.id}">取消</button>`:''}</div>`).join('')||'<p class="ra-muted">暂无任务</p>'}</div>`;
  body.querySelectorAll('[data-ra-kind]').forEach(button=>button.onclick=()=>{kind=button.dataset.raKind;page=0;render();});
  $('raQuery').onchange=event=>{query=event.target.value.trim();page=0;render();};$('raFilter').onchange=event=>{filter=event.target.value;page=0;render();};
  $('raAdd').onclick=()=>openEditor();$('raHistory').onclick=history;$('raPublish').onclick=previewRelease;
  $('raPrev').onclick=()=>{page--;render();};$('raNext').onclick=()=>{page++;render();};
  const filesButton=document.createElement('button');filesButton.type='button';filesButton.className='btn';filesButton.id='raFiles';filesButton.textContent='文件与清理';filesButton.onclick=files;body.querySelector('.ra-actions').prepend(filesButton);
  $('raQuery').setAttribute('aria-label','搜索名称或业务编号');$('raFilter').setAttribute('aria-label','按发布状态筛选');
  body.querySelectorAll('[data-ra-edit]').forEach(button=>button.onclick=()=>openEditor(state.entries.find(e=>e.kind===kind&&e.key===button.dataset.raEdit)));
  body.querySelectorAll('[data-ra-delete]').forEach(button=>button.onclick=()=>remove(state.entries.find(e=>e.kind===kind&&e.key===button.dataset.raDelete)));
  for(const action of ['retry','cancel'])body.querySelectorAll('[data-ra-'+action+']').forEach(button=>button.onclick=async()=>{try{await write('jobs/'+button.getAttribute('data-ra-'+action)+'/'+action,{});await refresh();schedule();}catch(error){showMessage(error.message);}});
  body.querySelectorAll('[data-ra-resume]').forEach(button=>button.onclick=()=>resume(state.jobs.find(j=>j.id===button.dataset.raResume)));
 }
 function files(){
  ensureModals();$('raReleaseTitle').textContent='文件与清理';$('raReleaseConfirm').disabled=true;$('raReleaseConfirm').textContent='请在列表操作';
  const candidates=state.objects.filter(o=>!o.storage_key.startsWith('legacy/')).slice(-30).reverse();
  $('raReleaseBody').innerHTML='<p>只显示最近30个新文件。草稿、历史版本和固定清单引用的文件受保护；清理会在服务器再次核对引用。</p><div class="ra-release-list">'+candidates.map(o=>`<div class="ra-release-item"><strong>${esc(o.metadata?.name||o.id.slice(0,12))}</strong> · ${esc(o.kind)} · ${(o.bytes/1024).toFixed(1)} KiB <button class="btn" data-file="${o.id}">核对引用并清理</button></div>`).join('')+'</div><p class="ra-form-error" id="raReleaseError" role="alert">'+(candidates.length?'':'暂无可清理的新文件')+'</p>';
  $('raReleaseBody').querySelectorAll('[data-file]').forEach(button=>button.onclick=async()=>{
   const generation=epoch;
   button.disabled=true;try{
    const refs=(await write('references',{objectId:button.dataset.file})).row;
    if(generation!==epoch)return;
    if(refs.bindings||refs.fixed)throw Error('文件仍有引用：版本 '+refs.releases+'，关联组 '+refs.bindings+'；不能物理清理');
    if(!confirm('当前引用为零，确认永久清理此文件？服务器将再次核对。'))return;
    const result=await write('cleanup',{objectId:button.dataset.file});
    if(generation!==epoch)return;
    state=result.row;render();files();
   }catch(error){if(generation===epoch)$('raReleaseError').textContent=error.message;}finally{button.disabled=false;}
  });openModal('resourceReleaseModal');
 }
 const input=(name,label,value='',type='text',extra='')=>`<label>${label}<input class="form-input" name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
 const options=(values,selected)=>Object.entries(values).map(([key,label])=>`<option value="${esc(key)}" ${(selected||[]).includes(Number(key))?'selected':''}>${esc(label)}</option>`).join('');
 function readableSource(value){return String(value||'').replace(/\|c[0-9a-f]{8}|\|r/gi,'').replace(/\|n/g,'\n').replace(/(\d+)\|Hcurrency:(\d+)\|h\|T[^|]*\|t\|h/g,'$1 × 货币 $2').replace(/(\d+)\|T[^|]*UI-GoldIcon[^|]*\|t/gi,'$1 金').replace(/\|T[^|]*\|t|\|H[^|]*\|h|\|h/g,'');}
 function openEditor(entry){
  ensureModals();editing=entry||null;bindings=state.bindings.filter(b=>b.kind===kind&&b.key===entry?.key).map(b=>({...b,options:{...b.options}}));dirty=false;busy=false;
  const data=entry?.data||{},names=Object.keys(slotNames[kind]);
  $('raEditorTitle').textContent=(entry?'编辑':'新增')+({decor:'家具 / 房型',font:'字体',brand:'品牌水印'})[kind];
  let fields=input('name','名称',data.name||data.n,'text','required maxlength="160"');
  if(kind==='brand')fields+=`<label>现有品牌槽位<select class="form-input" name="key" ${entry?'disabled':''}>${['alliance','horde','wb-shield','alliance-v2','horde-v2','wb-shield-v2'].map(key=>`<option ${key===entry?.key?'selected':''}>${key}</option>`).join('')}</select></label>`;
  else fields+=input('key',kind==='decor'?'游戏家具目录编号':'稳定业务编号',entry?.key||'',kind==='decor'?'number':'text','required '+(entry?'readonly':''));
  if(kind==='decor'){
   const dict=window.DecorDict;
   fields+=`<label>条目类型<select class="form-input" name="entry_type"><option value="1" ${data.entry_type!==2?'selected':''}>家具</option><option value="2" ${data.entry_type===2?'selected':''}>房型</option></select></label>`+input('placement_cost','容量',data.placement_cost??'','number','min="0" max="32767"');
   fields+=`<label>主分类<select name="category_ids" multiple class="form-input">${options(dict.CATEGORY_NAMES,data.category_ids)}</select></label><label>子分类<select name="subcategory_ids" multiple class="form-input">${options(dict.SUBCATEGORY_NAMES,data.subcategory_ids)}</select></label>`;
   const tags=Object.fromEntries(state.entries.filter(e=>e.kind==='decor').flatMap(e=>Object.entries(e.data.tags||{})));
   fields+=`<label>目录标签<select name="tags" multiple class="form-input">${Object.entries(tags).map(([id,label])=>`<option value="${esc(id)}" ${Object.hasOwn(data.tags||{},id)?'selected':''}>${esc(label)}</option>`).join('')}</select></label><div>${['indoors','outdoors','can_customize'].map(key=>`<label>${({indoors:'可放室内',outdoors:'可放室外',can_customize:'可自定义'})[key]}<select class="form-input" name="${key}"><option value="" ${data[key]==null?'selected':''}>未采集 / 未知</option><option value="true" ${data[key]===true?'selected':''}>是</option><option value="false" ${data[key]===false?'selected':''}>否</option></select></label>`).join('')}</div>`;
   fields+=input('item_id','游戏物品编号（可空）',data.item_id??'','number','min="1"')+input('quality','品质（游戏值，可空）',data.quality??'','number','min="0" max="7"')+input('size','尺寸（游戏值，可空）',data.size??'','number','min="0"');
   fields+=`<label class="ra-wide">获取途径与价格<textarea class="form-input ra-source" name="source_text" placeholder="商人：姓名&#10;地区：区域&#10;价格：500 金">${esc(readableSource(data.source_text))}</textarea><span class="ra-help">每行填写商人、任务、掉落、专业技能、地区或价格；货币可写「100 × 货币 824」。未修改时保留原有完整来源。</span></label>`;
  }else if(kind==='font'){
   fields+=`<label>语种<select class="form-input" name="language">${['简中','繁中','外文'].map(t=>`<option ${t===(data.t||'简中')?'selected':''}>${t}</option>`).join('')}</select></label>`+input('style','分类 / 字体风格',data.style||'')+input('source','来源网址',data.source||data.h||data.u||'','url','required')+input('license','许可名称',data.license||data.l||'','text','required')+input('licenseUrl','许可原文网址',data.licenseUrl||data.u||'','url')+input('aliases','别名（逗号分隔）',(data.aliases||[]).join('，'))+`<label class="ra-wide">许可证原文（未填写网址时必填）<textarea class="form-input" name="licenseText">${esc(data.licenseText||'')}</textarea></label>`;
  }
  $('raFields').innerHTML=fields;$('raFormError').textContent='';$('raSave').disabled=false;
  renderSlots();openModal('resourceEditorModal');$('raForm').elements.name.focus();
 }
 function renderSlots(){
  disposePreview();const target=$('raSlots');target.replaceChildren();const generation=epoch;
  for(const [slot,label]of Object.entries(slotNames[kind])){
   const binding=bindings.find(b=>b.slot===slot),object=state.objects.find(o=>o.id===binding?.objectId),expected=slot==='model'?'model':slot==='original'?'font':slot==='sample'?'sample':'image';
   const div=document.createElement('div');div.className='ra-slot';
   div.innerHTML=`<strong>${label}</strong><div class="ra-muted">${object?esc(object.metadata?.name||object.storage_key.split('/').at(-1))+' · '+(object.bytes/1024).toFixed(1)+' KiB':'未绑定'}</div><select class="form-input" aria-label="${label}已有资源"><option value="">选择已有资源</option>${state.objects.filter(o=>o.kind===expected&&o.status==='ready').map(o=>`<option value="${o.id}" ${o.id===binding?.objectId?'selected':''}>${esc(o.metadata?.name||o.storage_key.split('/').at(-1))} · ${o.id.slice(0,8)} · ${(o.bytes/1024).toFixed(1)} KiB</option>`).join('')}</select><input type="file" aria-label="上传${label}" accept="${expected==='model'?'.glb':expected==='font'?'.ttf,.otf':expected==='sample'?'.json':'.png'}" ${slot==='sample'?'disabled':''}><button class="btn" type="button" data-clear>解绑</button>${object?'<button class="btn" type="button" data-refs>查看引用</button>':''}`;
   div.querySelector('select').onchange=event=>{if(event.target.value)setBinding(slot,event.target.value);};
   div.querySelector('input').onchange=async event=>{const file=event.target.files[0];if(file)await uploadFile(file,slot);};
   div.querySelector('[data-clear]').onclick=()=>setBinding(slot,null);
   if(object)div.querySelector('[data-refs]').onclick=async()=>{try{const receipt=await write('references',{objectId:object.id});showMessage('引用版本：'+receipt.row.releases+'；关联组数：'+receipt.row.bindings+'。有引用的文件不能物理清理。');}catch(error){$('raFormError').textContent=error.message;}};
   target.append(div);
   if(expected==='image'&&object){const primary=document.createElement('button');primary.type='button';primary.className='btn';primary.textContent=binding.options?.priority===0?'当前优先展示':'设为优先展示';primary.disabled=binding.options?.priority===0;primary.onclick=()=>{bindings=bindings.map(b=>['icon','preview','room','floor'].includes(b.slot)?{...b,options:{...b.options,priority:b.slot===slot?0:Math.max(b.options?.priority??10,10)}}:b);dirty=true;renderSlots();};div.append(primary);}
   if(object?.kind==='image')request('objects/'+object.id).then(blob=>{if(generation!==epoch||!div.isConnected)return;const url=URL.createObjectURL(blob);previewUrls.push(url);const image=new Image();image.className='ra-preview';image.alt=label;image.src=url;div.append(image);}).catch(()=>{});
   if(slot==='sample'&&object)request('objects/'+object.id).then(blob=>blob.text()).then(text=>{if(generation!==epoch||!div.isConnected)return;const sample=JSON.parse(text);if(typeof sample.p!=='string'||!/^[A-Za-z0-9+/=]+$/.test(sample.p))return;const image=new Image();image.className='ra-preview';image.alt='字体场景样张';image.src='data:image/webp;base64,'+sample.p;div.append(image);}).catch(()=>{});
  }
  const model=bindings.find(b=>b.slot==='model'&&b.objectId);
  $('raModelPreview').replaceChildren();
  if(model){const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='预览 3D 模型';button.onclick=()=>previewModel(model,button);$('raModelPreview').append(button);}
 }
 function disposePreview(){previewGeneration++;previewViewer?.destroy();previewViewer=null;for(const url of previewUrls)URL.revokeObjectURL(url);previewUrls=[];}
 function closeEditor(){epoch++;busy=false;dirty=false;editing=null;bindings=[];disposePreview();}
 async function previewModel(binding,button){
  button.disabled=true;const generation=epoch,previewRequest=previewGeneration;let host;
  try{
   const blob=await request('objects/'+binding.objectId),url=URL.createObjectURL(blob);previewUrls.push(url);
   const {createViewer}=await import(viewerModule.href);
   if(generation!==epoch||previewRequest!==previewGeneration)return;
   host=document.createElement('div');host.className='ra-model-stage';$('raModelPreview').append(host);
   const signal=new AbortController().signal;
   const viewer=await createViewer({host,url,recordId:editing?.key||$('raForm').elements.key.value,metadata:binding.options||{},signal,onError:message=>{$('raFormError').textContent=message;}});
   if(generation!==epoch||previewRequest!==previewGeneration||!host.isConnected||!$('resourceEditorModal').classList.contains('show')){viewer.destroy();return;}
   previewViewer=viewer;$('raFormError').textContent='3D 预览已就绪，可拖动旋转与滚轮缩放。';
  }catch(error){host?.remove();$('raFormError').textContent=error.message||'模型预览失败';}
  finally{button.disabled=false;}
 }
 function setBinding(slot,objectId,options){
  const defaults=['icon','preview','room','floor'].includes(slot)?{priority:slot==='icon'?10:0,display:slot==='floor'?'floor':'image'}:{};
  const previous=bindings.find(b=>b.slot===slot),value={slot,objectId,options:options||previous?.options||defaults};
  bindings=bindings.filter(b=>b.slot!==slot).concat(value);dirty=true;renderSlots();
 }
 async function pollJob(id){
  const generation=epoch;
  for(let i=0;i<400;i++){
   if(generation!==epoch||!active())throw Error('账号状态已变化');
   const job=await request('jobs/'+id);
   if(job.status==='ready')return job;if(['failed','cancelled'].includes(job.status))throw Error(job.error||'任务已取消');
   await new Promise(resolve=>setTimeout(resolve,1500));
  }
  throw Error('任务仍在处理中，可稍后从任务列表查看结果');
 }
 async function transfer(file,job){
  const generation=epoch;
  const chunkSize=job.chunkSize||4*1024*1024;
  for(let offset=0;offset<file.size;offset+=chunkSize){if(generation!==epoch)throw Error('编辑已结束，可从任务列表恢复上传');await request('uploads/'+job.id+'/chunks/'+(offset/chunkSize),file.slice(offset,offset+chunkSize),'PUT');if(generation===epoch)$('raFormError').textContent='上传中 '+Math.round(Math.min(offset+chunkSize,file.size)/file.size*100)+'%';}
  await write('uploads/'+job.id+'/complete',{});return pollJob(job.id);
 }
 async function uploadFile(file,slot){
  if(busy)return;busy=true;$('raSave').disabled=true;const generation=epoch;
  try{
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
   const type=slot==='model'?'model':slot==='original'?'font':'image';
   const receipt=await write('uploads',{kind:type,bytes:file.size,sha256:digest,filename:file.name,language:$('raForm').elements.language?.value||'简中'});
   const ready=await transfer(file,receipt.row);
   await refresh();if(generation!==epoch)return;setBinding(slot,ready.result.object.id);
   if(ready.result.sample)setBinding('sample',ready.result.sample.id);
   $('raFormError').textContent='文件处理完成，保存草稿后再发布。';
  }catch(error){if(generation===epoch)$('raFormError').textContent=error.message;}
  finally{if(generation===epoch){busy=false;$('raSave').disabled=false;schedule();}}
 }
 function resume(job){
  const input=document.createElement('input');input.type='file';
  input.onchange=async()=>{const file=input.files[0];if(!file)return;try{const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');if(hash!==job.input.sha256||file.size!==job.input.bytes)throw Error('请选择原任务的同一个文件');await transfer(file,job);await refresh();showMessage('原文件已恢复并处理，可在编辑器中选择已有资源');}catch(error){showMessage(error.message);}};input.click();
 }
 async function save(event){
  event.preventDefault();if(busy)return;busy=true;$('raSave').disabled=true;const generation=epoch;
  try{
   const form=$('raForm'),values=Object.fromEntries(new FormData(form)),key=editing?.key||values.key;
   let data={...(editing?.data||{}),name:values.name.trim()};
   if(kind==='decor'){
    for(const name of ['placement_cost','item_id','quality','size'])data[name]=values[name]===''?null:Number(values[name]);
    data.record_id=Number(key);data.entry_type=Number(values.entry_type);
    for(const name of ['category_ids','subcategory_ids'])data[name]=[...form.elements[name].selectedOptions].map(option=>Number(option.value));
    for(const name of ['indoors','outdoors','can_customize'])data[name]=form.elements[name].value===''?null:form.elements[name].value==='true';
    data.tags=Object.fromEntries([...form.elements.tags.selectedOptions].map(option=>[option.value,option.textContent]));
    if(values.source_text!==readableSource(editing?.data.source_text))data.source_text=values.source_text;else data.source_text=editing?.data.source_text||'';
   }else if(kind==='font')data={...data,n:data.name,t:values.language,style:values.style,source:values.source,h:values.source,license:values.license,l:values.license,licenseUrl:values.licenseUrl,u:values.licenseUrl,licenseText:values.licenseText,aliases:values.aliases.split(/[,，]/).map(s=>s.trim()).filter(Boolean)};
   const result=await write('entries/save',{kind,key,expectedRevision:editing?.revision||0,data,bindings:bindings.map(({slot,objectId,options})=>({slot,objectId,options}))});
   if(generation!==epoch)return;state=result.row;dirty=false;closeModal('resourceEditorModal');render();showMessage('草稿已保存，发布后前台才会更新');
  }catch(error){if(generation===epoch)$('raFormError').textContent=error.message;}
  finally{if(generation===epoch){busy=false;$('raSave').disabled=false;}}
 }
 async function remove(entry){
  if(!confirm('发布后将从可选目录移除；已有方案、作品和历史文件保留。是否标记删除“'+(entry.data.name||entry.data.n)+'”？'))return;
  const generation=epoch;$('raPublish').disabled=true;
  try{const result=await write('entries/delete',{kind:entry.kind,key:entry.key,expectedRevision:entry.revision});if(generation!==epoch||!active())return;state=result.row;render();}catch(error){showMessage(error.message);}finally{if(generation===epoch&&$('raPublish'))$('raPublish').disabled=false;}
 }
 function previewRelease(){
  ensureModals();const changes=state.entries.filter(e=>e.revision!==e.published_revision);
  const publication={baseRelease:state.activeRelease,draftRevision:state.draftRevision,idempotencyKey:crypto.randomUUID()};
  $('raReleaseTitle').textContent='发布前核对';$('raReleaseBody').innerHTML=`<p>本次共 ${changes.length} 项变更，发布成功后前台统一切换到新版本。</p><div class="ra-release-list">${changes.map(e=>`<div class="ra-release-item"><strong>${esc(e.data.name||e.data.n)}</strong> · ${status(e)}<small class="ra-muted"> ${esc(e.kind)} / ${esc(e.key)}</small></div>`).join('')}</div><p class="ra-form-error" id="raReleaseError" role="alert"></p>`;
  const confirmButton=$('raReleaseConfirm');confirmButton.textContent='确认发布';confirmButton.disabled=!changes.length;
  confirmButton.onclick=async()=>{
   const generation=epoch;
   confirmButton.disabled=true;
   try{
    const job=await write('releases',publication);
    if(generation!==epoch)return;
    $('raReleaseError').textContent='正在准备文件与发布，请等待…';
    await pollJob(job.row.id);await refresh();await ResourceCatalog.load(true);
    if(generation===epoch){closeModal('resourceReleaseModal');showMessage('新版本已发布并回读确认');}
   }catch(error){if(generation===epoch){$('raReleaseError').textContent=error.message;await refresh().catch(()=>{});confirmButton.disabled=false;}}
  };
  openModal('resourceReleaseModal');
 }
 function history(){
  ensureModals();$('raReleaseTitle').textContent='版本记录';$('raReleaseBody').innerHTML='<p>回退会恢复对应版本的资料与绑定，并保留用户数据及后续版本文件。</p><div class="ra-release-list">'+state.releases.map(r=>`<div class="ra-release-item"><strong>${esc(r.id.slice(0,8))}</strong> · ${esc(new Date(r.created_at).toLocaleString())}${r.id===state.activeRelease?' · 当前版本':` <button class="btn" data-rollback="${r.id}">回退到此版本</button>`}</div>`).join('')+'</div><p class="ra-form-error" id="raReleaseError"></p>';
  $('raReleaseConfirm').disabled=true;$('raReleaseConfirm').textContent='请在列表选择版本';
  $('raReleaseBody').querySelectorAll('[data-rollback]').forEach(button=>button.onclick=async()=>{
   if(!confirm('确认回退？当前草稿会按目标版本重新同步。'))return;
   const generation=epoch;
   button.disabled=true;
   try{
    const result=await write('rollback',{baseRelease:state.activeRelease,targetRelease:button.dataset.rollback});
    await ResourceCatalog.load(true);
    if(generation!==epoch)return;
    state=result.row;render();history();showMessage('已回退并核验活动版本');
   }catch(error){if(generation===epoch){$('raReleaseError').textContent=error.message;button.disabled=false;}}
  });
  openModal('resourceReleaseModal');
 }
 const canLeave=()=>!busy&&(!dirty||confirm('素材修改尚未保存，确定放弃吗？'));
 window.ResourceAdmin={mount,canLeave,syncAccess,canView:active,request,readBack,isDirty:()=>dirty||busy,reset,disposePreview,closeEditor};
})();
