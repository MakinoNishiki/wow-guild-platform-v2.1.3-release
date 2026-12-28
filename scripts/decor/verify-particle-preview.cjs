'use strict';
// Run from the repository root against the isolated preview only. No live credentials or upstream.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const rows = require('./emitters-1217.json').rows;
const positive = rows.filter(row => row.particles > 0);
const manual = new Set([31690, 31702, 31703, 31704, 31705, 31706]);
const port = Number(process.argv[2] || 55994);
assert(port > 1024 && port < 65536 && Number.isInteger(port));
const base = 'http://127.0.0.1:' + port;
const output = process.argv[3] && path.resolve(process.argv[3]);
if (output) {
  assert(path.relative(path.resolve(__dirname, '../..'), output).startsWith('..'), 'Use a private directory outside the repository');
  fs.mkdirSync(output, { recursive: true });
}
const save = (name, body) => { if (output) fs.writeFileSync(path.join(output, name), body); };
const read = name => fs.readFileSync(path.resolve(__dirname, '../../js', name), 'utf8');
const expected = positive.map(r => r.record_id);
assert.equal(rows.length, 86);
assert.equal(expected.length, 23);
assert.equal(positive.reduce((a,r) => a+r.particles, 0), 60);
assert.deepEqual(read('decorModelPreview.js').match(/const effectIds = new Set\(\[([^\]]+)\]/)[1].split(',').map(Number), expected);
assert.deepEqual([...read('decorParticlePreview.js').matchAll(/^  (\d+): '[a-f0-9]{64}',/gm)].map(m => Number(m[1])), expected);

const section = '.dh-modal-overlay .dh-model-preview';
const data = { items: [], checks: [], errors: [], events: [], moduleRequests: 0 };
const wait = (p, state) => p.locator(section+'[data-effect='+state+']').waitFor();
const frames = p => p.evaluate(() => window.__fx.count);
const effect = p => p.locator(section+' [data-action=effect]');
const click = (p, action) => p.locator(section+' [data-action='+action+']').click();
const view = (p, mode) => p.locator(section+' [data-view='+mode+']').click();
async function idle(p, ms = 140) {
  const before = await frames(p);
  await p.waitForTimeout(ms);
  assert.equal(await frames(p), before, 'Unexpected redraw');
}
async function moving(p) {
  const before = await frames(p);
  await p.waitForFunction(n => window.__fx.count >= n+3, before);
}
async function open(p, id) {
  await p.locator('#dhSearch').fill(names.get(id));
  const card = p.locator('#page-decor .dh-card[data-rid="'+id+'"]');
  await card.focus(); await p.keyboard.press('Enter');
  await p.locator(section).waitFor();
  await view(p, 'model');
  await p.locator(section+'[data-state=ready] canvas').waitFor();
}
async function close(p) {
  await p.keyboard.press('Escape');
  await p.locator(section).waitFor({ state: 'detached' });
}
const names = new Map();
async function pageFor(browser) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  p.setDefaultTimeout(16000);
  p.on('pageerror', e => data.errors.push(e.message));
  p.on('request', r => {
    if (r.url().includes('decorParticlePreview.js')) data.moduleRequests++;
    if (!r.url().endsWith('/api/track') || !r.postData()) return;
    const event = r.postDataJSON();
    if (event?.event?.startsWith('decor_fx_')) data.events.push(event);
  });
  await p.route('**/*', r => r.request().url().startsWith(base+'/') ? r.continue() : r.abort());
  await p.addInitScript(() => {
    // Count just the effect draw calls. A test-only suppression flag permits paired
    // same-camera pixel comparisons without persisting or exporting model files.
    window.__fx = { count: 0, max: 0, skip: false };
    const proto = WebGL2RenderingContext.prototype, original = proto.drawElementsInstanced;
    proto.drawElementsInstanced = function(...args) {
      if (this.canvas.closest('.dh-model-canvas')) {
        if (window.__fx.skip) return;
        window.__fx.count++;
        window.__fx.max = Math.max(window.__fx.max, args[4]);
      }
      return original.apply(this, args);
    };
    window.__compare = () => {
      const canvas = document.querySelector('.dh-model-preview canvas');
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      const ctx = c.getContext('2d', {willReadFrequently:true});
      const sample = skip => {
        window.__fx.skip = skip;
        document.querySelector('.dh-model-preview [data-action=reset]').click();
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(canvas,0,0);
        return ctx.getImageData(0,0,c.width,c.height).data;
      };
      const a = sample(true), b = sample(false);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        let delta = Math.abs(a[i+3] - b[i+3]);
        for (let j = 0; j < 3; j++) delta += Math.abs(a[i+j]*a[i+3] - b[i+j]*b[i+3])/255;
        if (delta > 10) changed++;
      }
      return {changed, img:c.toDataURL()};
    };
  });
  await p.goto(base+'/#/house/decor', { waitUntil: 'domcontentloaded' });
  await p.locator('#dhCount').getByText('共 2421 件',{exact:true}).waitFor();
  if (!names.size) {
    await p.locator('#dhSort').selectOption('introduced-new');
    for (let i=1; names.size < 86 && i<=10; i++) {
      if (i>1) await p.locator('#dhPager button[data-pg="'+i+'"]').first().click();
      const entries = await p.locator('#page-decor .dh-card[data-rid]').evaluateAll(cards =>
        cards.map(c => [Number(c.dataset.rid), c.getAttribute('aria-label')]));
      for (const [id,name] of entries) names.set(id, name);
    }
    for (const row of rows) assert(names.has(row.record_id), String(row.record_id));
  }
  return p;
}

