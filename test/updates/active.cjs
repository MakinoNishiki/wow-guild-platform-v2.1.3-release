'use strict';
// Dedicated loopback preview only. Public rows and local event collection are isolated per context.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]||55999);
assert([55999,56223].includes(port));
const root='http://127.0.0.1:'+port+'/';
const start=Date.now();
function item(n,level,title,persist=false){
  return {id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),revision:1,
    at:start-10000+n,state:'live',title,body:'正文 '+n,refs:[],art:71,
    level,persist,displayUntil:start+1800000};
}
const first=item(1,'S','本周服务维护提醒',true);
const second=item(2,'A','九个赛季套装可查看专精差异');
const third=item(3,'A','前 1% 和前 0.1% 分数线已加入目标分数规划器',true);
const badgeOnly=item(4,'B','本周家具更新');
const legacy=item(6,'S','旧版持续紧急提醒');
legacy.urgentUntil=legacy.displayUntil;delete legacy.displayUntil;delete legacy.persist;
const old=item(0,'A','历史记录');delete old.displayUntil;
async function run(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const ctx=await browser.newContext({timezoneId:'America/Los_Angeles',serviceWorkers:'block',viewport:{width:1366,height:900}});
    let all=[badgeOnly,third,second,first,old],active=all.slice(0,-1),now=start,latestId;
    const errors=[],events=[];
    await ctx.route(/^https?:/,async route=>{
      const r=route.request();
      if(!r.url().startsWith(root))return route.abort();
      const suffix=r.url().slice(root.length);
      if(suffix==='api/updates?active=1')return route.fulfill({json:{now,rows:active}});
      if(suffix==='api/updates')return route.fulfill({json:{now,rows:all,latestId}});
      if(suffix==='api/track'){
        events.push(r.postDataJSON().event);
        return route.fulfill({status:204});
      }
      return route.continue();
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5600);
    const $=s=>p.locator(s);
    const lines=$('[data-wu=home_open]'),badge=$('#wbUpdateBadge'),hero=$('#wbUpdates .wu-card h2');
    const count=async n=>p.waitForFunction(x=>document.querySelectorAll('[data-wu=home_open]').length===x,n);
    const read=async row=>{await lines.filter({hasText:row.title}).click();await hero.filter({hasText:row.title}).waitFor()};
    const home=async()=>{await p.evaluate(()=>{location.hash='#/home'});await $('#stackHead').waitFor()};
    const refresh=async()=>{
      const response=p.waitForResponse(root+'api/updates?active=1');
      await p.evaluate(()=>window.WBUpdates.changed());await response;
    };
    await p.goto(root+'?role=guest#/home');
    await count(2);
    assert.deepEqual(await lines.locator('span').allTextContents(),[first.title,third.title]);
    assert.equal(await badge.innerText(),'重要');
    assert.equal(await $('[data-wu=home_close]').count(),0);
    await $('[data-wu=home_all]').click();await count(3);
    assert.equal(await $('[data-wu=home_close]').count(),1);
    await $('[data-wu=home_all]').click();await count(2);
    await read(third);
    assert.match(await $('#wbUpdates .wu-card .wu-meta').innerText(),/北京时间/);
    await p.reload();await hero.filter({hasText:third.title}).waitFor();
    await home();await count(2);
    assert.equal(await badge.innerText(),'重要');
    await $('[data-wu=home_all]').click();
    await read(second);await p.goBack();await $('#stackHead').waitFor();await count(2);
    assert.deepEqual(await lines.locator('span').allTextContents(),[first.title,third.title]);
    assert.equal(await lines.filter({hasText:second.title}).count(),0);
    assert.equal(await badge.innerText(),'重要');
    await read(first);await home();await count(2);
    assert.equal(await badge.innerText(),'新');
    await $('#wbUpdateLink').click();await hero.filter({hasText:badgeOnly.title}).waitFor();
    await home();await count(2);
    assert(await badge.isHidden());
    console.log('PASS priority, two titles, expand all, specific article, refresh, independent read and B badge');
    await $('[data-wu=home_fold]').click();await count(0);
    await p.reload();await $('[data-wu=home_unfold]').waitFor();await count(0);
    all.unshift(legacy);active=[legacy,first,third,second,badgeOnly];
    await refresh();await count(2);
    assert.equal(await lines.first().locator('span').innerText(),legacy.title);
    assert.equal(await badge.innerText(),'重要');
    await $('[data-wu=home_fold]').click();await count(0);
    await $('[data-wu=home_unfold]').click();await count(2);
    await p.setViewportSize({width:390,height:844});
    await $('[data-wu=home_all]').click();await count(3);
    assert(await $('#wbUrgent').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.setViewportSize({width:1366,height:900});
    const newer=item(7,'S','紧急通知可单独关闭');
    all.unshift(newer);active.unshift(newer);await refresh();
    await lines.filter({hasText:newer.title}).waitFor();
    await $('[data-wu=home_close]').click();await count(3);
    assert.equal(await lines.filter({hasText:newer.title}).count(),0);
    assert.equal(await badge.innerText(),'重要');
    console.log('PASS fold, new S, legacy S, narrow layout, individual close');
    await $('[data-wu=home_fold]').click();await count(0);
    const quiet=item(10,'B','普通通知仅显示角标');
    all.unshift(quiet);active.unshift(quiet);await refresh();
    await $('[data-wu=home_unfold]').waitFor();await count(0);
    const focus=item(11,'A','新重点首次显示在两个紧急通知下方');
    all.unshift(focus);active.unshift(focus);await refresh();
    await lines.filter({hasText:focus.title}).waitFor();
    await count(4);
    await $('[data-wu=home_fold]').click();await count(0);
    await p.reload();await $('[data-wu=home_unfold]').waitFor();await count(0);
    await refresh();await count(0);
    const revised={...focus,revision:2};
    all[0]=revised;active[0]=revised;await refresh();
    await lines.filter({hasText:focus.title}).waitFor();await count(4);
    assert.match(await lines.filter({hasText:focus.title}).getAttribute('data-notice'),/\.2$/);
    console.log('PASS new A below two urgent reminders, new B stays folded, refetch, reload and revision');
    const soon=item(8,'A','即将到期的重点',true),later=item(9,'B','即将到期的普通');
    soon.displayUntil=now+28000;later.displayUntil=now+30000;
    all=[later,soon,old];active=[later,soon];now+=26500;
    await refresh();
    await $('#wbFeature a').filter({hasText:soon.title}).waitFor();
    await $('#wbFeature a').waitFor({state:'hidden'});
    assert.equal(await badge.innerText(),'新');
    await badge.waitFor({state:'hidden'});
    await count(0);
    await $('#wbUpdateLink').click();await hero.filter({hasText:later.title}).waitFor();
    assert(await $('#wbUpdates').getByText(soon.title).isVisible());
    await home();await count(0);assert(await badge.isHidden());
    for(const action of ['home_fold','home_unfold','home_all','home_close','home_open','home_a','home_b','home_s','home_persist','home_a_persist'])
      assert(events.includes('update_'+action),action);
    assert.equal(events.filter(e=>e==='update_home_all').length,3,'收回多余行不重复计入展开全部');
    assert.deepEqual(errors,[]);
    console.log('PASS individual expiry, retained archive, no fallback and all reminder event types');
    const tie=item(21,'S','同刻常驻维护',true),focusTie=item(22,'A','同刻重点');
    delete focusTie.displayUntil;focusTie.at=tie.at;
    all=[tie,focusTie,old];active=[tie,focusTie];latestId=focusTie.id;
    await refresh();await count(2);
    await read(tie);
    assert.equal(await badge.innerText(),'新');
    await $('#wbUpdateLink').click();await hero.filter({hasText:focusTie.title}).waitFor();
    assert(await badge.isHidden());
    await $('.wu-past h3 a').filter({hasText:tie.title}).click();
    await hero.filter({hasText:tie.title}).waitFor();
    await home();await count(1);
    const news=item(23,'B','另一条普通更新'),next=item(24,'B','最后一条普通更新');
    all=[next,news];active=[next,news];latestId=next.id;
    await refresh();await count(0);await $('#wbUpdateLink').click();
    await hero.filter({hasText:next.title}).waitFor();assert.equal(await badge.innerText(),'新');
    await $('.wu-past h3 a').filter({hasText:news.title}).click();
    await hero.filter({hasText:news.title}).waitFor();assert(await badge.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS same-time S/A, pinned article, open next unread and select archive article');
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
