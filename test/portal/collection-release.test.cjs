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
  const before=workflow.indexOf('node scripts/verify-collection-public.cjs --media-only --all-effects --split');
  const deploy=workflow.indexOf('      - name: Deploy\n');
  const after=workflow.indexOf('node scripts/verify-collection-public.cjs --all-effects --split');
  const browser=workflow.indexOf('node scripts/verify-collection-journey.cjs https://wow.ddctl.com/');
  assert(before>=0&&before<deploy&&deploy<after&&after<browser);
  assert(workflow.slice(after,browser).includes('needs: deploy-cn'));
});

test('图鉴发布拒绝样板清单、缺失的按需幻象和可解析的错误特效', {
  skip:!pack&&'设置 WB_COLLECTION_PACK 运行本机资源故障回归'
},async t=>{
  const serve=require('../../scripts/preview-collection-public.cjs')(pack);
  let fault='', requests=0, stable=0;
  const server=http.createServer((req,res)=>{
    const file=req.url.slice('/collection/'.length);
    if(fault==='transient'){
      if(file==='illusions/fx-80.json'&&++requests===1)return res.writeHead(503).end();
      if(file==='catalog.json')stable++;
    }
    if(fault==='sample'&&file==='catalog.json')return res.end('{"items":[{},{},{},{},{},{}]}');
    if(fault==='no-idle'&&file==='wardrobe/quick/idle.bin')return res.writeHead(404).end();
    if(fault==='no-hero'&&file==='illusions/fx-2.json')return res.writeHead(404).end();
    if(fault==='empty-light'&&file==='wardrobe/effects/index.json')return res.end('{"refs":{"raid":{}}}');
    if(file==='illusions/fx-80.json'){
      if(fault==='missing')return res.writeHead(404).end();
      if(fault==='changed'){
        const fx=JSON.parse(fs.readFileSync(path.join(pack,'public',file)));
        const key=Object.keys(fx.textures)[0];
        fx.textures[key]='incorrect';
        return res.end(JSON.stringify(fx));
      }
    }
    serve(req,res,req.url);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const run=()=>exec(process.execPath,[path.join(root,'scripts/verify-collection-public.cjs'),
    '--origin','http://127.0.0.1:'+server.address().port,'--media-only','--all-effects','--split'],
    {windowsHide:true,timeout:90000});
  fault='transient';
  const result=await run();
  assert.equal(requests,2);
  assert.equal(stable,1);
  assert.match(result.stderr,/fx-80.json 传输异常 .*503/);
  for(const [name,reason] of [['sample',/catalog.json release mismatch/],
    ['missing',/fx-80.json 404/],['changed',/unexpected illusion effect data/],
    ['no-idle',/idle.bin 404/],['no-hero',/fx-2.json 404/],['empty-light',/effects\/index.json release mismatch/]]){
    fault=name;
    await assert.rejects(run(),error=>error.code===1&&reason.test(error.stderr),name);
  }
});
