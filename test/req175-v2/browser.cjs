'use strict';
const {chromium,devices} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {PNG} = require('pngjs');
const decode = require('jsqr');
const url = new URL(process.argv[2] || 'http://127.0.0.1:55175/design-plans/req175-trial/v2-preview.html');
const coverage=new Set(),errors=[],external=[];
const seenBranches=new Set();
const fixtures=require('./v1-fixed.json');
function button(page,name) {return page.getByRole('button',{name,exact:true});}
async function walk(page, choices, name='', atPrologue=false) {
  if (!atPrologue) await page.goto(url.href);
  await page.locator('#traveler-name').fill(name);
  await page.locator('#begin-story').click();
  const sequence=[];
  while (await page.locator('#paper').getAttribute('data-view')==='act') {
    const q=Number(await page.locator('#paper').getAttribute('data-question'));
    sequence.push(q);
    const c=choices[q]??0;
    const text=await page.locator('#paper').innerText();
    const selection=n=>choices[n]??0;
    if(q===6) assert.ok(text.includes(['转到车尾','放下灯','老人坐稳了','赶到车尾'][selection(5)]));
    if(q===7 && selection(6)===2) assert.ok(text.includes('抽出毯卷'));
    if(q===8) assert.ok(text.includes(['没伤的那只手','从踏板跳下来','从栏边挤了过去','叫来的两人'][selection(7)]));
    if(q===9 && selection(7)===3) assert.ok(text.includes('守在出口的两人'));
    if(q===9 && selection(8)===2) assert.ok(text.includes('伙计自己压住袖口'));
    if(q===12) assert.ok(text.includes(['指路的伙计','替他挡过一下','包好的手','看见你赶开'][selection(9)]));
    if(q>=16) assert.ok(text.includes(['认过的三道刻痕','迟送的单子','湿靴','药瓶底留下的圆印'][selection(3)]));
    if(q===10 && choices.expectHow) assert.ok((await page.locator('#paper').innerText()).includes('车尾的踏板还在晃'));
    const candidates=page.locator('.answers > button');
    assert.equal(await candidates.count(),4);
    if(q===3) {
      const reduce=await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
      if(reduce) assert.equal(await page.locator('.turn-veil').count(),0);
      else assert.ok(await page.locator('.turn-veil.turn-ink').count()>0);
    }
    assert.ok(!(await page.locator('#paper').innerText()).match(/〔|\{称呼\}|undefined/));
    coverage.add(q+':'+c);
    await candidates.nth(c).click();
    if (q===4) {
      await page.getByRole('heading',{name:'被扯断的哨绳'}).waitFor();
      await button(page,'跟着车辙往木桥走').click();
    }
  }
  assert.equal(await page.locator('#paper').getAttribute('data-view'),'portrait');
  assert.equal(await page.locator('.diary li').count(),sequence.length);
  assert.equal(await page.locator('.spec-guide,.share-panel').count(),0);
  seenBranches.add(sequence.slice(-2).join('-'));
  return sequence;
}
async function explore(page,values) {
  await button(page,'探索玩法偏好').click();
  for (const v of values) await page.locator('.answers button').nth(v).click();
  assert.equal(await page.locator('#paper').getAttribute('data-view'),'shelf');
}
async function checkVisibleResults(page, expected) {
  const names = page.locator('.v2-candidate > summary');
  assert.deepEqual((await names.allTextContents()).sort(), [...expected].sort());
  assert.equal(await page.locator('.v2-candidate > summary:visible').count(),expected.length);
  assert.equal(await page.locator('.v2-sharing').count(),1);
  const first = await names.first().boundingBox();
  assert.ok(first && first.y >= 0 && first.y < page.viewportSize().height,'首个推荐应在首屏可见');
}
function candidate(page,name) {
  return page.getByText(name,{exact:true}).and(page.locator('.v2-candidate > summary')).locator('..');
}
async function expectedNames(page,route,choices,prefs=[]) {
  return page.evaluate(({route,choices,prefs})=>{
    const log=route.map(q=>({q,c:choices[q]??0}));
    return TravelModel.analyze(log,prefs).groups.flatMap(g=>g.candidates.map(row=>{
      const book=endings.get(row.profile.id);
      return book.job+' · '+book.spec;
    }));
  },{route,choices,prefs});
}
async function test() {
  const browser=await chromium.launch({channel:'chrome'});
  const observe=page=>{
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if (/^https?:/.test(r.url())&&!r.url().startsWith(url.origin+'/')) external.push(r.url());});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url());});
  };
  try {
    const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce',acceptDownloads:true,
      permissions:['clipboard-read','clipboard-write']});
    const page=await context.newPage();observe(page);
    const values=ballot=>Object.fromEntries(ballot.steps.slice(0,12).map((a,i)=>[i+1,a.index-1]));
    const protection=await walk(page,values(fixtures.paladin_protection),'战战子');
    const roster=await page.evaluate(()=>travelProfiles.map(p=>{
      const book=endings.get(p.id);
      const guide=specializationGuide(book);
      return {...p,name:book.job+' · '+book.spec,axes:guide.querySelectorAll('.radar-label').length,title:book.title};
    }));
    assert.ok(roster.length===40&&roster.every(r=>r.axes===8&&r.title));
    if(process.env.TRIAL_REVIEW_DIR) await fs.writeFile(path.join(process.env.TRIAL_REVIEW_DIR,'roster.json'),JSON.stringify(roster,null,2));
    const storyNames=await expectedNames(page,protection,values(fixtures.paladin_protection));
    await checkVisibleResults(page,storyNames);
    const guard = candidate(page,'圣骑士 · 防护');
    await guard.locator('summary').first().click();
    await guard.locator('.v2-candidate-body').waitFor();
    assert.equal(await page.locator('#paper').getAttribute('data-view'),'portrait');
    await guard.locator('summary').first().click();
    await button(page,'只看故事推荐').click();
    await checkVisibleResults(page,storyNames);
    assert.equal(await page.locator('.share-panel').count(),0);
    await button(page,'翻阅全部 40 本手记').click();
    await checkVisibleResults(page,storyNames);
    const other=roster.find(r=>!storyNames.includes(r.name));
    const catalogEntry=page.locator('.v2-group').filter({has:page.getByText(other.name,{exact:true})});
    await catalogEntry.locator('summary').click();
    await catalogEntry.getByText(other.name,{exact:true}).click();
    assert.ok((await page.locator('#paper').innerText()).includes('从全部职业手记中自行挑选'));
    await button(page,'回到全部职业手记').click();
    await button(page,'回到本次推荐').click();
    await guard.locator('summary').first().click();
    assert.equal(await guard.locator('.record').filter({hasText:'我挡在高个子和米拉之间'}).count(),1);
    await guard.getByText('八维能力与人物手记',{exact:true}).click();
    const axes=guard.locator('.radar-label');
    await axes.first().waitFor();
    assert.equal(await axes.count(),8);await axes.nth(4).click();
    assert.equal(await axes.nth(4).getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByLabel('要分享的专精').inputValue(),'');
    await guard.getByRole('button',{name:'分享这本手记'}).click();
    assert.equal(await page.locator('#paper').getAttribute('data-view'),'shelf');
    await page.locator('#trial-nickname').fill('新署名');
    await page.locator('#trial-nickname').blur();
    await page.waitForFunction(()=>document.querySelector('.png-preview')?.naturalWidth===960);
    await button(page,'复制邀请文案和链接').click();
    const invitation=await page.evaluate(()=>navigator.clipboard.readText());
    const address=invitation.split('\n').at(-1);
    assert.equal(new URL(address).pathname,url.pathname);
    assert.equal(new URLSearchParams(new URL(address).hash.slice(1)).get('n'),'新署名');
    const dl=page.waitForEvent('download');
    await button(page,'保存 PNG').click();
    const dest=path.join(os.tmpdir(),'req175-two-stage-invitation.png');
    await (await dl).saveAs(dest);
    const image=PNG.sync.read(await fs.readFile(dest));
    assert.equal(image.width,960);assert.equal(image.height,620);
    assert.equal(decode(new Uint8ClampedArray(image.data),image.width,image.height)?.data,address);
    await button(page,'复制图片').click();
    await page.getByText('图片已复制，可直接粘贴到聊天窗口。',{exact:true}).waitFor();
    const clipboardImage=await page.evaluate(async()=>{
      const items=await navigator.clipboard.read();
      const file=await items[0].getType('image/png');
      return Array.from(new Uint8Array(await file.arrayBuffer()));
    });
    const copied=PNG.sync.read(Buffer.from(clipboardImage));
    assert.equal(decode(new Uint8ClampedArray(copied.data),copied.width,copied.height)?.data,address);
    await button(page,'保存到本机书架').click();
    await button(page,'预览收件人页面').click();
    await button(page,'返回本次结果').click();
    assert.equal(await page.locator('#paper').getAttribute('data-view'),'shelf');
    assert.equal(await page.getByLabel('要分享的专精').inputValue(),'paladin_protection');
    assert.equal(await guard.getAttribute('open'),'');
    await page.reload();await button(page,'翻开本机书架').click();
    await button(page,'圣骑士 · 防护　／　新署名').click();
    assert.ok((await page.locator('.profile-card').innerText()).includes('新署名'));
    await page.goto(new URL('index.html',url).href);await page.locator('#begin-story').click();
    assert.equal(await page.locator('.answers .choice').count(),4);
    assert.equal(await page.locator('[data-two-stage]').count(),0);
    const mobile=await browser.newContext({...devices['Pixel 7'],reducedMotion:'no-preference'});
    const phone=await mobile.newPage(); observe(phone);
    await phone.goto(address);
    assert.equal(await phone.locator('.profile-card strong').textContent(),'圣骑士 · 防护');
    await button(phone,'开始我的故事').click();
    assert.equal(await phone.locator('#traveler-name').inputValue(),'');
    assert.equal(new URL(phone.url()).hash,'');
    const ret=await walk(phone,values(fixtures.paladin_retribution),'',true);
    if(process.env.TRIAL_REVIEW_DIR) await phone.screenshot({path:path.join(process.env.TRIAL_REVIEW_DIR,'portrait.png')});
    await explore(phone,[2,0,1,1,0]);
    if(process.env.TRIAL_REVIEW_DIR) await phone.screenshot({path:path.join(process.env.TRIAL_REVIEW_DIR,'shelf.png')});
    assert.equal(await phone.locator('.share-panel').count(),0);
    const exploredNames=await expectedNames(phone,ret,values(fixtures.paladin_retribution),[2,0,1,1,0]);
    await checkVisibleResults(phone,exploredNames);
    await button(phone,'翻阅全部 40 本手记').click();
    await checkVisibleResults(phone,exploredNames);
    await button(phone,'回到本次推荐').click();
    await candidate(phone,'圣骑士 · 惩戒').locator('summary').first().click();
    await button(phone,'分享测试结果').click();
    await phone.getByLabel('要分享的专精').selectOption('paladin_retribution');
    await phone.waitForFunction(()=>document.querySelector('.png-preview')?.naturalWidth===960);
    const relay=await phone.locator('.link-controls textarea').inputValue();
    assert.ok(relay.startsWith('我分享了'));
    const relayURL=new URL(relay.split('\n').at(-1));
    const relayParams=new URLSearchParams(relayURL.hash.slice(1));
    assert.ok(relayParams.has('s')&&!relayParams.has('n'));
    assert.notEqual(relayParams.get('s'),'paladin_protection');
    const third=await mobile.newPage();observe(third);
    await third.goto(relayURL.href);
    await button(third,'开始我的故事').click();
    assert.equal(await third.locator('#traveler-name').inputValue(),'');
    await third.close();
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await phone.locator('#paper').getAttribute('data-view'),'shelf');
    await button(phone,'调整玩法偏好').click();
    await phone.locator('.answers button').nth(1).click();
    await button(phone,'跳过整个探索').click();
    assert.ok((await phone.locator('#paper').innerText()).includes('这次只参考了路上的选择'));
    await checkVisibleResults(phone,await expectedNames(phone,ret,values(fixtures.paladin_retribution)));
    await button(phone,'回看冒险画像').click();await button(phone,'改最后一次选择').click();
    assert.ok([16,17].includes(Number(await phone.locator('#paper').getAttribute('data-question'))));
    await phone.setViewportSize({width:780,height:360});
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await mobile.close();
    // Each reachable base option is chosen through the reader, including all three chapel endings.
    for(let route=0;route<3;route++) for (let c=0;c<4;c++) {
      const opts=Object.fromEntries(Array.from({length:17},(_,i)=>[i+1,c]));
      opts[12]=route===0 ? (c%2?3:0) : (c%2?2:1);
      opts[3]=route===1 ? 1 : route===2 && c===1 ? 2 : c;
      if(route===1) Object.assign(opts,{5:0,6:0,7:0,8:0,9:0}); // adaptive role question
      await walk(page,opts);
    }
    // Each of the four method follow-ups also runs in the normal adaptive slot.
    for(let c=0;c<4;c++) {
      await walk(page,{5:0,6:0,7:1,8:0,9:1,10:c,expectHow:true});
      await button(page,'只看故事推荐').click();
      await button(page,'翻阅全部 40 本手记').click();
      assert.equal(await page.locator('.v2-group .answers button').count(),40);
    }
    assert.equal(coverage.size,68);
    assert.equal(seenBranches.size,3);
    // Changing a choice before the interlude really returns to the chosen scene.
    await page.goto(url.href);await page.locator('#begin-story').click();
    for(let i=0;i<4;i++) await page.locator('.answers button').first().click();
    await button(page,'返回第二幕').click();
    assert.equal(await page.locator('#paper').getAttribute('data-question'),'4');
    for(const ballot of Object.values(fixtures)) {
      const seq=ballot.steps.filter((_,i)=>i!==9).map(a=>a.index).join('');
      await page.goto(url.href+'?replay='+seq);
      assert.equal(await page.locator('#paper').getAttribute('data-view'),'portrait');
      assert.equal(await page.locator('.diary li').count(),13);
      await button(page,'从序幕亲自走一遍').click();
      assert.equal(await page.locator('#paper').getAttribute('data-view'),'prologue');
    }
    // A real eight-candidate ballot: the reader may open all eight without electing a winner.
    await page.goto(url.href+'?replay=1111214111111');
    await button(page,'只看故事推荐').click();
    const summaries=page.locator('.v2-candidate > summary');
    assert.equal(await summaries.count(),8);
    assert.equal(await page.locator('.v2-candidate[open]').count(),0);
    for(const summary of await summaries.all()) {
      await summary.click();
      await summary.locator('..').locator('.v2-candidate-body').waitFor();
    }
    assert.equal(await page.locator('.v2-candidate[open] .v2-candidate-body:visible').count(),8);
    const picker=page.getByLabel('要分享的专精');
    assert.equal(await picker.inputValue(),'');
    const options=await picker.locator('option:not([disabled])').evaluateAll(nodes=>nodes.map(n=>n.value));
    assert.equal(options.length,8);
    await picker.selectOption(options[0]);
    await picker.selectOption(options[1]);
    await page.waitForFunction(()=>document.querySelector('.png-preview')?.naturalWidth===960);
    const currentURL=new URL((await page.locator('.link-controls textarea').inputValue()).split('\n').at(-1));
    assert.equal(new URLSearchParams(currentURL.hash.slice(1)).get('s'),options[1]);
    const imageBytes=await page.locator('.png-preview').evaluate(async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
    const switched=PNG.sync.read(Buffer.from(imageBytes));
    assert.equal(decode(new Uint8ClampedArray(switched.data),switched.width,switched.height)?.data,currentURL.href);
    await summaries.first().click();
    assert.equal(await page.locator('.v2-candidate[open]').count(),7);
    assert.equal(await picker.inputValue(),options[1]);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({desktop:'1366×900 Chrome',mobile:'Pixel 7 Chromium 触屏仿真',baseOptions:coverage.size,
      routes:[...seenBranches],protection,ret,qr:'PNG 解码与剪贴板地址一致',archive:'刷新回读',errors,external},null,2));
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
