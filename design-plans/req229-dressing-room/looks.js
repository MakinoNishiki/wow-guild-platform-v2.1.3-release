// Only the current selection is shared. No saved names, other looks or account data.
const publicLook=['/library/trading-post/','/library/collection/','/trading-post/','/collection/'].includes(location.pathname);
import {exportGame,importGame} from './game.js?v=20261216.240';
// The first ten positions are in existing WB1 shares and local saves.
const originalSlots=10;
export const slots=['头部','肩部','背部','胸部','手部','腰部','腿部','脚部','主手','副手','腕部','战袍','衬衣'];
const storageKey='wb.trial.wardrobe.v1';
const modes=['stand','walk','run','wave','cheer','dance'];
export function packLook({body,gear,style,action,play,fx,time,light,stow}) {
  const ids=slots.map(s=>gear[s]||0);
  if(!ids.slice(originalSlots).some(Boolean)) ids.length=originalSlots;
  const parts=[body,ids,Object.entries(style).map(([k,v])=>[+k,v]),action,play,fx,
    play?0:Math.max(0,Math.round(time*1000)),light,stow];
  return 'WB1.'+btoa(JSON.stringify(parts)).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'');
}
export function unpackLook(code,characters,allowed) {
  const invalid=()=>{throw Error('搭配码不完整或含未收录的内容，请核对后再试。')};
  if(!/^WB1\.[\w-]{1,3072}$/.test(code)) invalid();
  let rows;
  try {rows=JSON.parse(atob(code.slice(4).replaceAll('_','/').replaceAll('-','+')))} catch {invalid()}
  if(!Array.isArray(rows)||rows.length!==9) invalid();
  const [body,ids,pairs,action,play,fx,ms,light,stow]=rows;
  if(!characters.some(c=>c.id===body)||!Array.isArray(ids)||![originalSlots,slots.length].includes(ids.length)||
    !Array.isArray(pairs)||pairs.length>80||!modes.includes(action)||![fx,play,stow].every(b=>typeof b==='boolean')||
    !Number.isSafeInteger(ms)||ms<0||ms>180000||!['night','dusk','sun'].includes(light)) invalid();
  const gear={},style={};
  ids.forEach((id,i)=>{
    if(!Number.isInteger(id)||id<0||(id&&!allowed(slots[i],id))) invalid();
    if(id) gear[slots[i]]=id;
  });
  for(const pair of pairs) {
    if(!Array.isArray(pair)||pair.length!==2||pair.some(i=>!Number.isSafeInteger(i)||i<=0||i>1e7)||style[pair[0]]) invalid();
    style[pair[0]]=pair[1];
  }
  return {body,gear,style,action,play,fx,time:ms/1000,light,stow};
}

