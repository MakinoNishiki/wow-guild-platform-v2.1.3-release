/* A short tether identifies a member's objective. Its endpoints are always the
   rendered positions, including a raid leader's manual adjustments. */
const FormationLinks = (() => {
  const svgNS='http://www.w3.org/2000/svg';
  function create(board, terrain, rows) {
    const layer=document.createElementNS(svgNS,'g');
    layer.setAttribute('pointer-events','none');
    layer.setAttribute('aria-hidden','true');
    terrain.after(layer);
    const lines=new Map();
    for (const slot of rows) {
      const line=document.createElementNS(svgNS,'line');
      line.dataset.assignment=slot.id;
      line.setAttribute('stroke-linecap','round');
      layer.append(line);
      lines.set(slot.id,line);
    }
    function render(bindings,position,pieces,selected) {
      for (const [id,line] of lines) {
        const link=bindings[id];
        const start=link && position(id), end=link && position(link.target);
        line.dataset.target=link?.target || '';
        const focus=id===selected || link?.target===selected;
        const principal=link && (['doomEgg','egg','soak'].includes(pieces[link.target]?.kind) || link.target.startsWith('shardBite'));
        line.style.display=start && end && (focus || principal)?'':'none';
        if(line.style.display==='none') continue;
        line.setAttribute('x1',start[0]);line.setAttribute('y1',start[1]);
        line.setAttribute('x2',end[0]);line.setAttribute('y2',end[1]);
        line.setAttribute('stroke',focus?'#ffe0a0':'#d8d4a7');
        line.setAttribute('stroke-width',focus?'2.4':'1.3');
        line.setAttribute('opacity',focus?'1':'.82');
        if(focus) line.removeAttribute('stroke-dasharray'); else line.setAttribute('stroke-dasharray','3 3');
      }
    }
    return {render};
  }
  function assignments(t,step,roles,assigned) {
    const result={};
    for(const slot of t.slots) if(assigned[slot.id]) {
      const link=FormationStages.relation(t,step,slot,roles);
      if(link) result[slot.id]=link;
    }
    return result;
  }
  function badge(id) {
    const egg=/^(?:east|west)(Egg|Return)(\d+)$/.exec(id);
    if(egg) return egg[1]==='Return'?'Ⅱ·'+egg[2]:egg[2];
    if(/^(east|west)Near$/.test(id)) return '近';
    if(/^(east|west)Far$/.test(id)) return '远';
    return '';
  }
  return {create,assignments,badge};
})();
