/* P2: per-egg plans in the 960 × 740 full-room camera (north up).
   First-section egg centres and approach offsets are registered from the two
   guild reference images. The second section is a planning estimate from
   Method's Left/Right diagrams. Values can be overridden per frame. */
const FormationHalls = (() => {
  const halls = {
    west: {
      name:'左廊', sign:1, pot:[92,370], stairs:[244,370],
      first:[
        [173,201,-18,3], [227,192,-15,12], [222,166,-17,-8],
        [254,192,11,10], [274,149,-18,10], [267,120,-18,-16], [294,146,25,7]
      ],
      far:[309,78,14,20], near:[309,662,-15,-16],
      second:[[276,625,-15,-10],[291,607,12,-15]]
    },
    east: {
      name:'右廊', sign:-1, pot:[868,370], stairs:[716,370],
      first:[
        [770,213,18,1], [760,188,14,-12], [722,167,18,-12], [708,185,3,21],
        [703,150,6,-18], [691,170,-14,12], [667,125,7,-17], [656,151,-19,9]
      ],
      far:[641,80,-26,15], near:[641,660,17,-12],
      second:[[697,626,17,-8],[675,618,-15,-12]]
    }
  };
  const pieces={}, locations=new Map();
  function piece(prefix,key,kind,label,point,steps) {
    const id=prefix+key;
    pieces[id]=[kind,halls[prefix].name+label];
    locations.set(id,{point,steps});
  }
  for (const [prefix,hall] of Object.entries(halls)) {
    const all=['stairs','clutch','pot','nextEggs','large','deliver'];
    piece(prefix,'Pot','cauldron','大锅',hall.pot,all);
    piece(prefix,'Near','doomEgg','近蛋',hall.near,all.slice(0,-1));
    piece(prefix,'Far','doomEgg','远蛋',hall.far,all.slice(0,-1));
    piece(prefix,'Guard','guard','守卫',hall.stairs,['stairs','clutch']);
    // Keep the v5 clump handle available to maps that explicitly positioned it.
    piece(prefix,'Clutch','centralEgg','小蛋簇',null,[]);
    hall.first.forEach((p,i)=>piece(prefix,'Egg'+(i+1),'egg','小蛋 '+(i+1),p,['stairs','clutch']));
    hall.second.forEach((p,i)=>piece(prefix,'Return'+(i+1),'egg','次批小蛋 '+(i+1),p,['stairs','clutch','pot','nextEggs']));
  }
  function anchor(t,step,key) {
    const point=locations.get(key);
    if(!point?.steps.includes(step)) return null;
    if(key.endsWith('Guard') && step==='clutch'){
      const prefix=key.startsWith('west')?'west':'east';
      const egg=FormationScene.markAt(t,step,prefix+'Egg4');
      return egg && [egg[0]-halls[prefix].sign*14,egg[1]+29];
    }
    return point.point.slice(0,2);
  }
  // Keep job order after the user swaps two underlying assignments.
  // Prefer DPS. Save the tank and the returning far-egg healer for their later jobs.
  const dutyLists=new WeakMap();
  function smallEgg(roles,slot) {
    let duties=dutyLists.get(roles);
    if (!duties){
      duties={};
      for (const [g,hall] of Object.values(halls).entries()){
        const group=Object.entries(roles.halls).filter(([,r])=>r.g===g && r.kind!=='unknown');
        const priority=r=>r.kind==='melee'||r.kind==='ranged'?0:r.duty==='远蛋'?3:r.kind==='tank'?2:1;
        group.sort(([,a],[,b])=>priority(a)-priority(b) || a.n-b.n);
        group.slice(0,hall.first.length).forEach(([id],i)=>{duties[id]=i+1;});
      }
      dutyLists.set(roles,duties);
    }
    return duties[slot.id] || 0;
  }
  const bearings=['东','东南','南','西南','西','西北','北','东北'];
  function sideOf([x,y]){
    return bearings[(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8]+'侧';
  }
  function relation(t,step,slot,roles) {
    const r=roles.halls[slot.id];
    if(!r)return null;
    const prefix=r.g?'east':'west', hall=halls[prefix], sign=hall.sign, egg=smallEgg(roles,slot);
    const make=(key,offset,task)=>({target:prefix+key,offset,label:hall.name+' · '+task});
    const pick=(key,point,name)=>{
      const delta=point.slice(2);
      return make(key,delta,name+' · '+sideOf(delta)+'接蛋');
    };
    const supporting=(key,rank,task)=>{
      // From the entrance the safe floor is towards the wall. From the
      // first egg or the return eggs stay on the same arm, away from water.
      const offsets=[[13,0],[15,-16],[15,17],[31,0],[28,-21],[27,21],[42,-12],[42,14],[48,-28],[46,29]];
      const [x,y]=offsets[rank%offsets.length];
      return make(key,[-sign*x,y],task);
    };
    if(step==='stairs'){
      if(r.kind==='tank'||r.kind==='melee')return supporting('Guard',r.n,'到台阶接守卫');
      return supporting('Egg1',r.n,'首簇小蛋后侧输出与治疗');
    }
    if(step==='clutch'){
      if(egg)return pick('Egg'+egg,hall.first[egg-1],'小蛋 '+egg);
      if(r.kind==='tank')return supporting('Guard',0,'带守卫靠下一簇小蛋');
      return supporting('Egg1',r.n,'照看首簇，等守卫处理完毕');
    }
    const pot=(task)=>{
      // Use the accessible lip on the centre-platform side; keep lanes separate.
      const arc=[[38,-36],[29,-28],[21,-20],[17,-10],[17,0],[17,11],[22,21],[29,30],[37,37],[46,43]];
      const [x,y]=arc[r.n%arc.length];return make('Pot',[sign*x,y],task);
    };
    if(step==='pot')return pot(egg?'小蛋 '+egg+' · 持蛋到锅边，等齐同投':'锅边集合，集中清幼体');
    if(step==='nextEggs'){
      if(r.second)return pick('Return'+r.second,hall.second[r.second-1],'次批小蛋 '+r.second);
      if(r.duty==='远蛋')return pick('Far',hall.far,'远蛋 · 返回首段');
      if(r.duty==='近蛋')return make('Near',hall.near.slice(2),'近蛋 · 等两枚小蛋搬走再取');
      return supporting('Return1',r.n,'协助在次批小蛋处破盾');
    }
    if(step==='large'){
      if(r.duty==='远蛋')return pick('Far',hall.far,'远蛋');
      if(r.duty==='近蛋')return pick('Near',hall.near,'近蛋');
      return pot(r.second?'次批小蛋 '+r.second+' · 持蛋送锅':'锅边清幼体，等大蛋搬运人');
    }
    if(step==='deliver')return pot(r.duty?r.duty+' · 持蛋到锅边，配合同侧同时投放':'锅边待命，接新出的厄鳞');
    return null;
  }
  function carry(t,step,slot,roles){
    const r=roles.halls[slot.id], prefix=r.g?'east':'west';
    const first=smallEgg(roles,slot);
    const acquired=(phase,key)=>t.frames[phase].positions[slot.id]!==null &&
      FormationScene.markAt(t,phase,prefix+key);
    if(step==='pot' && first && acquired('clutch','Egg'+first))return 'egg';
    if(step==='large' && r.second && !r.duty && acquired('nextEggs','Return'+r.second))return 'egg';
    if(step==='deliver' && r.duty && acquired('large',r.duty==='近蛋'?'Near':'Far'))return 'doomEgg';
    return null;
  }
  return {pieces,anchor,relation,carry};
})();
