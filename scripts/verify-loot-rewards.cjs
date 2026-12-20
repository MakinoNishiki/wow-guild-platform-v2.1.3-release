'use strict';
// node scripts/verify-loot-rewards.cjs --live
// node scripts/verify-loot-rewards.cjs --snapshot <reviewed-B.json> [--client <evidence-directory>]
// --client also requires the local zhCN client and the offline tooling from verify-client-sockets.cjs.
// All sources are read-only. Do not write client files, exports or generated item rows to the repository.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const release = require('./check-loot-release.cjs');
const { create } = require('../js/lootRewards.js');
const reference = require('../data/loot-checks-s2.json');

const keys = [[2, 295, 305], [3, 295, 305], [4, 298, 308], [5, 302, 308], [6, 305, 311],
  [7, 305, 315], [8, 308, 315], [9, 308, 315], [10, 311, 318]];
const order = pairs => pairs.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
const id = item => Number(item.official_item_id);
const toView = raw => ({ raw });
const render = (raw, params) => {
  const view = toView(raw);
  create(new URLSearchParams(params)).apply([view]);
  return view;
};

// Independent oracle. Use actual DB2 weights, not the website's reverse lookup, then
// compare the resulting rows with the same reference digest used in public-only CI.
async function readClient(directory) {
  const read = file => fs.readFileSync(path.join(directory, file), 'utf8');
  const points = read('rand_prop_points.inc'), scale = read('sc_scale_data.inc');
  for (const data of [points, scale]) assert.match(data.split('\n')[0], /12\.1\.7\.71535/);
  const numbers = s => s.match(/\d+(?:\.\d+)?/g).map(Number);
  const budgets = new Map();
  for (const line of points.split('\n')) {
    if (!/^\s*\{\s*\d+,/.test(line)) continue;
    const [level, , , ...values] = numbers(line);
    budgets.set(level, values.slice(0, 5));
  }
  assert.equal(budgets.size, 1300);
  function table(name) {
    const values = scale.split(name)[1].split('};')[0]
      .split(/\/\/ (?:Armor|Weapon|Trinket|Jewelry) Multiplier/).slice(1, 5)
      .map(group => numbers(group.replace(/\/\/.*/g, '')));
    assert.deepEqual(values.map(column => column.length), [1300, 1300, 1300, 1300]);
    return values;
  }
  const ratings = table('__combat_ratings_mult_by_ilvl');
  const stamina = table('__stamina_mult_by_ilvl');
  const adapter = require('../design-plans/loot-refresh/build-sockets.cjs');
  const { tables } = await adapter.readForSocketReview(build => assert.equal(build, '12.1.7.71586'));
  const names = { 3: '敏捷', 4: '力量', 5: '智力', 71: '力量 敏捷 智力', 72: '力量 敏捷',
    73: '敏捷 智力', 74: '力量 智力', 32: '爆击', 36: '急速', 40: '全能', 49: '精通' };
  const slots = [[1, 5, 7, 15, 17, 20, 26], [3, 6, 8, 10, 12], [2, 9, 11, 16], [13, 14, 21, 22, 23]];
  return (row, ilvl) => {
    const item = tables.ItemSparse.get(id(row));
    assert.ok(item && item.StatPercentageOfSocket.every(v => !v), 'Client row ' + id(row));
    const inv = item.InventoryType;
    const bucket = inv === 26 && row.item_type === '魔杖' ? 3 : slots.findIndex(slot => slot.includes(inv));
    assert.ok(bucket >= 0);
    const cat = [2, 11].includes(inv) ? 3 : inv === 12 ? 2 : [13, 15, 17, 26].includes(inv) ? 1 : 0;
    const result = { primary: {}, secondary: {}, stamina: null };
    item.StatModifier_bonusStat.forEach((type, idx) => {
      if (type === -1) return;
      const secondary = [32, 36, 40, 49].includes(type);
      const factor = type === 7 ? stamina[cat][ilvl - 1] : secondary ? ratings[cat][ilvl - 1] : 1;
      const amount = Math.round(budgets.get(ilvl)[bucket] * item.StatPercentEditor[idx] / 10000 * factor);
      if (type === 7) result.stamina = amount;
      else {
        const to = secondary ? result.secondary : result.primary;
        for (const name of names[type].split(' ')) to[name] = (to[name] || 0) + amount;
      }
    });
    return result;
  };
}

function interaction(rows) {
  const seasonId = rows.find(raw => id(raw) === 268265).season_id;
  const stats = create(new URLSearchParams('difficulty=lfr&level=15&reward=vault'));
  assert.deepEqual(stats.state, { difficulty: 'lfr', raidReward:'drop', level: 10, reward: 'vault' });
  assert.deepEqual(create(new URLSearchParams('level=10.5&reward=vault')).state,
    { difficulty: 'mythic', raidReward:'drop', level: 0, reward: 'drop' });
  const calls = [];
  const choose = (choice, value) => stats.change({ dataset: { choice }, value }, action => calls.push(action));
  assert.equal(choose('level', '10'), false);
  assert.equal(choose('level', '1'), false);
  assert.equal(choose('difficulty', 'constructor'), false);
  assert.equal(choose('level', '0'), true);
  assert.equal(choose('reward', 'vault'), false);
  assert.match(stats.picker('dungeon', seasonId), /data-choice="level"/);
  assert.doesNotMatch(stats.picker('dungeon', seasonId), /data-choice="reward"/);
  assert.equal(stats.picker('dungeon', 'S2'), '', '另一资料片同名赛季不能沿用本季分档');
  assert.equal(choose('level', '4'), true);
  assert.equal(choose('reward', 'vault'), true);
  assert.equal(choose('difficulty', 'heroic'), true);
  assert.deepEqual(calls, ['切换钥石层数', '切换钥石层数', '切换奖励类型', '切换团本难度']);
  assert.ok(stats.active('dungeon', seasonId) && stats.active('raid', seasonId));
  stats.reset();
  assert.deepEqual(stats.state, { difficulty: 'mythic', raidReward:'drop', level: 0, reward: 'drop' });
  assert.equal(stats.picker('raid', 'S1'), '');
  const find = num => structuredClone(rows.find(raw => id(raw) === num));
  const blade = find(273793);
  assert.deepEqual(render(blade).secondary, [['精通', 47], ['全能', 37]]);
  assert.deepEqual(render(blade, { level: 10 }).secondary, [['精通', 51], ['全能', 40]]);
  const neck = find(268265);
  for (const [difficulty, ilvl, green, stamina, count] of [
    ['lfr', 289, 76, 1309, 1], ['normal', 302, 83, 1518, 2],
    ['heroic', 315, 91, 1768, 2], ['mythic', 344, 107, 2466, 2]
  ]) {
    const view = render(neck, { difficulty });
    assert.deepEqual([view.ilvl, view.stamina, view.sockets], [ilvl, stamina, 2]);
    assert.deepEqual(view.secondary.map(p => p[1]), Array(4).fill(green));
    assert.equal(view.tierEffects.length, count);
    assert.match(view.effect, /7%/);
    assert.equal((stats.breakdown(view).match(/width="100\.00%"/g) || []).length, 4);
    assert.doesNotMatch(stats.breakdown(view), /★/);
  }
  const latest = render(neck);
  assert.equal((stats.breakdown(latest).match(/＋24</g) || []).length, 4);
  assert.match(stats.effects(latest), /提高433.+降低73/);
  assert.equal(render(find(268215)).sockets, 0);
  assert.equal(stats.effects(render(find(271878), { difficulty: 'lfr' })), '');
  neck.effect_tiers.mythic = '<script>alert(1)</script>';
  assert.doesNotMatch(stats.effects(render(neck)), /<script/);
  delete neck.secondary_tiers.mythic.全能;
  assert.equal(render(neck).origin, 'unknown');
  assert.doesNotMatch(stats.breakdown(render(neck)), /NaN|undefined|<b>0<|rect/);
  blade.secondary_tiers.heroic.精通 = 500;
  const unsupported = render(blade, { level: 7 });
  assert.equal(unsupported.origin, 'unknown');
  assert.equal(unsupported.ilvl, null);
  assert.ok(unsupported.secondary.every(p => p[1] === null));
  blade.season_id = 'unreviewed';
  assert.equal(render(blade, { level: 7 }).ilvl, null);
}
function verify(rows, client) {
  assert.deepEqual(release.check(rows, reference).issues, [], 'Run check-loot-release.cjs to review public data first');
  const before = JSON.stringify(rows);
  interaction(rows);
  const current = rows.filter(r => r.season_id === reference.scope.current);
  const historical = rows.filter(r => r.season_id === reference.scope.previous);
  const raids = current.filter(r => r.source === 'raid');
  const dungeons = current.filter(r => r.source === 'dungeon').sort((a, b) => id(a) - id(b));
  assert.deepEqual([raids.length, dungeons.length, historical.length], [123, 207, 308]);
  const stats = create();
  for (const row of historical) {
    const view = render(row, { difficulty: 'heroic', level: 8, reward: 'vault' });
    assert.ok(!view.tiers && !view.ilvl && !view.reference && view.origin === 'history');
    assert.doesNotMatch(stats.breakdown(view), /<rect|diff|NaN|undefined/);
    assert.equal(view.sockets, row.fixed_sockets);
    for (const field of ['primary', 'secondary']) {
      assert.deepEqual(view[field], (row[field + '_stats'] || []).map(name => [name, null]));
    }
  }
  const tiers = current.flatMap(row => Object.keys(row.ilvl_tiers).map(key => [row, key]));
  assert.equal(tiers.length, 1070);
  for (const [row, key] of tiers) {
    const tier = render(row).tiers[key];
    assert.equal(tier.ilvl, row.ilvl_tiers[key]);
    assert.equal(tier.effect, row.effect_tiers[key]);
    assert.equal(tier.stamina, row.stamina_tiers?.[key] ?? null);
    for (const field of ['primary', 'secondary']) assert.deepEqual(tier[field], row[field + '_tiers']?.[key] || {});
    if (client && row.source === 'dungeon' && tier.ilvl >= 214) {
      const { primary, secondary, stamina } = tier;
      assert.deepEqual({ primary, secondary, stamina }, client(row, tier.ilvl), id(row) + ' ' + key);
    }
  }
  let total = 0;
  for (const [source, difficulties] of [[raids, ['lfr', 'normal', 'heroic', 'mythic']], [dungeons, ['mythic']]]) {
    const views = source.map(toView);
    for (const difficulty of difficulties) {
      const api = create(new URLSearchParams({ difficulty }));
      api.apply(views);
      for (const view of views) {
        const raw = view.raw;
        assert.equal(view.origin, 'journal');
        assert.equal(view.ilvl, raw.ilvl_tiers[difficulty]);
        assert.equal(view.effect, raw.effect_tiers[difficulty]);
        assert.equal(view.sockets, raw.fixed_sockets);
        assert.equal(view.stamina, raw.stamina_tiers?.[difficulty] ?? null);
        for (const field of ['primary', 'secondary']) {
          assert.deepEqual(Object.fromEntries(view[field]), raw[field + '_tiers']?.[difficulty] || {});
        }
        total++;
      }
    }
  }
  const signature = [];
  const views = dungeons.map(toView);
  for (const [level, drop, vault] of keys) {
    for (const [reward, ilvl] of [['drop', drop], ['vault', vault]]) {
      const api = create(new URLSearchParams({ level, reward }));
      api.apply(views);
      for (const view of views) {
        const raw = view.raw;
        assert.equal(view.origin, 'estimate', 'Cannot confirm weights ' + id(raw));
        assert.equal(view.ilvl, ilvl);
        assert.equal(view.sockets, raw.fixed_sockets);
        assert.equal(view.referenceEffect, '');
        assert.equal(Boolean(view.effect),Boolean(raw.effect_tiers.mythic));
        if (view.effect) {
          const fixed = s => s.match(/[\d.]+(?:%|秒|分钟|层|码)/g);
          assert.deepEqual(fixed(view.effect),fixed(raw.effect_tiers.mythic));
          assert.match(api.effects(view), /<p class="effect">/);
        }
        assert.doesNotMatch(api.breakdown(view), /undefined|NaN|Infinity/);
        assert.match(api.provenance(view), /推算/);
        const expected = client?.(raw, ilvl);
        if (client) {
          assert.deepEqual(Object.fromEntries(view.primary), expected.primary);
          assert.deepEqual(Object.fromEntries(view.secondary), expected.secondary);
          assert.equal(view.stamina, expected.stamina);
        }
        signature.push([level, reward, id(raw), ilvl, order(view.primary), order(view.secondary), view.stamina]);
        total++;
      }
    }
  }
  assert.equal(total, 4425);
  // Calculated independently with local client ItemSparse and source rating curves.
  // Recheck --client when changing scales. Never regenerate this digest from the website alone.
  assert.equal(createHash('sha256').update(JSON.stringify(signature)).digest('hex'),
    '2e2985e0b7471ed0731f4c92201cde6f3ea29f69badf4d5531bef69271eb40fa');
  assert.equal(JSON.stringify(rows), before, 'RPC rows must be immutable');
  console.log('PASS 638 件，1,070 个实测档，S1 308 件文字，S2 4,425 张卡片，含 3,726 钥石奖励。' +
    (client ? '已独立读取本机客户端核对属性权重。' : '已比对客户端核准指纹。'));
}

async function main(args) {
  const mode = args.shift();
  if (!['--live', '--snapshot'].includes(mode) || (mode === '--snapshot' && !args.length)) {
    throw Error('Expected --live or --snapshot <file> [--client <evidence-directory>]');
  }
  const snapshot = mode === '--snapshot' ? args.shift() : null;
  if (args.length && (args.length !== 2 || args[0] !== '--client')) throw Error('Expected --client <evidence-directory>');
  const rows = snapshot ? JSON.parse(fs.readFileSync(snapshot, 'utf8')) : await release.live(reference);
  verify(rows, args.length ? await readClient(args[1]) : null);
}
main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
