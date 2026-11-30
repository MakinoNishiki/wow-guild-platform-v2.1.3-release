/* The stage handout reads the same template, job allocation and edited positions as the board. */
const FormationHandout = (() => {
  const el=id=>document.getElementById(id);
  function node(tag,value,cls){
    const n=document.createElement(tag);if(value)n.textContent=value;if(cls)n.className=cls;return n;
  }
  function render(draft,formation,key,preset,state){
    const {template:t,assigned}=formation, chapter=FormationStages.chapters[key];
    const rows=t.slots, players=new Map(draft.people.map(p=>[p.name,p]));
    const bySlot=Object.fromEntries(rows.map(s=>[s.id,players.get(assigned[s.id])]));
    const roles=TacticsFormation.stageRoles(t,bySlot);
    const area=el('brief-map'),status=el('brief-status');
    const select=node('select'),field=node('label','查看步骤 ','brief-controls');
    field.append(select);const panel=node('div','','brief-position');
    let logReference=el('brief-log-reference');
    if(!logReference){
      logReference=node('div');logReference.id='brief-log-reference';area.after(logReference);
    }
    area.replaceChildren(field,panel);
    chapter.steps.forEach(([id,label])=>select.add(new Option(label,id)));
    const stepKey=preset+'|'+key, lastStep=FormationStages.selectedSteps.get(stepKey);
    if(chapter.steps.some(([id])=>id===lastStep))select.value=lastStep;
    const member=el('brief-member');
    member.replaceChildren(...draft.people.map(p=>new Option(p.name,p.name)));
    if(draft.people.some(p=>p.name===state.member))member.value=state.member;
    const memberSide=()=>{
      const slot=rows.find(s=>assigned[s.id]===member.value);
      return slot && roles.halls[slot.id].g===1?'east':'west';
    };
    let side=memberSide(),svg;
    const viewButtons=new Map();
    function frameMap(){
      if(key!=='halls'||!svg)return;
      svg.setAttribute('viewBox',FormationViewport.bounds(svg,roles.halls,side).join(' '));
      for(const [id,button] of viewButtons)button.setAttribute('aria-pressed',String(id===side));
    }
    if(key==='halls'){
      const tools=node('div','','brief-controls');tools.setAttribute('role','group');tools.setAttribute('aria-label','双廊视野');
      for(const [id,label] of [['west','左廊近景'],['east','右廊近景'],['all','双廊全图']]){
        const button=node('button',label);button.type='button';
        button.onclick=()=>{side=id;frameMap();};tools.append(button);viewButtons.set(id,button);
      }
      area.insertBefore(tools,panel);
    }
    const lineFor=(s,id)=>{
      const at=TacticsFormation.slotAt(t,id,s,bySlot,roles);
      const manual=t.frames[id].positions[s.id];
      const location=at ? (manual?' · 手调落点（横向 '+Math.round(at[0]/9.6)+'%，纵向 '+Math.round(at[1]/7.4)+'%）':'') : ' · 待摆位';
      return FormationStages.job(t,id,s,roles)+location;
    };
    function personal(){
      const s=rows.find(slot=>assigned[slot.id]===member.value);
      state.member=member.value;
      const notes=s?chapter.steps.map(([id,label])=>label+'　'+lineFor(s,id)):['待团长补位'];
      el('brief-personal').textContent=[member.value+' · '+chapter.name,...notes].join('\n');
      for(const n of panel.querySelectorAll('[data-brief-player]'))n.classList.toggle('brief-current-player',n.dataset.briefPlayer===member.value);
      svg?.focusAssignment?.(s?.id);
    }
    function show(){
      panel.replaceChildren();svg=BriefPosition.render(panel,formation,draft.people,select.value);frameMap();
      FormationLogReference.mount(logReference,key,select.value);
      const current=chapter.steps.find(([id])=>id===select.value);
      const notes=[FormationStages.instruction(t,current),FormationStages.summary(t,current[0],roles,bySlot)];
      const gaps=rows.filter(s=>!assigned[s.id]);if(gaps.length)notes.push('待补位 · '+gaps.map(s=>lineFor(s,current[0])).join('、'));
      el('brief-orders').replaceChildren(...notes.map(n=>node('li',n)));personal();
    }
    select.onchange=()=>{FormationStages.selectedSteps.set(stepKey,select.value);show();};
    member.onchange=()=>{side=memberSide();frameMap();personal();};show();status.textContent='';
    el('brief-copy').onclick=async()=>{
      try{await navigator.clipboard.writeText(el('brief-personal').textContent);status.textContent='已复制'+member.value+'的阶段作业。';}
      catch{const r=document.createRange();r.selectNodeContents(el('brief-personal'));const s=getSelection();s.removeAllRanges();s.addRange(r);status.textContent='已选中作业，可直接复制。';}
    };
    const save=el('brief-save');save.disabled=!formation.dirty;
    save.onclick=()=>{try{TacticsFormation.save(preset,formation,draft.people);save.disabled=true;status.textContent='本机方案已保存。';}catch(e){status.textContent=e.message;}};
    const download=el('brief-png');
    download.onclick=async()=>{
      const host=node('div','','brief-position');host.classList.add('fm-export-render');area.append(host);
      download.disabled=true;
      try{
        const canvas=document.createElement('canvas'),w=1540,col=748,mapHeight=col*740/960;
        const sides=key==='halls'?['west','east']:['all'];
        const band=Math.ceil(mapHeight)+106, groups=Math.ceil(chapter.steps.length*sides.length/2), listTop=86+groups*band;
        canvas.width=w;
        const ctx=canvas.getContext('2d');
        ctx.font='22px Microsoft YaHei,sans-serif';
        const rosterLines=rows.map(s=>{
          const jobs=[...new Set(chapter.steps.map(([id])=>FormationStages.job(t,id,s,roles)))];
          const lines=[];let line=assigned[s.id]||'待补位';
          for(const job of jobs){
            if(ctx.measureText(line+'　'+job).width>w-46){lines.push(line);line='　'+job;}
            else line+='　'+job;
          }
          return [...lines,line];
        });
        canvas.height=listTop+96+rosterLines.reduce((n,lines)=>n+lines.length*30+6,0);
        ctx.fillStyle='#131e22';ctx.fillRect(0,0,w,canvas.height);
        function write(txt,x,y,size=22,color='#e7e8db',width=w-36){ctx.fillStyle=color;ctx.font=size+'px Microsoft YaHei,sans-serif';ctx.fillText(txt,x,y,width);}
        write('魔兽管家　/　乌拉特克　·　'+chapter.name,20,48,34,'#e6c482');
        const pictures=new Map();
        for(const [i,step] of chapter.steps.entries()){
          host.replaceChildren();const svg=BriefPosition.render(host,formation,draft.people,step[0]);
          for(const [j,side] of sides.entries()){
            const pos=i*sides.length+j,x=15+(pos%2)*(col+12),y=86+Math.floor(pos/2)*band;
            const box=FormationViewport.bounds(svg,roles.halls,side);
            const img=await FormationImage.rasterize(svg,box.join(' '),pictures);
            const prefix={west:'左廊 · ',east:'右廊 · ',all:''}[side];
            write(prefix+step[1],x,y,25,'#f0cc80',col);
            ctx.drawImage(img,x,y+10,col,mapHeight);
            const chars=[...FormationStages.instruction(t,step)],cut=Math.min(34,chars.length);
            write(chars.slice(0,cut).join(''),x,y+mapHeight+37,19,'#e1e5dc',col);
            write(chars.slice(cut).join(''),x,y+mapHeight+63,19,'#e1e5dc',col);
          }
        }
        write('本团分工',20,listTop+24,27,'#f0cc80');
        let y=listTop+64;
        for(const lines of rosterLines){for(const line of lines){write(line,20,y);y+=30;}y+=6;}
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error();
        const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='乌拉特克-'+chapter.name+'-团队作业.png';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent='已导出本阶段全部步骤与团队分工。';
      }catch{status.textContent='生成失败，请检查地图和头像是否载入后重试。';}
      finally{host.remove();download.disabled=false;}
    };
  }
  return {render};
})();
