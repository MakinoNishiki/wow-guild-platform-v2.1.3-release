// Detailed view of the same successful readings used by the homepage.
window.mountWowTokenTrend = function (panel, formatGold, formatTime, onPeriod) {
  'use strict';
  const hour = 3_600_000;
  // The CN status service currently reports ~10-minute observations, with small clock jitter.
  const expectedStep = 600_000;
  const date = new Intl.DateTimeFormat('zh-CN', { timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit' });
  const left = 61, right = 391, top = 12, bottom = 116;
  const chart = panel.querySelector('svg');
  const fields = Object.fromEntries(Array.from(panel.querySelectorAll('[data-value]'), el => [el.dataset.value, el]));
  const range = panel.querySelector('.token-range');
  const periods = panel.querySelectorAll('[data-hours]');
  let state = {};
  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let hours = 6, samples = [], end = Date.now(), rows = [], selectedAt = null;
  let yMin = 0, yMax = 1, marker;
  let plotStart, plotDuration;
  const x = at => left + (right - left) * (at - plotStart) / plotDuration;
  const y = gold => bottom - (bottom - top) * (gold - yMin) / (yMax - yMin);

  function svgNode(tag, attrs, parent = chart) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    parent.append(node);
    return node;
  }
  function readPoint(at, row) {
    marker.replaceChildren();
    selectedAt = row ? row.at : null;
    if (at == null) {
      fields.reading.textContent = '所选时段暂无报价';
      return;
    }
    const pos = x(at);
    svgNode('line', { x1: pos, x2: pos, y1: top, y2: bottom, class: 'token-guide' }, marker);
    if (row) svgNode('circle', { cx: pos, cy: y(row.gold), r: 3.6, class: 'token-selected' }, marker);
    fields.reading.textContent = formatTime.format(at) + ' · ' + (row ? formatGold.format(row.gold) + ' 金币' : '未采到报价');
    if (row) {
      chart.setAttribute('aria-valuenow', rows.indexOf(row) + 1);
      chart.setAttribute('aria-valuetext', fields.reading.textContent);
    }
  }
  function drawRange() {
    if (!range) return;
    range.hidden = true;
    if (!state.live || samples.length < 2) return;
    const price = samples.at(-1).gold;
    let low = price, high = price;
    for (const row of samples) {
      low = Math.min(low, row.gold);
      high = Math.max(high, row.gold);
    }
    if (low === high) return;
    const span = end - samples[0].at;
    const label = span >= (720 * hour - expectedStep) ? '近 30 天' : '自 ' + formatTime.format(samples[0].at) + ' 起';
    const pos = (price - low) / (high - low);
    fields.rangeLabel.textContent = '当前价位 · ' + label;
    fields.rangeLow.textContent = '低 ' + formatGold.format(low);
    fields.rangeHigh.textContent = '高 ' + formatGold.format(high);
    fields.position.textContent = price === high ? '最高点' : price === low ? '最低点' : '区间 ' + Math.round(pos * 100) + '%';
    range.style.setProperty('--position', (pos * 100) + '%');
    range.title = '当前价在已记录最低价与最高价之间的位置，最多统计近 30 天。';
    range.hidden = false;
  }
  function draw() {
    if (selectedAt === rows.at(-1)?.at) selectedAt = null;
    const start = end - hours * hour;
    rows = samples.filter(row => row.at >= start && row.at <= end);
    const first = rows[0], last = rows.at(-1);
    // Cold start: use the actual time axis so the first two quotes stay readable even at 30 days.
    // Do not collapse gaps between readings or cut off a missing tail during an outage.
    const partial = rows.length > 1 && first.at - start > expectedStep * 1.5;
    plotStart = partial ? first.at : start;
    plotDuration = end - plotStart;
    const lowest = rows.reduce((min, row) => row.gold < min.gold ? row : min, first);
    const highest = rows.reduce((max, row) => row.gold > max.gold ? row : max, first);
    for (const [name, row] of [['low', lowest], ['high', highest]]) {
      fields[name].textContent = row ? formatGold.format(row.gold) : '—';
      fields[name + 'Time'].textContent = row ? formatTime.format(row.at) : '';
    }
    const delta = rows.length > 1 ? last.gold - first.gold : null;
    const sign = delta > 0 ? '+' : '';
    fields.change.textContent = delta === null ? '—' : sign + formatGold.format(delta) + ' 金';
    fields.percent.textContent = delta === null ? '' : sign + (100 * delta / first.gold).toFixed(2) + '%';
    if (fields.mean) fields.mean.textContent = rows.length ? formatGold.format(Math.round(rows.reduce((sum,r) => sum + r.gold, 0) / rows.length)) : '—';
    const gaps = rows.some((row,i) => i && row.at - rows[i-1].at > expectedStep * 1.5);
    const incomplete = !first || first.at - start > expectedStep * 1.5 || end - last.at > expectedStep * 1.5 || gaps;
    fields.change.previousElementSibling.textContent = incomplete ? '已采时段涨跌' : '区间涨跌';
    fields.change.dataset.direction = delta > 0 ? 'up' : delta < 0 ? 'down' : '';
    const scope = rows.length > 1 ? (partial ? ' · 仅有 ' : ' · ') + formatTime.format(first.at) + ' 至 ' + formatTime.format(last.at) : '';
    const label = state.market ? '官方报价 ' : '示例报价 ';
    fields.coverage.textContent = (state.backup ? '备用价不计入走势 · ' : '') +
      (rows.length ? label + rows.length + ' 次' + scope + (gaps ? ' · 断线处缺记录' : '') : '仅统计已记录的官方报价');
    if (fields.hint) {
      fields.hint.hidden = rows.length > 1;
      fields.hint.textContent = state.loading ? '正在加载走势…' : rows.length ? '已记录首个报价，等待下一次更新' : '所选时段暂无官方报价';
    }
    drawRange();
    chart.replaceChildren();
    chart.setAttribute('role', rows.length ? 'slider' : 'img');
    chart.setAttribute('aria-label', '近 ' + (hours > 24 ? hours / 24 + ' 天' : hours + ' 小时') + '时光徽章报价' + (rows.length ? '，左右键逐点查看' : '，暂无采样'));
    chart.setAttribute('tabindex', rows.length ? '0' : '-1');
    for (const name of ['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) chart.removeAttribute(name);
    if (rows.length) {
      chart.setAttribute('aria-valuemin', '1');
      chart.setAttribute('aria-valuemax', rows.length);
      chart.setAttribute('aria-valuenow', rows.length);
      chart.setAttribute('aria-valuetext', formatTime.format(last.at) + ' · ' + formatGold.format(last.gold) + ' 金币');
      const rawStep = Math.max(1, (highest.gold - lowest.gold) / 3);
      const scale = 10 ** Math.floor(Math.log10(rawStep));
      const step = [1, 2, 5, 10].find(n => n * scale >= rawStep) * scale;
      yMin = Math.floor(lowest.gold / step) * step;
      yMax = Math.ceil(highest.gold / step) * step;
      if (yMin === yMax) { yMin = Math.max(0, yMin - step); yMax += step; }
      for (let price = yMin; price <= yMax; price += step) {
        const pos = y(price);
        svgNode('line', { x1: left, x2: right, y1: pos, y2: pos, class: 'token-grid' });
        svgNode('text', { x: left - 6, y: pos + 3, 'text-anchor': 'end' }).textContent = formatGold.format(price);
      }
      let path = '';
      rows.forEach((row, i) => {
        const separated = !i || row.at - rows[i - 1].at > expectedStep * 1.5;
        path += (separated ? 'M' : 'L') + x(row.at) + ' ' + y(row.gold);
        if (separated || i === rows.length - 1) svgNode('circle', { cx: x(row.at), cy: y(row.gold), r: 2, class: 'token-dot' });
      });
      svgNode('path', { d: path, class: 'token-line' });
    }
    for (const fraction of [0, 0.5, 1]) {
      const at = plotStart + plotDuration * fraction;
      svgNode('text', { x: x(at), y: 138, 'text-anchor': ['start', 'middle', 'end'][fraction * 2] }).textContent =
        plotDuration >= 48 * hour ? date.format(at) : plotDuration >= 12 * hour ? formatTime.format(at) : clock.format(at);
    }
    marker = svgNode('g', {});
    const active = rows.find(row => row.at === selectedAt) || last;
    readPoint(active?.at, active);
  }
  chart.addEventListener('pointermove', event => {
    if (rows.length < 2) return;
    const rect = chart.getBoundingClientRect();
    const pos = (event.clientX - rect.left) / rect.width * 400;
    if (pos < left || pos > right) { readPoint(rows.at(-1).at, rows.at(-1)); return; }
    const at = plotStart + (pos - left) / (right - left) * plotDuration;
    const nearest = rows.reduce((best, row) => Math.abs(row.at - at) < Math.abs(best.at - at) ? row : best);
    const pixelTime = plotDuration / (right - left);
    if (Math.abs(at - nearest.at) <= Math.max(expectedStep * .65, pixelTime / 2)) readPoint(nearest.at, nearest);
    else readPoint(at, null);
  });
  chart.addEventListener('pointerleave', () => {
    const row = (document.activeElement === chart && rows.find(item => item.at === selectedAt)) || rows.at(-1);
    readPoint(row?.at, row);
  });
  chart.addEventListener('focus', () => { const row = rows.at(-1); readPoint(row?.at, row); });
  chart.addEventListener('blur', () => { const row = rows.at(-1); readPoint(row?.at, row); });
  chart.addEventListener('keydown', event => {
    if (!rows.length) return;
    const current = rows.findIndex(row => row.at === selectedAt);
    let index = current < 0 ? rows.length - 1 : current;
    switch (event.key) {
      case 'ArrowRight': case 'ArrowUp': index = Math.min(rows.length - 1, index + 1); break;
      case 'ArrowLeft': case 'ArrowDown': index = Math.max(0, index - 1); break;
      case 'Home': index = 0; break;
      case 'End': index = rows.length - 1; break;
      default: return;
    }
    event.preventDefault();
    readPoint(rows[index].at, rows[index]);
  });
  periods.forEach(button => button.addEventListener('click', () => {
    if (hours === +button.dataset.hours) return;
    hours = +button.dataset.hours;
    periods.forEach(b => b.setAttribute('aria-pressed', String(button === b)));
    selectedAt = null;
    draw();
    onPeriod?.(hours, rows.length);
  }));
  return function update(history, windowEnd, next = {}) {
    if (state.market !== next.market) selectedAt = null;
    state = next;
    samples = history.filter(r => r.at >= windowEnd - 720 * hour && r.at <= windowEnd);
    end = windowEnd;
    draw();
  };
};
