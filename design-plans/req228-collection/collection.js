import {asset,roomData,itemEffects,registerGear,catalogData,warmLook} from './quick.js?v=20270102.1';
import {mountIllusions} from './illusion-panel.js?v=20270102.1';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
function el(tag,content,cls) {
  const node=document.createElement(tag);
  if(content!==null) node.textContent=content;
  if(cls) node.className=cls;
  return node;
}
const lostConnection=['/collection/','/library/collection/'].includes(location.pathname)?'图鉴连接中断，请稍后重试':'本机预览已断开，恢复后请重试';
const narrow=matchMedia('(max-width:899px)');
const labels={open:'打开图鉴',scope:'切换图鉴',filter:'切换分类',search:'搜索命中',empty:'搜索无结果',
  recent_view:'看到新收录',recent_open:'浏览新收录',recent_item:'查看新收录装备',recent_back:'返回原列表',
  slot_search:'试衣间搜索',slot_empty:'试衣间搜索无结果',slot_pick:'选中装备并试穿',back:'返回清单',
  illusion:'查看幻象来源',more:'展开试穿清单',
  illusion_ready:'幻象实装加载成功',illusion_switch:'切换武器幻象',illusion_compare:'对照附魔原貌',illusion_motion:'播放幻象缩略图',
  illusion_pause:'切换幻象播放',illusion_camera:'调整幻象视角',illusion_page:'幻象翻页',illusion_filter:'筛选幻象来源',
  library_drops:'前往副本掉落',library_sets:'前往套装一览',library_shop:'前往历期商栈',
  season:'切换外观赛季',instance:'按副本筛选外观',page:'装备翻页',page_size:'更改每页条数',home:'返回首页',
  item:'选择物品',dye:'切换难度',model:'装备模型加载成功',source:'展开来源',shop_try:'试穿成功',
  shop_body:'切换体型',shop_save:'保存搭配',shop_share:'复制分享',shop_import:'导入搭配',shop_receive:'打开分享',
  outfit:'查看搭配来源',light:'切换装备光效',motion:'播放动态卡片',retry:'重新加载成功',error:'预览失败'};
const stats={};
function count(action) {
  try { window.WBCollectionTrack?.(action); } catch { /* 不影响图鉴操作 */ }
  const node=stats[action];
  if(node) node.textContent=Number(node.textContent)+1;
}
if($('#events'))for(const [key,label] of Object.entries(labels)){
  stats[key]=el('dd','0');
  $('#events').append(el('dt',label),stats[key]);
}
$('#collection-home').onclick=()=>count('home');
for(const a of document.querySelectorAll('[data-library]'))a.onclick=()=>count('library_'+a.dataset.library);

let data,item,current,scope='looks',mode='普通',controller,viewer;
let lastModelKey;
let reading=false,scrollYBefore=0,opening=false,lighting=true;
const collapsedItems=new WeakSet();
const variations=row=>row.variants.filter(v=>v.source&&(v.appearance||row.expanded&&v.tryOn));
const defaultLook=(row,difficulty)=>variations(row).find(v=>v.difficulty===difficulty)||variations(row)[0];
const icon=row=>asset('icons/'+row.icon+(row.expanded?'.png':'.webp'));
const difficultyLabel=v=>v.difficulty==='基础'?'基础外观':v.difficulty+'难度';
const poster=v=>
  asset('models/'+v.key+(lighting&&!v.cloth&&v.lit?'-lit':v.plain?'-plain':'')+'.jpg');
