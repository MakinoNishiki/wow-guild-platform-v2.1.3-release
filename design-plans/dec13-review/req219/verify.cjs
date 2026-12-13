'use strict';
// 对照原页和提示评审页。只允许回环地址，临时浏览器、匿名测试名单和本机下载。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {importTeam} = require('../../../scripts/req219-browser-team-fixture.cjs');

const original = process.argv.includes('--original');
const root = 'http://127.0.0.1:' + (original ? '55853' : '55854') + '/design-plans/req219-tactics/';
const errors = [];
const saveKey = 'wb:req219:formation:1:team';
const view = (p,v) => p.locator('[data-view="'+v+'"]').click();
const role = n => '角色' + String(n).padStart(2,'0') + '-测试服';
const stored = p => p.evaluate(k=>localStorage.getItem(k),saveKey);
const snapshot = async (p,name) => {
  if (!process.env.WB_VERIFY_OUTPUT) return;
  const file = (original ? 'before-' : 'review-') + name + '.png';
  await p.screenshot({path:path.join(process.env.WB_VERIFY_OUTPUT,file)});
};
const pass = name => console.log('PASS',name);

async function open(browser,preset='team',width=1366) {
  const context=await browser.newContext({viewport:{width,height:900},permissions:['clipboard-read','clipboard-write']});
  const p=await context.newPage();
  p.setDefaultTimeout(8000);
  await context.route('**/*', r => new URL(r.request().url()).origin === new URL(root).origin ? r.continue() : r.abort());
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;
    window.drawn=[];
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      window.drawn.push(String(text));
      return draw.call(this,text,...args);
    };
  });
  await p.goto(root+'?preset='+preset+'#view-brief');
  return p;
}
async function download(p, selector, image=false) {
  const [d]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
  const data=await fs.readFile(await d.path());
  if (!image) return JSON.parse(data);
  assert.ok(d.suggestedFilename().endsWith('.png'));
  assert.equal(data.subarray(1,4).toString(),'PNG');
  assert.ok(data.readUInt32BE(16)>900 && data.readUInt32BE(20)>480);
  if(process.env.WB_VERIFY_OUTPUT) {
    const chapter=selector==='#brief-png' ? '-'+await p.inputValue('#brief-chapter') : '';
    await d.saveAs(path.join(process.env.WB_VERIFY_OUTPUT,(original?'before-':'review-')+selector.slice(1)+chapter+'.png'));
  }
  return data;
}
async function changeTime(p){
  await view(p,'raid');
  const first=p.locator('[data-impact-time="0"]');
  assert.equal(await first.inputValue(),'00:45');
  await first.fill('00:53'); await first.press('Tab');
  assert.equal(await first.inputValue(),'00:53');
}
async function checkGroups(p,first,second){
  const groups=p.locator('.brief-group');
  const names=i=>groups.nth(i).locator('li').evaluateAll(ls=>ls.map(l=>l.dataset.briefName));
  assert.ok((await names(0)).includes(role(4)));
  assert.ok((await names(1)).includes(role(2)));
  const labels=await groups.locator('h3').allTextContents();
  assert.ok(labels[0].includes(first)&&labels[1].includes(second), labels.join(','));
}
async function lock(p){
  await view(p,'formation');await p.selectOption('#fm-unit','p3');
  assert.equal(await p.inputValue('#fm-person'),role(9));
  await p.check('#fm-lock');
  await p.selectOption('#fm-side','west');
}
async function confirmLock(p,side='west') {
  await view(p,'formation'); await p.selectOption('#fm-unit','p3');
  assert.equal(await p.inputValue('#fm-person'),role(9));
  assert.ok(await p.isChecked('#fm-lock'));
  assert.equal(await p.inputValue('#fm-side'),side);
}
async function verify(browser,edge){
  const p=await open(browser);
  await importTeam(p,'brief');
  // 初次导入已生成一份待存站位，先保存才能单独判断改时的效果。
  assert.ok(await p.isEnabled('#brief-save'));
  await p.click('#brief-save');
  const firstSave=await stored(p);
  assert.ok(firstSave);
  await changeTime(p);
  await snapshot(p,'raid');
  await view(p,'brief');
  assert.ok(await p.isDisabled('#brief-save'));
  assert.equal(await stored(p),firstSave);
  if(!original) assert.match(await p.innerText('#brief-scope'),/00:53.*00:57.*00:45.*00:49/);
  await p.click('.brief-adjust summary');
  await p.selectOption('#brief-a',role(2)); await p.selectOption('#brief-b',role(4));
  await p.click('#brief-swap');
  await checkGroups(p,'00:53','00:57');
  await p.click('#brief-save');
  const msg=await p.innerText('#brief-status');
  console.log('保存回执',msg);
  assert.match(msg,original ? /本机方案已保存/ : /已保存.*站位.*受击时间/);
  await p.locator('#brief-save').evaluate(e=>e.scrollIntoView({block:'center'}));
  await snapshot(p,'brief');
  const initial=JSON.parse(await stored(p));
  assert.deepEqual(Object.keys(initial).sort(),['assigned','locks','people','template']);
  assert.equal(initial.people.length,20);
  pass('调整首击、第二击随动。仅改时保存按钮不可用，对调 02 与 04 后可保存，站位档实际包含四个字段');
  await lock(p);await p.click('#fm-save');
  const saved=JSON.parse(await stored(p));
  assert.equal(saved.locks.p3,role(9));
  const file=await download(p,'#fm-share');
  assert.deepEqual(file,{format:'wowbutler-formation-plan',version:1,roster:saved.people,template:saved.template,assigned:saved.assigned,locks:saved.locks});
  await p.locator('#fm-share').evaluate(e=>e.scrollIntoView({block:'center'}));
  await snapshot(p,'formation');
  await p.locator('#fm-files summary').click();
  const template=await download(p,'#fm-export');
  assert.deepEqual(template,saved.template);
  await download(p,'#fm-image',true);
  await view(p,'roster');
  const roster=await download(p,'#save-roster');
  assert.deepEqual(roster.roster,file.roster);
  assert.deepEqual(Object.keys(roster).sort(),['bench','format','roster','version']);
  pass('含名单方案、打法模板、出战配置均由实际下载文件核对字段；单步站位图可下载');
  await view(p,'brief'); await checkGroups(p,'00:53','00:57');
  await p.selectOption('#brief-member',role(4));await p.click('#brief-copy');
  const copy=await p.evaluate(()=>navigator.clipboard.readText());
  assert.ok(copy.includes('00:53')&&copy.includes(role(4)));
  await p.evaluate(()=>{window.drawn=[]});
  const png=await download(p,'#brief-png',true);
  const text=await p.evaluate(()=>window.drawn.join('\n'));
  assert.ok(text.includes('00:53')&&text.includes('00:57')&&text.includes(role(4)));
  pass('个人作业包含角色 04 的 00:53；首轮长图实际绘制 00:53、00:57，PNG '+png.readUInt32BE(16)+'×'+png.readUInt32BE(20));
  await p.reload();await view(p,'brief');await checkGroups(p,'00:45','00:49');
  await confirmLock(p);
  pass('Chrome 重开后对调、站位、09 的锁定保留，时间回到 00:45 / 00:49');
  const q=await open(edge,'team',1920);
  assert.equal(await stored(q),null);
  const upload=(selector,data)=>q.setInputFiles(selector,{name:'出团方案.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await upload('#team-plan-file',file);
  await q.locator('#fm-board').waitFor(); await confirmLock(q);
  assert.equal(await stored(q),null);
  const reopen=await q.context().newPage();
  await reopen.goto(root+'?preset=team#view-formation');
  await reopen.selectOption('#fm-unit','p3');
  assert.equal(await reopen.inputValue('#fm-side'),'east');
  assert.equal(await reopen.isChecked('#fm-lock'),false);
  assert.equal(await reopen.locator('#fm-person option').count()>1,true);
  await reopen.close();
  pass('空队载入含名单方案但未保存时，新页只能读到名单，不能恢复西侧和锁定');
  await q.click('#fm-save');await q.reload();await view(q,'brief');
  await checkGroups(q,'00:45','00:49');await confirmLock(q);
  pass('Edge 新浏览器载入 Chrome 的含名单文件，保存后重开保留分工与锁定，不带入改时');
  await q.locator('#fm-files summary').click();
  const beforeBad=await stored(q);
  await upload('#fm-file',{...file,assigned:{...file.assigned,p1:file.assigned.p3}});
  await q.locator('#fm-status').filter({hasText:/重复分工|不一致/}).waitFor();
  assert.equal(await stored(q),beforeBad); await confirmLock(q);
  pass('错误文件被拒绝，原站位档与锁定不变');
  q.once('dialog', dialog=>dialog.accept());
  await upload('#fm-file',file);
  await q.locator('#fm-status').filter({hasText:original ? '已载入完整出团方案' : '请点「保存本机方案」'}).waitFor();
  await confirmLock(q);
  assert.equal(await stored(q),beforeBad);
  pass('已有人选时从站位图确认载入合法文件，核对锁定与保存提示');
  const legacy=structuredClone(saved); legacy.template.version=1;
  delete legacy.template.side; // v3 才有响尾方位，旧档没有该字段。
  for(const f of Object.values(legacy.template.frames)){f.positions={};f.routes={p3:[[501,160]]};}
  legacy.template.frames.bubble.positions.p3=[500,231];
  const raw=JSON.stringify(legacy);
  await q.evaluate(([k,v])=>localStorage.setItem(k,v),[saveKey,raw]);
  await q.reload(); await q.locator('#fm-status').filter({hasText:'旧版手调落点已换算'}).waitFor();
  assert.equal(await stored(q),raw);
  await q.click('#fm-save');await q.reload();
  assert.equal(JSON.parse(await stored(q)).template.version,6);
  await confirmLock(q,'east');
  pass('旧版 v1 手摆点加载后原文不变，手动保存后为 v6，锁定仍在');
  await q.selectOption('#fm-side','west');
  await view(q,'brief');await q.selectOption('#brief-chapter','halls');
  await q.click('#brief-save');assert.equal(JSON.parse(await stored(q)).template.side,'west');
  if(!original) assert.match(await q.innerText('#brief-status'),/已保存.*受击时间/);
  await download(q,'#brief-png',true);
  pass('在双廊分工页保存站位、下载非首轮阶段长图');
  const z=await open(browser,'practice');
  await changeTime(z);
  const protect=z.locator('[data-assignee="0"]');
  await protect.selectOption({index:1});
  assert.ok(await protect.inputValue());
  await view(z,'formation');await z.click('#fm-save');
  await z.reload();await view(z,'raid');
  assert.equal(await protect.inputValue(),'');
  assert.equal(await z.inputValue('[data-impact-time="0"]'),'00:45');
  pass('演示阵容另测指定减伤：刷新恢复自动分配，与站位锁定分开');
  await view(p,'formation');
  const other=p.context();
  const second=await other.newPage();
  await second.goto(p.url()); await second.selectOption('#fm-side','east');await second.click('#fm-save');
  const newer=await stored(second);
  await p.click('#fm-save');
  await p.locator('#fm-status').filter({hasText:'另一页'}).waitFor();
  assert.equal(await stored(p),newer);
  pass('两页冲突拒绝覆盖，后保存的页面保留原进度');
  const beforeFail=await stored(second);
  await view(second,'brief');
  await second.click('.brief-adjust summary');
  await second.click('#brief-swap');
  await second.evaluate(key=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===key) throw new DOMException('测试存储空间不足','QuotaExceededError');
      return write.call(this,k,v);
    };
  },saveKey);
  await second.click('#brief-save');
  assert.equal(await stored(second),beforeFail);
  assert.ok(await second.isEnabled('#brief-save'));
  const failed=await second.innerText('#brief-status');
  assert.ok(failed && !failed.includes('已保存'),failed);
  if(!original) assert.match(failed,/失败.*导出含名单方案/);
  pass('模拟存储失败，保留原档和重试入口，未误报成功');
  if(!original) {
    const demo=await open(browser,'practice&demo=timing');
    assert.ok(!demo.url().includes('demo=timing'));
    assert.match(await demo.innerText('#brief-scope'),/00:53.*00:57.*00:45.*00:49/);
    assert.ok(await demo.isVisible('#brief-swap'));
    await demo.click('#brief-swap');await demo.click('#brief-save');
    assert.match(await demo.innerText('#brief-status'),/已保存.*受击时间/);
    assert.ok(await demo.isHidden('.scope-when-disabled'));
    await demo.reload();
    assert.ok((await demo.locator('.brief-group h3').first().innerText()).includes('00:45'));
    pass('评审直达链接只调时一次，对调保存后刷新不重放演示');
  }
  assert.deepEqual(errors,[]);
}
(async()=>{
  const chrome=await chromium.launch({channel:'chrome'});
  let edge;
  try{
    edge=await chromium.launch({channel:'msedge'});
    console.log('Chrome',chrome.version(),'Edge',edge.version());
    await verify(chrome,edge);
  }finally{await chrome.close();await edge?.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
