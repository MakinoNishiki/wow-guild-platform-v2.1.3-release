const catalog = Array.isArray(window.FONT_REVIEW) ? window.FONT_REVIEW : [];
const librarySize = catalog.length;
const tools = window.WBFontPreview;
const el = id => document.getElementById(id);
const slots = [
  {name:'任务正文', file:'game-quest.png', label:'追火猎焰 · 2023.07.16'},
  {name:'界面姓名', file:'game-name.png', label:'NPC 弥泽恩 · 2024.08.01'},
  {name:'战斗数字', file:'game-damage.png', label:'战斗飘字 · 2024.08.08'},
  {name:'聊天频道'}
];
let filter = '简中', selected = catalog[0], sceneFilter = '场景总览';
let original = false, zoomIndex = 0;
function checkName(){
  const sample = el('name').value.trim(), chars = [...new Set(Array.from(sample))];
  if(!selected.r){el('check').textContent='';el('check').title='';return;}
  const absent = chars.filter(c=>!tools.hasGlyph(selected.r,c.codePointAt(0)));
  el('check').classList.toggle('missing',absent.length>0);
  const details=absent.map(c=>c+' (U+'+c.codePointAt(0).toString(16).toUpperCase()+')');
  el('check').textContent = !sample?'输入名字查看字形覆盖':absent.length?'该名字缺 '+absent.length+' 个字：「'+absent.join('、')+'」，游戏中可能显示方框。':'这个名字的每个字都有字形。';
  el('check').title=details.join('、');
}
function renderZoom(){
  const slot=slots[zoomIndex], useOriginal=original || !selected.r;
  el('caption').textContent=slot.name+' · '+(useOriginal?'实拍原图':selected.n);
  el('dialogPicture').replaceChildren(tools.scene(slot,zoomIndex,selected,useOriginal));
  el('dialogLegend').textContent=(useOriginal?slot.label+' · 历史实拍':'字体场景模拟')+' · 640 × 360';
}
function showPicture(i){zoomIndex=i;renderZoom();el('light').showModal()}
function localLines(box,font,i){
  const lang=tools.language(font);
  const lines=[
    [lang===8?'Travel to Tirisfal Glades.':'前往提瑞斯法林地。'],
    [lang===8?'Training Dummy':lang===7?'訓練假人':'训练假人'],
    ['38,327',lang===8?'Immune':lang===7?'免疫  1.8萬':'免疫  1.8万'],
    lang===8?['[Guild] Raid tonight','[Party] Ready','[Raid] Pulling']:lang===7?['[公會] 今晚集合','[隊伍] 我到了','[團隊] 準備開怪']:['[公会] 今晚集合','[队伍] 我到了','[团队] 准备开怪']
  ][i];
  box.className+=' local-lines';box.style.fontFamily=font.face;
  lines.forEach((t,j)=>{const p=document.createElement('div');p.textContent=Array.from(t,c=>tools.hasGlyph(font.r,c.codePointAt(0))?c:'□').join('');
    p.style.color=i===3?['#40FF40','#AAAAFF','#FF7F00'][j]:i===2?'#f8cb52':'inherit';p.style.fontSize=i===3?'16px':'22px';box.append(p)});
}
function renderDetails(){
  const f=selected;
  const useOriginal=original || !f.r;
  document.querySelectorAll('[data-original]').forEach(button=>{
    button.disabled=button.dataset.original==='false' && !f.r;
    button.setAttribute('aria-pressed',String((button.dataset.original==='true')===useOriginal));
  });
  el('family').textContent=f.n;
  el('forgetFont').hidden=f.t!=='本地';
  el('source').hidden=el('license').hidden=!!(f.file||f.systemRef);
  if(!f.file&&!f.systemRef){el('source').href=f.h;el('license').href=f.u;el('license').textContent=f.l}
  el('familyType').textContent=f.systemRef?'电脑已安装':f.file?'本地字体 · '+f.file.name:f.t;
  el('scenes').replaceChildren();
  const m=f.r?tools.coverage(f):null;
  el('missingTotal').textContent=m?'去重缺字 '+m.total.toLocaleString()+' / '+m.base.toLocaleString():'';
  el('missingSC').textContent=m?'简中缺 '+m.sc.toLocaleString()+' / 6,763':'';
  el('missingTC').textContent=m?'繁中缺 '+m.tc.toLocaleString()+' / 5,401':'';
  el('sampleStatus').hidden=!!f.r;
  el('sampleStatus').querySelector('span').textContent=f.error || '正在读取字体样张，可先看游戏实拍。';
  el('retrySample').hidden=!f.error;
  slots.forEach((slot,i)=>{
    if(sceneFilter!=='场景总览' && sceneFilter!==slot.name)return;
    const row=document.createElement('section');row.className='scene';
    const left=document.createElement('div'), title=document.createElement('h3');
    title.textContent=slot.name;left.append(title);
    const box=document.createElement('div'),sample=document.createElement('div');
    box.className='sample-box';sample.className='sample';sample.setAttribute('role','img');
    sample.setAttribute('aria-label',f.n+' · '+slot.name+'排印样例');
    if(f.r && f.file)localLines(box,f,i);else if(f.r){
      sample.style.backgroundImage='url(data:image/webp;base64,'+f.p+')';
      sample.style.backgroundPosition='0 -'+i*76+'px';box.append(sample);
    }
    if(f.r)left.append(box);row.append(left);
    if(slot.file){
      const fig=document.createElement('figure'),btn=document.createElement('button'),cap=document.createElement('figcaption');
      btn.className='framed';btn.setAttribute('aria-label','放大'+slot.name);btn.onclick=()=>showPicture(i);
      btn.append(tools.scene(slot,i,f,useOriginal));cap.textContent=useOriginal?'实拍原图 · '+slot.label:'场景模拟 · '+f.n;fig.append(btn,cap);row.append(fig);
    }else{
      const box=document.createElement('div');box.className='chat-key';box.textContent='普通频道标准色';
      const legend=document.createElement('div');
      for(const [text,color] of [['公会','#40FF40'],['队伍','#AAAAFF'],['团队','#FF7F00']]){
        const span=document.createElement('span'),dot=document.createElement('i');dot.style.setProperty('--c',color);
        span.append(dot,text+' '+color);legend.append(span);
      }
      box.append(legend);row.append(box);
    }
    el('scenes').append(row);
  });checkName();
  if(el('light').open)renderZoom();
}
async function choose(f){
  selected=f;
  f.error='';
  fontActions.refresh();
  for(const btn of el('fonts').children)btn.setAttribute('aria-current',String(btn.fontEntry===f));
  if(!f.r){
    renderDetails();
    try{
      if(f.file || f.systemRef)await tools.loadLocal(f);
      else await tools.loadSample(f);
    }catch(e){
      f.error=(f.file || f.systemRef)?'本机字体未能读取。请检查字体访问权限或使用带 Unicode 字符表的 TTF、OTF 文件。':'未能读取此字体的样张，可查看游戏实拍或重试。';
    }
    if(selected!==f)return;
    fontActions.refresh();
  }
  renderDetails();
}
function list(){
  const q=el('find').value.trim().toLowerCase();
  const matches=catalog.filter(f=>(filter==='全部'||f.t.startsWith(filter))&&f.n.toLowerCase().includes(q));
  el('count').textContent=matches.length+' 项 · 字库 '+librarySize+' 个家族';
  document.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===filter)));
  el('fonts').replaceChildren();el('detail').hidden=!matches.length;
  if(!matches.length){el('fonts').textContent='没有符合条件的字体';return}
  if(!matches.includes(selected))selected=matches[0];
  matches.forEach(f=>{const b=document.createElement('button');b.textContent=f.n;b.fontEntry=f;b.onclick=()=>choose(f);el('fonts').append(b)});
  choose(selected);
}
el('name').oninput=checkName;el('find').oninput=list;
el('retrySample').onclick=()=>choose(selected);
document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{filter=b.dataset.type;list()});
el('light').querySelector('button').onclick=()=>el('light').close();
el('light').addEventListener('click',e=>{if(e.target===el('light'))el('light').close()});
function setImageMode(value){
  original=value;
  document.querySelectorAll('[data-original]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.original==='true')===value)));
  if(selected.r)renderDetails();
  if(el('light').open)renderZoom();
}
for(const id of ['imageModes','dialogModes']){
  for(const [label,value] of [['随字体预览',false],['实拍原图',true]]){
    const b=document.createElement('button');b.textContent=label;b.dataset.original=String(value);
    b.setAttribute('aria-pressed',String(original===value));b.onclick=()=>setImageMode(value);el(id).append(b);
  }
}
el('pickFonts').onclick=()=>el('fontFolder').click();
el('forgetFont').onclick=()=>{
  if(!selected.file)return;
  const index=catalog.indexOf(selected), removed=selected;
  if(index<librarySize)return;
  if(removed.loadedFace)document.fonts.delete(removed.loadedFace);
  catalog.splice(index,1);
  if(!catalog.some(f=>f.t==='本地')){
    filter='简中';document.querySelector('[data-type="本地"]').hidden=true;
  }
  selected=catalog[index]||catalog[catalog.length-1];el('find').value='';list();
  el('libraryStatus').textContent='已从本页列表移除「'+removed.n+'」，磁盘原件和游戏设置均已保留。';
};
el('fontFolder').onchange=e=>{
  const files=Array.from(e.target.files);
  e.target.value='';
  const matches=files.filter(file=>/\.(ttf|otf)$/i.test(file.name));
  if(!matches.length){
    el('libraryStatus').textContent='所选目录没有可预览的 TTF 或 OTF 单字体文件。';return;
  }
  const counts=new Map();
  for(const f of matches)counts.set(f.name,(counts.get(f.name)||0)+1);
  for(let i=catalog.length-1;i>=librarySize;i--)if(catalog[i].t==='本地'){
    if(catalog[i].loadedFace)document.fonts.delete(catalog[i].loadedFace);catalog.splice(i,1);
  }
  const local=matches.map(file=>({file,t:'本地',n:counts.get(file.name)>1?file.webkitRelativePath:file.name.replace(/\.(ttf|otf)$/i,'')}));
  local.sort((a,b)=>a.n.localeCompare(b.n,'zh-CN'));catalog.push(...local);
  el('libraryStatus').textContent='已从「'+matches[0].webkitRelativePath.split('/')[0]+'」读取 '+local.length+' 款本地字体。';
  filter='本地';selected=local[0];original=false;setImageMode(false);el('find').value='';
  document.querySelector('[data-type="本地"]').hidden=false;list();
};
for(const name of ['场景总览',...slots.map(s=>s.name)]){
  const b=document.createElement('button');b.textContent=name;
  b.setAttribute('aria-pressed',String(name===sceneFilter));
  b.onclick=()=>{sceneFilter=name;for(const button of el('modes').children)button.setAttribute('aria-pressed',String(button===b));renderDetails()};
  el('modes').append(b);
}

function startFontBrowser(){
  list();
  fontActions.restore();
  if(typeof window.queryLocalFonts==='function'){
    const button=el('systemFontButton');
    button.hidden=false;
    let touched=false,enumerating=false;
    document.addEventListener('pointerdown',()=>{touched=true},{once:true,capture:true});
    document.addEventListener('keydown',()=>{touched=true},{once:true,capture:true});
    async function readSystem(automatic){
      if(enumerating)return;
      enumerating=true;button.disabled=true;
      try{
        const refs=await window.queryLocalFonts();
        if(!refs.length){if(!automatic)el('libraryStatus').textContent='浏览器未返回电脑字体，可使用「导入本地字体目录」。';return;}
        const existing=new Set(catalog.filter(f=>f.systemRef).map(f=>f.systemRef.postscriptName));
        const entries=refs.filter(ref=>!existing.has(ref.postscriptName)).map(ref=>({n:ref.fullName||ref.postscriptName,t:'电脑',systemRef:ref}));
        entries.sort((a,b)=>a.n.localeCompare(b.n,'zh-CN'));
        catalog.push(...entries);
        document.querySelector('[data-type="电脑"]').hidden=false;
        button.hidden=true;
        if(!automatic||(!touched && filter==='简中' && selected===catalog[0])){
          filter='电脑';el('find').value='';list();
        }
      }catch{
        if(!automatic)el('libraryStatus').textContent='尚未读取电脑字体。可重新允许访问，或导入自己的字体目录。';
      }finally{enumerating=false;button.disabled=false;}
    }
    button.onclick=()=>readSystem(false);
    // Managed browsers can expose local fonts while disabling permission queries.
    Promise.resolve().then(()=>navigator.permissions?.query?.({name:'local-fonts'})).then(p=>{
      if(p?.state==='granted')return readSystem(true);
    }).catch(()=>{});
  }
}
