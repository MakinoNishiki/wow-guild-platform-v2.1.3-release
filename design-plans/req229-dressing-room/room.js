import {slots,unpackLook,setupLooks} from './looks.js';
import {handFits,twoHanded,setHandSources} from './game.js';
import {readCustom,resolveCustom} from './custom.js';
import {createFittingView} from './viewer.js?v=20261215.4';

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

export function openRoom(itemId,title,sourceName,sharedCode=null,track=()=>{}) {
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
          <label><span>种族</span><select id="wr-race"></select></label>
          <div><span>体型</span><div class="wr-types" role="group" aria-label="体型">
            <button data-sex="0">体型 1</button><button data-sex="1">体型 2</button>
          </div></div>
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
  document.body.append(node);
  node.showModal();
  function stop() {revision++;seq++;attempt?.abort();view=null}
  node.addEventListener('close',()=>{stop();node.remove()},{once:true});
  one('[data-exit]').onclick=()=>node.close();
  node.addEventListener('click',e=>{if(e.target===node) node.close()});
  one('[data-retry-view]').onclick=start;
  function notify(message='') { notice.textContent=message }
  function fail() {
    stop();defs.clear();
    node.dataset.state='error';
    side.inert=true;busy.hidden=true;tools.hidden=true;one('.wr-play').hidden=true;
    one('.wr-error p').textContent='暂时无法显示角色，请重试或返回商品详情。';
    error.hidden=false;
  }
  async function start() {
    stop();
    attempt=new AbortController();
    const {signal}=attempt;
    error.hidden=true;busy.hidden=false;side.inert=true;
    try {
      const read=async path=>{
        const res=await fetch('wardrobe/'+path,{signal});
        if(!res.ok) throw Error('暂时无法读取资源。');
        return res.json();
      };
      const [index,assets]=await Promise.all([data||read('index.json'),extension||read('effects/index.json')]);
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
    }catch(e){if(!signal.aborted){console.warn('试衣间',e);fail()}}
  }
  function gear() {
    return Object.fromEntries([...fields].filter(([,f])=>f.value).map(([s,f])=>[s,Number(f.value)]));
  }
  function snapshot() {
    return {...state,body:character.id,gear:gear(),style:custom?.choices||{}};
  }
  const permitted=(slot,id)=>!!data.items[id]&&!data.items[id].base&&allowedSlot(data.items[id],slot);
  function inspect(code) {
    const look=unpackLook(code,data.characters,permitted);
    if(twoHanded(data.items[look.gear.主手])&&look.gear.副手) throw Error('双手外观不能同时使用副手。');
    return look;
  }
  async function customize(c,choices) {
    if(!defs.has(c.id)) defs.set(c.id,readCustom(c,attempt.signal));
    const d=await defs.get(c.id);
    return d?resolveCustom(d,choices):null;
  }
  async function apply(look) {
    const n=++seq;
    if(look.body) {
      const c=data.characters.find(x=>x.id===look.body);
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
    setHandSources(extension.hands);
    for(const item of extension.hands){
      index.items[item.id]={...item,slot:handFits('主手',item.inv)?'主手':'副手'};
      index.offers.push({id:item.id,items:[item.id],name:item.name});
    }
    offer=index.offers.find(o=>o.id===itemId)||(index.items[itemId]?{id:itemId,items:[itemId]}:null);
    if(!offer) throw Error('No fitting');
    data=index;
    character=data.characters.find(c=>c.id===previousCharacter)||data.characters[0];
    for(const c of data.characters) for(const [id,part] of Object.entries(c.equipment)) part.slot=data.items[id].slot;
    const races=new Map(data.characters.map(c=>[c.raceId,c.name]));
    for(const [id,name] of races) race.add(option(id,name));
    race.value=character.raceId;
    race.onchange=()=>switchCharacter(+race.value,character.sex);
    all('[data-sex]').forEach(b=>b.onclick=()=>switchCharacter(character.raceId,+b.dataset.sex));
    all('[data-pane]').forEach(b=>b.onclick=()=>switchPane(+b.dataset.pane));
    preset.add(option('','自选搭配'));
    for(const o of data.offers.filter(o=>o.items.length>1)) preset.add(option(o.id,o.name));
    const itemIds=new Set(data.offers.flatMap(o=>o.items));
    for(const slot of slots) {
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
      title:look=>(look.body?data.characters.find(c=>c.id===look.body)?.name+' · ':'')+
        (Object.values(look.gear).map(id=>data.items[id].name).join('、')||'基础衣物')
    });
    wear(offer,false);
  }
  function switchCharacter(id,sex) {
    ++seq;notify();
    character=data.characters.find(c=>c.raceId===id&&c.sex===sex)||data.characters.find(c=>c.raceId===id);
    refresh();
  }
  function wear(o,redraw=true) {
    preset.value=o.items.length>1?o.id:'';
    for(const [slot,select] of fields) select.value=o.items.find(id=>data.items[id].slot===slot)||'';
    state.stow=false;
    if(redraw) {notify();refresh()}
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
    const choice=[], missing=[], hands=[];
    for(const b of all('[data-sex]')) {
      b.setAttribute('aria-pressed',String(body.sex===+b.dataset.sex));
      b.disabled=!data.characters.some(c=>c.raceId===body.raceId&&c.sex===+b.dataset.sex);
    }
    const selectedGear=gear();
    one('[data-clear-look]').disabled=!Object.keys(selectedGear).length;
    fields.get('副手').disabled=twoHanded(data.items[selectedGear.主手]);
    for(const [slot,select] of fields) {
      const id=Number(select.value);
      select.classList.toggle('wr-equipped',!!id);
      if(pane===1&&nohat.checked&&(isHand(slot)||slot==='头部')) continue;
      if(isHand(slot)) {
        if(!id) continue;
        hands.push({id,slot,point:handPoint(data.items[id],slot,state.stow)});
        continue;
      }
      if(id&&body.equipment[id]) choice.push(id);
      else {
        if(id&&!body.hiddenSlots?.includes(slot)) missing.push(data.items[id].name);
        if(slot==='胸部') choice.push(data.defaults.shirt);
        if(slot==='腿部') choice.push(data.defaults.pants);
      }
    }
    stow.disabled=hands.length===0;
    const notes=[];
    one('.wr-rule').textContent=body.hiddenSlots?.length?
      '机械四肢保留原貌，手套和鞋靴只保留选择，裤装仅显示腰胯及外层装饰。':'';
    if(missing.length) notes.push(missing.join('、')+'暂未适配此体型，已保留选择。');
    if(data.offers.find(o=>o.id===+preset.value)?.items.length>8) notes.push('套装含两款肩饰，可在肩部切换。');
    if(fields.get('副手').disabled) notes.push('双手外观会占用副手。');
    one('.wr-note').textContent=notes.join('');
    busy.hidden=false;node.dataset.state='loading';
    all('.wr-panel>section')[3].inert=true;
    one('[data-photo]').disabled=true;
    try {
      const requested=styles.get(body.id);
      const next=await customize(body,requested);
      if(current!==revision)return;
      if(!next&&requested)throw Error('外貌资源暂不可用');
      if(custom?.mesh!==next?.mesh||selected!==requested||!custom) {
        custom=next;selected=requested;appearance();
      }
      const details=await view.dress(body,choice.sort((a,b)=>data.items[a].layer-data.items[b].layer),next,hands,extension.refs);
      if(current!==revision)return;
      animation(details);previousCharacter=body.id;
      busy.hidden=true;node.dataset.state='ready';
      all('.wr-panel>section')[3].inert=false;
      one('[data-photo]').disabled=false;
      if(!tried) {tried=true;track('shop_try')}
      return true;
    } catch(e) { if(current===revision) {console.warn('试穿失败',e);fail()} }
  }
  start();
}
