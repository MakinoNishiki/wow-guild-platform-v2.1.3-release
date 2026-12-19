'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const {createHash}=require('node:crypto');
const {createItemIcons,readIconPack}=require('../lib/itemIcons.cjs');
const {verify,coverage}=require('../scripts/loot-icons-pack.cjs');
const sha=data=>createHash('sha256').update(data).digest('hex');
const dir=process.env.WB_LOOT_ICON_DIR,digest=process.env.WB_LOOT_ICON_MANIFEST_SHA256;
const packOnly={skip:!dir&&'设置 WB_LOOT_ICON_DIR 和 WB_LOOT_ICON_MANIFEST_SHA256 验证外部包'};
const prefix='/assets/icons/items/';

test('定时检查核对实际文件，图标编号正确但文件被替换也拒绝',packOnly,async()=>{
  const {checkImages}=require('../scripts/check-loot-release.cjs');
  const rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))).files.map(f=>({icon_id:f.id}));
  let corrupt=false;
  const request=async url=>{
    assert.equal(new URL(url).search,'?v=f57853ef4e18');
    const id=Number(new URL(url).pathname.match(/\/([0-9]+)\.jpg$/)[1]);
    const data=fs.readFileSync(path.join(dir,id+'.png'));
    if(corrupt && id===7431122)data[32]^=1;
    return new Response(data,{headers:{'Content-Type':'image/png'}});
  };
  await checkImages([...rows,rows[0]],request);
  corrupt=true;
  await assert.rejects(checkImages(rows,request),{exitCode:2});
  await assert.rejects(checkImages(rows,async()=>new Response(null,{status:404})),/返回异常 404/);
});

