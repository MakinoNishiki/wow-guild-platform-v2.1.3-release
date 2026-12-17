// Render the running local wardrobe with a real Chrome WebGL context.
// Screenshots and pixel metrics stay outside the checkout. See bodies.md.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { out, guard } = require('./build-models.cjs');
const port = Number(process.argv[2] || 55758);
assert(Number.isSafeInteger(port) && port > 1024 && port < 65536);
const origin = 'http://127.0.0.1:' + port;
const all = process.argv.includes('--all');
const everyAngle = process.argv.includes('--angles');
const expectFX = process.argv.includes('--fx');
const root = path.resolve(out, '..', 'checks');
guard(path.dirname(root));
fs.mkdirSync(root, { recursive:true });
guard(root);
const dir = fs.mkdtempSync(path.join(root, 'bodies-' + port + '-'));
guard(dir);

async function init({ all, everyAngle, expectFX }) {
  const { createFittingView } = await import('/wardrobe/viewer.js');
  const { readCustom, resolveCustom } = await import('/wardrobe/custom.js');
  const [wardrobe, ext, catalog] = await Promise.all(['/wardrobe/index.json','/wardrobe/effects/index.json','/catalog.json']
    .map(async url => (await fetch(url)).json()));
  const check = (ok, label) => { if (!ok) throw Error(label); };
  check(wardrobe.build === catalog.build && ext.build === catalog.build, 'Mismatched build');
  const equip = catalog.items.filter(item => item.variants.some(v => v.source));
  check(equip.length === 6 && equip.every(i => i.variants.length === 4 && i.variants.every(v => v.tryOn)), 'Incomplete variants');
  const ctrl = new AbortController(), host = document.createElement('div');
  const w = 312, h = 322, gap = 28;
  host.style.cssText = 'position:fixed;left:0;top:0;width:'+w+'px;height:'+h+'px';
  document.body.append(host);
  const state = { action:'stand', play:false, fx:true, light:'dusk', time:0, stow:false };
  const view = createFittingView(host, ctrl.signal, () => { throw Error('WebGL context lost'); }, state);
  const canvas = host.querySelector('canvas');
  check(canvas.width === w && canvas.height === h, 'Unexpected preview size');
  const frame = document.createElement('canvas'), shot = document.createElement('canvas');
  const ctx = frame.getContext('2d', {alpha:false});
  shot.width = w;
  shot.height = h;
  const capture = shot.getContext('2d', {willReadFrequently:true});
  function pixels() {
    capture.clearRect(0,0,w,h);
    capture.drawImage(canvas,0,0);
    return capture.getImageData(0,0,w,h).data;
  }
  function compare(a,b) {
    let n = 0;
    for (let p=0; p<a.length; p+=4) {
      if (Math.max(a[p+3],b[p+3]) < 25) continue;
      if (Math.abs(a[p]-b[p])+Math.abs(a[p+1]-b[p+1])+Math.abs(a[p+2]-b[p+2])+Math.abs(a[p+3]-b[p+3]) > 15) n++;
    }
    return n;
  }
  function measure(a) {
    let count = 0, edges = 0;
    for (let p=3; p<a.length; p+=4) {
      if (a[p] < 160) continue;
      count++;
      const n = p >> 2, x = n % w;
      if (x===0 || x===w-1 || n<w || n>=w*(h-1)) edges++;
    }
    return { count, edges };
  }
  const hands = [280799,281056];
  const modes = ['普通','英雄','史诗','随机'];
  const bodies = wardrobe.characters;
  const races = new Set(bodies.map(b => b.name));
  check(races.size === 26 && Array.from(races).every(name => [0,1].every(sex =>
    bodies.some(b => b.name === name && b.sex === sex))), 'Expected two bodies per race');
  const overviews = hands.map(() => {
    const grid = document.createElement('canvas');
    grid.width = 138*12;
    grid.height = 143*Math.ceil(bodies.length/4);
    const layer = grid.getContext('2d', {alpha:false});
    layer.imageSmoothingQuality = 'high';
    return layer;
  });
  window.sheet = async (start, end) => {
    frame.width = w*6;
    frame.height = (end-start)*(h+gap)*(all&&everyAngle?4:1);
    ctx.fillStyle = '#111b29';
    ctx.fillRect(0,0,frame.width,frame.height);
    ctx.font = '15px "Microsoft YaHei", sans-serif';
    const rows = [];
    for (const body of bodies.slice(start, end)) {
      const custom = resolveCustom(await readCustom(body,ctrl.signal));
      check(custom, 'Missing customization '+body.id);
      const position = (bodies.indexOf(body)-start)*(h+gap);
      const label = body.id+' '+body.name+' · 体型 '+(body.sex+1);
      for (let j=0; j<(all?8:2); j++) {
        const offset = position + (everyAngle?Math.floor(j/2)*(end-start)*(h+gap):0);
        const hand = hands[j%2], mode = modes[(Math.floor(j/2)+j%2)%modes.length];
        const part = equip.map(item => ({ item, variant:item.variants.find(v => v.difficulty===mode) }));
        const weapon = part.find(p => p.item.id===hand).variant.key;
        const visible = part.filter(p => !hands.includes(p.item.id) && !body.hiddenSlots.includes(p.item.slot));
        const ids = visible.map(p => p.variant.key).sort((a,b) => wardrobe.items[a].layer-wardrobe.items[b].layer);
        const title = label+'    '+mode+' · '+(j%2?'单手':'双手');
        const skipped = part.filter(p => !hands.includes(p.item.id) && body.hiddenSlots.includes(p.item.slot));
        check(['37-0','37-1'].includes(body.id) ? skipped.length===1 && skipped[0].item.slot==='手部' :
          skipped.length===0, 'Unexpected hidden slots '+title);
        check(ext.hands.some(r => r.id===weapon), 'Missing held item '+title);
        check(ids.every(k => body.equipment[k] && wardrobe.items[k].bodies.includes(body.id)), 'Missing armor '+title);
        state.time = 0.35;
        const result = await view.dress(body,ids,custom,[{id:weapon,slot:'主手',point:1}],ext.refs);
        check(result?.actions.length && !result.fxError, 'Missing rig or effects '+title);
        check(canvas.dataset.equipment===ids.concat(weapon).join(',') && canvas.dataset.character===body.id &&
          canvas.dataset.handPoints==='1', 'Wrong equipment '+title);
        const data = { id:body.id, name:body.name, mode, hand, equipped:ids.concat(weapon), fx:result.fx, angles:{} };
        if (expectFX) check(result.fx>0 && canvas.dataset.fx==='true', 'No effects '+title);
        const angles = j<2 || everyAngle ? ['front','posture','back'] : ['posture'];
        for (const [k, angle] of angles.entries()) {
          view.view('reset');
          view.view(angle);
          let shotPixels = pixels();
          const first = measure(shotPixels);
          let zoom = 0, last = first;
          while (last.edges && zoom<4) {
            view.view('out');
            shotPixels = pixels();
            last = measure(shotPixels);
            zoom++;
          }
          check(last.count>900, 'Empty render '+title+' '+angle);
          data.angles[angle] = { count:last.count, edges:first.edges, zoom, remaining:last.edges };
          if (j<2 || everyAngle) {
            const x = ((j%2)*3+k)*w;
            const bg = ctx.createRadialGradient(x+w/2,offset+h/2,5,x+w/2,offset+h/2,w*.75);
            bg.addColorStop(0,'#354a61');
            bg.addColorStop(1,'#121f2e');
            ctx.fillStyle = bg;
            ctx.fillRect(x,offset,w-1,h);
            ctx.drawImage(shot,x,offset);
            if (zoom) {
              ctx.fillStyle = '#f8c374';
              ctx.fillText('−'+zoom,x+8,offset+20);
            }
          }
          if (angle==='posture' && result.fx) {
            state.fx = false;
            view.update();
            data.changed = compare(shotPixels,pixels());
            state.fx = true;
            view.update();
          }
        }
        if (j<2 || everyAngle) {
          ctx.fillStyle = '#dbe9fc';
          ctx.fillText(title+'    正面 / 斜侧 / 背面    特效 '+result.fx,(j%2)*w*3+12,offset+h+20);
        }
        if (j<2) {
          const index = bodies.indexOf(body);
          overviews[j].drawImage(frame,j*w*3,offset,w*3,h,(index%4)*414,Math.floor(index/4)*143,414,143);
        }
        rows.push(data);
      }
    }
    return { rows, jpg:frame.toDataURL('image/jpeg',.96).split(',')[1] };
  };
  window.endTest = () => {
    ctrl.abort();
    return overviews.map(layer => layer.canvas.toDataURL('image/jpeg',.95).split(',')[1]);
  };
  return { build:wardrobe.build, count:bodies.length };
}

