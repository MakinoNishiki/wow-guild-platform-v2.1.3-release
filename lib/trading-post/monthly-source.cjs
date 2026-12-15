// REQ-231. Client identity first. Neither the order of DB2 rows nor their IDs encode sales dates.
'use strict';
const assert = require('node:assert/strict');
const {editionUrl,safeImage,date,validated} = require('./monthly.cjs');
const news = 'https://wow.blizzard.cn/news/';
const months = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
const pad = n => String(n).padStart(2,'0');
function plain(html) {
  return html.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
}
function monthOf(title,published) {
  const m = title.match(/(?<![\d一二三四五六七八九十])(\d{1,2}|[一二三四五六七八九十]{1,2})\s*月(?:份)?(?:的)?\s*商栈/);
  if (!m || !date(published)) return;
  const n = Number(m[1]) || months.indexOf(m[1])+1;
  const p = Number(published.slice(5,7));
  if (n!==p && n!==p%12+1) return;
  return (Number(published.slice(0,4))+(n<p?1:0))+'-'+pad(n);
}
function discover(html) {
  const links = [...html.matchAll(/<a\b[^>]*href="(https:\/\/wow\.blizzard\.cn\/news\/\d+\/(?:index|\d+_\d+)\.html)"[^>]*>(.*?)<\/a>/gs)];
  assert(links.some(m=>m[2].includes('list-title')),'国服新闻列表格式异常');
  const result = new Map();
  for (const [,url,body] of links) {
    const title = plain(body.match(/class="list-title"[^>]*>(.*?)<\/div>/s)?.[1] || '');
    const month = monthOf(title,body.match(/data-time="([^"]+)"/)?.[1]);
    if (!month) continue;
    assert(!result.has(month)||result.get(month)===url,'同一期有多份公告，需核实');
    result.set(month,url);
  }
  return result;
}
function rows(html) {
  const raw = [...html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)];
  assert(raw.length===html.match(/<tr\b/g)?.length && raw.length>1,'表格缺行');
  return raw.map(m=>m[1]);
}
function directoryRows(html,month) {
  const [y,n] = month.split('-').map(Number);
  if (!html.includes('<title>'+y+'年'+n+'月商栈物品列表')) {
    if (/^damijing/.test(html.match(/<title>(.*?)<\/title>/s)?.[1]||'')) return null;
    throw Error('目录月份或结构不符');
  }
  const tables = [...html.matchAll(/<table\b[^>]*>(.*?)<\/table>/gs)].filter(m=>m[1].includes('trading-price'));
  assert.equal(tables.length,1,'目录表格数量变化');
  const records = rows(tables[0][1]);
  assert(plain(records.shift()).replace(/\s/g,'')==='物品名称类型部位商栈币','目录列发生变化');
  return records.map(row=>{
    const id = Number(row.match(/href="https:\/\/db\.damijing\.com\/item\/(\d+)"/)?.[1]);
    const price = row.match(/class="trading-price"[^>]*>.*?<span>(\d+)<\/span>/s)?.[1];
    const fields = [...row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map(m=>plain(m[1]));
    assert(id>0 && fields.length===4 && fields[0] && price!==undefined,'目录商品不完整');
    return {id,name:fields[0],price:Number(price),type:fields[1].split('-').at(-1)};
  });
}
function fromClient(item,alias) {
  const {id,name,type} = item;
  return {id,name,type,...(alias && alias!==name?{alias}:{})};
}
function withDate(month,body='') {
  const n = Number(month.slice(-2));
  const m = plain(body.replace(/<\/time>/g,' ')).match(/(?:将于|自|从|于)?(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:起)?(?:正式)?(?:上架|开售|开放商栈)/);
  const explicit = m && Number(m[1])===n;
  return {startsOn:month+'-'+(explicit?pad(m[2]):'02'), availableFrom:explicit?
    n+' 月 '+Number(m[2])+' 日上架':'预计 '+n+' 月 2 日更新，以游戏内为准'};
}
function fromDirectory(month,published,records,client) {
  const rewards = client.rewards[month];
  assert(rewards?.length && rewards.every(id=>records.some(row=>row.id===id)),'目录缺少本期客户端日志奖励，暂不开放');
  const byId = new Map(client.items.map(i=>[i.id,i]));
  const items = [], seen = new Map();
  for (const r of records) {
    if (rewards.includes(r.id)) continue;
    if (seen.has(r.id)) {
      assert.deepEqual(r,seen.get(r.id),'同一物品的目录行冲突');
      continue;
    }
    seen.set(r.id,r);
    const matched = byId.get(r.id);
    const item = matched ? fromClient(matched,r.name) : {name:r.name,type:r.type,note:'客户端尚未核对该编号，暂不关联外观。'};
    items.push({...item,price:r.price,status:'待核'});
  }
  assert(items.some(i=>i.id),'目录与客户端没有可核对的商品');
  return validated([{month,auto:true,provisional:true,published,source:editionUrl(month),...withDate(month),
    note:'暂按国服客户端奖励和中文物品目录整理，日期为首次收录日。商品、价格及实际上架时间以国服为准。',
    build:client.build,rewards:rewards.map(id=>fromClient(byId.get(id))),items}])[0];
}
const equivalent = type=>({'背部/披风':'背部','披风':'背部','靴子':'脚部','腿部/腿部':'腿部','头部/头部':'头部'})[type]||type;
function resolver(client,records) {
  const byId = new Map(client.items.map(i=>[i.id,i]));
  const names = new Map();
  function add(name,id) {
    if (!names.has(name)) names.set(name,new Set());
    if (byId.has(id)) names.get(name).add(id);
  }
  for (const [id,row] of byId) add(row.name,id);
  for (const [alias,id] of Object.entries(client.aliases)) add(alias,id);
  for (const row of records) add(row.name,row.id);
  return (name,type,linked)=>{
    const ids = linked ? [linked] : [...(names.get(name)||[])];
    const matches = ids.map(id=>byId.get(id)).filter(item=>item && item.type===equivalent(type));
    // No price-only, substring or positional joins. An ambiguous name is not an identity.
    if (matches.length===1) return fromClient(matches[0],name);
    return {name,type,status:'待核',note:'公告物品与当前客户端编号尚未核对，暂不关联外观。'};
  };
}
function fromArticle(source,html,client,records=[]) {
  const published = html.match(/<time>(\d+)\/(\d+)\/(\d+)<\/time>/)?.slice(1).map(pad).join('-');
  const month = monthOf(plain(html.match(/<title>(.*?)<\/title>/s)?.[1]||''),published);
  assert(month,'公告标题或日期未知');
  const images = new Map();
  for (const [,figure] of html.matchAll(/<figure\b[^>]*>(.*?)<\/figure>/gs)) {
    const picture = figure.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
    const name = plain(figure.split(/<br|<\/p>/)[0]).replace(/（[^）]+）$/,'');
    if (name && safeImage(picture)) images.set(name,images.has(name)?null:picture);
  }
  function illustrate(item) {
    const source = item.alias || item.name;
    const picture=images.get(source) || images.get(source.replace(/^套装：/,''));
    if (picture) item.image=picture;
    return item;
  }
  const match = resolver(client,records);
  const tables = [...html.matchAll(/<table\b[^>]*>(.*?)<\/table>/gs)];
  assert([3,7].includes(tables.length) && tables.length===html.match(/<table\b/g)?.length,'公告表格数量变化');
  if (tables.length===7) assert(html.includes('商栈分销'),'额外档口未知');
  const items = tables.flatMap(([,table],i)=>{
    const lines = rows(table);
    assert.equal(plain(lines.shift()).replace(/\s/g,''),'物品名称物品类型价格','公告表头变化');
    return lines.map(line=>{
      const cells = [...line.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map(m=>plain(m[1]));
      const [name,description,cost] = cells;
      const price = cost?.replace(/\s/g,'').match(/^(\d+)枚?商贩标币$/)?.[1];
      assert(cells.length===3 && name && description && price!==undefined,'公告商品缺少价格或名称');
      const type = name.startsWith('军械：')?'军械':name.startsWith('套装：') || description.includes('、')?'套装':description;
      const id = Number(line.match(/href="https:\/\/(?:www\.)?wowhead\.com\/(?:cn\/)?item=(\d+)\b/)?.[1]);
      const item = match(name,type,id);
      item.price = Number(price);
      if (i>=3) item.shop='分销';
      return illustrate(item);
    });
  });
  const bonus = html.slice(tables[2].index+tables[2][0].length,tables[3]?.index);
  const reward = plain(bonus).match(/(?:获得|领取)本月的?额外奖励(?:——|：)([^。！]{1,80})/)?.[1];
  assert(reward,'缺少可验证的公告奖励');
  const rewardName = reward.replace(/(?:幻化物品|幻化套装|幻化|坐骑)$/,'');
  const rewardIds = client.rewards[month];
  const linkedReward = Number(bonus.match(/额外奖励(?:——|：)\s*<a href="https:\/\/(?:www\.)?wowhead\.com\/(?:cn\/)?item=(\d+)\b/)?.[1]);
  if (linkedReward && rewardIds?.length) assert(rewardIds.includes(linkedReward),'公告奖励与客户端编号冲突');
  const direct = client.items.find(item=>item.id===linkedReward);
  const rewardRow = rewardIds?.length===1 ? client.items.find(item=>item.id===rewardIds[0]) : direct;
  const certain = rewardRow && (linkedReward===rewardRow.id || reward===rewardRow.name ||
    rewardName===rewardRow.name || client.aliases[rewardName]===rewardRow.id);
  const rewards = certain ? [illustrate(fromClient(rewardRow,reward===rewardRow.name?reward:rewardName))] :
    [illustrate({name:rewardName,type:'日志奖励',status:'待核',note:'奖励编号待客户端核实。'})];
  return validated([{month,auto:true,provisional:false,published,source,...withDate(month,html),build:client.build,
    ...(records.length?{idSource:editionUrl(month)}:{}),rewards,items}])[0];
}
module.exports = {news,discover,fromDirectory,fromArticle,directoryRows};
