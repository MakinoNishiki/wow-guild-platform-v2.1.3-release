import {mountIllusions,previewIds} from './illusion-panel.js?v=20261219.250';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
function el(tag,content,cls) {
  const node=document.createElement(tag);
  if(content!==null) node.textContent=content;
  if(cls) node.className=cls;
  return node;
}
const lostConnection=location.pathname.startsWith('/collection/')?'图鉴连接中断，请稍后重试':'本机预览已断开，恢复后请重试';
const narrow=matchMedia('(max-width:899px)');
const labels={open:'打开图鉴',scope:'切换图鉴',filter:'切换分类',search:'搜索命中',empty:'搜索无结果',
  slot_search:'试衣间搜索',slot_empty:'试衣间搜索无结果',slot_pick:'选中装备并试穿',back:'返回清单',
  illusion:'查看幻象来源',more:'展开试穿清单',
  illusion_ready:'幻象实装加载成功',illusion_switch:'切换武器幻象',illusion_compare:'对照附魔原貌',illusion_motion:'播放幻象缩略图',
  illusion_pause:'切换幻象播放',illusion_camera:'调整幻象视角',illusion_page:'幻象翻页',illusion_filter:'筛选幻象来源',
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

let data,item,current,scope='looks',mode='普通',controller,viewer;
let lastModelKey;
let reading=false,scrollYBefore=0,opening=false,lighting=true;
const collapsedItems=new WeakSet();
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
  return variations(row).find(v=>[v.appearance,v.source,...v.others.flatMap(x=>
    [x.name,x.id,x.source,x.boss,x.raid,...Object.values(tierRoutes.get(x.id)||{})])]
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
  if(kind==='武器')return !!hand;
  if(kind==='护甲')return !hand;
  if(kind==='主手')return [13,15,17,26].includes(hand);
  if(kind==='副手')return [13,14,23].includes(hand);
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
  const matches=(q||kind)?extras.filter(row=>matchesKind(row,kind)&&(!q||[row.name,row.slot,row.type,row.id]
    .some(x=>x&&contains(x,q)))):[];
  section.hidden=!matches.length;
  rows.replaceChildren();
  more.onclick=null;
  if(!matches.length)return 0;
  section.querySelector('h2').textContent='商栈试衣间 · '+matches.length+' 件';
  section.querySelector('p').textContent=raidCount?'还可以试试这些商栈外观。':'本副本没有匹配外观，以下来自商栈。';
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
let fxPanel,fxPage=0,fxTarget;
const pageSize=18;
function sourceType(row){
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
const playable=row=>data.enhanced&&previewIds.includes(row.id);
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
  const head=el('header',null);
  const img=el('img',null);
  img.src='illusions/'+first.icon+'.webp';img.alt='';img.width=44;img.height=44;img.loading='lazy';
  img.onerror=()=>{img.hidden=true};
  const title=el('span',null);
  title.append(el('strong',first.name),el('small',rows.length>1?rows.length+' 条来源':sourceType(first)));
  head.append(img,title);
  if(playable(first)){
    const view=el('button','查看实装 ↑','link');
    view.dataset.preview=first.id;
    view.onclick=()=>fxPanel.choose(first.id,true);
    head.append(view);
  }
  card.append(head);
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
    origin.title=row.source;
    for(const book of row.items){
      if(!text.includes(book.name)&&book.name!=='幻象：'+row.name)origin.append(el('small',book.name));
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
      const res=await fetch('illusions.json');
      if(!res.ok)throw Error();
      const info=await res.json();
      if(info.build!==data.build||!info.illusions?.length)throw Error();
      const groups=new Map();
      for(const row of info.illusions){
        const key=row.visualId+'-'+row.name;
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(row);
      }
      illusions=[...groups.values()];
      const types=[...new Set(info.illusions.map(sourceType))];
      $('#fx-source').replaceChildren(new Option('全部来源',''),
        ...(data.enhanced?[new Option('实装预览','preview')]:[]),...types.map(type=>new Option(type,type)));
    }catch{
      const again=el('button','重新加载','link');
      again.onclick=()=>fillGrid();
      if(scope==='illusions'){box.replaceChildren('武器幻象暂时无法读取。',again);count('error')}
      return;
    }finally{loadingMagic=false}
    if(scope==='illusions')fillGrid();
    return;
  }
  if(data.enhanced&&!fxPanel)fxPanel=mountIllusions(illusions.flat(),count,fxTarget,data.build);
  const source=$('#fx-source').value;
  const matches=illusions.filter(group=>group.some(row=>
    (!source||(source==='preview'?playable(row):sourceType(row)===source))&&
    (!q||[row.name,row.source,row.id,row.enchantId,row.visualId,...row.items.flatMap(x=>[x.name,x.id])]
      .some(s=>/^\d+$/.test(q)?String(s)===q:contains(s,q)))));
  $('#fx-summary').textContent=illusions.length+' 种幻象'+(data.enhanced?' · '+previewIds.length+' 种实装预览':'');
  $('#fx-heading small').textContent=matches.length+' 种';
  $('#count').textContent='找到 '+matches.length+' 种幻象';
  $('#empty').hidden=!!matches.length;
  box.replaceChildren(...matches.map(illusionCard));
  pageIllusions(0);
}
function pageIllusions(page){
  const cards=$('#illusions').children,pages=Math.ceil(cards.length/pageSize);
  fxPage=Math.max(0,Math.min(page,pages-1));
  for(const [i,card] of Array.from(cards).entries())card.hidden=Math.floor(i/pageSize)!==fxPage;
  $('#fx-pages').hidden=pages<=1;
  $('#fx-prev').disabled=fxPage===0;
  $('#fx-next').disabled=fxPage>=pages-1;
  $('#fx-page').textContent=(fxPage+1)+' / '+pages+' 页';
}
function fillGrid() {
  stopCard?.();
  $('#catalog-notice').hidden=true;
  const kind=$('#kind').value,q=$('#search').value.normalize('NFKC').trim().toLowerCase().replace(/^(?:(?:物品|附魔|视觉|幻象)\s*)?(?:id|#)\s*[:：]?\s*(?=\d)/,'');
  $('#reset').disabled=!kind&&!$('#search').value&&!$('#fx-source').value;
  if(scope==='illusions')return showIllusions(q);
  const active=data.items.filter(row=>matchesKind(row,kind)
    &&(!q||[row.id,row.name,row.type,row.slot,row.boss].some(v=>v&&contains(v,q))||searchVariant(row,q)));
  const extraCount=showCloset(kind,q,active.length);
  $('#empty').hidden=!!(active.length+extraCount);
  $('#count').textContent='本副本 '+active.length+' 件'+(extraCount?'，商栈 '+extraCount+' 件':'');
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
function switchScope(next,clear=false,requested) {
  scope=next;
  if(clear) {$('#kind').value='';$('#search').value='';$('#fx-source').value=''}
  const magic=scope==='illusions';
  for(const btn of $$('[data-scope]'))btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
  $('#catalog-notice').hidden=true;
  $('.workspace').classList.toggle('magic',magic);
  $('#fx-summary').hidden=$('#fx-heading').hidden=$('#fx-source').hidden=!magic;
  $('#fx-pages').hidden=true;
  $('#tiles').hidden=$('#kind').hidden=magic;
  $('#illusions').hidden=!magic;
  $('#search').placeholder=magic?'搜索幻象、来源或编号':'搜索名称、部位或物品 ID';
  $('#search').setAttribute('aria-label',$('#search').placeholder);
  $('#expansion').textContent=magic?'藏品　/　武器附魔':data.expansion+'　/　团队副本';
  $('#raid').textContent=magic?'武器幻象':data.raid;
  if(!magic||!fxPanel)$('#footnote').textContent='国服客户端 '+data.build+(magic?'　·　附魔幻象与装备自带光效分开收录。':'　·　展示基础配色，升级后外观可能改变。');
  $('#empty h2').textContent=magic?'没有符合条件的幻象':'没有符合条件的外观';
  $('#overview').textContent=magic?'查看武器附魔外观及获取线索。':
    '首领 '+data.bosses.join('、')+'　·　'+data.items.length+' 件装备　·　'+data.items.flatMap(variations).length+' 种外观配色';
  document.title=(magic?'武器幻象':data.raid)+' · 幻化图鉴 · 魔兽管家';
  if(magic){
    controller?.abort();viewer=null;reading=false;
    $('#detail').hidden=$('#closet').hidden=true;
    $('#gallery').hidden=false;
    fxTarget=data.enhanced&&previewIds.includes(requested)?requested:undefined;
    const hash='#/illusions'+(fxTarget?'/'+fxTarget:'');
    if(location.hash!==hash)history.replaceState(null,'',hash);
    fxPanel?.choose(fxTarget,false,true);
  }else{
    fxPanel?.destroy();fxPanel=null;
  }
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
  $('#sub').textContent=parts(row)+' · '+mode+'难度';
  $('#item-number').textContent='物品 ID '+row.id;
  $('#try').hidden=!v;
  $('#try').disabled=!v?.tryOn||opening;
  $('#try').textContent=v?.tryOn?'角色试穿':'暂不可试穿';
  let reason='';
  if(!v?.tryOn) reason='此配色的试穿模型暂未就绪，可先查看来源。';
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
  title.append(el('span',v.difficulty+'难度'));
  const route=el('dl',null,'source-route');
  for(const [label,value] of [['团队副本',data.raid],['掉落首领',row.boss]]){
    route.append(el('dt',label),el('dd',value||'待核对'));
  }
  area.append(title,route);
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
  for(const id of ['物品 ID '+row.id,'外观 ID '+v.appearance,'来源 ID '+v.source])ids.append(el('span',id));
  area.append(ids);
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
      if(!signal.aborted)note.textContent=lostConnection;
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
    const createViewer=v.glb?(await import('./display.js?v=20261219.250')).createViewer:
      (await import('./clothes.js?v=20261219.250')).garment;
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
    if(!reported && lastModelKey!==v.key){lastModelKey=v.key;count('model')}
    if(retrying&&!reported)count('retry');
  }catch{
    fail();
    if(!signal.aborted&&!imported){
      // Module load failures are cached in the document. Retain the deep link.
      retry.onclick=async()=>{
        try{
          const r=await fetch('catalog.json',{method:'HEAD',cache:'no-store',signal});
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
  const label=current.cloth?(item.slot==='胸部'?'材质反射 · 无自发光':'原始材质 · 无自发光'):
    !enabled?'原始材质':item.slot==='手部'?'护手纹路微光（预览增强）':'客户端光效贴图';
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
        line.prepend(el('strong',row.name+' · 物品 ID '+row.id));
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
async function tryOn(code=null,gear=null,originButton=null){
  const selected=gear||current;
  if(!selected||(!gear&&!selected.tryOn)||opening) return;
  opening=true;$('#try').disabled=true;
  try{
    const [{openRoom},{attachWardrobeSearch}]=await Promise.all([
      import('./wardrobe/room.js?v=20261219.250'),import('./wardrobe-search.js?v=20261219.250')
    ]);
    if(scope!=='looks'||(gear?originButton&&!originButton.isConnected:current!==selected||$('#detail').hidden))return;
    const previous=location.href;
    openRoom(selected.key,gear?gear.name:item.name,gear?'商栈':data.raid+' · '+mode,code,count);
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
  const [path,query]=location.hash.slice(1).split('?');
  const magic=/^\/illusions(?:\/(\d+))?$/.exec(path);
  if(magic)return switchScope('illusions',true,Number(magic[1]));
  const target=/^\/try\/(\d+)$/.exec(path);
  if(target){
    const gear=extras.find(row=>row.id===+target[1]);
    reading=false;switchScope('looks',true);
    if(gear)return tryOn(new URLSearchParams(query).get('look'),gear);
  }
  const [,id,source]=/^\/item\/(\d+)(?:\/(\d+))?$/.exec(path)||[];
  const requested=data.items.find(row=>row.id===Number(id));
  const variant=requested?.variants.find(v=>v.source===Number(source));
  if(requested) {
    reading=true;
    item=requested;
    if(variant) mode=variant.difficulty;
    switchScope('looks',true);
    if(source&&!variant) message('未找到链接中的配色，当前显示该物品的默认资料。');
    else if(query&&current) {
      const code=new URLSearchParams(query).get('look');
      if(code) tryOn(code);
    }
  } else if(!path&&reading) returnToList();
  else {
    reading=false;switchScope('looks',true);
    if(path){
      $('#catalog-notice').textContent='此链接没有收录的幻化外观，已返回装备清单。';
      $('#catalog-notice').hidden=false;
    }
  }
}
async function main(){
  const res=await fetch('catalog.json');
  if(!res.ok)throw Error('缺少图鉴索引');
  data=await res.json();
  data.items=data.items.filter(row=>variations(row).length);
  extras=(data.wardrobeItems||[]).filter(row=>row.id===row.key).map(row=>
    ['锤','斧'].includes(row.type)?{...row,type:(row.inv===17?'双手':'单手')+row.type}:row);
  setupParts();
  $('#notice').hidden=true;
  $('#library').hidden=false;
  for(const button of $$('[data-scope]')){
    button.onclick=()=>{
      if(button.dataset.scope===scope) return;
      count('scope');reading=false;switchScope(button.dataset.scope,true);
    };
  }
  $('#search').oninput=fillGrid;
  $('#search').onchange=()=>{if($('#search').value.trim()) count($('#empty').hidden?'search':'empty')};
  $('#kind').onchange=()=>{count('filter');fillGrid()};
  $('#fx-source').onchange=()=>{count('illusion_filter');fillGrid()};
  for(const [id,step] of [['#fx-prev',-1],['#fx-next',1]])$(id).onclick=()=>{
    pageIllusions(fxPage+step);count('illusion_page');
    if($('#fx-heading').getBoundingClientRect().top<0)$('#fx-heading').scrollIntoView({block:'start'});
  };
  $('#reset').onclick=$('#clear').onclick=()=>{
    $('#search').value=$('#kind').value=$('#fx-source').value='';
    fillGrid();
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
