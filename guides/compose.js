'use strict';
window.GuideCompose=({record,rights,declarationIssue,classes,variants,main,format,bindTip,row,esc,options,tip,brief,head})=>{
 const $=s=>main.querySelector(s),gear=GuideEquipment,insights=GuideInsights,track=insights.count;
 const {id,doc:meta}=record,db={draft:meta.text||''},client=GuideClient,author=client.name;
 const refs=meta.references||[];
 let revision=record.revision,blocked=record.conflict,sequence=0,flight,dirty=!!record.local,retries=0;
 let unavailable=record.unavailable;
 const conflictMessage=()=>unavailable?'原稿不可访问，已保留本机稿，请另存为新稿':'云端已有更新，已保留本机稿';
 const tags=new Set(meta.tags||[meta.scene].filter(Boolean));
 const tools=[['undo','↶','撤销'],['redo','↷','重做'],['paragraph','¶','正文'],['heading','H₂','标题'],['subheading','H₃','小标题'],['bold','B','加粗'],['quote','❝','引用'],['bullet','☷','列表']];
 const group=(label,values)=>'<div class="tag-field"><span>'+label+'</span>'+values.map(v=>'<button data-label="'+v+'" aria-pressed="'+tags.has(v)+'">'+v+'</button>').join('')+'</div>';
 const images='accept="image/jpeg,image/png,image/webp"';
 const empty='<option value="">请选择</option>';
 const required='<small><b aria-hidden="true">*</b>必选</small>';
 const photoLabel='JPG / PNG / WebP · 每张 ≤ 5 MB';
 main.innerHTML=head('写攻略','创作中心　/　'+esc(author),'<div class="tools"><a class="action" href="#drafts">草稿箱</a><button id="collapse" aria-expanded="true" aria-controls="previews">收起预览</button></div>')+
 '<div class="compose-grid"><section class="panel form-body">'+
 '<div class="line"><label for="title">文章标题</label><small id="saved" role="status"></small></div><input id="title" maxlength="60" value="'+esc(meta.title)+'" placeholder="用标题说明这篇攻略解决什么问题">'+
 '<div class="class-fields"><label>职业 '+required+'<select required id="job">'+empty+options(classes,meta.cls)+'</select></label><label>专精 '+required+'<select required id="talent"></select></label><div class="tag-area">'+group('场景 · 可多选',insights.scenes)+group('战斗模型',insights.models)+'</div></div>'+
 '<div class="line"><label for="summary">文章摘要</label><small id="length"></small></div><textarea id="summary" maxlength="90" placeholder="可手写摘要，留空自动摘取首段。">'+esc(meta.deck)+'</textarea>'+
 '<div class="line"><label for="content" id="bodyLabel">正文</label><small id="size"></small></div>'+
 '<div class="tools editor-tools" role="group" aria-label="正文格式">'+tools.map(([op,i,t])=>'<button data-op="'+op+'" title="'+t+'" aria-label="'+t+'"><b aria-hidden="true">'+i+'</b><span>'+t+'</span></button>').join('')+
 '<button id="insert" aria-expanded="false" aria-controls="choices">＋ 插入 ▾</button></div>'+
 '<div id="choices" hidden><div class="tools"><button data-kind="link">↗ 链接</button><button data-kind="gear">◇ 资料库词条</button><button data-kind="photo">▧ 图片</button><button data-kind="rule">— 分隔线</button></div>'+
 '<div class="field" id="linkBox" hidden><div class="tools"><textarea aria-label="链接地址" id="url" rows="1" placeholder="粘贴完整链接，多条可每行一条"></textarea><select id="linkMode" aria-label="显示方式"><option value="text">正文文字</option><option value="url">纯链接</option><option value="card">链接卡片</option></select></div>'+
 '<div class="tools"><input aria-label="链接文字" id="caption" placeholder="显示文字或卡片标题" maxlength="120"><input id="linkSummary" aria-label="卡片摘要" maxlength="180" placeholder="卡片摘要（选填）"></div>'+
 '<div id="linkSample"></div><small id="linkHint"></small><div class="tools"><button id="readMeta" hidden>读取网页信息</button><button id="putLink" class="primary">插入链接</button></div></div>'+
 gear.picker+
 '<div class="field" id="photoBox" hidden><label>正文图片　<input type="file" id="photo" '+images+'></label><small>'+photoLabel+' · 正文最多 9 张</small></div></div>'+
 '<div id="content" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="bodyLabel" spellcheck="false"></div>'+
 '<section class="declaration" aria-label="内容声明"><div class="tools"><b>内容声明</b><select id="origin" required aria-label="作品来源"><option value="">请选择作品来源（必选）</option><option value="original">本人原创</option><option value="reprint">已获授权转载</option></select>'+
 '<label><input id="ai" type="checkbox"> AI 辅助创作</label><label><input id="sponsor" type="checkbox"> 含商业合作</label></div>'+
 '<div id="sourceFields" hidden><label>原作者<input id="credit" maxlength="60" placeholder="原作署名"></label><label>原文链接<input type="url" id="source" maxlength="2048" placeholder="NGA、B 站或其他原文地址"></label><small>请先取得转载许可。审阅时会核对署名、授权范围和有效期。</small></div></section>'+
 '<div class="save-bar tools"><small id="offline"></small><button id="saveDraft">保存草稿</button><button id="submit" class="primary">送入审阅池</button></div></section>'+
 '<aside id="previews" class="panel editor-preview"><h2>发布效果</h2><div class="tools places"><button data-place="home">首页</button><button data-place="guides">专区</button><button data-place="mine">收藏夹</button></div>'+
 '<div id="card"></div><div class="cover-settings"><div class="line"><b>文章封面</b><button id="choose">选择封面</button><button id="unset" hidden>恢复默认</button></div>'+
 '<input id="cover" type="file" hidden '+images+'><small>建议 1280 × 720 px（16∶9）<br>'+photoLabel+'</small><div id="resolution" class="muted"></div>'+
 '<div id="framing"></div></div>'+
 '<h2>正文预览</h2><div id="originPreview"></div><div id="reading"></div><small id="linked"></small>'+
 '<p class="note">请只添加自己有权使用的文字、图片和链接。词条按选定的版本保存。未匹配的词条会保留原文。</p></aside></div>';
 const box=$('#content'),saved=$('#saved'),job=$('#job'),talent=$('#talent');
 let place='home',autoTimer,pending=false,failed=false;
 const abort=new AbortController(),opt={signal:abort.signal};
 const base={...meta,crop:{...meta.crop},frames:{...meta.frames}};
 let work=base;
 if(meta.rich){
  const t=document.createElement('template');t.innerHTML=meta.rich;
  box.innerHTML=gear.clean(t.content,esc);
 }else box.innerHTML=gear.legacy(db.draft,esc);
 GuideBlocks.flatten(box);
 const editor=GuideBlocks.editor(box,$('.editor-tools'),abort.signal,update);
 const bodyImages=()=>box.querySelectorAll('img:not(a img)').length;
 GuideLinks.decorate(box);GuideMedia.hydrate(box);
 const openTerms=gear.setup($,editor,item=>{
  const text=editor.selected().trim()||item.name;
  if(text.length>180||text.includes('\n'))return tip('请选择同一段里的简短词语。');
  const key='r'+crypto.randomUUID();
  refs.push({key,text,ref:item.ref});
  insert('<span data-ref="'+key+'">'+esc(text)+'</span>&nbsp;','reference');
 },abort.signal);
 const openLink=GuideLinks.form($,editor,insert,tip,abort.signal);
 const framing=GuideFraming($('#framing'),(slot,frame)=>{
  work.frames[slot]=frame;
  drawCard();GuideMedia.hydrate($('#card'));
 },()=>{update();if(!failed)track('frame');});
 function drawCard(){
  $('#card').innerHTML=row({...work,text:db.draft,by:author},place==='mine'?'默认收藏夹':'',true,place);
 }
 const origin=$('#origin'),source=$('#source'),credit=$('#credit'),ai=$('#ai'),sponsor=$('#sponsor');
 origin.value=meta.origin||'';
 source.value=meta.source||'';credit.value=meta.credit||'';ai.checked=!!meta.ai;sponsor.checked=!!meta.sponsor;
 function disclosure(){
  const active=origin.value==='reprint';
  $('#sourceFields').hidden=!active;
  source.required=credit.required=active;
 }
 disclosure();
 for(const field of [origin,ai,sponsor])field.onchange=()=>{disclosure();update();if(!failed)track('declare');};
 source.oninput=credit.oninput=update;
 function talents(selected){
  talent.innerHTML=empty+options(variants(job.value).map(v=>v.spec),selected);
  talent.disabled=!job.value;
 }
 talents(meta.spec);
 function state(){
  $('#offline').textContent=blocked?'仅保存在本机':navigator.onLine?'本机备份 · 自动同步':'离线编辑 · 联网后自动同步';
  $('#submit').disabled=pending||blocked||!navigator.onLine;
  $('#saveDraft').textContent=blocked?'另存为新稿':'保存草稿';
  $('#saveDraft').disabled=pending;
 }
 function preview(){
  const a={...work,text:db.draft,by:author};
  $('#length').textContent=a.deck.trim()?a.deck.length+' / 90':'自动摘取首段';
  $('#size').textContent=db.draft.length+' 字 · '+bodyImages()+' / 9 张图';
  main.querySelectorAll('[data-place]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.place===place)));
  drawCard();
  framing(work,place,$('#card img.cover,#card .cover img'));
  $('#originPreview').innerHTML=rights(work);
  $('#resolution').textContent=work.size||'默认使用专精插画';
  $('#unset').hidden=!work.cover;
  $('#reading').innerHTML=format(db.draft,work.rich);
  bindTip(refs,'guide_editor');
 }
 function collect(){
  if(gear.prepare(box,refs))tip('引用文字有变化，已保留正文，请重新选择对应词条。');
  const rich=gear.clean(box,esc);
  const text=Array.from(box.childNodes).map(n=>{
   if(n.nodeType===3)return n.data;
   if(!n.querySelector('a[data-mode="card"]'))return n.innerText;
   const copy=n.cloneNode(true);
   copy.querySelectorAll('a[data-mode="card"]').forEach(a=>a.textContent=a.href);
   return copy.textContent;
  }).join('\n')||box.innerText;
  const plain=text.replace(/\n{3,}/g,'\n\n').trim();
  const specId=variants(job.value).find(v=>v.spec===talent.value)?.no;
  const lead=Array.from(box.childNodes).filter(n=>!['H2','H3','PRE'].includes(n.nodeName)&&!n.querySelector?.('a[data-mode="card"]'))
   .map(n=>(n.querySelector?.('li')||n).textContent.trim()).find(t=>t&&!t.startsWith('/'));
  work={...work,rich,origin:origin.value,ai:ai.checked,sponsor:sponsor.checked,
   credit:origin.value==='reprint'?credit.value.trim():'',source:origin.value==='reprint'?source.value.trim():'',lead:lead?.slice(0,90)||'',title:$('#title').value,deck:$('#summary').value,cls:job.value,spec:talent.value,specId,tags:[...tags],scene:''};
  db.draft=plain;
  work.text=plain;
  work.video=Array.from(box.querySelectorAll('a[data-mode=card]')).some(a=>GuideLinks.isVideo(a.href));
  const keys=new Set(Array.from(box.querySelectorAll('[data-ref]'),n=>n.dataset.ref));
  work.references=refs.filter(r=>keys.has(r.key));
  dirty=true;sequence++;
 }
 function persist(){
  if(!dirty)return;
  if(box.isConnected&&location.hash==='#editor')history.replaceState(null,'','#editor/'+id);
  failed=!client.recovery.put({id,revision,doc:work,updated:Date.now(),local:true});
  saved.textContent=failed?'本机空间不足，请立即同步':blocked?conflictMessage():'已保存到本机';
 }
 async function sync(manual=false){
  clearTimeout(autoTimer);
  if(flight){if(!await flight)return false;return dirty?sync(manual):true;}
  if(!dirty||blocked||!navigator.onLine)return !dirty;
  const seq=sequence,snapshot=structuredClone(work);
  saved.textContent='正在同步…';
  flight=(async()=>{
   try{
    await GuideMedia.sync(snapshot);
    const result=await client.cloudCrud('save',{id,revision,doc:gear.encode(snapshot)},revision?(manual?'draft':'auto'):'create');
    revision=result.revision;retries=0;
    if(seq===sequence){
     dirty=false;
     const latest=client.recovery.get(id);
     if(!latest||JSON.stringify(latest.doc)===JSON.stringify(snapshot))client.recovery.clear(id);
     saved.textContent='已同步 · '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
     if(manual)tip('已保存至草稿箱');
    }else persist();
    return true;
   }catch(e){
    unavailable=revision>0&&[403,404].includes(e.status);
    blocked=unavailable||e.status===409;
    persist();state();
    if(!blocked)saved.textContent=failed?'保存失败，请勿离开':'已备份 · 云端未确认';
    if(!blocked&&navigator.onLine&&(!e.status||e.status>=500)&&retries<3&&box.isConnected){
     clearTimeout(autoTimer);autoTimer=setTimeout(()=>sync(),3000*2**retries++);
    }
    tip(e.message);return false;
   }finally{flight=null;}
  })();
  return flight;
 }
 function update(){
  retries=0;GuideLinks.decorate(box);collect();preview();persist();
  clearTimeout(autoTimer);autoTimer=setTimeout(()=>sync(),1200);
 }
 function closeMenu(){
  $('#choices').hidden=true;$('#insert').setAttribute('aria-expanded','false');
 }
 function insert(html,action='insert'){
  editor.insert(html);closeMenu();if(!failed)track(action);
 }
 async function picture(file,asCover){
  if(!file||pending)return;
  if(!asCover&&bodyImages()>=9)return tip('正文最多插入 9 张图片。');
  pending=true;state();
  try{
   const data=await GuideMedia.add(file);
   if(!box.isConnected)return;
   if(asCover){
    const frames={};
    for(const [place,aspect] of Object.entries({home:16/9,guides:1.5,mine:1})){
     const relative=aspect*data.height/data.width;
     const w=.9*Math.min(1,relative),h=w/relative;
     frames[place]={x:(1-w)/2,y:(1-h)/2,w,h};
    }
    Object.assign(work,{cover:data.id,size:'原图 '+data.width+' × '+data.height+' px',crop:{},frames});
    update();if(!failed)track('cover');
   }else insert('<img alt="正文插图" data-photo="'+data.id+'"><br>','image');
  }catch(e){tip(e.message);}
  finally{pending=false;if(box.isConnected)state();}
 }
 state();preview();
 saved.textContent=blocked?conflictMessage():dirty?'已恢复本机备份':revision?'已读取云端稿件':'未命名草稿';
 if(record.note)tip('审阅意见 · '+record.note);
 if(dirty){track('restore');autoTimer=setTimeout(()=>sync(),1000);}
 window.addEventListener('online',()=>{state();sync();},opt);
 window.addEventListener('offline',state,opt);
 window.addEventListener('beforeunload',e=>{if((dirty&&failed)||pending){e.preventDefault();e.returnValue='';}},opt);
 window.addEventListener('pagehide',()=>{if(dirty)persist();},opt);

 box.oninput=e=>{
  if(editor.busy())return;
  if(!e.isComposing&&e.data==='*'){
   const r=getSelection(),node=r.anchorNode;
   const m=node?.nodeType===3&&node.data.slice(0,r.anchorOffset).match(/\*\*([^*\n]+)\*\*$/);
   if(m){
    const end=r.anchorOffset;
    r.setBaseAndExtent(node,end-m[0].length,node,end);
    document.execCommand('insertHTML',false,'<b>'+esc(m[1])+'</b>&nbsp;');
    editor.remember();
   }
  }
  update();
 };
 box.onpaste=e=>{
  e.preventDefault();editor.remember();
  const file=e.clipboardData.files[0];if(file)return picture(file,false);
  const text=e.clipboardData.getData('text/plain');
  const urls=text.trim().split(/\r?\n/);
  if(urls.length>1&&urls.every(s=>gear.link(s.trim()))){
   editor.remember();$('#choices').hidden=false;$('#insert').setAttribute('aria-expanded','true');
   main.querySelectorAll('.field').forEach(f=>f.hidden=f.id!=='linkBox');
   openLink(null,text);return;
  }
  if(text)insert(text.includes('\n')||/^(###? |>|- )/.test(text)?gear.legacy(text,esc):esc(text).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>'));
 };
 box.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)picture(e.dataTransfer.files[0],false);};
 box.onkeydown=e=>{
  if(e.key===' '&&!e.isComposing&&getSelection().isCollapsed){
   const n=getSelection().anchorNode;
   if(n?.nodeType===3&&getSelection().anchorOffset===n.length&&['##','###','>','-'].includes(n.data)&&n.parentElement.textContent===n.data){
    e.preventDefault();const op={'##':'heading','###':'subheading','>':'quote','-':'bullet'}[n.data];
    editor.remember();editor.shortcut(op);
   }
  }
 };
 $('#title').oninput=$('#summary').oninput=update;
 function changeArt(){if(!work.cover){work.frames={};work.crop={};}update();}
 job.onchange=()=>{talents('');changeArt();};talent.onchange=changeArt;
 main.querySelectorAll('[data-label]').forEach(b=>b.onclick=()=>{
  const t=b.dataset.label;tags.has(t)?tags.delete(t):tags.add(t);
  b.setAttribute('aria-pressed',String(tags.has(t)));update();
 });
 box.onclick=e=>{
  const a=e.target.closest('a');if(!a)return;
  e.preventDefault();
  const range=document.createRange();range.selectNode(a);
  const s=getSelection();s.removeAllRanges();s.addRange(range);editor.remember();
  $('#choices').hidden=false;$('#insert').setAttribute('aria-expanded','true');
  main.querySelectorAll('.field').forEach(f=>f.hidden=f.id!=='linkBox');openLink(a);
 };
 $('#insert').onmousedown=editor.remember;
 $('#insert').onclick=()=>{
  const open=$('#choices').hidden;
  $('#choices').hidden=!open;$('#insert').setAttribute('aria-expanded',String(open));
 };
 main.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
  main.querySelectorAll('.field').forEach(f=>f.hidden=f.id!==b.dataset.kind+'Box');
  if(b.dataset.kind==='link')openLink();
  if(b.dataset.kind==='gear')openTerms();
  if(b.dataset.kind==='rule'){editor.divider();closeMenu();if(!failed)track('insert');}
 });
 $('#choose').onclick=()=>$('#cover').click();
 $('#unset').onclick=()=>{Object.assign(work,{cover:'',size:'',crop:{},frames:{}});update();};
 for(const key of ['cover','photo'])$('#'+key).onchange=e=>{picture(e.target.files[0],key==='cover');e.target.value='';};
 main.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{if(place!==b.dataset.place)track('preview');place=b.dataset.place;preview();});
 $('#collapse').onclick=e=>{
  const closed=$('.compose-grid').classList.toggle('focused');
  $('#previews').hidden=closed;e.target.textContent=closed?'展开预览':'收起预览';e.target.setAttribute('aria-expanded',String(!closed));
 };
 $('#saveDraft').onclick=async()=>{
  collect();persist();
  if(blocked){
   const next=crypto.randomUUID();
   if(!client.recovery.put({id:next,revision:0,doc:work,updated:Date.now(),local:true}))return tip('本机空间不足，未能另存。');
   dirty=false;client.recovery.clear(id);location.hash='editor/'+next;return;
  }
  if(!navigator.onLine)return tip(failed?'保存失败，请勿离开':'已保存本机备份，联网后自动同步。');
  await sync(true);
 };
 $('#submit').onclick=async()=>{
  if(!navigator.onLine||pending)return;
  collect();
  if(!work.cls||!work.specId){persist();return tip('职业和专精必选，场景可以留空。');}
  if(!work.title.trim()||!db.draft||!brief({...work,text:db.draft})){persist();return tip('请填写标题和正文。');}
  const issue=declarationIssue(work);
  if(issue){
   persist();track('invalid');tip(issue);
   (!work.origin?origin:!work.credit?credit:source).focus();return;
  }
  persist();pending=true;state();$('.form-body').inert=true;
  try{
   if(!await sync()||dirty||!box.isConnected)return;
   await client.cloudCrud('submit',{id,revision});
   client.recovery.clear(id);tip('已送入审阅池');location.hash='drafts';
  }catch(e){tip(e.message);}
  finally{pending=false;if(box.isConnected){$('.form-body').inert=false;state();}}
 };
 return ()=>{
  clearTimeout(autoTimer);abort.abort();
  if(dirty&&!blocked&&navigator.onLine&&!pending)sync();
 };
};
