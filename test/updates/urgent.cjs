'use strict';
// Dedicated loopback PGlite only. Never reuse the operator preview or a production host.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const port=Number(process.argv[2]||55999);
assert([55999,56225].includes(port));
const root='http://127.0.0.1:'+port+'/';
const localTime=ms=>new Date(ms+8*3600000).toISOString().slice(0,19).replace(/:00$/, '');
const tag=String(Date.now()).slice(-8);
const title1='持续紧急甲 '+tag, title2='持续紧急乙 '+tag, after='后发重点 '+tag;
const urgent=p=>p.locator('#wbUrgent');
const badge=p=>p.locator('#wbUpdateBadge');

async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try {
    async function context(width,skew=0){
      const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Los_Angeles'});
      await ctx.route(/^https?:/,r=>r.request().url().startsWith(root)?r.continue():r.abort());
      ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
      if(skew)await ctx.addInitScript(delta=>{const real=Date.now;Date.now=()=>real()+delta;},skew);
      ctx.setDefaultTimeout(11000);
      return ctx;
    }
    const ctx=await context(1366);
    const admin=await ctx.newPage();
    const $=selector=>admin.locator(selector);
    const events=async()=>await (await ctx.request.get(root+'__local/events')).json();
    const start=(await events()).length;
    const publicRows=async(lead=false)=>(await (await ctx.request.get(root+'api/updates'+(lead?'?lead=1':''))).json()).rows;
    const act=async(cmd,message)=>{
      await $('[data-do='+cmd+']').click();
      if(message)await $('.ua-result').filter({hasText:message}).waitFor();
    };
    const persist=$('[name=persist]'),until=$('[name=displayUntil]'),level=$('[name=level]');
    const open=async title=>$('.up-row').filter({hasText:title}).click();
    const fresh=async(title,mode)=>{
      await act('new');
      assert(await persist.isHidden());
      await $('#up-title').fill(title); await $('#up-body').fill('测试持续提醒和到期行为');
      await $('#up-target').selectOption('collection');
      await level.selectOption(mode);
      assert.equal(await persist.isVisible(),mode!=='B');
      assert(!await persist.isChecked());
    };
    admin.on('dialog',d=>d.accept());
    await admin.goto(root+'?role=admin#/admin/updates');
    await $('#up-title').waitFor();
    await fresh(title1,'S');
    await persist.check(); await persist.uncheck(); await persist.check();
    await act('save');
    assert.match(await until.evaluate(el=>el.validationMessage),/截止/);
    await until.fill(localTime(Date.now()-60000)); await act('publish');
    assert.match(await until.evaluate(el=>el.validationMessage),/晚于当前/);
    await until.fill(localTime(Date.now()+60000)); await act('plan'); await act('schedule');
    assert.match(await until.evaluate(el=>el.validationMessage),/晚于预约/);
    const first=localTime(Date.now()+1200000);
    await until.fill(first);
    await act('preview');
    assert((await $('.ua-large').innerText()).includes(first.replace('T',' ').slice(0,16)));
    await act('close');
    const pop=admin.waitForEvent('popup');
    await act('home');
    const preview=await pop;
    await urgent(preview).waitFor();
    assert.equal(await urgent(preview).locator('[data-wu=home_close]').count(),0);
    await urgent(preview).locator('a').click();
    await preview.locator('#wbUpdates .wu-card h2').filter({hasText:title1}).waitFor();
    await preview.evaluate(()=>{location.hash='#/home';});
    await urgent(preview).waitFor(); assert(await badge(preview).isHidden());
    await preview.close();
    assert(!(await publicRows()).some(r=>r.title===title1));
    await act('save','已保存'); await admin.reload(); await open(title1);
    assert(await persist.isChecked());
    assert.equal(Date.parse(await until.inputValue()+'+08:00'),Date.parse(first+'+08:00'));
    assert(await $('[name=release]').inputValue(),'保存草稿时需保留计划开始时间');
    await act('schedule','已预约');
    assert(await until.isDisabled()); await act('cancel','已取消');
    assert(await persist.isChecked()); await act('now');await act('publish','已发布');
    assert.equal((await publicRows(true))[0].displayUntil,Date.parse(first+'+08:00'));
    const player=await ctx.newPage(), reader=await ctx.newPage();
    const impressions=[];
    player.on('request',r=>{
      if(r.url()===root+'api/track'&&r.postDataJSON().event==='update_home_persist')impressions.push(r.postDataJSON());
    });
    for(const p of [player,reader]){
      await p.goto(root+'?role=guest#/home');
      await urgent(p).filter({hasText:title1}).waitFor();
      assert(await badge(p).isVisible());
      assert((await urgent(p).innerText()).includes('北京时间'));
      assert.equal(await urgent(p).locator('[data-wu=home_close]').count(),0);
    }
    await fresh(after,'A'); await act('publish','已发布');
    assert.equal((await publicRows(true))[0].title,title1);
    assert.equal((await publicRows())[0].title,title1);
    await urgent(reader).locator('a').filter({hasText:title1}).click();
    await reader.locator('#wbUpdates .wu-card h2').filter({hasText:title1}).waitFor();
    await badge(player).filter({hasText:'新'}).waitFor(); assert(await urgent(player).isVisible());
    await reader.evaluate(()=>{location.hash='#/home';});
    await urgent(reader).waitFor(); await reader.reload(); await urgent(reader).waitFor();
    assert.equal(await badge(reader).innerText(),'新');
    await reader.close();

    await fresh(title2,'S'); await persist.check();
    const fire=Date.now()+5500;
    await until.fill(localTime(fire+9200));
    await act('plan'); await $('[name=release]').fill(localTime(fire)); await act('schedule','已预约');
    assert.equal((await publicRows(true))[0].title,title1);
    assert(!(await publicRows()).some(row=>row.title===title2));
    await urgent(player).filter({hasText:title2}).waitFor();
    assert(await badge(player).isVisible());
    assert.equal((await publicRows())[0].title,title2);
    const other=await context(390,3*86400000);
    const guest=await other.newPage();
    await guest.goto(root+'?role=guest#/home');
    await urgent(guest).filter({hasText:title2}).waitFor();
    assert(await urgent(guest).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert(await badge(guest).isVisible());
    // The timed reminder stays visible after reading. An expired newer issue must not revive an older untimed one.
    await urgent(player).locator('a').filter({hasText:title2}).waitFor({state:'hidden',timeout:16000});
    await urgent(player).filter({hasText:title1}).waitFor();
    await urgent(guest).filter({hasText:title1}).waitFor();
    assert(await badge(player).isHidden()); assert(await badge(guest).isVisible());
    assert.equal(await badge(guest).innerText(),'重要');
    assert.equal(impressions.length,2);
    assert((await publicRows()).some(r=>r.title===title2));
    await other.close();
    await open(title2); await act('withdraw','已撤回'); await act('delete','已删除');
    await open(title1); await act('withdraw','已撤回'); await act('delete','已删除');
    await player.locator('#wbFeature').filter({hasText:after}).waitFor();
    assert(await urgent(player).isHidden()); assert.equal(await badge(player).innerText(),'新');
    await player.locator('#wbFeature a').click();
    await player.locator('#wbUpdates .wu-card h2').filter({hasText:after}).waitFor();
    await open(after); await act('withdraw','已撤回'); await act('delete','已删除');
    await player.close();

    // No older banner should replace an expired latest reminder. Keep its public body.
    await fresh(title2,'S'); await persist.check();
    await until.fill(localTime(Date.now()+6400)); await act('publish','已发布');
    const unread=await ctx.newPage(); await unread.goto(root+'?role=guest#/home');
    await urgent(unread).filter({hasText:title2}).waitFor(); assert(await badge(unread).isVisible());
    await urgent(unread).waitFor({state:'hidden'});
    assert(await badge(unread).isHidden());
    assert.deepEqual(await publicRows(true),[]);
    await unread.locator('#wbUpdateLink').click();
    await unread.locator('#wbUpdates .wu-card h2').filter({hasText:title2}).waitFor();
    await act('withdraw','已撤回'); await act('delete','已删除');
    const hits=(await events()).slice(start);
    assert.equal(hits.filter(x=>x.event==='update_admin_persist'&&x.page==='index:update-admin').length,5);
    assert.equal(hits.filter(x=>x.event==='update_home_s').length,0);
    assert(hits.some(x=>x.event==='update_home_persist'&&x.page==='index:home'));
    assert.deepEqual(errors,[]);
    console.log('PASS urgent preview, persistence, old and new leads, two readers, schedule, clock skew, expiry, withdrawal, metrics');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error.stack);process.exitCode=1;});
