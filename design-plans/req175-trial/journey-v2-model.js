'use strict';

const TravelModel = (() => {
  const letters = 'ABCD';
  const roleNames = {G:'在前面守住同伴', H:'直接照料伤者', M:'贴近并排除威胁', R:'在外围接应或施压'};
  const questions = [
    ['一群人要一起过一道难关，你最想负责哪一块？', ['我想站在前面，替大家接住压力。','我想照看同伴，让遇险的人缓过来。','我愿意贴近难缠的对手，把麻烦解决。','我喜欢留出距离，从外围出手或接应。']],
    ['开局时，你更盼着哪一种局面？', ['我能提前看清来势，按自己的安排应对。','情况随时会变，正好让我临场拿主意。']],
    ['哪种节奏更容易让你玩得投入？', ['一直接得上手，一点点把事情推向前。','看准最要紧的那一刻，出手就能见分晓。']],
    ['一件难事办成时，你更享受哪部分？', ['靠自己的判断，把手上这一件办妥。','跟队友对上步子，让对方把关键一步走好。']],
    ['忙起来时，你希望把注意力放在哪儿？', ['盯紧一个要紧的目标，直到它有了结果。','来回照看几个目标，不让其中一处掉队。']]
  ];
  const roleChoices = {5:'GRHM',7:'HGMR',8:'MGH-',9:'RGHM'};
  function combatEvidence(history) {
    const events = {G:new Map(),H:new Map(),M:new Map(),R:new Map()};
    for (const {q,c} of history) {
      const role = roleChoices[q]?.[c];
      if (!events[role]) continue;
      const event = q < 8 ? q : 8;
      if (!events[role].has(event)) events[role].set(event, []);
      events[role].get(event).push(q);
    }
    return events;
  }
  function analyze(history, answers = [], profiles = travelProfiles) {
    const events = combatEvidence(history);
    const chosen = new Map(history.map(({q,c}) => [q,letters[c]]));
    const roles = Object.keys(events);
    const counts = Object.fromEntries(roles.map(r => [r,events[r].size]));
    const highest = Math.max(...Object.values(counts));
    const leaders = roles.filter(r => counts[r] === highest);
    const reliable = leaders.length === 1 && highest >= 2 &&
      roles.every(r => r === leaders[0] || highest - counts[r] >= 2);
    const supported = roles.filter(r => highest === 0 || counts[r] > 0 && highest - counts[r] <= 1);
    const stated = 'GHMR'[answers[0]];
    const conflict = Boolean(stated && !supported.includes(stated));
    const active = stated && !conflict ? [stated] : [...new Set(stated ? [...supported,stated] : supported)];
    const hasRole = !conflict && (reliable || Boolean(stated && counts[stated] >= 1));
    const groups = active.map(role => {
      const scored = profiles.filter(p => p.role === role).map(p => {
        const scenes = [6,7,8].filter((q,i) => p.methods[i] === chosen.get(q));
        const agrees = [], differs = [];
        for (let i=0; i<4; i++) {
          const value = letters[answers[i+1]];
          if (!value || p.prefs[i] === '-') continue;
          (p.prefs[i] === value ? agrees : differs).push(i+1);
        }
        // A blank in the editorial table supplies neither support nor a contradiction.
        return {profile:p, scenes, agrees, differs, score:scenes.length + agrees.length - differs.length};
      });
      const best = Math.max(...scored.map(s => s.score));
      const head = scored.filter(s => s.score === best);
      const other = scored.filter(s => s.score < best);
      const runner = Math.max(-Infinity,...other.map(s => s.score));
      const front = head.length === 1 ? head[0] : null;
      // Positive contrasts require two independent observations. Missing editorial values
      // and two readings of the same bridge incident cannot establish separation.
      function contrasts(a,b) {
        const story = a.scenes.filter(q => b.profile.methods[q-6] !== '-' && !b.scenes.includes(q));
        const prefs = a.agrees.filter(i => b.differs.includes(i));
        return story.length + prefs.length;
      }
      const canSeparate = front && front.scenes.length >= 2 && best-runner >= 2;
      const uncertain = canSeparate ? other.filter(s => contrasts(front,s) < 2 && (s.scenes.length || s.agrees.length)) : [];
      const clear = Boolean(hasRole && reliable && role === leaders[0] && stated === role &&
        front && front.scenes.length >= 2 && front.agrees.length >= 2 && best-runner >= 2 && !uncertain.length);
      let candidates = clear ? head : scored.filter(s => (s.score >= best-1 && (s.scenes.length || s.agrees.length || best <= 0)) || uncertain.includes(s));
      if (!clear && candidates.length === 1 && other.some(s => s.scenes.length || s.agrees.length)) candidates = scored.filter(s => s.score >= runner && (s.scenes.length || s.agrees.length));
      return {role, candidates, head, clear};
    });
    const state = !hasRole ? '多种可能' : groups.length === 1 && groups[0].clear ? '明确推荐' : '相近推荐';
    return {events,counts,leaders,reliable,stated,conflict,groups,state};
  }
  function followup(history, profiles = travelProfiles) {
    const result = analyze(history, [], profiles);
    if (result.leaders.length > 1) return 'role';
    if (!result.reliable) return null;
    const candidates = result.groups[0].candidates.map(c => c.profile);
    const axes = ['how','where','scope'].map((key,i) => {
      const categories = candidates.map(p => p.methods[i]);
      if (categories.includes('-') || i===1 && categories.includes('A') || i===2 && categories.includes('C')) return {key,pairs:0};
      const pairs = categories.reduce((sum,a,j) => sum + categories.slice(j+1).filter(b => a!==b).length,0);
      return {key,pairs};
    });
    const best = Math.max(...axes.map(axis => axis.pairs));
    const useful = axes.filter(axis => axis.pairs === best && best > 0);
    return useful.length === 1 ? useful[0].key : null;
  }
  function next(history) {
    const last = history.at(-1)?.q || 0;
    if (last === 9) return followup(history) ? 10 : 11;
    if (last === 12) {
      if ([0,3].includes(history.at(-1).c)) return 13;
      return history.find(s => s.q === 3).c === 1 ? 15 : 14;
    }
    if (last === 13) return 17;
    if (last === 14 || last === 15) return 16;
    return last >= 16 ? null : last+1;
  }
  function scene(q, group) {
    return q === 10 && travelFollowups[group]
      ? {...travelScenes[q], ...travelFollowups[group]} : travelScenes[q];
  }
  return {roleNames,questions,analyze,followup,next,scene};
})();
