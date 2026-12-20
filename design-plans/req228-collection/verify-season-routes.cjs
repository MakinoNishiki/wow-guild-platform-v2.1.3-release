'use strict';
// node verify-season-routes.cjs 55812 [legacy preview port]
// The real /collection/ controller supplies every module. Only the original
// asset URLs and site CSS/Three.js use the isolated preview as a resource host.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),path=require('node:path');
const handle=require('../../lib/collection/routes.cjs').createCollectionRoutes(path.resolve(__dirname,'../..'));
const server=http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/js/track.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(
    'window.events=[];window.WBTrack={event:k=>events.push(k),pageView:k=>events.push(k)};');
  if(!handle(req,res,url))res.writeHead(404).end();
});
async function verify(browser,port,legacy){
  const resources='http://127.0.0.1:'+port;
  const base='http://127.0.0.1:'+server.address().port;
  const p=await browser.newPage({reducedMotion:'reduce'});
  const errors=[],modules=new Set();
  p.setDefaultTimeout(20000);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())});
  await p.route('**/*',async route=>{
    const {pathname,origin}=new URL(route.request().url());
    if(origin!==base)return route.abort();
    if(/^\/collection\/wardrobe\/(?:room|looks|game)\.js$/.test(pathname))modules.add(route.request().url());
    if(/^\/(?:js\/vendor\/|assets\/brand\/|css\/main\.css)/.test(pathname)||
       /^\/collection\/.+\.(?:jpg|webp|png|glb|bin|json)$/.test(pathname)){
      const response=await p.request.get(resources+pathname.replace(/^\/collection\//,'/'));
      return route.fulfill({response});
    }
    return route.continue();
  });
  const ready='#wardrobe[data-state="ready"] .wr-model canvas';
  async function choose(link,slot,key,gameIndex,value){
    await p.goto(base+'/collection/#/try/'+link);
    await p.waitForSelector(ready);
    assert.equal(await p.inputValue('[data-slot="'+slot+'"]'),key);
    if(link.startsWith('268209')){
      assert.equal(await p.locator('[data-slot="副手"] option[value="1304342"]').count(),0);
    }
    await p.click('[data-pane="3"]');
    await p.click('[data-share="game"]');
    assert.equal((await p.inputValue('.wr-output textarea')).split(',')[gameIndex],value);
    await p.click('[data-share="link"]');
    await p.waitForFunction(()=>document.querySelector('.wr-output textarea').value.includes('?look=WB1.'));
    assert((await p.inputValue('.wr-output textarea')).startsWith(base+'/collection/'));
    await p.click('[data-exit]');
    console.log('OK',link,key,value);
  }
  if(!legacy)await choose('268209/304342','主手','1304342',12,'304342');
  await choose('281235/311819','腿部','1311819',10,'311819');
  assert.equal(await p.locator('.tile').count(),legacy?6:20);
  await choose('248830','主手','248830',12,'295702');
  assert.equal([...modules].filter(s=>s.includes('game.js')).length,1);
  assert.equal(modules.size,3);
  assert.equal(await p.evaluate(()=>events.filter(k=>k==='collection_try').length),legacy?2:3);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log('OK',legacy?'legacy':'two seasons','public routing, picker, export, share and trial events');
}
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    await verify(browser,Number(process.argv[2]||55812),false);
    if(process.argv[3])await verify(browser,Number(process.argv[3]),true);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
