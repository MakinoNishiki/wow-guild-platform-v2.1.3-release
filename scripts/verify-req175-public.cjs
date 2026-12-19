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
    await context.route('**/api/portal/home', route => route.fulfill({json:{modules:['fonts','trial'],banners:[]}}));
    const page = await context.newPage();
    let resumeScript;
    const scriptGate = new Promise(resolve => { resumeScript = resolve; });
    await page.route('**/trial/story.js*', async route => {
      await scriptGate;
      await route.continue();
    });
    await page.goto(origin+'/trial/', {waitUntil:'commit'});
    await page.locator('#begin-story').waitFor();
    assert.equal(await page.locator('#begin-story').isDisabled(),true);
    assert.equal(await page.locator('#traveler-name').isDisabled(),true);
    resumeScript();
    await page.waitForFunction(()=>!document.querySelector('#begin-story').disabled);
    await page.unroute('**/trial/story.js*');
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    const trial = page.locator('#homeModules > [data-home-module="trial"]');
    await trial.waitFor();
    assert.equal(await page.locator('#homeModules > :first-child').getAttribute('data-home-module'),'fonts');
    await trial.click();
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
    await page.getByRole('heading',{name:'出门前的两盏灯'}).waitFor();
    await page.getByRole('button',{name:'回到序幕'}).click();
    assert.equal(await traveler.inputValue(),name);
    await page.getByRole('button',{name:'跟上车队'}).click();
    const {steps} = require('../test/req175-v2/v1-fixed.json').paladin_protection;
    let bridgeGreeting = false;
    while (await page.locator('#paper').getAttribute('data-view') === 'act') {
      const question = Number(await page.locator('#paper').getAttribute('data-question'));
      const options = page.locator('.answers button');
      if (question === 9) {
        await page.getByText(name + '，药拿回来了！',{exact:false}).waitFor();
        bridgeGreeting = true;
      }
      assert.equal(await options.count(),4);
      await options.nth(question <= 12 ? steps[question-1].index-1 : 0).click();
      if (question === 4) {
        await page.getByRole('heading',{name:'被扯断的哨绳'}).waitFor();
        await page.getByRole('button',{name:'跟着车辙往木桥走'}).click();
      }
    }
    assert.ok(bridgeGreeting);
    await page.getByRole('button',{name:'只看故事推荐'}).click();
    const guard = page.getByText('圣骑士 · 防护',{exact:true}).and(page.locator('.v2-candidate > summary'));
    await guard.click();
    await guard.locator('..').getByRole('button',{name:'分享这本手记'}).click();
    assert.equal(await page.locator('#identity').isVisible(),false);
    assert.equal(await page.getByRole('button',{name:'存入我的档案'}).count(),0);
    const signature = page.getByLabel('昵称（选填）');
    assert.equal(await signature.inputValue(),name);
    await signature.fill('');
    const invitation = page.getByRole('textbox',{name:'群聊邀请文案和链接'});
    const inviteUrl = async () => (await invitation.inputValue()).split('\n').at(-1);
    assert.equal(new URL(await inviteUrl()).hash,'#s=paladin_protection');
    await signature.fill('雾路来客');
    const url = await inviteUrl();
    const shared = new URL(url);
    assert.equal(shared.origin + shared.pathname,'https://wow.ddctl.com/trial/');
    assert.deepEqual([...new URLSearchParams(shared.hash.slice(1))],[['s','paladin_protection'],['n','雾路来客']]);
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
      window.__wbTrackTestSink = row => window.reviewVisits.push(row);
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
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    assert.equal(await mobile.getByRole('textbox',{name:'你的称呼（选填）'}).inputValue(),'');
    await mobile.getByRole('button',{name:'跟上车队'}).click();
    await mobile.getByRole('heading',{name:'出门前的两盏灯'}).waitFor();
    assert.equal(await mobile.evaluate(()=>window.reviewVisits.length),1);
    await mobile.goto(shared.origin+'/trial/?utm_source=qq#s=unknown');
    await mobile.waitForFunction(()=>window.reviewVisits.length===1);
    assert.deepEqual((await mobile.evaluate(()=>Promise.all(window.reviewVisits)))[0].props,{utm_source:'qq'});
    await mobile.evaluate(()=>{location.hash='s=warrior_arms';});
    await mobile.getByText('战士 · 武器',{exact:true}).first().waitFor();
    await mobile.waitForFunction(()=>window.reviewVisits.length===2);
    assert.deepEqual((await mobile.evaluate(()=>Promise.all(window.reviewVisits)))[1].props,{entry:'trial_invite',utm_source:'qq'});
    console.log('PASS 职业测试排在第二张、米拉问名与桥上称呼、返回序幕、署名继承与清空、重玩、署名 PNG、手机收件人匿名开局',url);
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
