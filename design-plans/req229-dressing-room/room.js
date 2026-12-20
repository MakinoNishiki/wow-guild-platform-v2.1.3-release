import {slots,unpackLook,setupLooks} from './looks.js?v=20261216.240';
import {handFits,twoHanded,setHandSources} from './game.js?v=20261216.240';
import {fetchPreview,readCustom,resolveCustom} from './custom.js?v=20261216.240';
import {createFittingView} from './viewer.js?v=20261220.268';

let previousCharacter;
const option=(v,t)=>new Option(t,String(v));
const allowedSlot=(i,slot)=>i.inv?handFits(slot,i.inv):i.slot===slot;
const isHand=slot=>slot==='主手'||slot==='副手';
function handPoint(item,slot,stow) {
  if(item.inv===14) return stow?28:0; // The forearm anchor is a real zero.
  const left=slot==='副手'||item.inv===15;
  if(!stow) return left?2:1;
  return item.sheath===3?(left?33:32):(left?31:30);
}
const tabs=['搭配','外貌','拍照','保存与分享'];
const listed=(row,body)=>row.bodies===undefined||(Array.isArray(row.bodies)&&row.bodies.includes(body.id));
// A mechanical limb can retain a glove/boot in a saved outfit, but offers no
// visible preview when the glove/boot is the only piece being tried on.
function hiddenSingle(body,outfit) {
  const slots=Object.keys(outfit);
  return slots.length===1&&body.hiddenSlots?.includes(slots[0]);
}
function offerGear(index,o) {
  const outfit={};
  for(const id of o.items) outfit[index.items[id].slot]??=id;
  return outfit;
}
// WB1 saves the selected pieces, not the offer ID. Reconstruct any restricted
// default set. Alternatives in the same slot have their own item-level rules.
function fittingRules(data) {
  const sets=data.offers.filter(o=>o.bodies!==undefined).map(o=>({
    offer:o,pieces:Object.entries(offerGear(data,o))
  }));
  return (body,outfit)=>{
    const missing=[];
    for(const [slot,id] of Object.entries(outfit)) {
      const piece=data.items[id];
      if(!piece||!allowedSlot(piece,slot)||!listed(piece,body)||
         (!isHand(slot)&&!body.equipment[id]&&!body.hiddenSlots?.includes(slot))) missing.push(slot);
    }
    if(!missing.length&&sets.some(s=>!listed(s.offer,body)&&s.pieces.every(([k,id])=>outfit[k]===id))) missing.push('整套');
    return missing.join('、');
  };
}
const bodyName=c=>c.name+'（体型 '+(c.sex+1)+'）';
const blockedText=(who,slot)=>who+'暂不支持这'+(slot==='整套'?'套搭配':'款'+slot+'外观');
const unavailable='当前搭配暂无可试穿的体型。';

