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
  assert.deepEqual(fs.readdirSync(dir).sort(),['monthly.json','status.json']);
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

const {publicStatus,adminStatus}=require('../../lib/trading-post/monthly-status.cjs');
const bj=short=>new Date('2027-'+short+':00+08:00');
function tick(dir,short,overrides={}) {
  const now=bj(short);
  return collect({dir,client,now,today:'2027-'+short.slice(0,5),write:true,baseline:[],
    fetchText:async url=>url.startsWith(news)?unrelated:'',...overrides});
}

test('客户端只预告当期奖励，不泄露报价、次月、抓取日志或字典。月单和回放彼此隔离',async t=>{
  const dir=temp(t);
  const both={...client,items:[...client.items.slice(0,2),{...client.items[2],prices:[525]},...client.items.slice(3)],
    rewards:{[month]:[32],'2027-02':[31]}};
  const result=await tick(dir,'01-01T01:15',{client:both});
  assert.deepEqual(result.problems,[]);
  assert.deepEqual(fs.readdirSync(dir),['status.json']);
  const now=bj('01-01T01:16');
  assert.deepEqual(publicStatus(dir,now),{month,stage:'preview',build:client.build,checkedAt:'2026-12-31T17:15:00.000Z',
    rewards:[{id:32,name:'小鸭',type:'宠物'}],startsOn:'2027-01-02',estimated:true});
  assert.deepEqual(adminStatus(dir,now).alerts,[]);
  assert.equal(adminStatus(dir,now).nextCheckAt,bj('01-01T09:15').toISOString());
  const before=fs.readFileSync(path.join(dir,'status.json'));
  assert.doesNotMatch(before.toString(),/prices|别名|525/);
  await tick(dir,'01-02T09:15',{write:false,article:'12345678',fetchText:async url=>url===source?html:''});
  assert.deepEqual(fs.readFileSync(path.join(dir,'status.json')),before);
  assert.deepEqual(readMonthly(dir),[]);
  assert.equal(publicStatus(dir,bj('02-01T00:00')).rewards[0].id,31);
  assert.deepEqual(publicStatus(dir,bj('03-01T00:00')).rewards,[]);
  assert.equal(publicStatus(dir,bj('03-01T00:00')).stage,'waiting');
});

test('2 日最后一轮前不误报，任务停摆、逾期、重试、初录与国服收录分开判断',async t=>{
  const dir=temp(t);
  const status=short=>adminStatus(dir,bj(short));
  assert.deepEqual((await tick(dir,'01-02T09:15')).problems,[]);
  assert.equal(status('01-02T17:14').health,'ok');
  assert.equal(status('01-02T17:19').health,'ok');
  assert.equal(status('01-02T17:25').health,'error');
  assert.deepEqual(status('01-02T17:25').alerts.map(a=>a.code),['stale','overdue']);
  assert.match((await tick(dir,'01-02T17:15')).problems[0],/尚未发现月单/);
  assert.deepEqual(status('01-02T17:16').alerts.map(a=>a.code),['overdue']);
  const before=await tick(dir,'01-02T17:17',{fetchText:async url=>url===editionUrl(month)?directory:url.startsWith(news)?unrelated:''});
  assert.deepEqual(before.problems,[]);
  assert.equal(status('01-02T17:17').health,'ok');
  assert.equal(status('01-02T17:17').stage,'provisional');
  assert.equal(status('01-02T17:17').items,2);
  const fetchText=async url=>url===source?html:url.startsWith(news)?listing:'';
  assert.deepEqual((await tick(dir,'01-02T17:20',{fetchText})).problems,[]);
  const confirmed=status('01-02T17:21');
  assert.equal(confirmed.stage,'official');
  assert.equal(confirmed.estimated,false);
  assert.equal(confirmed.startsOn,'2027-01-03');
  assert.equal(confirmed.deadlineAt,bj('01-03T17:15').toISOString());
  assert.equal(confirmed.health,'warning'); // one ambiguous name
  assert.deepEqual(confirmed.alerts.map(a=>a.code),['pending']);
  assert.equal(confirmed.pending,1);
  assert.equal(confirmed.items,3);
  assert.equal(readMonthly(dir)[0].items[0].price,15);
  const retry=async url=>url===source?html.replace('同名','<a href="https://www.wowhead.com/item=33">同名</a>'):fetchText(url);
  assert.deepEqual((await tick(dir,'01-02T17:24',{fetchText:retry})).problems,[]);
  assert.equal(status('01-02T17:24').health,'ok');
  assert.equal(status('01-02T17:24').pending,0);
});

