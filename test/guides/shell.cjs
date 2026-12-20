'use strict';
// Only the unbound site request handler is used. Do not start market collectors or maintenance jobs.
const fs=require('node:fs');
if(process.env.GUIDE_TEST_ART)process.env.WB_GUIDE_ART_ROOT=process.env.GUIDE_TEST_ART;
else delete process.env.WB_GUIDE_ART_ROOT;
const {server}=require('../../server.js'),assert=require('node:assert/strict');
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{
  const base='http://127.0.0.1:'+server.address().port;
  const check=async(path,expect=200)=>{const r=await fetch(base+path);assert.equal(r.status,expect,path);return r.text()};
  const shell=await check('/guides/');
  const home=await check('/');
  assert.match(home,/id="wbHomeGuides"/);assert.match(home,/\/guides\/home.js/);assert.match(shell,/wbTerms\.js/);assert.ok(!shell.includes('__preview')&&!home.includes('__preview'));
  const scripts=[...shell.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m=>m[1]).filter(u=>!u.startsWith('/#'));
  for(const path of [...scripts,'/guides/home.js','/guides/home-guide.css','/guides/offline.js'])await check(path);
  await check('/api/guides/queue',401);await check('/api/guides/drafts',401);
  await check('/guides/preview-bar.js',404);await check('/test/guides/preview-bar.js',404);
  let n=0;
  if(process.env.WB_GUIDE_ART_ROOT){for(const f of fs.readdirSync(process.env.WB_GUIDE_ART_ROOT).filter(x=>/^\d{2,4}\.webp$/.test(x))){const r=await fetch(base+'/guides/art/'+f);assert.equal(r.status,200);assert.equal(r.headers.get('content-type').split(';')[0],'image/webp');await r.arrayBuffer();n++;}assert.equal(n,40);}
  console.log('PASS actual server homepage, terms,',scripts.length,'shell files, guest gates, private helpers and',n,'spec images.');
}finally{server.closeAllConnections();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
