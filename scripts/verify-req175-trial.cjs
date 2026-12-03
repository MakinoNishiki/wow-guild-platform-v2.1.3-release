'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:54886/design-plans/req175-trial/index.html';

async function checkSceneCamera(page) {
  const scene = page.locator('#scene');
  await page.waitForFunction(() => !!document.querySelector('.scene-camera img').style.width);
  const box = await scene.boundingBox();
  const heading = await scene.locator('h1').boundingBox();
  const move = (x,y) => page.mouse.move(box.x + box.width*x, box.y + box.height*y);
  const settle = () => page.waitForTimeout(850);
  async function view() {
    const png = await scene.screenshot();
    return page.evaluate(async encoded => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + encoded;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d');
      context.drawImage(image,0,0,64,64);
      return Array.from(context.getImageData(0,0,64,64).data);
    },png.toString('base64'));
  }
  const sameView = (a,b) => a.every((v,i) => Math.abs(v-b[i]) <= 2);
  await move(0.5,0.5);
  await page.mouse.move(0,0);
  await settle();
  const center = await view();
  const shots = [];
  for (const [x,y] of [[0.01,0.5],[0.99,0.5],[0.5,0.01],[0.5,0.99]]) {
    await move(x,y);
    await settle();
    const shot = await view();
    assert.ok(!sameView(shot,center) && shots.every(previous => !sameView(shot,previous)));
    assert.deepEqual(await scene.locator('h1').boundingBox(),heading);
    shots.push(shot);
  }
  const leave = () => page.mouse.move(box.x + box.width + 25, box.y + box.height / 2);
  await leave();
  await settle();
  assert.ok(sameView(await view(),shots[3]),'The last composition stays visible while reading');
  await move(0.01,0.5);
  await settle();
  assert.ok(sameView(await view(),shots[0]),'Re-entering resumes the pan from the held view');
  await move(0.99,0.5);
  await leave();
  const interrupted = await view();
  assert.ok(!sameView(interrupted,shots[1]),'The camera was still travelling when the pointer left');
  await settle();
  assert.ok(sameView(await view(),interrupted),'A quick exit freezes the visible frame immediately');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(() => !document.querySelector('.scene-camera img').hasAttribute('style'));
  await settle();
  const still = await view();
  await move(0.99,0.01);
  await settle();
  assert.ok(sameView(await view(),still),'Reduced motion keeps the illustration still');
  await page.mouse.move(0,0);
  await page.emulateMedia({reducedMotion:'no-preference'});
}

