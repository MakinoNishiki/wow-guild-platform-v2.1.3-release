/* Read-only raid briefing. Coordinates and assignments come from the editable formation. */
const BriefPosition = (() => {
  const groups = ['first', 'second'];
  const colors = { first:'#ffcd76', second:'#90d7df', hold:'#c7cbce' };
  function node(parent, tag, attrs, text) {
    const part = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key,value] of Object.entries(attrs)) part.setAttribute(key,value);
    if (text) part.textContent=text;
    parent.append(part);
    return part;
  }
  function render(host, formation, people, phase) {
    const {template,assigned}=formation;
    const slots=new Map(template.slots.map(slot=>[slot.id,slot]));
    const listed=new Map(people.map(person=>[person.name,person]));
    const bySlot=Object.fromEntries(template.slots.map(slot=>[slot.id,listed.get(assigned[slot.id])]));
    function position(id, step) {
      return slots.has(id) ? TacticsFormation.slotAt(template,step,slots.get(id),bySlot)
        : TacticsFormation.markAt(template,step,id);
    }
    const title=phase==='first'?'第一击':'第二击';
    const svg=node(host,'svg',{viewBox:'0 0 960 740',role:'img','aria-label':title+'分摊站位图','data-brief-step':phase});
    const terrain=node(svg,'g',{});
    const patternPrefix='brief-'+phase+'-';
    terrain.innerHTML=TacticsFormationFloor.layer(TacticsFormationFloor.preferred(),patternPrefix);
    terrain.querySelector('image')?.addEventListener('error',()=>{terrain.innerHTML=TacticsFormationFloor.layer('tactical',patternPrefix);},{once:true});
    const clip='brief-face-'+phase;
    node(node(node(svg,'defs',{}),'clipPath',{id:clip}),'circle',{r:13});
    function token(kind,id,label,xy,art,rim,active=true) {
      if (!xy) return;
      const g=node(svg,'g',{'data-brief-unit':id,transform:'translate('+xy.join(' ')+')',opacity:active?1:.64});
      node(g,'title',{},label);
      node(g,'circle',{r:15,fill:'#192429',stroke:rim,'stroke-width':3});
      if (art) node(g,'image',{href:art,x:-13,y:-13,width:26,height:26,'clip-path':'url(#'+clip+')'});
      if (kind==='player' || ['boss','tail','wretch'].includes(id)) {
        const short=kind==='player' ? [...label.split('-')[0]].slice(0,4).join('') : label;
        node(g,'text',{x:0,y:xy[1]<45?30:-20,class:'fm-map-label'},short);
      }
      if (['boss','tail'].includes(id) || Object.hasOwn(template.frames[phase].facings,id)) {
        node(g,'path',{d:'M0 -24 L5.7 -16.2 L0 -18.3 L-5.7 -16.2 Z',
          transform:'rotate('+FormationCamera.angle(template,phase,id)+')',fill:rim,stroke:'#241f1b','stroke-width':1.2});
      }
      return g;
    }
    const tail=position('tail',phase);
    for (const id of groups) {
      const xy=position(id,phase);
      if (!xy) continue;
      const hot=id===phase, r=FormationScene.radius.soak;
      node(svg,'circle',{'data-brief-ring':id,cx:xy[0],cy:xy[1],r,fill:colors[id],'fill-opacity':hot ? 0.19 : 0.06,
        stroke:colors[id],'stroke-width':hot?4:2,'stroke-dasharray':hot?'none':'8 5'});
      const sign=tail && (tail[0]-480)*(xy[1]-tail[1])-(tail[1]-370)*(xy[0]-tail[0]);
      const side=Math.abs(sign)>1 ? (sign>0?' · 面尾右':' · 面尾左') : '';
      node(svg,'text',{x:xy[0],y:Math.max(22,xy[1]-r-7),class:'fm-map-label'},template.pieces[id].label+side);
    }
    for (const [id,piece] of Object.entries(template.pieces)) {
      if (groups.includes(id)) continue;
      const at=position(id,phase);
      if (!at || (piece.kind==='egg' && FormationEggs.pickedUp(template,assigned,id,phase,position))) continue;
      const tint=FormationArt.color(piece.kind);
      const radius=FormationScene.radius[piece.kind];
      if (radius) node(svg,'circle',{cx:at[0],cy:at[1],r:radius,fill:'none',stroke:tint,'stroke-width':2,'stroke-dasharray':'6 5'});
      token('scene',id,piece.label,at,FormationArt.href(piece.kind),tint);
    }
    const eggs=FormationEggs.offspring(template,assigned,phase,position);
    for (const [id,egg] of eggs) token('spawn',id,egg.kind==='viper'?'蝰蛇':'幼体',egg.at,FormationArt.href(egg.kind),FormationArt.color(egg.kind));
    const states=FormationEggs.resolve(template,assigned,TacticsFormation.steps.findIndex(([step])=>step===phase),position);
    for (const slot of template.slots) {
      const person=bySlot[slot.id];
      if (!person) continue;
      const art=FormationPalette.player(person);
      const g=token('player',slot.id,person.name,position(slot.id,phase),art.src,art.color,slot.impact===phase);
      if (!g) continue;
      g.dataset.briefPlayer=person.name;
      if (slot.impact!==phase) g.dataset.briefWaiting='';
      if (states.get(slot.id)?.kind==='carried') node(g,'image',{href:FormationArt.href('egg'),x:6,y:2,width:17,height:17});
    }
    return svg;
  }
  return { render };
})();
