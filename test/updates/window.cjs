'use strict';
// Run only against the disposable loopback update replica with its isolated DB and role switcher.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const port=Number(process.argv[2]||55999);
assert([55999,56223].includes(port));
const root='http://127.0.0.1:'+port+'/';
const time=ms=>new Date(ms+28800000).toISOString().slice(0,19).replace(/:00$/,'');
const title='冲分规划器提醒 '+Date.now();
async function test(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:940},timezoneId:'America/Los_Angeles'});
  ctx.setDefaultTimeout(8000);
  await ctx.route(/^https?:/,r=>r.request().url().startsWith(root)?r.continue():r.abort());
  const errors=[];
  ctx.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
  const get=async end=>(await ctx.request.get(root+end)).json();
  const events=()=>get('__local/events'),start=(await events()).length;
  const rows=async()=> (await get('api/updates?active=1')).rows.filter(r=>r.title===title);
  const a=await ctx.newPage(),g=await ctx.newPage();
  const $=s=>a.locator(s),lines=g.locator('[data-wu=home_open]');
  const act=async(action,result)=>{
    await $('[data-do='+action+']').click();
    if(result)await $('.ua-result').filter({hasText:result}).waitFor();
  };
  a.on('dialog',d=>d.accept());
  await a.goto(root+'?role=admin#/admin/updates');
  await $('#up-title').waitFor();await act('new');
  await $('#up-title').fill(title);await $('#up-body').fill('验证同一篇公告的时间和常驻开关。');
  await $('#up-target').selectOption('keystone');
  await $('[name=level]').selectOption('A');
  const first=$('[name=release]'),last=$('[name=displayUntil]'),pin=$('[name=persist]');
  await act('plan');
  assert.match(await $('.ua-mini .wu-meta').innerText(),/预约/);
  await act('now');
  const end=Date.now()+7200000,begin=end-3600000;
  await first.fill(time(begin));await last.fill(time(begin));
  await act('schedule');assert.match(await last.evaluate(e=>e.validationMessage),/晚于/);
  await last.fill(time(end));assert(!await pin.isChecked());
  await pin.check();assert.equal(await last.inputValue(),time(end));
  await act('save','已保存');await a.reload();
  await $('.up-row').filter({hasText:title}).click();
  assert(await pin.isChecked());assert.equal(await first.inputValue(),time(begin));assert.equal(await last.inputValue(),time(end));
  await act('schedule','已预约');assert.deepEqual(await rows(),[]);
  const opening=a.waitForEvent('popup');
  await act('home');
  const preview=await opening;
  await preview.locator('[data-wu=home_open]').click();
  const meta=preview.locator('#wbUpdates .wu-card .wu-meta');
  await meta.waitFor();
  assert((await meta.innerText()).includes('预约 '+time(begin).replace('T',' ')));
  await preview.close();
  await act('cancel','已取消');await act('now');
  await g.goto(root+'?role=guest#/home');
  if(port===56223){
    // The full local fixture already contains a pinned S and two A rows.
    await g.locator('[data-wu=home_fold]').click();
    await g.locator('[data-wu=home_unfold]').waitFor();
  }
  await act('publish','已发布');
  const saved=await rows();assert.equal(saved.length,1);assert.equal(saved[0].persist,true);
  assert.equal(saved[0].displayUntil,Date.parse(time(end)+'+08:00'));
  const line=lines.filter({hasText:title});
  await line.waitFor();
  await g.locator('[data-wu=home_fold]').click();
  await g.reload();await g.locator('[data-wu=home_unfold]').waitFor();
  assert.match(await g.locator('#wbUrgent').innerText(),/条未读/);
  await g.locator('[data-wu=home_unfold]').click();
  await line.click();
  await g.locator('#wbUpdates .wu-card h2').filter({hasText:title}).waitFor();
  const link=g.locator('#wbUpdates .wu-card .wu-action');
  assert.match(await link.getAttribute('href'),/#\/rankings\/keystone\/plan$/);
  await link.click();await g.locator('#mpTarget').waitFor();
  await g.goto(root+'?role=guest#/home');await line.waitFor();
  await act('withdraw','已撤回');await line.waitFor({state:'hidden'});
  await act('delete','已删除');assert.deepEqual(await rows(),[]);
  const hits=(await events()).slice(start).map(x=>x.event);
  for(const event of ['update_admin_pin','update_admin_window','update_home_a_persist','update_home_fold','update_home_unfold','update_home_open'])assert(hits.includes(event),event);
  if(port===55999){
    // A visitor in a different browser context cannot receive the editor's local broadcasts.
    const separate=await browser.newContext({locale:'zh-CN'});
    await separate.route(/^https?:/,r=>r.request().url().startsWith(root)?r.continue():r.abort());
    const idle=await separate.newPage();
    idle.on('pageerror',err=>errors.push(err.message));
    await act('new');
    const short=title+'短期';
    await $('#up-title').fill(short);await $('#up-body').fill('跨访客验证预约开始、结束和归档。');
    await $('#up-target').selectOption('keystone');await $('[name=level]').selectOption('A');
    const at=Math.ceil((Date.now()+8500)/1000)*1000;
    await first.fill(time(at));await last.fill(time(at+5000));await act('schedule','已预约');
    const cold=idle.waitForResponse(r=>r.url()===root+'api/updates?active=1',{timeout:9000});
    await idle.goto(root+'?role=guest#/home',{waitUntil:'domcontentloaded'});
    const snapshot=await (await cold).json();
    assert.equal(snapshot.nextAt,at);assert(!JSON.stringify(snapshot).includes(short));
    const prompt=idle.locator('[data-wu=home_open]').filter({hasText:short});
    await prompt.waitFor({timeout:14000});assert(Date.now()>=at);
    await prompt.waitFor({state:'hidden',timeout:8500});assert(Date.now()>=at+5000);
    assert((await get('api/updates')).rows.some(r=>r.title===short));
    await separate.close();
    await act('withdraw','已撤回');await act('delete','已删除');
    console.log('PASS open guest window saw scheduled arrival and expiry without reload; article remained public');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS A window round trip, invalid deadline, schedule, cancel, publish, fold, specific link, direct planner, persistence, withdrawal, delete, metrics');
 } finally {await browser.close()}
}
test().catch(e=>{console.error(e.stack);process.exitCode=1});
