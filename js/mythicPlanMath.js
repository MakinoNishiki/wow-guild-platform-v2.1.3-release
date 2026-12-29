// REQ-257 · 至暗之夜按季限时试算。验证与适用范围见 design-plans/req257-math.md。
(function (root) {
  'use strict';
  const SEASON = 'season-mn-2';
  // 白名单逐季核验，往季不自动继承未来计分规则。
  const rules = Object.freeze({
    'season-mn-1': { base:155, step:15, jumps:[5,7,10,12], perPercent:0.375, cap:40, revision:'mn1-v1' },
    'season-mn-2': { base:155, step:15, jumps:[5,7,10,12], perPercent:0.375, cap:40, revision:'mn2-v1' }
  });
  for (const rule of Object.values(rules)) { Object.freeze(rule.jumps); Object.freeze(rule); }
  const MIN_LEVEL = 2;
  const MAX_LEVEL = 30; // 本工具的试算边界，不代表游戏限制。
  const EPS = 1e-8;
  const clean = n => Math.round(n * 1e8) / 1e8;
  const inRange = n => Number.isInteger(n) && n >= MIN_LEVEL && n <= MAX_LEVEL;
  const invalid = error => ({ status: 'invalid', error, rows: [] });

  // margin 是剩余时间百分数。超时分直接读来源，不使用限时公式推算。
  function score(level, margin = 0, season = SEASON) {
    if (!Object.hasOwn(rules,season)) return NaN;
    const rule = rules[season];
    if (level === 0) return 0;
    if (!inRange(level) || !Number.isFinite(margin) || margin < 0 || margin > 100) return NaN;
    const extra = rule.jumps.filter(step => level >= step).length;
    return rule.base + rule.step * (level - 2 + extra) + rule.perPercent * Math.min(margin, rule.cap);
  }

  // 仅当通关用时能复现来源显示分时才保留小数精度。角色总分另与来源核对。
  function runValue(row, season) {
    const { timerMs, durationMs, level, score: shown } = row;
    if (row.inTime === false || !Number.isFinite(timerMs) || !Number.isFinite(durationMs)
      || durationMs <= 0 || durationMs > timerMs) return shown;
    const timer = timerMs % 1000 === 999 ? timerMs - 999 : timerMs;
    if (durationMs > timer) return shown;
    const raw = score(level, 100 * (timer - durationMs) / timer, season);
    return Math.abs(raw - shown) < 0.05 + EPS ? raw : shown;
  }

  function check(input) {
    if (!input || !Number.isFinite(input.target) || input.target <= 0) return '请输入大于 0 的目标分数。';
    if (input.target > Number.MAX_SAFE_INTEGER) return '目标分数过大，请核对输入。';
    if (input.season !== undefined && !Object.hasOwn(rules,input.season)) return '该赛季的计分规则尚未核实。';
    if (input.mode !== undefined && !['steady', 'fast'].includes(input.mode)) return '请选择冲分路线。';
    if (input.cap != null && !inRange(input.cap)) return '最高层数需为 2 到 30 的整数。';
    if (input.margin !== undefined && (!Number.isFinite(input.margin) || input.margin < 0 || input.margin > 40))
      return '剩余时间请填 0% 到 40%。';
    if (input.current != null && (!Number.isFinite(input.current) || input.current < 0)) return '请核对角色总分。';
    if (!Array.isArray(input.rows) || input.rows.length !== 8) return '请核对本赛季的 8 个副本。';
    const seen = new Set();
    for (const row of input.rows) {
      if (!row || !(Number.isInteger(row.id) || typeof row.id === 'string' && row.id.trim())
        || seen.has(String(row.id))) return '副本编号缺失或重复，请重新获取。';
      seen.add(String(row.id));
      if (!Number.isFinite(row.score) || row.score < 0 || row.score > score(MAX_LEVEL, 40, input.season)
        || !(inRange(row.level) || row.level === 0 && row.score === 0)) return '请核对各副本的分数和层数。';
    }
    return '';
  }

  // 固定层数时所有本的预计新分相同，因此依次补最低分的本能以最少趟数达标。
  function runsNeeded(sorted, wanted, value) {
    let rest = wanted;
    for (let i = 0; i < sorted.length && sorted[i].value < value; i++) {
      rest -= value - sorted[i].value;
      if (rest <= EPS) return i + 1;
    }
    return Infinity;
  }

  function plan(input) {
    const error = check(input);
    if (error) return invalid(error);
    const { target, mode = 'steady', margin = 0 } = input;
    const rows = input.rows.map(row => ({ ...row, nextLevel: 0, nextScore: row.score, gain: 0, priority: 0 }));
    const sum = rows.reduce((s, row) => s + row.score, 0);
    const current = input.current ?? clean(sum);
    if (Math.abs(sum - current) > 0.5 + EPS) return invalid('角色总分和各本成绩不一致，请刷新或改用手动试算。');
    const gap = clean(Math.max(0, target - current));
    const base = { current, target, gap, mode, margin, rows };
    if (!gap) return { ...base, status: 'met', total: current, gain: 0, surplus: clean(current - target),
      runs: 0, maxLevel: 0, cap: input.cap ?? MAX_LEVEL, requiredCap: 0 };

    const sorted = rows.map((row, index) => ({ row, index, value: runValue(row, input.season) }));
    const rawTotal = sorted.reduce((s, item) => s + item.value, 0);
    // 不能同时复现总分时，保留来源总分和各本显示值，只叠加实际可提升的部分。
    const exact = Math.abs(rawTotal - current) < 0.05 + EPS;
    if (!exact) for (const item of sorted) item.value = item.row.score;
    sorted.sort((a, b) => a.value - b.value || a.index - b.index);
    const start = exact ? rawTotal : current;
    const wanted = Math.max(EPS, target - start);
    let requiredCap = MIN_LEVEL;
    while (requiredCap <= MAX_LEVEL && runsNeeded(sorted, wanted, score(requiredCap, margin, input.season)) === Infinity)
      requiredCap++;
    const cap = input.cap ?? Math.min(MAX_LEVEL, requiredCap + 2);
    const feasible = requiredCap <= cap;
    const ceiling = mode === 'steady' && feasible ? requiredCap : cap;
    const ceilingScore = score(ceiling, margin, input.season);
    const count = feasible ? runsNeeded(sorted, wanted, ceilingScore)
      : sorted.filter(item => item.value < ceilingScore).length;
    const chosen = sorted.slice(0, count).sort((a, b) => b.value - a.value || a.index - b.index);

    // 在已选趟数内逐步降低最高层。先给当前成绩较高的本分配较高层，避免不必要的跨层。
    let needed = chosen.reduce((s, item) => s + item.value, wanted);
    let total = start;
    chosen.forEach(({ row, value }, i) => {
      let level = ceiling;
      while (feasible && level > MIN_LEVEL && score(level - 1, margin, input.season) * (count - i) >= needed - EPS)
        level--;
      row.nextLevel = level;
      row.nextScore = score(level, margin, input.season);
      row.gain = clean(row.nextScore - value);
      total += row.nextScore - value;
      needed -= row.nextScore;
    });
    chosen.sort((a, b) => b.row.gain - a.row.gain || a.row.nextLevel - b.row.nextLevel || a.index - b.index)
      .forEach(({ row }, index) => { row.priority = index + 1; });
    if (!count || total < current) total = current; // 来源总分已取整，极小增益不可显示为掉分。
    return { ...base, status: feasible ? 'ok' : 'unreachable', cap, requiredCap: requiredCap <= MAX_LEVEL ? requiredCap : null,
      runs: count, maxLevel: Math.max(...rows.map(row => row.nextLevel)), total: clean(total),
      gain: clean(total - current), surplus: clean(total - target) };
  }

  const api = Object.freeze({ SEASON, rules, MIN_LEVEL, MAX_LEVEL, score, plan });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WBMythicPlanMath = api;
})(typeof window !== 'undefined' ? window : globalThis);
