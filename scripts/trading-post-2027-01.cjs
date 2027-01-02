// Offline reconciliation of a reviewed January snapshot. Never fetch arbitrary
// source URLs, weaken the scheduled CN check, or infer availability from a date.
'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {checkedFile}=require('../lib/trading-post/release.cjs');
const {directory,validated,saveMonth}=require('../lib/trading-post/monthly.cjs');
const history=require('../design-plans/req231-trading-post/data/archive-2026.json');

function reconcile(html,client) {
  const offer={
    auto:true,provisional:true,month:'2027-01',published:'2027-01-02',
    startsOn:'2027-01-02',availableFrom:'1 月 2 日初录',build:client.build,
    source:'https://www.todayinwow.com/trading-post/2027/january',
    note:'按海外当月清单与国服客户端核对了 28 件商品的物品编号和标价。国服实际供应和价格以游戏内为准。',
    rewards:[],items:[]
  };
  assert.deepEqual(client.rewards[offer.month],[286635]);
  const rows=[...html.matchAll(/data-wowhead="item=(\d+)"(.*?)<\/a>/gs)];
  assert.equal(rows.length,29,'条目数变化，需重新核对');
  for(const [,key,body] of rows){
    const id=Number(key);
    const matched=client.items.filter(i=>i.id===id);
    assert.equal(matched.length,1,'国服物品编号缺失或重复 '+id);
    const [{name,type,prices}]=matched;
    const costs=[...body.matchAll(/class="tp__cost">(\d+)/g)];
    if(id===286635){
      assert(!costs.length && body.includes("Free with the Traveler's Log"),'日志奖励与当前记录不符');
      offer.rewards.push({id,name,type});
      continue;
    }
    assert.equal(costs.length,1,'标价缺失或冲突 '+id);
    const price=Number(costs[0][1]);
    assert(prices.includes(price),'国服客户端标价不符 '+id);
    const item={id,name,type,price};
    if(history.some(m=>m.items.some(i=>i.id===id))) item.status='返场';
    if(id===288203)item.note='穿着示例搭配废土猎手的斗篷，背部另可选废土猎手的寻水仪。';
    offer.items.push(item);
  }
  return validated([offer])[0];
}
if(require.main===module){
  const {values}=require('node:util').parseArgs({options:{write:{type:'boolean'}}});
  const dir=directory(process.env.WB_TRADING_POST_PRIVATE_DIR);
  const read=name=>fs.readFileSync(checkedFile(dir,name),'utf8');
  const offer=reconcile(read('tiw.html'),JSON.parse(read('client.json')));
  const state=values.write ? saveMonth(process.env.WB_TRADING_POST_MONTHLY_DIR,offer,dir) : 'dry-run';
  console.log(state,offer.month,offer.items.length,'件商品',offer.rewards.length,'项奖励');
}
module.exports={reconcile};
