const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { readRetailChina, createTokenMarket, SAMPLE_INTERVAL, MINUTE, DAY, MARKETS, HOURS } = require('../lib/wowToken.cjs');

const startTime = Date.UTC(2026, 11, 17);
const main = 'wow_mainline';
const classicMarket = 'wow_classic';
const markets = [main, classicMarket, 'wow_classictrr', 'wow_classicann'];

function response(time, price = 100) {
  const list = markets.map((server_version, index) => ({
    server_version, price: price + index, price_unit: 'gold', available: true, stale: false,
    last_success_at: Math.floor(time / 1000)
  }));
  return { code: 0, data: { list } };
}

async function offline() {
  throw new Error('offline');
}

async function historyPath(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wow-token-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return path.join(dir, 'quotes', 'history.json');
}

function row(region, link, price) {
  return '<div class=tokenprices-region>' + region + '</div><div class=tokenprices-price><a href=' + link + '>' + price + '</a></div>';
}
const cn = row('cn', '/wowtoken_retail', '690,922');
const tw = row('tw', '/wowtoken_retail_tw', '888,001');
const retail = '<div class="tokenprices-retail">';
const classic = '<div class=tokenprices-classic>';

test('only accept an unambiguous CN retail price inside its market', () => {
  assert.equal(readRetailChina(classic + cn + retail + tw + cn), 690922);
  for (const page of [classic + cn, retail + tw + classic + cn, retail + cn + cn, retail + cn + retail + cn,
    retail + row('cn', '/wowtoken_retail_tw', '888'), retail + cn.replace('690,922', '1,22'),
    retail + cn.replace('690,922', '0'), retail + cn.replace('690,922', '99999999999999999')]) {
    assert.throws(() => readRetailChina(page));
  }
});

test('all four markets share one refresh regardless of response order or requested range', async () => {
  let time = startTime, calls = 0;
  const market = createTokenMarket({ now: () => time, load: async () => {
    const result = response(time - MINUTE, 100 + ++calls);
    result.data.list.reverse();
    result.data.list.push({ ...result.data.list[0], server_version: 'other' });
    return result;
  }, loadFallback: offline });
  assert.deepEqual(MARKETS, markets);
  assert.deepEqual(HOURS, [1, 6, 24, 168, 720]);
  for (const args of [['other'], ['__proto__'], [main, 2], [main, '24']]) {
    assert.equal(await market.read(...args), null);
  }
  assert.equal(calls, 0);
  const results = await Promise.all(markets.map((name, index) => market.read(name, HOURS[index])));
  results.forEach((value, index) => assert.deepEqual(value, {
    market: markets[index], source: 'official', sourceAt: startTime - MINUTE, readAt: startTime,
    gold: 101 + index, stale: false, samples: [{ at: startTime - MINUTE, gold: 101 + index }]
  }));
  results[0].samples[0].gold = 1;
  time += SAMPLE_INTERVAL - 1;
  assert.equal((await market.read()).samples[0].gold, 101);
  time++;
  const next = await market.read();
  assert.equal(calls, 2);
  assert.deepEqual(next.samples.map(v => v.gold), [101, 102]);
  assert.equal(next.stale, false);
});

test('a failure keeps the last successful timestamp, backs off, expires and recovers', async () => {
  let time = startTime, down = true, calls = 0, fallbackCalls = 0;
  const market = createTokenMarket({ now: () => time, load: async () => {
    calls++;
    if (down) return offline();
    return response(time);
  }, loadFallback: () => { fallbackCalls++; return offline(); } });
  assert.equal(await market.read(), null);
  assert.equal(await market.read(), null);
  assert.equal(calls, 1);
  down = false; time += MINUTE;
  const first = await market.read();
  down = true; time += SAMPLE_INTERVAL;
  const stale = await market.read();
  assert.deepEqual(stale, { ...first, stale: true });
  assert.equal(fallbackCalls, 1);
  for (const delay of [1, 2, 5, 5]) {
    const before = calls;
    time += delay * MINUTE - 1;
    await market.read();
    assert.equal(calls, before);
    time++;
    await market.read();
    assert.equal(calls, before + 1);
  }
  assert.ok(fallbackCalls > 1);
  time = first.readAt + 30 * MINUTE;
  assert.deepEqual(await market.read(), {
    market: main, source: null, gold: null, sourceAt: null, readAt: null, stale: true, samples: first.samples
  });
  time += 2 * DAY;
  assert.equal(await market.read(), null);
  assert.deepEqual((await market.read(main, 720)).samples, first.samples);
  time += SAMPLE_INTERVAL; down = false;
  const recovered = await market.read();
  assert.equal(recovered.stale, false);
  assert.deepEqual(recovered.samples, [{ at: time, gold: 100 }]);
});

