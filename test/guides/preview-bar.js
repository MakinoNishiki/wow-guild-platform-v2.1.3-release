// Only the loopback preview server loads this script. The application never imports it.
(() => {
 'use strict';
 const preview=window.WBGuidePreview;
 if(location.hostname!=='127.0.0.1'||!preview)return;
 const names={guest:'游客',other:'读者',author:'作者',staff:'审阅员'};
 const bar=document.createElement('div');
 bar.id='wbg-preview';
 bar.innerHTML='<div><a href="/#/home" title="返回联调首页">本机体验</a><span>模拟身份 · 请勿填入真实资料</span><div role="group" aria-label="选择体验身份"></div><button type="button" id="wbgStats" aria-haspopup="dialog">体验统计</button></div>';
 if(preview.role==='staff'&&location.pathname==='/'){
  const review=document.createElement('a');
  review.href='/guides/#review';review.textContent='打开审阅池 →';review.className='wbg-review';
  bar.querySelector('div').append(review);
 }
 document.body.prepend(bar);
 for (const [role,name] of Object.entries(names)){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.role=role;
  button.textContent=name;
  button.setAttribute('aria-pressed',String(role===preview.role));
  button.onclick=()=>preview.switchRole(role);
  bar.querySelector('[role=group]').append(button);
 }
 const dlg=document.createElement('dialog');
 dlg.id='wbgReport';
 dlg.setAttribute('aria-labelledby','wbgLabel');
 dlg.innerHTML='<div class="p-head"><h2 id="wbgLabel">职业攻略 · 体验统计</h2><button aria-label="关闭统计" autofocus>关闭</button></div>'+
  '<p>仅汇总本机此次运行的演示操作，访客按模拟身份区分，不计入正式站。最多保留最近 2,000 次操作。</p>'+
  '<div class="p-pick"><label>体验身份 <select><option value="">全部身份</option></select></label><button type="button">刷新统计</button></div>'+
  '<div id="wbgRows" aria-live="polite"></div>';
 document.body.append(dlg);
 const select=dlg.querySelector('select'),results=dlg.querySelector('#wbgRows');
 for(const [role,name] of Object.entries(names))select.add(new Option(name,role));
 dlg.querySelector('.p-head button').onclick=()=>dlg.close();
 let loading;
 async function render(){
  if(typeof anxGuidePanelHtml!=='function'){
   loading ||= new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='/__preview/analytics.js';
    s.onload=resolve;s.onerror=reject;document.head.append(s);
   });
   await loading;
  }
  const rows=(await preview.events()).filter(row=>!select.value||row.role===select.value);
  const counts=new Map();
  const views=rows.filter(r=>r.page==='index:guides'&&r.event==='page_view');
  for(const row of rows)counts.set(row.event,1+(counts.get(row.event)||0));
  const data={pages:[{page:'index:guides',pv:views.length,uv:new Set(views.map(e=>e.role)).size}],
    events:Array.from(counts,([event,cnt])=>({event,cnt}))};
  const terms=rows.filter(r=>r.page==='index:guides'&&r.event.startsWith('terms_'));
  results.innerHTML=anxGuidePanelHtml(data,'all')+anxActivityPanelHtml(
   {events:data.events.map(r=>({event:r.event,cnt:terms.filter(t=>t.event===r.event).length}))},'index:guides',{
    key:'index:guides',title:'文内词条',context:'从编辑、审阅和正文进入的词条操作。',
    actions:{terms_search:'检索',terms_resolve:'解析',terms_card:'查看批注',terms_change:'查看变更',terms_source:'查看来源',terms_error:'读取失败'},
    note:()=> '不记录搜索内容、授权信息或文章原文。'
   });
 }
 function refresh(){render().catch(()=>{loading=null;results.textContent='暂时无法读取本机统计，请再次刷新。';});}
 select.onchange=refresh;
 dlg.querySelector('.p-pick button').onclick=refresh;
 bar.querySelector('#wbgStats').onclick=()=>{dlg.showModal();refresh();};
})();
