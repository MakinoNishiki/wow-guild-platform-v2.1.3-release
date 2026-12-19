'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),vm=require('node:vm');
const {createItemIcons,warmPublicItemIcons}=require('../lib/itemIcons.cjs');
const JPEG=Buffer.from([0xff,0xd8,0xff,0xe0,0,2,0xff,0xd9]);
const image=()=>new Response(JPEG,{headers:{'Content-Type':'image/jpeg'}});
async function service(t,options={}){
 const icons=createItemIcons({iconDir:'',...options}),server=http.createServer(async(req,res)=>{if(!await icons.handle(req,res)){res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
 return {icons,url:'http://127.0.0.1:'+server.address().port+'/assets/icons/items/'};
}
test('前台装备图标走本站同一入口，非法标识不生成外链',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../js/lootTaxonomy.js'),'utf8'),context);
 const url=context.window.LootTaxonomy.lootIconUrl;
 assert.equal(url(7502390),'/assets/icons/items/7502390.jpg?v=f57853ef4e18');
 assert.equal(url(null,'INV_Sword_01'),'/assets/icons/items/inv_sword_01.jpg');
 assert.equal(url(null,'../../secret'),'');
});
test('同图并发只回源一次，后续缓存和条件请求无需回源',async t=>{
 let calls=0;const s=await service(t,{fetcher:async(url,options)=>{calls++;assert.equal(url,'https://render.worldofwarcraft.com/icons/56/7502390.jpg');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');await new Promise(r=>setTimeout(r,30));return image();}});
 const responses=await Promise.all(Array.from({length:8},()=>fetch(s.url+'7502390.jpg')));
 for(const r of responses){assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),JPEG);assert.match(r.headers.get('cache-control'),/public.*immutable/);}
 assert.equal(calls,1);const tag=responses[0].headers.get('etag');
 assert.equal((await fetch(s.url+'7502390.jpg',{headers:{'If-None-Match':tag}})).status,304);
  for(const value of ['W/'+tag,'"other", '+tag,'*'])assert.equal((await fetch(s.url+'7502390.jpg',{headers:{'If-None-Match':value}})).status,304);
 assert.equal((await fetch(s.url+'7502390.jpg',{method:'HEAD'})).status,200);assert.equal(calls,1);
});
test('名称标识与前端一致，数字或下划线开头名称也能缓存',async t=>{
 const s=await service(t,{fetcher:async()=>image()});
 for(const name of ['70_named_icon','_named_icon'])assert.equal((await fetch(s.url+name+'.jpg')).status,200);
});
test('名称白名单、方法及失败回源不会被当作可缓存图片',async t=>{
 let calls=0;const s=await service(t,{fetcher:async()=>{calls++;return new Response('not JPEG',{headers:{'Content-Type':'text/html'}});}});
  let claimed=false;
  assert.equal(await s.icons.handle({url:'/assets/icons/items/local.png',method:'GET'},{writeHead(){claimed=true;},end(){}}),false);
  assert.equal(claimed,false,'原有本地 PNG 必须继续交给静态服务');
 for(const key of ['bad%2fname.jpg','foo.svg','0.jpg','https:evil.jpg'])assert.equal((await fetch(s.url+key)).status,404);
 assert.equal((await fetch(s.url+'valid.jpg',{method:'POST'})).status,405);assert.equal(calls,0);
 const r=await fetch(s.url+'valid.jpg');assert.equal(r.status,502);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(calls,1);
});
test('缺图短时负缓存，超量响应与超时不发布成成功图片',async t=>{
 let calls=0;const absent=await service(t,{fetcher:async()=>{calls++;return new Response('',{status:404});}});
 assert.equal((await fetch(absent.url+'1.jpg')).status,404);assert.equal((await fetch(absent.url+'1.jpg')).status,404);assert.equal(calls,1);
 const big=await service(t,{maxImageBytes:8,fetcher:async()=>new Response(Buffer.alloc(20),{headers:{'Content-Type':'image/jpeg'}})});
 assert.equal((await fetch(big.url+'2.jpg')).status,502);
 const slow=await service(t,{timeoutMs:25,fetcher:async(url,{signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});})});
 assert.equal((await fetch(slow.url+'3.jpg')).status,504);
});
test('缓存有内存上限，预热使用同一缓存且限制并发',async t=>{
 let active=0,peak=0,calls=0;const s=await service(t,{maxEntries:2,maxBytes:16,concurrency:2,fetcher:async()=>{calls++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,10));active--;return image();}});
 const result=await s.icons.warm(['1','2','3','3','bad/path']);assert.equal(result.loaded,3);assert.ok(peak<=2);
 const before=calls;assert.equal((await fetch(s.url+'3.jpg')).status,200);assert.equal(calls,before);
 await fetch(s.url+'1.jpg');assert.equal(calls,before+1);
});

test('启动预热只读公开图标数据，使用匿名权限；缺配置不发请求',async()=>{
 let keys,calls=0;
 const icons={warm:async values=>{keys=values;return {loaded:2,failed:0};}};
 const fetcher=async(url,options)=>{
  calls++;assert.equal(url,'https://example.test/rest/v1/rpc/get_public_loot_detail');
  assert.equal(options.headers.apikey,'public-fixture');assert.equal(options.headers.Authorization,'Bearer public-fixture');
  assert.equal(options.method,'POST');assert.equal(options.body,'{}');
  return Response.json([{icon_id:1},{icon_id:2}]);
 };
 assert.deepEqual(await warmPublicItemIcons(icons,{},fetcher),{loaded:0,failed:0});assert.equal(calls,0);
 assert.deepEqual(await warmPublicItemIcons(icons,{url:'https://example.test/',anonKey:'public-fixture'},fetcher),{loaded:2,failed:0});assert.deepEqual(keys,[1,2]);
});