async function run() {
  const browser = await chromium.launch({ channel:'chrome', args:['--enable-unsafe-swiftshader'] });
  console.log(dir);
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}});
    const errors = [], rows = [];
    page.on('pageerror',e => errors.push(e.stack||e.message));
    page.on('response',r => {if (r.status()>=400) errors.push(r.status()+' '+r.url());});
    page.on('requestfailed',r => errors.push(r.url()+' '+r.failure()?.errorText));
    page.on('console',m => {if (m.type()==='error' || /载入失败/.test(m.text())) errors.push(m.text().slice(0,300));});
    // Keep the catalog DOM intact. Opening a non-wearable entry avoids an
    // unrelated second WebGL scene running during the full-body captures.
    await page.goto(origin+'/#/item/284159');
    await page.waitForSelector('#library:not([hidden])');
    const { build, count } = await page.evaluate(init, { all, everyAngle, expectFX });
    assert.equal(count,52);
    for (let i=0; i<count; i+=4) {
      const result = await page.evaluate(i => window.sheet(i,i+4), i);
      const file = 'sheet-'+String(i/4+1).padStart(2,'0')+'.jpg';
      fs.writeFileSync(path.join(dir,file),Buffer.from(result.jpg,'base64'));
      rows.push(...result.rows);
      console.log(file, result.rows.filter(r => r.hand===280799 && r.mode==='普通').map(r => r.id+' '+r.name).join(', '));
    }
    const overviews = await page.evaluate(() => window.endTest());
    overviews.forEach((data,i) => fs.writeFileSync(path.join(dir,'overview-'+i+'.jpg'), Buffer.from(data,'base64')));
    const seen = new Set(rows.flatMap(r => r.equipped.map(k => r.id+'-'+k)));
    const samples = rows.flatMap(r => Object.values(r.angles));
    const summary = { build, origin, chrome:browser.version(), all, everyAngle, expectFX, bodies:new Set(rows.map(r => r.id)).size,
      outfits:rows.length, uniqueCombinations:seen.size, frames:samples.length, atEdge:samples.filter(x=>x.edges).length,
      notFitted:samples.filter(x=>x.remaining).length, fxOn:rows.filter(r=>r.fx>0).length,
      fxDiff:rows.filter(r=>r.changed>0).length, errors };
    fs.writeFileSync(path.join(dir,'checks.json'), JSON.stringify({ summary, rows }, null, 2));
    console.log(summary);
    assert.equal(summary.bodies,52);
    assert.equal(summary.outfits,all?416:104);
    assert.equal(summary.frames,all?(everyAngle?1248:624):312);
    assert.equal(summary.uniqueCombinations,all?1240:516);
    assert.equal(summary.notFitted,0);
    assert.deepEqual(errors,[]);
    if (expectFX) {
      assert.equal(summary.fxDiff,rows.length);
      assert.equal(summary.atEdge,0);
    }
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode=1; });
