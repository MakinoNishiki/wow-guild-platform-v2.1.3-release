'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {validated,readMonthly}=require('../../lib/trading-post/monthly.cjs');
const {reconcile}=require('../../scripts/trading-post-2027-01.cjs');
const pins=require('../../lib/trading-post/january-2027-art.json');

test('一月新增商品的图标、预览图和模型按编号单独锁定',()=>{
  assert.equal(new Set(pins.map(i=>i.id)).size,22);
  for(const {id,files} of pins){
    assert.deepEqual(files.map(f=>f[0]),['icons/'+id+'.webp','models/'+id+'.jpg','models/'+id+'.glb']);
    for(const [,bytes,sum] of files){
      assert(Number.isSafeInteger(bytes)&&bytes>0);
      assert.match(sum,/^[a-f0-9]{64}$/);
    }
  }
});

test('空目录或无日志奖励不能初始化一月月单',()=>{
  const client={rewards:{'2027-01':[286635]}};
  assert.throws(()=>reconcile('',client),/条目数变化/);
  assert.throws(()=>reconcile('',{rewards:{}}));
});

// Use the offline, reviewed snapshot only. No HTTP requests or writes.
if(process.env.WB_TEST_SHOP_JANUARY) test('一月实包可重复核对，拒绝换月、改价、错报奖励、漏件、来源替换及冒充正式月单',()=>{
  const root=process.env.WB_TEST_SHOP_JANUARY;
  const read=key=>fs.readFileSync(path.join(root,key),'utf8');
  const html=read('tiw.html'),client=JSON.parse(read('client.json'));
  const entry=reconcile(html,client);
  assert.equal(entry.availableFrom,'1 月 2 日初录');
  assert.deepEqual(readMonthly(path.join(root,'public')),[entry]);
  assert.equal(entry.items.reduce((s,i)=>s+i.price,0),5805);
  assert.equal(entry.items.filter(i=>i.status==='返场').length,6);
  assert.equal(entry.rewards.length,1);
  assert.deepEqual(new Set(entry.items.filter(i=>!i.status).map(i=>i.id)),new Set(pins.map(i=>i.id)));
  for(const change of [
    {month:'2027-02',startsOn:'2027-02-02'}, {source:entry.source+'?x'}, {provisional:false},
    {items:entry.items.slice(1)}, {rewards:[{...entry.rewards[0],id:1}]},
    {items:entry.items.map((i,n)=>n?i:{...i,price:i.price+1})}
  ]) assert.throws(()=>validated([{...entry,...change}]));
  client.items.find(i=>i.id===288203).prices=[];
  assert.throws(()=>reconcile(html,client),/标价不符/);
});
