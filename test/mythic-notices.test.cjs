'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const CN = 'https://wow.blizzard.cn/news/';
const US = 'https://worldofwarcraft.blizzard.com/en-us/news';
const cn = (id, title) => '<a href="' + CN + id + '/index.html"><div class="list-title">' + title + '</div></a>';
const us = (id, slug) => '<article><div class="NewsBlog-title">' + slug + '</div><a href="/news/' + id + '/' + slug + '"></a></article>';
const detail = text => '<div class="detail"><div>' + text + '</div></div>';
const page = html => new Response(html, { headers: {'Content-Type': 'text/html;charset=UTF-8'} });

function setup(t) {
  const file = require.resolve('../lib/mythicNotices.cjs');
  delete require.cache[file];
  const old = global.fetch;
  const calls = [];
  const data = {
    [CN]: cn(80001, '在线修正') + cn(80002, '史诗钥石更新') + cn(80003, '“无限”热修'),
    [US]: us(90001, 'hotfixes-may-1') + us(90002, 'midnight-content-update-notes') + us(90003, 'wow-forever-hotfixes')
  };
  global.fetch = async (url, opts) => {
    assert.equal(opts.redirect,'error');
    assert.ok(opts.signal);
    calls.push(url);
    if (!data[url]) throw Error('unknown');
    return typeof data[url] === 'string' ? page(data[url]) : data[url];
  };
  t.after(() => { global.fetch = old; });
  return { ...require(file), calls, data };
}

test('只返回明确变更的标题与链接，去掉普通达标、旧热修部分数值和玩具计时器', async t => {
  const {checkNotices,calls,data} = setup(t);
  data[CN+'80001/index.html'] = detail('<h3>史诗钥石地下城</h3><li>调整战斗机制的部分数值。</li><p>修复了饰品的使用问题。</p><p>玩具计时器延长。</p>');
  data[CN+'80002/index.html'] = detail('<h3>大秘境</h3><p>调整了评分的计算公式。</p>');
  data[US+'/90001/hotfixes-may-1'] = detail('<h3>Mythic&#43;</h3><p>Dungeon time limit increased to 34 minutes.</p>');
  data[US+'/90002/midnight-content-update-notes'] = detail('The Mythic+ rating requirement for this achievement was increased. Mythic+ scoring has not changed. Mythic+ ability timers were adjusted.') +
    '<footer>Mythic+ timer increased.</footer>';
  const r = await checkNotices();
  assert.equal(calls.length,6);
  assert.deepEqual(r.sources,[{region:'cn',ok:true,articles:2},{region:'us',ok:true,articles:2}]);
  assert.deepEqual(r.alerts, [
    {region:'cn',title:'史诗钥石更新',href:CN+'80002/index.html'},
    {region:'us',title:'hotfixes-may-1',href:US+'/90001/hotfixes-may-1'}
  ]);
});

test('同网址追加热修和列表滚动仍复查正文，拒绝外域与非指定路径', async t => {
  const {checkNotices,calls,data} = setup(t);
  data[CN] = cn(80001,'在线修正') + cn(80002,'热修').replace('wow.blizzard.cn','wow.blizzard.cn.example.org');
  data[US] = us(90001,'a-holiday') + us(90002,'hotfixes-june').replace('/news/','/characters/');
  const path = CN+'80001/index.html';
  data[path] = detail('本赛季达到史诗钥石评分 2000 分可解锁新增坐骑奖励。');
  assert.deepEqual((await checkNotices()).alerts,[]);
  data[CN] = cn(80004,'新活动');
  data[path] = detail('红玉新生法池的时间限制延长至30分钟。');
  assert.equal((await checkNotices()).alerts[0].href,path);
  assert.equal(calls.filter(x=>x===path).length,2);
  assert.ok(calls.every(x=>[CN,US,path].includes(x)));
});

test('限制篇数与响应大小，解析失败显式降级，另一地区仍能给出有效提醒', async t => {
  const {checkNotices,calls,data} = setup(t);
  data[CN] = Array.from({length:12},(_,i)=>cn(80001+i,'内容更新')).join('');
  data[CN+'80001/index.html'] = detail('史诗钥石地下城时限从30分钟调整到28分钟。');
  data[CN+'80002/index.html'] = page('x'.repeat(2*1024*1024+1));
  data[CN+'80003/index.html'] = '<div>unexpected format</div>';
  data[US] = '<html>maintenance</html>';
  const result = await checkNotices();
  assert.equal(result.alerts.length,1);
  assert.equal(calls.length,5);
  assert.deepEqual(result.sources, [{region:'cn',ok:false,articles:1},{region:'us',ok:false,articles:0}]);
});
