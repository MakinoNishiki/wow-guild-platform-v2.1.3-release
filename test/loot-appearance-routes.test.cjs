'use strict';
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {before, after, test} = require('node:test');

// Test the application boundary. No production secrets, timers, asset mounts
// or outbound traffic are needed to read the code that boots the fitting room.
process.env.WOW_BUTLER_SKIP_DOTENV = '1';
const {server} = require('../server.js');
let origin;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

const get = (name, method = 'GET', prefix = '/loot-appearance/') =>
  fetch(origin + prefix + name, {method, redirect:'error'});

test('D1 页面只嵌入本站，代码使用自己的相对路径和正确的文件类型', async () => {
  const html = await get('appearance.html');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type'), /^text\/html/);
  assert.match(html.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.equal(html.headers.get('referrer-policy'), 'no-referrer');
  const source = await html.text();
  assert.match(source, /src="appearance\.viewer\.js"/);
  assert.doesNotMatch(source, /track\.js|shield\.svg/);
  const scripts = ['appearance.js','appearance.viewer.js','wardrobe-search.js','display.js','clothes.js',
    ...['room','game','looks','viewer','motion','custom','effects','store-effects','fit'].map(k=>'wardrobe/'+k+'.js')];
  const styles = ['appearance.css','appearance.viewer.css','wardrobe-search.css','shop.css','wardrobe/room.css'];
  for (const path of [...scripts, ...styles]) {
    const response = await get(path + '?v=1');
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), path.endsWith('.js') ? /javascript/ : /text\/css/);
    const body = await response.text();
    assert.ok(body.length, path);
    if (path === 'appearance.viewer.js') {
      for (const dep of ['wardrobe/viewer.js', 'clothes.js', 'display.js']) {
        assert.ok(body.includes("import('./" + dep + "?v="), dep + ' must invalidate stale gallery imports');
      }
    }
    if (path === 'appearance.viewer.js') assert.doesNotMatch(body, /复制本机链接/);
    const head = await get(path, 'HEAD');
    assert.equal(head.status, 200, path);
    assert.equal(+head.headers.get('content-length'), Buffer.byteLength(body));
    assert.equal(await head.text(), '');
  }
});

test('D1 使用独立搭配记录，保留共享链接的片段和主副手限制，不改原图鉴', async () => {
  const code = async (name, prefix) => (await get('wardrobe/'+name+'.js', 'GET', prefix)).text();
  const looks = await code('looks');
  assert.match(looks, /const storageKey='wb\.loot\.wardrobe\.v1'/);
  assert.doesNotMatch(looks, /wb\.trial\.wardrobe/);
  assert.match(looks, /const publicLook=true/);
  assert.match(looks, /url\.hash=.*\?look=/);
  assert.match(await code('looks','/collection/'), /const storageKey='wb\.trial\.wardrobe\.v1'/);
  const game = await code('game');
  const module = await import('data:text/javascript;base64,' + Buffer.from(game).toString('base64'));
  assert.equal(module.handFits('主手', 21), true);
  assert.equal(module.handFits('副手', 21), false);
  assert.match(await code('room'), /机械四肢无法展示护腕、手套或鞋靴/);
});

test('仅提供白名单页面和脚本，不用程序目录兜底索引、模型和私有文件', async () => {
  for (const file of ['','appearance.routes.cjs','appearance.json','gear.json','wardrobe/index.json',
    'wardrobe/assets/a-123.glb','collection.js','analytics.js','illusion-panel.js','wardrobe/looks.js.map',
    'wardrobe/%2e%2e%2froom.js','server.js','.env','release-inventory.json','toString']) {
    assert.equal((await get(file)).status, 404, file);
  }
  for (const file of ['appearance.html','wardrobe/looks.js','display.js']) {
    const response = await get(file, 'POST');
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  }
});