async function walk(browser) {
  const p = await pageFor(browser);
  await open(p, 15254);
  assert.equal(await effect(p).count(), 0);
  assert.equal(data.moduleRequests, 0);
  await close(p);
  for (const {record_id:id} of positive) {
    const action = manual.has(id), start = data.events.length;
    const t0 = Date.now();
    await p.evaluate(() => { window.__fx.max = 0; });
    await open(p, id);
    await wait(p, action ? 'armed' : 'playing');
    assert.match(await p.locator(section+' .dh-model-status').innerText(), /站内近似演示/);
    const readyMs = Date.now() - t0;
    const events = ['ready'];
    if (action) {
      await idle(p);
      await effect(p).click(); events.push('trigger');
    }
    await moving(p);
    await p.waitForTimeout(action ? 285 : 140);
    const playing = await p.evaluate(() => window.__compare());
    await p.waitForTimeout(75);
    await effect(p).click(); events.push('pause');
    await wait(p, 'paused');
    const paused = await p.evaluate(() => window.__compare());
    assert(paused.changed > 4, 'No visible particles on '+id);
    assert.notEqual(playing.img, paused.img, 'Motion did not change pixels on '+id);
    await idle(p);
    assert.equal((await p.evaluate(() => window.__compare())).img, paused.img);
    save(id+'.png', Buffer.from(paused.img.split(',')[1], 'base64'));
    await click(p,'left'); await click(p,'in'); await click(p,'reset');
    const max = await p.evaluate(() => window.__fx.max);
    assert(max > 0 && max <= 160);
    await effect(p).click(); events.push('play');
    await wait(p, 'playing'); await moving(p);
    if (action) { await wait(p, 'armed'); await idle(p); }
    await view(p, 'image'); await idle(p);
    assert.equal(await p.locator(section+' canvas').count(), 0);
    assert.equal(await effect(p).count(), 0);
    await close(p);
    const current = data.events.slice(start);
    assert.deepEqual(current.map(e => e.event), events.map(e => 'decor_fx_'+e));
    assert(current.every(e => e.page === 'index:decor' && Object.keys(e).length === 2));
    const result = {id, name:names.get(id), action, max, pixels:paused.changed, readyMs};
    console.log(JSON.stringify(result));
    data.items.push(result);
  }
  assert.equal(data.moduleRequests,1);
  await p.close();
}

