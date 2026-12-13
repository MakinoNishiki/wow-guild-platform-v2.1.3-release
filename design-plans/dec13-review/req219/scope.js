'use strict';
// 本机评审的提示层。只读取当前工作区与预设时点，不参与求解或存档。
const PlannerScope = (() => {
  const get = id => document.getElementById(id);
  const normal = '出战名单、站位、分工和锁定人选';
  const feedback = new Map();
  for (const id of ['brief','fm']) {
    const status=get(id+'-status');
    const anchor=document.createComment('原有操作提示');
    status.before(anchor);
    feedback.set(id, {status,anchor});
  }
  function place(id,nearSave) {
    const {status,anchor}=feedback.get(id);
    const target=id==='brief' ? get('brief-save').parentElement : get('fm-scope');
    (nearSave ? target : anchor).after(status);
    status.classList.remove('scope-error');
  }
  function failure(error) {
    get('brief-status').classList.add('scope-error');
    return error.message.includes('另一页') ? error.message :
      '本机保存失败。请到站位图「导出含名单方案」备份站位和分工。';
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if (!button) return;
    if (button.closest('#brief')) place('brief',button.id==='brief-save');
    if (button.closest('#formation')) place('fm',['fm-save','fm-share'].includes(button.id));
  },true);
  function describe(draft,preset,time,view) {
    const id={formation:'fm',brief:'brief',raid:'raid'}[view];
    if (!id || !draft.people.length) return;
    const box=get(id+'-scope');
    const changes=draft.windows.flatMap((w,i)=>{
      const initial=preset.raidWindows[i];
      if (!initial || w.custom || initial.spellId!==w.spellId) return [];
      if (w.start===initial.start && w.end===initial.end) return [];
      return [{i,w,initial}];
    });
    const first=changes[0];
    const lead=document.createElement('strong');
    const note=document.createElement('span');
    const additional=document.createElement('span');
    box.replaceChildren(lead,note);
    box.classList.toggle('has-time',!!first);
    if (view==='raid') {
      lead.textContent='仅本页';
      note.textContent='调整受击时间或指定减伤后，刷新会恢复预设。保存站位和导出方案都不会保留这些调整。';
    } else {
      lead.textContent=view==='brief' ? '本机保存' : '保存与交接';
      note.textContent=normal+'。受击时间和指定减伤只在本页生效。';
    }
    if (first) {
      const {w,initial,i}=first;
      const pair=row=>time(row.start)+(row.end!==row.start ? '、'+time(row.end) : '');
      const opening=w.spellId===1299010 && preset.raidWindows.findIndex(v=>v.spellId===1299010)===i;
      if (view==='raid') note.textContent='手调时间与指定减伤不会写入本机方案或文件。';
      else note.textContent=normal+'。不包含本页排轴。';
      const label=opening ? '首轮受击' : '第 '+(i+1)+' 个窗口';
      additional.textContent=label+' '+pair(w)+'，刷新后恢复 '+pair(initial)+'。';
      if (changes.length>1) additional.textContent+='另有 '+(changes.length-1)+' 处时间调整也仅本页有效。';
      if(opening) additional.textContent+='下载首轮团队长图可保留当前时间。';
      additional.className='scope-time';
      box.append(additional);
    }
    if (view==='brief') {
      const help=document.createElement('span');
      help.className='scope-when-disabled';
      help.textContent='修改站位或分工后可保存。仅改时间不会启用保存。';
      get('brief-save').parentElement.querySelector('.scope-when-disabled')?.remove();
      get('brief-save').parentElement.append(help);
    }
  }
  function imported(){
    place('fm',true);
    get('fm-status').textContent='已载入名单。请点「保存本机方案」保留站位、分工和锁定人选。排轴未导入。';
  }
  for(const [button,scope] of [['fm-share','fm'],['fm-save','fm'],['brief-save','brief']]){
    get(button).setAttribute('aria-describedby',scope+'-scope');
  }
  return {describe,imported,failure};
})();

// 直达演示仅在显式链接首次进入时调整演练时间；不点击保存，刷新不重复执行。
window.addEventListener('DOMContentLoaded',()=>{
  const url=new URL(location.href);
  if (url.searchParams.get('demo')!=='timing' || url.searchParams.get('preset')!=='practice') return;
  url.searchParams.delete('demo');
  history.replaceState(history.state,'',url);
  document.querySelector('[data-view="raid"]').click();
  const first=document.querySelector('[data-impact-time="0"]');
  if (!first) return;
  first.value='00:53';
  first.dispatchEvent(new Event('change',{bubbles:true}));
  document.querySelector('[data-view="brief"]').click();
  document.querySelector('.brief-adjust').open=true;
  getScopeIntoView();
  function getScopeIntoView(){document.getElementById('brief-scope').scrollIntoView({block:'center'});}
});
