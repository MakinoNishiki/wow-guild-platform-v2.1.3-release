/* Mythic Ula'tek, P3. Local default anchors are readings of the four Method/Raidstrats
   platform diagrams against the RaidPlan orthographic floor. Individual positions,
   taunt destinations and the three bite markers are editable pre-pull assignments. */
const FormationShards = (() => {
  const quadrants = ['nw', 'ne', 'se', 'sw'];
  const stepIndex = step => ['isle1', 'isle2', 'isle3', 'isle4'].indexOf(step);
  const pieces = {
    shardRally: ['moon', '大团集合'],
    shardBite1: ['star', '接毒一位'],
    shardBite2: ['diamond', '接毒二位'],
    shardBite3: ['triangle', '接毒三位'],
  };
  const biteKeys = ['shardBite1', 'shardBite2', 'shardBite3'];
  const numbers = ['一', '二', '三'];
  const biteGroup = [0, 1, null, 2];
  // Canonical north-west camera (map crop 113,-12,270,208). Rotate in world
  // space, then crop to the actual tile. This preserves left/right while facing
  // the boss, including when the raid leader changes the destination quadrant.
  const defaults = [
    {boss:[335,235], shardRally:[522,417], clutchAdd:[601,337], bite:[275,545]},
    {boss:[312,229], wretch:[474,367], rallyFromBubble:[30,61], biteFromBubble:[18,-73]},
    {boss:[346,276], wretch:[519,469], rallyFromBubble:[48,44]},
    {boss:[297,220], shardRally:[526,473], bite:[386,327]},
  ];
  function rotate(x,y,turns) {
    return [[x,y],[-y,x],[-x,-y],[y,-x]][turns];
  }
  function point(tile, p) {
    const [x,y]=rotate(113+p[0]*270/960-325,-12+p[1]*208/740-182,quadrants.indexOf(tile));
    const cropX=tile.endsWith('e')?267:113, cropY=tile.startsWith('s')?168:-12;
    return [(325+x-cropX)*960/270,(182+y-cropY)*740/208];
  }
  function vector(tile,offset) {
    const [x,y]=rotate(offset[0]*270/960,offset[1]*208/740,quadrants.indexOf(tile));
    return [x*960/270,y*740/208];
  }
  function anchor(t,step,key) {
    const index=stepIndex(step);
    if(index<0) return null;
    const tile=t.stageOptions.tiles[index], row=defaults[index];
    if(Object.hasOwn(row,key) && ['boss','wretch','clutchAdd','shardRally'].includes(key)) return point(tile,row[key]);
    const relative=(parent,offset)=>FormationScene.offset(FormationScene.markAt(t,step,parent),...vector(tile,offset));
    if((index===1 || index===2) && key==='bubble') return FormationScene.markAt(t,step,'wretch');
    if(key==='shardRally' && row.rallyFromBubble) return relative('bubble',row.rallyFromBubble);
    if(key==='shriekA' && index===1) return relative('bubble',[-78,24]);
    if(key==='shriekA' && index===2) return relative('bubble',[-76,-36]);
    if(key==='shriekB' && index===2) return relative('bubble',[45,-76]);
    const n=biteKeys.indexOf(key);
    if(n<0 || biteGroup[index]===null) return null;
    const center=row.bite || row.biteFromBubble;
    // Slight separation inside the same designated area so each assignment has a
    // visible marker. These are not fixed spawn positions or three spell radii.
    const offsets=[[-36,24],[0,-13],[35,-29]];
    const p=[center[0]+offsets[n][0],center[1]+offsets[n][1]];
    return row.bite ? point(tile,p) : relative('bubble',p);
  }
  function relation(t,step,slot,roles) {
    const index=stepIndex(step);
    if(index<0) return null;
    const tile=t.stageOptions.tiles[index], swap=t.stageOptions.swaps.ascent || {};
    const rank=s=>Number((swap[s.id] || s.id).slice(1));
    const ordered=t.slots.slice().sort((a,b)=>rank(a)-rank(b));
    const kind=s=>roles.ascentKinds[s.id];
    const bite=s=>roles.ascent[s.id]?.find(job=>job.g===biteGroup[index]);
    function bind(target,offset,label) { return {target,offset:vector(tile,offset),label}; }
    if(index===2) {
      const family=s=>({tank:'tank',melee:'melee',ranged:'back',heal:'back',unknown:'back'})[kind(s)] || 'back';
      const peers=ordered.filter(s=>family(s)===family(slot));
      const n=peers.findIndex(s=>s.id===slot.id), add=n%2, row=Math.floor(n/2);
      const target=add?'shriekB':'shriekA', enemy=(add?'二':'一')+'号尖啸者';
      if(family(slot)==='tank') return bind(target,[-19,-24],'在'+enemy+'外侧接怪，拉到本台泡罩内');
      if(family(slot)==='melee') {
        const angle=(row+0.5)*Math.PI/Math.ceil(peers.length/2);
        return bind(target,[Math.cos(angle)*45,Math.sin(angle)*36+10],'贴'+enemy+'内侧转火');
      }
      // Place both ranged groups behind their own target, further towards the
      // shared safe area. Offsets rotate with the platform when the branch changes.
      const back=add?[0,116]:[-3,97];
      const cols=3, dx=(row%cols-1)*39, dy=(Math.floor(row/cols)-.5)*35;
      return bind(target,[back[0]+dx,back[1]+dy],kind(slot)==='heal'?'在'+enemy+'后方进罩照看本组':'在'+enemy+'后方进罩转火');
    }
    const job=bite(slot);
    if(job?.duty==='接毒') {
      const where=['外侧角','罩内前侧','','靠首领的前沿'][index];
      return bind(biteKeys[job.n],[15,21],where+' · 接毒'+numbers[job.n]+'位；面向台外放浪');
    }
    if(job?.duty==='备用') return bind('shardRally',index===1?[-89,-62]:[-92,-38],'大团前侧备用 · 正选被点名时接替其接毒位');
    if(index===0 && kind(slot)==='tank') {
      const tanks=ordered.filter(s=>kind(s)==='tank'), n=tanks.findIndex(s=>s.id===slot.id);
      return bind('clutchAdd',n===0?[13,-37]:[30,13], '靠本台卵簇，配合将远台卵簇拉到大团集合点');
    }
    const stack=ordered.filter(s=>!bite(s) && !(index===0 && kind(s)==='tank'));
    // Inside the shared membrane, front / rear is relative to Ul'atek. The
    // incoming add and the three forward bite markers keep their own spaces.
    if(index===1) {
      const depth={tank:0,melee:1,ranged:2,heal:3};
      stack.sort((a,b)=>(depth[kind(a)]??3)-(depth[kind(b)]??3));
    }
    const n=stack.findIndex(s=>s.id===slot.id);
    // Readability fan for people sharing a stack. Five columns fit within the
    // rear sector of the calibrated ten-yard membrane on platform two.
    const rows=Math.ceil(stack.length/5), row=Math.floor(n/5), width=Math.min(5,stack.length-row*5);
    const along=(n%5-(width-1)/2)*(index===1?42:41), back=(row-(rows-1)/2)*(index===1?38:35);
    const offset=[along*.75+back*.66, -along*.66+back*.75];
    const jobText=['集合点控住拉来的卵簇，避开前侧接毒区','泡罩内靠后集合，给前侧接毒者留位','','中部集合，前组留在安全点后大团后撤'][index];
    return bind('shardRally',offset,jobText);
  }
  function overview(t,step) {
    const index=stepIndex(step);
    if(index<0) return '';
    const tile=t.stageOptions.tiles[index], active=quadrants.indexOf(tile);
    // A route can be edited before the other stops are known. Only distinct
    // earlier tiles can be labeled as collapsed; fill other sites as provisional.
    const previous=t.stageOptions.tiles.slice(0,index).filter((q,i,a)=>q!==tile && a.indexOf(q)===i);
    const x=tile.endsWith('e')?744:6, y=tile.startsWith('s')?575:7;
    const tiles=quadrants.map((q,i)=>{
      const current=i===active, old=previous.includes(q);
      const label=current?'本台':index===3?'已过':old?'尖啸者':'远卵簇';
      const color=current?'#f1c675':old?'#c8b9e8':'#b6c78a';
      const px=i===0 || i===3?72:142, py=i<2?41:87;
      const path='M-31 5L-10 -17H28V8L9 17H-31Z';
      return '<g transform="translate('+px+' '+py+')"><path d="'+path+'" transform="rotate('+(90*i)+')" fill="'+(current?'#514632':'#283c38')+'" stroke="'+color+'" stroke-width="1.3"/>'+
        '<text y="4" text-anchor="middle" fill="'+color+'" font-size="12" stroke="#152127" paint-order="stroke" stroke-width="2">'+label+'</text></g>';
    }).join('');
    const note=['三处远卵簇 → 拉到本台集合点','上一台尖啸者 → 嘲讽到罩内','前两台尖啸者 → 嘲讽到本台','本台前沿接毒 · 全团中部候场'][index];
    return '<g data-shard-overview="" pointer-events="none" transform="translate('+x+' '+y+')" aria-label="四台方位预案">'+
      '<rect width="209" height="147" rx="5" fill="#142126" fill-opacity=".94" stroke="#6e7764"/>'+
      '<g font-family="Microsoft YaHei, sans-serif"><text x="10" y="18" fill="#ead8ab" font-size="13">四台方位 · 起始位置</text>'+tiles+
      '<text x="104" y="137" text-anchor="middle" fill="#d7ddd3" font-size="12">'+note+'</text></g></g>';
  }
  return {pieces,anchor,relation,overview};
})();