test('bad, ambiguous or missing rows affect only their market and cannot enter history', async () => {
  for (const change of [
    { available: false }, { available: 1 }, { stale: true }, { stale: null }, { price_unit: 'copper' },
    { price: 0 }, { price: -1 }, { price: 1.5 }, { price: '100' }, { price: Number.MAX_SAFE_INTEGER + 1 },
    { last_success_at: startTime }, { last_success_at: '1' }, { last_success_at: startTime / 1000 + 61 },
    { last_success_at: startTime / 1000 - 1800 }, { server_version: 'other' }, { server_version: main }
  ]) {
    const data = response(startTime);
    Object.assign(data.data.list[1], change);
    const market = createTokenMarket({ now: () => startTime, load: async () => data, loadFallback: offline });
    assert.equal(await market.read(classicMarket), null);
    if (change.server_version === main) assert.equal(await market.read(), null);
    assert.equal((await market.read('wow_classicann')).gold, 103);
  }
  for (const data of [null, { ...response(startTime), code: 1 }, { code: 0, data: { list: {} } }]) {
    const market = createTokenMarket({ now: () => startTime, load: async () => data, loadFallback: offline });
    assert.equal(await market.read(), null);
  }
});

test('the same official timestamp is sampled once, later equal prices stay, older/conflicting data is ignored', async () => {
  let time = startTime;
  let data = response(time);
  const market = createTokenMarket({ now: () => time, load: async () => data, loadFallback: offline });
  const first = await market.read();
  time += SAMPLE_INTERVAL;
  assert.deepEqual((await market.read()).samples, first.samples);
  time += SAMPLE_INTERVAL;
  data = response(time);
  const second = await market.read();
  assert.deepEqual(second.samples, [...first.samples, { at: time, gold: 100 }]);
  for (const at of [time, time - MINUTE]) {
    time += SAMPLE_INTERVAL;
    data = response(at, 300);
    assert.deepEqual(await market.read(), { ...second, stale: true });
  }
});

test('fallback is retail only, expires after 15 minutes and never contributes to official history', async t => {
  const historyFile = await historyPath(t);
  let time = startTime, data = response(time), fallback = 200;
  const market = createTokenMarket({ historyFile, now: () => time, load: async () => data, loadFallback: async () => fallback });
  const first = await market.read();
  time += SAMPLE_INTERVAL;
  data = response(time);
  data.data.list[0].available = false;
  data.data.list[1].stale = true;
  const backup = await market.read();
  assert.deepEqual(backup, { market: main, source: 'wowdata', sourceAt: null, gold: 200, stale: false,
    readAt: time, samples: first.samples });
  assert.equal((await market.read(classicMarket)).source, 'official');
  const restarted = createTokenMarket({ historyFile, now: () => time, load: offline, loadFallback: offline });
  assert.deepEqual(await restarted.read(), { ...first, stale: true });
  fallback = 0;
  time += SAMPLE_INTERVAL;
  assert.deepEqual(await market.read(), { ...backup, stale: true });
  time = backup.readAt + 15 * MINUTE;
  assert.deepEqual(await market.read(), { ...first, stale: true });
  time += SAMPLE_INTERVAL;
  data = response(time, 300);
  assert.deepEqual((await market.read()).samples.map(point => point.gold), [100, 300]);
});

test('a recent read cannot prolong the lifetime of an old official timestamp', async () => {
  let time = startTime;
  const market = createTokenMarket({ now: () => time, load: async () => response(startTime), loadFallback: offline });
  const first = await market.read();
  time += 15 * MINUTE;
  const stale = await market.read();
  assert.equal(stale.stale, true);
  assert.equal(stale.sourceAt, first.sourceAt);
  time += 15 * MINUTE;
  const expired = await market.read();
  assert.equal(expired.gold, null);
  assert.deepEqual(expired.samples, first.samples);
});

