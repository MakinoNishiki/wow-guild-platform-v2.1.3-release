/* View controls affect only the screen. Bearings are world-space degrees clockwise from north. */
const FormationCamera = (() => {
  const width = 960, height = 740;
  const levels = [1,1.25,1.5,2,2.5,3,4];
  const directions = ['北','东北','东','东南','南','西南','西','西北'];
  const wrap = n => ((n % 360) + 360) % 360;
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const angle = (template,step,id) => template.frames[step]?.facings?.[id] ??
    (template.pieces[id]?.kind === 'boss' ? 180 : 0);
  const label = degrees => directions[Math.round(wrap(degrees)/45)%8];
  const svgNS = 'http://www.w3.org/2000/svg';

  function mount(board,{tools,facing,isPlacing,onFacing}) {
    let level = 0, left = 0, top = 0;
    let selection, previewing = false, aiming = false, gesture = null, pointers = [];
    const captured = new Set();
    board.addEventListener('gotpointercapture',e=>captured.add(e.pointerId));
    board.addEventListener('lostpointercapture',e=>captured.delete(e.pointerId),true);

    tools.classList.add('fm-camera-controls');
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','地图视野');
    tools.title='放大后拖动空地可平移。聚焦地图后可用滚轮缩放，Alt＋方向键平移。';
    tools.innerHTML =
      '<button type="button" id="fm-zoom-out" aria-label="缩小地图" title="缩小地图（−）">−</button>' +
      '<output id="fm-zoom-level" aria-label="缩放比例"></output>' +
      '<button type="button" id="fm-zoom-in" aria-label="放大地图" title="放大地图（+）">＋</button>' +
      '<button type="button" id="fm-fit" title="显示完整平台（Home）">全图</button>';
    facing.classList.add('fm-facing-controls');
    facing.setAttribute('role','group');
    facing.setAttribute('aria-label','本步朝向');
    facing.innerHTML =
      '<label for="fm-facing-angle">本步朝向 <span data-facing-label></span></label>' +
      '<div><button type="button" id="fm-turn-left" aria-label="向左转15度" title="向左转 15°">↶</button>' +
      '<input id="fm-facing-angle" type="number" min="0" max="359" step="1" aria-label="本步朝向角度（正北为零）" title="正北为 0°，向东为 90°">° ' +
      '<button type="button" id="fm-turn-right" aria-label="向右转15度" title="向右转 15°">↷</button>' +
      '<button type="button" id="fm-face-point" aria-pressed="false" title="点击地图，所选单位朝向该点">指向地图</button></div>';
    const find = id => board.ownerDocument.getElementById(id);
    const minus = find('fm-zoom-out'), plus = find('fm-zoom-in'), fit = find('fm-fit');
    const zoomLabel = find('fm-zoom-level'), degreeInput = find('fm-facing-angle'), aim = find('fm-face-point');

    function applyView() {
      const scale = levels[level], w = width/scale, h = height/scale;
      left = clamp(left,0,width-w);
      top = clamp(top,0,height-h);
      board.setAttribute('viewBox',[left,top,w,h].join(' '));
      zoomLabel.textContent = Math.round(scale*100)+'%';
      minus.disabled = fit.disabled = level===0;
      plus.disabled = level===levels.length-1;
      board.classList.toggle('fm-zoomed',level!==0);
    }
    function worldPoint(e) {
      return new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse());
    }
    function zoom(next,at) {
      next = clamp(next,0,levels.length-1);
      if (next===level || gesture || captured.size) return;
      const oldScale = levels[level];
      const anchor = at || {x:left+width/(2*oldScale), y:top+height/(2*oldScale)};
      const ratio = oldScale/levels[next];
      left = anchor.x - (anchor.x-left)*ratio;
      top = anchor.y - (anchor.y-top)*ratio;
      level = next;
      applyView();
    }
    minus.onclick = () => zoom(level-1);
    plus.onclick = () => zoom(level+1);
    fit.onclick = () => zoom(0);
    board.addEventListener('wheel',e=>{
      if ((!e.ctrlKey && board!==board.ownerDocument.activeElement) || !e.deltaY) return;
      e.preventDefault();
      zoom(level+Math.sign(-e.deltaY),worldPoint(e));
    },{passive:false});

    function setAiming(value) {
      aiming = value;
      aim.setAttribute('aria-pressed',String(value));
      aim.textContent = value ? '取消指向' : '指向地图';
      board.classList.toggle('fm-aim-bearing',value);
    }
    function showAngle(bearing) {
      degreeInput.value = String(wrap(Math.round(bearing)));
      facing.querySelector('[data-facing-label]').textContent = label(bearing);
    }
    function currentAngle() {
      return angle(selection.template,selection.step,selection.id);
    }
    function enabled() {
      return selection?.placed && !previewing && !isPlacing();
    }
    function refreshFacing() {
      const disabled = !enabled();
      for (const input of facing.querySelectorAll('button,input')) input.disabled = disabled;
      if (disabled && aiming) setAiming(false);
      if (selection) showAngle(currentAngle());
    }
    function commit(bearing) {
      setAiming(false);
      const value = wrap(Math.round(bearing));
      if (enabled()) onFacing(value);
    }
    degreeInput.onchange = () => {
      const value=degreeInput.valueAsNumber;
      if (Number.isFinite(value)) commit(value);
      else refreshFacing();
    };
    find('fm-turn-left').onclick = () => commit(currentAngle()-15);
    find('fm-turn-right').onclick = () => commit(currentAngle()+15);
    aim.onclick = () => {
      if (!enabled()) return;
      setAiming(!aiming);
      board.focus({preventScroll:true});
    };
    function select(template,step,id,placed) {
      if (selection?.template!==template || selection?.step!==step || selection?.id!==id) setAiming(false);
      selection = {template,step,id,placed};
      refreshFacing();
    }
    function preview(active) {
      if (previewing!==active) { previewing=active; refreshFacing(); }
    }
    function decorate() {
      pointers = Array.from(board.querySelectorAll('g[data-unit]'),group=>{
        const id = group.dataset.unit;
        const pointer = document.createElementNS(svgNS,'path');
        pointer.dataset.facing = id;
        pointer.setAttribute('d','M0 -24 L5.7 -16.2 L0 -18.3 L-5.7 -16.2 Z');
        pointer.setAttribute('fill',id[0]==='p' ? '#f3d690' : '#ef9c86');
        pointer.setAttribute('stroke','#241f1b');
        pointer.setAttribute('stroke-width','1.2');
        pointer.setAttribute('stroke-linejoin','round');
        pointer.setAttribute('pointer-events','none');
        group.append(pointer);
        return {id,pointer,group,last:null};
      });
    }
    function paint(template,steps,a,b,blend) {
      const fromStep=steps[a][0], toStep=steps[b][0];
      for (const item of pointers) {
        const start=angle(template,fromStep,item.id), end=angle(template,toStep,item.id);
        const arc=wrap(end-start+180)-180;
        const value = wrap(start+arc*blend).toFixed(2);
        if (value!==item.last) {
          item.pointer.setAttribute('transform','rotate('+value+')');
          item.last=value;
        }
      }
    }
    function faceTarget(e) {
      const item=pointers.find(p=>p.id===selection.id);
      if (!item) return;
      // Use the unit group's local origin so circles use the visible draggable handle.
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(item.group.getScreenCTM().inverse());
      if (Math.hypot(p.x,p.y)<3) return;
      commit(Math.atan2(p.x,-p.y)*180/Math.PI);
    }
    function consume(e) { e.preventDefault(); e.stopImmediatePropagation(); }
    board.addEventListener('pointerdown',e=>{
      if (!e.isPrimary || gesture || e.button!==0 && e.button!==1) return;
      if (aiming && enabled() && e.button===0) { consume(e); faceTarget(e); return; }
      if (isPlacing() || !level) return;
      if (e.target.closest('[data-unit]') && e.button!==1 && !e.altKey) return;
      consume(e);
      const scale=board.getScreenCTM().a;
      gesture={id:e.pointerId, clientX:e.clientX, clientY:e.clientY, left, top, scale};
      board.setPointerCapture(e.pointerId);
      board.classList.add('fm-panning');
      board.focus({preventScroll:true});
    },true);
    board.addEventListener('pointermove',e=>{
      if (e.pointerId!==gesture?.id) return;
      consume(e);
      left=gesture.left-(e.clientX-gesture.clientX)/gesture.scale;
      top=gesture.top-(e.clientY-gesture.clientY)/gesture.scale;
      applyView();
    },true);
    function finishPan(e) {
      if (e.pointerId!==gesture?.id) return;
      consume(e); gesture=null;
      if (board.hasPointerCapture(e.pointerId)) board.releasePointerCapture(e.pointerId);
      board.classList.remove('fm-panning');
    }
    for (const name of ['pointercancel','pointerup','lostpointercapture']) board.addEventListener(name,finishPan,true);
    board.addEventListener('keydown',e=>{
      if (e.ctrlKey || e.metaKey) return;
      if (e.key==='Escape' && aiming) { consume(e); setAiming(false); return; }
      if (['+','=','-','Home'].includes(e.key)) {
        consume(e); zoom(e.key==='Home' ? 0 : level+(e.key==='-' ? -1 : 1)); return;
      }
      if (!level || !e.altKey) return;
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (!delta) return;
      consume(e); left+=delta[0]*70/levels[level]; top+=delta[1]*70/levels[level]; applyView();
    },true);
    applyView();
    return {select,preview,decorate,paint};
  }
  return {mount,angle};
})();
