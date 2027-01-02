// BUG-150. No authentication or tracking. GET public files only.
// node scripts/verify-trading-post-public.cjs [--media-only] [--port 55751]
// node scripts/verify-trading-post-public.cjs --offline
// node scripts/verify-trading-post-public.cjs --expanded --port 55756
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');
const {values} = parseArgs({ options:{
  port:{type:'string'}, 'entry-only':{type:'boolean'}, 'media-only':{type:'boolean'}, offline:{type:'boolean'}, expanded:{type:'boolean'}
}});
if (values.port !== undefined) assert(/^\d{1,5}$/.test(values.port) && +values.port>0 && +values.port<=65535);
const origin = values.port ? 'http://127.0.0.1:'+values.port : 'https://wow.ddctl.com';
const base = origin+'/trading-post/';
const keys = ['2026-12','2026-09','2026-02','2025-12','archive-2024','archive-2025','archive-2026'];
const sha = data => createHash('sha256').update(data).digest('hex');
const expected = new Map();
function validateCatalog() {
  const lists=require('node:fs').readdirSync(__dirname+'/../design-plans/req231-trading-post/data')
    .filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5));
  assert.deepEqual(lists.sort(),[...keys].sort(),'有月单未登记，请同步公开路由、月份入口和发布检查');
  const months = new Set();
  let offers=0, rewards=0;
  for (const key of keys) {
    const data = require('../design-plans/req231-trading-post/data/'+key+'.json');
    expected.set(key,sha(JSON.stringify(data)));
    for (const d of [data].flat()) {
      assert(!months.has(d.month) && (key===d.month || key==='archive-'+d.month.slice(0,4)), d.month);
      months.add(d.month);
      assert(d.items.length && d.rewards.length && d.source.startsWith('https://'),d.month);
      offers+=d.items.length;
      rewards+=d.rewards.length;
      const seen=new Set();
      for(const i of [...d.items,...d.rewards]) {
        const id=i.id||[i.shop||'常规',i.type,i.name].join('-');
        assert(i.type && i.name && !seen.has(id),d.month+' duplicate or invalid '+id);
        seen.add(id);
        if (key.startsWith('archive-')) assert(Number.isSafeInteger(i.id) && i.id>0, d.month+' '+i.name);
        if (i.image) assert(['https://i.17173cdn.com','https://wow.res.netease.com','https://nie.res.netease.com','https://bnetcmsus-a.akamaihd.net'].includes(new URL(i.image).origin),i.image);
      }
      assert(d.items.every(i=>Number.isInteger(i.price)&&i.price>0) && d.rewards.every(i=>i.price==null),d.month);
    }
  }
  for(let n=0;n<29;n++) {
    const m=new Date(Date.UTC(2024,7+n,1)).toISOString().slice(0,7);
    assert(months.has(m),'缺少 '+m);
  }
  assert.deepEqual([months.size,offers,rewards],[29,1713,31]);
  console.log('月单基线通过，29 期、1713 条商品、31 项奖励');
}

