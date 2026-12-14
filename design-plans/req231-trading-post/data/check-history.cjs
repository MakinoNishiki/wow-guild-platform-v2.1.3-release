'use strict';

// 仅重放所列国服公开公告。默认比对，--write 重建交互稿用的最小商品索引。
// 不保存 HTML 或图片。分销商也出售优惠商品，摊位及跨期重名均不能单独证明返场。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const editions = [
  {month: '2025-12', news: 24243210, published: '2025-11-26', counts: [3,11,17],
    reward: '蓝玉共鸣水晶', type: '坐骑', pictures: 8,
    idSource: 'https://db.damijing.com/trading/2025/12'},
  {month: '2026-02', news: 24246205, published: '2026-01-31', counts: [3,17,15,12,33,84,101],
    reward: '活跃新春焰火包', type: '背部', pictures: 11},
  {month: '2026-09', news: 24295383, published: '2026-08-25', counts: [5,29,14,22,59,109,140],
    reward: '有冠烬叶拟态兽', type: '坐骑', pictures: 11}
];

function plain(value) {
  return value.replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'')
    .replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
}

function pictures(html) {
  const map = new Map();
  for (const [,figure] of html.matchAll(/<figure\b[^>]*>(.*?)<\/figure>/gs)) {
    const image = figure.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
    const name = plain(figure.split(/<br|<\/p>/)[0]).replace(/（[^）]+）$/, '');
    if (!name || !image) continue;
    assert.match(image, /^https:\/\/(?:wow|nie)\.res\.netease\.com\//);
    assert(!map.has(name), '图注重名 ' + name);
    map.set(name, image);
    if (name === '套装：贵族的冬日收藏' && figure.includes('<strong>严实的鲍勃</strong>')) {
      map.set('严实的鲍勃', image);
    }
  }
  return map;
}

function itemData([name, type, cost], table, images, html) {
  assert(name && type && !name.includes('&') && !type.includes('&'));
  assert.match(cost, /^\d+枚商贩标币$/);
  const item = {name, type, price: Number.parseInt(cost,10)};
  if (table >= 3) item.shop = '分销';
  if (table === 3) item.status = '往期奖励';
  if (name === '谷米' && html.includes('宠物谷米将首次登陆商栈')) item.status = '首售';
  if (name.startsWith('军械：') || name.startsWith('套装：') || type.includes('、')) {
    item.type = name.startsWith('军械：') ? '军械' : '套装';
    item.parts = type.startsWith('背部 兽人') ? [type] : type.split(/[、和与]/);
  }
  // 不使用模糊匹配。二月图注「华丽春节服装」缺配色，不能用作猩红款实图。
  const image = images.get(name) || images.get(name.replace(/^套装：/, ''));
  if (image) item.image = image;
  if (name === '砖红沙丘布背心') item.note = '公告列为腿部，实际部位待核实。';
  return item;
}

async function getHtml(source) {
  const response = await fetch(source, {redirect: 'error', signal: AbortSignal.timeout(15000)});
  assert(response.ok, source + ' HTTP ' + response.status);
  return response.text();
}

// 只为已核对的七件商品补充物品标识。名字、价格与指定 ID 必须同时吻合。
async function addDecemberIds(items, idSource) {
  const html = await getHtml(idSource);
  const rows = Array.from(html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs),m=>m[1]);
  for (const [name, id] of Object.entries({
    '卡鲁亚克冠角鹿': 248994, '严实的鲍勃': 252200, '套装：贵族的冬日收藏': 249736,
    '寒冰霜狼大斧': 248827, '寒冰北地战刃': 248912, '冰霜女王的寒冰短刀': 248733,
    '冰霜女王的寒冰魔杖': 248812
  })) {
    const item = items.find(row=>row.name===name);
    assert(item?.image, name);
    const match = rows.filter(row=>row.includes('href="https://db.damijing.com/item/'+id+'"'));
    assert.equal(match.length,1,name);
    assert(match[0].includes('<span>'+name+'</span>'), name);
    const cost = match[0].match(/class="trading-price".*?<span>(\d+)<\/span>/s);
    assert.equal(Number(cost?.[1]),item.price,name);
    item.id = id;
    if (id === 249736 || id === 252200) item.note = '套装与宠物同图，分别计价。';
  }
}

async function getEdition(spec) {
  const {month, news, published, counts, reward, type, idSource} = spec;
  const source = 'https://wow.blizzard.cn/news/' + news + '/index.html';
  const html = await getHtml(source);
  const date = html.match(/<time>(\d+)\/(\d+)\/(\d+)<\/time>/);
  assert.equal(date?.slice(1).map(s=>s.padStart(2,'0')).join('-'),published);
  assert(html.includes('本月的额外奖励——' + reward));
  const images = pictures(html);
  const bonus = {name: reward, type, image: images.get(reward)};
  if (month === '2025-12') {
    assert(html.includes('学会珠光蓝玉圣甲虫坐骑'));
    bonus.image = images.get('坐骑：珠光蓝玉圣甲虫');
    bonus.note = '使用后学会珠光蓝玉圣甲虫坐骑。';
  }
  assert(bonus.image);
  if (month === '2026-02') {
    assert(html.includes('额外获得500枚商贩标币'));
    bonus.note = '公告另提额外获得 500 枚商贩标币。';
  }
  const tables = Array.from(html.matchAll(/<table\b[^>]*>(.*?)<\/table>/gs));
  assert.equal(tables.length,counts.length);
  if (tables.length > 3) {
    const section = plain(html.slice(tables[2].index+tables[2][0].length, tables[3].index));
    assert.match(section,/浏览商栈分销.*月度额外物品.*宠物、坐骑和玩具.*护甲幻化外观.*武器幻化外观/);
  }
  const items = tables.flatMap(([,table],index) => {
    const rows = Array.from(table.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs));
    assert.equal(rows.length,counts[index]+1);
    assert.equal(plain(rows[0][1]).replace(/\s/g,''),'物品名称物品类型价格');
    return rows.slice(1).map(([,row])=>{
      const cells = Array.from(row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs),m=>plain(m[1]));
      assert.equal(cells.length,3);
      return itemData(cells,index,images,html);
    });
  });
  assert.equal(new Set(items.map(it=>it.name)).size,items.length);
  assert.equal(items.filter(it=>it.image).length,spec.pictures);
  if (idSource) await addDecemberIds(items, idSource);
  return {month, source, published, ...(idSource ? {idSource} : {}), rewards: [bonus], items};
}

(async()=>{
  const results = await Promise.all(editions.map(getEdition));
  for (const data of results) {
    const file = path.join(__dirname, data.month + '.json');
    if (process.argv.includes('--write')) {
      const {items,...head} = data;
      const json = JSON.stringify(head,null,2).slice(0,-2) + ',\n  "items": [\n' +
        items.map(i=>'    '+JSON.stringify(i)).join(',\n') + '\n  ]\n}\n';
      fs.writeFileSync(file,json);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),data);
    console.log(data.month, data.items.length, '商品', data.items.filter(i=>i.image).length, '商品图', fs.statSync(file).size, 'bytes');
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
