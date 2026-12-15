// node scripts/verify-trading-post-routes.cjs [--release [absolute directory]]
// Loopback only. Never imports server.js, connects to a DB or edits the release.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {createTradingPostRoutes} = require('../lib/trading-post/routes.cjs');
const {inventory,INVENTORY,BUILD,sha,readRelease} = require('../lib/trading-post/release.cjs');
const {defaultRoot,prepare} = require('./trading-post-resources.cjs');
const root = path.resolve(__dirname,'..');
const prefix = '/trading-post/';
const current = '47d177ff23f6';
const releases = new Map([
  ['588f5f1bcc0d',{files:16633,counts:[457,461,38,216,196,622,624]}],
  ['58ed1e16cbf1',{files:49951,counts:[1172,1176,954,1015,438,622,1170,36,10]}],
  [current,{files:51949,counts:[1172,1176,954,1029,438,622,1170,36,10,76,24]}]
]);
const calendar = ['calendar/235485.webp','calendar/235482.webp'];
const excluded = ['calendar/235485.jpg','calendar/235485.webp.bak','calendar/text.webp',
  'calendar/history-235485.webp','calendar/12/235485.webp','calendar/../release-inventory.json',
  'data/previous.json','data/pending.json','data/dictionary.json'];
let requests = 0;

async function isolated(dir,run) {
  const route = createTradingPostRoutes({root,resourceRoot:dir,monthlyDir:''});
  const server = http.createServer((req,res)=>{
    const handled = route(req,res,req.url.split('?')[0]);
    assert.equal(typeof handled,'boolean');
    if (!handled) res.writeHead(418).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const request = (key,status=200,headers={},method='GET')=>new Promise((resolve,reject)=>{
    const url = key.startsWith('/') ? key : prefix+key;
    const req = http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers},res=>{
      const parts = [];
      res.on('data',data=>parts.push(data));
      res.on('error',reject);
      res.on('end',()=>{
        if (res.statusCode!==status) return reject(Error(method+' '+url+' returned '+res.statusCode+', expected '+status));
        requests++;
        resolve({body:Buffer.concat(parts),headers:res.headers});
      });
    });
    req.on('error',reject);
    req.setTimeout(4000,()=>req.destroy(Error('timeout '+url)));
    req.end();
  });
  try { await run(request); }
  finally { server.close(); server.closeAllConnections?.(); }
}

async function fallback(request) {
  const absent = await request('models.json',503);
  assert.equal(absent.headers['cache-control'],'no-store');
  const index = JSON.parse(absent.body);
  assert.deepEqual(index,{ids:[],posters:[],icons:[],tryOn:[],clips:[],pastIcons:[],archive:[]});
  assert((await request('data/2026-12.json')).body.length>0);
  await request('models/212228.glb',404);
}

async function basic(request) {
  await fallback(request);
  await request('/other',418);
  await request('/trading-post-other',418);
  assert.equal((await request('/trading-post?src=abc',308)).headers.location,prefix+'?src=abc');
  const html = await request('');
  assert(html.body.equals((await request('index.html?x=y')).body));
  assert.match(html.headers['content-security-policy'],/object-src 'none'/);
  for(const year of ['2024','2025','2026']) {
    const rows=JSON.parse((await request('data/archive-'+year+'.json')).body);
    assert.equal(rows.length,{'2024':5,'2025':11,'2026':9}[year]);
    assert(rows.every(d=>d.month.startsWith(year+'-')&&d.rewards.length&&d.items.length));
  }
  assert.equal(html.headers['x-content-type-options'],'nosniff');
  assert.equal(html.headers['referrer-policy'],'no-referrer');
  const monthly = await request('data/monthly.json');
  assert.deepEqual(JSON.parse(monthly.body),[]);
  assert.equal(monthly.headers['cache-control'],'no-cache');
  const monthlyHead = await request('data/monthly.json',200,{},'HEAD');
  assert.equal(monthlyHead.body.length,0);
  assert.equal(Number(monthlyHead.headers['content-length']),monthly.body.length);
  for (const file of ['shop.js','shop.css','archive-view.js','display.js',
    ...['room.css','room.js','viewer.js','motion.js','custom.js','game.js','looks.js','effects.js'].map(n=>'wardrobe/'+n)]) {
    const response = await request(file+'?v=test');
    assert.equal(response.headers['content-type'].split(';')[0],file.endsWith('.css')?'text/css':'text/javascript');
    const head = await request(file,200,{},'HEAD');
    assert.equal(head.body.length,0);
    assert.equal(Number(head.headers['content-length']),response.body.length);
  }
  for (const month of ['2025-12','2026-02','2026-09','2026-12']) {
    const data = JSON.parse((await request('data/'+month+'.json')).body);
    assert.equal(data.month,month);
    assert(data.items.length>0);
  }
  for (const name of [...calendar,...excluded,'.env','release-inventory.json','preview.cjs','data/check-history.cjs','wardrobe/resource-list.cjs',
    '../server.js','%2e%2e/server.js','%2Findex.html','wardrobe/../shop.js','models.json%00','index.html/',
    'models/.env','models/1.glb.bak','data/2027-01.json','data/2025-12.json/../../server.js']) {
    await request(name,404);
  }
  for (const method of ['POST','PUT','OPTIONS','DELETE','PATCH']) {
    for (const file of ['models.json','data/monthly.json',calendar[0]]) {
      const res = await request(file,405,{},method);
      assert.equal(res.headers.allow,'GET, HEAD');
    }
  }
}

