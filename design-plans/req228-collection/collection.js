const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
function el(tag,content,cls) {
  const node=document.createElement(tag);
  if(content!==null) node.textContent=content;
  if(cls) node.className=cls;
  return node;
}
const narrow=matchMedia('(max-width:899px)');
const labels={open:'打开图鉴',scope:'切换清单',filter:'切换分类',search:'搜索命中',empty:'搜索无结果',
  item:'选择物品',dye:'切换难度',source:'展开来源',shop_try:'试穿成功',
  shop_body:'切换体型',shop_save:'保存搭配',shop_share:'复制分享',shop_import:'导入搭配',shop_receive:'打开分享',
  outfit:'查看搭配来源',light:'切换装备光效',motion:'播放动态卡片',retry:'重新加载成功',error:'预览失败'};
const stats={};
function count(action) {
  const node=stats[action];
  if(node) node.textContent=Number(node.textContent)+1;
}
for(const [key,label] of Object.entries(labels)){
  stats[key]=el('dd','0');
  $('#events').append(el('dt',label),stats[key]);
}

let data,item,current,scope='looks',mode='普通',controller,viewer;
let expanded=false,reading=false,scrollYBefore=0,opening=false,lighting=true;
const variations=row=>row.variants.filter(v=>v.appearance&&v.source);
const defaultLook=(row,difficulty)=>variations(row).find(v=>v.difficulty===difficulty);
const icon=row=>'icons/'+row.icon+'.webp';
const poster=v=>
  'models/'+v.key+(lighting&&!v.cloth&&v.lit?'-lit':v.plain?'-plain':'')+'.jpg';
