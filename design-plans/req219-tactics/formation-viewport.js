/* Frame the actual players and targets drawn for one corridor, in board coordinates. */
const FormationViewport = (() => {
  const full = [0, 0, 960, 740];
  function bounds(svg, hallRoles, side) {
    if (side !== 'west' && side !== 'east') return [...full];
    const group = side === 'west' ? 0 : 1;
    const targets = new Set();
    for (const line of svg.querySelectorAll('[data-assignment][data-target]')) {
      if (hallRoles[line.dataset.assignment]?.g===group) targets.add(line.dataset.target);
    }
    const points = [], surroundings=[];
    for (const unit of svg.querySelectorAll('g[data-unit],g[data-brief-unit]')) {
      if (unit.style.display === 'none' || unit.getAttribute('display') === 'none') continue;
      const id = unit.dataset.unit || unit.dataset.briefUnit;
      if (hallRoles[id]?.g !== group && !id.startsWith(side)) continue;
      const transform = unit.transform.baseVal;
      if (!transform.numberOfItems) continue;
      const m = transform.getItem(0).matrix;
      (hallRoles[id] || targets.has(id) ? points : surroundings).push([m.e,m.f]);
    }
    // A dormant egg on the other arm or a distant cauldron should not shrink the
    // active group. Keep manually displaced objectives via the explicit binding.
    const near=points.length ? surroundings.filter(p=>points.some(a=>Math.hypot(a[0]-p[0],a[1]-p[1])<85)) : surroundings;
    points.push(...near);
    if (!points.length) return [...full];
    const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    // Include names on either side, overhead icons and the facing pointer.
    const scale = Math.max(1, Math.min(4, 960/(right-left+94), 740/(bottom-top+85)));
    const width = 960/scale, height = 740/scale;
    const x = Math.max(0, Math.min(960-width, (left+right-width)/2));
    const y = Math.max(0, Math.min(740-height, (top+bottom-height)/2));
    return [x,y,width,height];
  }
  return {bounds};
})();
