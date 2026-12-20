// Item and colour IDs are verified by the local export. Load WebGL only on request.
window.LootAppearance=(()=>{
  let session,menu;
  const embedded=new URL(document.currentScript.src).pathname.startsWith('/loot-appearance/');
  const folder=embedded?'/loot-appearance/':'/collection/';
  const sharePattern=/^#\/room\/(\d+)\?look=(WB1\.[\w-]{1,3072})$/;
  // Consume a local room link before the SPA or analytics reads the route.
  let pending=embedded&&sharePattern.exec(location.hash);
  if(pending)history.replaceState(history.state,'',location.pathname+location.search+'#/lootdrop');
  const events = {
    '3D 外观':'model','切换外观配色':'model_color','角色试穿':'try_on','切换体型':'body',
    '保存搭配':'look_save','复制搭配':'look_share','打开分享':'look_receive','导入搭配':'look_import',
    '试衣间搜索':'slot_search','试衣间搜索无结果':'slot_empty','更换装备':'slot_pick',
    '外观失败':'model_fail','试穿失败':'try_fail'
  };
  const actions=new Map([
    ['shop_try','角色试穿'],['shop_body','切换体型'],['shop_save','保存搭配'],['shop_share','复制搭配'],
    ['shop_receive','打开分享'],['shop_import','导入搭配'],['slot_search','试衣间搜索'],
    ['slot_empty','试衣间搜索无结果'],['slot_pick','更换装备'],['failed','试穿失败']
  ]);
  function clear(){
    session?.abort();
    session=null;
  }
  async function mount(host,row,difficulty,callback=()=>{}){
    clear();
    if(!host||!row||['饰品','手指','颈部','套装兑换物'].includes(row.slot))return;
    if(embedded&&(row.source!=='raid'||(row.origin!=='journal'&&row.origin!=='estimate')))return;
    const record=name=>callback(embedded?events[name]:name);
    session=new AbortController();
    const {signal}=session;
    menu??=fetch(embedded?folder+'appearance.json':'/appearance.json')
      .then(r=>r.ok?r.json():null).catch(()=>null);
    const all=await menu;
    if(signal.aborted||!host.isConnected)return;
    if(!Array.isArray(all)){menu=null;return}
    const entries=all.filter(x=>x.id===row.id&&(!embedded||
      (x.seasonId===row.raw.season_id&&x.instance===row.instance&&x.boss===row.boss)));
    if(!entries.length){
      if(embedded)return;
      const visible=['头部','肩部','背部','胸部','腕部','手部','腰部','腿部','脚部','单手','双手','副手','副手物品','远程'];
      if(visible.includes(row.slot)){
        host.hidden=false;
        host.innerHTML='<div class="ap-note">本件外观尚未核实</div>';
        signal.addEventListener('abort',()=>{host.replaceChildren();host.hidden=true},{once:true});
      }
      return;
    }
    const modes=['随机','普通','英雄','史诗'];
    entries.sort((a,b)=>modes.indexOf(a.difficulty)-modes.indexOf(b.difficulty));
    const target=embedded?pending:sharePattern.exec(location.hash);
    const shared=target&&entries.find(x=>x.tryOn&&x.key===Number(target[1]));
    const matched=shared||entries.find(x=>x.difficulty===difficulty);
    if(embedded&&!matched&&!(entries.length===1&&entries[0].difficulty==='基础'))return;
    let current=matched||entries.find(x=>x.difficulty==='普通')||entries[0];
    host.hidden=false;
    host.innerHTML=`
      <div class="ap-actions">
        <button data-preview type="button" aria-expanded="false" aria-controls="ap-model">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17"><path d="m3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10"/></svg>
          <span>查看 3D</span>
        </button>
        <button data-fit type="button" aria-haspopup="dialog">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17"><path d="m9 3-7 3 2 6 3-1v10h10V11l3 1 2-6-7-3Q12 10 9 3Z"/></svg>
          角色试穿
        </button>
      </div>
      <div id="ap-model" hidden>
        <div class="ap-tone"><span>基础外观</span><select aria-label="外观配色"></select></div>
        <div class="ap-view"></div>
      </div>`;
    const toggle=host.querySelector('[data-preview]'),tryOn=host.querySelector('[data-fit]');
    const model=host.querySelector('#ap-model'),select=host.querySelector('select');
    const stage=host.querySelector('.ap-view');
    let overlay=null,onReady=null;
    const sync=()=>{
      tryOn.hidden=!current.tryOn;
      tryOn.title=current.inv===21?'仅可装备到主手':current.bodyCount?'支持 '+current.bodyCount+' 种体型':'';
    };
    sync();
    for(const v of entries)select.add(new Option(v.difficulty+'配色',v.key));
    select.value=current.key;
    select.hidden=entries.length<2;
    function frame(mode,code){
      const node=document.createElement('iframe');
      node.title=(mode==='model'?'3D 外观 · ':'试衣间 · ')+row.name;
      node.src=folder+'appearance.html#/'+mode+'/'+current.key+(code?'?look='+code:'');
      return node;
    }
    function show(){
      stage.replaceChildren(frame('model'));
      const name=host.querySelector('.ap-tone span');
      if(embedded){
        const label=current.inv===21?'仅限主手':'支持 '+current.bodyCount+' 种体型';
        name.textContent=entries.length===1?'基础外观 · 单一配色':current.difficulty===difficulty?label:'仅切换外观，属性不变';
        return;
      }
      const label=current.fixed?'人类体型 1':current.inv===21?'主手专用':current.collection?'图鉴外观':'基础外观';
      const note=current.sample?'支持 '+current.bodyCount+' 种体型':entries.length===1?(current.difficulty==='基础'?'固定示例':current.difficulty+'配色示例'):
        difficulty&&current.difficulty!==difficulty?'仅切换外观':current.fixed?'固定示例':'';
      name.textContent=label+(note?' · '+note:'');
    }
    toggle.onclick=()=>{
      model.hidden=!model.hidden;
      toggle.setAttribute('aria-expanded',String(!model.hidden));
      toggle.querySelector('span').textContent=model.hidden?'查看 3D':'收起 3D';
      onReady=model.hidden?null:'3D 外观';
      if(model.hidden){
        stage.replaceChildren();
        if(embedded){
          // With the colour selector hidden the only visible difficulty is the
          // one on the item. A direct try-on must match it again.
          current=matched||entries[0];
          select.value=current.key;
          sync();
        }
      }
      else {
        show();
        host.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    };
    select.onchange=()=>{
      const next=entries.find(x=>x.key===Number(select.value));
      if(!next||next===current)return;
      current=next;
      onReady='切换外观配色';
      sync();show();
    };
    function close(){
      if(!overlay)return;
      overlay.close();
      overlay.remove();
      overlay=null;
      if(!signal.aborted&&!model.hidden)show();
    }
    function openRoom(code=null){
      if(!current.tryOn||overlay)return;
      stage.replaceChildren();
      overlay=document.createElement('dialog');
      overlay.className='ap-closet';
      overlay.setAttribute('aria-label',row.name+' · 试衣间');
      overlay.innerHTML='<button type="button" aria-label="关闭试衣间">关闭试衣间</button>';
      overlay.firstChild.onclick=close;
      overlay.append(frame('room',code));
      document.body.append(overlay);
      overlay.oncancel=e=>{e.preventDefault();close()};
      overlay.showModal();
    }
    tryOn.onclick=()=>openRoom();
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin||!event.source)return;
      if(event.source===stage.firstChild?.contentWindow){
        if(event.data==='modelReady'&&onReady){record(onReady);onReady=null}
        if(event.data==='failed')record('外观失败');
      }else if(overlay&&event.source===overlay.querySelector('iframe')?.contentWindow){
        if(event.data==='close')close();
        else if(event.data==='ready')overlay.firstChild.hidden=true;
        else if(actions.has(event.data))record(actions.get(event.data));
      }
    },{signal});
    signal.addEventListener('abort',()=>{
      stage.replaceChildren();close();
      host.replaceChildren();host.hidden=true;
    },{once:true});
    if(shared){
      if(embedded)pending=null;
      else history.replaceState(history.state,'',location.pathname+location.search);
      openRoom(target[2]);
    }
  }
  return {mount,clear};
})();
