// Render cards with the very same GLBs, maps and rig as the interactive preview.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const { base, out, guard } = require('./build-models.cjs');
const repo = path.resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:55748';

async function render() {
  guard(path.join(out,'models'));
  const variants = require(path.join(out, 'variants.json'));
  const browser = await chromium.launch({ channel:'chrome', args:['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    page.on('console', m => { if (m.type()==='error') console.error(m.text()); });
    // All requests are intercepted. The script requires no preview server.
    await page.route('**/*', route => {
      const url = new URL(route.request().url()), key = url.pathname.slice(1);
      if (url.origin !== origin) return route.abort();
      if (!key) return route.fulfill({contentType:'text/html', body:'<!doctype html><body></body>'});
      const file = ['display.js','wardrobe/viewer.js','wardrobe/effects.js'].includes(key)
        ? path.resolve(__dirname,'preview-renderer',path.basename(key))
        : /^wardrobe\/[a-z]+\.js$/.test(key) ? path.resolve(__dirname, '../req229-dressing-room', path.basename(key))
        : key.startsWith('js/vendor/three-r180/') ? path.join(repo, key)
        : fs.existsSync(path.join(out,key)) ? path.join(out,key) : path.join(base,key);
      return fs.existsSync(file) ? route.fulfill({ path:file }) : route.abort();
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      const { createViewer } = await import('/display.js');
      const { createFittingView } = await import('/wardrobe/viewer.js');
      const wardrobe = await (await fetch('/wardrobe/index.json')).json();
      const body = wardrobe.characters.find(c => c.id === '1-0');
      const surface = document.createElement('canvas'), host = document.createElement('div');
      const figure = document.createElement('div');
      surface.width = 640; surface.height = 360;
      host.style.cssText = 'width:640px;height:360px';
      figure.style.cssText = 'width:1200px;height:1300px';
      document.body.append(host, figure);
      const ctx = surface.getContext('2d', {alpha:false});
      const bg = ctx.createRadialGradient(315,174,8,320,180,380);
      bg.addColorStop(0,'#334e6a'); bg.addColorStop(.66,'#1c2b3e'); bg.addColorStop(1,'#111a26');
      const state = { action:'stand', play:false, fx:true, light:'dusk', time:0, stow:false };
      const view = createFittingView(figure, new AbortController().signal, () => { throw Error('Lost WebGL'); }, state);
      const frame = {
        '头部':[600,230,655], '胸部':[600,410,740], '手部':[600,640,970], '腿部':[600,857,1190]
      };
      window.poster = async row => {
        const id = row.itemId;
        ctx.fillStyle = bg;
        ctx.fillRect(0,0,640,360);
        if (wardrobe.items[id]) {
          const selection = [id];
          if (row.part !== '胸部') selection.push(wardrobe.defaults.shirt);
          if (row.part !== '腿部') selection.push(wardrobe.defaults.pants);
          selection.sort((a,b) => wardrobe.items[a].layer - wardrobe.items[b].layer);
          const result = await view.dress(body, selection, null, [], {});
          if (!result.actions.length) throw Error('Missing pose '+id);
          const [x,y,w] = frame[row.part], h = w*9/16;
          view.view('reset');
          if (row.part === '腿部') {
            view.view('right');
            view.view('right');
            view.view('right');
          }
          ctx.drawImage(figure.querySelector('canvas'), x-w/2,y-h/2,w,h,0,0,640,360);
        } else {
          const ctrl = new AbortController();
          const stage = await createViewer({ host, itemId:id, metadata:{type:row.part, name:row.name},
            signal:ctrl.signal, capture:true });
          if (stage.missing) throw Error('Cannot read effects index');
          stage.pose(0,0);
          ctx.drawImage(host.querySelector('canvas'),0,0);
          ctrl.abort();
        }
        return surface.toDataURL('image/jpeg', .96).split(',')[1];
      };
    });
    const seen = new Set();
    for (const row of variants) {
      const bytes = Buffer.from(await page.evaluate(row => window.poster(row), row), 'base64');
      const sha = createHash('sha256').update(bytes).digest('hex');
      assert(!seen.has(sha), 'Duplicate poster '+row.itemId);
      seen.add(sha);
      fs.writeFileSync(path.join(out, 'models', row.itemId+'.jpg'), bytes);
      console.log(row.itemId, row.name, bytes.length);
    }
  } finally { await browser.close(); }
}
render().catch(err => { console.error(err); process.exitCode = 1; });