export function setupLooks(panel,{snapshot,inspect,apply,checkGame,title,notify,track=()=>{}}) {
  panel.innerHTML=`
    <h3>我的搭配</h3>
    <form class="wr-save"><input aria-label="搭配名称" placeholder="给搭配取个名字" maxlength="24" required>
      <button class="btn btn-primary" type="submit">保存</button></form>
    <div class="wr-collection"></div>
    <small>仅保存在当前浏览器，清除站点数据会移除记录。</small>
    <h3>分享给朋友</h3>
    <div class="wr-buttons"><button data-share="link">复制链接</button><button data-share="code">复制搭配码</button><button data-share="game">游戏代码</button></div>
    <small>${publicLook?'分享链接可直接打开这套搭配。':'链接仅限本机预览。'}搭配码包含外貌和穿搭，可在试衣间粘贴。</small>
    <div class="wr-output" hidden><label><span></span><textarea rows="3" readonly></textarea></label><small></small></div>
    <h3>导入搭配</h3>
    <textarea data-input rows="2" maxlength="4096" placeholder="粘贴搭配码、链接或游戏自定义套装代码" aria-label="导入内容"></textarea>
    <div class="wr-buttons"><button data-inspect>检查内容</button><button data-apply hidden>应用搭配</button></div>
    <p class="wr-import-note" role="status"></p>
    <small>游戏内打开试衣间，复制「自定义套装链接」后粘贴到这里。游戏代码只交换外观，未收录的部位会在应用前列出。</small>`;
  const one=s=>panel.querySelector(s), collection=one('.wr-collection'), form=one('form'),name=one('input');
  const read=()=>{
    const rows=JSON.parse(localStorage.getItem(storageKey)||'[]');
    if(!Array.isArray(rows)||!rows.every(r=>typeof r?.name==='string'&&typeof r?.code==='string')) throw Error();
    return rows;
  };
  function save(next,message,remove=false) {
    try {
      const value=JSON.stringify(next);
      localStorage.setItem(storageKey,value);
      if(localStorage.getItem(storageKey)!==value) throw Error();
      render();notify(message);
      if(!remove) track('shop_save');
      return true;
    }
    catch{notify('无法写入当前浏览器，请先复制搭配码保留。')}
  }
  const button=(text,fn)=>{
    const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;
  };
  function render() {
    collection.replaceChildren();
    let rows;
    try{rows=read()}catch{collection.textContent='本机记录不可用，仍可导入和分享。';return}
    if(!rows.length) collection.textContent='还没有保存的搭配。';
    for(const row of rows) {
      const line=document.createElement('div'),label=document.createElement('span');
      label.textContent=row.name;label.title=row.name;
      const confirm=(choice,fn)=>line.replaceChildren(label,button(choice,()=>{
        try {
          const latest=read();
          const i=latest.findIndex(r=>r.code===row.code&&r.name===row.name);
          if(i<0){render();notify('记录已变化，请重新选择。');return}
          fn(latest,i);
        }catch{notify('请检查浏览器存储权限。')}
      }),button('取消',render));
      line.append(label,button('穿上',async()=>{
        try{await apply(inspect(row.code));notify('已穿上「'+row.name+'」')}
        catch(e){notify(e.message)}
      }),button('更新',()=>confirm('确认更新',(list,i)=>{
        list[i].code=packLook(snapshot());save(list,'已更新搭配。');
      })),button('删除',()=>confirm('确认删除',(list,i)=>{
        list.splice(i,1);save(list,'已删除本机记录。',true);
      })));
      collection.append(line);
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const key=name.value.trim();
    if(!key) {notify('请填写搭配名称。');return}
    try {
      const rows=read();
      if(rows.some(r=>r.name===key)) {notify('已有同名搭配，可以点「更新」覆盖。');return}
      if(save([{name:key,code:packLook(snapshot())},...rows],'已保存在当前浏览器。')) name.value='';
    }catch{notify('当前浏览器无法保存，请先复制搭配码。')}
  };
  const box=one('.wr-output'),copied=box.querySelector('textarea');
  async function share(kind) {
    let value,what,help='';
    const look=snapshot();
    box.hidden=true;
    if(kind==='game') {
      what='游戏代码';
      const out=exportGame(look.gear);
      value=out.code;
      help=['在正式服聊天框粘贴并回车，查看试穿效果。不会自动保存或解锁。角色外貌和动作只保留在网页。',...out.warnings].join(' ');
    } else {
      value=packLook(look);
      what='搭配码';
      if(kind==='link') {
        const item=panel.closest('[data-loot-share]')?.dataset.lootShare;
        const url=new URL(location.href);
        url.search='';
        if(location.pathname==='/loot-appearance/appearance.html' && item){
          const target=new URL(item,location.origin);
          url.pathname=target.pathname;
          url.search=target.search;
        }
        url.hash=url.hash.split('?')[0]+'?look='+value;
        value=url.href;what=publicLook?'分享链接':'本机链接';
      }
    }
    copied.value=value;box.querySelector('span').textContent=what;
    box.querySelector('small').textContent=help;
    box.hidden=false;
    try {await navigator.clipboard.writeText(value);track('shop_share');notify('已复制'+what+'。')}
    catch {copied.focus();copied.select();notify('请复制已选中的'+what+'。')}
    copied.scrollIntoView({block:'nearest'});
  }
  for(const b of panel.querySelectorAll('[data-share]')) b.onclick=()=>share(b.dataset.share).catch(e=>notify(e.message));
  const input=one('[data-input]'),commit=one('[data-apply]'),note=one('.wr-import-note');
  let pending;
  input.oninput=()=>{pending=null;commit.hidden=true;note.textContent=''};
  one('[data-inspect]').onclick=()=>{
    const content=input.value.trim();input.oninput();
    try {
      if(!content) throw Error('请先粘贴搭配。');
      let value=content;
      if(/^https?:\/\//i.test(content)){
        let url;
        try{url=new URL(content)}catch{throw Error('链接格式不正确。')}
        value=new URLSearchParams(url.hash.split('?')[1]).get('look')||'';
        if(!value) throw Error('该链接没有搭配码。');
      }
      let summary, warnings=[];
      if(value.startsWith('WB1.')){
        pending=inspect(value);
        summary=title(pending)+'，将替换角色和穿搭。';
      } else {
        const result=importGame(value);
        checkGame(result.slots);
        warnings=result.warnings;pending={gear:result.slots};
        summary=title(pending)+'，将替换当前穿搭，保留角色外貌。';
      }
      note.textContent=[summary,...warnings].join(' ');
      commit.hidden=false;commit.scrollIntoView({block:'nearest'});
    } catch(e){pending=null;note.textContent=e.message;note.scrollIntoView({block:'nearest'})}
  };
  commit.onclick=async()=>{
    if(!pending) return;
    try{await apply(pending);track('shop_import');input.value='';input.oninput();notify('已应用搭配。')}
    catch(e){note.textContent=e.message}
  };
  render();
}
