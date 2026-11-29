/* Replay the authored keyframes from the beginning on every seek. A line drawn
   between two edited spots is not a measured player path or a collision. */
const FormationEggs = (() => {
  const svg = 'http://www.w3.org/2000/svg';
  const phases = TacticsFormation.steps.map(([id])=>id);
  const pickup = phases.indexOf('pickup');
  const first = phases.indexOf('first'), second = phases.indexOf('second');
  const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
  const threshold = 3*FormationScene.yard;
  // Snap tolerance for a diagram dot, not a spell range from the journal.
  const pickupTolerance = 10;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function atEgg(slot,positionAt) {
    const egg=positionAt(slot.egg,'pickup'), player=positionAt(slot.id,'pickup');
    return !!(egg && player && distance(egg,player)<=pickupTolerance);
  }
  function pickedUp(t,assigned,egg,phase,positionAt) {
    if (phases.indexOf(phase)<pickup || t.pieces[egg]?.kind!=='egg') return false;
    const owner=t.slots.find(s=>s.egg===egg);
    return !!(owner && assigned[owner.id] && atEgg(owner,positionAt));
  }

  function node(parent,tag,attrs,text) {
    const n=document.createElementNS(svg,tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if (text) n.textContent=text;
    parent.append(n);
    return n;
  }
  function text(parent,x,y,value,size=12,fill='#f3edde') {
    return node(parent,'text',{x,y,'text-anchor':'middle',fill,stroke:'#0f191c','stroke-width':3,
      'stroke-linejoin':'round','paint-order':'stroke','font-size':size,'font-weight':'bold'},value);
  }
  function setVisible(n,visible) { n.style.display=visible?'':'none'; }
  function at(n,point) { n.setAttribute('transform','translate('+point.join(' ')+')'); }

  function resolve(t,assigned,index,positionAt) {
    const eggs=t.slots.filter(s=>s.egg && assigned[s.id] && t.pieces[s.egg]?.kind==='egg');
    const state=new Map();
    for (let i=pickup;i<=Math.min(index,phases.length-1);i++) {
      const phase=phases[i];
      const active=[];
      for (const slot of eggs) {
        const spot=positionAt(slot.id,phase);
        if (!spot) continue;
        if (i===pickup && atEgg(slot,positionAt)) state.set(slot.id,{kind:'carried'});
        if (state.get(slot.id)?.kind==='carried') active.push({slot,spot});
      }
      const collided=new Set();
      for (let a=0;a<active.length;a++) for (let b=a+1;b<active.length;b++) {
        if (distance(active[a].spot,active[b].spot)<=threshold) {
          collided.add(active[a].slot.id);
          collided.add(active[b].slot.id);
        }
      }
      const impact=(i===first || i===second) && positionAt(phase,phase);
      for (const {slot,spot} of active) {
        if (collided.has(slot.id)) state.set(slot.id,{kind:'viper',at:spot,phase});
        else if (impact && distance(spot,impact)<=FormationScene.radius.soak) state.set(slot.id,{kind:'hatchling',at:spot,phase});
      }
    }
    return state;
  }

  function offspringPosition(t,id,phase,state) {
    const positions=t.frames[phase].positions;
    if (Object.hasOwn(positions,id)) return positions[id];
    return FormationScene.offset(state.at,18,-23);
  }
  function offspring(t,assigned,phase,positionAt) {
    const result=new Map(), states=resolve(t,assigned,phases.indexOf(phase),positionAt);
    for (const s of t.slots) {
      const state=states.get(s.id);
      if (!state || state.kind==='carried') continue;
      const id=FormationScene.offspringId(s.egg);
      const label=FormationArt.label(state.kind)+' · '+t.pieces[s.egg].label;
      result.set(id,{kind:state.kind,label,owner:assigned[s.id],egg:s.egg,at:offspringPosition(t,id,phase,state)});
    }
    return result;
  }

  function create(board,t,assigned) {
    const backdrop = node(board,'g',{'data-egg-layer':'regions','pointer-events':'none'});
    board.querySelector('#fm-terrain').after(backdrop);
    const hud = node(board,'g',{'data-egg-layer':'states','pointer-events':'none'});
    const zones=node(backdrop,'g',{'data-egg-zones':''});
    node(zones,'path',{d:'M246 136L714 604M714 136L246 604',fill:'none',stroke:'#f0dec0','stroke-width':2,
      opacity:'.76','stroke-dasharray':'11 6'});
    const zoneLabels=[[323,118],[779,374],[480,650],[184,374]];
    FormationScene.sectors.forEach((sector,i)=>{
      const count=t.slots.filter(s=>s.egg && assigned[s.id] && s.sector===sector.key).length;
      text(zones,...zoneLabels[i],sector.name+' · '+count+'人',16);
    });
    const bars = new Map();
    for (const [id,p] of Object.entries(t.pieces)) {
      if (p.kind!=='egg') continue;
      const g=node(hud,'g',{'data-egg-bars':id});
      node(g,'rect',{x:-23,y:-35,width:46,height:12,rx:2,fill:'#171e22',stroke:'#706644'});
      node(g,'rect',{x:-21,y:-28,width:42,height:3,fill:'#76bd76'});
      const shield=node(g,'rect',{x:-21,y:-33,width:42,height:4,fill:'#a1dfee'});
      bars.set(id,{g,shield});
    }
    const womb=node(hud,'g',{'data-womb':''});
    const shell=node(womb,'g',{'data-womb-shield':''});
    node(shell,'ellipse',{cx:0,cy:0,rx:26,ry:29,fill:'#9ccd42','fill-opacity':.16,stroke:'#bdd76f','stroke-width':2.5});
    node(shell,'path',{d:'M-18 10Q-25 -14 -8 -24M11 -23Q25 -14 23 2',fill:'none',stroke:'#e3f6aa','stroke-width':2,'stroke-linecap':'round'});
    const fractures=node(womb,'path',{'data-womb-fracture':'',d:'M-7 -27l-2 8 7 7-5 9m27 -11-8 4 3 8-7 8',fill:'none',stroke:'#efffc6','stroke-width':2.5,'stroke-linecap':'round'});
    const wombText=text(womb,0,-33,'剧毒母体',13,'#c7e88c');
    node(womb,'rect',{x:-27,y:-29,width:54,height:5,rx:2,fill:'#16211b',stroke:'#938260'});
    const cast=node(womb,'rect',{x:-26,y:-28,width:52,height:3,fill:'#a5ca67'});
    const entries=new Map();
    for (const s of t.slots) {
      if (!s.egg || !assigned[s.id] || !t.pieces[s.egg]) continue;
      const carrier=node(hud,'g',{'data-egg-owner':s.id,'data-egg-id':s.egg});
      const radius=node(backdrop,'circle',{'data-carrier-radius':s.id,r:threshold/2,fill:'#a3d76c','fill-opacity':'.13',stroke:'#b2dd77','stroke-width':2});
      node(carrier,'circle',{cx:16,cy:6,r:12,fill:'#3f3829',stroke:'#fff1a6','stroke-width':2});
      const clipId='fm-carry-clip-'+s.id;
      node(node(node(carrier,'defs',{}),'clipPath',{id:clipId}),'circle',{cx:16,cy:6,r:10});
      node(carrier,'image',{x:6,y:-4,width:20,height:20,href:FormationArt.href('egg'),'clip-path':'url(#'+clipId+')'});
      const child=FormationScene.offspringId(s.egg);
      const add=node(hud,'g',{'data-egg-outcome':s.id,'data-unit':child,'pointer-events':'all','class':'fm-map-unit'});
      const title=node(add,'title',{});
      node(add,'circle',{r:18,'class':'fm-hit'});
      const border=node(add,'circle',{r:13,fill:'#221d19',stroke:'#e8be78','stroke-width':2});
      const addClip='fm-spawn-clip-'+s.id;
      node(node(node(add,'defs',{}),'clipPath',{id:addClip}),'circle',{r:12});
      const image=node(add,'image',{x:-12,y:-12,width:24,height:24,href:FormationArt.href('hatchling'),'clip-path':'url(#'+addClip+')'});
      const name=text(add,0,24,'幼体',11);
      entries.set(s.id,{carrier,radius,add,border,image,name,title,child,egg:s.egg});
    }
    const notice=text(hud,480,710,'',16,'#ffb58f');
    notice.setAttribute('data-egg-feedback','');
    function paint(cursor,positionAt) {
      const index=Math.floor(cursor), phase=phases[index];
      const frac=cursor-index;
      const blend=reduced.matches?Number(frac>=.5):frac*frac*(3-2*frac);
      const interp=id=>{
        const p=positionAt(id,phase);
        const q=positionAt(id,phases[Math.min(index+1,phases.length-1)]);
        return p && q ? p.map((v,i)=>v+(q[i]-v)*blend) : p || q;
      };
      setVisible(zones,index<pickup && !t.frames[phase].blank && entries.size>0);
      for (const [id,{g,shield}] of bars) {
        const p=positionAt(id,'shield');
        const visible=!!p && cursor>0 && cursor<pickup;
        setVisible(g,visible);
        if (visible) {
          at(g,p); g.style.opacity=Math.min(1,cursor);
          shield.setAttribute('width',42*Math.max(0,Math.min(1,pickup-cursor)));
        }
      }
      const wombPos=interp('wretch');
      setVisible(womb,!!wombPos && index<=pickup && !t.frames[phase].blank);
      if (wombPos && index<=pickup) {
        at(womb,wombPos);
        const opening=Math.max(0,Math.min(1,(cursor-pickup)*3));
        shell.style.opacity=1-opening;
        fractures.style.opacity=opening>0 ? 1-opening : 0;
        wombText.textContent=opening>=1?'畸体苏醒':'剧毒母体';
        cast.setAttribute('width',52*(1-Math.min(1,cursor/(pickup+1/3))));
      }
      const states=resolve(t,assigned,index,positionAt);
      let carrying=0,normal=0,vipers=0;
      for (const [id,entry] of entries) {
        const state=states.get(id);
        const spot=interp(id);
        const held=state?.kind==='carried' && !!spot;
        const spawned=state?.kind==='viper'||state?.kind==='hatchling';
        setVisible(entry.carrier,held); setVisible(entry.radius,held);
        const here=spawned && offspringPosition(t,entry.child,phase,state);
        setVisible(entry.add,!!here);
        if (held) {
          carrying++;
          at(entry.carrier,spot);
          entry.radius.setAttribute('cx',spot[0]); entry.radius.setAttribute('cy',spot[1]);
        }
        if (spawned) {
          const viper=state.kind==='viper';
          if (viper) vipers++; else normal++;
          if (here) {
            const nextPhase=phases[Math.min(index+1,phases.length-1)];
            const next=offspringPosition(t,entry.child,nextPhase,state);
            at(entry.add,next ? here.map((v,i)=>v+(next[i]-v)*blend) : here);
          }
          if (entry.add.dataset.outcome!==state.kind) {
            entry.add.dataset.outcome=state.kind;
            entry.image.setAttribute('href',FormationArt.href(state.kind));
            entry.border.setAttribute('stroke',viper?'#fa817b':'#e8be78');
            entry.name.textContent=viper?'蝰蛇':'幼体';
            entry.title.textContent=FormationArt.label(state.kind)+' · '+t.pieces[entry.egg].label+' · 可拖动';
          }
        }
      }
      let info='';
      if (vipers) info='3 码内碰撞 · 疫鳞蝰蛇 '+vipers+' 只';
      if (normal || (index>=first && carrying)) info+=(info?'　':'')+'盘卷破蛋 '+normal+'　仍在携带 '+carrying;
      if (index===pickup && !vipers && carrying) info='搬运 '+carrying+' 枚 · 持蛋人间距大于 3 码';
      const missed=index>=pickup ? [...entries.keys()].filter(id=>!states.has(id)).length : 0;
      if (missed) info+=(info?'　':'')+missed+' 人未拾蛋 · 拾取步将人放在蛋上';
      notice.textContent=info;
      setVisible(notice,!!info);
      hud.dataset.carried=String(carrying);
      hud.dataset.hatchlings=String(normal);
      hud.dataset.vipers=String(vipers);
    }
    return paint;
  }
  return {create,resolve,pickedUp,offspring};
})();
