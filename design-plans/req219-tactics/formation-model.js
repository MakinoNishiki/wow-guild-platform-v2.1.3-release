/* A formation file contains encounter geometry and duties. Roster bindings belong to the raid plan. */
(function () {
  'use strict';
  const format = 'wowbutler-formation';
  const encounter = '3492:16:p1:coils-1';
  const steps = [
    ['pull', '开场分区', '面向首领分前、右、后、左四区，每区两人找蛋。随机落点偏区时，邻区就近补位。'],
    ['shield', '打蛋破盾', '范围伤害打掉小蛋的硬化吸收盾。中央是带「剧毒母体」的疫鳞畸体，约 20 秒后苏醒。'],
    ['pickup', '拾取携带', '破盾后各拾一枚。蛋挂在搬运人身上，彼此间距须大于 3 码。地面蛋位取自首把日志。'],
    ['bubble', '进罩', '首轮先跟疫鳞畸体进溃烂爆发的罩。搬蛋人留出间距。'],
    ['first', '第一击', '第一击命中圈内的持蛋人，击碎携带的蛋，孵出疫鳞幼体。其余搬运人继续持蛋。'],
    ['second', '第二击', '第二组带蛋进另一圈，第一组让位。未命中的蛋继续随身。'],
    ['adds', '孵化结果', '正常破蛋孵出疫鳞幼体；持蛋人相距 3 码内会提早孵出疫鳞蝰蛇。核对场内仍在携带的蛋。'],
  ];
  const slotIds = Array.from({ length: 20 }, (_, i) => 'p' + (i + 1));
  const eggIds = slotIds.slice(0, 8).map((_, i) => 'egg' + (i + 1));
  const {point, offset, markAt} = FormationScene;
  const roleNames = { carrier: '搬蛋', tank: '坦克', healer: '治疗', raid: '团员' };
  const roleMap = new Map(
    MASTER_DATA_SNAPSHOT.specs.map((s) => [
      MASTER_DATA_SNAPSHOT.classes.find((c) => c.class_key === s.class_key).name_zh + '·' + s.name_zh,
      s.role,
    ]),
  );
  const ranged = /^(法师|术士|牧师|唤魔师)·|^德鲁伊·平衡$|^萨满·元素$|^猎人·(射击|野兽控制)$|^恶魔猎手·噬灭$/;
  const key = (id) => 'wb:req219:formation:1:' + id;
  const states = new Map();
  const own = (o, k) => Object.hasOwn(o, k);

  function base(blank = false) {
    const slots = slotIds.map((id, i) => {
      const kind = i < 8 ? 'carrier' : i < 10 ? 'tank' : i < 12 ? 'healer' : 'raid';
      const firstGroup = i < 8 ? i % 2 === 0 : [9,10,12,14,16,18].includes(i);
      const impact = i === 8 ? 'hold' : firstGroup ? 'first' : 'second';
      const slot = { id, kind, impact, egg: !blank && i < 8 ? eggIds[i] : null };
      if (kind==='carrier') slot.sector=FormationScene.sectors[Math.floor(i/2)].key;
      return slot;
    });
    return {
      format,
      version: 6,
      stageOptions: FormationStages.options(),
      side: 'east',
      pieces: blank ? {} : FormationScene.makePieces(),
      encounter,
      name: blank ? '我的乌拉特克打法' : '乌拉特克 · 全程站位',
      slots,
      frames: Object.fromEntries([...steps,...FormationStages.phases].map(([id]) => [id, { blank, positions: {}, facings: {} }])),
    };
  }
  const slotLabel = (s, t) => s.egg ? FormationScene.sectorOf(s).name + ' · ' + (t?.pieces?.[s.egg]?.label || FormationScene.seeds[s.egg]?.[1] || '自定蛋') + '搬运' : s.id === 'p9' ? '首领坦' : s.id === 'p10' ? '响尾坦' : roleNames[s.kind] + '位 ' + s.id.slice(1);
  function requirements(s, p) {
    const role = roleMap.get(p?.spec);
    if (s.skill && (!p || !TacticsAssignment.availableLoad(p).some((l) => l.id === s.skill))) return false;
    if (s.kind === 'tank') return role === 'TANK';
    if (s.kind === 'healer') return role === 'HEALER';
    if (s.kind === 'carrier') return !!role && role !== 'TANK';
    return true;
  }
  function score(s, p) {
    if (s.kind !== 'carrier') return 0;
    if (roleMap.get(p.spec) === 'HEALER') return 1;
    return ranged.test(p.spec) ? 3 : 2;
  }
  function candidates(s, people) {
    return people.filter((p) => requirements(s, p)).sort((a, b) => score(s, b) - score(s, a));
  }
  function solve(st, people) {
    const active = new Map(people.map((p) => [p.name, p]));
    const used = new Set(),
      next = {},
      changes = [];
    const slots = st.template.slots;
    // Locks reserve their seat even when the person has left. Never silently reassign an absent lock.
    for (const s of slots) {
      const name = st.locks[s.id];
      if (name && active.has(name)) {
        next[s.id] = name;
        used.add(name);
      }
    }
    for (const s of slots) {
      const name = st.assigned[s.id];
      if (!st.locks[s.id] && active.has(name) && !used.has(name) && requirements(s, active.get(name))) {
        next[s.id] = name;
        used.add(name);
      }
    }
    const priority = { tank: 0, healer: 1, carrier: 2, raid: 3 };
    const ordered = [...slots].sort(
      (a, b) => Number(!!b.skill) - Number(!!a.skill) || priority[a.kind] - priority[b.kind],
    );
    for (const s of ordered) {
      if (st.locks[s.id] || next[s.id]) continue;
      const eligible = candidates(s, people);
      let p = eligible.find((p) => !used.has(p.name));
      // Repair a prerequisite position with one swap if an unrestricted seat can take the new arrival.
      if (!p && (s.skill || s.kind !== 'raid')) {
        for (const candidate of eligible) {
          const from = slots.find((v) => next[v.id] === candidate.name);
          if (!from || st.locks[from.id]) continue;
          const fill = candidates(from, people).find((v) => !used.has(v.name));
          if (!fill) continue;
          next[from.id] = fill.name;
          used.add(fill.name);
          p = candidate;
          break;
        }
      }
      if (p) {
        next[s.id] = p.name;
        used.add(p.name);
      }
    }
    for (const s of slots) {
      if (st.assigned[s.id] !== next[s.id])
        changes.push({ slot: s, before: st.assigned[s.id], after: next[s.id] });
    }
    st.assigned = next;
    return changes;
  }
  function bind(st, slot, name, people) {
    const prev = st.assigned[slot.id];
    const other = st.template.slots.find((s) => name && st.assigned[s.id] === name && s.id !== slot.id);
    if (other && st.locks[other.id])
      throw Error('该成员已锁定在' + slotLabel(other) + '，请先解除那里的锁定。');
    if (other) {
      if (prev) st.assigned[other.id] = prev;
      else delete st.assigned[other.id];
    }
    st.assigned[slot.id] = name;
    st.locks[slot.id] = name;
    solve(st, people);
  }
  function stageRoles(t,people) { return FormationStages.assignments(t,people,spec=>roleMap.get(spec),ranged); }
  function slotAt(t, phase, s, peopleBySlot = {}, roles) {
    const frame = t.frames[phase];
    if (own(frame.positions, s.id)) return frame.positions[s.id];
    if (frame.blank) return null;
    if (FormationStages.chapterOf(phase)!=='opening') return FormationStages.position(t,phase,s,peopleBySlot,roles || stageRoles(t,peopleBySlot));
    const anchor = id => markAt(t, phase, id);
    if (['pull','shield','pickup'].includes(phase)) {
      if (s.kind === 'carrier' && s.egg && phase !== 'pickup') {
        const sector = FormationScene.sectorOf(s);
        const pair = t.slots.filter(row=>row.egg && FormationScene.sectorOf(row).key===sector.key);
        const index = pair.indexOf(s);
        return offset(sector.points[index%2],0,Math.floor(index/2)*35);
      }
      if (phase === 'pickup' && s.kind === 'carrier') {
        const egg = anchor(s.egg);
        return egg;
      }
      if (s.kind === 'tank') {
        if (s.id === 'p9') return offset(anchor('boss'), 0, 60);
        return offset(anchor('boss'), -38, 63);
      }
      const band = row => {
        const spec = peopleBySlot[row.id]?.spec;
        if (!roleMap.has(spec)) return '';
        return ranged.test(spec) || (roleMap.get(spec) === 'HEALER' && !/^(圣骑士|武僧)·/.test(spec)) ? 'far' : 'near';
      };
      const group = band(s);
      if (!group) return null;
      const peers = t.slots.filter(row => row.kind !== 'tank' && !row.egg && band(row) === group);
      const n = peers.indexOf(s), cols = group === 'near' ? 4 : 5;
      const count = Math.min(cols, peers.length - Math.floor(n/cols)*cols);
      const x = (n%cols - (count-1)/2) * (group === 'near' ? 44 : 66);
      return offset(anchor('boss'),x, (group === 'near' ? 96 : 268) + Math.floor(n/cols)*(group === 'near' ? 39 : 45));
    }
    if (s.impact === 'hold' && phase !== 'bubble') {
      const guards = t.slots.filter(row => row.impact === 'hold');
      return offset(anchor('boss'), 36 * (guards.indexOf(s) - (guards.length - 1) / 2), 58);
    }
    const isBubble = phase === 'bubble';
    const center = anchor(isBubble ? 'bubble' : s.impact);
    if (!center) return null;
    // After their slam carriers leave the second group's circle. Grouped positions
    // are suggested individual spots within the area, never a log replay.
    const peers = t.slots.filter(row => (isBubble || row.impact === s.impact) && Boolean(row.egg) === Boolean(s.egg));
    const n = peers.indexOf(s);
    const angle = 2 * Math.PI * n / Math.max(1,peers.length) - Math.PI/2;
    const r = s.egg ? (isBubble ? 81 : 65) : (peers.length > 6 ? 36 + 19*(n%2) : 28);
    let spot = center;
    if (phase === 'first' && s.impact === 'second') {
      const inward = Math.atan2(370-center[1],480-center[0]);
      spot = offset(center, 68*Math.cos(inward), 68*Math.sin(inward));
    }
    return offset(spot,r*Math.cos(angle),r*Math.sin(angle));
  }
  function validate(t) {
    const fail = () => {
      throw Error('模板结构或坐标有误，请使用此首领的站位模板文件。');
    };
    if (t?.format !== format || ![1, 2, 3, 4, 5, 6].includes(t.version) || t.encounter !== encounter)
      throw Error('模板版本或首领不匹配。');
    if (typeof t.name !== 'string' || !t.name.trim() || t.name.length > 60 || t.slots?.length !== 20) fail();
    const model = base();
    model.name = t.name.trim();
    if (t.version >= 3) {
      if (!['east','west'].includes(t.side)) fail();
      model.side = t.side;
      model.pieces = FormationScene.validatePieces(t);
      if (t.version<5) Object.assign(model.pieces,FormationScene.stagePieces());
      if (t.version===5 && Object.values(t.frames || {}).some(f=>f?.blank===false)) {
        const legacy=new Set(['westGuard','eastGuard','westPot','eastPot','westFar','westNear','eastFar','eastNear','westClutch','eastClutch','shriekA','shriekB','clutchAdd']);
        for(const [id,piece] of Object.entries(FormationScene.stagePieces()))
          if(!legacy.has(id) && !model.pieces[id]) model.pieces[id]=piece;
      }
    }
    if (t.version>=5) model.stageOptions=FormationStages.validate(t.stageOptions,slotIds);
    const eggs = new Set();
    for (const [i, s] of model.slots.entries()) {
      const row = t.slots[i];
      if (
        s.id !== row?.id ||
        s.kind !== row.kind ||
        (t.version < 3 && s.egg !== row.egg) ||
        !['first', 'second', 'hold'].includes(row.impact)
      )
        fail();
      if (row.egg !== null && (s.kind !== 'carrier' || typeof row.egg !== 'string' || model.pieces[row.egg]?.kind !== 'egg' || eggs.has(row.egg))) fail();
      s.egg = row.egg;
      if (row.sector !== undefined) {
        if (s.kind!=='carrier' || !FormationScene.sectors.some(area=>area.key===row.sector)) fail();
        s.sector = row.sector;
      }
      if (s.egg) eggs.add(s.egg);
      s.impact = row.impact;
      if (row.skill != null) {
        if (!TacticsAssignment.spellById.has(row.skill)) fail();
        s.skill = row.skill;
      }
    }
    const validPoint = (p) =>
      Array.isArray(p) &&
      p.length === 2 &&
      p.every(Number.isFinite) &&
      (t.version === 1
        ? p[0] >= 30 && p[0] <= 970 && p[1] >= 30 && p[1] <= 432
        : p[0] >= 20 && p[0] <= 940 && p[1] >= 30 && p[1] <= 708);
    for (const [id] of (t.version<5 ? steps : [...steps,...FormationStages.phases])) {
      const f = t.frames?.[id];
      if (id === 'pull' && !f && t.version < 3) continue;
      if (t.version < 4 && !f && ['shield','adds'].includes(id)) {
        const previous = id === 'shield' ? t.frames?.pickup : t.frames?.second;
        model.frames[id].blank = !!previous?.blank;
        continue;
      }
      if (t.version >= 3 && typeof f?.blank !== 'boolean') fail();
      model.frames[id].blank = !!f?.blank;
      if (!f?.positions || typeof f.positions !== 'object' || Array.isArray(f.positions)) fail();
      const validUnit = unit => slotIds.includes(unit) || own(model.pieces,unit) ||
        (t.version>=4 && FormationScene.isOffspring(model.pieces,unit));
      for (const [unit, p] of Object.entries(f.positions)) {
        if (!validUnit(unit)) fail();
        if (p === null && t.version >= 3) { model.frames[id].positions[unit] = null; continue; }
        if (!validPoint(p)) fail();
        // Register the old schematic's centre and four outer edges to the P1 platform.
        model.frames[id].positions[unit] = t.version === 1
          ? point(480 + (p[0] - 500) * 0.70, 370 + (p[1] - 231) * 1.60)
          : [...p];
      }
      if (t.version >= 4) {
        if (!f.facings || typeof f.facings !== 'object' || Array.isArray(f.facings)) fail();
        for (const [unit,degrees] of Object.entries(f.facings)) {
          if (!validUnit(unit) || !Number.isInteger(degrees) || degrees<0 || degrees>359) fail();
          model.frames[id].facings[unit] = degrees;
        }
      }
    }
    if (t.version<4 && !t.frames.shield) {
      // Migrate only after validating and registering any old camera coordinates.
      for (const [id,at] of Object.entries(model.frames.pickup.positions)) {
        if (model.pieces[id]?.kind==='egg') model.frames.shield.positions[id] = at ? [...at] : null;
      }
    }
    return model;
  }
  function read(id) {
    if (states.has(id)) return states.get(id);
    const st = {
      template: base(),
      assigned: {},
      locks: {},
      saved: null,
      restored: null,
      dirty: false,
      notice: '',
    };
    try {
      st.saved = localStorage.getItem(key(id));
      if (st.saved) {
        const data = JSON.parse(st.saved);
        const t = validate(data.template);
        const people = TacticsAssignment.parseList(TacticsAssignment.stringify(data.people));
        for (const [i, p] of people.entries())
          if (data.people[i].classHint) p.classHint = data.people[i].classHint;
        const names = new Set(people.map((p) => p.name));
        const locked = new Set();
        for (const s of t.slots) {
          const a = data.assigned?.[s.id],
            l = data.locks?.[s.id];
          if (l && (typeof l !== 'string' || l.length > 44 || locked.has(l))) throw Error();
          if (l) {
            st.locks[s.id] = l;
            locked.add(l);
          }
          if (names.has(a)) st.assigned[s.id] = a;
        }
        st.template = t;
        st.restored = people;
        if (data.template.version === 1) st.notice = '旧版手调落点已换算到主平台。可逐步核对后保存。';
        if (data.template.version === 2) st.notice = '已保留旧模板手摆落点，请对照新响尾位置核对双圈。';
      }
    } catch {
      st.assigned = {};
      st.locks = {};
      st.notice = '未能读取已存方案，可以打开备份模板。';
    }
    states.set(id, st);
    return st;
  }
  function setEggSplit(t, layout) {
    if (!['split','together'].includes(layout)) return;
    const sharing = t.slots.filter(s => s.impact !== 'hold');
    const eggs = sharing.filter(s => s.egg);
    eggs.forEach((s,i) => { s.impact = layout==='together' || i%2===0 ? 'first' : 'second'; });
    const others = sharing.filter(s => !s.egg);
    const needed = Math.max(0,Math.ceil(sharing.length/2)-eggs.filter(s=>s.impact==='first').length);
    others.sort((a,b)=>Number(b.impact==='first')-Number(a.impact==='first'));
    others.forEach((s,i)=>{s.impact=i<needed?'first':'second';});
  }
  function sync(id, people) {
    const st = read(id),
      signature = JSON.stringify(people.map((p) => [p.name, p.spec, p.load.map((l) => l.id)]));
    if (signature !== st.signature) {
      const previous = st.signature,
        changes = solve(st, people);
      if (previous) {
        st.dirty = true;
        const impacts = { first: '第一击', second: '第二击', hold: '留守' };
        st.notice = changes.length
          ? changes
              .map(
                (c) =>
                  slotLabel(c.slot) +
                  ' · ' +
                  impacts[c.slot.impact] +
                  '：' +
                  (c.before || '空位') +
                  ' → ' +
                  (c.after || '待补位'),
              )
              .join('；')
          : '已核对新名单，原分工均可沿用。';
      }
      st.signature = signature;
    }
    return st;
  }
  function save(id, st, people) {
    const raw = JSON.stringify({ template: st.template, locks: st.locks, assigned: st.assigned, people });
    if (localStorage.getItem(key(id)) !== st.saved)
      throw Error('此方案已在另一页更新。请先导出当前模板，再刷新核对。');
    localStorage.setItem(key(id), raw);
    st.saved = raw;
    st.dirty = false;
  }
  async function readFile(raw) {
    if (raw?.format !== 'wowbutler-formation-plan') return { template: validate(raw) };
    if (raw.version !== 1) throw Error('出团方案版本不匹配。');
    const template = validate(raw.template);
    const { people } = await TacticsRoster.read(
      JSON.stringify({ format: 'wowbutler-roster', version: 1, roster: raw.roster }),
      [],
    );
    const names = new Set(people.map((p) => p.name));
    const assigned = {},
      locks = {},
      used = new Set(),
      pinned = new Set();
    if (!raw.assigned || !raw.locks) throw Error('出团方案缺少人员分工。');
    for (const s of template.slots) {
      const a = raw.assigned[s.id],
        l = raw.locks[s.id];
      if (a !== undefined) {
        if (!names.has(a) || used.has(a)) throw Error('方案含重复分工或名单外的执行人。');
        assigned[s.id] = a;
        used.add(a);
      }
      if (l !== undefined) {
        if (
          typeof l !== 'string' ||
          !l.trim() ||
          l.length > 44 ||
          pinned.has(l) ||
          (names.has(l) ? a !== l : a !== undefined)
        )
          throw Error('方案的锁定人选与分工不一致。');
        locks[s.id] = l;
        pinned.add(l);
      }
    }
    return { template, people, assigned, locks };
  }
  function planFile(st, people) {
    return {
      format: 'wowbutler-formation-plan',
      version: 1,
      template: st.template,
      roster: people,
      assigned: st.assigned,
      locks: st.locks,
    };
  }
  window.TacticsFormation = {
    steps,
    stageRoles,
    base,
    roleNames,
    slotLabel,
    candidates,
    requirements,
    bind,
    solve,
    point,
    markAt,
    slotAt,
    setEggSplit,
    readFile,
    planFile,
    read,
    sync,
    save,
  };
})();