async function release(dir) {
  const {files,inventorySha256} = readRelease(root,dir);
  const id = inventorySha256.slice(0,12);
  const expected = releases.get(id);
  assert(expected,'未登记测试基线 '+id);
  assert.equal(files.size,expected.files);
  const pictures = [...files.keys()].filter(k=>k.startsWith('calendar/'));
  assert.equal(pictures.length,id===current?47:0);
  const proxy = fs.readFileSync(path.join(root,'scripts/resources/trading-post.caddy'),'utf8');
  assert.equal(proxy.split(/\r?\n/)[0],'# WB_TRADING_POST_'+BUILD+'_'+current);
  assert.equal(proxy.match(/root \* (\S+)/)[1],'/srv/wowbutler-resources/trading-post-'+BUILD+'-'+current);
  assert.match(proxy,/^\s*method GET HEAD\s*$/m);
  const transfer = new RegExp(proxy.match(/path_regexp wb_shop_transfer (\S+)/)[1]);
  assert.match(proxy,/encode @wb_shop_transfer gzip/);
  assert.match(proxy,/not header Range \*/);
  for (const file of ['models.json','wardrobe/index.json','wardrobe/assets/1-0.glb','data/monthly.json','shop.js'])
    assert(transfer.test(prefix+file),file);
  for (const url of ['/api/track','/index.html',prefix+'models/248733.mp4',prefix+'calendar/235485.webp'])
    assert(!transfer.test(url),url);
  const pattern = new RegExp(proxy.match(/path_regexp wb_shop_assets (\S+)/)[1]);
  for (const file of ['models.json',...calendar,...files.keys()]) assert(pattern.test(prefix+file),file);
  for (const file of [...excluded,'data/monthly.json','data/2027-01.json','release-inventory.json','wardrobe/room.js','shop.js','data/2026-12.json','models/../release-inventory.json'])
    assert(!pattern.test(prefix+file),file);
  console.log('Caddy 资源路径核验',id,files.size,'项，含日历',pictures.length,'项，另有 models.json');
  await isolated(dir,async request=>{
    const index = JSON.parse((await request('models.json')).body);
    assert.deepEqual(Object.values(index).map(list=>list.length),expected.counts);
    assert(index.archive.some(([month,,id])=>month==='2025-12' && id===212228));
    const clip = 'models/'+index.clips[0]+'.mp4';
    for (const file of [...pictures,clip,clip.replace('.mp4','-lit.jpg'),'models/212228.glb','models/212228.jpg',
      'icons/'+index.icons[0]+'.webp','icons/history-'+index.pastIcons[0][2]+'.webp','wardrobe/index.json',
      'wardrobe/effects/index.json','wardrobe/motion/1-0.bin','wardrobe/assets/1-0.glb',
      'wardrobe/assets/custom/1-0.json','wardrobe/assets/custom/1-0.glb',
      ...['custom/','effects/'].map(d=>[...files.keys()].find(k=>k.startsWith('wardrobe/assets/'+d+'t-')))]) {
      const response = await request(file);
      const {bytes,sha256} = files.get(file);
      assert.equal(response.body.length,bytes);
      assert.equal(sha(response.body),sha256);
      assert.equal(response.headers.etag,'"'+sha256+'"');
      assert.equal((await request(file,304,{'If-None-Match':response.headers.etag})).body.length,0);
      if (file.startsWith('calendar/')) {
        assert.equal(response.headers['content-type'],'image/webp');
        const head = await request(file,200,{},'HEAD');
        assert.equal(head.body.length,0);
        assert.equal(Number(head.headers['content-length']),bytes);
      }
    }
    const {body,headers} = await request(clip);
    assert.equal(headers['accept-ranges'],'bytes');
    assert.equal(headers['content-type'],'video/mp4');
    const n = body.length;
    for (const [range,first,last] of [['1-4',1,4],['-10',n-10,n-1],[(n-10)+'-',n-10,n-1],['0-'+n,0,n-1]]) {
      const part = await request(clip,206,{Range:'bytes='+range});
      assert.equal(part.headers['content-range'],'bytes '+first+'-'+last+'/'+n);
      assert(part.body.equals(body.subarray(first,last+1)));
    }
    for (const range of ['-0','-','2-1',n+'-','3-4,6-8','abc']) {
      const res = await request(clip,416,{Range:'bytes='+range});
      assert.equal(res.headers['content-range'],'bytes */'+n);
    }
    const full = await request(clip,200,{Range:'bytes=4-5','If-Range':'"old"'});
    assert(full.body.equals(body));
    const head = await request(clip,200,{},'HEAD');
    assert.equal(Number(head.headers['content-length']),n);
    assert.equal(head.body.length,0);
    await request('models/123456789.mp4',404);
    await request('calendar/123456789.webp',404);
    if(id!==current)for(const name of calendar)await request(name,404);
    await request('wardrobe/assets/effects/index.json',404);
    await request(INVENTORY,404);
  });
}

async function main() {
  assert.throws(()=>inventory(Buffer.from('{}')),/已核验版本/);
  assert.throws(()=>prepare(path.join(root,'disallowed-test-release')),/仓库/);
  await isolated('',basic);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),'wb-shop-test-'));
  try {
    const fake = path.join(scratch,INVENTORY);
    fs.writeFileSync(fake,'{}',{flag:'wx'});
    await isolated(scratch,fallback);
    fs.unlinkSync(fake);
    if (process.argv[2]==='--release') {
      const dir = process.argv[3] || process.env.WB_TRADING_POST_ROOT || defaultRoot;
      assert.throws(()=>prepare(dir),/禁止覆盖/);
      await release(dir);
    }
  } finally { fs.rmdirSync(scratch); }
  console.log('Trading Post routes OK:',requests,'isolated requests');
}
main().catch(err=>{console.error(err);process.exitCode=1});
