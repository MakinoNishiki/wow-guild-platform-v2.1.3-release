// REQ-200 public reference contract. No article text or search strings in analytics.
(() => {
  'use strict';
  const track = action => {try{window.WBTrack?.event('terms_'+action)}catch{}};
  function node(tag,text,cls) {
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  async function request(path,options) {
    try{
      const response=await fetch('/api/terms/'+path,{credentials:'omit',...options});
      if(!response.ok)throw Error('词条服务暂不可用');
      return await response.json();
    }catch(error){
      if(error.name!=='AbortError')track('error');
      throw error;
    }
  }
  async function search(query,context={},options={}) {
    const p=new URLSearchParams({q:query});
    for(const key of ['edition','branch','version','type','classId','specId','seasonId','difficultyId']){
      if(typeof context[key]==='string'&&context[key])p.set(key,context[key]);
    }
    const result=await request('search?'+p,{signal:options.signal});
    track('search');
    return result;
  }
  async function resolve(refs,{signal}={}) {
    const items=[];
    for(let i=0;i<refs.length;i+=50){
      const part=await request('resolve',{method:'POST',headers:{'Content-Type':'application/json'},
        signal,body:JSON.stringify({refs:refs.slice(i,i+50)})});
      items.push(...part.items);
    }
    if(refs.length)track('resolve');
    return {items};
  }
  function route(href,source=false) {
    const allowed=source ? /^\/blue-news\/post\/[a-f0-9]{32}\/#wb-effect-[a-z0-9.-]+$/ :
      /^\/library\/terms\/[a-z_]+\/[A-Za-z0-9_.-]+\/(?:\?revision=[a-z0-9_.-]+)?$/;
    return typeof href==='string'&&allowed.test(href);
  }

  let active;
  window.addEventListener('pagehide',()=>active?.());
  function mount(anchor,result,{surface}={}) {
    if(result?.status!=='ok'||!route(result.entry?.href)||anchor.closest('a,button,code,pre,.wt-mark'))return ()=>{};
    const {entry,change}=result;
    const attrs=['data-wb-skip','aria-haspopup','aria-expanded','aria-label','role','tabindex'];
    const before=attrs.map(k=>anchor.getAttribute(k));
    const hadClass=anchor.hasAttribute('class');
    const events=new AbortController();
    const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal});
    anchor.classList.add('wt-mark');
    anchor.classList.toggle('wt-updated',!!change);
    anchor.setAttribute('data-wb-skip','');
    anchor.setAttribute('aria-label',anchor.textContent+(change?'，查看后续调整':'，查看词条'));
    anchor.setAttribute('role','button');
    anchor.setAttribute('aria-haspopup','dialog');
    anchor.setAttribute('aria-expanded','false');
    anchor.tabIndex=0;
    let tip,watch,timer,restoring=false;
    function close(refocus=false){
      clearTimeout(timer);
      if(!tip)return;
      watch.abort();tip.remove();tip=null;active=null;
      anchor.setAttribute('aria-expanded','false');
      if(refocus){
        restoring=true;
        anchor.focus({preventScroll:true});
        restoring=false;
      }
    }
    function leave(){
      clearTimeout(timer);
      timer=setTimeout(()=>{
        if(tip&&!tip.matches(':hover')&&!anchor.matches(':hover')&&!tip.contains(document.activeElement)&&!anchor.matches(':focus'))close();
      },180);
    }
    function position(){
      if(!tip)return;
      if(!anchor.isConnected){close();return}
      if(window.innerWidth<=580){tip.style.removeProperty('left');tip.style.removeProperty('top');return}
      const rect=anchor.getBoundingClientRect();
      const left=Math.max(12,Math.min(rect.left,innerWidth-tip.offsetWidth-16));
      const top=rect.bottom+tip.offsetHeight+18<=innerHeight ? rect.bottom+8 : rect.top-tip.offsetHeight-8;
      tip.style.left=left+'px';
      tip.style.top=Math.max(10,top)+'px';
    }
    function open(){
      clearTimeout(timer);
      if(tip||restoring)return;
      active?.();
      active=close;
      tip=node('div',null,'wt-tip');
      tip.setAttribute('role','dialog');
      tip.setAttribute('aria-label',entry.name);
      tip.setAttribute('data-wb-skip','');
      const x=node('button','×');
      x.type='button';x.setAttribute('aria-label','关闭词条');
      x.onclick=()=>close(true);
      tip.append(x,node('strong',entry.name),node('small',entry.scope),node('p',entry.summary));
      if(change){
        const delta=node('section',null,'wt-notice');
        delta.append(node('small',change.date+' · 后续调整'),node('strong',change.delta),node('p',change.note));
        tip.append(delta);
      }
      const links=node('div',null,'wt-links');
      const detail=node('a','查看词条 →');detail.href=entry.href;
      links.append(detail);
      if(change&&route(change.href,true)){
        const post=node('a','调整蓝帖 ↗');
        post.href=change.href;
        post.onclick=()=>track('source');
        links.append(post);
      }
      tip.append(links);document.body.append(tip);
      anchor.setAttribute('aria-expanded','true');
      watch=new AbortController();
      const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:watch.signal});
      listen(window,'resize',position);
      listen(window,'scroll',position);
      listen(tip,'pointerenter',()=>clearTimeout(timer));
      listen(tip,'pointerleave',leave);
      listen(tip,'focusout',leave);
      listen(document,'pointerdown',event=>{
        if(!tip.contains(event.target)&&!anchor.contains(event.target))close();
      });
      listen(document,'keydown',event=>{
        if(event.key==='Escape'){
          event.preventDefault();
          close(tip.contains(document.activeElement));
        }
      });
      position();
      track('card');
      if(change)track('change');
    }
    on(anchor,'pointerenter',e=>{if(e.pointerType==='mouse')open()});
    on(anchor,'pointerleave',leave);
    on(anchor,'focus',open);
    on(anchor,'blur',leave);
    on(anchor,'click',open);
    on(anchor,'keydown',e=>{
      if(['Enter',' '].includes(e.key)||(tip&&e.key==='Tab'&&!e.shiftKey)){
        e.preventDefault();open();tip.querySelector('a').focus();
      }
    });
    return ()=>{
      close();events.abort();
      anchor.classList.remove('wt-mark','wt-updated');
      if(!hadClass&&!anchor.className)anchor.removeAttribute('class');
      attrs.forEach((k,i)=>before[i]===null?anchor.removeAttribute(k):anchor.setAttribute(k,before[i]));
    };
  }
  window.WBTerms={search,resolve,mount};

  async function article(slug) {
    // Exact, reviewed sentences on these two localized posts only. Ignore replies, linked text and the original.
    const {items}=await request('notes/'+slug);
    const lines=[...document.querySelectorAll('.bn-text li')].filter(el=>!el.closest('details,[lang=en],pre,code,a')&&el.childNodes.length===1&&el.firstChild.nodeType===3);
    let count=0;
    for(const {line,word,anchor,result} of items){
      const matches=lines.filter(el=>el.textContent.trim()===line);
      if(matches.length!==1)continue;
      const li=matches[0],text=li.textContent,index=text.indexOf(word);
      if(index<0)continue;
      const mark=node('span',word);
      li.id=anchor;
      li.classList.add('wt-line');
      li.replaceChildren(text.slice(0,index),mark,text.slice(index+word.length));
      mount(mark,result,{surface:'blue_news'});
      count++;
      if(location.hash==='#'+anchor)li.scrollIntoView({block:'center'});
    }
    if(count)track('resolve');
  }
  const slug=document.body.dataset.slug;
  if(['aee9d4d68852ea8535893fa415bdc278','5aec14f19f4dcaf749a7d1260f311f4c'].includes(slug)&&document.querySelector('.bn-text')){
    article(slug).catch(()=>{}); // Original article stays readable offline.
  }
  if(!document.body.classList.contains('wb-terms'))return;
  if(document.querySelector('[data-wt-detail]'))track('detail');
  if(document.querySelector('[data-wt-change]'))track('change');
  document.querySelectorAll('[data-wt-source]').forEach(a=>a.addEventListener('click',()=>track('source')));
  const guides=document.querySelector('[data-wt-guides]');
  if(guides){
    let reading;
    const articlePath=/^\/guides\/#post\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/ref\/[a-zA-Z0-9_-]{1,64}\/[1-9]\d{0,9}$/;
    async function refresh(){
      reading?.abort();
      reading=new AbortController();
      const {signal}=reading;
      try{
        const {items}=await request('guides/'+guides.dataset.wtGuides,{signal,cache:'no-store'});
        if(signal.aborted)return;
        const list=node('ul');
        for(const {title,href,change} of items){
          if(!articlePath.test(href))continue;
          const item=node('li'),link=node('a',title);
          link.href=href;
          link.onclick=()=>track('guide');
          item.append(link);
          if(change){
            const note=node('small','引用调整前的数值 · '+change.delta);
            if(route(change.href,true)){
              const source=node('a','查看调整蓝帖');
              source.href=change.href;
              source.onclick=()=>track('source');
              note.append('　',source);
            }
            item.append(note);
          }
          list.append(item);
        }
        guides.replaceChildren(list.children.length?list:node('small','暂时没有公开攻略引用这条资料。'));
      }catch{
        if(signal.aborted)return;
        const retry=node('button','重新查找');
        retry.onclick=refresh;
        guides.replaceChildren(node('small','暂时无法读取攻略。'),retry);
      }
    }
    // A withdrawn or superseded post must not persist on a restored detail page.
    window.addEventListener('pagehide',()=>{reading?.abort();guides.replaceChildren()});
    window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
    refresh();
  }
  const input=document.getElementById('wt-query');
  if(!input)return;
  const box=document.getElementById('wt-results');
  const initial=[...box.children];
  let pending,timeout;
  function update(){
    clearTimeout(timeout);
    pending?.abort();
    const value=input.value.trim();
    if(!value){box.replaceChildren(...initial);return}
    const controller=pending=new AbortController();
    timeout=setTimeout(async()=>{
      try{
        const {items}=await search(value,{},controller);
        if(controller.signal.aborted)return;
        const list=document.createDocumentFragment();
        for(const [type,label] of [['spell','职业技能'],['set_effect','套装效果']]){
          const group=items.filter(t=>t.ref.type===type&&route(t.href));
          if(!group.length)continue;
          const segment=node('section');segment.append(node('h2',label));
          for(const row of group){
            const link=node('a',null,'wt-row');link.href=row.href;
            const text=node('span');text.append(node('b',row.name),node('small',row.scope));
            link.append(text,node('span','→'));segment.append(link);
          }
          list.append(segment);
        }
        box.replaceChildren(list.childNodes.length?list:node('p','没有匹配的词条，试试其他名称或编号。'));
      }catch{
        if(controller.signal.aborted)return;
        const retry=node('button','重新查询');retry.onclick=update;
        box.replaceChildren(node('p','词条暂时无法读取。'),retry);
      }
    },200);
  }
  input.addEventListener('input',e=>{if(!e.isComposing)update()});
  input.addEventListener('compositionend',update);
  if(input.value)update();
})();
