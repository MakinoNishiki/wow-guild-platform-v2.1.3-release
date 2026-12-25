// 先运行 node scripts/preview-loot-explorer.cjs 55882 --collection --offline。
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:' + Number(process.argv[2] || 55882);
const fs = require('node:fs');
const path = require('node:path');
const out = path.join(process.env.LOCALAPPDATA || require('node:os').tmpdir(), 'WoWButler/preview/loot-refresh/checks/req250');
const widths = [1440, 1366, 1092, 960, 809, 390, 320];

async function verifyArt() {
  const {packageArt, standardPaths} = require('./package-loot-art.cjs');
  const {directory, images} = packageArt(...standardPaths());
  const mapping = fs.readFileSync(path.join(__dirname,'resources','loot-art.caddy'), 'utf8');
  assert.ok(mapping.includes('/loot-art/' + path.basename(directory)));
  const allowed = new RegExp(mapping.match(/path_regexp wb_loot_art (\S+)/)[1]);
  const base = '/assets/loot-art/v1/';
  for (const [id, bytes] of images) {
    const url = base + id + '.png';
    assert.ok(allowed.test(url));
    const res = await fetch(origin+url,{redirect:'error'});
    assert.equal(res.status,200,url);
    assert.equal(res.headers.get('content-type'),'image/png');
    assert.ok(bytes.equals(Buffer.from(await res.arrayBuffer())),url);
  }
  assert.ok(!allowed.test(base+'manifest.json'));
  assert.equal((await fetch(origin+base+'manifest.json')).status,404);
  console.log('PASS 本机逐张核对 '+images.size+' 张副本和套装图片，资源目录与路由规则一致');
}

