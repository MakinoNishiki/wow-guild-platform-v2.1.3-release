'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

async function verify() {
  const origin = new URL(process.argv[2] || 'http://trial.localhost:54887').origin;
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const context = await browser.newContext({viewport:{width:1366,height:915}});
    await context.route('**/api/track', route => route.fulfill({status:204}));
    const page = await context.newPage();
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    const first = page.locator('#homeModules > :first-child');
    assert.equal(await first.getAttribute('data-home-module'),'trial');
    await first.click();
    await page.getByRole('heading',{name:'来，火边还有个座。'}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/trial/');
    await page.getByRole('link',{name:'返回魔兽管家首页'}).click();
    await page.locator('#page-home .home-entry-card').filter({hasText:'职业与专精测试'}).click();
    await page.getByRole('button',{name:'跟上车队'}).waitFor();
    await page.locator('.scene-camera img').evaluate(img => img.decode());
    await page.screenshot({path:path.join(os.tmpdir(),'req175-public-intro.png')});
    const traveler = page.getByRole('textbox',{name:'你的称呼（选填）'});
    const name = '阿岚$&';
    await traveler.fill('  ' + name + '  ');
    await traveler.press('Enter');
    await page.getByText('“' + name + '，咱俩坐这辆。”',{exact:false}).waitFor();
    await page.getByRole('button',{name:'回到序幕'}).click();
    assert.equal(await traveler.inputValue(),name);
    await page.getByRole('button',{name:'跟上车队'}).click();
    const {steps} = require('./verify-req175-decisions.cjs').checkRoutes().examples.find(c => c.id === 'warrior_arms');
    let bridgeGreeting = false;
    for (const [index,choice] of steps.entries()) {
      const options = page.locator('.answers button');
      if (await page.locator('#paper h2').textContent() === '药回来了，人呢') {
        await page.getByText('“' + name + '，拿到了！”',{exact:false}).waitFor();
        bridgeGreeting = true;
      }
      assert.equal(await options.count(),4);
      await options.nth(choice).click();
      if (index === 3) {
        await page.getByRole('heading',{name:'被扯断的哨绳'}).waitFor();
        await page.getByRole('button',{name:'跟着守桥人去岔路'}).click();
      }
    }
    assert.ok(bridgeGreeting);
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    assert.equal(await page.locator('#identity').isVisible(),false);
    assert.equal(await page.getByRole('button',{name:'存入我的档案'}).count(),0);
    const signature = page.getByLabel('昵称（选填）');
    assert.equal(await signature.inputValue(),name);
    await signature.fill('');
    const invitation = page.getByRole('textbox',{name:'群聊邀请文案和链接'});
    const inviteUrl = async () => (await invitation.inputValue()).split('\n').at(-1);
    assert.equal(new URL(await inviteUrl()).hash,'#s=warrior_arms');
    await signature.fill('雾路来客');
    const url = await inviteUrl();
    const shared = new URL(url);
    assert.equal(shared.origin + shared.pathname,'https://wow.ddctl.com/trial/');
    assert.deepEqual([...new URLSearchParams(shared.hash.slice(1))],[['s','warrior_arms'],['n','雾路来客']]);
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'保存 PNG'}).click();
    const file = await download;
    const png = await fs.readFile(await file.path());
    assert.equal(png.readUInt32BE(16),960);
    await file.saveAs(path.join(os.tmpdir(),'req175-public-card.png'));
    await page.getByRole('button',{name:'重走故事'}).click();
    assert.equal(await traveler.inputValue(),'');
    const visitor = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    if (origin !== shared.origin) await visitor.route(shared.origin + '/**', async route => {
      const request = new URL(route.request().url());
      await route.fulfill({response:await route.fetch({url:origin + request.pathname + request.search})});
    });
    await visitor.route('**/api/track', route => route.fulfill({status:204}));
    await visitor.addInitScript(() => {
      window.reviewVisits = [];
      navigator.sendBeacon = (url,payload) => {
        if (url === '/api/track') window.reviewVisits.push(payload.text().then(JSON.parse));
        return true;
      };
    });
    const mobile = await visitor.newPage();
    await mobile.goto(url,{waitUntil:'domcontentloaded'});
    await mobile.getByText('署名　雾路来客',{exact:true}).waitFor();
    await mobile.waitForFunction(()=>window.reviewVisits.length>0);
    const visits = await mobile.evaluate(()=>Promise.all(window.reviewVisits));
    assert.deepEqual(visits.map(v=>[v.event,v.page,v.props]),[['page_view','index:trial',{entry:'trial_invite'}]]);
    await mobile.getByRole('button',{name:/^回复，/}).click();
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    assert.equal(await mobile.getByRole('textbox',{name:'你的称呼（选填）'}).inputValue(),'');
    await mobile.getByRole('button',{name:'跟上车队'}).click();
    await mobile.getByRole('heading',{name:'出门前的两盏灯'}).waitFor();
    await mobile.getByText('“咱俩坐这辆。”',{exact:false}).waitFor();
    assert.equal(await mobile.evaluate(()=>window.reviewVisits.length),1);
    await mobile.goto(shared.origin+'/trial/?utm_source=qq#s=unknown');
    await mobile.waitForFunction(()=>window.reviewVisits.length===1);
    assert.deepEqual((await mobile.evaluate(()=>Promise.all(window.reviewVisits)))[0].props,{utm_source:'qq'});
    await mobile.evaluate(()=>{location.hash='s=warrior_arms';});
    await mobile.waitForFunction(()=>window.reviewVisits.length===2);
    assert.deepEqual((await mobile.evaluate(()=>Promise.all(window.reviewVisits)))[1].props,{entry:'trial_invite',utm_source:'qq'});
    console.log('PASS 首页首卡、米拉问名与桥上称呼、返回序幕、署名继承与清空、重玩、署名 PNG、手机收件人匿名开局',url);
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
