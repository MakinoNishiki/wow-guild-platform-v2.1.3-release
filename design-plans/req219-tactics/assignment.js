(function () {
  'use strict';
  const { spells } = window.TacticsData;
  const spellById = new Map(spells.map((s) => [s.id, s]));
  const dictionary = window.MASTER_DATA_SNAPSHOT;
  const specClasses = new Map(
    dictionary.specs.map((spec) => {
      const cls = dictionary.classes.find((c) => c.class_key === spec.class_key);
      return [cls.name_zh + '·' + spec.name_zh, cls];
    }),
  );
  // Both names are used by teams for Fury. Follow the guild dictionary when allocating.
  if (specClasses.has('战士·狂怒')) specClasses.set('战士·狂暴', specClasses.get('战士·狂怒'));
  function parseList(text, expectedCount = 20) {
    const people = [],
      seen = new Set();
    for (const line of text.trim().split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [name, spec, ids, ...extra] = line.trim().split(/\s+/);
      if (!name || name.length > 44 || !spec || (!spec.includes('·') && spec !== '待确认') || extra.length)
        throw Error(`第 ${people.length + 1} 行请填「角色名 职业·专精 已确认技能」，未知专精填“待确认”。`);
      if (spec !== '待确认' && !specClasses.has(spec))
        throw Error(`「${spec}」未匹配到职业专精。请核对名称，或填“待确认”。`);
      if (seen.has(name)) throw Error(`角色「${name}」重复。同名角色请带服务器。`);
      const load = [],
        known = new Set();
      for (const token of ids && ids !== '-' ? ids.split(/[,，]/) : []) {
        const match = /^(\d+)(?:@(\d{1,3})x([1-9]))?(\+465)?$/.exec(token);
        const id = Number(match?.[1]),
          s = spellById.get(id);
        if (!s || !s.specs.includes(spec) || known.has(id) || (match[4] && id !== 31821))
          throw Error(`${name} 的技能「${token}」未知、重复或与专精不符。`);
        const cd = match[2] ? Number(match[2]) : TacticsData.baseCd(s, spec);
        if (cd < 1 && s.cd !== 0) throw Error('这个技能的冷却秒数必须大于零。');
        load.push({ id, cd, charges: Number(match[3] || 1), ...(match[4] ? { devotion: true } : {}) });
        known.add(id);
      }
      seen.add(name);
      people.push({ name, spec, load });
    }
    if (people.length !== expectedCount) throw Error(`当前 ${people.length} 名角色，需要 ${expectedCount} 名。`);
    return people;
  }
  function stringify(people) {
    return people
      .map((p) =>
        [
          p.name,
          p.spec,
          p.load.map((l) => l.id + '@' + l.cd + 'x' + l.charges + (l.devotion ? '+465' : '')).join(',') ||
            '-',
        ].join('\t'),
      )
      .join('\n');
  }
  function availableLoad(person) {
    const known = new Set(person.load.map(entry=>entry.id));
    const innate = spells.filter(s=>TacticsData.alwaysKnown(s,person.spec) && !known.has(s.id));
    return person.load.concat(innate.map(s=>({id:s.id,cd:TacticsData.baseCd(s,person.spec),charges:1})));
  }
  function candidates(people, groups = ['外部减伤']) {
    return people.flatMap((p) =>
      availableLoad(p)
        .filter(
          (l) => groups.includes(spellById.get(l.id)?.group) && spellById.get(l.id).specs.includes(p.spec),
        )
        .map((l) => ({ ...l, name: p.name, key: JSON.stringify([p.name, l.id]) })),
    );
  }
  // Sequential charge recovery. Each use queues one full recharge behind any currently running recharge.
  function remaining(c, history, time) {
    const queue = [];
    for (const use of history) {
      if (use.key !== c.key) continue;
      while (queue.length && queue[0] <= use.time) queue.shift();
      queue.push(Math.max(use.time, queue.at(-1) || 0) + c.cd * 1000);
    }
    const future = queue.filter((t) => t > time);
    return future.length < c.charges ? 0 : Math.ceil((future[0] - time) / 1000);
  }
  const raidGroups = ['区域减伤', '团队光环', '区域魔法减伤', '团队生命上限', '区域概率规避'];
  const magicSchools = new Set(['自然','奥术','冰霜','暗影','神圣','火焰','混乱','宇宙']);
  function schoolFor(w) {
    return w.school || ([1287265,1299010,1296301].includes(w.spellId) ? '自然' : '待核');
  }
  const protectionTime = w => w.protectionAt ?? w.start;
  function windowIssue(candidate, w) {
    const spell = spellById.get(candidate.id);
    if (w.skip) return '团长已跳过本轮受击前保护';
    if (spell.group === '团队光环' && !candidate.devotion) return '虔诚光环待确认';
    if (spell.group === '区域魔法减伤' && !magicSchools.has(schoolFor(w))) return '仅能减免已确认的魔法伤害';
    if (['区域减伤','区域魔法减伤','区域概率规避'].includes(spell.group) && w.formation !== 'stack') return '需要目标留在同一集合点';
    if (w.requiredGroup && w.requiredGroup !== spell.group) return '与本轮指定效果不同';
    const at = protectionTime(w);
    return at > w.start || at + spell.duration * 1000 <= w.end ? '技能时间无法覆盖完整受击窗口' : '';
  }
  const fitsWindow = (c, w) => !windowIssue(c, w);
  function continues(candidate, history, window) {
    return history.some(
      (use) =>
        use.key === candidate.key && use.time <= window.start && use.time + spellById.get(candidate.id).duration * 1000 > window.end,
    );
  }
  function solve(times, people, locks, previous = [], windows) {
    const options = candidates(people, windows ? raidGroups : undefined);
    let best = null,
      bestScore = -1;
    function visit(i, selected, history, score) {
      if (i === times.length) {
        if (score > bestScore) {
          bestScore = score;
          best = [...selected];
        }
        return;
      }
      const locked = locks[i];
      for (const c of options) {
        if ((locked && locked !== c.key) || (windows && !fitsWindow(c, windows[i]))) continue;
        const active = windows && continues(c, history, windows[i]);
        if (!active && remaining(c, history, times[i])) continue;
        const value = 100 + (locked ? 10000 : 0) + (previous[i] === c.key ? 1 : 0) + (active ? 0.1 : 0);
        selected.push(c.key);
        if (!active) history.push({ key: c.key, time: times[i] });
        visit(i + 1, selected, history, score + value);
        if (!active) history.pop();
        selected.pop();
      }
      selected.push(null);
      visit(i + 1, selected, history, score);
      selected.pop();
    }
    visit(0, [], [], 0);
    return best;
  }
  function raidPlan(windows, people, locks = {}, previous = []) {
    const order = windows.map((_, i) => i).sort((a,b) => protectionTime(windows[a]) - protectionTime(windows[b]));
    const options = candidates(people, raidGroups), plan = windows.map(() => null), casts = [];
    function available(c, w, history) {
      return fitsWindow(c, w) && (continues(c, history, w) || !remaining(c, history, protectionTime(w)));
    }
    function record(c,w,history) {
      if (!continues(c,history,w)) history.push({key:c.key,time:protectionTime(w)});
    }
    for (const [step,i] of order.entries()) {
      const w = windows[i];
      const usable = options.filter(c => (!locks[i] || locks[i] === c.key) && available(c,w,casts));
      const priority = c => (previous[i] === c.key ? -10 : 0) + (continues(c,casts,w) ? -5 : 0) + raidGroups.indexOf(spellById.get(c.id).group);
      usable.sort((a,b) => priority(a)-priority(b));
      const choice = usable.find(c => {
        if (locks[i]) return true;
        const trial = casts.slice();
        record(c,w,trial);
        for (const j of order.slice(step + 1)) {
          if (locks[j] !== c.key || !fitsWindow(c,windows[j])) continue;
          if (!available(c,windows[j],trial)) return false;
          record(c,windows[j],trial);
        }
        return true;
      });
      if (choice) { plan[i] = choice.key; record(choice,w,casts); }
    }
    // Preserve coverage when a newly confirmed area spell can release a flexible
    // protection for a later spread window. Start from the feasible leader plan.
    const weight = i => locks[i] ? windows.length + 1 : 1;
    const eligible=order.map(i=>options.filter(c=>(!locks[i] || locks[i]===c.key) && fitsWindow(c,windows[i])));
    const upper=new Array(order.length+1).fill(0);
    for(let j=order.length-1;j>=0;j--) upper[j]=upper[j+1]+(eligible[j].length?weight(order[j]):0);
    let best=plan, score=plan.reduce((total,key,i)=>total+(key?weight(i):0),0);
    if (score===upper[0]) return best;
    // A fully custom timeline can contain many equivalent casts. Bound the
    // refinement so large pasted rosters cannot stall an interactive edit.
    let visits=0;
    const trial=new Array(windows.length).fill(null);
    function improve(step,history,value) {
      if (value+upper[step]<=score || ++visits>12000) return;
      if (step===order.length) { best=trial.slice(); score=value; return; }
      const i=order[step], w=windows[i];
      const choices=eligible[step].filter(c=>available(c,w,history));
      const rank=c=>(c.key===plan[i]?-20:0)+(c.key===previous[i]?-10:0)+raidGroups.indexOf(spellById.get(c.id).group);
      choices.sort((a,b)=>rank(a)-rank(b));
      for(const c of choices) {
        trial[i]=c.key;
        const next=history.slice();
        record(c,w,next); improve(step+1,next,value+weight(i));
        if (score===upper[0] || visits>12000) return;
      }
      trial[i]=null; improve(step+1,history,value);
    }
    improve(0,[],0);
    return best;
  }
  window.TacticsAssignment = {
    parseList,
    stringify,
    candidates,
    availableLoad,
    remaining,
    solve,
    spellById,
    specClasses,
    raidPlan,
    raidGroups,
    fitsWindow,
    windowIssue,
    schoolFor,
    protectionTime,
    continues,
  };
})();
