/* Read-only observations beside the editable formation. One sample per actor,
   fight and mechanic. Counts in different cells can share the same fight. */
const FormationLogReference = (() => {
  const roles = {all:'全团',tank:'坦克',heal:'治疗',melee:'近战输出',ranged:'远程输出'};
  const mounted = new WeakMap();
  const percent = (part,total) => total ? (100*part/total).toFixed(1)+'%' : '—';
  function element(tag, label, cls) {
    const n=document.createElement(tag);
    if(label) n.textContent=label;
    if(cls) n.className=cls;
    return n;
  }
  function field(parent, title, entries) {
    const label=element('label',title+' '), select=element('select');
    select.setAttribute('aria-label',title);
    for(const [key,name] of entries) select.add(new Option(name,key));
    label.append(select); parent.append(label);
    return select;
  }
  function countRole(roster, role) {
    return role==='all' ? Object.values(roster).reduce((sum,n)=>sum+n,0) : (roster[role] || 0);
  }
  function statistics(fights, key, role, size) {
    const cells=new Map();
    let expected=0, observed=0, observedFights=0, eligibleFights=0, tagged=0, west=0,east=0,split=0;
    for(const fight of fights) {
      const eligible=countRole(fight.roster,role);
      if(!eligible) continue;
      expected+=eligible;
      eligibleFights++;
      const sample=fight.samples[key];
      if(!sample) continue;
      tagged++;
      const points=sample.points.filter(p=>(role==='all'||p[0]===role) && Number.isFinite(p[1]) && Number.isFinite(p[2]));
      if(points.length) observedFights++;
      const visited=new Set();
      let left=0,right=0;
      for(const [,x,y] of points) {
        const col=Math.floor(x/size), row=Math.floor(y/size), cell=col+','+row;
        if(!cells.has(cell)) cells.set(cell,{col,row,people:0,fights:0});
        cells.get(cell).people++;
        if(!visited.has(cell)) cells.get(cell).fights++;
        visited.add(cell);observed++;
        if(x<0)left++;
        if(x>0)right++;
      }
      west+=left;east+=right;
      if(left===10 && right===10)split++;
    }
    return {cells,expected,observed,observedFights,eligibleFights,tagged,west,east,split};
  }
  const svgNS='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs,value) {
    const n=document.createElementNS(svgNS,tag);
    for(const [key,val] of Object.entries(attrs)) n.setAttribute(key,val);
    if(value!==undefined)n.textContent=value;
    return n;
  }
  // Full-room orthographic source covers 185 vertical yards in 538 board units.
  // Its origin is the centre of the original platform, east right, north up.
  function hallCell(cell) {
    const yard=538/185;
    return {x:480+cell.col*8*yard,y:370-(cell.row+1)*8*yard,size:8*yard};
  }
  function decorateBoard(board,phase) {
    const old=board.querySelector('[data-log-overlay]');
    old?.remove();
    const host=document.getElementById('fm-log-reference');
    const ref=mounted.get(host);
    if(phase!=='clutch'||ref?.step!==phase||!ref.overlay.checked||!ref.heat) return;
    const group=svgNode('g',{'data-log-overlay':'clutch','pointer-events':'none','aria-label':'首次卵盾消失时的击杀站位分布'});
    for(const cell of ref.heat.cells){
      const r=hallCell(cell);
      const selected=ref.selected===cell;
      group.append(svgNode('rect',{x:r.x,y:r.y,width:r.size,height:r.size,fill:'#ffb947','fill-opacity':.15+.55*cell[ref.measure.value]/ref.heat.max,stroke:selected?'#fff':'#f8d48d','stroke-width':selected?2.5:1}));
    }
    board.querySelector('#fm-terrain')?.after(group);
  }
  function worldGrid(chart, frame, bounds, cellSize) {
    const [xmin,ymin,xmax,ymax]=bounds;
    const scale=Math.min(660/(xmax-xmin),340/(ymax-ymin));
    const left=(720-(xmax-xmin)*scale)/2, top=16;
    const px=x=>left+(x-xmin)*scale, py=y=>top+(ymax-y)*scale;
    const bottom=py(ymin);
    chart.setAttribute('viewBox','0 0 720 '+(bottom+52));
    chart.append(svgNode('rect',{x:left,y:top,width:px(xmax)-left,height:bottom-top,fill:'#19272a'}));
    const tick=[4,8,12,20,40,80,160,320].find(n=>n*scale>=48) || 640;
    for(let x=Math.ceil(xmin/tick)*tick;x<=xmax;x+=tick) {
      chart.append(svgNode('line',{x1:px(x),x2:px(x),y1:top,y2:bottom,class:'fm-log-grid'}));
      chart.append(svgNode('text',{x:px(x),y:bottom+15,'text-anchor':'middle',class:'fm-log-tick'},x));
    }
    for(let y=Math.ceil(ymin/tick)*tick;y<=ymax;y+=tick) {
      chart.append(svgNode('line',{x1:left,x2:px(xmax),y1:py(y),y2:py(y),class:'fm-log-grid'}));
      chart.append(svgNode('text',{x:left-4,y:py(y)+4,'text-anchor':'end',class:'fm-log-tick'},y));
    }
    chart.append(svgNode('text',{x:360,y:bottom+36,'text-anchor':'middle',class:'fm-log-tick'},frame.axisX+' →（码）'));
    const rect=c=>({x:px(c.col*cellSize),y:py((c.row+1)*cellSize),size:scale*cellSize});
    return {rect,px,py};
  }
  function mount(host,chapter,step) {
    const data=window.FormationLogSamples;
    const keys=Object.keys(data?.frames || {}).filter(k=>FormationStages.chapterOf(k)===chapter);
    if(!keys.length){host.hidden=true; mounted.delete(host); host.replaceChildren(); return;}
    host.hidden=false;
    const previous=mounted.get(host);
    if(previous?.step===step && previous.chapter===chapter) return;
    const open=previous?.box.open ?? (new URLSearchParams(location.search).get('reference')==='1');
    const box=element('details',null,'fm-log'), summary=element('summary','看公开击杀怎么站');
    box.open=open;
    const body=element('div',null,'fm-log-body'), controls=element('div',null,'fm-log-controls');
    const frames=keys.map(k=>[k,data.frames[k].label]);
    const frameSelect=field(controls,'机制时刻',frames);
    const roleOptions=Object.entries(roles);
    if(data.fights.some(f=>f.roster.unknown>0)) roleOptions.push(['unknown','职责待确认']);
    const role=field(controls,'职责',roleOptions);
    const measure=field(controls,'着色依据',[['people','站位人次'],['fights','出现的击杀场数']]);
    const overlay=element('input');overlay.type='checkbox';
    const toggle=element('label','');toggle.className='fm-log-overlay-toggle';toggle.append(overlay,'叠到上方站位图');
    if(host.id==='fm-log-reference' && step==='clutch') controls.append(toggle);
    overlay.checked=previous?.overlay.checked ?? open;
    if(keys.includes(step)) frameSelect.value=step;
    else {
      frameSelect.add(new Option('本步骤暂无取样',''),0);
      frameSelect.value='';
    }
    role.value=previous?.role.value || 'all';
    measure.value=previous?.measure.value || 'people';
    const headline=element('p',null,'fm-log-count'), chart=document.createElementNS(svgNS,'svg');
    chart.classList.add('fm-log-chart');
    chart.setAttribute('aria-label','站位分布，选择着色方格可查看人数及场数');
    const detail=element('p',null,'fm-log-selection'); detail.setAttribute('aria-live','polite');
    const scope=element('p',null,'fm-log-scope');
    const sources=element('details',null,'fm-log-sources'), sourceTitle=element('summary','查看取样方法和原始回放');
    sources.append(sourceTitle);
    const method=element('p'); sources.append(method);
    const reportList=element('ul');sources.append(reportList);
    body.append(controls,headline,chart,detail,scope,sources);
    box.append(summary,body);host.replaceChildren(box);
    const ref={chapter,step,box,role,measure,overlay,heat:null};
    mounted.set(host,ref);
    const syncBoard=()=>{if(host.id==='fm-log-reference') decorateBoard(document.getElementById('fm-board'),step);};
    overlay.onchange=syncBoard;
    function draw() {
      const key=frameSelect.value, frame=data.frames[key];
      ref.heat=null;ref.selected=null;syncBoard();
      chart.replaceChildren();reportList.replaceChildren(); detail.textContent='';scope.textContent='';
      chart.style.display=frame?'':'none'; sources.hidden=!frame;
      if(!frame) {
        headline.textContent='本步骤还没有对应的击杀位置。可在「机制时刻」查看本阶段已经取样的步骤。';return;
      }
      const size=chapter==='halls'?8:4;
      const stats=statistics(data.fights,key,role.value,size);
      headline.textContent='公开速杀样本 · '+stats.observedFights+' / '+stats.eligibleFights+' 场有坐标 · '+stats.observed+' / '+stats.expected+' 角色人次有坐标';
      scope.textContent=(key==='clutch'?'双廊场景北向朝上，地形按场心与码数配准。':'原点为'+frame.originLabel+'。向上为朝场心，向右为面朝场心时的右侧。')+'每格 '+size+' × '+size+' 码。'+
        '颜色越亮，所选统计值越高。点击区域查看占比。';
      if(key==='clutch') {
        const ten=role.value==='all'?'其中 '+stats.split+' 场两侧各 10 人。':'';
        scope.textContent='西侧 '+stats.west+' 人次，东侧 '+stats.east+' 人次。'+ten+scope.textContent;
      }
      method.textContent=data.method+' 人数占比以本次取到坐标的角色人次为分母，场数占比以取到该职责位置的击杀为分母。同一场可以出现在多个区域。'+
        '有 '+(stats.eligibleFights-stats.tagged)+' 场缺该机制窗口，合计 '+(stats.expected-stats.observed)+' 个角色人次缺位置。'+
        (typeof data.selection==='string'?data.selection:'');
      for(const fight of data.fights) {
        const row=element('li'),link=element('a',fight.date+' · '+fight.region+' · 第 '+fight.id+' 把');
        link.href='https://www.warcraftlogs.com/reports/'+encodeURIComponent(fight.code)+'?fight='+encodeURIComponent(fight.id)+'&view=replay';
        link.target='_blank';link.rel='noopener';row.append(link);
        const sample=fight.samples[key], n=sample?.points.filter(p=>role.value==='all'||role.value===p[0]).length || 0;
        row.append('　'+n+'/'+countRole(fight.roster,role.value)+' 人次');reportList.append(row);
      }
      const cells=[...stats.cells.values()].sort((a,b)=>b[measure.value]-a[measure.value] || b.people-a.people);
      const bounds=[frame.bounds[0],frame.bounds[2],frame.bounds[1],frame.bounds[3]];
      for(const c of cells) {
        bounds[0]=Math.min(bounds[0],c.col*size);bounds[1]=Math.min(bounds[1],c.row*size);
        bounds[2]=Math.max(bounds[2],(c.col+1)*size);bounds[3]=Math.max(bounds[3],(c.row+1)*size);
      }
      if(!cells.length){detail.textContent='所选职责暂无坐标。';chart.style.display='none';return;}
      let cellRect;
      if(key==='clutch'){
        const extent=[90,105,870,395];
        for(const cell of cells){
          const r=hallCell(cell),pad=r.size+8;
          extent[0]=Math.min(extent[0],r.x-pad);extent[1]=Math.min(extent[1],r.y-pad);
          extent[2]=Math.max(extent[2],r.x+pad);extent[3]=Math.max(extent[3],r.y+pad);
        }
        chart.setAttribute('viewBox',[extent[0],extent[1],extent[2]-extent[0],extent[3]-extent[1]].join(' '));
        chart.innerHTML=TacticsFormationFloor.layer('game','wcl-',key,{});
        cellRect=hallCell;
      }else cellRect=worldGrid(chart,frame,bounds,size).rect;
      function reading(c) {
        return c.people+' / '+stats.observed+' 角色人次（'+percent(c.people,stats.observed)+'） · '+
          c.fights+' / '+stats.observedFights+' 场击杀（'+percent(c.fights,stats.observedFights)+'）';
      }
      let chosen;
      function choose(rect,c) {
        chosen?.classList.remove('fm-log-active');chosen?.setAttribute('aria-pressed','false');
        rect.classList.add('fm-log-active');rect.setAttribute('aria-pressed','true');chosen=rect;
        ref.selected=c;syncBoard();
        const where='横 '+c.col*size+' 至 '+(c.col+1)*size+' 码、纵 '+c.row*size+' 至 '+(c.row+1)*size+' 码';
        detail.textContent=where+'　'+reading(c);
      }
      const max=cells[0][measure.value];
      ref.heat={cells,max};
      for(const cell of cells) {
        const rect=document.createElementNS(svgNS,'rect');
        const r=cellRect(cell);
        rect.setAttribute('x',r.x);rect.setAttribute('y',r.y);
        rect.setAttribute('width',r.size);rect.setAttribute('height',r.size);
        rect.setAttribute('fill-opacity',(.22+.7*Math.sqrt(cell[measure.value]/max)).toFixed(2));
        rect.setAttribute('class','fm-log-cell');rect.setAttribute('tabindex','0');rect.setAttribute('role','button');rect.setAttribute('aria-pressed','false');
        rect.setAttribute('aria-label','横 '+cell.col*size+'、纵 '+cell.row*size+' 起，'+reading(cell));
        const title=document.createElementNS(svgNS,'title');title.textContent=reading(cell);rect.append(title);
        rect.onclick=()=>choose(rect,cell);
        rect.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(rect,cell);}};
        chart.append(rect);
        if(!chosen) choose(rect,cell);
      }
      if(chapter==='ascent'){
        const origin=cellRect({col:0,row:-1});
        chart.append(svgNode('path',{d:'M-5 0h10M0-5v10',transform:'translate('+origin.x+' '+origin.y+')',stroke:'#ecffff','stroke-width':2,'pointer-events':'none'}));
        chart.append(svgNode('text',{x:origin.x+8,y:origin.y+16,class:'fm-log-tick','pointer-events':'none'},'乌拉特克'));
      }
    }
    frameSelect.onchange=role.onchange=measure.onchange=draw;
    box.ontoggle=()=>{if(box.open && !headline.textContent)draw();};
    if(box.open)draw();
  }
  return {mount,decorateBoard};
})();