async function boundaries(browser) {
  const p = await pageFor(browser);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.setViewportSize({ width: 420, height: 750 });
  await open(p, 21878); await wait(p,'reduced');
  await idle(p);
  assert(await p.locator(section).evaluate(s => s.scrollWidth <= s.clientWidth));
  save('narrow.png', await p.locator(section).screenshot());
  await effect(p).focus(); await p.keyboard.press('Enter');
  await wait(p, 'playing'); await moving(p);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await moving(p);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await wait(p, 'reduced'); await idle(p);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await wait(p, 'paused'); await idle(p);
  await p.setViewportSize({ width: 1366, height: 850 });
  await effect(p).click(); await moving(p);
  data.checks.push('reduce, keyboard, 420px');
  await p.locator(section+' canvas').focus();
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('+'); await p.keyboard.press('Home');
  await p.evaluate(() => {
    Object.defineProperty(document,'hidden',{configurable:true, value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await idle(p,220);
  await p.evaluate(() => {
    delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));
  });
  await moving(p);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await idle(p,220);
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await moving(p);
  const canvas = p.locator(section+' canvas');
  await canvas.evaluate(c => c.style.transform = 'translateY(-2000px)');
  await p.waitForTimeout(300);
  await idle(p,220);
  await canvas.evaluate(c => c.style.transform = '');
  await moving(p);
  data.checks.push('visibilitychange, pagehide, pageshow, intersection');
  const t0 = Date.now(), n0 = await frames(p);
  await p.waitForTimeout(1600);
  data.effectDrawsPerSecond = +(1000*((await frames(p))-n0)/(Date.now()-t0)).toFixed(2);
  assert(data.effectDrawsPerSecond > 0 && data.effectDrawsPerSecond <= 32);
  await close(p); await idle(p);
  await open(p, 31690); await wait(p,'armed'); await effect(p).click(); await moving(p);
  await wait(p, 'armed'); await effect(p).click(); await moving(p);
  await canvas.evaluate(c => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await p.locator(section+'[data-state=error] .dh-model-retry').waitFor();
  await idle(p); await p.locator(section+' .dh-model-retry').click();
  await wait(p,'armed');
  await p.evaluate(() => { location.hash = '#/home'; });
  await p.locator(section+' canvas').waitFor({state:'detached'});
  await idle(p);
  data.checks.push('close, replay, context loss, retry, route');
  await p.close();
}
async function failures(browser) {
  const p = await pageFor(browser);
  const url = '**/decorParticlePreview.js*';
  await p.route(url, r => r.fulfill({status:503,body:'unavailable'}), {times:1});
  await open(p, 15295); await wait(p,'failed');
  assert.equal(await effect(p).count(), 0);
  await click(p,'right'); await click(p,'out'); await click(p,'reset');
  await view(p,'image'); await view(p,'model'); await wait(p,'playing');
  await moving(p); await close(p);
  await p.route('**/7135980.glb', async r => {
    // Serve another valid local model. The wrong binding must never get the effect.
    const response = await r.fetch({url:base+'/assets/decor-models/catalog/7135981.glb'});
    await r.fulfill({response});
  }, {times:1});
  await open(p, 15295); await wait(p,'failed');
  assert.equal(await effect(p).count(), 0);
  await click(p,'left'); await close(p);
  data.checks.push('failed effect import, static controls, retry, changed GLB');
  await p.close();
  const stale = await pageFor(browser);
  const before = data.events.length;
  let release;
  const late = new Promise(resolve => {release=resolve;});
  await stale.route(url, async r => { await late; await r.continue(); },{times:1});
  await open(stale, 21878);
  await wait(stale,'loading'); await view(stale, 'image');
  release(); await idle(stale,300);
  assert.equal(data.events.length,before);
  assert.equal(await effect(stale).count(),0);
  await close(stale);
  await stale.close();
  data.checks.push('stale callback, no event');
}
async function main() {
  const browser = await chromium.launch({ channel:'chrome', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  data.version = browser.version();
  try {
    await walk(browser);
    await boundaries(browser); await failures(browser);
    assert.deepEqual(data.errors, []);
    assert.equal(data.events.filter(e => e.event === 'decor_fx_failed').length, 2);
    console.log('PASS', data.items.length, data.checks, data.effectDrawsPerSecond);
  } finally {
    save('results.json', JSON.stringify(data, null, 2));
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
