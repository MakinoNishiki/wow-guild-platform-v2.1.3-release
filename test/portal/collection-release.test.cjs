'use strict';
// Exercise the real release check without writing to the pack, visiting a live
// site or sending analytics. Set WB_COLLECTION_PACK to an immutable release dir.
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const root=path.resolve(__dirname,'../..');
const pack=process.env.WB_COLLECTION_PACK;
const workflow=fs.readFileSync(path.join(root,'.github/workflows/deploy.yml'),'utf8').replaceAll('\r\n','\n');

test('图鉴资源核对必须在应用部署前，页面与浏览器回读必须在部署后',()=>{
  const host=fs.readFileSync(path.join(root,'scripts/release/handover.py'),'utf8');
  const before=workflow.indexOf('WB_AUDIT_V2 %s');
  assert.match(host,/if full:\s+verify_one\('collection',True\)/);
  assert.match(host,/host\.media\(True\)[\s\S]+cutover\(host,resume\)[\s\S]+host\.media\(False\)/);
  assert.match(workflow,/media\.cjs "\$proof" AUDITED[\s\S]+WB_DEPLOY_V2[\s\S]+media-after" DEPLOYED/);
  for(const family of ['collection','trading-post','loot'])
    assert(workflow.includes('public-fetch.cjs scripts/verify-'+family+'-public.cjs --entry-only'));
  const deploy=workflow.indexOf('      - name: Deploy\n');
  const after=workflow.indexOf('scripts/verify-collection-public.cjs --entry-only --all-effects --split');
  const browser=workflow.indexOf('WB_RELEASE_PACED=1 node scripts/verify-collection-journey.cjs https://wow.ddctl.com/');
  assert(before>=0&&before<deploy&&deploy<after&&after<browser);
  assert(workflow.slice(after,browser).includes('needs: deploy-cn'));
});

test('图鉴发布拒绝样板清单、缺失的按需幻象和可解析的错误特效', {
  skip:!pack&&'设置 WB_COLLECTION_PACK 运行本机资源故障回归'
},async t=>{
  // Delta releases retain the unchanged files in their original pack.
  const map=process.env.WB_COLLECTION_LOCAL_FILES;
  const files=map&&JSON.parse(fs.readFileSync(map));
  const resolve=file=>files?files[file]:path.join(pack,'public',file);
  const serve=files?null:require('../../scripts/preview-collection-public.cjs')(pack);
  if(files){
    const inventory=JSON.parse(fs.readFileSync(path.join(pack,'release-inventory.json')));
    assert.equal(Object.keys(files).length,inventory.files.length);
    for(const {url} of inventory.files)assert(Object.hasOwn(files,url),url);
  }
  // This test exercises both the current pack and the archived rollback pack.
  // The production checker never picks a profile based on the remote catalog.
  const rollback=JSON.parse(fs.readFileSync(resolve('catalog.json'))).items.length===489;
  const profile=rollback?'--legacy-split':'--split';
  let fault='', requests=0, stable=0;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const file=url.pathname.slice('/collection/'.length);
    if(fault&&!rollback&&url.searchParams.get('v')!=='20261227.5')return res.writeHead(400).end();
    if(fault==='transient'){
      if(file==='illusions/fx-80.json'&&++requests===1)return res.writeHead(503).end();
      if(file==='catalog.json')stable++;
    }
    if(fault==='sample'&&file==='catalog.json')return res.end('{"items":[{},{},{},{},{},{}]}');
    if(fault==='no-idle'&&file==='wardrobe/quick/idle.bin')return res.writeHead(404).end();
    if(fault==='no-hero'&&file==='illusions/fx-2.json')return res.writeHead(404).end();
    if(fault==='empty-light'&&file==='wardrobe/effects/index.json')return res.end('{"refs":{"raid":{}}}');
    if(fault==='no-shoulder-particles'&&file==='wardrobe/assets/effects/8946820-1059639.json')return res.writeHead(404).end();
    if(fault==='no-skin'&&file==='wardrobe/assets/effects/4479149-915188426.json')return res.writeHead(404).end();
    if(fault==='no-belt'&&file.startsWith('wardrobe/assets/a-d276b29f3896f'))return res.writeHead(404).end();
    if(fault==='no-eyes'&&file==='wardrobe/assets/effects/4507980-1182641.json')return res.writeHead(404).end();
    if(fault==='no-icon'&&file==='icons/4510280.png')return res.writeHead(404).end();
    if(fault==='wrong-motion'&&file==='models/1311588-motion.webp')return res.end('RIFF....WEBP');
    if(fault==='wrong-drape'&&file==='models/1311707.glb')return res.end('glTF');
    if(file==='illusions/fx-80.json'){
      if(fault==='missing')return res.writeHead(404).end();
      if(fault==='changed'){
        const fx=JSON.parse(fs.readFileSync(resolve(file)));
        const key=Object.keys(fx.textures)[0];
        fx.textures[key]='incorrect';
        return res.end(JSON.stringify(fx));
      }
    }
    if(serve)return serve(req,res,url.pathname);
    if(!Object.hasOwn(files,file))return res.writeHead(404).end();
    fs.createReadStream(resolve(file)).on('error',()=>res.destroy()).pipe(res);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const run=(mode=profile)=>exec(process.execPath,[path.join(root,'scripts/verify-collection-public.cjs'),
    '--origin','http://127.0.0.1:'+server.address().port,'--media-only','--all-effects',mode],
    {windowsHide:true,timeout:90000});
  await assert.rejects(run(rollback?'--split':'--legacy-split'),
    error=>error.code===1&&/release mismatch/.test(error.stderr),'wrong release accepted');
  fault='transient';
  const result=await run();
  assert.match(result.stdout,/83 款幻象的首包与 82 个分片全部通过/);
  if(!rollback)assert.match(result.stdout,/9 季，2393 件、5776 色、52 体型/);
  assert.equal(requests,2);
  assert.equal(stable,1);
  assert.match(result.stderr,/fx-80.json 传输异常 .*503/);
  for(const [name,reason] of [['sample',/catalog.json release mismatch/],
    ['missing',/fx-80.json 404/],['changed',/unexpected illusion effect data/],
    ['no-idle',/idle.bin 404/],['no-hero',/fx-2.json 404/],['empty-light',/effects\/index.json release mismatch/],
    ...(rollback?[]:[['no-shoulder-particles',/8946820-1059639.json 404/],['no-skin',/4479149-915188426.json 404/],
      ['no-belt',/a-d276b29f3896f.*glb 404/],['no-eyes',/4507980-1182641.json 404/],['no-icon',/4510280.png 404/],
      ['wrong-motion',/1311588-motion.webp release mismatch/],['wrong-drape',/1311707.glb release mismatch/]])]){
    fault=name;
    await assert.rejects(run(),error=>error.code===1&&reason.test(error.stderr),name);
  }
});