const motionOK=matchMedia('(prefers-reduced-motion: no-preference)');
let stopCard;
// New season items reuse the same rig as the detail view. One renderer
// at a time, only after deliberate hover and after the main preview is ready.
function liveCard(row,v,box){
  const link=navigator.connection;
  if(!lighting||!viewer||link?.effectiveType?.includes('2g')||link?.downlink<2)return;
  const stopLoad=new AbortController(),{signal}=stopLoad;
  const host=el('span',null,'glimpse live-glimpse');
  host.inert=true;
  let scene;
  const stop=()=>{
    clearTimeout(timer);
    stopLoad.abort();
    scene?.destroy();
    host.remove();
    if(stopCard===stop)stopCard=null;
  };
  const timer=setTimeout(async()=>{
    try{
      const fx=(await itemEffects(v.key)).refs.raid?.[v.key];
      const mats=fx?.materials||[fx?.material];
      if(signal.aborted||!box.isConnected||(!fx?.layers&&!fx?.skin&&!fx?.particles&&!mats.some(m=>m?.emissive)))return;
      const create=v.glb?(await import('./display.js?v=20270102.1')).createViewer:
        (await import('./clothes.js?v=20270102.1')).garment;
      if(signal.aborted||!box.isConnected)return;
      box.append(host);
      scene=await create({host,itemId:v.key,metadata:row,signal,onError:stop,quick:true});
      if(signal.aborted||!host.isConnected||scene.missing||!scene.layers){stop();return}
      host.classList.add('ready');
      count('motion');
    }catch{stop()}
  },450);
  stopCard=stop;
}
// Only request the hovered colour. Never keep a row of hidden animations playing.
function playCard(tile){
  stopCard?.();
  if(!motionOK.matches||document.hidden||navigator.connection?.saveData)return;
  const row=data.items.find(r=>r.id===+tile.dataset.item);
  const v=defaultLook(row,mode),box=tile.querySelector('.thumb');
  if(data.quick===1&&row.expanded&&box&&v&&(v.glb||v.tryOn))return liveCard(row,v,box);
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
    motion.src=asset('models/'+v.key+'-motion.webp');
  },180);
}
motionOK.addEventListener('change',()=>stopCard?.());
document.addEventListener('visibilitychange',()=>stopCard?.());
const parts=row=>row.slot&&!row.type.includes(row.slot)?row.type+' · '+row.slot:row.type;
const message=text=>{$('#message').textContent=text;$('#message').hidden=!text};
const contains=(text,query)=>String(text).toLowerCase().includes(query);
// The encounter journal lists the token, not the resulting class piece.
// Joined on the S2 drop catalogue's unlock[].id, checked against the client
// tier IDs. Keep the token separate from the actual appearance source.
const tierRoutes = new Map([
  [271456,{raid:'烈毒之渊',boss:'双子毒牙',token:'毒铸雕像',id:270917,role:'战士'}],
  [271513,{raid:'烈毒之渊',boss:'万毒邪祟者瓦什尼克',token:'毒咒圣像',id:270927,role:'潜行者'}],
  [271493,{raid:'烈毒之渊',boss:'陵寝哨兵',token:'毒锻神像',id:270912,role:'猎人'}],
  [271563,{raid:'烈毒之渊',boss:'斯索拉克',token:'毒织遗物',id:270918,role:'法师'}]
]);
function searchVariant(row,q){
  return variations(row).find(v=>[v.appearance,v.source,...(v.others||[]).flatMap(x=>
    [x.name,x.id,x.source,x.boss,x.raid,...Object.values(tierRoutes.get(x.id)||{})])]
    .filter(Boolean).some(text=>contains(text,q)));
}
// A replacement grid disconnects its old observers. Keep the selected
// portrait and the difficulty swatches immediate, including on deep links.
const deferred=new WeakMap();
const nearGrid=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting||!target.isConnected)continue;
    nearGrid.unobserve(target);
    const v=deferred.get(target);
    deferred.delete(target);
    if(v)target.src=poster(v);
  }
},{rootMargin:'100px 0px'}):null;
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
      if(/-(lit|plain)\.jpg$/.test(new URL(image.src).pathname)){image.src=asset('models/'+v.key+'.jpg');return}
      if(onlyPoster)image.remove();else showIcon();
    };
    if(!onlyPoster&&nearGrid){
      deferred.set(image,v);
      nearGrid.observe(image);
    }else image.src=poster(v);
  } else if(!onlyPoster) showIcon();
  else return null;
  return image;
}
const wardrobeSlots=['头部','肩部','背部','胸部','衬衣','战袍','腕部','手部','腰部','腿部','脚部','主手','副手'];
const groups=[
  ['按部位',wardrobeSlots],
  ['单手武器',['单手斧','单手锤','单手剑','匕首','拳套','战刃']],
  ['双手武器',['双手斧','双手锤','双手剑','长柄武器','法杖']],
  ['远程武器',['弓','弩','枪械','魔杖']],
  ['副手装备',['盾牌','副手物品']]
];
function matchesKind(row,kind){
  if(!kind)return true;
  const hand=row.inv || (row.slot==='单手'?13:row.slot==='双手'?17:0);
  const held=[13,14,15,17,21,22,23,26].includes(hand);
  if(kind==='武器')return held;
  if(kind==='护甲')return !held;
  if(kind==='主手')return [13,15,17,21,26].includes(hand);
  if(kind==='副手')return [13,14,22,23].includes(hand);
  return kind===row.slot||kind===row.type;
}
function setupParts(){
  const kind=$('#kind');
  kind.replaceChildren(new Option('全部部位',''),new Option('全部护甲','护甲'),new Option('全部武器','武器'));
  for(const [label,values] of groups){
    const group=el('optgroup',null);group.label=label;
    for(const v of values)group.append(new Option(v,v));
    kind.append(group);
  }
}
// Pieces from the Trading Post can be tried on here. They never inherit the raid as a source.
function showCloset(kind,q,raidCount){
  const section=$('#closet'),rows=$('#closet-rows'),more=$('#more-gear');
  const matches=!recent?.active&&(q||kind)&&!season.value&&!instance.value?extras.filter(row=>matchesKind(row,kind)&&(!q||[row.name,row.slot,row.type,row.id]
    .some(x=>x&&contains(x,q)))):[];
  section.hidden=!matches.length;
  rows.replaceChildren();
  more.onclick=null;
  if(!matches.length)return 0;
  section.querySelector('h2').textContent='商栈试衣间 · '+matches.length+' 件';
  section.querySelector('p').textContent=raidCount?'还可以试试这些商栈外观。':'副本中没有匹配外观，以下来自商栈。';
  let seen=0;
  function append(){
    for(const row of matches.slice(seen,seen+10)){
      const button=el('button',null,'closet-piece');
      button.dataset.gear=row.id;
      const info=el('span',null);
      info.append(el('b',row.name),el('small',(row.slot||row.type)+' · 物品 ID '+row.id));
      button.append(info,el('span','试穿'));
      button.onclick=()=>tryOn(null,row,button);
      rows.append(button);
      seen++;
    }
    more.hidden=seen===matches.length;
  }
  more.onclick=()=>{append();count('more')};
  append();
  return matches.length;
}
let extras=[],illusions,loadingMagic=false;
let fxPanel,fxTarget;
const previewIds=new Set();
const sizes=[10,20,50,100],sizeKey='wb.collection.pageSize.v1';
let preferredSize=20;
try {
  const saved=Number(localStorage.getItem(sizeKey));
  if(sizes.includes(saved))preferredSize=saved;
} catch { /* 关闭站点存储时仍可在当前页面操作。 */ }
function paging(nav,prefix,label,redraw,anchor) {
  const flow=el('span',null,'page-flow'),prev=el('button','上一页','btn btn-secondary'),
    next=el('button','下一页','btn btn-secondary'),jump=el('select',null),total=el('span',null),
    amount=el('label','每页'),size=el('select',null);
  let page=0,pages=0,limit=0;
  nav.classList.add('catalog-pager');
  prev.id=prefix+'-prev';next.id=prefix+'-next';
  jump.id=prefix+'-page';jump.setAttribute('aria-label',label+'跳至页码');
  size.id=prefix+'-size';size.setAttribute('aria-label',label+'每页显示条数');
  total.setAttribute('aria-live','polite');
  flow.append(prev,jump,total,next);amount.append(size);nav.append(flow,amount);
  function reveal(){
    if(anchor.getBoundingClientRect().top<0)anchor.scrollIntoView({block:'start'});
  }
  function go(target){
    if(!Number.isInteger(target)||target<0||target>=pages||target===page)return;
    redraw(target);
    count(prefix==='fx'?'illusion_page':'page');
    reveal();
  }
  prev.onclick=()=>go(page-1);
  next.onclick=()=>go(page+1);
  jump.onchange=()=>go(Number(jump.value)-1);
  size.onchange=()=>{
    const value=Number(size.value);
    if(!sizes.includes(value)||value===limit)return;
    preferredSize=value;
    try { if(!recent?.active)localStorage.setItem(sizeKey,String(value)) } catch { /* 当前窗口仍然生效。 */ }
    // Keep the current item, or the first visible enchantment, in view.
    redraw(prefix==='fx'?Math.floor(page*limit/value):undefined);
    count('page_size');reveal();
  };
  return (length,requested,selected=0)=>{
    // Offer exactly one size large enough for the whole result. A temporary
    // filter may cap the displayed value, but must not overwrite a saved choice.
    const choices=sizes.filter((_,i)=>i===0||sizes[i-1]<length);
    limit=Math.min(preferredSize,choices.at(-1));
    pages=Math.ceil(length/limit);
    page=Math.max(0,Math.min(Number.isInteger(requested)?requested:Math.floor(selected/limit),pages-1));
    nav.hidden=choices.length<2;
    if(size.options.length!==choices.length)
      size.replaceChildren(...choices.map(n=>new Option(n+' 条',String(n))));
    size.value=String(limit);
    if(jump.options.length!==pages)
      jump.replaceChildren(...Array.from({length:pages},(_,i)=>new Option('第 '+(i+1)+' 页',String(i+1))));
    jump.value=String(page+1);
    jump.disabled=pages<=1;prev.disabled=page===0;next.disabled=page>=pages-1;
    total.textContent='共 '+pages+' 页';
    return [page*limit,(page+1)*limit];
  };
}
function sourceType(row){
  if(row.channels?.length)return row.channels[0];
  // Previously deployed catalogues only have the client condition text.
  const s=row.source;
  if(/^专业/.test(s))return '专业技能';
  if(/^(首领)?掉落/.test(s))return '战利品';
  if(/^商[人贩]/.test(s))return '商人出售';
  if(/^需要在|^你必须/.test(s))return '声望与盟约';
  if(/^获取方式待核实/.test(s))return '待核实';
  if(/^客户端未列/.test(s))return '未列条件';
  if(/^(节日|战友招募|成就|学习物品)/.test(s))return s.split('：')[0];
  return '其他';
}
const channelsFor=row=>row.channels||[sourceType(row)];
const fullOrigin=row=>[originText(row),row.note].filter(Boolean).join(' ');
function previewSummary(){
  $('#fx-summary').textContent=illusions.length+' 种幻象'+(previewIds.size?' · '+previewIds.size+' 种实装预览':'');
}
function previewLink(card){
  const id=+card.dataset.illusion,head=card.querySelector('header');
  const existing=head.querySelector('[data-preview]');
  if(!previewIds.has(id)){
    existing?.remove();
    return;
  }
  if(existing)return;
  const view=el('button','查看实装 ↑','link');
  view.dataset.preview=id;
  view.onclick=()=>fxPanel.choose(id,true);
  head.append(view);
}
// A late preview must not reset the current page, search or open ID tables.
function previewChanged(rows){
  previewIds.clear();
  for(const row of rows)previewIds.add(row.id);
  previewSummary();
  const source=$('#fx-source'),option=source.querySelector('[value="preview"]');
  if(rows.length&&!option)source.add(new Option('实装预览','preview'),1);
  if(!rows.length&&option){
    const reset=source.value==='preview';
    option.remove();
    if(reset){source.value='';fillGrid();return}
  }
  for(const card of $$('#illusions .illusion'))previewLink(card);
}
// Keep the full client line in the search index. Collapse repeated season names
// only when every listed condition is the same achievement in consecutive seasons.
function originText(row){
  const s=row.source;
  const seasons=s.match(/^成就：(.+?)第1赛季、\1第2赛季、\1第3赛季、\1第4赛季$/);
  if(seasons)return '成就：'+seasons[1]+'第 1 至 4 赛季';
  if((s==='节日'||s==='商贩')&&row.items.length)return s+' · '+row.items.map(item=>item.name).join('、');
  return s.replace('专业：附魔 - ','附魔 · ');
}
function illusionCard(rows){
  const [first]=rows;
  const card=el('article',null,'illusion');
  card.dataset.illusion=first.id;
  const head=el('header',null);
  const img=el('img',null);
  img.src=asset('illusions/'+first.icon+'.webp');img.alt='';img.width=44;img.height=44;img.loading='lazy';
  img.onerror=()=>{img.hidden=true};
  const title=el('span',null);
  title.append(el('strong',first.name),el('small',rows.length>1?rows.length+' 条来源':sourceType(first)));
  head.append(img,title);
  card.append(head);
  previewLink(card);
  const origins=el('div',null,'fx-origins');
  const details=el('details',null,'fx-numbers');
  const summary=el('summary',null);
  const books=rows.flatMap(r=>r.items);
  const itemText=books.length===1?'物品 ID '+books[0].id:books.length?books.length+' 件学习物品':'幻象 ID '+first.id;
  summary.append(el('span',itemText),el('span','查看编号'));
  if(books.length)summary.firstElementChild.title=books.map(i=>i.name+' · 物品 ID '+i.id).join('\n');
  const table=el('table',null);
  table.setAttribute('aria-label',first.name+'的来源编号');
  const headings=table.createTHead().insertRow();
  for(const label of ['物品 ID','幻象 ID','附魔 ID','视觉 ID']){
    const th=el('th',label);th.scope='col';headings.append(th);
  }
  const body=table.createTBody();
  for(const [index,row] of rows.entries()){
    const prefix=rows.length>1?(index+1)+'. ':'';
    const text=originText(row);
    const origin=el('p',prefix+text);
    origin.title=fullOrigin(row);
    if(row.note)origin.append(el('small',row.note));
    for(const book of row.items){
      if(!row.channels&&!text.includes(book.name)&&book.name!=='幻象：'+row.name)origin.append(el('small',book.name));
    }
    origins.append(origin);
    const cells=body.insertRow();
    for(const value of [row.items.map(i=>i.id).join('、')||'—',row.id,row.enchantId,row.visualId]){
      cells.insertCell().textContent=value;
    }
    cells.title=row.items.map(i=>i.name).join('、')||row.source;
  }
  const label=()=>summary.setAttribute('aria-label',(details.open?'收起':'查看')+first.name+'的来源编号');
  label();
  details.ontoggle=()=>{label();if(details.open)count('illusion')};
  details.append(summary,table);
  card.append(origins,details);
  return card;
}
async function showIllusions(q){
  const box=$('#illusions');
  $('#empty').hidden=true;
  if(!illusions){
    if(loadingMagic)return;
    loadingMagic=true;
    box.textContent='正在读取武器幻象…';
    try{
      const res=await fetch(asset('illusions.json'));
      if(!res.ok)throw Error();
      const info=await res.json();
      if(info.build!==data.build||!info.illusions?.length)throw Error();
      const groups=new Map();
      const available=info.illusions.filter(row=>!row.classMask);
      for(const row of available){
        const key=row.visualId+'-'+row.name;
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(row);
      }
      illusions=[...groups.values()];
      const priority=['节日','阵营声望','盟约','战利品','专业技能','商人出售','评级 PvP','成就','限时活动','战友招募','版本礼包','默认解锁'];
      const types=[...new Set(available.flatMap(channelsFor))].sort((a,b)=>priority.indexOf(a)-priority.indexOf(b));
      $('#fx-source').replaceChildren(new Option('全部来源',''),...types.map(type=>new Option(type,type)));
    }catch{
      const again=el('button','重新加载','link');
      again.onclick=()=>fillGrid();
      if(scope==='illusions'){box.replaceChildren('武器幻象暂时无法读取。',again);count('error')}
      return;
    }finally{loadingMagic=false}
    if(scope==='illusions')fillGrid();
    return;
  }
  if(data.enhanced&&!fxPanel){
    const catalog=illusions.flat().map(row=>({...row,caption:fullOrigin(row)}));
    fxPanel=mountIllusions(catalog,count,fxTarget,data.build,previewChanged,data.quick===1);
  }
  const source=$('#fx-source').value;
  const matches=illusions.filter(group=>group.some(row=>
    (!source||(source==='preview'?previewIds.has(row.id):channelsFor(row).includes(source)))&&
    (!q||[row.name,fullOrigin(row),...channelsFor(row),row.id,row.enchantId,row.visualId,...row.items.flatMap(x=>[x.name,x.id])]
      .some(s=>/^\d+$/.test(q)?String(s)===q:contains(s,q)))));
  previewSummary();
  $('#fx-heading small').textContent=matches.length+' 种';
  $('#count').textContent='找到 '+matches.length+' 种幻象';
  $('#empty').hidden=!!matches.length;
  box.replaceChildren(...matches.map(illusionCard));
  pageIllusions(0);
}
function pageIllusions(page){
  const cards=$('#illusions').children,[start,end]=fxRange(cards.length,page);
  for(const [i,card] of Array.from(cards).entries())card.hidden=i<start||i>=end;
}
const season=el('select',null),instance=el('select',null);
const archive=el('div',null,'season-picker'),pager=el('nav',null,'gear-pages');
const fxRange=paging($('#fx-pages'),'fx','幻象',pageIllusions,$('#fx-heading'));
const gearRange=paging(pager,'gear','装备',fillGrid,archive);
const classNames=['','战士','圣骑士','猎人','潜行者','牧师','死亡骑士','萨满祭司','法师','术士','武僧','德鲁伊','恶魔猎手','唤魔师'];
const campaigns={mid:'至暗之夜',tww:'地心之战',df:'巨龙时代'};
function seasonLabel(code){
  const match=/^(mid|tww|df)(\d+)$/.exec(code);
  if(match)return campaigns[match[1]]+' S'+match[2];
  return code?'至暗之夜 '+code:'';
}
const locationsOf=row=>row.locations?.length?row.locations:[row];
const inInstance=(where,id)=>!id||where.raid===id||
  (id==='@raid'&&where.category==='团队副本')||(id==='@dungeon'&&where.category==='地下城');
