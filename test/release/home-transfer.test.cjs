'use strict';
// REQ-259. Exercise the actual HTTP handler on loopback. Never start background jobs,
// mutate the checkout, open .env, or call the production site.
const assert = require('node:assert/strict');
const {test,before,after} = require('node:test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const zlib = require('node:zlib');
const release = require('../../lib/releaseBridge.cjs');
const root=path.join(__dirname,'../..'), file=path.join(root,'index.html');
const html=fs.readFileSync(file);
const assets=[...html.toString().matchAll(/(?:href|src)=["']([^"'\s]+\.(?:js|css)\?v=[\w.-]+)["']/g)]
  .map(m=>'/'+m[1].replace(/^\//,''));
const current=assets.find(a=>a.startsWith('/js/app.js?'));
const previous='/js/app.js?v=req259-previous', old=Buffer.from('/* previous build */');
let server;

before(async()=>{
  process.env.WOW_BUTLER_SKIP_DOTENV='1';
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'req259-'));
  const snapshot=path.join(dir,'.wb-previous.json');
  const original=release.previousAssets;
  try {
    fs.writeFileSync(snapshot,JSON.stringify([{url:previous,hash:crypto.createHash('sha256').update(old).digest('hex'),
      content:old.toString('base64')}]));
    release.previousAssets=()=>original(dir);
    ({server}=require('../../server.js'));
  } finally {
    release.previousAssets=original;
    fs.unlinkSync(snapshot);
    fs.rmdirSync(dir);
  }
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
});
after(()=>server && new Promise(resolve=>server.close(resolve)));
function request(url,headers={},method='GET') {
  return new Promise((resolve,reject)=>{
    const r=http.request({host:'127.0.0.1',port:server.address().port,path:url,headers,method},res=>{
      const chunks=[];
      res.on('data',x=>chunks.push(x));
      res.on('error',reject);
      res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
    });
    r.on('error',reject);
    r.end();
  });
}

test('网关替切换探针补充 gzip 时仍可逐字节核验原始首页',async()=>{
  const r=await request('/',{'X-WB-Check':'handover','Accept-Encoding':'gzip'});
  assert.equal(r.code,200);
  assert.equal(r.headers['content-encoding'],undefined);
  assert.match(r.headers['cache-control'],/no-store/);
  assert.ok(r.body.equals(html));
});

test('首页协商编码，缓存隔离，质量值与禁止项生效',async()=>{
  for(const [accept,encoding] of [
    [null,null],['',null],['deflate',null],['br, gzip','br'],['gzip','gzip'],['bR;q=0.3, GZIP; q=0.9','gzip'],
    ['gzip;q=0,br;q=0',null],['*;q=0.5,br;q=0','gzip'],['br;q=0,gzip;q=0,identity;q=1',null],
    ['gzip;q=0.4, identity;q=0.8',null],['identity;q=0,br;q=0.1','br'],['br;q=bogus',null],
  ]) {
    const r=await request('/',accept===null?{}:{'Accept-Encoding':accept});
    assert.equal(r.code,200);
    assert.equal(r.headers['content-encoding']??null,encoding,accept||'identity');
    assert.equal(r.headers.vary,'Accept-Encoding');
    assert.match(r.headers['cache-control'],/no-store/);
    assert.equal(+r.headers['content-length'],r.body.length);
    const bytes=encoding==='br'?zlib.brotliDecompressSync(r.body):encoding==='gzip'?zlib.gunzipSync(r.body):r.body;
    assert.ok(bytes.equals(html));
    if(encoding)assert.ok(r.body.length<html.length);
  }
  for(const value of ['*;q=0','br;q=0, gzip;q=0, identity;q=0']) {
    const r=await request('/',{'Accept-Encoding':value});
    assert.equal(r.code,406);
    assert.equal(r.body.length,0);
    assert.equal(r.headers.vary,'Accept-Encoding');
  }
});
test('HEAD 与 GET 字节数一致，HTML 原有条件请求仍不可缓存',async()=>{
  for(const value of ['gzip','br','identity']) {
    const headers={'Accept-Encoding':value};
    const get=await request('/index.html',headers);
    const head=await request('/index.html',headers,'HEAD');
    assert.equal(head.code,200);
    assert.equal(head.body.length,0);
    for(const k of ['content-length','content-encoding','cache-control','vary'])assert.equal(get.headers[k],head.headers[k]);
    const unchanged=await request('/',{...headers,'If-Modified-Since':get.headers['last-modified']});
    assert.equal(unchanged.code,304);
    assert.match(unchanged.headers['cache-control'],/no-store/);
    assert.equal(unchanged.headers.vary,'Accept-Encoding');
  }
});
test('并发请求共享压缩，文件长度和时间不变时仍按真实字节失效',async t=>{
  let alternate=Buffer.from(html);
  alternate[0]^=1;
  const read=fs.readFile;
  t.mock.method(fs,'readFile',function(p,...args) {
    if(p===file)return setImmediate(args.at(-1),null,Buffer.from(alternate));
    return read.call(this,p,...args);
  });
  const br=t.mock.method(zlib,'brotliCompress');
  const run=()=>request('/',{'Accept-Encoding':'br'});
  const copies=await Promise.all(Array.from({length:8},run));
  for(const r of copies)assert.ok(zlib.brotliDecompressSync(r.body).equals(alternate));
  assert.equal(br.mock.callCount(),1);
  alternate=html;
  assert.ok(zlib.brotliDecompressSync((await run()).body).equals(html));
  assert.equal(br.mock.callCount(),2);
});

test('当版资源逐个核对，专用路由沿用原缓存规则',async()=>{
  assert.ok(current && assets.length>2);
  for(const url of assets) {
    const r=await request(url,{},'HEAD');
    assert.equal(r.code,200,url);
    if(url.startsWith('/loot-appearance/')) {
      assert.match(r.headers['cache-control'],/no-store/);
    } else {
      assert.match(r.headers['cache-control'],/^public, max-age=300, must-revalidate$/,url);
      assert.match(r.headers.etag,/^"[a-f0-9]{64}"$/,url);
    }
  }
});
test('交接前后精确版本、弱比较、列表、通配与换版失配',async()=>{
  const a=await request(current);
  const b=await request(previous);
  assert.ok(a.body.equals(fs.readFileSync(path.join(root,'js/app.js'))));
  assert.ok(b.body.equals(old));
  assert.notEqual(a.headers.etag,b.headers.etag);
  for(const [url,r] of [[current,a],[previous,b]]) {
    const etag=r.headers.etag;
    assert.equal(etag,'"'+crypto.createHash('sha256').update(r.body).digest('hex')+'"');
    const head=await request(url,{},'HEAD');
    assert.equal(+head.headers['content-length'],r.body.length);
    assert.equal(head.headers.etag,etag);
    assert.equal(head.body.length,0);
    for(const tag of [etag,'W/'+etag,'"miss", W/'+etag,'*']) {
      const s=await request(url,{'If-None-Match':tag});
      assert.equal(s.code,304);
      assert.equal(s.body.length,0);
      assert.equal(s.headers.etag,etag);
      assert.match(s.headers['cache-control'],/max-age=300/);
    }
    const other=await request(url,{'If-None-Match':r===a?b.headers.etag:a.headers.etag});
    assert.equal(other.code,200);
    assert.ok(other.body.equals(r.body));
  }
});
test('额外参数、未知版本、未版本化、登录回跳、资料库、受限接口与私有快照均不放宽',async()=>{
  for(const url of ['/js/app.js','/js/app.js?v=not-a-version',current+'&x=1',previous+'&x=1','/css/main.css',
    '/?auth=login','/index.html?auth=login','/library/loot/','/api/portal/admin/shop','/.wb-previous.json']) {
    const r=await request(url,{'If-None-Match':'*','Accept-Encoding':'br'});
    assert.notEqual(r.code,304,url);
    assert.doesNotMatch(r.headers['cache-control']||'',/max-age=300/,url);
    assert.equal(r.headers['content-encoding'],undefined,url);
    if(url.startsWith('/api/')) {
      assert.ok([401,403].includes(r.code));
      assert.match(r.headers['cache-control'],/no-store/);
    } else assert.equal(r.code,url.startsWith('/.wb')?404:200,url);
  }
});

test('首页响应头提前提示同一主样式，不接受查询参数提供的地址',async()=>{
  const styles=['home-shell','main'].map(name=>assets.find(a=>a.startsWith('/css/'+name+'.css?')));
  for(const url of styles) assert.equal(assets.filter(a=>a===url).length,1);
  for(const url of ['/','/index.html']) {
    const r=await request(url,{'Accept-Encoding':'br'});
    assert.equal(r.headers.link,styles.map(url=>'<'+url+'>; rel=preload; as=style').join(', '));
  }
  assert.equal((await request('/?v=caller')).headers.link,undefined);
  assert.equal((await request(current)).headers.link,undefined);
});

test('首页基础样式与标记区段一致，完整版在公开工具后、账号恢复前接管',()=>{
  const {homeShell}=require('../../scripts/sync-home-shell.cjs');
  const data=fs.readFileSync(path.join(root,'css/home-shell.css'),'utf8').replace(/\r\n/g,'\n');
  assert.equal(data,homeShell());
  assert.ok(zlib.brotliCompressSync(Buffer.from(data)).length<10240);
  const order=['/css/home-shell.css','/css/portal-home.css','/js/homeLayout.js','/js/portalHome.js',
    '/js/cnLeaderboards.js','/js/tradingPostPicks.js','/js/tradingPostHome.js','/css/main.css',
    '/js/homeCalendarDates.js','/js/homeCalendarFlag.js','/js/homeCalendar.js','/css/data-public.css','/css/decor-public.css','/js/cloud.js'];
  let last=-1;
  for (const prefix of order) {
    const index=assets.findIndex(a=>a.startsWith(prefix+'?'));
    assert.ok(index>last,prefix);
    last=index;
  }
});

for (const name of ['main','home-shell']) test(name+' 编码独立校验，切换探针、旧版本和未带版路径保持原协议',async()=>{
  const file='/css/'+name+'.css';
  const style=assets.find(a=>a.startsWith(file+'?'));
  const raw=fs.readFileSync(path.join(root,file));
  const tags=new Set();
  for(const coding of ['identity','br','gzip']) {
    const headers={'Accept-Encoding':coding};
    const get=await request(style,headers);
    assert.equal(get.code,200);
    assert.equal(get.headers.vary,'Accept-Encoding');
    assert.equal(get.headers['content-encoding']||'identity',coding);
    assert.match(get.headers['cache-control'],/max-age=300/);
    const decoded=coding==='br'?zlib.brotliDecompressSync(get.body):coding==='gzip'?zlib.gunzipSync(get.body):get.body;
    assert.ok(decoded.equals(raw));
    assert.equal(get.headers.etag,'"'+crypto.createHash('sha256').update(get.body).digest('hex')+'"');
    tags.add(get.headers.etag);
    const head=await request(style,headers,'HEAD');
    assert.equal(+head.headers['content-length'],get.body.length);
    assert.equal(head.body.length,0);
    const same=await request(style,{...headers,'If-None-Match':get.headers.etag});
    assert.equal(same.code,304);
    assert.equal(same.headers.vary,'Accept-Encoding');
    assert.equal(same.body.length,0);
  }
  assert.equal(tags.size,3);
  assert.equal((await request(style,{'Accept-Encoding':'*;q=0'})).code,406);
  for (const url of [style,file,file+'?v=other']) {
    const r=await request(url,{'Accept-Encoding':'br',...(url===style?{'X-WB-Check':'handover'}:{})});
    assert.equal(r.headers['content-encoding'],undefined);
    assert.ok(r.body.equals(raw));
  }
});

test('家宅与首页分别缓存压缩正文，标题、选中面板、页面地址与原文逐字一致',async()=>{
  const path='/housing-decor';
  const plain=await request(path);
  assert.equal(plain.code,200);
  const source=plain.body.toString();
  assert.match(source,/<title>魔兽世界家宅家具图鉴/);
  assert.ok(source.includes('href="https://wow.ddctl.com/housing-decor"'));
  assert.ok(source.includes('class="page active" id="page-decor"'));
  assert.ok(source.includes('class="page" id="page-home"'));
  for (const coding of ['gzip','br']) {
    const headers={'Accept-Encoding':coding};
    const decode=coding==='gzip'?zlib.gunzipSync:zlib.brotliDecompressSync;
    const [home,get,head]=await Promise.all([request('/',headers),request(path,headers),request(path,headers,'HEAD')]);
    assert.deepEqual(decode(home.body),html);
    assert.equal(get.headers['content-encoding'],coding);
    assert.deepEqual(decode(get.body),plain.body);
    assert.match(get.headers['cache-control'],/no-store/);
    assert.equal(get.headers.vary,'Accept-Encoding');
    assert.equal(head.body.length,0);
    assert.equal(head.headers['content-length'],String(get.body.length));
    assert.ok(get.body.length<plain.body.length/2);
  }
  assert.equal((await request(path,{'Accept-Encoding':'identity;q=0,*;q=0'})).code,406);
});
