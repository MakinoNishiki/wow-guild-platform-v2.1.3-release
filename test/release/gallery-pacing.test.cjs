'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {setTimeout:sleep}=require('node:timers/promises');
const {routeGallery,finishGallery}=require('../../scripts/verify-collection-journey.cjs');

async function setup(flag) {
  const context=new EventEmitter(), calls=[],cdp=[];
  context.route=async (_,handler)=>{context.handle=handler};
  context.newCDPSession=async ()=>({send:async (command,args)=>cdp.push([command,args])});
  const frame={},page=Object.assign(new EventEmitter(),{mainFrame:()=>frame});
  await routeGallery(context,page,'https://wow.ddctl.com',flag);
  function start(path,method='GET',navigation=false){
    const req={url:()=>new URL(path,'https://wow.ddctl.com').href,method:()=>method,
      resourceType:()=>path.endsWith('.jpg')?'image':'fetch',
      isNavigationRequest:()=>navigation,frame:()=>frame};
    const done=context.handle({
      request:()=>req,
      abort:()=>calls.push('aborted'),
      fulfill:r=>calls.push(r.status),
      continue:()=>calls.push(path)
    });
    return {req,done};
  }
  return {context,calls,cdp,start,commit:()=>page.emit('framenavigated',frame)};
}
test('unpaced local runs keep same-origin read-only routes and suppress analytics',async()=>{
  const {calls,cdp,start}=await setup('0');
  for (const [url,verb] of [['/api/track','POST'],['/save','POST'],['https://other.example'],['/a'],['/b'],['/c']])
    await start(url,verb).done;
  assert.deepEqual(calls,[204,'aborted','aborted','/a','/b','/c']);
  assert.deepEqual(cdp,[]);
});
test('paced gallery waits for the complete body, and frees failed, canceled and closed requests',async()=>{
  const {context,calls,cdp,start}=await setup('1');
  assert.equal(cdp[1][0],'Network.emulateNetworkConditions');
  assert.equal(cdp[1][1].downloadThroughput,128*1024);
  const a=start('/a'), b=start('/b'), c=start('/c'), d=start('/d'), e=start('/e');
  await a.done;
  assert.deepEqual(calls,['/a']);
  await b.done;
  context.emit('response',{request:()=>a.req});
  await sleep(90);
  assert.deepEqual(calls,['/a','/b']);
  context.emit('requestfailed',c.req);
  context.emit('requestfinished',a.req);
  await Promise.all([c.done,d.done]);
  assert.deepEqual(calls,['/a','/b','/d']);
  context.emit('requestfailed',b.req);
  await e.done;
  assert.deepEqual(calls,['/a','/b','/d','/e']);
  const f=start('/f');
  context.emit('close');
  await f.done;
  assert.equal(calls.includes('/f'),false);
});
test('season thumbnails cannot bury model data or starve under a burst of fetches',async()=>{
  const {context,calls,start}=await setup('1');
  const reqs=new Map();
  const enqueue=p=>reqs.set(p,start(p));
  const files=['/held','/first','/old-1.jpg','/old-2.jpg','/index','/part','/engine','/body','/next'];
  files.forEach(enqueue);
  await Promise.all([reqs.get('/held').done,reqs.get('/first').done]);
  assert.deepEqual(calls,['/held','/first']);
  let prior='/first';
  for (const name of ['/index','/part','/engine','/body','/old-1.jpg','/next','/old-2.jpg']) {
    const dispatched=calls.length;
    const pending=files.filter(f=>!calls.includes(f)).map(f=>reqs.get(f).done);
    context.emit('requestfinished',reqs.get(prior).req);
    await Promise.race(pending);
    assert.equal(calls[dispatched],name);
    prior=name;
  }
  assert.equal(calls.length,files.length);
  context.emit('close');
});
test('a failed CDP setup fails the release check',async()=>{
  const c={newCDPSession:async()=>{throw Error('CDP unavailable')}};
  await assert.rejects(routeGallery(c,{},'https://wow.ddctl.com','1'),/CDP unavailable/);
});
test('leaving home cannot strand the next page behind retired background requests',async()=>{
  const {calls,start,commit}=await setup('1');
  const a=start('/a'),b=start('/b'),old=start('/old');
  await Promise.all([a.done,b.done]);
  // No requestfinished/requestfailed for the abandoned home document.
  commit(); // filters and hash updates must not discard queued assets
  assert.deepEqual(calls,['/a','/b']);
  await start('/library/collection/','GET',true).done;
  const late=start('/late');
  commit();
  await Promise.all([old.done,late.done,start('/collection/catalog.json').done]);
  assert.deepEqual(calls,['/a','/b','/library/collection/','aborted','aborted','/collection/catalog.json']);
});

