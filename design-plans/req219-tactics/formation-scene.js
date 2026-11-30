/* Scene pieces and placement rules are shared by generated and hand-authored plans. */
const FormationScene = (() => {
  const kinds = Object.fromEntries([...FormationArt.enemies,...FormationArt.markers].map(k=>[k,FormationArt.label(k)]));
  Object.assign(kinds,{soak:'分摊圈',bubble:'泡罩'});
  const markerSpots = {
    star:[337,140], circle:[619,140], diamond:[577,583], triangle:[390,589],
    moon:[665,488], square:[305,496], cross:[300,231], skull:[673,240],
  };
  const seeds = {
    boss: ['boss', '乌拉特克'], tail: ['tail', '血腥响尾'], wretch: ['wretch', '疫鳞畸体'],
    ...Object.fromEntries(FormationArt.markers.map(k => [k,[k,kinds[k]]])),
    first: ['soak', '第一击'], second: ['soak', '第二击'], bubble: ['bubble', '溃烂爆发'],
    ...Object.fromEntries(Array.from({length: 8}, (_, i) => ['egg' + (i + 1), ['egg', (i + 1) + ' 号蛋']])),
    ...FormationStages.pieces,
  };
  const yard = 740 / 85;
  const radius = { soak: 10 * yard, bubble: 10 * yard };
  const clamp = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)) * 10) / 10;
  const point = (x, y) => [clamp(x, 20, 940), clamp(y, 30, 708)];
  const valid = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p.every((v,i) => point(...p)[i] === v);
  const offset = (p, x, y) => p && point(p[0] + x, p[1] + y);
  const stagePieces = () => Object.fromEntries(Object.entries(FormationStages.pieces).map(([id,[kind,label]])=>[id,{kind,label}]));
  const makePieces = () => Object.fromEntries(Object.entries(seeds).map(([id, [kind,label]]) => [id, {kind,label}]));
  const fromWorld = (x, y) => point(480 - y * yard, 370 - (x - 1553.67) * yard);
  // First Nov 29 pull, NPC 265644 casting Hardened (1299650). These eight
  // ground samples are one roll. Each pair owns a sector and helps its neighbor.
  const sampledEggs = [
    [1581.41,.70], [1567.22,8.05], [1555.02,-23.82], [1537.62,-15.86],
    [1527.11,.62], [1552.76,18.00], [1560.63,14.61], [1560.84,7.41],
  ];
  const sectors = [
    {key:'front',name:'前区', points:[[420,157],[547,170]]},
    {key:'right',name:'右区', points:[[695,304],[699,434]]},
    {key:'back',name:'后区', points:[[537,582],[426,595]]},
    {key:'left',name:'左区', points:[[260,430],[264,306]]},
  ];
  const sectorOf = slot => sectors.find(s=>s.key === slot.sector) || sectors[Math.floor((Number(slot.id.slice(1))-1)/2)];
  // Tail and Fester Burst are caster positions. Soaks use medians of nearby players gaining
  // Soul Constrictor, not the off-platform Spectral Coils vehicle casting the impact.
  const samples = {
    east: {tail: [1553.29,-39.86], first: [1544.85,-26.33], second: [1563.97,-24.42], wretch: [1546.67,-26.54]},
    west: {tail: [1553.60,40.82], first: [1563.25,26.01], second: [1543.88,23.72], wretch: [1561.80,26.24]},
  };
  function markAt(t, phase, id) {
    const piece = t.pieces[id];
    if (!piece) return null;
    const frame = t.frames[phase];
    if (Object.hasOwn(frame.positions, id)) return frame.positions[id];
    if (FormationStages.chapterOf(phase)!=='opening') return frame.blank ? null : FormationStages.anchor(t,phase,id);
    if (id==='tail' && ['pull','shield','pickup'].includes(phase)) return null;
    if ((id==='first' || id==='second') && !['first','second','adds'].includes(phase)) return null;
    if (piece.at) return id === 'tail' && t.side === 'west' ? point(960-piece.at[0],740-piece.at[1]) : piece.at;
    const relative = id === 'first' || id === 'second' || id === 'wretch';
    if (id === 'bubble') return phase === 'bubble' ? markAt(t, phase, 'wretch') : null;
    if (relative && ['first','second','adds','bubble'].includes(phase)) {
      const tail = markAt(t, phase, 'tail');
      if (!tail) return null;
      const sample = samples[t.side], origin = fromWorld(...sample.tail), expected = fromWorld(...sample[id]);
      const a = Math.atan2(tail[1]-370, tail[0]-480) - Math.atan2(origin[1]-370,origin[0]-480);
      const dx = expected[0]-origin[0], dy = expected[1]-origin[1];
      return offset(tail, dx*Math.cos(a)-dy*Math.sin(a), dx*Math.sin(a)+dy*Math.cos(a));
    }
    // A ground egg explicitly placed in a blank board stays there until taken.
    // An explicit null above still parks it, independently for every step.
    if (piece.kind==='egg') {
      if (['bubble','first','second','adds'].includes(phase)) return markAt(t,'pickup',id);
      if (phase==='pickup') return markAt(t,'shield',id);
      if (phase==='shield' && t.frames.pull.positions[id]) return t.frames.pull.positions[id];
    }
    if (frame.blank) return null;
    if (id === 'wretch' && ['pull','shield','pickup'].includes(phase)) return fromWorld(1553.70,.01);
    if (id === 'boss') return fromWorld(1599.81,-1.23); // anchor at north edge for the off-platform head
    if (id === 'tail') return fromWorld(...samples[t.side].tail);
    if (Object.hasOwn(markerSpots,id)) return markerSpots[id];
    if (piece.kind === 'egg' && phase === 'shield') {
      const sample = /^egg[1-8]$/.test(id) && sampledEggs[Number(id.slice(3))-1];
      if (sample) return fromWorld(...sample);
    }
    return null;
  }
  function add(t, kind) {
    if (!Object.hasOwn(kinds,kind) || Object.keys(t.pieces).length >= 140) throw Error('每张模板最多放置 140 个场景单位。');
    const missing = Object.keys(seeds).find(id => seeds[id][0] === kind && !t.pieces[id]);
    let id = missing;
    if (!id) { let i = 1; while (t.pieces['u'+i]) i++; id = 'u'+i; }
    const label = missing ? seeds[id][1] : kinds[kind] + ' ' + (1+Object.values(t.pieces).filter(p=>p.kind===kind).length);
    t.pieces[id] = {kind, label};
    return id;
  }
  const offspringId = egg => 'hatch-'+egg;
  const isOffspring = (pieces,id) => id.startsWith('hatch-') && pieces[id.slice(6)]?.kind==='egg';
  function remove(t,id) {
    delete t.pieces[id];
    for (const frame of Object.values(t.frames)) {
      delete frame.positions[id];
      delete frame.facings[id];
      delete frame.positions[offspringId(id)];
      delete frame.facings[offspringId(id)];
    }
    for (const slot of t.slots) if (slot.egg === id) slot.egg = null;
  }
  function validatePieces(t) {
    const result = {};
    if (!t.pieces || typeof t.pieces !== 'object' || Array.isArray(t.pieces) || Object.keys(t.pieces).length > 140) throw Error('场景单位库无效。');
    for (const [id,p] of Object.entries(t.pieces)) {
      if (!(Object.hasOwn(seeds,id) || /^u[1-9]\d{0,3}$/.test(id)) || !p || !Object.hasOwn(kinds,p.kind) ||
          (seeds[id] && seeds[id][0] !== p.kind) || typeof p.label !== 'string' || !p.label.trim() || p.label.length > 28 ||
          (p.at !== undefined && !valid(p.at))) throw Error('场景单位的类型、名称或坐标无效。');
      result[id] = {kind:p.kind, label:p.label.trim()};
      if (p.at) result[id].at = [...p.at];
    }
    return result;
  }
  return {kinds, seeds, stagePieces, radius, yard, sectors, sectorOf, offspringId, isOffspring, makePieces, markAt, add, remove, validatePieces, point, offset};
})();
