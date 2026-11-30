/* Editable Mythic Ula'tek assignments after the opening coil. Coordinates are
   planning anchors in the displayed camera, not measured player positions. */
const FormationStages = (() => {
  const selected = new Map(), selectedSteps=new Map();
  const chapters = {
    opening: {name:'P1 · 首轮盘卷', floor:'main'},
    repeat: {name:'P1 · 第二轮蛋', floor:'main', steps:[
      ['regroup','回近战进罩','躲过两波浪后回到畸体附近；新旧畸体交接，远近搬蛋人错开取蛋。'],
      ['collect','分区再取蛋','近战先取，远程出罩再取。落蛋位置随机，持蛋人之间留出超过 3 码。'],
      ['repeat1','盘卷第一击','面向本轮实际响尾，第一组带蛋进圈；另一组等待第二击。'],
      ['repeat2','盘卷第二击','第二组进另一侧圈破蛋，第一组撤出，留意仍在移动的腐蚀浪潮。'],
      ['rebubble','两击后进罩','全团靠畸体进罩，随后打易伤。转往双廊前确认自己的左右队。']]},
    halls: {name:'P2 · 双廊搬蛋',floor:'room',steps:[
      ['stairs','两侧接守卫','左右队分别过场。坦克在各自楼梯接守卫，近战跟坦，远程在第一批卵侧输出。'],
      ['clutch','破盾取小蛋','先破首簇的三个盾，近战随守卫转下一簇，远程留在首簇。按本团分工到编号蛋旁取蛋。'],
      ['pot','小蛋入锅','搬运人同侧保持间距，到锅边等齐再投小蛋，集中清幼体。'],
      ['nextEggs','第二段破盾','转入另一段。坦克带幼体到两枚小蛋旁破盾，坦克与一名输出各搬一枚。远蛋搬运人回上一段。'],
      ['large','远近大蛋','每侧两枚厄鳞之卵。远位回取上一段的大蛋，近位取本段大蛋。'],
      ['deliver','大蛋入锅','每侧两位大蛋搬运人到锅边交接，清理厄鳞后返回主平台。']]},
    slams: {name:'转阶段 · 八次分摊',floor:'main',steps:[
      ['ready','三组就位','三组先认起始位置，团长确认首击标记，按所选序列分摊。'],
      ...Array.from({length:8},(_,i)=>['slam'+(i+1),'第'+(i+1)+'击','按首击标记确定本击分摊组，其余两组提前就近候场。'])]},
    ascent: {name:'P3 · 四块碎台',floor:'broken',steps:[
      ['isle1','一台 · 接毒','第一组接毒，点名者由同组备用接替。出浪朝外，远处卵簇拉回集合点。'],
      ['isle2','二台 · 进罩','第二组接毒，坦克留在圈内。大团靠后进罩，接毒者在前侧，转火新出的尖啸者。'],
      ['isle3','三台 · 转火','本台无接毒。躲过浪潮，集中转火两只尖啸者。'],
      ['isle4','四台 · 收尾','第三组前出接毒，其余人在后方输出。按现场箭头朝外放浪。']]},
  };
  const phases = Object.values(chapters).flatMap(c=>c.steps || []);
  const chapterOf = id => Object.keys(chapters).find(k=>chapters[k].steps?.some(([s])=>s===id)) || 'opening';
  const marks = ['star','circle','diamond','triangle','moon','square','cross','skull'];
  // NSRT encounter 3492 / mythic, transitionPatterns and transitionGroupMarkers.
  const patterns = {
    star: [[1,3,6,8,4,2,7,5],[[1,2,8],[4,3,5],[7,6]]],
    cross: [[7,3,4,2,8,6,1,5],[[7,2,1],[3,8,5],[4,6]]],
    triangle: [[4,2,7,5,1,3,6,8],[[1,2,8],[4,3,5],[7,6]]],
  };
  const pieces = {
    shriekA:['screamer','一号尖啸者'],shriekB:['screamer','二号尖啸者'],clutchAdd:['slithering','本台滑行卵簇'],
    ...FormationHalls.pieces, ...FormationShards.pieces,
  };
  const groups = {repeat:['第一击','第二击','留守'],halls:['左廊','右廊'],slams:['一组','二组','三组'],ascent:['第一轮接毒','第二轮接毒','第三轮接毒']};
  const marksAt = {star:[337,140],circle:[619,140],diamond:[577,583],triangle:[390,589],moon:[665,488],square:[305,496],cross:[300,231],skull:[673,240]};
  function smash(t, id) {
    const [seq,sets]=patterns[t.stageOptions.pattern], index=Number(id.slice(4))-1;
    return {mark:marks[seq[index]-1], team:sets.findIndex(set=>set.includes(seq[index]))};
  }
  function spread(center,index,count,spacing=32) {
    if (!center) return null;
    const cols=Math.min(4,count);
    return FormationScene.offset(center,((index%cols)-(Math.min(cols,count-Math.floor(index/cols)*cols)-1)/2)*spacing,
      (Math.floor(index/cols)-(Math.ceil(count/cols)-1)/2)*spacing);
  }
  function anchor(t,id,key) {
    const chapter=chapterOf(id);
    if (chapter==='repeat') {
      const mapped={regroup:'bubble',collect:'shield',repeat1:'first',repeat2:'second',rebubble:'bubble'}[id];
      if (key==='boss'||key==='tail'||key==='wretch'||(key==='bubble' && mapped==='bubble')||
          (['first','second'].includes(key) && ['first','second'].includes(mapped))) {
        // A separate tail per round; derive the two estimated circles from this step's tail.
        const proxy={...t,side:t.stageOptions.side,frames:{...t.frames,[mapped]:t.frames[id]}};
        const originalTail=t.pieces.tail;
        if (originalTail?.at) proxy.pieces={...t.pieces,tail:{...originalTail,at:undefined}};
        return FormationScene.markAt(proxy,mapped,key);
      }
    }
    if (chapter==='halls') return FormationHalls.anchor(t,id,key);
    if (chapter==='slams' && marks.includes(key)) return marksAt[key];
    if (chapter==='ascent') return FormationShards.anchor(t,id,key);
    return null;
  }
  function assignments(t,people,roleOf,ranged) {
    const rows=t.slots.map(s=>{
      const spec=people[s.id]?.spec, role=roleOf(spec);
      return {id:s.id,spec,kind:role==='TANK'?'tank':role==='HEALER'?'heal':role?(ranged.test(spec)?'ranged':'melee'):'unknown'};
    });
    const result={repeat:Object.fromEntries(t.slots.map(s=>[s.id,s])),halls:{},slams:{},ascent:{}};
    function plan(chapter, capacities, preferred) {
      const teams=capacities.map(()=>[]);
      const left=new Set(rows);
      function take(i,kind) {
        const row=[...left].find(r=>r.kind===kind);
        if(row && teams[i].length<capacities[i]) {teams[i].push(row);left.delete(row);}
      }
      for(const [kind,order] of preferred) for(const team of order) take(team,kind);
      for(const row of left) {
        let i=0;for(let j=1;j<teams.length;j++) if(teams[j].length/capacities[j]<teams[i].length/capacities[i]) i=j;
        teams[i].push(row);
      }
      teams.forEach((team,g)=>team.forEach((r,n)=>{
        let duty='';
        if(chapter==='halls'){
          if(r===team.find(row=>row.kind==='heal')) duty='远蛋';
          if(r===team.find(row=>row.kind==='melee') || (!team.some(row=>row.kind==='melee') && r===team.find(row=>row.kind==='ranged'))) duty='近蛋';
        }
        const dps=team.filter(row=>row.kind==='melee'||row.kind==='ranged');
        const small=chapter==='halls'?dps.slice(0,3).indexOf(r):-1;
        const second=chapter==='halls'?(r===team.find(row=>row.kind==='tank')?1:r===dps[3]?2:0):0;
        result[chapter][r.id]={g,n,count:team.length,duty,kind:r.kind,small,second};
      }));
    }
    plan('halls',[10,10],[['tank',[0,1]],['heal',[0,1,0,1]],['melee',[0,1,0,1,0,1]],['ranged',[0,1,0,1,0,1]]]);
    plan('slams',[7,6,7],[['tank',[0,1]],['heal',[0,1,2,2]],['melee',[0,0,0,0,0]],['ranged',[1,1,1,1]]]);
    // A tank may take poison on both platform two and four. These are separate jobs.
    const priorities=[['ranged','ranged','ranged','ranged'],['tank','tank','melee','melee'],['tank','tank','heal','heal']];
    for(const [g,kinds] of priorities.entries()){
      const used=new Set();
      for(const [n,kind] of kinds.entries()){
        const r=rows.find(row=>row.kind===kind&&!used.has(row.id));if(!r)continue;
        used.add(r.id);
        (result.ascent[r.id] ||= []).push({g,n,duty:n===3?'备用':'接毒'});
      }
    }
    for(const key of Object.keys(result)){
      const auto={...result[key]};
      for(const r of rows) result[key][r.id]=auto[t.stageOptions.swaps[key]?.[r.id] || r.id];
    }
    const kinds=Object.fromEntries(rows.map(row=>[row.id,row.kind]));
    result.ascentKinds=Object.fromEntries(rows.map(row=>[row.id,kinds[t.stageOptions.swaps.ascent?.[row.id] || row.id]]));
    return result;
  }
  function job(t,step,slot,alloc) {
    const ch=chapterOf(step), a=alloc[ch]?.[slot.id];
    const link=relation(t,step,slot,alloc);
    if(link) return link.label;
    if(ch==='slams') {
      const [seq,sets]=patterns[t.stageOptions.pattern];
      return groups.slams[a.g]+' · '+seq.flatMap((mark,i)=>sets[a.g].includes(mark)?[(i+1)+'击'+FormationArt.label(marks[mark-1])]:[]).join('、');
    }
    if(ch==='halls'||ch==='ascent') return '待分配';
    const duty=alloc.repeat[slot.id];
    return duty.egg?FormationScene.sectorOf(duty).name+'搬蛋 · '+({first:'第一击',second:'第二击',hold:'留守'})[duty.impact]:({first:'第一击',second:'第二击',hold:'首领坦留守'})[duty.impact];
  }
  function position(t,id,s,people,alloc) {
    const ch=chapterOf(id), a=alloc[ch]?.[s.id];
    if(ch==='repeat'){
      s=alloc.repeat[s.id];
      if(id==='collect' && s.egg){
        const pair=t.slots.filter(v=>v.egg && v.sector===s.sector);
        return FormationScene.sectorOf(s).points[pair.indexOf(s)%2];
      }
      const phase={regroup:'bubble',collect:'pull',repeat1:'first',repeat2:'second',rebubble:'bubble'}[id];
      // Reuse the original geometry, but honour this round's draggable anchors.
      const copy={...t,side:t.stageOptions.side,frames:{...t.frames,[phase]:{...t.frames[id],positions:Object.fromEntries(Object.entries(t.frames[id].positions).filter(([unit])=>!/^p\d+$/.test(unit)))}}};
      const pieces={...t.pieces};
      if(pieces.tail?.at) pieces.tail={...pieces.tail,at:undefined};
      return TacticsFormation.slotAt({...copy,pieces},phase,s,people);
    }
    if(ch==='slams'){
      const [seq,sets]=patterns[t.stageOptions.pattern];
      const i=id==='ready'?0:Number(id.slice(4))-1;
      const mark=seq.slice(i).find(m=>sets[a.g].includes(m));
      const center=mark?FormationScene.markAt(t,id,marks[mark-1]):[480,365];
      return spread(center,a.n,a.count,44);
    }
    const link=relation(t,id,s,alloc);
    if (!link) return null;
    return FormationScene.offset(FormationScene.markAt(t,id,link.target),...link.offset);
  }
  function relation(t,step,slot,roles) {
    const chapter=chapterOf(step);
    if (chapter==='halls') return FormationHalls.relation(t,step,slot,roles);
    if (chapter==='ascent') return FormationShards.relation(t,step,slot,roles);
    return null;
  }
  function instruction(t,step){
    if (!/^slam\d+$/.test(step[0])) return step[2];
    const hit=smash(t,step[0]);
    return groups.slams[hit.team]+'到'+FormationArt.label(hit.mark)+'分摊。'+step[2];
  }
  function summary(t,id,alloc,people){
    const ch=chapterOf(id);
    if(ch==='halls'){
      const missing=[];
      const occupied=Object.entries(alloc.halls).filter(([slot])=>people[slot]);
      for(const [g,name] of groups.halls.entries()){
        const side=occupied.filter(([,row])=>row.g===g);
        if (!side.some(([,row])=>row.kind==='tank')) missing.push(name+'坦克');
        for(const task of ['近蛋','远蛋']) if(!side.some(([,row])=>row.duty===task)) missing.push(name+task);
      }
      const counts=groups.halls.map((name,g)=>name+' '+occupied.filter(([,row])=>row.g===g).length+'/10');
      return counts.join(' · ')+' · '+(missing.length?'待补位 '+missing.join('、'):'近蛋与远蛋各有专人。');
    }
    if(ch==='ascent'){
      if(id==='isle3') return '本台转火两只尖啸者。';
      const g={isle1:0,isle2:1,isle4:2}[id], jobs=Object.entries(alloc.ascent).filter(([slot])=>people[slot]).flatMap(([,jobs])=>jobs || []).filter(a=>a.g===g);
      return '接毒 '+jobs.filter(a=>a.duty==='接毒').length+'/3 · 备用 '+jobs.filter(a=>a.duty==='备用').length+'/1 · 实战点名时启用备用。';
    }
    return ch==='repeat'?'按四区搜蛋，响尾方向由团长指定。':'三组轮换 · 根据实战首击选择预演分支。';
  }
  function options(){return {pattern:'star',side:'east',tiles:['nw','ne','se','sw'],swaps:{}};}
  function carry(t,id,s,roles) {
    const ch=chapterOf(id);
    if(ch==='repeat'){
      const duty=roles.repeat[s.id];
      if(duty.egg && (id==='collect'||id==='repeat1'&&duty.impact==='second'))return 'egg';
    }
    if(ch==='halls') return FormationHalls.carry(t,id,s,roles);
    return null;
  }
  function validate(o,slots){
    if(!o || !Object.hasOwn(patterns,o.pattern)||!['east','west'].includes(o.side)||!Array.isArray(o.tiles)||o.tiles.length!==4||
      !o.tiles.every(q=>['nw','ne','se','sw'].includes(q))||!o.swaps||typeof o.swaps!=='object'||Array.isArray(o.swaps)) throw Error('阶段模板设置无效。');
    for(const [key,swap] of Object.entries(o.swaps)){
      if(!Object.hasOwn(groups,key)||!swap||typeof swap!=='object'||Array.isArray(swap)||
        Object.entries(swap).some(([a,b])=>!slots.includes(a)||!slots.includes(b))||
        new Set(slots.map(id=>swap[id] || id)).size!==slots.length) throw Error('阶段职责对调记录无效。');
    }
    return {pattern:o.pattern,side:o.side,tiles:[...o.tiles],swaps:structuredClone(o.swaps)};
  }
  return {selected,selectedSteps,chapters,phases,chapterOf,pieces,groups,patterns,marks,smash,anchor,assignments,position,job,options,validate,instruction,summary,carry,relation};
})();
