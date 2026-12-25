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
    for(const key of ['edition','branch','version','type','classId','specId','seasonId','difficultyId','offset']){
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
    const inline=surface==='skill'&&anchor.matches('a[data-wt-ref]');
    if(result?.status!=='ok'||!route(result.entry?.href)||(!inline&&anchor.closest('a,button,code,pre,.wt-mark')))return ()=>{};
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
    if(!inline)anchor.setAttribute('role','button');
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
      const heading=node('div',null,'wt-tip-heading');
      if(Number.isSafeInteger(entry.iconId)){
        const icon=node('img',null,'wt-skill-icon');
        icon.src='/api/terms/icons/'+entry.iconId+'.webp';icon.alt='';heading.append(icon);
      }
      const caption=node('div',null,'wt-tip-caption'),title=node('div',null,'wt-tip-title');
      const parts=entry.scope.split(' · '),kind=parts.at(-1),learn=entry.learn;
      title.append(node('strong',entry.name));
      if(learn?.rank)title.append(node('span',learn.rank,'wt-rank'));
      if(learn?.kind)title.append(node('span',learn.kind));
      else if(kind==='主动'||kind==='被动')title.append(node('span',parts.pop()));
      if(learn?.level)title.append(node('span',learn.level,'wt-learn'));
      const meta=node('small');
      const source=learn?.source?['国服正式服',...learn.source.split(' · ')]:parts;
      for(const text of source)meta.append(node('span',text));
      caption.append(title,meta);
      heading.append(caption,x);
      tip.append(heading);
      if(learn?.note)tip.append(node('small',learn.note,'wt-learning-note'));
      if(entry.costs?.length) {
        const summary=node('div',null,'wt-cost-summary');
        for(const {scope,amounts} of entry.costs) {
          const row=node('div');
          row.append(node('span',scope+' '));
          for(const {text,kind} of amounts) {
            const piece=node('span',text,kind?'wt-resource':'');
            if(kind)piece.dataset.power=kind;
            row.append(piece);
          }
          summary.append(row);
        }
        tip.append(summary);
      }
      if(entry.stats)tip.append(node('div',entry.stats,'wt-quick-stats'));
      const description=node('p');
      for(const part of entry.summary.split(/(〔[^〕]+〕)/u)){
        description.append(part.startsWith('〔')?node('span',part,'wt-formula'):part);
      }
      tip.append(description);
      if(entry.partial)tip.append(node('small','部分数值尚未核实'));
      if(entry.origin)tip.append(node('small','来源 · '+entry.origin,'wt-tip-origin'));
      if(entry.ref?.type==='set_effect'&&entry.ref.branch==='ptr'&&typeof entry.original==='string'){
        const match=/^https:\/\/us\.forums\.blizzard\.com\/en\/wow\/t\/[a-z0-9-]+\/(\d+)\/(\d+)$/.exec(entry.original);
        if(match&&entry.ref.revision==='us-'+match[1]+'-'+match[2]){
          const citation=node('small','来源 · 美服 PTR 蓝帖　','wt-tip-origin');
          const link=node('a','暴雪原文 ↗');
          link.href=entry.original;link.target='_blank';link.rel='noopener noreferrer';
          link.onclick=()=>track('source');
          citation.append(link);tip.append(citation);
        }
      }
      if(change){
        const delta=node('section',null,'wt-notice');
        delta.append(node('small',change.date+' · 后续调整'),node('strong',change.delta),node('p',change.note));
        tip.append(delta);
      }
      const links=node('div',null,'wt-links');
      const detail=node('a','查看词条 →');detail.href=entry.href;
      if(inline)detail.onclick=follow;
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
      if(inline)track('spell_peek');else track('card');
      if(change)track('change');
    }
    on(anchor,'pointerenter',e=>{if(e.pointerType==='mouse')open()});
    on(anchor,'pointerleave',leave);
    // A bottom sheet opened on touch focus may move the hit target before
    // click. Wait for click on a touch screen, then offer the detail link.
    let pointerFocus=false;
    if(inline){
      on(anchor,'pointerdown',e=>{pointerFocus=e.pointerType||true});
      on(anchor,'pointercancel',()=>{pointerFocus=false});
      on(anchor,'blur',()=>{pointerFocus=false});
    }
    on(anchor,'focus',()=>{if(!pointerFocus)open()});
    on(anchor,'blur',leave);
    function follow(){
      if(anchor.hasAttribute('data-wt-talent'))track('talent_link');else track('spell_link');
    }
    on(anchor,'click',inline?e=>{
      const touch=pointerFocus==='touch'||e.pointerType==='touch';
      pointerFocus=false;
      if(touch&&e.detail){
        e.preventDefault();open();return;
      }
      follow();
    }:open);
    on(anchor,'keydown',e=>{
      if(inline&&e.key==='Enter')return;
      if(['Enter',' '].includes(e.key)||(tip&&e.key==='Tab'&&!e.shiftKey)){
        e.preventDefault();open();tip.querySelector('.wt-links a').focus();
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
  // Count the user's open action even if native toggle events coalesce.
  // Initial open sections and closing a disclosure do not count.
  document.querySelectorAll('.wt-origin summary').forEach(el=>el.addEventListener('click',event=>{
    if(!event.defaultPrevented&&!el.parentElement.open)track('source');
  }));
  const peeks=document.querySelector('template[data-wt-peeks]');
  if(peeks){
    const cards=JSON.parse(peeks.content.textContent);
    for(const anchor of document.querySelectorAll('a[data-wt-ref]')){
      const entry=cards[anchor.dataset.wtRef];
      if(entry?.href===anchor.getAttribute('href'))mount(anchor,{status:'ok',entry},{surface:'skill'});
    }
  }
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
  if(!input){
    const back=document.querySelector('main > a[href="/library/terms/"]');
    if(back&&document.referrer){
      const ref=new URL(document.referrer);
      try{
        if(ref.origin===location.origin&&ref.pathname==='/library/terms/'&&sessionStorage.getItem('wb:terms:list')===ref.pathname+ref.search){
          back.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&history.length>1){e.preventDefault();history.back();}};
        }
      }catch{}
    }
    return;
  }
  const box=document.getElementById('wt-results');
  // Keep free text out of URLs and click statistics. Only this history entry
  // remembers the last search, so Back also restores the original result page.
  function directory(root,input,box){
    const tree=JSON.parse(root.dataset.picks);
    const get=id=>document.getElementById('wt-'+id);
    const kinds=get('kind'),count=get('count'),pager=root.querySelector('.wt-pager');
    const saved=history.state?.wbTerms;
    const params=new URLSearchParams(location.search);
    const init=k=>saved?.[k]??params.get(k)??'';
    let cls=init('classId'),spec=init('specId'),hero=init('heroId'),mode=init('mode'),kind=init('kind');
    let offset=Number(saved?.offset)||0, pending,timer;
    input.value=saved?.value||'';
    const jobs=[...root.querySelectorAll('.wt-jobs [data-class-id]')];
    const first=jobs[0]?.dataset.classId||'';
    // The first class fills the unfiltered directory. Only an explicit choice
    // narrows a subsequent search, including when going Back to this page.
    let automatic=saved?.automatic===true||!jobs.some(b=>b.dataset.classId===cls);
    if(automatic){
      cls=input.value.trim()?'':first;
      spec=hero=kind=mode='';
      if(!saved?.automatic)offset=0;
    }
    if(!['active','passive'].includes(mode))mode='';
    if(kind!=='apex'&&![...kinds.children].some(o=>o.dataset.kind===kind))kind='';
    function pick(group,rows,value,prop,label){
      const list=get(group);
      list.hidden=!rows.length;
      list.replaceChildren();
      if(!rows.length)return;
      list.append(node('b',label));
      for(const r of [{id:'',name:'全部'},...rows]){
        const btn=node('button');btn.type='button';btn.dataset[prop]=r.id;
        btn.setAttribute('aria-pressed',String(String(r.id)===value));
        if(r.id){
          const image=node('img');image.alt='';image.src='/api/terms/icons/'+(r.iconId||'hero-'+r.id)+'.webp';
          btn.append(image);
        }
        btn.append(r.name);list.append(btn);
      }
    }
    function filters(){
      const specs=tree.specs.filter(s=>String(s.classId)===cls);
      if(!specs.some(s=>String(s.id)===spec))spec='';
      const heroes=tree.heroes.filter(h=>String(h.classId)===cls&&(!spec||h.specIds.includes(Number(spec))));
      if(!heroes.some(h=>String(h.id)===hero))hero='';
      if(hero){kind='hero';}
      const active=root.querySelector('.wt-jobs [data-class-id="'+cls+'"]');
      input.placeholder=!automatic&&active?'在'+active.textContent+'中搜索名称或法术 ID':'跨职业搜索中文、英文或法术 ID';
      kinds.hidden=!cls;
      get('subtree').hidden=!cls||!['specTalent','apex'].includes(kind);
      root.querySelector('.wt-controls').hidden=!cls;
      root.querySelector('.wt-modes').hidden=kind==='set';
      kinds.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===(kind==='apex'?'specTalent':kind))));
      get('subtree').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.subtree===kind)));
      root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
      root.querySelectorAll('[data-class-id]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.classId===cls)));
      pick('specs',specs,spec,'specId','专精');
      pick('heroes',kind==='hero'?heroes:[],hero,'heroId','英雄分支');
      const selected=heroes.find(h=>String(h.id)===hero);
      const desc=root.querySelector('.wt-picked');
      desc.hidden=!selected;
      desc.replaceChildren();
      if(selected){
        const pic=node('img');pic.src='/api/terms/icons/hero-'+hero+'.webp';pic.alt='';
        const text=node('div');
        text.append(node('strong',selected.name+'　·　'+specs.filter(s=>selected.specIds.includes(s.id)).map(s=>s.name).join(' / ')),node('p',selected.summary));
        desc.append(pic,text);
      }
    }
    function row(t){
      const link=node('a',null,'wt-card wt-row');link.href=t.href;link.referrerPolicy='same-origin';
      const thumb=node('img');thumb.alt='';thumb.width=40;thumb.height=40;thumb.loading='lazy';
      if(t.iconId)thumb.src='/api/terms/icons/'+t.iconId+'.webp';
      const body=node('span'),title=node('strong',t.name);
      if(t.iconId)title.append(node('small','ID '+t.ref.id));
      body.append(title,node('small',(t.label||t.scope)+(t.extra>0?' 等 '+(1+t.extra)+' 项来源':'')));
      link.append(t.iconId?thumb:node('b','PTR','wt-ptr'),body,node('em',!t.iconId?'套装':t.passive?'被动':'主动',t.passive?'':'wt-active'));
      return link;
    }
    function pageButton(text,n,disabled){
      const btn=node('button',text);
      btn.disabled=disabled;
      btn.onclick=()=>{offset=n;track('page');load('turn');};
      pager.append(btn);
    }
    function remember(){
      history.replaceState({...history.state,wbTerms:{classId:cls,specId:spec,heroId:hero,mode,kind,offset,automatic,value:input.value,y:scrollY}},'');
    }
    async function load(reason){
      const value=input.value.trim();
      pending?.abort();clearTimeout(timer);
      if(reason!=='open')remember();
      if(!cls&&!value){
        box.replaceChildren();pager.replaceChildren();box.removeAttribute('aria-busy');
        count.textContent='暂无可浏览的职业，可以直接搜索技能';
        return;
      }
      const req=pending=new AbortController();
      box.setAttribute('aria-busy','true');
      try{
        const result=await request('search?'+new URLSearchParams({browse:'1',classId:cls,specId:spec,heroId:hero,kind,mode,q:value,offset}),{signal:req.signal});
        if(req.signal.aborted)return;
        if((reason==='search'||reason==='retry')&&value)track('search');
        const {items,total,limit}=result;
        if(!items.length&&offset>0){offset=0;return load('correct');}
        count.textContent='找到 '+total.toLocaleString('zh-CN')+' 个词条';
        pager.replaceChildren();box.replaceChildren(...items.filter(t=>route(t.href)).map(row));
        if(!items.length){
          const clear=node('button','重置筛选');clear.onclick=reset;
          box.append(node('p','未找到匹配的词条。可以换用法术 ID，或清除筛选条件。'),clear);
        }else if(total>limit){
          pageButton('上一页',offset-limit,!offset);
          pager.append(node('span',(offset/limit+1)+' / '+Math.ceil(total/limit)+' 页'));
          pageButton('下一页',offset+limit,!result.hasMore);
        }
        if(reason==='turn'){count.focus({preventScroll:true});count.scrollIntoView({block:'start'});}
        if(reason==='open'&&saved?.y)requestAnimationFrame(()=>window.scrollTo(0,saved.y));
      }catch{
        if(req.signal.aborted)return;
        count.textContent='暂时无法读取词条';
        pager.replaceChildren();
        const retry=node('button','重新查询');retry.onclick=()=>load('retry');
        box.replaceChildren(retry);
      }finally{if(req===pending)box.removeAttribute('aria-busy');}
    }
    function apply(){
      const focus=document.activeElement;
      const target=['specId','heroId'].find(k=>focus?.dataset[k]!=null);
      offset=0;filters();
      if(target)Array.from(root.querySelectorAll('.wt-flow button')).find(b=>b.dataset[target]===focus.dataset[target])?.focus({preventScroll:true});
      load('filter');
    }
    function reset(){
      automatic=true;cls=first;
      spec=hero=kind=mode=input.value='';
      history.replaceState({},'',location.pathname);
      apply();
    }
    get('reset').onclick=reset;
    root.querySelector('.wt-toolbar').addEventListener('click',ev=>{
      const el=ev.target.closest('button');if(!el||el.id==='wt-reset')return;
      const d=el.dataset;
      if(el.getAttribute('aria-pressed')==='true'&&!(automatic&&d.classId!=null))return;
      if(d.classId!=null){cls=d.classId;kind=mode=hero=spec=input.value='';track('class');}
      else if(d.specId!=null){spec=d.specId;hero='';track('spec');}
      else if(d.heroId!=null){hero=d.heroId;kind='hero';track('hero');}
      else if(d.kind!=null||d.subtree!=null){kind=d.kind??d.subtree;hero='';if(kind==='set')mode='';track('kind');}
      else if(d.mode!=null){mode=d.mode;track('kind');}
      else return;
      automatic=false;
      apply();
    });
    function type(){
      pending?.abort();clearTimeout(timer);offset=0;
      if(automatic){
        const next=input.value.trim()?'':first;
        if(next!==cls){cls=next;filters();}
      }
      timer=setTimeout(()=>load('search'),200);
    }
    input.addEventListener('input',e=>{if(!e.isComposing)type();});
    input.addEventListener('compositionend',type);
    box.addEventListener('click',e=>{
      if(!e.target.closest('a'))return;
      remember();
      try{sessionStorage.setItem('wb:terms:list',location.pathname+location.search);}catch{}
    });
    filters();load('open');
  }
  const directoryRoot=document.querySelector('.wt-book');
  if(directoryRoot){directory(directoryRoot,input,box);return;}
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
