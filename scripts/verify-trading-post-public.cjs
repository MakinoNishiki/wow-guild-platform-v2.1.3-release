// BUG-150. No authentication or tracking. GET public files only.
// node scripts/verify-trading-post-public.cjs [--media-only] [--port 55751]
// node scripts/verify-trading-post-public.cjs --offline
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');
const {values} = parseArgs({ options:{
  port:{type:'string'}, 'media-only':{type:'boolean'}, offline:{type:'boolean'}
}});
if (values.port !== undefined) assert(/^\d{1,5}$/.test(values.port) && +values.port>0 && +values.port<=65535);
const base = (values.port ? 'http://127.0.0.1:'+values.port : 'https://wow.ddctl.com')+'/trading-post/';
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
  const headers = {'Cache-Control':'no-cache'};
  if (range) headers.Range='bytes=0-15';
  const res=await fetch(base+name,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(res.status!==(range?206:200)) {
    await res.body?.cancel();
    throw Error(name+' HTTP '+res.status);
  }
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
  assert.equal(sha(bytes),'922cd932c8abdcd0bbcf1c143063dd575103cf5ac61e88ccfcdf09a67b4d7369','外观清单与核准版本不同');
  assert(index.tryOn.includes(249745)&&index.ids.includes(249737)&&index.clips.includes(248733));
  const samples={
    'models/249737.glb':'d497f3e8d75270e6dee53f51dda73a44f9c058941aa6779646f74883c51578cb',
    'models/248733-lit.jpg':'a453edc8976767a037303eaccfe44648457fd3625f52a6e41695ca26aba3a004',
    'wardrobe/index.json':'597ff9dc037dbcab50bdb3e6b4fdf8966eab34fad9e1b6a62064391d1091d656',
    'wardrobe/assets/1-0.glb':'01129c6041084707eaad42166d7a318ddb549c63193cf98c71901a2eaf176fe7',
    'wardrobe/effects/index.json':'4704ca4f66242d9e2edf022e2d847a782cd86e52d77094415160dec4b7573b4a'
  };
  await Promise.all(Object.entries(samples).map(async ([path,digest])=>assert.equal(sha(await read(path)),digest,path)));
  const clip=await read('models/248733.mp4',true);
  assert(clip.length===16 && clip.toString('ascii',4,8)==='ftyp','动态卡片分段不可播放');
  console.log('外观清单、部件、试衣间、封面和视频分段通过',counts);
}
async function check(){
  if(!values['media-only']) validateCatalog();
  if(values.offline) return;
  console.log('GET',base);
  const tests=[media()];
  if(!values['media-only']) {
    for (const [key,digest] of expected) tests.push((async()=>{
      const bytes=await read('data/'+key+'.json');
      assert.equal(sha(JSON.stringify(JSON.parse(bytes))),digest,key+' 与核准月单不一致');
    })());
    tests.push((async()=>{
      const js=(await read('shop.js')).toString('utf8');
      assert(js.includes('shopNotice') && js.includes('archive-'),'商栈脚本仍为旧版');
    })());
  }
  const issues=(await Promise.allSettled(tests)).filter(r=>r.status==='rejected');
  if(issues.length)throw Error(issues.map(r=>r.reason.message).join('\n'));
  console.log('商栈公开资源核验通过');
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