test('采集和对账失败即时提醒，保护有效商品、上次成功时间，恢复后清除',async t=>{
  const dir=temp(t);
  const files=new Map([[news,unrelated],[news+'index_2.html',unrelated],[editionUrl(month),directory]]);
  const fetchText=async url=>files.get(url)||'';
  await tick(dir,'01-01T01:15',{fetchText});
  const before=readMonthly(dir);
  const status=short=>adminStatus(dir,bj(short));
  await tick(dir,'01-01T01:19',{fetchText:async url=>{
    if (url===news) throw Error('PRIVATE_DETAILS');
    return fetchText(url);
  }});
  const failure=status('01-01T01:20');
  assert.equal(failure.stage,'provisional');
  assert.equal(failure.health,'error');
  assert.deepEqual(failure.alerts.map(a=>a.code),['index']);
  assert.equal(failure.checkedAt,bj('01-01T01:15').toISOString());
  assert.equal(failure.lastAttemptAt,bj('01-01T01:19').toISOString());
  assert.doesNotMatch(JSON.stringify(failure),/PRIVATE_DETAILS/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir,'status.json'),'utf8'),/PRIVATE_DETAILS/);
  files.set(editionUrl(month),directory.replace('/item/32','/item/99'));
  await tick(dir,'01-01T01:21',{fetchText});
  assert.deepEqual(status('01-01T01:21').alerts.map(a=>a.code),['verify']);
  assert.deepEqual(readMonthly(dir),before);
  files.set(editionUrl(month),directory);
  await tick(dir,'01-01T09:15',{fetchText});
  assert.equal(status('01-01T09:16').health,'ok');
  assert.equal(status('01-01T09:16').checkedAt,bj('01-01T09:15').toISOString());
  assert.equal(status('01-01T17:26').alerts[0].code,'stale');
});

test('坏 JSON、越界字段、错误月份、异常字典和过大文件均不扩展公开字段',async t=>{
  const dir=temp(t), file=path.join(dir,'status.json');
  const now=bj('01-01T01:16');
  assert.equal(adminStatus(dir,now).alerts[0].code,'missing');
  await tick(dir,'01-01T01:15');
  const valid=JSON.parse(fs.readFileSync(file,'utf8'));
  for (const bad of ['{',' '.repeat(32769),JSON.stringify({...valid,extra:'private'}),
    JSON.stringify(valid).replace('小鸭','<svg>'),JSON.stringify(valid).replace('2027-02','2027-03'),
    JSON.stringify(valid).replace('"issues":[]','"issues":["raw_details"]')]) {
    fs.writeFileSync(file,bad);
    assert.deepEqual(publicStatus(dir,now).rewards,[]);
    assert.equal(adminStatus(dir,now).alerts[0].code,'invalid');
  }
  await tick(dir,'01-01T01:17');
  const latest=publicStatus(dir,bj('01-01T01:17'));
  assert.equal(latest.stage,'preview');
  await tick(dir,'01-01T01:18',{client:{...client,rewards:{[month]:[999]}}});
  assert.deepEqual(publicStatus(dir,bj('01-01T01:18')),latest);
  assert.deepEqual(adminStatus(dir,bj('01-01T01:18')).alerts.map(a=>a.code),['client']);
  fs.writeFileSync(path.join(dir,'monthly.json'),'{');
  const rerun=await tick(dir,'01-01T01:19');
  assert.ok(rerun.problems.length);
  assert.deepEqual(adminStatus(dir,bj('01-01T01:19')).alerts.map(a=>a.code),['storage']);
  assert.deepEqual(publicStatus(dir,bj('01-01T01:19')),latest);
});

test('跨年沿用新月预告，日常跨周与月底检查节奏遵守原定时器',async t=>{
  const dir=temp(t);
  await collect({dir,today:'2026-12-31',now:new Date('2026-12-31T17:15:00+08:00'),client,write:true,baseline:[{month:'2026-12',items:[]}],
    fetchText:async url=>url.startsWith(news)?unrelated:''});
  const midnight=adminStatus(dir,bj('01-01T00:00'));
  assert.equal(midnight.month,month);
  assert.equal(midnight.stage,'preview');
  assert.equal(midnight.health,'ok');
  assert.equal(midnight.nextCheckAt,bj('01-01T01:15').toISOString());
  const next=short=>adminStatus(dir,bj(short)).nextCheckAt;
  assert.equal(next('01-03T17:16'),bj('01-04T09:15').toISOString());
  assert.equal(next('01-24T09:16'),bj('01-25T01:15').toISOString());
  assert.equal(next('01-31T17:15'),bj('02-01T01:15').toISOString());
});