const motionOK=matchMedia('(prefers-reduced-motion: no-preference)');
let stopCard;
// Only request the hovered colour. Never keep a row of hidden animations playing.
function playCard(tile){
  stopCard?.();
  if(!motionOK.matches||document.hidden||navigator.connection?.saveData)return;
  const row=data.items.find(r=>r.id===+tile.dataset.item);
  const v=defaultLook(row,mode),box=tile.querySelector('.thumb');
  if(!v?.motion||!box||(!lighting&&!v.cloth))return;
  const motion=el('img',null,'glimpse');
  motion.alt='';
  const stop=()=>{
    clearTimeout(timer);
    motion.onload=motion.onerror=null;
    motion.remove();
    if(stopCard===stop)stopCard=null;
  };
  stopCard=stop;
  const timer=setTimeout(()=>{
    motion.onload=()=>{
      if(!box.isConnected){stop();return}
      box.append(motion);count('motion');
    };
    motion.onerror=stop;
    motion.src='models/'+v.key+'-motion.webp';
  },180);
}
motionOK.addEventListener('change',()=>stopCard?.());
document.addEventListener('visibilitychange',()=>stopCard?.());
const category=row=>['单手','双手'].includes(row.slot)?'武器':variations(row).length?'护甲':row.type;
const parts=row=>row.slot&&!row.type.includes(row.slot)?row.type+' · '+row.slot:row.type;
const sourceNote=row=>row.variants.length?row.variants.map(v=>v.difficulty).join('、'):'具体难度待核对';
const message=text=>{$('#message').textContent=text;$('#message').hidden=!text};
const contains=(text,query)=>String(text).toLowerCase().includes(query);
function searchVariant(row,q){
  return variations(row).find(v=>[v.appearance,v.source,...v.others.flatMap(x=>[x.name,x.id,x.source,x.boss,x.raid])]
    .filter(Boolean).some(text=>contains(text,q)));
}
function thumbnail(row,v,onlyPoster=false) {
  const image=el('img',null);
  image.alt='';
  function showIcon(){
    image.className='icon';
    image.onerror=()=>{image.replaceWith(el('small','暂无图标'))};
    image.src=icon(row);
  }
  if(v?.poster) {
    image.onerror=()=>{
      if(/-(lit|plain)\.jpg$/.test(image.src)){image.src='models/'+v.key+'.jpg';return}
      if(onlyPoster)image.remove();else showIcon();
    };
    image.src=poster(v);
  } else if(!onlyPoster) showIcon();
  else return null;
  return image;
}
function showScope(){
  for(const btn of $$('[data-scope]')) btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
  const list=data.items.filter(row=>scope==='all'||variations(row).length);
  const kind=$('#kind'),old=kind.value;
  kind.replaceChildren(new Option('全部分类',''));
  for(const type of new Set(list.map(category))) kind.add(new Option(type,type));
  if([...kind.options].some(o=>o.value===old)) kind.value=old;
}
function fillGrid() {
  stopCard?.();
  const kind=$('#kind').value,q=$('#search').value.trim().toLowerCase();
  const active=data.items.filter(row=>(scope==='all'||variations(row).length)&&(!kind||category(row)===kind)
    &&(!q||[row.id,row.name,row.type,row.slot,row.boss].some(v=>v&&contains(v,q))||searchVariant(row,q)));
  $('#reset').disabled=!kind&&!$('#search').value;
  $('#empty').hidden=!!active.length;
  $('#count').textContent='共 '+active.length+' 件';
  if(!active.includes(item)) item=active[0];
  // A pasted appearance or source number must take the player to that colour.
  if(item&&/^\d{4,}$/.test(q)){
    const found=variations(item).find(v=>[v.source,v.appearance,...v.others.map(o=>o.source)].includes(+q));
    if(found) mode=found.difficulty;
  }
  const fragment=document.createDocumentFragment();
  for(const row of active) {
    const tile=el('button',null,'tile'),v=defaultLook(row,mode);
    tile.dataset.item=row.id;
    const box=el('span',null,'thumb');
    box.append(thumbnail(row,v));
    const meta=el('small',null);
    meta.append(el('span',row.type),el('span',v?mode:row.variants.length===1?row.variants[0].difficulty:''));
    tile.append(box,el('b',row.name),meta);
    if(data.enhanced&&v){
      tile.onpointerenter=e=>{if(e.pointerType==='mouse')playCard(tile)};
      tile.onfocus=()=>{if(tile.matches(':focus-visible'))playCard(tile)};
      tile.onblur=tile.onpointerleave=()=>stopCard?.();
    }
    tile.addEventListener('click',()=>{
      if(narrow.matches&&!reading) scrollYBefore=window.scrollY;
      const push=narrow.matches&&!reading;
      reading=true;
      if(item!==row||push) count('item');
      item=row;
      showItem(push);
      if(narrow.matches) {
        window.scrollTo(0,0);
        $('#back').focus({preventScroll:true});
      }
    });
    fragment.append(tile);
  }
  $('#tiles').replaceChildren(fragment);
  showItem();
}
function switchScope(next,clear=false) {
  scope=next;
  if(clear) {$('#kind').value='';$('#search').value=''}
  showScope();
  fillGrid();
}
function syncAddress(push=false) {
  const url=new URL(location.href);
  url.hash=item&&(!narrow.matches||reading)?'/item/'+item.id+(current?'/'+current.source:''):'';
  if(url.href===location.href) return;
  if(push) history.pushState({detail:true},'',url);
  else history.replaceState(history.state,'',url);
}
function showItem(push=false) {
  stopCard?.();
  controller?.abort();
  viewer=null;
  message('');
  for(const b of $$('.tile')) b.setAttribute('aria-pressed',String((!narrow.matches||reading)&&+b.dataset.item===item?.id));
  $('#gallery').hidden=narrow.matches&&reading&&!!item;
  $('#detail').hidden=!item||(narrow.matches&&!reading);
  current=item&&defaultLook(item,mode);
  syncAddress(push);
  if($('#detail').hidden) return;
  $('#chosen').textContent=item.name;
  const img=$('#detail-icon');
  img.hidden=false;
  img.onerror=()=>{img.hidden=true};
  img.src=icon(item);
  const dyes=$('#dyes');
  dyes.replaceChildren();
  dyes.hidden=!current;
  for(const v of variations(item)) {
    const button=el('button',null,'dye');
    button.dataset.source=v.source;
    const pic=thumbnail(item,v,true);
    if(pic) button.append(pic);
    button.append(el('span',v.difficulty));
    button.onclick=()=>{
      if(v===current) return;
      mode=v.difficulty;current=v;
      count('dye');
      syncAddress();
      for(const tile of $$('.tile')){
        const row=data.items.find(r=>r.id===+tile.dataset.item),look=defaultLook(row,mode);
        if(!look) continue;
        tile.querySelector('.thumb').replaceChildren(thumbnail(row,look));
        tile.querySelector('small span:last-child').textContent=mode;
      }
      display();
    };
    dyes.append(button);
  }
  display();
}
function display(retrying=false){
  stopCard?.();
  controller?.abort();
  controller=new AbortController();
  viewer=null;
  message('');
  const v=current,row=item;
  for(const btn of $$('.dye')) btn.setAttribute('aria-pressed',String(+btn.dataset.source===v.source));
  $('#sub').textContent=parts(row)+'　·　'+(v?mode+'难度':'物品 '+row.id);
  $('#try').hidden=!v;
  $('#try').disabled=!v?.tryOn||opening;
  $('#try').textContent=v?.tryOn?'角色试穿':'暂不可试穿';
  let reason='';
  if(!v) reason=(row.type==='玩具'||row.type==='家宅装饰'?row.type:'这件'+row.type)+'没有可试穿的装备外观。';
  else if(!v.tryOn) reason='此配色的试穿模型暂未就绪，可先查看来源。';
  $('#reason').textContent=reason;
  $('#reason').hidden=!reason;
  showSources();
  draw(row,v,controller.signal,retrying);
}
function showSources() {
  const area=$('#sources'),v=current,row=item,others=v?.others||[];
  const open=expanded||!v;
  $('#locate').hidden=!v;
  $('#locate').setAttribute('aria-expanded',String(open));
  $('#locate').textContent=open?'收起来源':others.length?'掉落来源与同款 ('+others.length+')':'掉落来源';
  area.hidden=!open;
  area.replaceChildren();
  if(!open) return;
  area.append(el('b',data.raid+'　/　'+row.boss),el('p',v?v.difficulty+'难度 · 基础配色，装备升级后可能改变。':sourceNote(row)));
  if(v) area.append(el('p','物品 '+row.id+'　外观 '+v.appearance+'　来源 '+v.source,'source-num'));
  if(others.length){
    area.append(el('b','同款外观'));
    for(const alt of others) {
      const where=alt.raid&&alt.boss?alt.raid+' · '+alt.boss+' · '+v.difficulty:'获取途径待核对';
      const line=el('p',alt.name+'（'+alt.id+'）');
      line.append(el('br',null),el('span',where,'source-num'));
      area.append(line);
    }
  }
}
function retryPreview(){
  // Rebuild images dropped by the error handlers, keeping the current source ID.
  stopCard?.();
  for(const tile of $$('.tile')){
    const row=data.items.find(r=>r.id===+tile.dataset.item);
    const v=defaultLook(row,mode);
    if(v)tile.querySelector('.thumb').replaceChildren(thumbnail(row,v));
  }
  for(const button of $$('.dye')){
    const v=variations(item).find(v=>v.source===+button.dataset.source);
    const image=thumbnail(item,v,true);
    button.querySelector('img')?.remove();
    if(image)button.prepend(image);
  }
  const iconNode=$('#detail-icon');
  iconNode.hidden=false;
  iconNode.src=icon(item);
  display(true);
}
async function draw(row,v,signal,retrying){
  const pic=$('#portrait'),note=$('#model-note'),tools=$('#model-actions'),retry=$('#retry-model');
  tools.hidden=retry.hidden=$('#light').hidden=true;
  retry.onclick=retryPreview;
  $('#stage').hidden=!v;
  $('.detail-actions').hidden=!v;
  if(!v){pic.hidden=true;return}
  const interactive=v.glb||data.enhanced&&v.tryOn;
  let reported=false,rendered=false;
  function failed(label){
    if(signal.aborted||reported)return;
    reported=true;
    note.textContent=label;
    retry.hidden=false;
    count('error');
    // An already open tab can outlive its local preview process.
    fetch('catalog.json',{method:'HEAD',cache:'no-store',signal}).catch(()=>{
      if(!signal.aborted)note.textContent='本机预览已断开，恢复后请重试';
    });
  }
  function fallback(){
    if(signal.aborted||rendered)return;
    pic.className='icon';pic.alt=row.name+'图标';
    pic.onerror=()=>{pic.hidden=true};
    pic.src=icon(row);
    if(!interactive)failed('外观图暂不可用');
  }
  pic.hidden=false;
  pic.className='';
  pic.alt=row.name+' · '+v.difficulty+'外观';
  pic.onload=null;
  note.textContent=interactive?'正在加载 3D…':'人类体型 1 · 试穿示例';
  if(v.poster||v.plain||v.lit){
    pic.onerror=()=>{
      if(signal.aborted||rendered)return;
      if(/-(lit|plain)\.jpg$/.test(pic.src)){pic.src='models/'+v.key+'.jpg';return}
      fallback();
    };
    if(retrying&&!interactive)pic.onload=()=>{if(!signal.aborted&&!reported)count('retry')};
    pic.src=poster(v);
  }else fallback();
  if(!interactive)return;
  const fail=()=>{
    if(signal.aborted)return;
    rendered=false;
    tools.hidden=$('#light').hidden=true;pic.hidden=false;
    failed('3D 暂不可用，仍可查看来源');
  };
  let imported=false;
  try {
    const createViewer=v.glb?(await import('./display.js?v=20261217.3')).createViewer:
      (await import('./clothes.js?v=20261217.3')).garment;
    imported=true;
    if(signal.aborted)return;
    const next=await createViewer({host:$('#model'),itemId:v.key,metadata:row,signal,onError:fail});
    if(signal.aborted){next.destroy();return}
    viewer=next;
    rendered=true;
    pic.hidden=true;tools.hidden=false;
    if(data.enhanced){
      const toggle=$('#light');
      toggle.hidden=!!v.cloth;
      toggle.disabled=next.missing||!next.layers;
      if(next.missing||(!v.cloth&&!next.layers))failed('光效载入失败，可查看原始外观');
      else applyLight();
    }else note.textContent='拖动旋转 · 滚轮缩放 · 未含光效';
    if(retrying&&!reported)count('retry');
  }catch{
    fail();
    if(!signal.aborted&&!imported){
      // Module load failures are cached in the document. Retain the deep link.
      retry.onclick=async()=>{
        try{
          const r=await fetch('catalog.json',{method:'HEAD',cache:'no-store',signal});
          if(r.ok&&!signal.aborted)location.reload();
        }catch{if(!signal.aborted)note.textContent='本机预览已断开，恢复后请重试'}
      };
    }
  }
}
function applyLight(){
  const btn=$('#light'),enabled=lighting&&!btn.disabled;
  viewer?.setEffects(enabled);
  btn.setAttribute('aria-pressed',String(enabled));
  btn.textContent=enabled?'光效开':'光效关';
  const label=current.cloth?(item.slot==='胸部'?'材质反射 · 无自发光':'原始材质 · 无自发光'):enabled?'客户端光效贴图':'原始材质';
  $('#model-note').textContent=label+' · 拖动旋转 · 滚轮缩放';
}
function toggleLight(){
  stopCard?.();
  lighting=!lighting;count('light');applyLight();
  for(const b of $$('.tile,.dye')){
    const row=b.dataset.item?data.items.find(r=>r.id===+b.dataset.item):item;
    const v=b.dataset.item?defaultLook(row,mode):current&&variations(item).find(x=>x.source===+b.dataset.source);
    const img=b.querySelector('img');
    if(img&&v?.lit&&!v.cloth)img.src=poster(v);
  }
  if(current?.lit)$('#portrait').src=poster(current);
}
// Read the live selection after dressing, loading a save, or receiving a link.
// Do not reinterpret other wardrobe entries as raid drops.
function outfitSources(room) {
  const fold=el('details',null,'outfit-sources');
  const title=el('summary','查看搭配中的副本来源');
  fold.append(title);
  room.querySelector('.wr-rule').after(fold);
  function render(){
    const worn=new Set([...room.querySelectorAll('[data-slot]')].map(input=>Number(input.value)).filter(Boolean));
    if(data.enhanced&&room.dataset.state==='ready'){
      const hasCloth=data.items.some(row=>variations(row).some(v=>worn.has(v.key)&&v.cloth));
      const note=room.querySelector('.wr-fx-note');
      if(!room.querySelector('input[data-fx]').disabled){
        note.textContent=hasCloth?'光效仅作用于自带发光或流光的装备。护胸、护腿保留原有材质。':'装备光效按客户端贴图展示，亮度和颜色可能与游戏内略有差异。';
      }else if(hasCloth&&note.textContent.includes('没有可预览'))note.textContent='护胸和护腿没有自发光效果。';
    }
    if(!fold.open)return;
    fold.replaceChildren(title);
    for(const row of data.items) {
      const found=variations(row).filter(v=>worn.delete(v.key));
      for(const v of found) {
        const line=el('p',data.raid+' · '+row.boss+' · '+v.difficulty);
        line.prepend(el('strong',row.name));
        fold.append(line);
      }
    }
    if(fold.childElementCount===1) fold.append(el('p','当前没有穿戴本副本的装备。'));
    if(worn.size) fold.append(el('p','其余部件未收录在本副本。'));
  }
  fold.ontoggle=()=>{if(fold.open) count('outfit');render()};
  const observer=new MutationObserver(()=>{
    if(room.dataset.state==='error')count('error');
    render();
  });
  observer.observe(room,{attributes:true,attributeFilter:['data-state']});
  room.addEventListener('close',()=>observer.disconnect(),{once:true});
}
async function tryOn(code=null){
  const selected=current;
  if(!selected?.tryOn||opening) return;
  opening=true;$('#try').disabled=true;
  try{
    const {openRoom}=await import('./wardrobe/room.js?v=20261217.3');
    if(current!==selected||$('#detail').hidden) return;
    openRoom(selected.key,item.name,data.raid+' · '+mode,code,count);
    const room=$('#wardrobe');
    room.querySelector('[data-restore-look]').textContent='还原外观';
    if(data.enhanced){
      const watch=new MutationObserver(()=>{
        if(room.dataset.state!=='ready')return;
        watch.disconnect();
        const toggle=room.querySelector('input[data-fx]');
        if(!code&&toggle.checked!==lighting&&!toggle.disabled){toggle.checked=lighting;toggle.onchange()}
      });
      watch.observe(room,{attributes:true,attributeFilter:['data-state']});
      room.addEventListener('close',()=>watch.disconnect(),{once:true});
      room.addEventListener('change',e=>{if(e.target.matches('[data-fx]'))count('light')});
    }
    outfitSources(room);
    room.addEventListener('close',()=>$('#try').focus({preventScroll:true}),{once:true});
  } catch {message('试衣间暂时无法打开，请重新尝试。');count('error')}
  finally{opening=false;$('#try').disabled=!current?.tryOn}
}
function returnToList() {
  reading=false;
  showItem();
  $('.tile[aria-pressed=true]')?.focus({preventScroll:true});
  window.scrollTo(0,scrollYBefore);
}
function route(){
  const [path,query]=location.hash.slice(1).split('?');
  const [,id,source]=/^\/item\/(\d+)(?:\/(\d+))?$/.exec(path)||[];
  const requested=data.items.find(row=>row.id===Number(id));
  const variant=requested?.variants.find(v=>v.source===Number(source));
  if(requested) {
    reading=true;
    item=requested;
    if(variant) mode=variant.difficulty;
    switchScope(variations(item).length?'looks':'all',true);
    if(source&&!variant) message('未找到链接中的配色，当前显示该物品的默认资料。');
    else if(query&&current) {
      const code=new URLSearchParams(query).get('look');
      if(code) tryOn(code);
    }
  } else if(!path&&reading) returnToList();
  else {
    switchScope('looks',true);
    if(path) message('此链接中的物品尚未收录。');
  }
}
async function main(){
  const res=await fetch('catalog.json');
  if(!res.ok)throw Error('缺少图鉴索引');
  data=await res.json();
  const looks=data.items.filter(row=>variations(row).length);
  $('#notice').hidden=true;
  $('#library').hidden=false;
  document.title=data.raid+' · 幻化图鉴 · 魔兽管家';
  $('#expansion').textContent=data.expansion+'　/　团队副本';
  $('#raid').textContent=data.raid;
  $('#overview').textContent='首领 '+data.bosses.join('、')+'　·　'+data.items.length+' 件掉落　·　'+looks.flatMap(variations).length+' 种外观配色';
  $('#footnote').textContent='国服客户端 '+data.build+'　·　展示基础配色，升级后外观可能改变。';
  for(const button of $$('[data-scope]')){
    button.querySelector('span').textContent=button.dataset.scope==='all'?data.items.length:looks.length;
    button.onclick=()=>{
      if(button.dataset.scope===scope) return;
      count('scope');switchScope(button.dataset.scope);
    };
  }
  $('#search').oninput=fillGrid;
  $('#search').onchange=()=>{if($('#search').value.trim()) count(item?'search':'empty')};
  $('#kind').onchange=()=>{count('filter');fillGrid()};
  $('#reset').onclick=()=>switchScope(scope,true);
  $('#clear').onclick=()=>switchScope('all',true);
  $('#try').onclick=()=>tryOn();
  $('#light').onclick=toggleLight;
  $('#locate').onclick=()=>{
    expanded=!expanded;
    if(expanded)count('source');
    showSources();
    if(expanded) $('#sources').scrollIntoView({block:'nearest'});
  };
  for(const btn of $$('#model-actions button')) btn.onclick=()=>{
    if(btn.dataset.view==='reset') viewer?.reset();
    else viewer?.zoom(btn.dataset.view==='in'?.85:1.18);
  };
  $('#back').onclick=()=>history.state?.detail?history.back():returnToList();
  narrow.addEventListener('change',()=>showItem());
  window.addEventListener('popstate',route);
  route();
  count('open');
}
main().catch(error=>{
  console.error(error);
  $('#library').hidden=true;
  $('#notice').hidden=false;
  $('#notice').textContent='暂时无法读取副本手册。';
  const retry=el('button','重新加载','link');
  retry.onclick=()=>location.reload();
  $('#notice').append(retry);
});