const matchesSource=(where,q)=>[where.raid,where.boss,where.tokenId,where.tokenName,where.setName,
  classNames[where.classId],seasonLabel(where.season)].some(v=>v&&contains(v,q));
let recent;
function setupRecent() {
  recent=window.WBCatalogRecent?.mount({
    key:'collection', heading:$('#raid'), ids:data.items.map(row=>row.id),
    record:action=>count('recent_'+action),
    capture:()=>({season:season.value, instance:instance.value, kind:$('#kind').value,
      query:$('#search').value, mode, item, reading, preferredSize, page: +$('#gear-page').value-1}),
    restore:view=>{
      season.value=view?.season||'';
      instances();instance.value=view?.instance||'';
      $('#kind').value=view?.kind||'';
      $('#search').value=view?.query||'';
      item=view?.item;
      preferredSize=view?.preferredSize||preferredSize;
      mode=view?.mode||'普通';
      reading=!!view?.reading;
      archiveSummary();
      fillGrid(view?.page||0);
    }
  });
}
const inCatalog=row=>!recent||recent.matches(row.id);
const matchedPlaces=new Map();
const preferredPlace=row=>matchedPlaces.get(row)?.[0]||locationsOf(row)[0];
function archiveSummary(){
  if(!data.seasons||data.seasons.length<3)return;
  const sources=new Set();
  let items=0,colours=0;
  for(const row of data.items){
    if(!inCatalog(row))continue;
    const places=locationsOf(row).filter(p=>(!season.value||p.season===season.value)&&inInstance(p,instance.value));
    if(!places.length)continue;
    for(const p of places)sources.add(p.raid);
    items++;
    colours+=variations(row).length;
  }
  const selected=instance.value==='@raid'?'团队副本':instance.value==='@dungeon'?'大秘境地下城':instance.value;
  $('#expansion').textContent=(seasonLabel(season.value)||data.expansion)+'　/　'+(selected||'团队副本与地下城');
  $('#overview').textContent=sources.size+' 个副本　·　'+items+' 件装备　·　'+colours+' 条配色记录';
}
function placeCaption(row){
  const entries=matchedPlaces.get(row)||locationsOf(row),first=entries[0];
  if(!first.season)return '';
  if(entries.length===1)return seasonLabel(first.season)+' · '+first.raid;
  const seasons=new Set(entries.map(p=>p.season)),raids=new Set(entries.map(p=>p.raid));
  return (seasons.size>1?seasons.size+' 个赛季':seasonLabel(first.season))+
    ' · '+(raids.size>1?raids.size+' 个副本':first.raid);
}
function instances(){
  instance.replaceChildren(new Option('全部副本',''));
  const places=data.items.filter(inCatalog).flatMap(locationsOf).filter(v=>!season.value||v.season===season.value);
  for(const category of ['团队副本','地下城']){
    const rows=places.filter(row=>row.category===category);
    if(!rows.length)continue;
    const group=el('optgroup',null);
    group.label=category==='地下城'?'大秘境地下城':category;
    if(data.seasons.length>2)group.append(new Option('全部'+group.label,category==='团队副本'?'@raid':'@dungeon'));
    for(const raid of new Set(rows.map(row=>row.raid)))group.append(new Option(raid,raid));
    instance.append(group);
  }
}
function setupArchive(){
  archive.classList.toggle('multi-season',data.seasons.length>2);
  const sources=[...new Set(data.items.flatMap(locationsOf).map(row=>row.raid))];
  const rank=new Map(sources.map((name,n)=>[name,n]));
  const byPlace=(a,b)=>data.seasons.indexOf(a.season)-data.seasons.indexOf(b.season)
    ||Number(a.category==='地下城')-Number(b.category==='地下城')
    ||rank.get(a.raid)-rank.get(b.raid);
  for(const row of data.items)row.locations?.sort(byPlace);
  data.items.sort((a,b)=>byPlace(preferredPlace(a),preferredPlace(b)));
  season.id='gear-season';instance.id='gear-instance';
  season.setAttribute('aria-label','装备赛季');instance.setAttribute('aria-label','来源副本');
  season.add(new Option('全部赛季',''));
  for(const code of data.seasons)season.add(new Option(seasonLabel(code),code));
  instances();
  archive.append(season,instance,el('span',null));
  $('.tools').before(archive);
  pager.setAttribute('aria-label','装备翻页');
  $('#tiles').after(pager);
  season.onchange=()=>{instances();archiveSummary();count('season');fillGrid()};
  instance.onchange=()=>{archiveSummary();count('instance');fillGrid()};
  return byPlace;
}
let byPlace;
function fillGrid(page) {
  stopCard?.();
  $('#catalog-notice').hidden=true;
  const kind=$('#kind').value,q=$('#search').value.normalize('NFKC').trim().toLowerCase().replace(/^(?:(?:物品|附魔|视觉|幻象)\s*)?(?:id|#)\s*[:：]?\s*(?=\d)/,'');
  $('#reset').disabled=!kind&&!$('#search').value&&!$('#fx-source').value&&!season.value&&!instance.value;
  if(scope==='illusions')return showIllusions(q);
  matchedPlaces.clear();
  const active=data.items.filter(row=>{
    if(!inCatalog(row)||!matchesKind(row,kind))return false;
    let places=locationsOf(row).filter(v=>(!season.value||v.season===season.value)&&inInstance(v,instance.value));
    if(!places.length)return false;
    if(q&&![row.id,row.name,row.type,row.slot].some(v=>v&&contains(v,q))){
      const hits=places.filter(p=>matchesSource(p,q));
      if(hits.length)places=hits;
      else if(!searchVariant(row,q))return false;
    }
    matchedPlaces.set(row,places);
    return true;
  });
  if(byPlace&&(season.value||instance.value||q))
    active.sort((a,b)=>byPlace(preferredPlace(a),preferredPlace(b)));
  if(/^\d{4,}$/.test(q)){
    const exact=active.find(r=>r.id===+q)||active.find(r=>variations(r).some(v=>v.source===+q));
    if(exact){
      active.unshift(...active.splice(active.indexOf(exact),1));
      if(page===0)item=exact;
    }
  }
  const extraCount=showCloset(kind,q,active.length);
  $('#empty').hidden=!!(active.length+extraCount);
  $('#count').textContent='副本外观 '+active.length+' 件'+(extraCount?'，商栈 '+extraCount+' 件':'');
  if(!active.includes(item)) item=active[0];
  let visible=active;
  if(data.seasons){
    const [start,end]=gearRange(active.length,page,active.indexOf(item));
    visible=active.slice(start,end);
    if(!visible.includes(item))item=visible[0];
    archive.lastElementChild.textContent=recent?.active?'本批 '+active.length+' / '+recent.size+' 件':active.length+' 件装备';
  }
  // A pasted appearance or source number must take the player to that colour.
  if(item&&/^\d{4,}$/.test(q)){
    const found=variations(item).find(v=>[v.source,v.appearance,...(v.others||[]).map(o=>o.source)].includes(+q));
    if(found&&found.difficulty!=='基础') mode=found.difficulty;
  }
  const fragment=document.createDocumentFragment();
  nearGrid?.disconnect();
  for(const row of visible) {
    const tile=el('button',null,'tile'),v=defaultLook(row,mode);
    tile.dataset.item=row.id;
    const box=el('span',null,'thumb');
    box.append(thumbnail(row,v));
    const meta=el('small',null);
    meta.append(el('span',row.type),el('span',v?.difficulty||''));
    tile.append(box,el('b',row.name),meta);
    const caption=placeCaption(row);
    if(caption){
      const place=el('small',caption,'gear-place');
      place.title=caption;
      tile.append(place);
    }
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
      recent?.detail();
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
function switchScope(next,clear=false,requested,restore=false) {
  scope=next;
  if(clear) {$('#kind').value='';$('#search').value='';$('#fx-source').value='';season.value='';if(data.seasons)instances()}
  if(restore&&data.seasons){
    const args=new URLSearchParams(location.search);
    const era=args.get('era'),raid=args.get('raid');
    // An old or unrelated filter must never hide the item targeted by a shared link.
    if(data.seasons.includes(era)&&(!requested||locationsOf(requested).some(p=>p.season===era))){
      season.value=era;
      instances();
    }
    if(raid&&[...instance.options].some(o=>o.value===raid)&&
       (!requested||locationsOf(requested).some(p=>(!season.value||p.season===season.value)&&inInstance(p,raid))))instance.value=raid;
  }
  const magic=scope==='illusions';
  recent?.visible(!magic);
  archive.hidden=magic;
  pager.hidden=true;
  for(const btn of $$('[data-scope]'))btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
  $('#catalog-notice').hidden=true;
  $('.workspace').classList.toggle('magic',magic);
  $('#fx-summary').hidden=$('#fx-heading').hidden=$('#fx-source').hidden=!magic;
  $('#fx-pages').hidden=true;
  $('#tiles').hidden=$('#kind').hidden=magic;
  $('#illusions').hidden=!magic;
  $('#search').placeholder=magic?'搜索幻象、来源或编号':'搜索名称、部位或物品 ID';
  $('#search').setAttribute('aria-label',$('#search').placeholder);
  $('#expansion').textContent=magic?'藏品　/　武器附魔':data.expansion+(data.seasons?'　/　团队副本与地下城':'　/　团队副本');
  $('#raid').textContent=magic?'武器幻象':data.raid;
  if(!magic||!fxPanel)$('#footnote').textContent='国服客户端 '+data.build+(magic?'　·　附魔幻象与装备自带光效分开收录。':'　·　展示基础配色，升级后外观可能改变。');
  $('#empty h2').textContent=magic?'没有符合条件的幻象':'没有符合条件的外观';
  if(!magic&&data.seasons)$('#footnote').textContent='国服模型 '+data.gearBuild+'　·　显示基础配色，升级后的外观可能不同。';
  $('#overview').textContent=magic?'查看武器附魔外观及获取线索。':data.seasons?
    new Set(data.items.flatMap(locationsOf).map(r=>r.raid)).size+' 个副本　·　'+data.items.length+' 件装备　·　'+data.items.flatMap(variations).length+' 条配色记录':
    '首领 '+data.bosses.join('、')+'　·　'+data.items.length+' 件装备　·　'+data.items.flatMap(variations).length+' 条配色记录';
  document.title=(magic?'武器幻象':data.raid)+' · 幻化图鉴 · 魔兽管家';
  if(magic){
    controller?.abort();viewer=null;reading=false;
    $('#detail').hidden=$('#closet').hidden=true;
    $('#gallery').hidden=false;
    fxTarget=data.enhanced&&Number.isSafeInteger(requested)&&requested>0?requested:undefined;
    const hash='#/illusions'+(fxTarget?'/'+fxTarget:'');
    const url=new URL(location.href);
    url.hash=hash;
    url.searchParams.delete('era');url.searchParams.delete('raid');
    if(location.href!==url.href)history.replaceState(null,'',url);
  }else{
    archiveSummary();
    fxPanel?.destroy();fxPanel=null;
    previewIds.clear();
    $('#fx-source option[value="preview"]')?.remove();
  }
  fillGrid();
  if(magic)fxPanel?.choose(fxTarget,false,true);
}
function syncAddress(push=false) {
  const url=new URL(location.href);
  if(data.seasons){
    for(const [key,value] of [['era',season.value],['raid',instance.value]]){
      if(value)url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    for(const a of $$('[data-library-link="loot"],[data-library-link="sets"]')){
      const link=new URL(a.href);
      if(season.value)link.searchParams.set('era',season.value.replace(/^S([12])$/,'mid$1'));
      else link.searchParams.delete('era');
      a.href=link.pathname+link.search+link.hash;
    }
  }
  url.hash=item&&(!narrow.matches||reading)?'/item/'+item.id+(current?'/'+current.source:''):'';
  if(url.href===location.href) return;
  if(push) history.pushState({wbRecent:history.state?.wbRecent, detail:true},'',url);
  else history.replaceState(history.state,'',url);
}
function showItem(push=false) {
  if(scope!=='looks')return;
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
      nearGrid?.disconnect();
      for(const tile of $$('.tile')){
        const row=data.items.find(r=>r.id===+tile.dataset.item),look=defaultLook(row,mode);
        if(!look) continue;
        tile.querySelector('.thumb').replaceChildren(thumbnail(row,look));
        tile.querySelector('small span:last-child').textContent=look.difficulty;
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
  $('#sub').textContent=parts(row)+' · '+(v?difficultyLabel(v):'待核对');
  $('#item-number').textContent='物品 ID '+row.id;
  $('#try').hidden=!v;
  $('#try').disabled=!v?.tryOn||opening;
  $('#try').textContent=v?.tryOn?'角色试穿':'暂不可试穿';
  const reason=[!v?.tryOn?'此配色的试穿模型暂未就绪，可先查看来源。':'',v?.previewNote||row.previewNote].filter(Boolean).join(' ');
  $('#reason').textContent=reason;
  $('#reason').hidden=!reason;
  showSources();
  draw(row,v,controller.signal,retrying);
}
function showSources() {
  const area=$('#sources'),v=current,row=item,others=v?.others||[];
  const open=!collapsedItems.has(row)&&!!v;
  $('#locate').hidden=!v;
  $('#locate').setAttribute('aria-expanded',String(open));
  $('#locate').textContent=open?'收起获取途径':'展开获取途径';
  area.hidden=!open;
  area.replaceChildren();
  if(!open) return;
  const title=el('h3','获取途径');
  const places=matchedPlaces.get(row)||locationsOf(row);
  const primary=places[0];
  title.append(el('span',(primary.season?seasonLabel(primary.season)+' · ':'')+difficultyLabel(v)));
  area.append(title);
  const route=el('dl',null,'source-route');
  if(primary.setName)route.append(el('dt','职业套装'),el('dd',[classNames[primary.classId],primary.setName].filter(Boolean).join(' · ')));
  if(primary.tokenId)route.append(el('dt','兑换物'),el('dd',primary.tokenName+' · ID '+primary.tokenId));
  route.append(el('dt',primary.category||'团队副本'),el('dd',primary.raid||data.raid),el('dt','掉落首领'),el('dd',primary.boss||'待核对'));
  area.append(route);
  for(const p of places.slice(1)){
    const entry=el('p',null,'source-alt');
    entry.append(el('span',seasonLabel(p.season)+' · '+p.raid),el('span',p.boss||'待核对'));
    if(p.tokenId&&p.tokenId!==primary.tokenId)entry.append(el('span',p.tokenName+' · ID '+p.tokenId,'source-token'));
    area.append(entry);
  }
  if(others.length){
    area.append(el('b','同款外观 · '+others.length+' 件'));
    for(const alt of others) {
      const token=tierRoutes.get(alt.id);
      const origin=token||alt;
      const where=origin.raid&&origin.boss?origin.raid+' · '+origin.boss+' · '+v.difficulty:'获取途径待核对';
      const line=el('p',null,'source-alt');
      line.append(el('span',alt.name+'（'+alt.id+'）'),el('span',where));
      if(token)line.append(el('span',token.role+'用「'+token.token+'」兑换 · 物品 ID '+token.id,'source-token'));
      area.append(line);
    }
  }
  const ids=el('p',null,'source-num');
  for(const id of ['物品 ID '+row.id,v.appearance&&'外观 ID '+v.appearance,'来源 ID '+v.source])if(id)ids.append(el('span',id));
  area.append(ids);
}
function retryPreview(){
  nearGrid?.disconnect();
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
    fetch(asset('catalog.json'),{method:'HEAD',cache:'no-store',signal}).catch(()=>{
      if(!signal.aborted)note.textContent=lostConnection;
    });
  }
  function fallback(){
    if(signal.aborted||rendered)return;
    pic.className='icon';pic.alt=row.name+'图标';
    pic.onerror=()=>{pic.hidden=true};
    pic.src=icon(row);
    if(!interactive){
      if(v.poster||v.plain||v.lit)failed('外观图暂不可用');
      else note.textContent='当前仅有物品图标和获取途径';
    }
  }
  pic.hidden=false;
  pic.fetchPriority='high';
  pic.className='';
  pic.alt=row.name+' · '+v.difficulty+'外观';
  pic.onload=null;
  note.textContent=interactive?'正在加载 3D…':'人类体型 1 · 试穿示例';
  if(v.poster||v.plain||v.lit){
    pic.onerror=()=>{
      if(signal.aborted||rendered)return;
      if(/-(lit|plain)\.jpg$/.test(new URL(pic.src).pathname)){pic.src=asset('models/'+v.key+'.jpg');return}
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
  let pending;
  if(data.quick===1){
    // Start only for an actual selection, never on the list-only mobile view.
    pending=warmLook(v.key);
    import('/js/vendor/three-r180/three.core.js').catch(()=>{});
  }
  try {
    const createViewer=v.glb?(await import('./display.js?v=20270102.1')).createViewer:
      (await import('./clothes.js?v=20270102.1')).garment;
    imported=true;
    if(signal.aborted)return;
    const next=await createViewer({host:$('#model'),itemId:v.key,metadata:row,quick:data.quick===1,pending,signal,onError:fail});
    if(signal.aborted){next.destroy();return}
    viewer=next;
    rendered=true;
    pic.hidden=true;tools.hidden=false;
    if(data.enhanced){
      const toggle=$('#light');
      toggle.hidden=!next.layers;
      toggle.disabled=next.missing||!next.layers;
      if(next.missing||(!row.expanded&&!v.cloth&&!next.layers))failed('光效载入失败，可查看原始外观');
      else applyLight();
    }else note.textContent='拖动旋转 · 滚轮缩放 · 未含光效';
    if(!reported && lastModelKey!==v.key){lastModelKey=v.key;count('model')}
    if(retrying&&!reported)count('retry');
  }catch{
    fail();
    if(!signal.aborted&&!imported){
      // Module load failures are cached in the document. Retain the deep link.
      retry.onclick=async()=>{
        try{
          const r=await fetch(asset('catalog.json'),{method:'HEAD',cache:'no-store',signal});
          if(r.ok&&!signal.aborted)location.reload();
        }catch{if(!signal.aborted)note.textContent=lostConnection}
      };
    }
  }
}
function applyLight(){
  const btn=$('#light'),enabled=lighting&&!btn.disabled;
  viewer?.setEffects(enabled);
  btn.setAttribute('aria-pressed',String(enabled));
  btn.textContent=enabled?'光效开':'光效关';
  let label='原始材质';
  if(btn.disabled){
    if(viewer?.unconfirmed)label='当前体型光效待核实';
    else if(item.expanded)label='未收录独立光效';
    else if(current.cloth)label=(item.slot==='胸部'?'材质反射':'原始材质')+' · 无自发光';
  }else if(enabled){
    label=item.expanded?'装备光效（预览增强）':item.slot==='手部'?'护手纹路微光（预览增强）':'客户端光效贴图';
  }
  $('#model-note').textContent=label+' · 拖动旋转 · 滚轮缩放';
}
function toggleLight(){
  stopCard?.();
  lighting=!lighting;count('light');applyLight();
  for(const b of $$('.tile,.dye')){
    const row=b.dataset.item?data.items.find(r=>r.id===+b.dataset.item):item;
    const v=b.dataset.item?defaultLook(row,mode):current&&variations(item).find(x=>x.source===+b.dataset.source);
    const img=b.querySelector('img');
    if(img&&v?.lit&&!v.cloth&&!deferred.has(img))img.src=poster(v);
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
        const origin=preferredPlace(row);
        const line=el('p',[seasonLabel(origin.season),origin.raid||data.raid,origin.boss,origin.tokenName,difficultyLabel(v)].filter(Boolean).join(' · '));
        line.prepend(el('strong',row.name+' · 物品 ID '+row.id));
        fold.append(line);
      }
    }
    if(fold.childElementCount===1) fold.append(el('p','当前未穿戴图鉴中的副本装备。'));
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
async function tryOn(code=null,gear=null,originButton=null){
  const selected=gear||current;
  if(!selected||(!gear&&!selected.tryOn)||opening) return;
  stopCard?.();
  opening=true;$('#try').disabled=true;
  try{
    const [{openRoom},{attachWardrobeSearch}]=await Promise.all([
      import('./wardrobe/room.js?v=20270102.1'),import('./wardrobe-search.js?v=20261220.268')
    ]);
    if(scope!=='looks'||(gear?originButton&&!originButton.isConnected:current!==selected||$('#detail').hidden))return;
    const previous=location.href;
    openRoom(selected.key,gear?gear.name:item.name,gear?'商栈':(preferredPlace(item).raid||data.raid)+' · '+selected.difficulty,code,count,data.quick===1?roomData:null);
    const room=$('#wardrobe');
    if(gear)history.replaceState(history.state,'','#/try/'+gear.id);
    room.addEventListener('close',()=>{
      if(gear&&location.hash.startsWith('#/try/'))history.replaceState(history.state,'',previous);
      (originButton||$('#try')).focus({preventScroll:true});
    },{once:true});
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
    if(data.wardrobeItems){
      const itemIds=new Map(),bodies=new Map();
      for(const gear of data.wardrobeItems){
        itemIds.set(gear.key,gear.id);
        if(gear.bodies)bodies.set(gear.key,gear.bodies);
      }
      if(room.open)attachWardrobeSearch(room,{itemIds,bodies,track:count});
    }
  } catch {
    const msg=gear?$('#catalog-notice'):$('#message');
    msg.textContent='试衣间暂时无法打开，请重新尝试。';msg.hidden=false;count('error');
  }
  finally{opening=false;$('#try').disabled=!current?.tryOn}
}
function returnToList() {
  reading=false;
  showItem();
  $('.tile[data-item="'+item?.id+'"]')?.focus({preventScroll:true});
  window.scrollTo(0,scrollYBefore);
}
function route(){
  if(recent?.pop())return;
  const [path,query]=location.hash.slice(1).split('?');
  const magic=/^\/illusions(?:\/(\d+))?$/.exec(path);
  if(magic)return switchScope('illusions',true,Number(magic[1]));
  const target=/^\/try\/(\d+)(?:\/(\d+))?$/.exec(path);
  if(target){
    const gear=extras.find(row=>row.id===+target[1]);
    if(gear){reading=false;switchScope('looks',true);return tryOn(new URLSearchParams(query).get('look'),gear)}
  }
  const [,id,source]=target||/^\/item\/(\d+)(?:\/(\d+))?$/.exec(path)||[];
  const requested=data.items.find(row=>row.id===Number(id));
  const variant=requested?.variants.find(v=>v.source===Number(source));
  if(requested) {
    reading=true;
    item=requested;
    if(variant&&variant.difficulty!=='基础') mode=variant.difficulty;
    switchScope('looks',true,requested,true);
    if(source&&!variant) message('未找到链接中的配色，当前显示该物品的默认资料。');
    else if(target&&current)tryOn(new URLSearchParams(query).get('look'));
    else if(query&&current) {
      const code=new URLSearchParams(query).get('look');
      if(code) tryOn(code);
    }
  } else if(!path&&reading) returnToList();
  else {
    reading=false;switchScope('looks',true,null,true);
    if(path){
      $('#catalog-notice').textContent='此链接没有收录的幻化外观，已返回装备清单。';
      $('#catalog-notice').hidden=false;
    }
  }
}
async function main(){
  data=await catalogData();
  data.items=data.items.filter(row=>variations(row).length);
  extras=(data.wardrobeItems||[]).filter(row=>row.id===row.key).map(row=>
    ['锤','斧'].includes(row.type)?{...row,type:(row.inv===17?'双手':'单手')+row.type}:row);
  setupParts();
  if(data.quick===1)registerGear(data.items);
  if(data.seasons){byPlace=setupArchive();setupRecent()}
  $('#notice').hidden=true;
  $('#library').hidden=false;
  for(const button of $$('[data-scope]')){
    button.onclick=()=>{
      if(button.dataset.scope===scope) return;
      if(recent?.active)recent.dismiss();
      count('scope');reading=false;switchScope(button.dataset.scope,true);
    };
  }
  $('#search').oninput=()=>fillGrid(0);
  $('#search').onchange=()=>{if($('#search').value.trim()) count($('#empty').hidden?'search':'empty')};
  $('#kind').onchange=()=>{count('filter');fillGrid(0)};
  $('#fx-source').onchange=()=>{count('illusion_filter');fillGrid()};
  $('#reset').onclick=$('#clear').onclick=()=>{
    $('#search').value=$('#kind').value=$('#fx-source').value='';
    season.value='';if(data.seasons)instances();if(scope==='looks')archiveSummary();fillGrid(0);
  };
  $('#try').onclick=()=>tryOn();
  $('#light').onclick=toggleLight;
  $('#locate').onclick=()=>{
    const expanded=collapsedItems.delete(item);
    if(expanded)count('source');
    else collapsedItems.add(item);
    showSources();
    if(expanded) $('#sources').scrollIntoView({block:'nearest'});
  };
  for(const btn of $$('#model-actions button')) btn.onclick=()=>{
    if(btn.dataset.view==='reset') viewer?.reset();
    else viewer?.zoom(btn.dataset.view==='in'?.85:1.18);
  };
  $('#back').onclick=()=>{count('back');history.state?.detail?history.back():returnToList()};
  narrow.addEventListener('change',()=>showItem());
  window.addEventListener('popstate',route);
  route();
  count('open');
}
main().catch(error=>{
  count('error');
  console.error(error);
  $('#library').hidden=true;
  $('#notice').hidden=false;
  $('#notice').textContent='暂时无法读取幻化图鉴。';
  const retry=el('button','重新加载','link');
  retry.onclick=()=>location.reload();
  $('#notice').append(retry);
});
