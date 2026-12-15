'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {readMonthly,saveMonth,editionUrl} = require('../../lib/trading-post/monthly.cjs');
const {fromArticle,fromDirectory,discover,directoryRows,news} = require('../../lib/trading-post/monthly-source.cjs');
const {collect,windowMonths} = require('../../scripts/trading-post-monthly.cjs');

const month='2027-01',today='2026-12-29',source=news+'12345678/index.html';
const client={build:'12.1.7.71423',items:[
  {id:30,name:'青色帽子',type:'头部'},{id:31,name:'节庆假人',type:'玩具'},{id:32,name:'小鸭',type:'宠物'},
  {id:33,name:'同名',type:'腰部'},{id:34,name:'同名',type:'腰部'}
],aliases:{'湖青帽':30},rewards:{[month]:[32]}};
const listing='<a href="'+source+'"><div class="list-title">一月商栈好礼</div><div class="list-time" data-time="'+today+'"></div></a>';
const unrelated=listing.replace('一月商栈好礼','测试服公告');
const table=(name,type)=>'<table><tr><th>物品名称</th><th>物品类型</th><th>价格</th></tr><tr><td>'+name+'</td><td>'+type+'</td><td>15枚商贩标币</td></tr></table>';
const html='<title>迎接1月商栈</title><time>2026/12/29</time>1月3日上架'+
  '<figure><img src="https://wow.res.netease.com/images/full.png"/><p>湖青帽</p></figure>'+
  table('湖青帽','头部')+table('节庆假人','玩具')+table('同名','腰部')+'完成活动即可获得本月额外奖励：小鸭。';
const directory='<title>2027年1月商栈物品列表</title><table><tr><th>物品名称</th><th>类型</th><th>部位</th><th>商栈币</th></tr>'+
  [[30,'湖青帽'],[31,'节庆假人'],[32,'小鸭']].map(([id,name])=>'<tr><td><a href="https://db.damijing.com/item/'+id+'">'+name+'</a></td>'+
  '<td>测试</td><td>测试部位</td><td><span class="trading-price"><span>100</span></span></td></tr>').join('')+'</table>';
function temp(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-monthly-'));
  t.after(()=>{
    for (const file of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,file));
    fs.rmdirSync(dir);
  });
  return dir;
}

