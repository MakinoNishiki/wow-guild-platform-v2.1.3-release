'use strict';
const specs=require('../../js/wbRaidSpecs.js');
const photos=/^photo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=/^[a-zA-Z0-9_-]{1,64}$/;
const types=['spell','item','encounter','set_effect'];
const tags=['团本','大秘境','PvP','单体','AOE','ADD','双目标','转火','多阶段'];
function check(ok,message='稿件格式不正确，请检查后重试'){
 if(!ok)throw Object.assign(new Error(message),{status:400});
}
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function field(s,max){
 if(s==null)return '';
 check(typeof s==='string'&&s.length<=max&&!s.includes('\0'),'输入过长或含无效字符');
 return s;
}
function link(raw){
 let url;
 try{url=new URL(field(raw,2048));}catch{}
 check(url&&['http:','https:'].includes(url.protocol)&&!url.username&&!url.password,'请输入完整的 http 或 https 网页地址');
 return url.href;
}
function validateRef(r){
 check(r&&types.includes(r.type)&&r.edition==='retail'&&['live','ptr'].includes(r.branch));
 const result={};
 for(const k of ['type','id','edition','branch','version','revision','variant']){
  if(k==='variant'&&r[k]===undefined)continue;
  const value=field(r[k],180);check(value.trim()&&!/[\x00-\x1f]/.test(value),'词条标识不完整，请重新选择');
  result[k]=value;
 }
 return result;
}
// The browser sends a small document tree, never arbitrary HTML. Rebuild both
// renderable markup and UTF-16 anchors from the same text on the trusted side.
function buildDocument(d){
 check(d&&Array.isArray(d.blocks)&&d.blocks.length<=3000);
 const title=field(d.title,60),deck=field(d.deck,90),origin=field(d.origin,16);
 check(['','original','reprint'].includes(origin));
 const spec=specs.byId(d.specId),[cls,name]=spec?spec.name.split('·'):[field(d.cls,20),''];
 check(!d.specId||spec&&cls===d.cls&&name===d.spec,'职业和专精不匹配');
 const media=new Set(),references=[],blockIds=new Set(),keys=new Set(),lines=[];
 let lead='',images=0,links=0;
 function photo(value){check(photos.test(value));media.add(value);return value;}
 const cover=d.cover?photo(d.cover):'';
 const frames={};
 for(const place of ['home','guides','mine']){
  const f=d.frames?.[place];if(!f)continue;
  const {x,y,w,h}=f;
  check([x,y,w,h].every(Number.isFinite)&&x>=-1e-6&&y>=-1e-6&&w>0&&h>0&&x+w<=1.000001&&y+h<=1.000001,'封面取景范围无效');
  frames[place]={x,y,w,h};
 }
 function block(b){
  check(b&&id.test(b.id||'')&&!blockIds.has(b.id)&&['p','h2','h3','blockquote','li','pre','hr'].includes(b.tag));
  blockIds.add(b.id);
  let text='';
  function render(parts,depth=0,skip=false){
   check(Array.isArray(parts)&&depth<=15);
   return parts.map(n=>{
    if(typeof n==='string'){
     const s=field(n,60000).replace(/\r\n?/g,'\n');text+=s;return escape(s);
    }
    check(n&&typeof n==='object');
    if(n.tag==='br'){text+='\n';return '<br>';}
    if(n.tag==='img'){
     check(++images<=9,'正文最多 9 张插图');
     return '<img data-photo="'+photo(n.id)+'" alt="正文插图">';
    }
    if(n.tag==='a'){
     check(!skip&&++links<=150);
     const href=link(n.href),mode=n.mode==='card'?'card':n.mode==='url'?'url':'text';
     const caption=field(n.caption,120),summary=field(n.summary,180);
     const label=mode==='text'?field(n.label,2048)||href:href;
     text+=label;
     return '<a href="'+escape(href)+'" data-mode="'+mode+'"'+(mode==='card'?' contenteditable="false" data-caption="'+escape(caption)+'" data-summary="'+escape(summary)+'"':'')+' target="_blank" rel="noopener noreferrer nofollow">'+escape(label)+'</a>';
    }
    if(n.tag==='ref'){
     check(!skip&&b.tag!=='pre'&&!text.trimStart().startsWith('/')&&id.test(n.key||'')&&!keys.has(n.key)&&references.length<300,'引用已错位或重复，请重新选择');
     const label=field(n.text,180);check(label.trim()&&!label.includes('\n'));
     keys.add(n.key);
     references.push({key:n.key,blockId:b.id,start:text.length,end:text.length+label.length,text:label,ref:validateRef(n.ref)});
     text+=label;
     return '<span data-ref="'+n.key+'">'+escape(label)+'</span>';
    }
    check(['b','strong','em','i','u','code'].includes(n.tag));
    return '<'+n.tag+'>'+render(n.children,depth+1,skip||n.tag==='code')+'</'+n.tag+'>';
   }).join('');
  }
  if(b.tag==='hr')return '<hr>';
  const body=render(b.children);
  if(!lead&&!['h2','h3','pre'].includes(b.tag)&&text.trim()&&!text.trim().startsWith('/'))lead=text.trim().slice(0,90);
  lines.push(text);
  return '<'+b.tag+' data-block="'+b.id+'">'+(body||'<br>')+'</'+b.tag+'>';
 }
 const rich=d.blocks.map(block).join(''),text=lines.join('\n').trim();
 check(text.length<=60000&&rich.length<=250000,'单篇最多 6 万字，请减少内容或格式');
 const source=origin==='reprint'?field(d.source,2048):'';
 const selected=d.tags||[];check(Array.isArray(selected)&&selected.every(t=>tags.includes(t)));
 return {title,deck,lead,text,rich,cls,spec:name,specId:spec?.id||null,tags:[...new Set(selected)],
  origin,credit:origin==='reprint'?field(d.credit,60):'',source,ai:d.ai===true,sponsor:d.sponsor===true,
  video:/data-mode="card"/.test(rich)&&/<a href="https?:\/\/(?:www\.|m\.)?(?:bilibili\.com\/video\/|youtube\.com\/|youtu\.be\/|douyin\.com\/video\/)/i.test(rich),
  terms:[...new Set(references.map(r=>r.text))],
  cover,frames,size:field(d.size,64),media:[...media],references};
}
module.exports={buildDocument,field,photos,link,check,escape};
