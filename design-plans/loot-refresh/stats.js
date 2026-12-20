'use strict';
// A row's identity, source and appearance are stable. Only replace level-dependent fields.
window.LootStats = (() => {
  const colours = {力量:'str',敏捷:'agi',智力:'int',爆击:'crit',急速:'haste',精通:'mastery',全能:'vers'};
  const difficulty = {lfr:'随机',normal:'普通',heroic:'英雄',mythic:'史诗'};
  const defaults = {difficulty:'mythic',level:0,reward:'drop'};
  const state = {...defaults};
  function reset() { Object.assign(state,defaults); }
  function active(source,season) {
    return season==='S2' && (source==='raid' ? state.difficulty!==defaults.difficulty : state.level!==0);
  }
  let levels, keys;
  function init(rows, journal, slots, link) {
    levels = journal;
    keys = new Map(journal.keystones.map(k=>[k.level,k]));
    if (Object.hasOwn(difficulty,link.get('difficulty'))) state.difficulty = link.get('difficulty');
    const key = Number(link.get('level'));
    if (Number.isInteger(key) && key>=10) state.level = 10;
    else if (keys.has(key)) state.level = key;
    if (state.level && link.get('reward') === 'vault') state.reward = 'vault';
    for (const row of rows) {
      if (row.season === 'S2') {
        row.tiers = Object.fromEntries(journal.items[row.id].map(t=>[t.key,t]));
        row.reference = row.tiers[row.source==='raid' ? 'normal' : 'mythic'];
      }
      row.fixed = slots.items[row.id];
      row.sockets = row.fixed?.sockets || 0;
    }
  }
  function apply(rows) {
    for (const row of rows) {
      if (!row.tiers) continue;
      const raid = row.source === 'raid';
      const key = keys.get(state.level);
      const tier = raid ? row.tiers[state.difficulty] :
        key ? levels.scaled[row.id][key[state.reward]] : row.tiers.mythic;
      row.ilvl = tier.ilvl;
      row.primary = Object.entries(tier.primary);
      row.secondary = Object.entries(tier.secondary).sort((a,b)=>b[1]-a[1]);
      row.difficulty = raid ? tier.label : '';
      row.tierLabel = raid ? tier.label :
        key ? '+'+key.level+(state.reward === 'vault' ? ' 宝库' : ' 通关') : '史诗 0';
      row.origin = tier.source;
      row.tierEffects = row.fixed?.effectsByLevel?.[tier.ilvl];
      row.changed = tier !== row.tiers.mythic && !row.tierEffects;
    }
  }
  function picker(source,season) {
    if (season !== 'S2') return '';
    const select = (name,label,entries) => '<select aria-label="'+label+'" data-choice="'+name+'">' +
      entries.map(([v,s])=>'<option value="'+v+'"'+(String(state[name])===String(v)?' selected':'')+'>'+s+'</option>').join('') + '</select>';
    if (source === 'raid') return select('difficulty','团本难度',Object.entries(difficulty).map(([v,s])=>[v,s+'难度']));
    const options = [[0,'史诗 0'], ...Array.from(keys.keys(),n=>[n,'钥石 +'+n+(n===10?' 及以上':'')])];
    return select('level','钥石层数',options) + (state.level ?
      select('reward','奖励类型',[['drop','通关掉落'],['vault','宏伟宝库']]) : '');
  }
  function change(el,record) {
    const choice = el.dataset.choice;
    const labels = {difficulty:'切换团本难度',level:'切换钥石层数',reward:'切换奖励类型'};
    state[choice] = choice === 'level' ? Number(el.value) : el.value;
    if (!state.level) state.reward = 'drop';
    record(labels[choice]);
  }
  const colour = name => 'attr ' + (colours[name] || '');
  const top = pairs => pairs.length > 1 && pairs.every(p=>Number.isFinite(p[1])) && pairs[0][1] > pairs[1][1];
  const star = '<span class="major" title="数值最高的副属性" aria-label="最高">★</span>';
  function inline(pairs,compact = false) {
    return pairs.map(([name,n],i)=>'<span class="'+colour(name)+'">' +
      (compact && i===0 && top(pairs) ? star : '') + esc(name) + (n == null ? '' : ' ' + esc(n)) + '</span>').join('');
  }
  function sockets(n,short = false) {
    if (!n) return '';
    const gem = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1h6l4 4v6l-4 4H5l-4-4V5Z"/><path d="M8 4l4 4-4 4-4-4z"/></svg>';
    if (short) return '<span class="socket" title="固定插槽">'+gem+n+' 孔</span>';
    return '<div class="stat fixed"><span>固定插槽</span><b class="socket">'+gem.repeat(n)+ n +' 个</b></div>';
  }
  function breakdown(row) {
    const base = row.reference;
    const compare = base && base.ilvl !== row.ilvl;
    const delta = n => !compare || !Number.isFinite(n) ? '' :
      '<small class="diff">'+(n>0?'＋'+n : n<0?'−'+Math.abs(n):'持平')+'</small>';
    const heading = (text,end='')=>'<div class="stat-heading"><span>'+text+'</span>'+end+'</div>';
    const stamina = row.fixed?.stamina;
    const primary = stamina ? [...row.primary,['耐力',stamina[row.ilvl]]] : row.primary;
    const main = primary.map(([name,n])=>'<span class="'+colour(name)+'">'+esc(name) +
      (n == null ? '' : ' <b>'+esc(n)+'</b>'+delta(n-(name==='耐力'?stamina[base.ilvl]:base?.primary[name])))+'</span>').join('');
    const pairs = row.secondary;
    const peak = pairs[0]?.[1];
    const equal = peak && pairs.length > 1 && pairs.every(p=>p[1]===peak);
    const bars = pairs.map(([name,n],i)=>'<div class="gain '+colour(name)+'"><span>'+esc(name) +
      (i===0 && top(pairs) ? star : '') + '</span>' +
      '<svg width="100%" height="5" aria-hidden="true"><rect width="100%" height="5" rx="2.5"/>' +
      '<rect width="'+(100*n/peak).toFixed(2)+'%" height="5" rx="2.5"/></svg><b>'+n+'</b>'+
      delta(n-base?.secondary[name])+'</div>').join('');
    const namesOnly = !pairs.every(([,n])=>Number.isFinite(n)) || !peak;
    return (compare ? '<div class="comparison">对比' + (row.source==='raid'?'普通难度':'史诗 0') + ' · 装等 '+
      base.ilvl+delta(row.ilvl-base.ilvl)+'</div>' : '') +
      (main ? '<div class="primaries">'+heading(stamina?'基础属性':'主属性')+'<div>'+main+'</div></div>' : '') +
      (pairs.length ? '<div class="secondaries">'+heading('副属性',equal ? '<small>各项相同</small>' : '')+
        (namesOnly ? inline(pairs) : bars)+'</div>' : '') + sockets(row.sockets);
  }
  function provenance(row) {
    if (!row.tiers) return '往期仅收录属性种类，暂缺分档数值。';
    if (!row.origin) return '按客户端属性表推算，未计宝石、附魔和升级。';
    return esc(row.origin.split(' · SQL')[0]) + (row.fixed?.stamina ? ' · 耐力和特效参考 Wowhead 同档提示' : '') + ' · 未计宝石和附魔';
  }
  return {init,apply,picker,change,inline,breakdown,sockets,provenance,colour,active,reset};
})();