test('only paced runs retire the final document and cleanup cannot mask a failed check',async()=>{
  const calls=[];
  const page={goto:async url=>{calls.push(url);throw Error('navigation failed')}};
  const browser={close:async()=>{calls.push('close');throw Error('close failed')}};
  await assert.rejects(finishGallery(browser,page,'0',false),/close failed/);
  await assert.rejects(finishGallery(browser,page,'1',false),/navigation failed/);
  const original=Error('gallery failed');
  await assert.rejects(async()=>{
    try {throw original}
    finally {await finishGallery(browser,page,'1',true)}
  },error=>error===original);
  assert.deepEqual(calls,['close','about:blank','close','about:blank','close']);
});

// Run after installing Playwright for the browser job. The ordinary unit test
// phase has no browser dependency. This opt-in check never uses the live site.
if(process.env.WB_RELEASE_CHROME_TEST==='1'){
  test('Chrome retires paused requests before CDP detaches without sending a final burst',async t=>{
    const http=require('node:http');
    const paths=[];
    const server=http.createServer((req,res)=>{
      if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<link rel="icon" href="data:,">');
      paths.push(req.url);
      res.writeHead(200,{'Content-Length':65536});
      res.flushHeaders(); // Hold both slots until the document is retired.
    });
    await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.close();server.closeAllConnections()});
    const browser=await require('playwright-core').chromium.launch({channel:'chrome'});
    let page;
    try {
      const context=await browser.newContext({serviceWorkers:'block'});
      page=await context.newPage();
      const origin='http://127.0.0.1:'+server.address().port;
      await routeGallery(context,page,origin,'1');
      await page.goto(origin);
      await page.evaluate(()=>{
        for(let i=0;i<30;i++)fetch('/chunk/'+i).then(r=>r.arrayBuffer()).catch(()=>{});
      });
      const deadline=performance.now()+5000;
      while(paths.length<2 && performance.now()<deadline)await sleep(20);
      assert.equal(paths.length,2);
    } finally {
      await finishGallery(browser,page,'1',false);
    }
    await sleep(200);
    assert.equal(paths.length,2,'unexpected requests during shutdown: '+paths.join(', '));
  });

  test('Chrome limits simultaneous transfers and the aggregate receive rate on loopback',async t=>{
    const http=require('node:http');
    let active=0,peak=0;
    const arrivals=[];
    const server=http.createServer((req,res)=>{
      if(!req.url.startsWith('/chunk/'))return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Local</title>');
      arrivals.push(performance.now());
      active++;
      peak=Math.max(peak,active);
      res.on('close',()=>{active--});
      res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':65536});
      res.flushHeaders();
      setTimeout(()=>res.end(Buffer.alloc(65536,1)),240);
    });
    await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    const browser=await require('playwright-core').chromium.launch({channel:'chrome'});
    try {
      const context=await browser.newContext({serviceWorkers:'block'});
      const page=await context.newPage();
      const origin='http://127.0.0.1:'+server.address().port;
      await routeGallery(context,page,origin,'1');
      await page.goto(origin);
      const start=performance.now();
      const counts=await page.evaluate(()=>Promise.all(Array.from({length:6},async(_,i)=>{
        const response=await fetch('/chunk/'+i,{signal:AbortSignal.timeout(20000)});
        return (await response.arrayBuffer()).byteLength;
      })));
      const seconds=(performance.now()-start)/1000;
      t.diagnostic('Received 384 KiB in '+seconds.toFixed(2)+'s, peak '+peak);
      assert.deepEqual(counts,Array(6).fill(65536));
      assert.equal(arrivals.length,6);
      assert(peak<=2,'admission limit exceeded');
      assert(seconds>=2.5,'aggregate pacing did not take effect');
    } finally {
      await browser.close();
    }
  });
}
