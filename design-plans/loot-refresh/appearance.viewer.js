// Keep all collection-relative imports, generated links and model URLs together.
const $=id=>document.getElementById(id);
const tell=action=>{if(window.parent!==window)window.parent.postMessage(action,location.origin)};
const controller=new AbortController();
const embedded=location.pathname.startsWith('/loot-appearance/');
const {signal}=controller;
let view,failed=false;
window.addEventListener('pagehide',()=>{
  controller.abort();
  view?.destroy();
},{once:true});
function fail(){
  if(signal.aborted||failed)return;
  failed=true;
  $('ap-tools').hidden=$('ap-hint').hidden=true;
  $('ap-status').textContent='暂时无法显示这件装备的外观';
  $('ap-status').hidden=$('ap-retry').hidden=false;
  $('ap-retry').onclick=()=>location.reload();
  tell('failed');
}
async function read(url){
  const res=await fetch(url,{signal});
  if(!res.ok)throw Error('Missing preview assets');
  return res.json();
}
// One verified body per inspected colour. Do not download the entire wardrobe
// or set of character meshes just to render the small single-item preview.
async function mannequin(row){
  const [{createFittingView},{avatar,human=avatar,defaults,layers}]=await Promise.all([
    import('./wardrobe/viewer.js?v=20261225.7'),read(row.sample?'mannequin/'+row.sample+'.json':'mannequin.json')
  ]);
  const robe=human.equipment[row.key].shapes.some(x=>x>1301&&x<1400);
  const [center,height,angle]={
    头部:[.86,.52,1.3],肩部:[.76,.74,1.18],胸部:robe?[.50,1.03,1.36]:[.69,.54,1.36],
    背部:[.51,1,-1.45],腰部:[.445,.59,1.44],腿部:[.30,.7,1.8],
    脚部:[.18,.50,1.22],腕部:[.50,.55,1.08],手部:[.48,.55,1.15]
  }[row.slot];
  if(signal.aborted)return;
  const state={action:'stand',play:false,fx:false,time:0,light:'dusk',stow:false};
  const scene=createFittingView($('ap-host'),signal,fail,state,{center,height,angle});
  const ids=[row.key];
  if(row.slot!=='胸部')ids.push(defaults.shirt);
  if(row.slot!=='腿部')ids.push(defaults.pants);
  layers[row.key]=row.layer;
  ids.sort((a,b)=>layers[a]-layers[b]);
  await scene.dress(human,ids,null,[],{});
  if(signal.aborted)return;
  scene.view('reset');
  $('ap-host').querySelector('canvas').setAttribute('aria-label',row.name+'。方向键旋转，加减键缩放，Home 键复位。');
  return {reset:()=>scene.view('reset'),zoom:n=>scene.view(n<1?'in':'out'),destroy:()=>controller.abort()};
}
async function show(row){
  const create=row.fixed||row.sample?()=>mannequin(row):row.glb?(await import('./display.js?v=20261225.7')).createViewer:(await import('./clothes.js?v=20261225.7')).garment;
  if(signal.aborted)return;
  view=await create({host:$('ap-host'),itemId:row.key,metadata:row,signal,onError:fail});
  if(signal.aborted||failed){view?.destroy();return}
  view.setEffects?.(true);
  for(const button of document.querySelectorAll('[data-zoom]'))button.onclick=()=>view.zoom(Number(button.dataset.zoom));
  $('ap-reset').onclick=()=>view.reset();
  $('ap-status').hidden=true;
  $('ap-tools').hidden=$('ap-hint').hidden=false;
  tell('modelReady');
}
// The gallery and shop use the same legacy key. Route copies through the
// existing WB1 validator; only an explicit save writes to the loot wardrobe.
function legacyLooks(room){
  if(!embedded||room.querySelector('.ap-legacy'))return;
  let rows;
  try{rows=JSON.parse(localStorage.getItem('wb.trial.wardrobe.v1'))}catch{return}
  if(!Array.isArray(rows))return;
  const input=room.querySelector('[data-input]');
  const box=document.createElement('details'),summary=document.createElement('summary');
  box.className='ap-legacy';
  summary.textContent='从商栈或幻化图鉴导入';
  box.append(summary);
  const list=document.createElement('div');
  list.className='wr-collection';
  for(const row of rows){
    if(typeof row?.name!=='string'||typeof row.code!=='string'||!/^WB1\.[\w-]{1,3072}$/.test(row.code))continue;
    const line=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');
    label.textContent=label.title=row.name;
    button.type='button';
    button.textContent='检查搭配';
    button.onclick=()=>{
      input.value=row.code;
      room.querySelector('[data-inspect]').click();
      room.querySelector('.wr-import-note').scrollIntoView({block:'nearest'});
    };
    line.append(label,button);
    list.append(line);
  }
  if(!list.childElementCount)return;
  box.append(list);
  input.before(box);
}
async function fit(row,query){
  if(!row.tryOn)throw Error('Not wearable');
  const code=new URLSearchParams(query).get('look');
  const mode={随机:'lfr',普通:'normal',英雄:'heroic',史诗:'mythic'}[row.difficulty];
  const difficulty=embedded&&mode?'&difficulty='+mode:'';
  const entry=(embedded?'/library/loot/':'/')+'?item='+row.id+difficulty;
  if(code&&parent===window){
    // Shared links enter the host even when opened directly in a new tab.
    // Keep WB1 data in the fragment; only the public item ID reaches the server.
    location.replace(entry+location.hash);
    return;
  }
  const [{openRoom},{attachWardrobeSearch},gear]=await Promise.all([
    import('./wardrobe/room.js?v=20261225.7'),import('./wardrobe-search.js?v=20261225.7'),read('gear.json')
  ]);
  if(signal.aborted)return;
  openRoom(row.key,row.name,'副本掉落 · '+row.difficulty,code,tell);
  const room=$('wardrobe');
  if(embedded)room.dataset.lootShare=entry;
  const state=new MutationObserver(()=>{
    if(room.dataset.state==='error')tell('failed');
    if(room.dataset.state==='ready'){
      legacyLooks(room);
      // The retail client deliberately hides these slots on mechagnomes.
      // Explain that restriction without concealing other body-specific gaps.
      const disabled=room.querySelectorAll('#wr-race option:disabled');
      if(disabled.length===1&&disabled[0].value==='37'&&!room.querySelector('[data-sex]:disabled')){
        const hidden=['腕部','手部','脚部'].filter(slot=>room.querySelector('select[data-slot="'+slot+'"]')?.value);
        if(hidden.length){
          const reason='机械侏儒保留机械四肢，无法显示'+hidden.join('、')+'外观。';
          const note=room.querySelector('#wr-fit-note');
          if(note.textContent!==reason)note.textContent=disabled[0].title=reason;
        }
      }
    }
  });
  state.observe(room,{attributes:true,attributeFilter:['data-state']});
  room.addEventListener('close',()=>{
    state.disconnect();
    if(parent!==window)tell('close');
    else location.replace(entry);
  },{once:true});
  room.querySelector('[data-restore-look]').textContent='还原外观';
  room.querySelector('.wr-head span').title=room.querySelector('.wr-head span').textContent;
  const itemIds=new Map(gear.map(x=>[x.key,x.id]));
  const bodies=new Map(gear.filter(x=>x.bodies).map(x=>[x.key,x.bodies]));
  if(room.open)attachWardrobeSearch(room,{itemIds,bodies,track:tell});
  $('ap-host').hidden=$('ap-status').hidden=true;
  tell('ready');
}
async function init(){
  const [route,query]=location.hash.split('?');
  const [,mode,key]=/^#\/(room|model)\/(\d+)$/.exec(route)||[];
  const row=(await read(embedded?'appearance.json':'/appearance.json')).find(x=>x.key===Number(key));
  if(!row)throw Error('Missing preview');
  await (mode==='room'?fit(row,query):show(row));
}
init().catch(fail);
