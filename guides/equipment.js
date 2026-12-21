// REQ-178 consumes REQ-200. No local catalogue, tooltip or generated term IDs.
(() => {
'use strict';
const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
function link(raw){
 try{const u=new URL(raw);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}
 return '';
}
function clean(el,esc){
 const tags=new Set(['P','DIV','BR','HR','H2','H3','STRONG','B','I','EM','U','BLOCKQUOTE','UL','OL','LI','PRE','CODE']);
 function visit(n){
  if(n.nodeType===3)return esc(n.data);
  if(n.nodeType!==1)return '';
  const t=n.tagName;
  if(t==='IMG'&&GuideMedia.valid(n.dataset.photo))return '<img data-photo="'+n.dataset.photo+'" alt="正文插图">';
  if(t==='A'&&link(n.getAttribute('href'))){
   const mode=n.dataset.mode;
   return GuideLinks.anchor(link(n.getAttribute('href')),mode,mode==='card'?n.dataset.caption||'':n.textContent,n.dataset.summary||'',esc);
  }
  const body=Array.from(n.childNodes,visit).join('');
  if(t==='SPAN'&&valid(n.dataset.ref))return '<span data-ref="'+n.dataset.ref+'">'+esc(n.textContent)+'</span>';
  if(!tags.has(t))return body;
  const key=valid(n.dataset.block)?' data-block="'+n.dataset.block+'"':'';
  const name=t==='DIV'?'p':t.toLowerCase();
  return t==='BR'||t==='HR'?'<'+name+'>':'<'+name+key+'>'+body+'</'+name+'>';
 }
 return Array.from(el.childNodes,visit).join('');
}
function legacy(text,esc){
 return text.split(/\r?\n/).map(line=>{
  const t=line.startsWith('### ')?'h3':line.startsWith('## ')?'h2':line.startsWith('> ')?'blockquote':line.startsWith('- ')?'li':line.startsWith('/')?'pre':'p';
  const body=t==='pre'?esc(line):esc(line.replace(/^(### |## |> |- )/,'')).replace(/\*\*([^*]+?)\*\*/g,'<b>$1</b>');
  return '<'+t+'>'+(body||'<br>')+'</'+t+'>';
 }).join('');
}
function markup(text,esc,rich){
 const wrap=document.createElement('div');
 if(rich){
  const tpl=document.createElement('template');tpl.innerHTML=rich;
  wrap.innerHTML=clean(tpl.content,esc);
 }else wrap.innerHTML=legacy(text,esc);
 GuideBlocks.flatten(wrap);
 GuideLinks.decorate(wrap);
 return '<div class="bodytext">'+wrap.innerHTML+'</div>';
}

function prepare(box,refs){
 const used=new Set();
 let lost=false;
 for(const line of box.querySelectorAll('p,h2,h3,div,li,blockquote,pre,hr')){
  if(!valid(line.dataset.block)||used.has(line.dataset.block))line.dataset.block='b'+crypto.randomUUID();
  used.add(line.dataset.block);
 }
 for(const n of box.querySelectorAll('[data-ref]')){
  const key=n.dataset.ref,ref=refs.find(r=>r.key===key);
  if(used.has(key)||!ref||n.textContent!==ref.text||n.closest('a,pre,code')||n.closest('p,li,blockquote,h2,h3')?.textContent.trimStart().startsWith('/')){
   n.removeAttribute('data-ref');lost=true;
  }
  used.add(key);
 }
 return lost;
}
function encode(doc){
 const wrap=document.createElement('div');
 wrap.innerHTML=doc.rich;
 GuideBlocks.flatten(wrap);
 const refs=doc.references||[];
 prepare(wrap,refs);
 function part(n){
  if(n.nodeType===3)return n.data;
  const tag=n.localName;
  if(tag==='br')return {tag};
  if(tag==='img')return {tag,id:n.dataset.photo};
  if(tag==='a')return {tag,href:n.href,mode:n.dataset.mode,caption:n.dataset.caption,summary:n.dataset.summary,label:n.textContent};
  if(tag==='span'){
   const item=refs.find(r=>r.key===n.dataset.ref);
   return item?{tag:'ref',key:item.key,text:item.text,ref:item.ref}:n.textContent;
  }
  return {tag,children:Array.from(n.childNodes,part)};
 }
 const blocks=Array.from(wrap.querySelectorAll('p,li,h2,h3,pre,blockquote,hr'),n=>({tag:n.localName,id:n.dataset.block,children:Array.from(n.childNodes,part)}));
 const {rich,references,media,text,...fields}=doc;
 return {...fields,blocks};
}
let cleanup=[],controller,lastPreview;
function clear(keepPreview=false){
 if(!keepPreview)lastPreview=null;
 controller?.abort();
 cleanup.splice(0).forEach(fn=>fn?.());
}
async function mount(root,refs=[],surface='guide_reader'){
 clear(surface==='guide_editor');
 const nodes=Array.from(root.querySelectorAll('.bodytext span[data-ref]'));
 const items=nodes.map(n=>refs.find(r=>r.key===n.dataset.ref&&r.text===n.textContent));
 const hint=root.querySelector('#linked');
 const status=s=>{if(hint)hint.textContent=s;};
 const terms=window.WBTerms;
 if(!nodes.length)return status('选中正文里的名称，再用「插入 · 资料库词条」关联。');
 status('已标记 '+nodes.length+' 处引用 · 未能解析的词条显示原文');
 if(!terms?.resolve||!terms.mount||items.some(i=>!i))return;
 controller=new AbortController();
 const {signal}=controller;
 try{
  const keys=items.map(i=>i.ref);
  const key=surface==='guide_editor'?JSON.stringify(keys):'';
  const hit=key&&lastPreview?.key===key&&lastPreview.expires>Date.now();
  const batch=hit?lastPreview.batch:await terms.resolve(keys,{signal});
  if(signal.aborted)return;
  if(key&&!hit)lastPreview={key,batch,expires:Date.now()+30000};
  let count=0;
  batch.items.forEach((result,i)=>{
   const n=nodes[i];
   if(result.status!=='ok'||!n?.isConnected)return;
   const off=terms.mount(n,result,{surface});
   cleanup.push(off);count++;
  });
  status('已关联 '+count+' 处词条'+(count<items.length?' · 另有 '+(items.length-count)+' 处暂不可用':' · 悬停或聚焦查看'));
 }catch{/* The original text is already visible. */}
}
const picker='<div class="field" id="gearBox" hidden><div class="tools"><input id="termQuery" type="search" maxlength="100" placeholder="名称、别名或编号" aria-label="资料库关键词">'+
 '<select id="kind" aria-label="引用类型"><option value="">全部类型</option><option value="item">装备</option><option value="spell">技能</option><option value="encounter">首领</option><option value="set_effect">套装效果</option></select>'+
 '<select id="branch" aria-label="游戏分支"><option value="">所有分支</option><option value="live">正式服</option><option value="ptr">PTR</option></select></div><div id="matches" aria-live="polite"></div></div>';
function setup($,editor,choose,signal){
 const query=$('#termQuery'),results=$('#matches');
 let timer,request;
 signal.addEventListener('abort',()=>{clearTimeout(timer);request?.abort();});
 async function search(offset=0){
  const q=query.value.trim();
  if(!window.WBTerms?.search)return results.textContent='资料库暂不可用，正文仍可正常保存。';
  if(offset===0)results.scrollTop=0;
  if(!q)return results.textContent='输入名称后，按类型和版本选择对应词条。';
  if(!offset)results.textContent='正在查找…';
  const current=request=new AbortController();
  try{
   const ctx={edition:'retail',offset:String(offset)};
   if($('#kind').value)ctx.type=$('#kind').value;
   if($('#branch').value)ctx.branch=$('#branch').value;
   const {items,hasMore}=await WBTerms.search(q,ctx,{signal:current.signal});
   if(current.signal.aborted)return;
   results.querySelector('[data-more]')?.remove();
   if(!offset)results.textContent=items.length?'':'暂无匹配的公开词条，可保留普通文字。';
   for(const item of items){
    const b=document.createElement('button');
    if(Number.isSafeInteger(item.iconId)){
     const image=document.createElement('img');image.src='/api/terms/icons/'+item.iconId+'.webp';
     image.width=image.height=28;image.alt='';b.append(image);
    }
    const label=document.createElement('span');
    label.textContent=item.name+(item.ref.type==='spell'?'　ID '+item.ref.id:'')+' · '+item.scope;
    b.append(label);
    b.onclick=()=>choose(item);results.append(b);
   }
   if(hasMore){
    const next=document.createElement('button');next.type='button';next.dataset.more='';next.textContent='更多匹配词条';
    next.onclick=()=>{next.disabled=true;search(offset+items.length);};results.append(next);
   }
  }catch{if(!current.signal.aborted)results.textContent='暂时无法查询，稍后可重试。';}
 }
 query.oninput=$('#kind').onchange=$('#branch').onchange=()=>{
  request?.abort();clearTimeout(timer);results.replaceChildren();timer=setTimeout(search,250);
 };
 return ()=>{query.value=editor.selected().trim().slice(0,100);query.oninput();query.focus();};
}
window.GuideEquipment={link,clean,legacy,markup,prepare,encode,mount,clear,picker,setup};
})();
