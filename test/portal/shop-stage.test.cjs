'use strict';
// REQ-231. Exercise the HTTP boundary with disposable input, never a live portal or database.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {once} = require('node:events');
const {createHash} = require('node:crypto');
const {createTradingPostRoutes} = require('../../lib/trading-post/routes.cjs');
const {createPortalRoutes} = require('../../lib/portal/routes.cjs');
const {saveStatus} = require('../../lib/trading-post/monthly-status.cjs');
const {saveMonth,editionUrl} = require('../../lib/trading-post/monthly.cjs');

const root = path.resolve(__dirname,'../..');
const current = '/trading-post/data/current.json', admin = '/api/portal/admin/shop';
const month='2027-01', next='2027-02', now='2027-01-01T01:16:00.000Z';
const reward={id:286635,name:'雷霆原始剑龙',type:'坐骑'};
const client={build:'12.1.7.71586',rewards:{[month]:[reward.id],[next]:[21]},
  items:[{...reward,prices:[525]},{id:21,name:'仅供次月核对',type:'宠物'}]};
const artFiles = new Map([
  ['icons/286635.webp','image/webp'],['models/286635.jpg','image/jpeg'],
  ['models/286635.webp','image/webp'],['models/286635.glb','model/gltf-binary']
]);
function temp(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-shop-stage-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function record(dir,issues=new Map()) {
  saveStatus({dir,client,target:[month,next],issues,now});
}
async function portal(t,dir,rewardRoot='') {
  // Make the same month reproducible on maintenance machines and CI, including the Beijing New Year.
  const RealDate=Date;
  global.Date=class extends RealDate {
    constructor(...args){super(...(args.length?args:[now]));}
    static now(){return RealDate.parse(now);}
  };
  t.after(()=>{global.Date=RealDate;});
  const store=createTradingPostRoutes({root,monthlyDir:dir,rewardRoot,resourceRoot:''});
  const actors={
    member:{id:'member',app_metadata:{role:'member'},user_metadata:{role:'superadmin'}},
    staff:{id:'staff',app_metadata:{role:'superadmin'}}
  };
  const manage=createPortalRoutes({monthlyDir:dir,auth:async token=>actors[token]});
  const server=http.createServer(async(req,res)=>{
    const pathname = new URL(req.url,'http://localhost').pathname;
    if (!store(req,res,pathname) && !await manage(req,res,{},pathname)) res.writeHead(404).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  return (route,{actor,method='GET',headers={}}={})=>fetch('http://127.0.0.1:'+server.address().port+route,{
    method,redirect:'error',headers:actor?{...headers,Authorization:'Bearer '+actor}:headers
  });
}

test('商栈预告只公开当月奖励，未核报价、次月记录和后台错误仅按权限读取',async t=>{
  const dir=temp(t);
  record(dir,new Map([[next,['directory']]]));
  fs.writeFileSync(path.join(dir,'client.json'),JSON.stringify(client));
  fs.writeFileSync(path.join(dir,'previous.json'),'private');
  const get=await portal(t,dir);
  const r=await get(current+'?month=2027-02');
  assert.equal(r.status,200);
  assert.equal(r.headers.get('cache-control'),'no-cache');
  assert.match(r.headers.get('content-type'),/^application\/json/);
  assert.deepEqual(await r.json(),{month,stage:'preview',rewards:[reward],checkedAt:now,
    startsOn:'2027-01-02',estimated:true,build:client.build,previous:'2026-12',art:[]});
  const head=await get(current,{method:'HEAD'});
  assert.equal(head.status,200);
  assert.equal(head.headers.get('content-length'),r.headers.get('content-length'));
  assert.equal(await head.text(),'');
  assert.equal((await get(current,{method:'POST'})).status,405);
  for(const file of ['status.json','client.json','previous.json','2027-01.json','2027-02.json']){
    assert.equal((await get('/trading-post/data/'+file)).status,404,file);
  }
  assert.deepEqual(await (await get('/trading-post/data/monthly.json')).json(),[]);
  const staff=await (await get(admin,{actor:'staff'})).json();
  assert.deepEqual(staff.alerts.map(x=>[x.month,x.code]),[[next,'directory']]);
  assert.equal(staff.health,'error');
  assert.equal(staff.nextCheckAt,'2027-01-01T09:15:00.000Z');
  assert.doesNotMatch(JSON.stringify(staff),/仅供次月核对|prices|525|private/);
});

test('后台月更状态只允许网站超管读取，拒绝旧会话、普通成员、伪称超管和写入',async t=>{
  const dir=temp(t);
  record(dir);
  const before=fs.readFileSync(path.join(dir,'status.json'));
  const get=await portal(t,dir);
  for(const [actor,status] of [[undefined,401],['expired',401],['member',403],['staff',200]]){
    for(const method of ['GET','HEAD']){
      const r=await get(admin,{actor,method});
      assert.equal(r.status,status);
      assert.equal(r.headers.get('cache-control'),'no-store');
      if(method==='HEAD')assert.equal(await r.text(),'');
      else if(status!==200)assert.deepEqual(Object.keys(await r.json()),['message']);
      else assert.equal((await r.json()).health,'ok');
    }
  }
  for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal((await get(admin,{actor:'staff',method})).status,405);
  assert.deepEqual(fs.readFileSync(path.join(dir,'status.json')),before);
});

test('缺记录和坏记录均能回退，正式月单优先，后台和公开状态互不污染',async t=>{
  const dir=temp(t), get=await portal(t,dir);
  const stage=async()=> (await get(current)).json();
  const health=async()=> (await get(admin,{actor:'staff'})).json();
  assert.equal((await stage()).stage,'waiting');
  assert.deepEqual((await health()).alerts.map(a=>a.code),['missing']);
  const edition={auto:true,month,build:client.build,source:editionUrl(month),published:'2027-01-01',
    provisional:true,availableFrom:'预计 1 月 2 日更新',startsOn:'2027-01-02',rewards:[reward],
    items:[{id:25,type:'玩具',name:'核对样本',price:75,status:'待核'}]};
  saveMonth(dir,edition);
  assert.equal((await stage()).stage,'provisional');
  const confirmed={...edition,source:'https://wow.blizzard.cn/news/12345678/index.html',
    provisional:false,availableFrom:'1 月 3 日上架',startsOn:'2027-01-03'};
  saveMonth(dir,confirmed);
  fs.writeFileSync(path.join(dir,'status.json'),'{"private":"DO_NOT_PUBLISH"}');
  const status=await stage();
  assert.equal(status.stage,'official');
  assert.equal(status.startsOn,confirmed.startsOn);
  assert.equal(status.estimated,false);
  assert.deepEqual(status.rewards,[reward]);
  assert.equal(status.checkedAt,null);
  assert.deepEqual((await health()).alerts.map(a=>a.code),['invalid']);
  assert.deepEqual(await (await get('/trading-post/data/2027-01.json')).json(),confirmed);
  record(dir);
  assert.equal((await health()).health,'ok');
  assert.equal((await stage()).stage,'official');
  fs.writeFileSync(path.join(dir,'monthly.json'),'{"private":"DO_NOT_PUBLISH"}');
  const invalid=await get(current);
  assert.equal(invalid.status,503);
  assert.equal(await invalid.text(),'');
  assert.deepEqual((await health()).alerts.map(a=>a.code),['storage']);
  assert.doesNotMatch(JSON.stringify(await health()),/DO_NOT_PUBLISH/);
});

test('未通过摘要核验的同名同尺寸美术包整体不挂载，奖励文字与往期可读',async t=>{
  const dir=temp(t), pack=path.join(dir,'reward-art');
  record(dir);
  for(const [file,size] of [['icons/286635.webp',4540],['models/286635.jpg',150176],
    ['models/286635.webp',172124],['models/286635.glb',1554112]]){
    fs.mkdirSync(path.dirname(path.join(pack,file)),{recursive:true});
    fs.writeFileSync(path.join(pack,file),Buffer.alloc(size));
  }
  const get=await portal(t,dir);
  const status=await (await get(current)).json();
  assert.deepEqual(status.art,[]);
  assert.deepEqual(status.rewards,[reward]);
  for(const file of artFiles.keys())assert.equal((await get('/trading-post/reward-art/'+file)).status,404,file);
  assert.equal((await get('/trading-post/data/2026-12.json')).status,200);
});

// Optional integration with the external reviewed package. Never import artwork into the checkout.
if (process.env.WB_TEST_SHOP_ART) test('已核奖励增补包支持条件请求和模型分段，目录其他文件不可见',async t=>{
  const dir=temp(t);
  record(dir);
  const pack=process.env.WB_TEST_SHOP_ART;
  const get=await portal(t,dir,pack);
  assert.deepEqual((await (await get(current)).json()).art,[reward.id]);
  for (const [file,type] of artFiles) {
    const url='/trading-post/reward-art/'+file, expected=fs.readFileSync(path.join(pack,file));
    const etag='"'+createHash('sha256').update(expected).digest('hex')+'"';
    const r=await get(url);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('content-type'),type);
    assert.equal(r.headers.get('etag'),etag);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),expected);
    assert.equal((await get(url,{headers:{'If-None-Match':etag}})).status,304);
  }
  const range=await get('/trading-post/reward-art/models/286635.glb',{headers:{Range:'bytes=0-3'}});
  assert.equal(range.status,206);
  assert.match(range.headers.get('content-range'),/^bytes 0-3\/\d+$/);
  assert.equal(await range.text(),'glTF');
  for(const file of ['source.json','models/286635.json','icons/286635.jpg','models/286635.glb','reward-art/source.json','reward-art/icons/286635.jpg']){
    assert.equal((await get('/trading-post/'+file)).status,404);
  }
});