async function read(name, range=false) {
  try {
    return await download(name,range);
  } catch(error) {
    throw Error(name+' · '+error.message,{cause:error});
  }
}
async function download(name,range) {
  const headers = {'Cache-Control':'no-cache'};
  if (range) headers.Range='bytes=0-15';
  const large = !range && (name==='wardrobe/index.json' || name.endsWith('.glb'));
  const res=await fetch(base+name,{headers,redirect:'error',signal:AbortSignal.timeout(large?45000:15000)});
  if(res.status!==(range?206:200)) {
    await res.body?.cancel();
    throw Error('HTTP '+res.status);
  }
  // A local preview has no edge proxy. The public 9.7 MB index must be compressed.
  if (values.expanded && !values.port && name==='wardrobe/index.json') {
    assert.match(res.headers.get('content-encoding')||'',/^(gzip|br|zstd|deflate)$/i,'试衣间索引未压缩');
  }
  if(name.startsWith('calendar/'))assert.match(res.headers.get('content-type')||'',/^image\/webp\b/,name);
  if(name.startsWith('data/'))assert.match(res.headers.get('content-type')||'',/^application\/json\b/,name);
  if(range) {
    assert.match(res.headers.get('content-range')||'',/^bytes 0-15\/307648$/);
    assert.match(res.headers.get('content-type')||'',/^video\/mp4/);
  }
  return Buffer.from(await res.arrayBuffer());
}
async function media() {
  const bytes=await read('models.json');
  const index=JSON.parse(bytes);
  const counts=['ids','posters','icons','tryOn','clips','pastIcons','archive'].map(k=>index[k]?.length);
  assert(counts.every(n=>n>0),'外观清单缺失或为空 '+JSON.stringify(counts));
  // Pin the approved release, including the exact association of appearance and item IDs.
  assert.equal(sha(bytes),values.expanded?'6512d5ad680ac62a5f261aca036e1d1c026f2f239d899f82de6c57b1a7e28e4c':
    '922cd932c8abdcd0bbcf1c143063dd575103cf5ac61e88ccfcdf09a67b4d7369','外观清单与核准版本不同');
  if(values.expanded) {
    counts.push(...['matches','toys','restricted','clientRows'].map(k=>index[k]?.length));
    assert.deepEqual(counts,[1172,1176,954,1029,438,622,1170,36,10,76,24]);
    assert(index.restricted.every(id=>index.tryOn.includes(id)),'部分体型商品缺少试穿入口');
    for(const id of [190095,241644,221832])assert(index.restricted.includes(id),'缺少部分体型标记 '+id);
  }
  assert(index.tryOn.includes(249745)&&index.ids.includes(249737)&&index.clips.includes(248733));
  const samples={
    'models/249737.glb':'d497f3e8d75270e6dee53f51dda73a44f9c058941aa6779646f74883c51578cb',
    'models/248733-lit.jpg':'a453edc8976767a037303eaccfe44648457fd3625f52a6e41695ca26aba3a004',
    'wardrobe/index.json':'597ff9dc037dbcab50bdb3e6b4fdf8966eab34fad9e1b6a62064391d1091d656',
    'wardrobe/assets/1-0.glb':'01129c6041084707eaad42166d7a318ddb549c63193cf98c71901a2eaf176fe7',
    'wardrobe/effects/index.json':'4704ca4f66242d9e2edf022e2d847a782cd86e52d77094415160dec4b7573b4a'
  };
  if(values.expanded) Object.assign(samples,{
    'calendar/235485.webp':'6f1038343543dc23fd6cc932d4f45eb99318b9915484c2ecf2ed06477bdf40b0',
    'calendar/235482.webp':'55443a2846ac950bbdf7b120dc9e025bac89519a772fcbb0dc66dee8b0124ed5',
    'models/234602.jpg':'4a7088a5f6bfe79b8261c6e9dcb08af621112f7099c427f73ad2314251c46e89',
    'models/235401.mp4':'abc6d4c65928f0244054ac7bea83a4f22ffe1c5921b1c45825d5c7dadd00f2de',
    'models/235556.glb':'46983058a574a9252d566afa350f0dd8000e9519444697e0429c482fad502297',
    'wardrobe/assets/1-0.glb':'0874ef12556d77b1d08f7687a7c0b81de2eff712c5cfb0ee474b4c4af54ee36d',
    'wardrobe/assets/custom/10-1.glb':'3adb7d52fb6875e16d0e6b93d5af591446435b01c90617fbf8834d331b756743',
    'wardrobe/assets/custom/10-1.json':'15a51f9f95136f72013c60564dcd6e09eb61ff246ebd0d646134147b48a0c089',
    'wardrobe/effects/index.json':'3a742314e267122a5087d58c64f07803b0531e357b4cd43271a082d4c03078ac',
    'wardrobe/index.json':'5302bdb0b43586fa17b0d7f908f2fa9c4e9491b53d34323480b8d4036116ba5a'
  });
  // Limit concurrent cold-cache downloads. Verify every decoded byte as before.
  const files=Object.entries(samples);
  for(let i=0;i<files.length;i+=3) {
    await Promise.all(files.slice(i,i+3).map(async ([path,digest])=>assert.equal(sha(await read(path)),digest,path)));
  }
  const clip=await read('models/248733.mp4',true);
  assert(clip.length===16 && clip.toString('ascii',4,8)==='ftyp','动态卡片分段不可播放');
  console.log('外观清单、部件、试衣间、封面和视频分段通过',counts);
}
async function monthly() {
  const {validated}=require('../lib/trading-post/monthly.cjs');
  const editions=validated(JSON.parse(await read('data/monthly.json')));
  for(const d of editions) {
    assert(d.month>'2026-12','自动收录覆盖已核准月单 '+d.month);
    assert.deepEqual(JSON.parse(await read('data/'+d.month+'.json')),d,'月单索引与单月详情不一致 '+d.month);
  }
  // The verified reward can precede the shop list. Check the player projection and all pinned files.
  const current=JSON.parse(await read('data/current.json'));
  assert.deepEqual(Object.keys(current).sort(),['art','build','checkedAt','estimated','month','previous','rewards','stage','startsOn']);
  assert(Array.isArray(current.art)&&Array.isArray(current.rewards));
  for(const row of current.rewards)assert.deepEqual(Object.keys(row).sort(),['id','name','type']);
  const live=editions.find(d=>d.month===current.month);
  assert.equal(current.stage,live?(live.provisional?'provisional':'official'):current.rewards.length?'preview':'waiting');
  assert.equal(current.previous,editions.map(d=>d.month).filter(m=>m<current.month).sort().pop()||'2026-12');
  for(const {id,month,files} of require('../lib/trading-post/reward-art.cjs').rewards){
    if(month>current.month)continue;
    const list=month===current.month?current:editions.find(d=>d.month===month);
    assert(list?.rewards.some(r=>r.id===id),month+' 已核日志奖励未出现在公开页 '+id);
    assert(current.art.includes(id),month+' 奖励美术包未挂载 '+id);
    for(const [key,size,digest] of files){
      const bytes=await read('reward-art/'+key);
      assert(bytes.length===size&&sha(bytes)===digest,key+' 与核准文件不一致');
    }
    console.log(month,'日志奖励和独立资源通过',id,files.length);
  }
  const january=editions.find(d=>d.month==='2027-01');
  if(january && january.month<=current.month){
    const items=new Set(january.items.map(i=>i.id));
    for(const {id,files} of require('../lib/trading-post/january-2027-art.json')){
      assert(items.has(id),'一月已核商品未出现在公开月单 '+id);
      assert(current.art.includes(id),'一月商品美术包未挂载 '+id);
      for(const [key,size,digest] of files){
        const bytes=await read('reward-art/'+key);
        assert(bytes.length===size && sha(bytes)===digest,key+' 与核准文件不一致');
      }
    }
    console.log('一月商品独立资源通过');
  }
  console.log('动态商栈读取通过，本期',current.month,current.stage,'新增月单',editions.length,'期');
}
async function checkEntry(){
  const {page,redirect}=require('./verify-library-page.cjs')(origin);
  await redirect('/trading-post/?from=share','/library/trading-post/?from=share');
  const html=await page('trading-post',{
    '/trading-post/shop.css':/\.mast\b/,
    '/trading-post/shop.js':/\/library\/trading-post\//
  });
  assert.match(html,/data-library-current="trading-post"/);
  assert.match(html,/<a\b[^>]*\bhref="\/#\/home"[^>]*>首页<\/a>/);
}
async function check(){
  if(!values['media-only']) validateCatalog();
  if(values.offline) return;
  console.log('GET',base);
  assert(!(values['entry-only'] && values['media-only']));
  const tests=values['entry-only']?[]:[media()];
  if(!values['media-only']) {
    tests.push(checkEntry());
    if(values.expanded)tests.push(monthly());
    for (const [key,digest] of expected) tests.push((async()=>{
      const bytes=await read('data/'+key+'.json');
      assert.equal(sha(JSON.stringify(JSON.parse(bytes))),digest,key+' 与核准月单不一致');
    })());
    tests.push((async()=>{
      const js=(await read('shop.js')).toString('utf8');
      assert(js.includes('shopNotice') && js.includes('archive-'),'商栈脚本仍为旧版');
      if(values.expanded)assert(js.includes('clientRows') && js.includes('部分体型可试穿'),'商栈脚本不支持客户端名称或部分体型');
    })());
  }
  const issues=(await Promise.allSettled(tests)).filter(r=>r.status==='rejected');
  if(issues.length)throw Error(issues.map(r=>r.reason.message).join('\n'));
  console.log('商栈公开资源核验通过');
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