test('12 月预告归次年，客户端名取代公告别名，重名不绑定，报价以国服为准',()=>{
  assert.deepEqual(windowMonths(today),['2026-12',month]);
  assert.deepEqual([...discover(listing)],[[month,source]]);
  assert.deepEqual([...discover(unrelated)],[]);
  const d=fromArticle(source,html,client);
  assert.equal(d.month,month);
  assert.equal(d.startsOn,'2027-01-03');
  assert.deepEqual(d.rewards,[{id:32,name:'小鸭',type:'宠物'}]);
  assert.deepEqual(d.items[0],{name:'青色帽子',id:30,type:'头部',alias:'湖青帽',price:15,image:'https://wow.res.netease.com/images/full.png'});
  assert.equal(d.items[2].id,undefined);
  assert.equal(d.items[2].status,'待核');
  assert.equal(fromArticle(source,html.replace('节庆假人','<a href="https://www.wowhead.com/item=30">节庆假人</a>'),client).items[1].id,undefined);
  assert.throws(()=>fromArticle(source,html.replace('小鸭','<a href="https://www.wowhead.com/item=30">小鸭</a>'),client));
  assert.throws(()=>fromArticle(source,html.replace('15枚','？枚'),client));
  assert.throws(()=>fromArticle(source,html.replace('小鸭。','。'),client));
  assert.throws(()=>fromArticle(source,html.replace(table('同名','腰部'),''),client));
  assert.throws(()=>fromArticle(source,html.replace('节庆假人','湖青帽'),client));
});
test('候选目录仅收录对应月份，客户端奖励不重复出售，错价、缺奖和冲突拒绝整期',()=>{
  const rows=directoryRows(directory,month);
  const d=fromDirectory(month,today,rows,client);
  assert.equal(d.provisional,true);
  assert.equal(d.items.length,2);
  assert.equal(d.items[0].status,'待核');
  assert.equal(d.rewards[0].price,undefined);
  assert.equal(d.startsOn,'2027-01-02');
  assert.deepEqual(d,fromDirectory(month,today,rows.concat(rows[0]),client));
  assert.throws(()=>fromDirectory(month,today,rows.concat({...rows[0],price:0}),client));
  assert.throws(()=>fromDirectory(month,today,rows.slice(0,2),client));
  assert.throws(()=>directoryRows(directory,'2027-02'));
  assert.throws(()=>directoryRows(directory.replace('<span>100','<span>??'),month));
  assert.equal(directoryRows('<title>damijing魔兽世界</title>',month),null);
});
test('提前发现、重复执行、试跑、静态期保护、补全、断网、拒绝降级和回读',async t=>{
  const dir=temp(t), privateDir=temp(t);
  const files=new Map([[news,unrelated],[news+'index_2.html',unrelated],[source,html],[editionUrl(month),directory]]);
  const run=(extra={})=>collect({dir,privateDir,today,client,write:true,baseline:[{month:'2026-12',items:[{id:31}]}],
    fetchText:async url=>{assert(files.has(url));return files.get(url)},...extra});
  assert.deepEqual(readMonthly(dir),[]);
  assert.equal((await run()).summary[1].state,'added');
  assert.equal((await run({today:'2026-12-30'})).summary[1].state,'unchanged');
  files.set(news,listing);
  assert.equal((await run({write:false,article:'12345678',today:'2027-01-01'})).summary[0].state,'dry-run');
  assert.equal(readMonthly(dir)[0].provisional,true);
  const result=await run();
  assert.deepEqual(result.problems,[]);
  assert.deepEqual(result.summary.map(x=>x.state),['archived','updated']);
  const [d]=readMonthly(dir);
  assert.equal(d.items[1].status,'返场');
  assert.equal((await run()).summary[1].state,'unchanged');
  assert.equal(saveMonth(dir,fromDirectory(month,today,directoryRows(directory,month),client)),'kept');
  files.delete(source);
  assert.equal((await run()).problems.length,1);
  files.set(source,html.replace('节庆假人','新物品'));
  assert.match((await run()).problems[0],/缺失/);
  assert.deepEqual(readMonthly(dir),[d]);
  assert.deepEqual(fs.readdirSync(dir),['monthly.json']);
  assert.deepEqual(fs.readdirSync(privateDir),['previous.json']);
});

test('月更定时配置与本地采集入口、分区及北京时间约定一致',()=>{
  const unit=path.resolve(__dirname,'../../scripts/trading-post/systemd/wow-butler-trading-post');
  const service=fs.readFileSync(unit+'.service','utf8');
  assert(service.includes('ExecStart=/usr/bin/node scripts/trading-post-monthly.cjs --write'));
  assert(service.includes('WB_TRADING_POST_MONTHLY_DIR=/var/lib/wow-butler-trading-post/public'));
  assert(service.includes('WB_TRADING_POST_PRIVATE_DIR=/var/lib/wow-butler-trading-post'));
  assert(!service.includes('EnvironmentFile='));
  const timer=fs.readFileSync(unit+'.timer','utf8');
  assert(timer.includes('Persistent=yes'));
  assert.deepEqual(timer.split(/\r?\n/).filter(l=>l.startsWith('OnCalendar=')),[
    'OnCalendar=*-*-* 09:15:00 Asia/Shanghai',
    'OnCalendar=*-*-01..03 01,17:15:00 Asia/Shanghai',
    'OnCalendar=*-*-25..31 01,17:15:00 Asia/Shanghai'
  ]);
});
test('读写仅允许独立目录中的已校验字段及来源，不泄露其它数据',t=>{
  const dir=temp(t), d=fromArticle(source,html,client);
  assert.throws(()=>saveMonth(dir,{...d,token:'bad'}));
  assert.throws(()=>saveMonth(dir,{...d,source:'https://example.com/'}));
  assert.throws(()=>saveMonth(process.cwd(),d));
  const file=path.join(dir,'monthly.json');
  fs.writeFileSync(file,JSON.stringify([d,d]));
  assert.throws(()=>readMonthly(dir));
  fs.writeFileSync(file,JSON.stringify([d]).replace('wow.res.netease.com','example.com'));
  assert.throws(()=>readMonthly(dir));
});