export function openRoom(itemId,title,sourceName,sharedCode=null,track=()=>{},profiles=null) {
  let tried=false;
  if(document.querySelector('#wardrobe[open]')) return;
  const node=document.createElement('dialog');
  node.className='wardrobe';
  node.id='wardrobe';
  node.setAttribute('aria-labelledby','wr-title');
  node.innerHTML=`
    <div class="wr-head"><h2 id="wr-title">试衣间</h2><span></span>
      <button type="button" data-exit aria-label="关闭试衣间" autofocus>×</button>
    </div>
    <div class="wr-frame">
      <div class="wr-stage">
        <div class="wr-model"></div>
        <div class="wr-play" hidden>
          <select aria-label="角色动作"></select>
          <button data-play type="button">暂停</button>
        </div>
        <div class="wr-tools" aria-label="视角" role="group" hidden>
          <button data-view="front">正面</button><button data-view="back">背面</button>
          <button data-view="closeup" aria-pressed="false">近看</button>
          <button data-view="in" aria-label="放大角色">＋</button><button data-view="out" aria-label="缩小角色">−</button>
          <button data-view="reset">复位</button>
        </div>
        <div class="wr-busy" role="status">正在准备试穿…</div>
        <div class="wr-error" role="alert" hidden><p></p><button class="btn btn-secondary" data-retry-view>重试</button></div>
      </div>
      <div class="wr-side">
        <div class="wr-person">
          <label><span>种族</span><select id="wr-race" aria-describedby="wr-fit-note"></select></label>
          <div><span>体型</span><div class="wr-types" role="group" aria-label="体型" aria-describedby="wr-fit-note">
            <button data-sex="0">体型 1</button><button data-sex="1">体型 2</button>
          </div></div>
          <p id="wr-fit-note" role="status"></p>
        </div>
        <nav class="wr-tabs" aria-label="试衣工具">${tabs.map((t,i)=>'<button type="button" data-pane="'+i+'" aria-pressed="'+!i+'">'+t+'</button>').join('')}</nav>
        <div class="wr-message" role="status"></div>
        <div class="wr-panel">
          <section>
            <div class="wr-bar"><h3>试穿搭配</h3>
              <button class="link" data-restore-look>还原商品</button>
              <button class="link" data-clear-look>清空</button>
            </div>
            <select id="wr-set" aria-label="切换套装"></select>
            <p class="wr-rule" role="status"></p>
            <div class="wr-slots"></div>
            <div class="wr-end"><label><input type="checkbox" data-stow> 收起手持外观</label><label><input type="checkbox" data-fx> 装备光效</label></div>
            <p class="wr-note" role="status"></p>
            <small>只预览外观，不代表已解锁。空着的胸部和腿部显示基础衣物。</small>
          </section>
          <section hidden>
            <div class="wr-bar"><h3>自定义外貌</h3><button class="link" data-defaults>恢复默认外貌</button></div>
            <label class="wr-hide"><input type="checkbox" data-nohat> 编辑时暂时隐藏头饰和手持物</label>
            <div class="wr-options"></div>
            <small>选项随种族、体型和肤色变化。外貌只在网页中预览。</small>
          </section>
          <section hidden>
            <h3>动作与定格</h3>
            <div class="wr-actions"></div>
            <label class="wr-time"><span>拖动选取画面</span><input aria-label="动作进度" type="range" min="0" max="1" step=".001" value="0"></label>
            <div class="wr-bar"><button class="link" data-again>重新播放</button><button class="link" data-freeze>暂停动作</button></div>
            <h3>影棚光线</h3>
            <div class="wr-lights"><button data-light="dusk">暮蓝</button><button data-light="sun">暖阳</button><button data-light="night">月夜</button></div>
            <label class="wr-fx"><input type="checkbox" data-fx> 装备光效</label>
            <small class="wr-fx-note"></small>
            <button class="btn btn-primary" data-photo>保存照片</button>
            <small>只保存角色与背景。拖动角色可旋转，滚轮可缩放。</small>
          </section>
          <section hidden></section>
        </div>
      </div>
    </div>`;
  const one=s=>node.querySelector(s),all=s=>[...node.querySelectorAll(s)];
  one('.wr-head span').textContent=sourceName?'来自'+sourceName+' · '+title:title;
  const race=one('#wr-race'), preset=one('#wr-set'), fields=new Map(),defs=new Map();
  const busy=one('.wr-busy'),error=one('.wr-error'),panel=one('.wr-panel'),tools=one('.wr-tools');
  const side=one('.wr-side'),action=one('.wr-play select'), play=one('[data-play]'),scrub=one('.wr-time input');
  const stow=one('[data-stow]'),nohat=one('[data-nohat]'),notice=one('.wr-message');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state={action:'stand',play:!reduced,fx:true,light:'dusk',time:0,stow:false};
  const styles=new Map();
  let data, offer, character, view, attempt, revision=0,pane=0,operations=[],opening=true;
  let extension,custom=null,selected=null,seq=0;
  let blocked,manualBody,renderedBody;
  document.body.append(node);
  node.showModal();
  function stop() {revision++;seq++;attempt?.abort();view=null}
  node.addEventListener('close',()=>{stop();node.remove()},{once:true});
  one('[data-exit]').onclick=()=>node.close();
  node.addEventListener('click',e=>{if(e.target===node) node.close()});
  one('[data-retry-view]').onclick=start;
  function notify(message='') { notice.textContent=message }
  function fail(reason) {
    stop();defs.clear();manualBody=null;
    node.dataset.state='error';
    side.inert=true;busy.hidden=true;tools.hidden=true;one('.wr-play').hidden=true;
    one('.wr-error p').textContent=reason===unavailable?unavailable+'请返回商品详情查看外观。':'暂时无法显示角色，请重试或返回商品详情。';
    error.hidden=false;
  }
  async function start() {
    stop();
    attempt=new AbortController();
    const {signal}=attempt;
    error.hidden=true;busy.hidden=false;side.inert=true;
    try {
      const read=async path=>{
        const res=await fetchPreview('wardrobe/'+path,signal);
        if(!res.ok) throw Error('暂时无法读取资源。');
        return res.json();
      };
      const [index,assets]=await Promise.all([data||(profiles?profiles.index():read('index.json')),extension||(profiles?profiles.effects():read('effects/index.json'))]);
      if(signal.aborted) return;
      if(!index?.characters?.length||!index?.items||!index?.offers?.length||assets.build!==index.build) throw Error('Missing wardrobe index');
      extension=assets;
      if(!data) init(index);
      view=createFittingView(one('.wr-model'),signal,fail,state);
      side.inert=false;tools.hidden=false;
      one('[data-view="closeup"]').setAttribute('aria-pressed','false');
      if(opening&&sharedCode!==null) {
        opening=false;
        try {await apply(inspect(sharedCode));if(!signal.aborted){track('shop_receive');notify('已打开分享的搭配，可以继续试穿。')}return}
        catch(e) {if(signal.aborted) return;notify(e.message+' 已展示原商品。')}
      }
      opening=false;
      await refresh();
    }catch(e){if(!signal.aborted){console.warn('试衣间',e);fail(e.message)}}
  }
  function gear() {
    return Object.fromEntries([...fields].filter(([,f])=>f.value).map(([s,f])=>[s,Number(f.value)]));
  }
  function snapshot() {
    if(node.dataset.state!=='ready') throw Error('请等待角色加载完成。');
    const outfit=gear();
    checkFit(character,outfit);
    return {...state,body:character.id,gear:outfit,style:custom?.choices||{}};
  }
  function checkFit(c,outfit) {
    const reason=blocked(c,outfit);
    if(reason) throw Error(blockedText(bodyName(c),reason)+'。请更换体型或调整搭配。');
  }
  function checkGame(outfit) {
    checkFit(character,outfit);
    if(hiddenSingle(character,outfit)) throw Error('机械四肢无法单独展示手套或鞋靴，请先切换种族。');
  }
  const permitted=(slot,id)=>!!data.items[id]&&!data.items[id].base&&allowedSlot(data.items[id],slot);
  function inspect(code) {
    const look=unpackLook(code,data.characters,permitted);
    if(twoHanded(data.items[look.gear.主手])&&look.gear.副手) throw Error('双手外观不能同时使用副手。');
    checkFit(data.characters.find(c=>c.id===look.body),look.gear);
    return look;
  }
  async function customize(c,choices) {
    if(!defs.has(c.id)) defs.set(c.id,readCustom(c,attempt.signal));
    const d=await defs.get(c.id);
    return d?resolveCustom(d,choices):null;
  }
  async function apply(look) {
    const c=look.body?data.characters.find(x=>x.id===look.body):character;
    if(look.body) checkFit(c,look.gear);
    else checkGame(look.gear);
    const n=++seq;
    if(look.body) {
      node.dataset.state='loading';
      side.inert=true;busy.hidden=false;
      try {
        const next=await customize(c,look.style);
        if(n!==seq) throw Error('已切换角色。');
        if(Object.entries(look.style).some(([k,v])=>next?.choices[k]!==v)) throw Error('这份搭配包含当前版本不支持的外貌。');
      } catch(e) {
        if(n===seq){node.dataset.state='ready';busy.hidden=true}
        throw e;
      } finally {if(n===seq)side.inert=false}
      character=c;
      styles.set(c.id,look.style);
      for(const k of ['action','time','light','play','fx','stow']) state[k]=look[k];
      if(reduced)state.play=false;
    }
    for(const [s,f] of fields) f.value=look.gear[s]||'';
    preset.value='';
    race.value=character.raceId;
    switchPane(0,false);
    if(!await refresh()) throw Error('未能应用搭配，请重试。');
  }
  function switchPane(i,redraw=true) {
    const was=pane;
    pane=i;notify();
    state.editing=i===1;
    node.classList.toggle('wr-editing',state.editing);
    if(i===3) one('.wr-output').hidden=true;
    all('[data-pane]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.pane===i)));
    all('.wr-panel>section').forEach((s,j)=>s.hidden=j!==i);
    panel.scrollTop=0;
    if(was!==i&&(was===1||i===1)) {
      const close=one('[data-view=closeup]');
      if((i===1)!==(close.getAttribute('aria-pressed')==='true')) close.click();
      if(redraw) refresh();
    }
  }
  function init(index) {
    setHandSources(extension.hands,index.items);
    for(const item of extension.hands){
      index.items[item.id]={...item,slot:handFits('主手',item.inv)?'主手':'副手'};
      index.offers.push({id:item.id,items:[item.id],name:item.name});
    }
    offer=index.offers.find(o=>o.id===itemId)||(index.items[itemId]?{id:itemId,items:[itemId]}:null);
    if(!offer) throw Error('No fitting');
    blocked=fittingRules(index);
    const outfit=offerGear(index,offer);
    if(!index.characters.some(c=>!blocked(c,outfit)&&!hiddenSingle(c,outfit))) throw Error(unavailable);
    data=index;
    character=data.characters.find(c=>c.id===previousCharacter)||data.characters[0];
    if(!profiles)for(const c of data.characters) for(const [id,part] of Object.entries(c.equipment)) part.slot=data.items[id].slot;
    const races=new Map(data.characters.map(c=>[c.raceId,c.name]));
    for(const [id,name] of races) race.add(option(id,name));
    race.value=character.raceId;
    race.onchange=()=>switchCharacter(+race.value);
    all('[data-sex]').forEach(b=>b.onclick=()=>switchCharacter(character.raceId,+b.dataset.sex));
    all('[data-pane]').forEach(b=>b.onclick=()=>switchPane(+b.dataset.pane));
    preset.add(option('','自选搭配'));
    for(const o of data.offers.filter(o=>o.items.length>1)) preset.add(option(o.id,o.name));
    const itemIds=new Set(data.offers.flatMap(o=>o.items));
    for(const slot of slots) {
      if(![...itemIds].some(id=>permitted(slot,id))) continue;
      const label=document.createElement('label'), name=document.createElement('span'), select=document.createElement('select');
      name.textContent=slot;
      select.dataset.slot=slot;
      select.add(option('',slot==='胸部'?'基础上衣':slot==='腿部'?'基础裤装':'不穿戴'));
      const groups=new Map();
      for(const id of itemIds) {
        const item=data.items[id];
        if(!permitted(slot,id)) continue;
        if(!item.archive) {select.add(option(id,item.name));continue}
        if(!groups.has(item.type)) {
          const group=document.createElement('optgroup');
          group.label='往期 · '+item.type;
          groups.set(item.type,group);
          select.append(group);
        }
        groups.get(item.type).append(option(id,item.name));
      }
      select.onchange=()=>{
        const outfit=gear();
        if(blocked(character,outfit)||(select.value&&hiddenSingle(character,outfit))) {
          select.value=select.dataset.worn||'';
          notify(bodyName(character)+'暂不支持该外观，请先切换体型。');
          return;
        }
        preset.value='';notify();
        if(slot==='主手'&&twoHanded(data.items[select.value])&&fields.get('副手').value) {
          fields.get('副手').value='';notify('选择了双手外观，已卸下副手。');
        }
        refresh();
      };
      fields.set(slot,select);
      label.append(name,select);
      one('.wr-slots').append(label);
    }
    preset.onchange=()=>{if(preset.value) wear(data.offers.find(o=>o.id===Number(preset.value)));else fields.get('头部').focus()};
    one('[data-restore-look]').onclick=()=>wear(offer);
    one('[data-clear-look]').onclick=()=>wear({items:[]});
    one('[data-defaults]').onclick=()=>{styles.delete(character.id);refresh()};
    nohat.onchange=()=>refresh();
    nohat.checked=true;
    stow.onchange=()=>{state.stow=stow.checked;refresh()};
    tools.onclick=e=>{
      const op=e.target.dataset.view;
      if(!op||!view) return;
      const close=one('[data-view="closeup"]');
      if(op==='closeup') close.setAttribute('aria-pressed',String(close.getAttribute('aria-pressed')!=='true'));
      if(op==='reset') close.setAttribute('aria-pressed','false');
      view.view(op);
    };
    all('[data-light]').forEach(b=>b.onclick=()=>{state.light=b.dataset.light;controls();view.light()});
    all('[data-fx]').forEach(b=>b.onchange=()=>{state.fx=b.checked;controls();view.update()});
    one('[data-photo]').onclick=()=>view.snapshot();
    action.onchange=()=>pose(action.value);
    play.onclick=one('[data-freeze]').onclick=()=>{state.play=!state.play;controls();view.update()};
    one('[data-again]').onclick=()=>pose(state.action);
    scrub.oninput=()=>{state.time=+scrub.value;state.play=false;controls();view.update()};
    setupLooks(all('.wr-panel>section')[3],{
      snapshot,apply,inspect,notify,track,
      checkGame,
      title:look=>(look.body?data.characters.find(c=>c.id===look.body)?.name+' · ':'')+
        (Object.values(look.gear).map(id=>data.items[id].name).join('、')||'基础衣物')
    });
    wear(offer,false);
  }
  function switchCharacter(id,sex) {
    const outfit=gear();
    const valid=data.characters.filter(c=>c.raceId===id&&!blocked(c,outfit)&&!hiddenSingle(c,outfit));
    const next=valid.find(c=>c.sex===(sex??character.sex))||(sex===undefined&&valid[0]);
    if(!next||next===character) {race.value=character.raceId;return}
    ++seq;notify();
    character=next;manualBody=next.id;
    refresh();
  }
  function wear(o,redraw=true) {
    const outfit=offerGear(data,o);
    if(redraw) notify();
    if(blocked(character,outfit)||hiddenSingle(character,outfit)) {
      const valid=data.characters.filter(c=>!blocked(c,outfit)&&!hiddenSingle(c,outfit));
      if(!valid.length) {preset.value='';notify(unavailable);return}
      const old=character;
      character=valid.find(c=>c.raceId===old.raceId)||valid.find(c=>c.sex===old.sex)||valid[0];
      manualBody=null;
      if(redraw||previousCharacter) notify(bodyName(old)+'暂不可用，已切换到'+bodyName(character)+'。');
    }
    preset.value=o.items.length>1?o.id:'';
    for(const [slot,select] of fields) select.value=outfit[slot]||'';
    state.stow=false;
    if(redraw) refresh();
  }
  function bodyControls(body,outfit) {
    const reasons=new Map();
    for(const c of data.characters) {
      const reason=blocked(c,outfit)||(hiddenSingle(c,outfit)&&c!==body?Object.keys(outfit)[0]:'');
      if(reason) reasons.set(c,reason);
    }
    race.value=body.raceId;
    for(const option of race.options) {
      const group=data.characters.filter(c=>c.raceId===+option.value);
      const available=group.filter(c=>!reasons.has(c));
      option.disabled=!available.length;
      const suffix=option.disabled?' · 暂不可试穿':available.length===1&&!option.selected?' · 仅体型 '+(available[0].sex+1):'';
      option.text=group[0].name+suffix;
      option.title=group.filter(c=>reasons.has(c)).map(c=>blockedText(bodyName(c),reasons.get(c))).join('，');
    }
    let message='';
    for(const b of all('[data-sex]')) {
      const c=data.characters.find(c=>c.raceId===body.raceId&&c.sex===+b.dataset.sex);
      b.setAttribute('aria-pressed',String(c===body));
      b.disabled=!c||reasons.has(c);
      b.title=b.disabled?blockedText('体型 '+(+b.dataset.sex+1)+' ',reasons.get(c)||'整套')+'。':'';
      if(b.disabled) message=b.title;
    }
    if(hiddenSingle(body,outfit)) message='机械四肢保留原貌。请切换种族查看这件外观。';
    if(!message&&reasons.size) {
      const [first]=reasons.keys();
      const same=new Set(reasons.values()).size===1;
      const races=new Set([...reasons.keys()].map(c=>c.raceId));
      if(same&&races.size===1) message=blockedText(reasons.size===1?bodyName(first):first.name,reasons.get(first))+'。';
      else if(same&&races.size*2===reasons.size) message=blockedText(races.size+' 个种族',reasons.get(first))+'，已标灰。';
      else message='当前搭配有 '+reasons.size+' 种体型暂不可试穿，已标灰。';
    }
    const note=one('#wr-fit-note');
    if(note.textContent!==message) note.textContent=message;
  }
  function controls() {
    const anim=operations.find(x=>x.id===state.action);
    action.value=state.action;
    one('.wr-play').hidden=!operations.length;
    play.textContent=state.play?'暂停':'播放';
    one('[data-freeze]').textContent=state.play?'暂停动作':'继续播放';
    scrub.max=String(Math.max(.001,(anim?.duration||1)-.001));
    scrub.value=state.time;
    for(const b of all('[data-action]')) b.setAttribute('aria-pressed',String(b.dataset.action===state.action));
    for(const b of all('[data-light]')) b.setAttribute('aria-pressed',String(b.dataset.light===state.light));
    for(const b of all('[data-fx]')) b.checked=state.fx;
    stow.checked=state.stow;
  }
  function pose(id) {
    state.action=id; state.time=0;state.play=true;controls();view.reframe();view.update();
  }
  function animation({actions,fx,fxError}) {
    const area=one('.wr-actions');
    if(actions.map(a=>a.id).join()!==operations.map(a=>a.id).join()) {
      area.replaceChildren();action.replaceChildren();
      for(const a of actions) {
        action.add(option(a.id,a.name));
        const b=document.createElement('button');b.textContent=a.name;b.dataset.action=a.id;
        b.onclick=()=>pose(a.id);area.append(b);
      }
    }
    operations=actions;
    for(const el of [scrub,one('[data-again]'),one('[data-freeze]')]) el.disabled=!actions.length;
    if(!actions.length) notify('动作数据暂不可用，当前显示静态外观。');
    for(const el of all('[data-fx]')) el.disabled=!fx;
    one('.wr-fx-note').textContent=fxError?'装备光效暂时无法加载。':fx?'预览流光和透明层，部分微光为模拟效果。':'当前搭配没有可预览的动态光效。';
    controls();
  }
  function appearance() {
    const box=one('.wr-options');
    const focus=box.contains(document.activeElement)?document.activeElement:null;
    const id=focus?.closest('[data-field]')?.dataset.field;
    const key=focus?.hasAttribute('data-posture')?'[aria-pressed="true"]':
      focus?.tagName==='SELECT'?'select':focus?.dataset.dir==='1'?'button:last-child':'button:first-child';
    box.replaceChildren();
    one('[data-defaults]').disabled=!custom;
    if(!custom?.options.length) {box.textContent='这个体型暂时只能展示默认外貌。';return}
    for(const o of custom.options) {
      if(o.name==='站姿') {
        const field=document.createElement('div'), label=document.createElement('span'), row=document.createElement('div');
        field.dataset.field=o.id;
        label.textContent=o.name;row.className='wr-posture';
        row.setAttribute('role','group');row.setAttribute('aria-label',o.name);
        for(const choice of o.choices) {
          const b=document.createElement('button');
          b.textContent=choice.name;
          b.dataset.posture=choice.id;
          b.setAttribute('aria-pressed',String(choice.id===o.value));
          b.onclick=()=>{
            one('[data-view=closeup]').setAttribute('aria-pressed','false');
            view.view('posture');
            styles.set(character.id,{...custom.choices,[o.id]:choice.id});
            refresh();
          };
          row.append(b);
        }
        field.append(label,row);box.prepend(field);
        continue;
      }
      const field=document.createElement('div'), label=document.createElement('label'), select=document.createElement('select');
      field.dataset.field=o.id;select.id='wr-choice-'+o.id;label.htmlFor=select.id;label.textContent=o.name;
      const row=document.createElement('div');
      for(const c of o.choices) select.add(option(c.id,c.name));
      select.value=o.value;
      select.onchange=()=>{
        styles.set(character.id,{...custom.choices,[o.id]:+select.value});
        refresh();
      };
      function move(dir) {
        const b=document.createElement('button');
        b.setAttribute('aria-label',(dir>0?'下一种':'上一种')+o.name);
        b.dataset.dir=dir;b.textContent=dir>0?'›':'‹';
        b.onclick=()=>{select.selectedIndex=(select.selectedIndex+dir+select.length)%select.length;select.onchange()};
        return b;
      }
      row.append(move(-1),select,move(1));field.append(label,row);box.append(field);
      const colors=o.choices.filter(c=>c.color&&/^#[0-9a-f]{6}$/i.test(c.color));
      if(colors.length>1) {
        const swatches=document.createElement('div');
        swatches.className='wr-swatches';
        for(const c of colors) {
          const b=document.createElement('button');
          b.style.setProperty('--tone',c.color);
          b.title=o.name+' '+c.name;b.setAttribute('aria-label',b.title);
          b.setAttribute('aria-pressed',String(c.id===o.value));
          b.onclick=()=>{select.value=c.id;select.onchange()};
          swatches.append(b);
        }
        box.append(swatches);
      }
    }
    if(id) box.querySelector('[data-field="'+id+'"] '+key)?.focus({preventScroll:true});
  }
  async function refresh() {
    const current=++revision, body=character;
    const choice=[],hands=[];
    const selectedGear=gear();
    if(blocked(body,selectedGear)) {fail(unavailable);return}
    bodyControls(body,selectedGear);
    one('[data-clear-look]').disabled=!Object.keys(selectedGear).length;
    fields.get('副手').disabled=twoHanded(data.items[selectedGear.主手]);
    for(const [slot,select] of fields) {
      const id=Number(select.value);
      select.dataset.worn=select.value;
      select.classList.toggle('wr-equipped',!!id);
      if(pane===1&&nohat.checked&&(isHand(slot)||slot==='头部')) continue;
      if(isHand(slot)) {
        if(!id) continue;
        hands.push({id,slot,point:handPoint(data.items[id],slot,state.stow)});
        continue;
      }
      if(id&&body.equipment[id]) choice.push(id);
      else {
        if(slot==='胸部'&&!body.equipment[selectedGear.衬衣]) choice.push(data.defaults.shirt);
        if(slot==='腿部') choice.push(data.defaults.pants);
      }
    }
    stow.disabled=hands.length===0;
    const notes=[];
    one('.wr-rule').textContent=body.hiddenSlots?.length?
      '机械四肢保留原貌，手套和鞋靴只保留选择，裤装仅显示腰胯及外层装饰。':'';
    const presetSlots=data.offers.find(o=>o.id===+preset.value)?.items.map(id=>data.items[id].slot)||[];
    const alternatives=[...new Set(presetSlots.filter((s,i)=>presetSlots.indexOf(s)!==i))];
    if(alternatives.length) notes.push('这套外观有多种款式，可在'+alternatives.join('、')+'切换。');
    if(fields.get('副手').disabled) notes.push('双手外观会占用副手。');
    one('.wr-note').textContent=notes.join('');
    busy.hidden=false;node.dataset.state='loading';
    all('.wr-panel>section')[3].inert=true;
    one('[data-photo]').disabled=true;
    try {
      const requested=styles.get(body.id);
      const [next,model]=await Promise.all([customize(body,requested),profiles?profiles.body(body.id):body]);
      if(current!==revision)return;
      if(!next&&requested)throw Error('外貌资源暂不可用');
      if(custom?.mesh!==next?.mesh||selected!==requested||!custom) {
        custom=next;selected=requested;appearance();
      }
      const details=await view.dress(model,choice.sort((a,b)=>data.items[a].layer-data.items[b].layer),next,hands,extension.refs);
      if(current!==revision)return;
      animation(details);previousCharacter=body.id;
      if(!tried&&selectedGear.背部&&Object.keys(selectedGear).length===1) view.view('back');
      busy.hidden=true;node.dataset.state='ready';
      all('.wr-panel>section')[3].inert=false;
      one('[data-photo]').disabled=false;
      if(!tried) {tried=true;track('shop_try')}
      if(manualBody===body.id&&renderedBody&&renderedBody!==body.id) track('shop_body');
      renderedBody=body.id;manualBody=null;
      return true;
    } catch(e) { if(current===revision) {console.warn('试穿失败',e);fail()} }
  }
  start();
}
