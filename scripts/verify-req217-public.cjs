const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const pages = require('../js/publicSearchPages.js');
const origin = process.env.WB_REVIEW_URL || 'http://127.0.0.1:56817';
const publicOrigin = 'https://wow.ddctl.com';
const headings = {lootdrop:'副本掉落', sets:'套装一览', home:'魔兽管家', decor:'魔兽世界家宅家具图鉴', rankings:'排行榜', fonts:'国服字体管理器', tactics:'乌拉特克战术规划器', trial:'雾中的车辙'};

async function verifyHeading(page, title) {
  await page.getByRole('heading', {level:1, name:title, exact:true}).waitFor();
  assert.equal(await page.locator('h1').count(), 1, title + ' 的源码与当前视图应共用一个主标题');
  assert.deepEqual(await page.locator('img:not([alt])').evaluateAll(images => images.map(img => img.src)), []);
}

async function verify() {
  const sitemap = await fetch(origin + '/sitemap.xml');
  assert.equal(sitemap.status, 200);
  const urls = Array.from((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);
  assert.deepEqual(urls, [...Object.values(pages).map(page => publicOrigin + page.path), publicOrigin + '/blue-news/']);
  assert.match(await (await fetch(origin + '/robots.txt')).text(), /Sitemap: https:\/\/wow\.ddctl\.com\/sitemap\.xml/);
  const redirect = await fetch(origin + '/font-manager?from=test', {redirect:'manual'});
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), '/font-manager/?from=test');
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const staticPage = await browser.newPage({javaScriptEnabled:false});
    for (const [key, info] of Object.entries(pages)) {
      const response = await staticPage.goto(origin + info.path);
      assert.equal(response.status(), 200);
      assert.equal(await staticPage.title(), info.title);
      assert.equal(await staticPage.locator('meta[name="description"]').getAttribute('content'), info.description);
      assert.equal(await staticPage.locator('link[rel="canonical"]').getAttribute('href'), publicOrigin + info.path);
      const mainTitle = info.route ? '#page-' + (key==='sets'?'lootdrop':key) + '.page.active h1' : 'h1';
      assert.ok(await staticPage.locator(mainTitle).isVisible(), key);
      await verifyHeading(staticPage, headings[key]);
      if (key === 'home') {
        const intro = staticPage.locator('#page-home .home-hero-sub');
        const beforeAuth = await intro.evaluate(element =>
          Boolean(element.compareDocumentPosition(document.getElementById('authOverlay')) & Node.DOCUMENT_POSITION_FOLLOWING));
        assert.ok(beforeAuth, '首页产品介绍应先于登录表单出现在源码');
        assert.equal(await intro.locator('a[href="/raid-planner/"]').getAttribute('href'), pages.tactics.path);
        assert.match(await intro.innerText(), /装备心愿单.*公会大厅.*家宅图鉴/s);
        assert.match(info.description, /查副本掉落.*官方蓝帖.*职业与专精测试/);
        assert.match(await intro.innerText(), /官方蓝帖.*时光徽章.*职业测试/);
      }
    }
    const page = await browser.newPage();
    await page.route('**/api/portal/home', route => route.fulfill({json:{modules:['fonts','planner','drops','news','trial','ranks'],banners:[]}}));
    // Chrome 不向自动化工具暴露 Blob beacon 的消息体，在浏览器中读取隔离测试事件。
    await page.addInitScript(() => {
      window.testVisits = [];
      window.__wbTrackTestSink = row => window.testVisits.push(row);
      navigator.sendBeacon = (url, blob) => {
        if (url === '/api/track') window.testVisits.push(blob.text().then(JSON.parse));
        return true;
      };
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    await verifyHeading(page, headings.home);
    await page.locator('#homeModules a[href="/raid-planner/"]').first().click();
    await verifyHeading(page, headings.tactics);
    await page.getByRole('link', {name:'返回魔兽管家首页'}).click();
    await page.locator('#iaLoginBtn').click();
    await page.locator('#authLoginForm').getByText('立即注册').click();
    await page.locator('#authRegisterForm').getByRole('button', {name:'返回登录'}).click();
    assert.ok(await page.locator('#authEmail').isVisible());
    await page.reload();
    await verifyHeading(page, headings.home);
    await page.locator('#homeModules').waitFor();
    for (const key of ['trial','fonts','planner','drops','news','ranks']) {
      assert.ok(await page.locator('#homeModules a[data-home-module="'+key+'"]').isVisible(), key);
    }
    await page.locator('#feedbackBtn').click();
    await page.getByRole('img', {name:'魔兽管家用户群 QQ 群二维码'}).waitFor();
    await page.locator('#feedbackBtn').click();
    await page.locator('#homeModules [data-home-module="drops"]').click();
    await verifyHeading(page, '副本掉落');
    await page.waitForURL(origin + pages.lootdrop.path);
    await page.locator('[data-ia-tab="home"]').click();
    await page.locator('[data-ia-tab="personal"]').click();
    await verifyHeading(page, '个人档案');
    await page.goto(origin + '/#/house/decor');
    await page.waitForURL(origin + pages.decor.path);
    await verifyHeading(page, headings.decor);
    await page.locator('[data-ia-tab="home"]').click();
    await page.locator('#homeModules [data-home-module="ranks"]').click();
    await page.waitForURL(origin + pages.rankings.path);
    await verifyHeading(page, headings.rankings);
    await page.locator('#rbPvp').click();
    await page.waitForURL(/#\/rankings\/pvp\/2v2$/);
    await verifyHeading(page, headings.rankings);
    await page.goBack();
    await page.waitForURL(origin + pages.rankings.path);
    await page.goBack();
    await page.waitForURL(origin + '/#/home');
    await page.goBack();
    await page.waitForURL(origin + pages.decor.path);
    assert.ok(await page.locator('#page-decor.page.active').isVisible());
    await verifyHeading(page, headings.decor);
    await page.goForward();
    await page.waitForURL(origin + '/#/home');
    await page.goForward();
    await page.waitForURL(origin + pages.rankings.path);
    assert.ok(await page.locator('#page-rankings.page.active').isVisible());
    await verifyHeading(page, headings.rankings);
    await page.locator('[data-ia-tab="home"]').click();
    await page.locator('#homeModules a[href="/font-manager/"]').click();
    await page.locator('#pickGame').waitFor({state:'visible'});
    await page.locator('#pickFonts').waitFor({state:'visible'});
    await verifyHeading(page, headings.fonts);
    await page.waitForFunction(() => window.testVisits.length > 0);
    const fontVisits = await page.evaluate(async () => (await Promise.all(window.testVisits)).map(e => [e.page, e.event]));
    assert.deepEqual(fontVisits, [['index:font-manager', 'page_view']]);
    await page.getByRole('link', {name:'更新日志'}).click();
    await page.locator('#page-changelog.page.active').waitFor();
    await verifyHeading(page, '更新日志');
    const cards = page.locator('#changelogTimeline .changelog-item');
    assert.equal(await page.locator('#appVersion').textContent(), await cards.first().locator('.changelog-version').textContent());
    assert.equal(await page.locator('#latestChangeDate').getAttribute('datetime'), await cards.first().locator('.changelog-date').textContent());
    assert.ok(await cards.filter({hasText:'从顶部导航打开国服字体管理器'}).count());
    assert.ok(await cards.filter({hasText:'为不同游戏版本分别选字体'}).count());
    await page.locator('[data-ia-tab="home"]').click();
    await page.locator('#homeModules a[href="/font-manager/"]').click();
    await page.getByRole('link',{name:'返回魔兽管家首页'}).click();
    await page.locator('#page-home.page.active').waitFor();
    await verifyHeading(page, headings.home);
    await page.locator('#homeModules a[href="/raid-planner/"]').click();
    await page.locator('#team-empty').waitFor();
    await verifyHeading(page, headings.tactics);
    await page.waitForFunction(() => window.testVisits.length > 0);
    const plannerVisits = await page.evaluate(async () => (await Promise.all(window.testVisits)).map(e => [e.page, e.event]));
    assert.deepEqual(plannerVisits, [['index:raid-planner', 'page_view']]);
    await page.getByRole('link', {name:'返回魔兽管家首页'}).click();
    await verifyHeading(page, headings.home);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS: sitemap, unique visible headings, image alternatives, feedback QR, no-script pages, route switches, history and font navigation');
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