(async () => {
  await verifyArt();
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    fs.mkdirSync(out,{recursive:true});
    const ctx = await browser.newContext({viewport:{width:1366,height:864}});
    await ctx.route('**/*',route => new URL(route.request().url()).origin===origin
      ? route.continue() : route.abort());
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(6000);
    const q = selector => p.locator(selector);
    const tab = key => q('#dpx-sources [data-source="'+key+'"]');
    const row = id => q('#dpx-rows [data-id="'+id+'"]');
    const search = q('#dpx-search');
    const details = q('#dpx-info');
    const results = q('#dpx-rows .loot');
    const difficulty = value => q('#dpx-rewards [data-choice=difficulty]').selectOption(value);
    const screen = file => p.screenshot({path:path.join(out,file+'.png'),animations:'disabled'});
    const nav = key => q('.wb-library-nav [data-library-link="'+key+'"]');
    async function assertSection(key) {
      await (key==='sets'?q('#dpx-sets .dp-tier'):results).first().waitFor();
      assert.equal(new URL(p.url()).pathname,'/library/'+key+'/');
      assert.equal(new URL(p.url()).hash,'');
      assert.equal(await nav(key).getAttribute('aria-current'),'page');
      assert.equal(await q('#dpx-sources').isVisible(),key==='loot');
    }
    async function switchSection(key) {
      await nav(key).click();
      await p.waitForURL(origin+'/library/'+key+'/');
      await assertSection(key);
    }
    async function go(url,key='loot') {
      await p.goto(origin + url);
      await assertSection(key);
    }
    const fits = async label => {
      const issues = await p.evaluate(() => {
        const visible = Array.from(document.querySelectorAll('.dp-explorer, .dp-explorer :is(.group,.loot,.controls,.filters,.layout,.gain,#dpx-sources,.modal,#dpx-info,.cover,.choices,#dpx-options,.dp-tiers,.heading)'))
          .filter(el => el.clientWidth && !el.classList.contains('cover'));
        return visible.filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => [el.id || el.className,el.scrollWidth,el.clientWidth]).slice(0,5);
      });
      assert.deepEqual(issues, [], label+' '+JSON.stringify(issues));
    };
    const neck = async (level,value,count) => {
      assert.match(await details.innerText(),/亚基克星藏骨匣/);
      assert.match(await details.innerText(),new RegExp('物品等级 '+level));
      assert.equal(await details.locator('.fixed svg').count(),2);
      assert.equal(await details.locator('.gain .major').count(),0);
      const bars = await details.locator('.gain').evaluateAll(nodes => nodes.map(el => {
        const r = el.querySelector('rect:last-child').getBoundingClientRect();
        return [r.left,r.width,Number(el.querySelector('b').textContent)];
      }));
      assert.equal(bars.length,4);
      assert.ok(bars.every(([left,w,n]) => left===bars[0][0] && w===bars[0][1] && w>20 && n===value));
      assert.equal((await details.locator('.effect').innerText()).split('装备：').length-1,count);
      assert.equal(await row(268265).locator('.ilvl').textContent(),String(level));
    };
    await go('/#/lootdrop');
    assert.equal(await results.count(),123);
    assert.ok(await q('#dpx-reset').isDisabled());
    await screen('team');
    await search.fill('268265');
    assert.equal(await results.count(),1);
    for (const [k,l,v,c] of [['normal',302,83,2],['heroic',315,91,2],['lfr',289,76,1],['mythic',344,107,2]]) {
      await difficulty(k);
      await neck(l,v,c);
    }
    await screen('neck');
    await search.fill('268215');
    assert.equal(await details.locator('.socket').count(),0);
    assert.match(await details.innerText(),/长柄大斧/);
    await search.fill('271681');
    assert.equal(await results.count(),1);
    assert.match(await details.innerText(), /恒常冰封护符/);
    await search.fill('抛光的光木引导杖');
    assert.equal(await row(273778).count(),1);
    await search.fill('维克斯胡尔的涌流腺体');
    assert.equal(await row(270170).count(),1);
    await search.fill('999999999');
    await q('#dpx-clear').click();
    await search.fill('271878');
    await difficulty('lfr');
    await q('#dpx-more').click();
    await q('#dpx-effect').check();
    assert.equal(await results.count(),0);
    await difficulty('mythic');
    assert.equal(await results.count(),1);
    await q('#dpx-reset').click();
    await q('#dpx-curse').check();
    assert.equal(await results.count(),8);
    await difficulty('lfr');
    assert.equal(await results.count(),0);
    await q('#dpx-reset').click();
    await search.fill('仅限主手');
    assert.deepEqual((await results.evaluateAll(els=>els.map(el=>el.dataset.id))).sort(),['268209','271093']);
    await q('#dpx-reset').click();
    await q('#dpx-second input[value="精通"]').check();
    await q('#dpx-second input[value="全能"]').check();
    assert.ok(await results.count() > 1);
    assert.equal(await results.count(),await results.filter({hasText:'精通'}).filter({hasText:'全能'}).count());
    await q('#dpx-reset').click();
    await q('#dpx-role').selectOption({label:'战士'});
    await q('#dpx-spec').selectOption({label:'武器'});
    assert.ok(await results.count() > 0);
    // 披风可跨护甲类型穿戴。
    assert.equal(await results.filter({hasText:'布甲'}).filter({hasNotText:'背部'}).count(),0);
    await q('#dpx-reset').click();
    await q('#dpx-more').click();
    await search.fill('271454');
    assert.equal(await details.locator('.unlock').filter({hasText:'271454'}).count(),1);
    await switchSection('sets');
    assert.equal(await q('.dp-tiers .dp-tier').count(),40);
    await q('#dpTierClass').selectOption({label:'战士'});
    await q('#dpTierSpec').selectOption({label:'武器'});
    assert.equal(await q('.dp-tiers .dp-tier').count(),1);
    await q('.dp-tier-count').click();
    assert.equal(await q('.dp-tier-piece').count(),5);
    await q('#dpTierClass').selectOption({label:'圣骑士'});
    assert.equal(await q('.dp-tiers .dp-tier').count(),3);
    await switchSection('loot');
    assert.equal(await search.inputValue(),'');
    assert.equal(await results.count(),123);
    await go('/data.html?view=sets','sets');
    await go('/?view=sets#/lootdrop','sets');
    console.log('PASS 团本四档、双孔、异名、新副手、按档筛特效、职业专精、套装部件和筛选');
    await go('/data.html?item=273793');
    assert.deepEqual(await details.locator('.gain b').allTextContents(),['47','37']);
    assert.equal(await details.locator('.major').count(),1);
    const width = await details.locator('.gain rect:last-child').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
    assert.ok(Math.abs(width[1]/width[0] - 37/47)<0.001);
    await q('#dpx-rewards [data-choice=level]').selectOption('10');
    assert.match(await details.innerText(),/物品等级 311/);
    await q('#dpx-rewards [data-choice=reward]').selectOption('vault');
    assert.match(await details.innerText(),/物品等级 318/);
    assert.match(await details.innerText(),/推算/);
    await screen('vault');
    await q('#dpx-season').selectOption({index:1});
    assert.equal(await results.count(),204);
    assert.equal(await q('#dpx-rewards select').count(),0);
    assert.equal(await q('#dpx-rows .ilvl').count(),0);
    await tab('raid').click();
    assert.equal(await results.count(),104);
    assert.equal(await details.locator('.gain').count(),0);
    await go('/?item=281056&difficulty=heroic#/team/lootdrop');
    const appearance = q('#dpx-appearance');
    await appearance.waitFor();
    assert.equal(await appearance.getAttribute('href'),'/library/collection/#/item/281056/311706');
    const next = p.waitForEvent('popup');
    await appearance.click();
    const pop = await next;
    await pop.waitForURL(origin+'/library/collection/#/item/281056/311706');
    await pop.getByText('圣洁骑士的凰刃',{exact:true}).first().waitFor();
    await pop.close();
    assert.equal(await q('#dpx-rewards [data-choice=difficulty]').inputValue(),'heroic');
    await q('#dpx-reset').click();
    for (const key of ['normal','lfr','heroic','mythic']) {
      await difficulty(key);
      const matched = await p.evaluate(async () => {
        const catalog = await fetch('/collection/catalog.json').then(r=>r.json());
        const level = document.querySelector('#dpx-rewards select').selectedOptions[0].textContent.replace('难度','');
        const matched = [];
        for(const x of catalog.items.filter(x=>x.season==='S2')) {
          const row = document.querySelector('#dpx-rows [data-id="'+x.id+'"]');
          const variant = x.variants.find(v=>v.difficulty===level && (v.glb || v.tryOn) && v.source);
          if (!row || !variant) continue;
          row.click();
          const a = document.querySelector('#dpx-appearance');
          if (a.hidden || a.getAttribute('href')!=='/library/collection/#/item/'+x.id+'/'+variant.source)
            throw Error('图鉴跳转不匹配 '+x.id+' '+level);
          matched.push(x.raid);
        }
        return matched;
      });
      assert.equal(matched.length,75);
      assert.deepEqual(new Set(matched),new Set(['基希克斯破封','烈毒之渊','潮缚石窟']));
    }
    console.log('PASS 旧地址、宝库、S1、英雄凰刃图鉴新页和 3 个团本 300 款跳转');

    await go('/#/lootdrop');
    await q('#dpx-instances button').first().hover();
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(()=>document.activeElement.matches(':focus-visible')));
    const firstBoss = q('#dpx-rows [data-group]').first();
    const id = await results.first().getAttribute('data-id');
    await firstBoss.click();
    assert.ok(!await row(id).isVisible());
    await search.fill(id);
    assert.ok(await row(id).isVisible());
    await search.fill('');
    assert.ok(!await row(id).isVisible());
    await p.setViewportSize({width:390,height:800});
    await go('/?item='+id+'#/lootdrop');
    await q('#dpx-sheet.show').waitFor();
    await p.keyboard.press('Escape');
    await q('#dpx-sheet.show').waitFor({state:'hidden'});
    assert.ok(await row(id).isVisible());
    await p.evaluate(()=>sessionStorage.removeItem('dp23:collapsed'));
    for (const width of widths) {
      await p.setViewportSize({width,height:864});
      await go('/?width='+width+'#/lootdrop');
      await fits(width+' raid');
      await switchSection('sets');
      await fits(width+' sets');
      await switchSection('loot');
      await tab('dungeon').click();
      await q('#dpx-rewards [data-choice=level]').selectOption('10');
      await q('#dpx-rewards [data-choice=reward]').selectOption('vault');
      await fits(width+' vault');
      await q('#dpx-more').click();
      await fits(width+' options');
      await q('#dpx-more').click();
      await search.fill('268265');
      await row(268265).click();
      await neck(344,107,2);
      await fits(width+' neck');
      if(width<=920) {
        await q('#dpx-sheet [data-choice=difficulty]').selectOption('normal');
        await neck(302,83,2);
        await screen('detail-'+width);
        await q('#dpx-close').click();
        assert.equal(await q('#dpx-rewards [data-choice=difficulty]').inputValue(),'normal');
        assert.equal(await search.inputValue(),'268265');
      }
    }
    console.log('PASS 折叠直达与搜索、选中、键盘、展开、关闭、7 档视口');
    await p.setViewportSize({width:1366,height:864});
    await go('/#/lootdrop');
    await tab('dungeon').click();
    await q('#dpx-rewards [data-choice=level]').selectOption('8');
    await q('#dpx-rewards [data-choice=reward]').selectOption('vault');
    await q('#dpx-slot').selectOption('饰品');
    const pick = results.nth(10);
    await pick.click();
    const selectedId = await pick.getAttribute('data-id');
    const previousY = await p.evaluate(()=>scrollY);
    assert.ok(previousY>0);
    await p.evaluate(()=>window.iaSwitchTab('home'));
    await q('#page-home.active').waitFor();
    // 后退恢复大秘境深链与浏览位置。主动点击首页卡片则使用卡片指定的团队入口。
    await p.goBack();
    await assertSection('loot');
    assert.equal(new URL(p.url()).searchParams.get('view'),'dungeon');
    await p.waitForFunction(y=>Math.abs(scrollY-y)<2,previousY);
    assert.equal(await q('#dpx-slot').inputValue(),'饰品');
    assert.equal(await q('#dpx-rewards [data-choice=level]').inputValue(),'8');
    assert.equal(await q('#dpx-rewards [data-choice=reward]').inputValue(),'vault');
    assert.equal(await pick.getAttribute('data-id'),selectedId);
    assert.equal(await pick.getAttribute('aria-pressed'),'true');
    const rpc = '**/rpc/get_public_loot_detail';
    let reads = 0;
    await p.route(rpc, route => {reads++;return route.fulfill({status:503,body:'Unavailable'});});
    await p.evaluate(()=>window.DPLootDrop.activate());
    assert.equal(reads,0);
    await p.evaluate(()=>{window.__dpLootDirty=true;window.DPLootDrop.activate();window.DPLootDrop.activate();});
    await p.waitForTimeout(500);
    assert.equal(reads,1);
    assert.equal(await p.evaluate(()=>window.__dpLootDirty),true);
    assert.equal(await pick.getAttribute('data-id'),selectedId);
    await p.unroute(rpc);
    await p.evaluate(()=>window.DPLootDrop.activate());
    await p.waitForFunction(()=>window.__dpLootDirty===false);
    assert.equal(await pick.getAttribute('data-id'),selectedId);
    assert.equal(await q('#dpx-rewards [data-choice=reward]').inputValue(),'vault');
    await p.evaluate(()=>window.iaSwitchTab('home'));
    await q('#page-home.active').waitFor();
    const homeCard = q('#homeModules [data-home-module="drops"]');
    assert.equal(await homeCard.getAttribute('href'),'/library/loot/');
    await homeCard.click();
    await assertSection('loot');
    assert.equal(p.url(),origin+'/library/loot/');
    assert.equal(await tab('raid').getAttribute('aria-pressed'),'true');
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await p.route(rpc, async route => {
      await pending;
      await route.fulfill({status:503,body:'Unavailable'});
    });
    await p.goto(origin+'/?network=offline#/lootdrop',{waitUntil:'domcontentloaded'});
    await q('#dpMain .dp-loading').waitFor();
    release();
    await q('#dpMain .dp-error button').waitFor();
    await p.unroute(rpc);
    await p.route('**/assets/icons/items/**',route=>route.fulfill({status:404,body:''}));
    await p.route('**/collection/catalog.json',route=>route.fulfill({status:503,body:''}));
    await q('#dpMain .dp-error button').click();
    await results.first().waitFor();
    await search.fill('281056');
    await q('#dpx-info .icon small').waitFor();
    assert.ok(!await q('#dpx-appearance').isVisible());
    assert.match(await details.innerText(),/圣洁骑士/);
    await p.unroute('**/assets/icons/items/**');
    await p.unroute('**/collection/catalog.json');
    await p.route(rpc, async route => {
      const res=await route.fetch();
      const data=await res.json();
      data.find(x=>Number(x.official_item_id)===268265).item_name='测试装备'.repeat(35)+'<img src=x onerror=alert(1)>';
      await route.fulfill({json:data});
    });
    await go('/?item=268265#/lootdrop');
    await fits('long name');
    assert.equal(await q('#dpx-info img[src=x]').count(),0);
    await p.unroute(rpc);
    await go('/?lootView=classic#/lootdrop');
    assert.equal(await q('#dpMain .dp-item-name').count(),0);
    assert.equal(await q('.dp-explorer').count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS 切页位置、刷新与失败重试、长文本、图片与图鉴失效、旧版链接直达新版；证据 '+out);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e); process.exitCode=1;});
