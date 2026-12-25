'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// 复用站点的接收分支、隔离数据库与访问统计页面。可附加两个公开正文的隔离浏览器记录。
module.exports = async ({t,read,articlePages,articleEvents,page,db,query,replay,top}) => {
  const labels=vm.runInNewContext(read('js/analyticsBreakdown.js')+'\nANX_EVENT_LABEL');
  const panel=page.getByRole('region',{name:'文章分享统计',exact:true});
  async function check(events) {
    for(const r of events){
      assert.ok(articlePages.includes(r.page),r.event);
      assert.ok(articleEvents.includes(r.event),r.event);
      assert.deepEqual(r.props||{},{},r.event);
    }
    await replay(events);
    const rows=await db.query('SELECT event,page,props FROM analytics_events ORDER BY id');
    assert.deepEqual(rows.rows,events.map(({event,page})=>({event,page,props:{}})));
    for(const filter of ['index:home',...articlePages,'all','index']){
      await query(filter);
      const both=filter==='index'||filter==='all';
      const included=events.filter(r=>both||r.page===filter);
      const counts=articleEvents.map(k=>[labels[k],String(included.filter(r=>r.event===k).length)]);
      const shown=await top.locator('tr:has(span[title])').evaluateAll(rows=>
        rows.map(row=>Array.from(row.cells,cell=>cell.innerText)));
      assert.deepEqual(shown.sort(),counts.filter(([,n])=>n!=='0').sort(),filter+' 事件榜');
      const visible=both||articlePages.includes(filter);
      assert.equal(await panel.count(),Number(visible),filter);
      if(!visible)continue;
      const scope=both?'官方蓝帖和职业攻略合计':filter===articlePages[0]?'官方蓝帖':'职业攻略';
      assert.ok((await panel.locator('.anx-invite-line').innerText()).startsWith(scope+'，'),filter);
      const details=await panel.locator('dt[title]').evaluateAll(nodes=>nodes.map(n=>[n.title,n.nextElementSibling.innerText]));
      assert.deepEqual(details.sort(),counts.sort(),filter+' 分享操作次数');
      assert.equal(await page.evaluate(()=>anxState.data.cards.pv),0,'操作不产生额外浏览量');
    }
  }
  const fixtures=articlePages.flatMap(page=>articleEvents.map(event=>({page,event,props:{},vid:'reader'})));
  fixtures.push(fixtures[0]);
  await check(fixtures);
  t.diagnostic('文章分享 17 次合成操作分别核对 8 类动作、2 个正文页面筛选、主站与全站汇总、首页隐藏及 0 次额外浏览。');
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:900});
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
      (innerWidth<1000||el.scrollHeight<=el.clientHeight+1)),width+'px 分享统计');
  }
  await page.setViewportSize({width:1440,height:900});
  const files=(process.env.WB_REQ244_EVENTS||'').split(';').filter(Boolean);
  if(!files.length)return;
  const live=files.flatMap(file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')))
    .filter(r=>r.event.startsWith('article_share_'));
  for(const page of articlePages)assert.ok(live.some(r=>r.page===page),'缺少分享记录 '+page);
  await check(live);
  for(const page of articlePages){
    t.diagnostic(page+' 隔离浏览器回放 '+articleEvents.map(k=>k+' '+live.filter(r=>r.page===page&&r.event===k).length).join('，'));
  }
};
