const catalog = Array.isArray(window.FONT_REVIEW) ? window.FONT_REVIEW : [];
let librarySize = catalog.length;
const tools = window.WBFontPreview;
const el = id => document.getElementById(id);
const slots = [
  {name:'任务正文', file:'game-quest.png', label:'追火猎焰 · 2023.07.16'},
  {name:'界面姓名', file:'game-name.png', label:'NPC 弥泽恩 · 2024.08.01'},
  {name:'战斗数字', file:'game-damage.png', label:'战斗飘字 · 2024.08.08'},
  {name:'聊天频道'}
];
const linkedCoverage=new URLSearchParams(location.search).get('coverage');
const hasCoverLink=['both','sc','tc'].includes(linkedCoverage);
let filter = '全部', selected = catalog[0], sceneFilter = '场景总览';
let original = false, zoomIndex = 0;
let measuring=false;
function fullCoverage(f) {
  const sc=f.s===6763, tc=f.b===5401;
  if(sc && tc)return '简繁常用字齐全';
  if(sc)return '简中常用字齐全';
  if(tc)return '繁中常用字齐全';
  return '';
}
function checkName(){
  const sample = el('name').value.trim(), chars = [...new Set(Array.from(sample))];
  if(!selected.r){el('check').textContent='';el('check').title='';return;}
  const absent = chars.filter(c=>!tools.hasGlyph(selected.r,c.codePointAt(0)));
  el('check').classList.toggle('missing',absent.length>0);
  const details=absent.map(c=>{
    const code=c.codePointAt(0), scope=tools.inCommonSet(code)?'常用字表内':'常用字表外';
    return c+'（U+'+code.toString(16).toUpperCase()+'，'+scope+'）';
  });
  el('check').textContent = !sample?'':absent.length?'字体缺 '+absent.length+' 个字：'+details.join('、')+'。游戏中可能显示方框。':'这个名字的每个字都有字形。';
}
function renderZoom(){
  const slot=slots[zoomIndex], useOriginal=original || !selected.r;
  el('caption').textContent=slot.name+' · '+(useOriginal?'实拍原图':selected.n);
  el('dialogPicture').replaceChildren(tools.scene(slot,zoomIndex,selected,useOriginal));
  const weight=selected.defaultWeight?' · 文件默认字重 '+selected.defaultWeight:'';
  el('dialogLegend').textContent=useOriginal?slot.label+' · 历史实拍':'字形模拟'+weight+' · 游戏内字号和描边由控件决定';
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
  box.style.fontWeight=String(font.defaultWeight || 400);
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
  const tags=window.WBFontTags.tags(f);
  el('family').textContent=tags.label;
  el('forgetFont').hidden=f.t!=='本地';
  el('source').hidden=el('license').hidden=!!f.file;
  if(!f.file){el('source').href=f.h;el('license').href=window.WBFontSources[f.n][3];el('license').textContent=f.l}
  const origin=f.file?'本地字体 · '+f.file.name:f.t;
  el('familyType').textContent=[tags.label!==f.n?f.n:'',origin,tags.style].filter(Boolean).join(' · ');
  el('officeReference').textContent=tags.office ? (tags.office.relation==='Office 同款家族'
    ? 'Office 同款家族，可直接应用到游戏。'
    : 'Word '+tags.office.relation+' · '+tags.office.names.join(' / ')+'。应用到游戏时使用「'+f.n+'」。') : '';
  const badge=fullCoverage(f);
  el('coverVerdict').textContent=[badge,Number.isFinite(f.hanCount)?'实测汉字 '+f.hanCount.toLocaleString()+' 字':''].filter(Boolean).join('　');
  el('scenes').replaceChildren();
  const m=f.r?tools.coverage(f):null;
  el('missingTotal').textContent=m?'常用字表缺字 '+m.total.toLocaleString()+' / '+m.base.toLocaleString():'';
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
      if(f.file)await tools.loadLocal(f);
      else await tools.loadSample(f);
    }catch(e){
      f.error=f.file?'未能读取这个文件，请使用带 Unicode 字符表的单字体 TTF 或 OTF。':'未能读取此字体的样张，可查看游戏实拍或重试。';
    }
    if(selected!==f)return;
    if(f.file){
      if(f.r && el('fontOrder').value==='coverage'){list();return;}
      const button=Array.from(el('fonts').children).find(b=>b.fontEntry===f);
      if(button)paintButton(button,f);
      measureButton();
    }
    fontActions.refresh();
  }
  renderDetails();
}
function candidates(){
  const q=el('find').value.trim().toLowerCase();
  const style=el('styleFilter').value;
  return catalog.filter(f=>{
    if(f.file ? filter!=='本地' : filter!=='全部' && !f.t.startsWith(filter))return false;
    const tags=window.WBFontTags.tags(f);
    return (!style || tags.style===style) && tags.search.includes(q);
  });
}
function fitsCoverage(f) {
  switch(el('coverFilter').value){
    case 'both': return f.s===6763 && f.b===5401;
    case 'sc': return f.s===6763;
    case 'tc': return f.b===5401;
    default: return true;
  }
}
function paintButton(button,font) {
  const tags=window.WBFontTags.tags(font);
  const name=document.createElement('span');name.textContent=tags.label;name.className='font-row-name';
  if(tags.office){
    const reference=document.createElement('small');
    const query=el('find').value.trim().toLowerCase();
    const term=tags.office.names.find(value=>value.toLowerCase().includes(query)) || tags.office.names[0];
    reference.textContent=tags.office.relation==='Office 同款家族'?tags.office.relation:term+' · '+tags.office.relation;
    name.append(reference);
  }
  button.replaceChildren(name);
  const label=fullCoverage(font);
  if(label){
    const badge=document.createElement('span');badge.className='font-coverage-label';badge.textContent=label;
    button.append(badge);
  }
  button.setAttribute('aria-label',tags.label===font.n?font.n:tags.label+' '+font.n);
  button.title=[font.n,tags.style,label].filter(Boolean).join(' · ');
  button.setAttribute('aria-description',[button.title,name.querySelector('small')?.textContent].filter(Boolean).join(' · '));
}
function updateStyles() {
  const menu=el('styleFilter'),value=menu.value;
  const styles=new Set(catalog.map(f=>window.WBFontTags.tags(f).style).filter(Boolean));
  menu.replaceChildren(new Option('全部风格',''));
  for(const style of [...styles].sort((a,b)=>a.localeCompare(b,'zh-CN')))menu.add(new Option(style,style));
  if(styles.has(value))menu.value=value;
}
function pendingLocal(rows) {
  return rows.filter(f=>f.file && !Number.isFinite(f.bothHits));
}
function measureButton(rows=candidates()){
  const btn=el('measureLocal'), count=pendingLocal(rows).length;
  btn.hidden=!count && !measuring;
  btn.disabled=measuring;
  if(!measuring)btn.textContent='检测已导入字体覆盖（'+count+'）';
}
function list(){
  const rows=candidates(), matches=rows.filter(fitsCoverage);
  if(el('fontOrder').value==='coverage')matches.sort((a,b)=>(b.bothHits??-1)-(a.bothHits??-1)||(b.hanCount??-1)-(a.hanCount??-1));
  else {
    const q=el('find').value.trim().toLowerCase();
    if(q) {
      const exact=new Set(matches.filter(f=>{
        const tags=window.WBFontTags.tags(f);
        return [f.n,tags.label,...(tags.office?.names || [])].some(name=>name.toLowerCase()===q);
      }));
      matches.sort((a,b)=>Number(exact.has(b))-Number(exact.has(a)));
    }
  }
  measureButton(rows);
  el('count').textContent=matches.length+' 项 · '+(filter==='本地'?'已导入 '+(catalog.length-librarySize)+' 款':'字库 '+librarySize+' 个家族');
  document.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===filter)));
  el('fonts').replaceChildren();el('detail').hidden=!matches.length;
  if(!matches.length){el('fonts').textContent='没有符合条件的字体';return;}
  if(!matches.includes(selected))selected=matches[0];
  const buttons=document.createDocumentFragment();
  matches.forEach(f=>{const b=document.createElement('button');paintButton(b,f);b.fontEntry=f;b.onclick=()=>choose(f);buttons.append(b)});
  el('fonts').append(buttons);
  choose(selected);
}
el('name').oninput=checkName;
el('find').oninput=()=>{selected=null;list();};
for(const id of ['coverFilter','styleFilter','fontOrder'])el(id).onchange=list;
el('measureLocal').onclick=async()=>{
  if(measuring)return;
  const rows=pendingLocal(candidates());let failures=0;
  measuring=true;measureButton();
  try {
    for(const [i,font] of rows.entries()){
      el('measureLocal').textContent='检测中 '+(i+1)+' / '+rows.length;
      try {await tools.inspectLocal(font);} catch {failures++;}
      if(i%8===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    el('libraryStatus').textContent='已检测 '+(rows.length-failures)+' 款字体。'+(failures?'另有 '+failures+' 款未能读取。':'');
  } finally {measuring=false;list();}
};
el('retrySample').onclick=()=>choose(selected);
document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{
  filter=b.dataset.type;list();
});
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
  updateStyles();el('styleFilter').value='';el('coverFilter').value='all';
  document.querySelector('[data-type="本地"]').hidden=false;list();
};
for(const name of ['场景总览',...slots.map(s=>s.name)]){
  const b=document.createElement('button');b.textContent=name;
  b.setAttribute('aria-pressed',String(name===sceneFilter));
  b.onclick=()=>{sceneFilter=name;for(const button of el('modes').children)button.setAttribute('aria-pressed',String(button===b));renderDetails()};
  el('modes').append(b);
}

function startFontBrowser(){
  librarySize=catalog.length;
  updateStyles();
  if(hasCoverLink){
    el('coverFilter').value=linkedCoverage;
    el('fontOrder').value='coverage';
  }
  if(hasCoverLink)selected=null;
  list();
  fontActions.restore();
}
