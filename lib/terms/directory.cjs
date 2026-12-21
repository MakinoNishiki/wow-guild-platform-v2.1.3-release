'use strict';
const {labels,sourceKind}=require('./classes.cjs');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(id,n=32)=>'<img src="/api/terms/icons/'+id+'.webp" width="'+n+'" height="'+n+'" alt="">';
const button=c=>'<button type="button" data-class-id="'+c.id+'" aria-pressed="false">'+icon(c.iconId)+'<span>'+esc(c.name)+'</span></button>';
const url='/library/terms/';
function directory(pack){
  const {classes,specs,heroes,version}=pack;
  const picks={specs,heroes};
  return '<div class="wt-book" data-picks="'+esc(JSON.stringify(picks))+'">'+
    '<section class="wt-hero wt-mast"><div><div>资料库　/　国服正式服 '+version+'</div><h1>职业技能与天赋</h1></div>'+
    '<label><span>查找词条</span><input id="wt-query" autocomplete="off" type="search" maxlength="100" placeholder="输入中文、英文或法术 ID"></label></section>'+
    '<section class="wt-toolbar" aria-label="筛选词条">'+
    '<div class="wt-jobs" role="group" aria-label="职业">'+classes.map(button).join('')+'</div>'+
    '<div class="wt-flow" id="wt-specs" role="group" aria-label="专精" hidden></div>'+
    '<div class="wt-flow" id="wt-kind" role="group" aria-label="类别" hidden><b>类别</b>'+
    ['', 'class','classTalent','spec','specTalent','hero','set'].map(k=>'<button type="button" data-kind="'+k+'">'+(k==='set'?'PTR 套装':labels[k]||'全部')+'</button>').join('')+'</div>'+
    '<div class="wt-flow" id="wt-subtree" role="group" aria-label="专精天赋" hidden><b>专精天赋</b><button type="button" data-subtree="specTalent">常规天赋</button><button type="button" data-subtree="apex">顶峰天赋</button></div>'+
    '<div class="wt-flow" id="wt-heroes" role="group" aria-label="英雄分支" hidden></div>'+
    '<div class="wt-flow wt-controls" hidden><div role="group" aria-label="施放方式" class="wt-modes"><b>施放方式</b>'+
    [['','全部'],['active','主动'],['passive','被动']].map(([id,name])=>'<button type="button" data-mode="'+id+'" aria-pressed="'+!id+'">'+name+'</button>').join('')+'</div>'+
    '<button class="wt-reset" type="button" id="wt-reset">重置筛选</button><span class="wt-scale">'+classes.length+' 职业　'+specs.length+' 专精　'+heroes.length+' 英雄天赋</span></div>'+
    '<div class="wt-picked" hidden></div></section>'+
    '<div class="wt-list-head"><h2 id="wt-count" role="status" tabindex="-1">正在查找词条…</h2><a href="/guides/#guides">浏览职业攻略 →</a></div>'+
    '<div id="wt-results" class="wt-results"></div><div class="wt-pager" aria-label="分页"></div>'+
    '<p class="wt-foot">收录国服正式服职业技能、专精和天赋树，暂未纳入独立 PvP 天赋、宠物技能和仅由其他技能触发的效果。实际数值受装备、角色属性和天赋影响。PTR 套装单独标注。</p></div>';
}
function spellPage(row,term,pack,panel){
  const labels=new Set();
  const links=[];
  for(const src of row.sources){
    const caption=pack.makeScope(src);
    if(labels.has(caption))continue;
    labels.add(caption);
    const params=new URLSearchParams({classId:src.classId,kind:sourceKind(src)});
    if(src.specIds.length===1)params.set('specId',src.specIds[0]);
    if(src.heroId)params.set('heroId',src.heroId);
    links.push('<a class="wt-source" href="'+url+'?'+esc(params)+'">'+
      (src.heroId?icon('hero-'+src.heroId,36):'')+'<span>'+esc(caption)+' →</span></a>');
  }
  const {source,level,rank}=row.learn;
  const heroes=[...new Set(row.sources.map(s=>s.heroId).filter(Boolean))].map(id=>pack.hero.get(id));
  const heroInfo=heroes.map(h=>panel(esc(h.name),'<p>'+esc(h.summary)+'</p>')).join('');
  return {term,title:esc(row.name),scope:'国服正式服 · '+(row.passive?'被动':'主动')+' · 法术 ID '+row.ref.id,
    heading:'<div class="wt-spell-head"><div class="wt-identity">'+icon(row.iconId,54)+'<div>'+
      '<div class="wt-spell-title"><h1>'+esc(row.name)+'</h1>'+(rank?'<b class="wt-rank">'+esc(rank)+'</b>':'')+'<span lang="en">'+esc(row.en)+'</span></div>'+
      '<div class="wt-spell-meta"><span>'+row.learn.kind+'</span>'+
      (level?'<span class="wt-learn">'+esc(level)+'</span>':'')+'<span>'+esc(source)+
      '</span><span>国服正式服 · 法术 ID '+row.ref.id+'</span></div></div></div>'+
      require('./mechanics.cjs').metrics(row.mechanics,esc)+'</div>',
    main:(row.mechanics?require('./mechanics.cjs').render(row,pack,esc,icon,panel):panel('技能机制',row.summary.split('\n').map(line=>{
        const at=line.indexOf(' · ');
        return at<0?'<p>'+esc(line)+'</p>':'<p class="wt-mechanic"><b>'+esc(line.slice(0,at))+'</b>'+esc(line.slice(at+3))+'</p>';
      }).join('')))+
      '<p class="wt-foot">国服客户端 '+row.ref.version+' · '+(row.mechanics?'基础数值与系数，未计角色属性、光环与额外天赋修正。':'机制摘要，实际数值受天赋和角色属性影响。')+'</p>',
    side:panel('适用职业与来源',links.join(''))+heroInfo+'<a href="/guides/#guides">浏览职业攻略 →</a>'};
}
module.exports={directory,spellPage,icon,esc};