// No requests to the upstream server, application or public database.
async function start(t,options={}){
  const calls=[],warnings=[];
  const icons=createItemIcons({warn:line=>warnings.push(line),fetcher:async url=>{
    calls.push(url);
    return new Response(null,{status:404});
  },...options});
  const server=http.createServer(async(req,res)=>{
    if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>check</title>');
    if(!await icons.handle(req,res))res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const origin='http://127.0.0.1:'+server.address().port;
  return {origin,calls,warnings,icons,get:(key,opt)=>fetch(origin+prefix+key+'.jpg',opt)};
}
function temp(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-verified-icons-'));
  const written=new Set();
  t.after(()=>{
    for(const filename of written)fs.unlinkSync(filename);
    fs.rmdirSync(root);
  });
  return {root,write(name,bytes){
    const file=path.join(root,name);
    fs.writeFileSync(file,bytes);
    written.add(file);
    return sha(bytes);
  }};
}

function portalOnly(t,root){
  const keys=['WB_LOOT_ICON_DIR','WB_LOOT_ICON_MANIFEST_SHA256','WB_PORTAL_RESOURCE_ROOT'];
  const previous=keys.map(key=>process.env[key]);
  for(const key of keys)delete process.env[key];
  process.env.WB_PORTAL_RESOURCE_ROOT=root;
  t.after(()=>keys.forEach((key,i)=>{
    if(previous[i]===undefined)delete process.env[key];
    else process.env[key]=previous[i];
  }));
}

test('资源根下未安装预置时静默沿用原入口',async t=>{
  portalOnly(t,temp(t).root);
  const s=await start(t);
  assert.equal((await s.get(7431122)).status,404);
  assert.deepEqual(s.warnings,[]);
  assert.equal(s.calls.length,1);
});

test('资源根已安装审定版本时无需新配置，专用变量只填一项也不启用默认包',{
  skip:!process.env.WB_LOOT_DEFAULT_TEST_ROOT&&'指定 WB_LOOT_DEFAULT_TEST_ROOT 模拟现有资源挂载'
},async t=>{
  portalOnly(t,process.env.WB_LOOT_DEFAULT_TEST_ROOT);
  const s=await start(t);
  assert.equal((await s.get(7431122)).status,200);
  const checked=JSON.parse(fs.readFileSync(path.join(process.env.WB_PORTAL_RESOURCE_ROOT,
    'loot-icons/12.1.7.71535-f57853ef4e18/manifest.json')));
  assert.deepEqual(await s.icons.warm(checked.files.map(f=>f.id)),{loaded:509,failed:0});
  assert.deepEqual(s.calls,[]);
  assert.deepEqual(s.warnings,[]);
  process.env.WB_LOOT_ICON_MANIFEST_SHA256='1'.repeat(64);
  const partial=await start(t);
  assert.equal((await partial.get(7431122)).status,404);
  assert.equal(partial.calls.length,1);
  delete process.env.WB_LOOT_ICON_MANIFEST_SHA256;
  process.env.WB_LOOT_ICON_DIR=path.join(process.env.WB_PORTAL_RESOURCE_ROOT,'loot-icons/12.1.7.71535-f57853ef4e18');
  const unpinned=await start(t);
  assert.equal((await unpinned.get(7431122)).status,404);
  assert.equal(unpinned.calls.length,1);
});

test('拒绝相对路径、工作区、错误摘要、非法编号、重复编号和超限清单',async t=>{
  const {root,write}=temp(t),entry={id:1,bytes:123,sha256:'0'.repeat(64)};
  const manifest=files=>write('manifest.json',JSON.stringify({version:1,files}));
  const bad=manifest([entry]);
  assert.throws(()=>readIconPack('local',bad));
  assert.throws(()=>readIconPack(__dirname,bad),/checkout/);
  assert.throws(()=>readIconPack(root,undefined));
  const s=await start(t,{iconDir:root,iconManifestSha256:'f'.repeat(64)});
  assert.equal((await s.get(1)).status,404);
  assert.equal((await s.get(1)).status,404);
  assert.equal(s.calls.length,1);
  assert.equal(s.warnings.length,1);
  for(const rows of [[],[entry,entry],[{...entry,id:'../1'}],[{...entry,bytes:65537}],Array(1025).fill(entry)]){
    assert.throws(()=>readIconPack(root,manifest(rows)));
  }
});

test('错误格式即便符合清单摘要也不发布，回退仍检查上游 MIME',async t=>{
  const {root,write}=temp(t),body=Buffer.from('<html>'+'.'.repeat(100)+'</html>');
  const entry={id:99,bytes:body.length,sha256:write('99.png',body)};
  const expected=write('manifest.json',JSON.stringify({version:1,files:[entry]}));
  const s=await start(t,{iconDir:root,iconManifestSha256:expected,fetcher:async()=>new Response(body,{headers:{'Content-Type':'text/html'}})});
  const response=await s.get(99);
  assert.equal(response.status,502);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(s.warnings.length,1);
});

test('外置资源冷启动，509 个旧地址逐字节核对，预热和条件请求不回源',packOnly,async t=>{
  const summary=verify(dir,digest);
  const {files}=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  const s=await start(t,{maxPending:1,maxEntries:1});
  assert.equal(summary.icons,509);
  for(let i=0;i<files.length;i+=32){
    await Promise.all(files.slice(i,i+32).map(async item=>{
      const r=await s.get(item.id);
      assert.equal(r.status,200);
      assert.equal(r.headers.get('content-type'),'image/png');
      assert.equal(r.headers.get('x-content-type-options'),'nosniff');
      assert.equal(+r.headers.get('content-length'),item.bytes);
      assert.equal(r.headers.get('etag'),'"'+item.sha256+'"');
      assert.match(r.headers.get('cache-control'),/immutable/);
      assert.equal(sha(Buffer.from(await r.arrayBuffer())),item.sha256);
    }));
  }
  assert.deepEqual(await s.icons.warm(files.map(f=>f.id)),{loaded:509,failed:0});
  for(const id of [8268569,8268563,7350841]){
    const r=await s.get(id,{method:'HEAD'});
    assert.equal(r.status,200);
    assert.equal((await r.arrayBuffer()).byteLength,0);
    const again=await s.get(id,{headers:{'If-None-Match':'W/'+r.headers.get('etag')}});
    assert.equal(again.status,304);
    assert.equal(again.headers.get('content-type'),'image/png');
  }
  assert.deepEqual(s.calls,[]);
  assert.deepEqual(s.warnings,[]);
  t.diagnostic('509 GET + 509 预热 + 3 HEAD + 3 次 304，回源 0');
});

test('与 server.js 一致，先建路由再同步装入外置目录配置',packOnly,async()=>{
  let calls=0;
  delete process.env.WB_LOOT_ICON_DIR;
  let icons;
  try{
    icons=createItemIcons({fetcher:async()=>{calls++;throw Error('Unexpected upstream request');}});
  }finally{process.env.WB_LOOT_ICON_DIR=dir;}
  await Promise.resolve();
  assert.deepEqual(await icons.warm([8268569,8268563,7350841]),{loaded:3,failed:0});
  assert.equal(calls,0);
});

test('B 批新增 271681 沿用已收录的 7431122，旧版资源完整覆盖 638 条', {
  skip:!process.env.WB_LOOT_REVIEW_B&&'指定 WB_LOOT_REVIEW_B 和 WB_LOOT_EVIDENCE 核对完整 B 批'
},async t=>{
  const result=coverage(dir,digest,process.env.WB_LOOT_REVIEW_B,process.env.WB_LOOT_EVIDENCE);
  assert.deepEqual([result.covered,result.icons,result.added,result.icon],[638,509,271681,7431122]);
  const s=await start(t);
  const response=await s.get(result.icon);
  assert.equal(response.status,200);
  assert.equal(sha(Buffer.from(await response.arrayBuffer())),
    'c5d11070a043cdbbbf377be2cd45487eca7ea9e8cffe957d05af6201c2dbbbf0');
  assert.deepEqual(s.calls,[]);
});

test('缺图或单图摘要损坏只回退该图，其他预置仍可读，保留负缓存',packOnly,async t=>{
  const {root,write}=temp(t);
  const files=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))).files.slice(0,3);
  const [good,bad,absent]=files;
  write(good.id+'.png',fs.readFileSync(path.join(dir,good.id+'.png')));
  const data=fs.readFileSync(path.join(dir,bad.id+'.png'));
  data[50]^=1;
  write(bad.id+'.png',data);
  const expected=write('manifest.json',JSON.stringify({version:1,files}));
  const s=await start(t,{iconDir:root,iconManifestSha256:expected});
  assert.equal((await s.get(good.id)).status,200);
  for(const key of [bad.id,absent.id,'inv_sword_01']){
    for(let n=0;n<2;n++)assert.equal((await s.get(key)).status,404);
  }
  assert.equal(s.calls.length,3);
  assert.equal(s.warnings.length,1);
  assert.equal((await s.get(good.id)).status,200);
});

test('独立重启后，Chrome 从 .jpg URL 解码全部原生 PNG', {
  skip:process.env.WB_LOOT_ICON_BROWSER!=='1'&&'设置 WB_LOOT_ICON_BROWSER=1 运行 Chrome'
},async t=>{
  const {chromium}=require('playwright');
  const s=await start(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({serviceWorkers:'block'});
    await p.route('**/*',r=>new URL(r.request().url()).origin===s.origin?r.continue():r.abort());
    await p.goto(s.origin);
    const {files}=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
    const count=await p.evaluate(async ids=>{
      const images=ids.map(id=>{
        const image=new Image();
        image.src='/assets/icons/items/'+id+'.jpg?v=f57853ef4e18';
        return image;
      });
      await Promise.all(images.map(i=>i.decode()));
      return images.filter(i=>i.naturalWidth===64&&i.naturalHeight===64).length;
    },files.map(f=>f.id));
    assert.equal(count,509);
    assert.deepEqual(s.calls,[]);
    assert.deepEqual(s.warnings,[]);
    t.diagnostic('Chrome '+browser.version()+'，解码 '+count+'，回源 0');
  }finally{await browser.close();}
});
