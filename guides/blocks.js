(() => {
'use strict';
const names={paragraph:'p',heading:'h2',subheading:'h3',quote:'blockquote',bullet:'li'};
const block='p,h2,h3,blockquote,li,pre,div';
const element=n=>n?.nodeType===1?n:n?.parentElement;
function groupLists(root){
 for(const n of [...root.children])if(n.matches('li')){
  let ul=n.previousElementSibling;
  if(!ul?.matches('ul')){ul=document.createElement('ul');n.before(ul);}
  ul.append(n);
 }
}
// Recover old browser-generated nested headings/quotes. Each leaf keeps its own type.
function flatten(root){
 // Old formatBlock could nest entire lists under headings and quotes. Only those broken
 // wrappers (and their empty parser-generated paragraphs) need a spacing repair.
 const repair=!!root.querySelector('h2 :is(p,blockquote,ul,ol,li,div),blockquote :is(ul,ol,blockquote,h2)')||
  (!!root.querySelector('h2 + h2')&&!root.querySelector('h2').textContent.trim()&&!!root.querySelector('ul'));
 const result=document.createDocumentFragment();
 function walk(container,tag){
  let line;
  for(const n of [...container.childNodes]){
   if(n.nodeType===1&&n.matches(block+',ul,ol,hr')){
    line=null;
    if(n.matches('hr'))result.append(n);
    else walk(n,n.matches('ul,ol,div')?'p':n.localName);
   }else if(n.nodeType===1&&n.querySelector(block)){
    line=null;walk(n,tag);
   }else{
    if(!line){line=document.createElement(tag);if(container.dataset.block)line.dataset.block=container.dataset.block;result.append(line);}
    line.append(n);
   }
  }
  if(!container.hasChildNodes()&&!line&&container!==root&&!container.matches('ul,ol')){
   const empty=document.createElement(tag);empty.append(document.createElement('br'));result.append(empty);
  }
 }
 walk(root,'p');
 root.replaceChildren(result);
 if(repair){
  const blank=n=>n&&!n.textContent.trim()&&!n.matches('hr')&&!n.querySelector('img,a');
  for(const n of [...root.children]){
   if(!blank(n))continue;
   const prev=n.previousElementSibling,next=n.nextElementSibling;
   if(!prev||!next||blank(next)||prev.matches('li,h2,h3')||next.matches('li,h2,h3'))n.remove();
  }
 }
 groupLists(root);
 if(!root.lastChild||root.lastChild.nodeName==='HR')root.insertAdjacentHTML('beforeend','<p><br></p>');
}
function editor(box,toolbar,signal,update){
 const buttons=[...toolbar.querySelectorAll('[data-op]')];
 const undo=[],redo=[];
 let stored,busy=false;
 const selection=()=>getSelection();
 const inside=()=>selection().rangeCount&&box.contains(selection().anchorNode)&&box.contains(selection().focusNode);
 function blocks(){
  if(!inside())return [];
  const r=selection().getRangeAt(0);
  if(r.collapsed){
   const n=r.startContainer;
   const target=n===box?box.childNodes[r.startOffset]||box.lastChild:n;
   const b=element(target)?.closest(block);
   return b&&b!==box&&box.contains(b)?[b]:[];
  }
  return [...box.querySelectorAll(block)].filter(n=>r.intersectsNode(n)&&!(r.endOffset===0&&n.contains(r.endContainer)));
 }
 function remember(){
  if(!inside())return;
  stored=selection().getRangeAt(0).cloneRange();
  const selected=blocks();
  for(const b of buttons){
   const op=b.dataset.op;
   if(op==='undo'||op==='redo'){b.disabled=!(op==='undo'?undo:redo).length;continue;}
   const on=op==='bold'?document.queryCommandState('bold'):selected.length>0&&selected.every(n=>n.matches(names[op]));
   b.setAttribute('aria-pressed',String(on));
  }
 }
 function focus(){
  const r=stored?.cloneRange();
  box.focus();
  if(r&&box.contains(r.commonAncestorContainer)){selection().removeAllRanges();selection().addRange(r);}
  else if(!inside())selection().collapse(box,box.childNodes.length);
 }
 function point(node,i){
  const path=[];
  for(let n=node;n&&n!==box;n=n.parentNode)path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes,n));
  return [path,i];
 }
 function snapshot(){
  const r=inside()?selection().getRangeAt(0):stored;
  return {html:box.innerHTML,pos:r&&[point(r.startContainer,r.startOffset),point(r.endContainer,r.endOffset)]};
 }
 function saveStep(){
  const item=snapshot();
  if(undo.at(-1)?.html!==item.html){undo.push(item);if(undo.length>100)undo.shift();}
  redo.length=0;
 }
 function restore(stack,other){
  const item=stack.pop();if(!item)return;
  other.push(snapshot());box.innerHTML=item.html;
  const resolve=([path,i])=>[path.reduce((n,j)=>n.childNodes[j],box),i];
  if(item.pos)selection().setBaseAndExtent(...resolve(item.pos[0]),...resolve(item.pos[1]));
  else selection().collapse(box,0);
 }
 function swap(node,tag){
  if(node.matches(tag))return node;
  if(node.matches('li')){
   const list=node.parentElement;
   if(list.matches('ul,ol')){
    const tail=list.cloneNode(false);
    while(node.nextSibling)tail.append(node.nextSibling);
    list.after(node);
    if(tail.childNodes.length)node.after(tail);
    if(!list.childNodes.length)list.remove();
   }
  }
  const fresh=document.createElement(tag);
  if(node.dataset.block)fresh.dataset.block=node.dataset.block;
  fresh.append(...node.childNodes);node.replaceWith(fresh);
  if(!fresh.childNodes.length)fresh.append(document.createElement('br'));
  return fresh;
 }
 function ensureLine(){
  if(!box.firstChild)box.innerHTML='<p><br></p>';
  const r=selection().getRangeAt(0);
  const points=[r.startContainer,r.startOffset,r.endContainer,r.endOffset];
  let line;
  for(const n of [...box.childNodes]){
   if(n.nodeType===1&&n.matches(block+',ul,ol,hr')){line=null;continue;}
   if(!line){line=document.createElement('p');n.before(line);}
   line.append(n);
  }
  selection().setBaseAndExtent(...points);
  if(r.collapsed&&selection().anchorNode===box){
   const end=points[1]>0;
   const line=end?box.lastElementChild:box.firstElementChild;
   selection().collapse(line,end?line.childNodes.length:0);
  }
 }
 function transform(op){
  ensureLine();
  const selected=blocks();
  if(!selected.length)return;
  const tag=selected.every(n=>n.matches(names[op]))?'p':names[op];
  const r=selection().getRangeAt(0);
  const ends=[[r.startContainer,r.startOffset],[r.endContainer,r.endOffset]];
  const replacements=new Map(selected.map(n=>[n,swap(n,tag)]));
  groupLists(box);
  for(const end of ends)if(replacements.has(end[0]))end[0]=replacements.get(end[0]);
  if(ends.every(([n,i])=>box.contains(n)&&i<=(n.length??n.childNodes.length)))selection().setBaseAndExtent(...ends.flat());
  else selection().collapse(replacements.get(selected[0]),0);
 }
 function run(fn,history=true){
  focus();if(history)saveStep();busy=true;
  try{fn();}finally{busy=false;}
  remember();update();
 }
 function op(key){
  if(key==='undo'||key==='redo')run(()=>key==='undo'?restore(undo,redo):restore(redo,undo),false);
  else run(()=>key==='bold'?document.execCommand('bold'):transform(key));
  GuideInsights.count('format');
 }
 function shortcut(key){
  run(()=>{
   ensureLine();
   const current=blocks()[0];
   if(!current)return;
   const line=swap(current,names[key]);
   line.replaceChildren(document.createElement('br'));groupLists(box);
   selection().collapse(line,0);
  });
 }
 function insert(html){
  run(()=>{
   if(html.startsWith('<a ')||html.startsWith('<span data-ref=')){
    ensureLine();
    const r=selection().getRangeAt(0);
    r.deleteContents();
    const fragment=r.createContextualFragment(html);
    const last=fragment.lastChild;
    if(last.nodeType===1&&last.matches('a[data-mode=card]')&&!r.startContainer.childNodes[r.startOffset])fragment.append('\u00a0');
    const end=fragment.lastChild;
    r.insertNode(fragment);
    r.setStartAfter(end);r.collapse(true);
    selection().removeAllRanges();selection().addRange(r);
    return;
   }
   document.execCommand('insertHTML',false,html);
   if(!/<(?:p|blockquote|h[23]|li|pre)>/.test(html))return;
   // A range marker survives unwrapping a native insertion in a quote or list.
   const marker=document.createElement('span');
   const r=selection().getRangeAt(0);
   r.insertNode(marker);flatten(box);
   const line=marker.parentElement;
   const offset=[...line.childNodes].indexOf(marker);
   marker.remove();
   if(!line.firstChild)line.append(document.createElement('br'));
   selection().collapse(line,offset);
  });
 }
 function split(separator=false){
  ensureLine();
  const r=selection().getRangeAt(0);
  if(!r.collapsed)r.deleteContents();
  const current=blocks()[0];
  if(!current)return;
  const list=current.matches('li');
  if(list&&!separator&&!current.textContent&&!current.querySelector('img')){
   selection().collapse(swap(current,'p'),0);return;
  }
  const tail=document.createRange();
  tail.selectNodeContents(current);tail.setStart(r.startContainer,r.startOffset);
  const fragment=tail.extractContents();
  const line=document.createElement(list&&!separator?'li':'p');
  if(fragment.textContent||fragment.querySelector('img, a'))line.append(fragment);
  else line.append(document.createElement('br'));
  if(!current.firstChild)current.append(document.createElement('br'));
  if(separator){
   const anchor=list?current.parentElement:current;
   anchor.after(document.createElement('hr'),line);
  }else current.after(line);
  selection().collapse(line,0);
  line.scrollIntoView({block:'nearest'});
 }
 for(const b of buttons){
  b.onmousedown=e=>e.preventDefault();b.onclick=()=>op(b.dataset.op);
  if(['undo','redo'].includes(b.dataset.op))b.disabled=true;
 }
 document.addEventListener('selectionchange',remember,{signal});
 box.addEventListener('beforeinput',e=>{
  if(busy)return;
  if(e.inputType==='insertParagraph'){e.preventDefault();remember();run(()=>split());return;}
  if(['historyUndo','historyRedo'].includes(e.inputType)){e.preventDefault();op(e.inputType==='historyUndo'?'undo':'redo');return;}
  if(!e.isComposing)saveStep();
 },{signal});
 box.addEventListener('compositionstart',saveStep,{signal});
 box.addEventListener('input',()=>{if(!busy)remember();},{signal});
 box.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey)return;
  if(e.ctrlKey||e.metaKey){
   const opName={z:e.shiftKey?'redo':'undo',y:'redo',b:'bold'}[e.key.toLowerCase()];
   if(opName){e.preventDefault();remember();op(opName);}
  }
 },{signal});
 return {remember,op,run,selected:()=>stored?.toString()||'',insert,shortcut,divider:()=>run(()=>split(true)),busy:()=>busy};
}
window.GuideBlocks={editor,flatten};
})();
