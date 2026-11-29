// Review-stage mechanic diagrams. Seconds on the ruler are local to the illustration.
// Each scene is sampled from absolute time so reverse seeks and low frame rates give the same result.
(() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const color = {
    boss: '#d293ac',
    player: '#8dc9d3',
    tank: '#c6ac81',
    poison: '#cadd68',
    danger: '#f69577',
    spirit: '#b6a7f1',
  };
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const ratio = (t, start, end) => clamp((t - start) / (end - start));
  const glide = (t, start, end) => {
    const u = ratio(t, start, end);
    return u * u * (3 - 2 * u);
  };
  const mix = (a, b, u) => a + (b - a) * u;
  let cleanup = null;

  function node(parent, tag, attrs, label) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (label) el.textContent = label;
    parent.appendChild(el);
    return el;
  }
  function position(el, x, y) {
    el.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
  }
  function opacity(el, value) {
    el.setAttribute('opacity', value);
  }
  function ink(parent, x, y, label, fill) {
    return node(
      parent,
      'text',
      { x, y, fill: fill || '#f0eddf', class: 'motion-ink', 'text-anchor': 'middle' },
      label,
    );
  }
  const shapes = {
    boss: 'M-8 -4 -5 -9 0 -5 6 -9 9 -4 4 5 0 9 -4 5Z',
    tank: 'M-7 -7 0 -9 7 -7 7 1 Q5 6 0 9 Q-5 6 -7 1Z',
    player: 'M0 -7 6 0 0 7 -6 0Z',
    healer: 'M-2 -7H2V-2H7V2H2V7H-2V2H-7V-2H-2Z',
    egg: 'M0 -9 C5 -9 9 0 7 5 Q0 12 -7 5 C-9 0 -5 -9 0 -9Z',
    add: 'M-8 -5 -2 -2 0 -9 3 -2 8 -5 6 4 0 8 -6 4Z',
  };
  function actor(s, name, x, y, kind = 'player', tint = color.player) {
    const g = node(s.people, 'g', { 'data-actor': name });
    position(g, x, y);
    node(g, 'circle', { r: 13, fill: '#172128', stroke: tint, 'stroke-width': 1.6 });
    node(g, 'path', { d: shapes[kind], fill: tint });
    ink(g, 0, 30, name);
    return g;
  }
  // Unit-local coordinates keep each nameplate attached during movement, seeking and knockback.
  function unitEffect(unit, spellId, x = 0, y = -41) {
    const spell = TacticsData.byId.get(spellId) || {
      name: spellId === 57994 ? '风剪' : '法术反制',
      image: 'art/' + spellId + '.jpg',
    };
    const width = 86;
    const g = node(unit, 'g', { class: 'motion-unit-effect', 'data-spell': spellId, display: 'none' });
    position(g, x - width / 2, y);
    const title = node(g, 'title', {}, spell.name);
    node(g, 'rect', { width, height: 23, rx: 3, class: 'motion-hud-back' });
    node(g, 'image', { href: spell.image, x: 2, y: 2, width: 19, height: 19 });
    const text = node(g, 'text', { x: 25, y: 16, class: 'motion-hud-label' });
    return (label) => {
      g.setAttribute('display', label ? 'inline' : 'none');
      if (!label) return;
      if (text.textContent === label) return;
      text.textContent = label;
      title.textContent = (unit.dataset.actor || unit.dataset.anchor) + ' · ' + spell.name + ' · ' + label;
    };
  }
  function unitCast(unit, spellId) {
    const spell = TacticsData.byId.get(spellId);
    const width = 60;
    const g = node(unit, 'g', { class: 'motion-unit-cast', 'data-spell': spellId, display: 'none' });
    position(g, -width / 2, -36);
    const title = node(g, 'title', {}, spell.name);
    node(g, 'rect', { width, height: 18, rx: 2, class: 'motion-hud-back' });
    const bar = node(g, 'rect', { x: 1, y: 1, height: 16, class: 'motion-hud-progress' });
    node(g, 'image', { href: spell.image, x: 2, y: 2, width: 14, height: 14 });
    const text = node(g, 'text', { x: 38, y: 13, 'text-anchor': 'middle', class: 'motion-cast-timer' });
    node(g, 'text', { x: width / 2, y: -4, 'text-anchor': 'middle', class: 'motion-cast-name' }, spell.name);
    return (label, progress = 0, state = 'casting') => {
      g.setAttribute('display', label ? 'inline' : 'none');
      if (!label) return;
      g.setAttribute('data-state', state);
      bar.setAttribute('width', (width - 2) * clamp(progress));
      if (text.textContent !== label) {
        text.textContent = label;
        title.textContent = unit.dataset.actor + ' · ' + spell.name + ' · ' + label;
      }
    };
  }
  function countdown(t, start, end, label = '') {
    return t >= start && t < end ? label + Math.max(1, Math.ceil(end - t - 0.000001)) + '秒' : '';
  }
  function zone(s, x, y, radius, label) {
    node(s.floor, 'circle', {
      cx: x,
      cy: y,
      r: radius,
      stroke: color.poison,
      'stroke-dasharray': '5 4',
      fill: '#b4d26e',
      'fill-opacity': 0.075,
    });
    ink(s.floor, x, y - radius - 5, label, '#cfd89b');
  }
  function ring(s, x, y, radius, tint) {
    const el = node(s.effects, 'circle', { cx: x, cy: y, r: 1, fill: 'none', stroke: tint, 'stroke-width': 3 });
    return (phase) => {
      const p = clamp(phase);
      el.setAttribute('r', 5 + radius * p);
      opacity(el, p === 0 ? 0 : Math.min(1, (1 - p) * 2));
    };
  }
  function beam(s, x, y, endX, endY, tint) {
    const g = node(s.effects, 'g', { stroke: tint });
    const line = node(g, 'line', { x1: x, y1: y, 'stroke-width': 3, 'stroke-linecap': 'round' });
    const orb = node(g, 'circle', { r: 5, fill: '#fff4ce' });
    return (progress) => {
      const p = clamp(progress),
        ex = mix(x, endX, p),
        ey = mix(y, endY, p);
      line.setAttribute('x2', ex);
      line.setAttribute('y2', ey);
      orb.setAttribute('cx', ex);
      orb.setAttribute('cy', ey);
      opacity(g, p > 0 && p < 1 ? 1 : 0);
    };
  }
  function cast(t, start, length, name) {
    return {
      fill: ratio(t, start, start + length),
      label: name + ' · ' + Math.max(0, length - Math.max(0, t - start)).toFixed(1) + ' 秒',
    };
  }
  const status = (label, fill = 1) => ({ label, fill });
  const ongoingTick = (t, start, interval) => (t < start ? 0 : ((t - start) % interval) / interval);
  function interrupt(s, id, branch) {
    const echo = id === 1310764,
      length = echo ? 2.5 : 1.5;
    const name = echo ? '险恶回音' : '恶意',
      add = echo ? '疫鳞尖啸者' : '厄鳞守卫';
    const caster = actor(s, add, 240, 90, 'add', color.boss);
    const main = actor(s, '主断 · 萨满', 115, 138, 'player', '#79b7ff');
    const backup = actor(s, '备断 · 法师', 365, 138, 'player', '#a7ddfa');
    const castBar = unitCast(caster, id);
    const waveEffects = [main, backup].map((unit) => unitEffect(unit, id));
    const windBadge = unitEffect(main, 57994),
      counterBadge = unitEffect(backup, 2139);
    const wind = beam(s, 115, 138, 240, 90, '#a8e8e0');
    const counter = beam(s, 365, 138, 240, 90, '#b5a2ff');
    const raidHits = [115, 365].map((x) => ring(s, x, 138, 22, color.danger));
    const shock = ring(s, 240, 90, branch === 'miss' ? 175 : 32, branch === 'miss' ? color.poison : '#e8e6c1');
    const start = 0.7,
      end = start + length,
      impact = start + length * (branch === 'main' ? 0.52 : 0.86);
    const action =
      branch === 'main' ? '主断施放风剪' : branch === 'backup' ? '备断施放法术反制' : '两位打断者均未出手';
    const finish = branch === 'miss' ? end + 6 : end + 1.3;
    const result =
      branch === 'miss' ? (echo ? '全团昏迷 6 秒并持续受伤' : '接下来 6 秒全团每秒受伤') : '施法中断，继续集火';
    return {
      end: finish,
      steps: [
        [0, '确认施法目标'],
        [start, add + '开始施放' + name],
        [branch === 'miss' ? end : impact, result],
        ...(branch === 'miss' ? [[finish, echo ? '昏迷解除' : '全团持续伤害结束']] : []),
      ],
      paint(t, pose = t) {
        wind(branch === 'main' ? ratio(pose, impact - 0.32, impact) : 0);
        counter(branch === 'backup' ? ratio(pose, impact - 0.32, impact) : 0);
        shock(branch === 'miss' ? ongoingTick(pose, end, 1) : ratio(pose, impact, impact + 0.65));
        const landed = branch === 'miss' && t >= end;
        const interrupted = branch !== 'miss' && t >= impact;
        windBadge(
          branch === 'main' && t >= impact - 0.32
            ? '风剪'
            : branch === 'backup' && t >= start + length * 0.35
              ? '不可用'
              : '',
        );
        counterBadge(branch === 'backup' && t >= impact - 0.32 ? '法术反制' : '');
        if (t < start) castBar('待施法', 0, 'ready');
        else if (interrupted) castBar('已中断', (impact - start) / length, 'interrupted');
        else if (t >= start && t < end) castBar((end - t).toFixed(1) + '秒', ratio(t, start, end));
        else castBar('');
        for (const effect of waveEffects)
          effect(branch === 'miss' ? countdown(t, end, finish, echo ? '昏迷' : '伤害') : '');
        for (const hit of raidHits) hit(landed && t < finish ? ongoingTick(pose, end, 1) : 0);
        if (t < start) return status('选中' + add, 0);
        if (branch === 'miss' && t >= finish) return status(echo ? '昏迷解除' : '持续伤害结束');
        if (branch === 'miss' && t >= end) return status(result + ' · 剩余 ' + Math.ceil(finish - t) + ' 秒');
        if (branch !== 'miss' && t >= impact)
          return status(action + ' → ' + name + '已中断', (impact - start) / length);
        const bar = cast(t, start, length, name);
        if (branch === 'backup' && t >= start + length * 0.35) bar.label += ' · 主断不可用';
        return bar;
      },
    };
  }

  function coils(s, lockout) {
    actor(s, '血腥响尾', 424, 99, 'add', color.boss);
    zone(s, 322, 150, 35, '面尾右 · 第一击');
    zone(s, 322, 62, 35, '面尾左 · 第二击');
    const first = actor(s, '第一组', 181, 143),
      second = actor(s, '第二组', 177, 74, 'player', color.tank);
    const echo = ring(s, 322, 150, 48, color.spirit);
    const echo2 = ring(s, 322, 62, 48, color.spirit);
    const impact = node(s.effects, 'g', { 'data-anchor': '冲击点' });
    position(impact, 408, 40);
    const waveBadge = unitEffect(impact, 1287265, 0, 0);
    const firstLock = unitEffect(first, 1300685),
      secondLock = unitEffect(second, 1300685);
    return {
      end: 10,
      steps: [
        [0, '第一组进入冲击点分摊'],
        [2, '第一组获得灵魂绞杀者，5 秒内无法再分摊'],
        [5, '第二组接下一击'],
        [7, '第一组的 5 秒限制结束'],
      ],
      paint(t, pose = t) {
        const approach = glide(pose, 0, 1.8),
          leave = glide(pose, 2.3, 4.4),
          take = glide(pose, 2.45, 4.6);
        position(first, 181 + 141 * approach - 82 * leave, 143 + 7 * approach);
        position(second, 177 + 145 * take, 74 - 12 * take);
        firstLock(countdown(t, 2, 7, '锁定'));
        secondLock(countdown(t, 5, 10, '锁定'));
        waveBadge(t < 2.55 ? '第一击' : t >= 4.65 && t < 5.6 ? '第二击' : '');
        echo(ratio(pose, 1.85, 2.75));
        echo2(ratio(pose, 4.9, 5.85));
        if (t >= 2 && t < 7) return status('第一组 · 禁止再次分摊 ' + (7 - t).toFixed(1) + ' 秒', (7 - t) / 5);
        return status(
          t < 2 ? '第一组向分摊圈集合' : lockout ? '灵魂绞杀者消退' : '第二组已分摊第二击',
          t < 2 ? approach : 1,
        );
      },
    };
  }
  function tail(s) {
    const boss = actor(s, '乌拉特克', 210, 103, 'boss', color.boss);
    const castBar = unitCast(boss, 1296301);
    zone(s, 210, 103, 72, '35 码');
    const inner = actor(s, '内圈', 248, 139, 'tank', color.tank);
    const outside = actor(s, '外圈', 392, 102);
    const insideHit = unitEffect(inner, 1296301, 23),
      outsideHit = unitEffect(outside, 1296301);
    const arc = node(s.effects, 'path', {
      d: 'M210 103L225 31A74 74 0 0 1 275 137Z',
      fill: color.poison,
      'fill-opacity': 0.34,
    });
    const tick = ring(s, 392, 102, 24, color.poison);
    return {
      end: 14,
      steps: [
        [0, '横扫前确认自己在 35 码内还是外'],
        [4, '内圈被击退，外圈受到首击'],
        [6, '外圈每 2 秒受伤一次，持续 10 秒'],
      ],
      paint(t, pose = t) {
        arc.setAttribute('transform', 'rotate(' + ratio(pose, 3.85, 4.55) * 325 + ' 210 103)');
        opacity(arc, 0.22 + 0.65 * (1 - glide(pose, 4.25, 5)));
        const push = glide(pose, 4, 4.53);
        castBar(t < 4 ? (4 - t).toFixed(1) + '秒' : '', t / 4);
        insideHit(t >= 4 && t < 5 ? '击退' : '');
        outsideHit(countdown(t, 4, 14, '受伤'));
        position(inner, 248 + 52 * push, 139 + 20 * push);
        tick(t < 14 ? ongoingTick(pose, 4, 2) : 0);
        return t < 4
          ? cast(t, 0, 4, '恶臭痛击')
          : status('外圈持续伤害 · 剩余 ' + (14 - t).toFixed(1) + ' 秒', (14 - t) / 10);
      },
    };
  }
  function rage(s) {
    const boss = actor(s, '乌拉特克', 193, 106, 'boss', color.boss);
    const castBar = unitCast(boss, 1298367);
    zone(s, 193, 106, 66, '攻击范围');
    const tank = actor(s, '承伤坦克', 238, 117, 'tank', color.tank);
    const bites = unitEffect(tank, 1298367, 23);
    const bite = beam(s, 193, 106, 242, 117, color.poison);
    const mark = ring(s, 238, 117, 25, color.danger);
    return {
      end: 8,
      steps: [
        [0, '当前坦克准备应对击退'],
        [5, '坦克被击退，立即回到攻击范围'],
        [6, '坦克在范围内承受连续撕咬'],
      ],
      paint(t, pose = t) {
        const push = glide(pose, 5, 5.17) - glide(pose, 5.18, 5.95);
        castBar(t < 5 ? (5 - t).toFixed(1) + '秒' : '', t / 5);
        bites(countdown(t, 5, 8, '撕咬'));
        position(tank, 238 + 19 * push, 117 + 4 * push);
        mark(ongoingTick(pose, 0, 1.5) * Number(t < 5));
        bite(t < 8 ? ongoingTick(pose, 5, 0.3) : 0);
        return t < 5
          ? cast(t, 0, 5, '蛇母之怒')
          : status('连续撕咬 · 剩余 ' + (8 - t).toFixed(1) + ' 秒', (8 - t) / 3);
      },
    };
  }
  function venom(s, id) {
    const transfer = id === 1295905,
      corpse = id === 1318329;
    const victim = actor(s, '点名者', 195, 101, 'player', color.boss);
    const partner = actor(s, corpse ? '附近队员' : '接毒者', 330, 132, 'player', color.tank);
    if (transfer) zone(s, 195, 101, 53, '7 码');
    const venom = unitEffect(victim, 1295905);
    const expire = unitEffect(partner, 1306086, 38);
    const movingDroplet = beam(s, 195, 101, 227, 129, color.poison);
    const emission = ring(s, corpse ? 195 : 300, corpse ? 101 : 124, corpse ? 160 : 75, color.poison);
    const surface = node(s.floor, 'path', {
      d: 'M185 84L201 83 211 99 205 116 190 118 179 104Z',
      fill: '#b8c2ac',
      stroke: '#e7e9d8',
    });
    const wave = node(s.effects, 'path', {
      d: 'M-32 24Q-5 19 0 -5Q8 -34 28 -42L37 -41Q12 -25 10 -2Q4 25 -32 32Z',
      fill: color.poison,
    });
    if (corpse) {
      const stone = unitEffect(victim, 1318329),
        poison = unitEffect(partner, 1318329);
      return {
        end: 5,
        steps: [
          [0, '毒素即将到期，仍无人接毒'],
          [2, '点名者钙化并昏迷'],
          [3, '尸骸和周围玩家每秒受伤'],
        ],
        paint(t, pose = t) {
          victim.classList.toggle('motion-petrified', t >= 2);
          venom(countdown(t, 0, 2, '毒液'));
          stone(t >= 2 ? '钙化' : '');
          poison(t >= 2 ? '每秒伤害' : '');
          opacity(surface, glide(pose, 1.6, 2.2));
          opacity(wave, 0);
          movingDroplet(0);
          emission(ongoingTick(pose, 2, 1));
          return status(
            t < 2 ? '毒蛇之咬 · 最后 ' + (2 - t).toFixed(1) + ' 秒' : '毒素向周围扩散 · 每秒一次',
            t < 2 ? 1 - t / 2 : 1,
          );
        },
      };
    }
    if (transfer) {
      const boss = actor(s, '乌拉特克', 77, 110, 'boss', color.boss);
      const castBar = unitCast(boss, 1295905);
      return {
        end: 9,
        steps: [
          [0, '毒蛇之咬点名，确认接毒搭档'],
          [5, '点名者中毒，接毒者进入 7 码内'],
          [7.65, '接毒者吸取毒液，获得易爆清除'],
        ],
        paint(t, pose = t) {
          const p = glide(pose, 5, 7.25);
          castBar(t < 5 ? (5 - t).toFixed(1) + '秒' : '', t / 5);
          venom(t < 7.65 ? countdown(t, 5, 20, '毒液') : '');
          expire(countdown(t, 7.65, 12.65, '排毒'));
          position(partner, mix(330, 227, p), mix(145, 129, p));
          movingDroplet(ratio(pose, 7.25, 7.65));
          emission(0);
          opacity(surface, 0);
          opacity(wave, 0);
          if (t < 5) return cast(t, 0, 5, '毒蛇之咬');
          return status(t < 7.65 ? '点名者持续受伤 · 吸毒距离 7 码' : '毒液已转移 · 接手者获得易爆清除', p);
        },
      };
    }
    return {
      end: 7.5,
      steps: [
        [0, '接毒者携带易爆清除'],
        [3, '拉开与队友的距离'],
        [5, '从接毒者位置喷发，并涌出腐蚀浪潮'],
      ],
      paint(t, pose = t) {
        const p = glide(pose, 0, 3.7);
        expire(countdown(t, 0, 5, '排毒'));
        position(partner, mix(223, 300, p), mix(130, 124, p));
        movingDroplet(0);
        opacity(surface, 0);
        emission(ratio(pose, 5, 6.4));
        const w = ratio(pose, 5, 7.5);
        position(wave, 300 + w * 125, 124 - w * 18);
        opacity(wave, w > 0 ? 1 : 0);
        return t < 5 ? cast(t, 0, 5, '排毒倒计时') : status('腐蚀浪潮沿喷发方向推进');
      },
    };
  }
  function tide(s) {
    actor(s, '毒浪起点', 92, 101, 'boss', color.poison);
    const egg = actor(s, '乌拉特克的卵', 307, 99, 'egg', color.tank);
    const add = actor(s, '孵出的子嗣', 307, 99, 'add', color.boss);
    const player = actor(s, '受击队员', 203, 121);
    const venom = unitEffect(player, 1292403);
    const hatch = unitEffect(add, 1292403);
    const wave = node(s.effects, 'path', {
      d: 'M-24 -50Q15 -30 12 -4Q8 23 30 48L14 46Q-8 24 -2 -5Q2 -25 -30 -45Z',
      fill: '#adc850',
      stroke: '#e7efa2',
    });
    const pulse = ring(s, 307, 99, 46, color.poison);
    return {
      end: 11.9,
      steps: [
        [0, '留意浪潮方向与路径上的卵'],
        [1.6, '毒浪沿路径推进'],
        [3.6, '浪潮碰卵，子嗣立即孵化'],
      ],
      paint(t, pose = t) {
        position(wave, mix(90, 391, ratio(pose, 0, 5)), 99);
        opacity(wave, 1 - ratio(pose, 5, 5.6));
        venom(countdown(t, 1.9, 11.9, '毒伤'));
        hatch(t >= 3.6 && t < 5.2 ? '已孵化' : '');
        opacity(egg, t < 3.6 ? 1 : 0);
        opacity(add, t >= 3.6 ? 1 : 0);
        pulse(ratio(pose, 3.6, 4.5));
        return status(t < 3.6 ? '腐蚀浪潮向卵移动' : '接触触发孵化', ratio(t, 0, 3.6));
      },
    };
  }
  function vapor(s) {
    const haze = node(s.floor, 'rect', { x: 48, y: 38, width: 384, height: 127, rx: 24, fill: color.poison });
    const party = [
      actor(s, '队员一', 87, 116),
      actor(s, '队员二', 187, 91),
      actor(s, '队员三', 289, 110),
      actor(s, '治疗者', 390, 132, 'healer', '#a1daae'),
    ];
    const stacks = party.map((unit) => unitEffect(unit, 1286834));
    const echoes = [160, 240, 320].map((x) => ring(s, x, 106, 58, color.poison));
    return {
      end: 5,
      steps: [
        [0, '蒸汽充满房间'],
        [1, '全团开始承受每秒伤害'],
        [3, '观察可叠加的蒸汽效果'],
      ],
      paint(t, pose = t) {
        opacity(haze, 0.04 + 0.13 * glide(pose, 0, 3));
        stacks.forEach((badge) => badge(t >= 1 ? '每秒伤害' : ''));
        echoes.forEach((pulse, i) => pulse(ongoingTick(pose, 0.1 * i, 1)));
        return status('全团每秒受伤 · 留意实际层数', ratio(t, 0, 1));
      },
    };
  }
  function bond(s) {
    const heads = [actor(s, '形态一', 188, 98, 'boss', color.boss), actor(s, '形态二', 330, 98, 'boss', color.boss)];
    const links = heads.map((head) => unitEffect(head, 1302505, 0, -60));
    actor(s, '输出', 92, 143, 'player', color.tank);
    node(s.floor, 'line', { x1: 188, x2: 330, y1: 98, y2: 98, stroke: color.spirit, 'stroke-dasharray': '4 4' });
    const health = [188, 330].map((x) => {
      node(s.people, 'rect', { x: x - 25, y: 66, width: 50, height: 5, rx: 1, fill: '#392a35' });
      return node(s.people, 'rect', { x: x - 25, y: 66, width: 50, height: 5, rx: 1, fill: color.boss });
    });
    const shot = beam(s, 92, 143, 188, 98, color.tank),
      echo = ring(s, 330, 98, 30, color.spirit);
    return {
      end: 5,
      steps: [
        [0, '两种形态共享所受伤害'],
        [1, '输出攻击其中一种形态'],
        [2, '命中后两边的生命值同步下降'],
      ],
      paint(t, pose = t) {
        const first = ratio(pose, 1, 2),
          second = ratio(pose, 3, 4);
        shot(t < 3 ? first : second);
        health.forEach((el) => el.setAttribute('width', 50 - 12 * glide(pose, 2, 2.25) - 12 * glide(pose, 4, 4.25)));
        links.forEach((link) => link(t >= 2 ? '同步承伤' : '羁绊'));
        echo(t < 3 ? ratio(pose, 2, 2.65) : ratio(pose, 4, 4.65));
        return status(t < 2 ? '选定攻击目标' : '两种形态同步承伤', t < 2 ? first : 1);
      },
    };
  }
  function prey(s) {
    const ruin = node(s.floor, 'path', {
      d: 'M84 44H194L202 62 183 88 198 101 175 122 185 140 151 166H83L56 139V71Z',
      fill: '#683e31',
      stroke: color.danger,
    });
    actor(s, '乌拉特克', 233, 98, 'boss', color.boss);
    zone(s, 233, 98, 51, '13 码');
    const close = actor(s, '内圈玩家', 116, 139),
      far = actor(s, '外圈玩家', 371, 111, 'player', color.tank);
    const heavyHit = unitEffect(close, 1301510, -32),
      lightHit = unitEffect(far, 1301510);
    const hit = ring(s, 233, 98, 60, color.danger);
    return {
      end: 5,
      steps: [
        [0, '平台的一部分开始塌陷'],
        [1, '玩家向乌拉特克被拉近'],
        [3, '13 码内受重创并被击退，圈外受到较低伤害'],
      ],
      paint(t, pose = t) {
        const pull = glide(pose, 1, 2.95),
          push = glide(pose, 3, 3.6);
        opacity(ruin, 0.1 + 0.67 * glide(pose, 0, 1.8));
        heavyHit(t >= 3 ? '重创击退' : '');
        lightHit(t >= 3 ? '受伤' : '');
        position(close, 116 + 86 * pull - 60 * push, 139 - 31 * pull + 22 * push);
        position(far, 371 - 61 * pull, 111 - 2 * pull);
        hit(ratio(pose, 3, 3.8));
        return status(t < 1 ? '平台塌陷' : t < 3 ? '向首领拉近' : '圈内击退，圈外承伤', pull);
      },
    };
  }
  function createScene(svg, id, branch) {
    svg.replaceChildren();
    const defs = node(svg, 'defs', {}),
      grid = node(defs, 'pattern', { id: 'motion-grid', width: 16, height: 16, patternUnits: 'userSpaceOnUse' });
    node(grid, 'path', { d: 'M16 0H0V16', fill: 'none', stroke: '#566e65', 'stroke-opacity': 0.25 });
    node(svg, 'path', { d: 'M72 17H405L462 65V145L411 190H71L17 145V65Z', fill: '#22332f', stroke: '#6b7e69' });
    node(svg, 'path', { d: 'M72 17H405L462 65V145L411 190H71L17 145V65Z', fill: 'url(#motion-grid)' });
    const s = { floor: node(svg, 'g', {}), effects: node(svg, 'g', {}), people: node(svg, 'g', {}) };
    switch (id) {
      case 1310764:
      case 1290779:
        return interrupt(s, id, branch);
      case 1287265:
      case 1300685:
        return coils(s, id === 1300685);
      case 1296301:
        return tail(s);
      case 1298367:
        return rage(s);
      case 1295905:
      case 1318329:
      case 1306086:
        return venom(s, id);
      case 1292403:
        return tide(s);
      case 1286834:
        return vapor(s);
      case 1302505:
        return bond(s);
      case 1301510:
        return prey(s);
      default:
        return null;
    }
  }
  function mount(root, section) {
    dispose();
    root.innerHTML = `<div class="motion-player"><div class="motion-choices" hidden>
      <label>打断演练 <select id="motion-branch"><option value="main">主断成功</option><option value="backup">备断接手</option><option value="miss">两人漏断</option></select></label></div>
      <svg viewBox="0 0 480 204" role="img" class="motion-field" aria-describedby="motion-description"></svg>
      <span class="motion-readout" id="motion-description"></span>
      <div class="motion-status"><b class="motion-step" aria-live="polite"></b><time></time></div>
      <input id="motion-seek" type="range" aria-label="推演进度" min="0" step="0.01" value="0">
      <div class="motion-controls"><button id="play" type="button">播放推演</button><button id="prev" type="button">上一步</button><button id="next" type="button">下一步</button><small>战术示意 · 非比例地图</small></div></div>`;
    const player = root.firstElementChild,
      find = (selector) => player.querySelector(selector);
    const svg = find('svg'),
      choice = find('#motion-branch'),
      seek = find('#motion-seek'),
      readout = find('.motion-readout'),
      step = find('.motion-step'),
      clock = find('time'),
      play = find('#play'),
      prev = find('#prev'),
      next = find('#next');
    svg.setAttribute('aria-label', section.name + '平面推演，当前动作见下方说明');
    find('.motion-choices').hidden = ![1310764, 1290779].includes(section.id);
    let scene,
      elapsed = 0,
      running = false,
      frame = 0,
      base = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function stageAt(t) {
      return scene.steps.reduce((index, beat, i) => (t >= beat[0] ? i : index), 0);
    }
    // Sample just after impact: keyboard stepping should show the knockback or interrupted cast.
    function stillAt(index) {
      if (index === 0) return 0;
      const start = scene.steps[index][0],
        end = scene.steps[index + 1]?.[0] ?? scene.end;
      return start + Math.min(0.18, (end - start) / 2);
    }
    function paint() {
      const index = stageAt(elapsed);
      const visualTime = running && reduced.matches ? stillAt(index) : elapsed;
      const bar = scene.paint(elapsed, visualTime);
      if (readout.textContent !== bar.label) readout.textContent = bar.label;
      const instruction = index + 1 + ' / ' + scene.steps.length + '　' + scene.steps[index][1];
      if (step.textContent !== instruction) step.textContent = instruction;
      clock.textContent = elapsed.toFixed(1) + ' / ' + scene.end.toFixed(1) + ' 秒';
      seek.value = elapsed;
      seek.setAttribute('aria-valuetext', elapsed.toFixed(1) + ' 秒');
      prev.disabled = elapsed <= 0;
      next.disabled = index >= scene.steps.length - 1;
      play.textContent = running ? '暂停' : elapsed >= scene.end ? '重新播放' : '播放推演';
      play.setAttribute('aria-pressed', String(running));
    }
    function pause() {
      running = false;
      cancelAnimationFrame(frame);
    }
    function animate(now) {
      if (!running || !player.isConnected) {
        pause();
        return;
      }
      elapsed = Math.min(scene.end, (now - base) / 1000);
      if (elapsed >= scene.end) pause();
      paint();
      if (running) frame = requestAnimationFrame(animate);
    }
    function go(t) {
      pause();
      elapsed = t;
      paint();
    }
    play.onclick = () => {
      if (running) {
        pause();
        paint();
        return;
      }
      if (elapsed >= scene.end) elapsed = 0;
      running = true;
      base = performance.now() - elapsed * 1000;
      paint();
      frame = requestAnimationFrame(animate);
    };
    seek.oninput = () => go(Number(seek.value));
    prev.onclick = () => {
      const index = stageAt(elapsed);
      go(stillAt(Math.max(0, index - 1)));
    };
    next.onclick = () => go(stillAt(Math.min(stageAt(elapsed) + 1, scene.steps.length - 1)));
    const reset = () => {
      pause();
      scene = createScene(svg, section.id, choice.value);
      if (!scene) {
        root.textContent = '本条目暂无平面推演。';
        return;
      }
      seek.max = scene.end;
      go(0);
    };
    choice.onchange = reset;
    const visibility = () => {
      if (document.hidden && running) {
        pause();
        paint();
      }
    };
    document.addEventListener('visibilitychange', visibility);
    cleanup = () => {
      pause();
      document.removeEventListener('visibilitychange', visibility);
    };
    reset();
  }
  function dispose() {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
  }
  window.TacticsMotion = { mount, dispose };
})();