async function run() {
  const browser = await chromium.launch({channel:process.env.TRIAL_BROWSER || 'msedge'});
  try {
    const ctx = await browser.newContext({permissions:['clipboard-read','clipboard-write']});
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.soundEffectsStarted = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.soundEffectsStarted++;
        return start.apply(this, args);
      };
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button',{name,exact:true});
    const choose = name => page.locator('.answers button').filter({hasText:name}).click();
    await page.goto(base);
    await page.getByRole('button',{name:'跟上车队'}).click();
    await checkSceneCamera(page);
    assert.equal(await page.getByRole('button',{name:/翻页声/}).count(),0);
    await choose('停车，卸下一箱药');
    await button('返回上一幕').click();
    const track = page.locator('#soundtrack');
    assert.ok(await track.evaluate(audio => audio.paused));
    assert.equal(await page.evaluate(() => window.soundEffectsStarted),0);
    await button('♫ 音乐关').click();
    await page.waitForFunction(() => document.querySelector('#soundtrack').currentTime > 0);
    await choose('停车，卸下一箱药');
    assert.equal(await track.evaluate(audio => audio.paused),false);
    await button('♫ 音乐开').click();
    await choose('我迎上最前面那只');
    await choose('把它带离车轴');
    await choose('等它扑空');
    await page.getByRole('heading',{name:'只剩一匹空鞍的马'}).waitFor();
    await choose('把缰绳给他');
    await page.getByText(/年轻护卫还没回来/).waitFor();
    await choose('留半扇栅门给它');
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    assert.match(await page.locator('.testimony').innerText(),/前轮边.*木栅前/s);
    assert.match(await page.locator('#paper').innerText(),/蓝绳的箱子放上柜台/);
    // Reopen a finished choice, try a different tactic and follow both readings.
    await button('返回上一步').click();
    await choose('跨到栅外');
    await page.getByRole('heading',{name:'雾里还有一辆板车'}).waitFor();
    await choose('我走车外侧');
    await page.getByRole('heading',{name:'战士 · 狂怒'}).waitFor();
    assert.match(await page.locator('.testimony').innerText(),/木栅前.*碎石坡上/s);
    assert.match(await page.locator('#paper .record').innerText(),/武器战士/);
    await button('返回上一步').click();
    await choose('借我那把木槌');
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    assert.match(await page.locator('#paper .record').innerText(),/狂怒战士/);
    await button('返回上一步').click();
    await button('回到木栅').click();
    await button('回到山路').click();
    await choose('请他留下护车');
    await page.getByText(/留下的年轻护卫抢先顶住门/).waitFor();
    await choose('把门交给护卫');
    await choose('我走车外侧');
    assert.match(await page.locator('.testimony').innerText(),/两页都留下.*武器战士.*狂怒战士/);
    await page.getByText('也看看狂怒战士',{exact:true}).click();
    const secondGuide = page.locator('.alternate-guide .spec-guide');
    assert.equal(await secondGuide.getAttribute('data-spec'),'warrior_fury');
    await secondGuide.getByRole('button',{name:/^持续，/}).click();
    assert.match(await secondGuide.locator('.axis-reading').innerText(),/持续.*5/s);
    assert.match(await page.locator('#paper > p').first().innerText(),/账上空出一行/);
    await button('返回上一步').click();
    await button('回到木栅').click();
    await choose('留半扇栅门给它');
    assert.equal(await page.locator('.diary li').count(),6);
    assert.doesNotMatch(await page.locator('.testimony').innerText(),/两页都留下|碎石坡/);
    assert.equal(await page.evaluate(() => window.soundEffectsStarted),0);
    const signature = page.getByLabel('昵称（选填）');
    const writer = '雾舟 & 林🐺';
    const link = page.getByLabel('这张手记的分享链接');
    assert.equal(await signature.inputValue(),'');
    const anonymousUrl = await link.inputValue();
    assert.equal(new URL(anonymousUrl).hash,'#s=warrior_arms');
    async function bylinePixels() {
      const img = page.locator('.png-preview:visible');
      await img.waitFor();
      return img.evaluate(async image => {
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 580; canvas.height = 44;
        canvas.getContext('2d').drawImage(image,-50,-406);
        return canvas.toDataURL();
      });
    }
    const blankPixels = await bylinePixels();
    assert.equal(await page.locator('.plate-byline').isVisible(),false);
    await signature.fill('   ');
    await signature.blur();
    assert.equal(await signature.inputValue(),'');
    assert.equal(await link.inputValue(),anonymousUrl);
    await signature.fill('一二三四五六七八九十甲乙丙');
    await signature.blur();
    assert.equal(await signature.inputValue(),'一二三四五六七八九十甲乙');
    await signature.fill(writer);
    const signedPixels = await bylinePixels();
    assert.notEqual(signedPixels,blankPixels);
    assert.equal(await page.locator('.plate-byline').innerText(),'署名　' + writer);
    await signature.fill('');
    assert.equal(await link.inputValue(),anonymousUrl);
    assert.equal(await bylinePixels(),blankPixels);
    await signature.fill(writer);
    const url = await link.inputValue();
    const params = new URLSearchParams(new URL(url).hash.slice(1));
    assert.deepEqual([...params],[['s','warrior_arms'],['n',writer]]);
    assert.ok(!/localhost|127\.0\.0\.1/.test(url));
    await page.waitForFunction(() => document.querySelector('.png-preview')?.naturalWidth === 960);
    assert.ok(await page.locator('.seal img').evaluate(img => img.complete && img.naturalWidth > 0));
    const downloading = page.waitForEvent('download');
    await button('保存 PNG').click();
    const file = await downloading;
    const png = await fs.readFile(await file.path());
    assert.equal(png.readUInt32BE(16),960);
    assert.equal(png.readUInt32BE(20),620);
    await button('复制图片').click();
    await page.getByRole('status').filter({hasText:'图片已复制'}).waitFor();
    const copied = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const img = await createImageBitmap(await item.getType('image/png'));
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = img.width; ctx.canvas.height = img.height;
      ctx.drawImage(img,0,0);
      const bytes = ctx.getImageData(0,0,img.width,img.height).data;
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      return Array.from(digest).join(',');
    });
    const expected = await page.locator('.png-preview').evaluate(async img => {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.canvas.width = img.naturalWidth; ctx.canvas.height = img.naturalHeight;
      ctx.drawImage(img,0,0);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
        ctx.getImageData(0,0,img.naturalWidth,img.naturalHeight).data))).join(',');
    });
    assert.equal(copied,expected);
    if (process.env.TRIAL_PNG_CHECK) await fs.writeFile(process.env.TRIAL_PNG_CHECK,png);
    await button('复制链接').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()),url);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'write', {configurable:true, value: async () => {
        throw new DOMException('Test denied clipboard','NotAllowedError');
      }});
    });
    await button('复制图片').click();
    await page.getByRole('status').filter({hasText:'右键上方卡图'}).waitFor();
    assert.equal(await button('保存 PNG').isEnabled(),true);
    await page.route('**/icons/specs/warrior_arms.png', route => route.fulfill({status:404,body:''}));
    await signature.fill('另一页');
    await page.getByText('手记图未生成，请刷新后重试。',{exact:true}).waitFor();
    assert.equal(await button('复制图片').isDisabled(),true);
    await page.unroute('**/icons/specs/warrior_arms.png');
    await signature.fill(writer);
    await page.waitForFunction(() => document.querySelector('.png-preview')?.naturalWidth === 960);

    await button('存入我的档案').click();
    await button('模拟登录后继续').click();
    await button('确认保存本次结果').click();
    assert.equal(await page.locator('.visitor-preview .profile-card').count(),0);
    await page.getByLabel('公开我的模拟档案').check();
    await page.getByLabel('在档案展示这张试炼卡').check();
    assert.match(await page.locator('.visitor-preview').innerText(),/战士 · 武器/);
    await button('以访客身份查看').click();
    assert.equal(await page.locator('.profile-card .card-byline').textContent(),'署名　' + writer);
    await button('返回我的设置').click();
    await page.getByLabel('在档案展示这张试炼卡').uncheck();
    await button('以访客身份查看').click();
    assert.equal(await page.locator('.profile-card').count(),0);
    await button('♫ 音乐关').click();
    await page.waitForFunction(() => !document.querySelector('audio').paused && document.querySelector('audio').currentTime > 0.1);
    await button('♫ 音乐开').click();
    assert.ok(await page.locator('audio').evaluate(audio => audio.paused));
    assert.equal(await page.evaluate(() => window.soundEffectsStarted),0);
    await button('返回我的设置').click();
    await page.getByLabel('在档案展示这张试炼卡').check();
    await button('返回本次结果').click();
    await signature.fill('');
    await button('存入我的档案').click();
    assert.equal(await page.locator('#paper > .profile-card .card-byline').count(),0);
    assert.equal(await page.locator('.visitor-preview .card-byline').textContent(),'署名　' + writer);
    await button('用本次结果更新存档').click();
    await page.getByLabel('在档案展示这张试炼卡').check();
    await button('以访客身份查看').click();
    assert.equal(await page.locator('.profile-card').count(),1);
    assert.equal(await page.locator('.card-byline').count(),0);

    const mobile = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto(url);
    assert.equal(await mobile.locator('.scene-camera canvas').count(),0);
    const sharedGuide = mobile.locator('.spec-guide');
    await sharedGuide.getByRole('button',{name:/^控制，/}).click();
    assert.match(await sharedGuide.locator('.axis-reading').innerText(),/控制.*限制/s);
    assert.match(await sharedGuide.locator('.guide-lore').innerText(),/索拉丁/);
    assert.match(await mobile.locator('.profile-card').innerText(),/战士 · 武器/);
    assert.equal(await mobile.locator('.card-byline').textContent(),'署名　' + writer);
    assert.equal(await mobile.locator('.diary, .switch, .identity:visible').count(),0);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.goto(anonymousUrl + '&t=INTJ');
    await mobile.locator('.profile-card').waitFor();
    assert.match(await mobile.locator('.profile-card').innerText(),/战士 · 武器/);
    assert.doesNotMatch(await mobile.locator('.profile-card').innerText(),/MBTI|INTJ/);
    assert.equal(await mobile.locator('.card-byline').count(),0);
    assert.equal(await mobile.getByLabel('这张手记的分享链接').inputValue(),anonymousUrl);
    await mobile.goto(url);
    await mobile.waitForSelector('.card-byline');
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    await mobile.getByRole('button',{name:'跟上车队'}).click();
    await mobile.getByRole('heading',{name:'最后一个位置留给谁'}).waitFor();
    for (const answer of ['停车，卸下一箱药','我迎上最前面那只','把它带离车轴','等它扑空','把缰绳给他','留半扇栅门给它']) {
      await mobile.locator('.answers button').filter({hasText:answer}).click();
    }
    assert.equal(await mobile.getByLabel('昵称（选填）').inputValue(),'');

    // Walk every branch using actual controls. Both first-act decisions must survive
    // into the ending. The expected roster comes from the site's current icon set.
    const specFiles = (await fs.readdir(require('node:path').join(__dirname,'../assets/icons/specs')))
      .filter(f => /^[a-z]+_[a-z]+\.png$/.test(f)).map(f => f.slice(0,-4)).sort();
    const cases = await page.evaluate(() => Object.entries(pathsByPosition).flatMap(([key, groups]) =>
      groups.flatMap(group => group[2].split(' ').map(id =>
        ({stance:routes[key].action,approach:group[0],move:endings.get(id).action,gate:crossingPages[id].action,spec:endings.get(id).spec,id})))));
    assert.deepEqual(cases.map(c => c.id).sort(),specFiles);
    const queue = ['停车，卸下一箱药','把药先送走'].flatMap((fork, f) => cases.map((c, i) => ({...c,fork, rider:i % 2,
      endText:[['蓝绳的箱子放上柜台','账上空出一行'],['借的。还你','先带提灯的守夜人']][f][i % 2]})));
    await Promise.all(Array.from({length:3},async () => {
      const test = await ctx.newPage();
      test.on('pageerror', error => errors.push(error.message));
      while (queue.length) {
        const c = queue.shift();
        await test.goto(base);
        await test.getByRole('button',{name:'跟上车队'}).click();
        for (const label of [c.fork,c.stance,c.approach,c.move]) {
          await test.locator('.answers button').filter({hasText:label}).click();
        }
        await test.locator('.answers button').nth(c.rider).click();
        await test.locator('.answers button').filter({hasText:c.gate}).click();
        assert.match(await test.locator('#paper > p').first().innerText(),new RegExp(c.endText));
        await test.getByText('翻看沿路的 6 笔记录',{exact:true}).click();
        assert.equal(await test.locator('.diary li').count(),6);
        assert.match(await test.locator('.diary li').first().innerText(),new RegExp(c.fork));
        await test.waitForFunction(() => document.querySelector('.seal img')?.naturalWidth > 0);
        assert.ok((await test.locator('.seal img').getAttribute('src')).endsWith('/'+c.id+'.png'));
        const guide = test.locator('.spec-guide');
        assert.equal(await guide.getAttribute('data-spec'),c.id);
        assert.ok((await guide.locator('.guide-summary').innerText()).length > 15);
        assert.ok((await guide.locator('.guide-lore strong').innerText()).length > 1);
        if (await guide.locator('.guide-lore details').count()) {
          await guide.getByText('查看人物出处',{exact:true}).click();
          const entry = guide.locator('.guide-lore details');
          if (await entry.getByRole('link',{name:/勇士记录/}).count()) {
            assert.ok((await entry.locator('p').innerText()).includes(c.spec));
            assert.equal(await entry.getByRole('link',{name:/专精记录/}).count(),1);
          } else {
            assert.match(await entry.locator('p').innerText(),/游戏任务《.+》/);
            assert.equal(await entry.getByRole('link',{name:/任务记录/}).count(),1);
          }
        } else {
          assert.match(await guide.getByRole('link',{name:'查看人物出处 ↗'}).getAttribute('href'),/^https:\/\//);
        }
        const displayed = await guide.locator('.radar-label').allTextContents();
        assert.deepEqual(displayed.map(s => s.slice(0,2)),['爆发','持续','单体','范围','耐久','机动','控制','回复']);
        assert.ok(displayed.every(s => /[1-5]$/.test(s)));
        assert.equal((await guide.locator('.radar-area').getAttribute('points')).split(' ').length,8);
        await guide.getByRole('button',{name:/^回复，/}).click();
        assert.match(await guide.locator('.axis-reading').innerText(),/回复.*恢复已经损失的生命/s);
      }
      await test.close();
    }));
    assert.deepEqual(errors,[]);
    console.log('PASS: camera pan across four edges, hold on exit, re-entry, reduced motion, ' + cases.length * 2 + ' six-choice paths, all rider deliveries, seven-choice alternate and tied endings, rewind, diary, 40 specialization portraits with character sources and eight selectable ratings, optional byline pixels, PNG and clipboard, named/anonymous/legacy links, mobile landing, archive visibility, music and silent story navigation.');
  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