test('window boundaries include exact endpoints and exclude invalid history entries', async t => {
  const historyFile = await historyPath(t);
  await fs.mkdir(path.dirname(historyFile));
  const points = [721, 720, 168, 24, 6, 1].map(hours => ({ at: startTime - hours * 60 * MINUTE, gold: hours }));
  points.push(points.at(-1), null, { at: startTime, gold: 1.5 }, { at: startTime + 61000, gold: 2 });
  await fs.writeFile(historyFile, JSON.stringify({ version: 1, markets: { [main]: points } }));
  const market = createTokenMarket({ historyFile, now: () => startTime, load: offline, loadFallback: offline });
  for (const hours of HOURS) {
    const result = await market.read(main, hours);
    assert.equal(result.gold, null);
    assert.deepEqual(result.samples.map(point => point.gold), HOURS.filter(value => value <= hours).reverse());
  }
});

test('oversized history is rejected before parsing', async t => {
  const historyFile = await historyPath(t);
  await fs.mkdir(path.dirname(historyFile));
  const points = [{ at: startTime, gold: 12 }];
  const valid = JSON.stringify({ version: 1, markets: { [main]: points } });
  await fs.writeFile(historyFile, valid.padEnd(10 * 1024 * 1024 + 1));
  const warnings = [];
  const market = createTokenMarket({ historyFile, now: () => startTime, load: offline, loadFallback: offline,
    warn: message => warnings.push(message) });
  assert.equal(await market.read(), null);
  assert.equal(warnings.length, 1);
});

test('official samples survive restart, keep accurate time and expire by range and 30-day retention', async t => {
  const historyFile = await historyPath(t);
  let time = startTime;
  const options = { now: () => time, load: async () => response(time - MINUTE), loadFallback: offline, historyFile };
  const market = createTokenMarket(options);
  const first = await market.read();
  const restarted = createTokenMarket({ ...options, load: offline });
  assert.deepEqual(await restarted.read(), { ...first, stale: true });
  for (const hour of [2, 7, 25, 169, 719]) {
    time = startTime + hour * 60 * MINUTE;
    await market.read();
  }
  const restored = createTokenMarket({ ...options, load: offline });
  for (const name of markets) {
    for (const hours of HOURS) {
      const result = await restored.read(name, hours);
      assert.equal(result.samples.length, hours === 720 ? 6 : 1);
      assert.ok(result.samples.every(item => item.gold === 100 + markets.indexOf(name)));
    }
  }
  time += 2 * 60 * MINUTE;
  await market.read();
  const saved = JSON.parse(await fs.readFile(historyFile, 'utf8'));
  for (const name of markets) assert.equal(saved.markets[name][0].at, startTime + 119 * MINUTE);
  assert.deepEqual(await fs.readdir(path.dirname(historyFile)), ['history.json']);
});

test('corrupt history is rebuilt and storage errors do not block new quotes or retries', async t => {
  const historyFile = await historyPath(t);
  let time = startTime;
  const warnings = [];
  const options = { historyFile, now: () => time, load: async () => response(time), loadFallback: offline,
    warn: message => warnings.push(message) };
  await fs.mkdir(path.dirname(historyFile));
  await fs.writeFile(historyFile, 'bad input');
  assert.equal((await createTokenMarket(options).read()).gold, 100);
  assert.ok(warnings.length);
  assert.equal(JSON.parse(await fs.readFile(historyFile, 'utf8')).markets[main][0].gold, 100);
  warnings.length = 0;
  await fs.unlink(historyFile);
  await fs.mkdir(historyFile);
  const market = createTokenMarket(options);
  assert.equal((await market.read()).gold, 100);
  assert.ok(warnings.some(message => message.includes('写')));
  await fs.rmdir(historyFile);
  time += SAMPLE_INTERVAL;
  await market.read();
  assert.equal(JSON.parse(await fs.readFile(historyFile, 'utf8')).markets[main].length, 2);
});
