// Standalone local review. Never served by the application.
(() => {
  if(location.hostname!=='127.0.0.1')return;
  const records = Object.create(null);
  function drawStats(){
    const target=document.querySelector('.hx-local[open] .anx-panels');
    if(!target || typeof window.anxLootdropPanelHtml!=='function')return;
    target.innerHTML=window.anxLootdropPanelHtml({
      events:Object.entries(records).map(([event,cnt])=>({event,cnt})),
      pages:[{page:'index:lootdrop',pv:records.page_view||0,uv:records.page_view?1:0}]
    },'index:lootdrop');
  }
  window.__wbTrackTestSink = window.__wbTrackTestSink || (p => {
    if (p.page === 'index:lootdrop' && (p.event==='page_view'||/^lootdrop_\w+$/.test(p.event)) && !Object.keys(p.props || {}).length){
      records[p.event] = (records[p.event] || 0) + 1;
      drawStats();
    }
  });
  const monitor = new MutationObserver(()=>{
    const host=document.querySelector('#page-lootdrop .dp-explorer');
    if(!host || host.querySelector('.hx-local'))return;
    const footer=document.createElement('details');
    footer.className='hx-local';
    footer.innerHTML='<summary>本机预览 · 查看本页操作统计</summary><p>仅统计本页操作，刷新即清空。不会写入正式访问统计。</p><div class="anx-panels"></div>';
    footer.ontoggle=drawStats;
    host.append(footer);
  });
  monitor.observe(document.documentElement,{childList:true,subtree:true});
})();
