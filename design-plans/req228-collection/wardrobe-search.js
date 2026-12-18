// REQ-228. The room's native selects still own all values, fit rules and look codes.
// The searchable list reads the real Item ID independently of each internal key.
const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\s·#]/g,'');
function el(tag,cls,text){
  const node=document.createElement(tag);
  node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}

export function attachWardrobeSearch(room,{itemIds,bodies,track}){
  const slots=room.querySelector('.wr-slots'),fields=new Map();
  const panel=room.querySelector('.wr-panel'),header=room.querySelector('.wr-head');
  const popup=el('div','wrs-popup');
  popup.hidden=true;
  popup.innerHTML=`
    <div class="wrs-bar">
      <input type="search" role="combobox" aria-autocomplete="list" aria-expanded="true"
        aria-controls="wrs-list" autocomplete="off" spellcheck="false" maxlength="60">
      <small role="status"></small>
    </div>
    <ul id="wrs-list" role="listbox"></ul>
    <p hidden>没有符合条件的装备，试试其他名称或物品 ID。</p>`;
  room.append(popup);
  const input=popup.querySelector('input'),summary=popup.querySelector('small');
  const list=popup.querySelector('ul'),empty=popup.querySelector('p');
  let current,pending,active;
  const off=new AbortController(),options={signal:off.signal};
  function close(focus=false){
    if(!current)return;
    const button=current.button;
    current=null;
    button.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
    popup.hidden=true;
    if(focus)button.focus({preventScroll:true});
  }
  function place(){
    if(!current)return;
    // Anchor to the dialog rather than the scrollable list, including the last slot.
    const frame=room.getBoundingClientRect(),target=current.button.getBoundingClientRect();
    const top=target.top-frame.top-room.clientTop,bottom=top+target.height;
    const above=top-header.offsetHeight-10,below=room.clientHeight-bottom-12;
    const up=below<Math.min(320,above);
    popup.style.width=Math.min(Math.max(slots.clientWidth,300),room.clientWidth-16)+'px';
    popup.style.left=Math.max(8,target.right-frame.left-room.clientLeft-popup.offsetWidth)+'px';
    popup.style.top=up?'auto':bottom+4+'px';
    popup.style.bottom=up?room.clientHeight-top+4+'px':'auto';
    popup.style.maxHeight=Math.min(320,up?above:below)+'px';
    // The query field must not move while typing if the list opens upward.
    popup.classList.toggle('wrs-up',up);
  }
  function highlight(option){
    active?.classList.remove('wrs-active');
    active=option;
    if(!option){input.removeAttribute('aria-activedescendant');return}
    option.classList.add('wrs-active');
    input.setAttribute('aria-activedescendant',option.id);
    const y=option.offsetTop,h=option.offsetHeight;
    if(y<list.scrollTop)list.scrollTop=y;
    else if(y+h>list.scrollTop+list.clientHeight)list.scrollTop=y+h-list.clientHeight;
  }
  function filter(){
    if(!current)return;
    const q=normalize(input.value).replace(/^(?:物品)?id[:：]?(?=\d)/,'');
    const frag=document.createDocumentFragment();
    const {select}=current;
    const body=room.querySelector('#wr-race').value+'-'+room.querySelector('[data-sex][aria-pressed=true]').dataset.sex;
    let count=0,group='';
    for(const option of select.options){
      const value=option.value,id=itemIds.get(+value);
      if(q&&(!value||!(normalize(option.text).includes(q)||String(id??'').includes(q))))continue;
      const label=option.parentElement.label||'';
      if(label&&group!==label){
        const header=el('li','wrs-group',label);
        header.setAttribute('role','presentation');
        frag.append(header);
      }
      group=label;
      const allowed=bodies?.get(+value);
      const disabled=option.disabled||option.parentElement.disabled||(allowed&&!allowed.includes(body));
      const row=el('li','wrs-option');
      row.setAttribute('role','option');
      row.id='wrs-option-'+option.index;
      row.dataset.index=option.index;
      row.setAttribute('aria-selected',String(option.selected));
      const name=el('span','',option.text);
      if(disabled){
        row.setAttribute('aria-disabled','true');
        name.append(el('small','','当前体型暂不可试穿'));
      }
      row.append(name);
      if(id)row.append(el('small','wrs-id','ID '+id));
      if(value)count++;
      frag.append(row);
    }
    list.replaceChildren(frag);
    summary.textContent=count+' 件';
    empty.hidden=!!list.childElementCount;
    list.scrollTop=0;
    highlight(list.querySelector('[aria-selected=true]:not([aria-disabled])')||list.querySelector('.wrs-option:not([aria-disabled])'));
    if(q&&!current.searched){current.searched=true;track('slot_search')}
    if(q&&!count&&!current.empty){current.empty=true;track('slot_empty')}
  }
  function open(select,button){
    if(current?.select===select){close(true);return}
    close();
    current={select,button};
    button.setAttribute('aria-expanded','true');
    popup.hidden=false;
    input.value='';
    input.placeholder='搜索'+select.dataset.slot+'装备名或物品 ID';
    input.setAttribute('aria-label',input.placeholder);
    list.setAttribute('aria-label',select.dataset.slot+'装备');
    place();
    filter();
    input.focus({preventScroll:true});
  }
  function choose(row){
    if(!current||!row||row.hasAttribute('aria-disabled'))return;
    const {select}=current,option=select.options[row.dataset.index];
    close(true);
    if(select.disabled||option.selected)return;
    select.selectedIndex=option.index;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    pending=option.selected&&option.value?option:null;
  }
  list.onmousedown=e=>{if(e.target.closest('li'))e.preventDefault()};
  list.onclick=e=>choose(e.target.closest('.wrs-option'));
  input.oninput=e=>{if(!e.isComposing)filter()};
  input.oncompositionend=filter;
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Tab'){close(true);return}
    if(!['Escape','Enter','ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    e.stopPropagation();
    if(e.key==='Escape')return close(true);
    if(e.key==='Enter')return choose(active);
    const options=[...list.querySelectorAll('.wrs-option:not([aria-disabled])')];
    if(options.length)highlight(options[(options.indexOf(active)+(e.key==='ArrowDown'?1:-1)+options.length)%options.length]);
  };
  function outside(e){
    if(current&&!popup.contains(e.target)&&!current.button.contains(e.target))close();
  }
  room.addEventListener('pointerdown',outside);
  room.addEventListener('focusin',outside);
  room.addEventListener('cancel',e=>{if(current){e.preventDefault();close(true)}});
  panel.addEventListener('scroll',place);
  window.addEventListener('resize',place,options);

  function sync(){
    if(room.dataset.state==='error'){pending=null;close();return}
    for(const select of slots.querySelectorAll('select[data-slot]')){
      if(!fields.has(select)){
        const label=select.parentElement,row=el('div','wrs-field');
        const button=el('button','wrs-open');
        button.type='button';
        button.setAttribute('aria-haspopup','listbox');
        button.setAttribute('aria-expanded','false');
        button.setAttribute('aria-controls',list.id);
        button.onclick=()=>open(select,button);
        button.onkeydown=e=>{
          if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open(select,button)}
        };
        select.tabIndex=-1;
        select.setAttribute('aria-hidden','true');
        select.onfocus=()=>button.focus();
        label.replaceWith(row);
        row.append(...label.childNodes,button);
        fields.set(select,button);
      }
      const button=fields.get(select),name=select.selectedOptions[0].text;
      const id=itemIds.get(+select.value);
      button.disabled=select.disabled;
      button.title=select.disabled?'双手武器已占用副手':name+(id?' · 物品 ID '+id:'');
      button.setAttribute('aria-label',select.dataset.slot+' · '+button.title+'，搜索装备');
      button.replaceChildren(el('b','',select.disabled?'双手武器占用':name));
      if(id)button.append(el('small','wrs-id','ID '+id));
    }
    if(pending&&room.dataset.state==='ready'){
      if(pending.selected)track('slot_pick');
      pending=null;
    }
  }
  const observer=new MutationObserver(sync);
  observer.observe(room,{attributes:true,attributeFilter:['data-state']});
  room.addEventListener('close',()=>{observer.disconnect();off.abort()},{once:true});
  sync();
}
