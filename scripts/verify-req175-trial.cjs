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
    const {examples:cases} = require('./verify-req175-decisions.cjs').checkRoutes();
    const arms = cases.find(c=>c.id === 'warrior_arms').steps;
    const choose = index => page.locator('.answers button').nth(index).click();
    await page.goto(base);
    await page.getByRole('button',{name:'跟上车队'}).click();
    await checkSceneCamera(page);
    assert.equal(await page.getByRole('button',{name:/翻页声/}).count(),0);
    await choose(0);
    assert.equal(await page.locator('#scene > .turn-ink').count(),0);
    await choose(0);
    const ink = page.locator('#scene > .turn-ink');
    await ink.waitFor();
    assert.deepEqual(await ink.boundingBox(),await page.locator('#scene .scene-camera').boundingBox());
    assert.equal(await ink.textContent(),'');
    await choose(0);
    for (let i = 0; i < 4; i++) {
      const expected = await page.evaluate(n => looseBottles.options[n].effect,i);
      await choose(i);
      await page.getByRole('heading',{name:'被扯断的哨绳'}).waitFor();
      assert.equal(await page.locator('#paper .arrival').textContent(),expected);
      assert.equal(await page.evaluate(() => answers.length),4);
      await button('跟着守桥人去岔路').click();
      await page.getByRole('heading',{name:'谁在雾里吹哨'}).waitFor();
      await button('返回幕间').click();
      assert.equal(await page.locator('#paper .arrival').textContent(),expected);
      await button('返回第二幕').click();
      assert.equal(await page.evaluate(() => answers.length),3);
    }
    for (let i = 0; i < 3; i++) await button('返回上一步').click();
    const track = page.locator('#soundtrack');
    assert.ok(await track.evaluate(audio => audio.paused));
    await button('♫ 音乐关').click();
    await page.waitForFunction(() => document.querySelector('#soundtrack').currentTime > 0);
    for (const [index,choice] of arms.entries()) {
      await choose(choice);
      if (index === 3) await button('跟着守桥人去岔路').click();
    }
    await button('♫ 音乐开').click();
    await page.getByRole('heading',{name:'战士 · 武器'}).waitFor();
    const guideIds = () => page.locator('#paper .spec-guide').evaluateAll(nodes => nodes.map(n=>n.dataset.spec));
    const baselineGuides = await guideIds();
    assert.equal(new Set(baselineGuides).size,2);
    const testimony = await page.locator('.testimony').innerText();
    const records = await page.locator('.diary li').allTextContents();
    assert.equal(records.length,arms.length);
    if (!await page.locator('.alternate-guide').evaluate(el => el.open)) await page.locator('.alternate-guide summary').click();
    await page.locator('.alternate-guide .radar-label').first().click();
    await button('返回上一步').click();
    const recall = await page.evaluate(() => {
      const step = nextScene(answers);
      const source = answers.find(a => sceneOfAnswer.get(a).id === step.recall.from);
      return step.recall.lines[sceneOfAnswer.get(source).options.indexOf(source)];
    });
    await page.getByText(recall,{exact:true}).waitFor();
    await choose((arms.at(-1)+1)%4);
    assert.notDeepEqual(await page.locator('.diary li').allTextContents(),records);
    await button('返回上一步').click();
    await choose(arms.at(-1));
    assert.deepEqual(await page.locator('.diary li').allTextContents(),records);
    assert.deepEqual(await guideIds(),baselineGuides);
    assert.equal(await page.locator('.testimony').innerText(),testimony);
    assert.equal(await page.evaluate(() => window.soundEffectsStarted),0);
    const signature = page.getByLabel('昵称（选填）');
    const writer = '雾舟 & 林🐺';
    const invitation = page.getByLabel('群聊邀请文案和链接');
    const invitationUrl = async () => (await invitation.inputValue()).split('\n').at(-1);
    assert.equal(await signature.inputValue(),'');
    const anonymousUrl = await invitationUrl();
    assert.equal(anonymousUrl,'https://wow.ddctl.com/trial/#s=warrior_arms');
    const anonymousMessage = await invitation.inputValue();
    const armsMessage = '分享了一个《魔兽世界》职业测试，我的测试结果是「战士 · 武器」！来魔兽管家测测你的命途吧~\n';
    assert.equal(anonymousMessage,'我' + armsMessage + anonymousUrl);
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
    assert.equal(await invitationUrl(),anonymousUrl);
    await signature.fill('一二三四五六七八九十甲乙丙');
    await signature.blur();
    assert.equal(await signature.inputValue(),'一二三四五六七八九十甲乙');
    await signature.fill(writer);
    const signedPixels = await bylinePixels();
    assert.notEqual(signedPixels,blankPixels);
    assert.equal(await page.locator('.plate-byline').innerText(),'署名　' + writer);
    await signature.fill('');
    assert.equal(await invitationUrl(),anonymousUrl);
    assert.equal(await invitation.inputValue(),anonymousMessage);
    assert.equal(await bylinePixels(),blankPixels);
    await signature.fill(writer);
    const url = await invitationUrl();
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
    await button('复制邀请文案和链接').click();
    const copiedInvitation = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g,'\n');
    assert.equal(copiedInvitation,await invitation.inputValue());
    assert.equal(copiedInvitation,writer + armsMessage + url);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'write', {configurable:true, value: async () => {
        throw new DOMException('Test denied clipboard','NotAllowedError');
      }});
    });
    await button('复制图片').click();
    await page.getByRole('status').filter({hasText:'右键上方卡图'}).waitFor();
    assert.equal(await button('保存 PNG').isEnabled(),true);
    // A previously decoded icon can be reused without a second network request.
    await page.evaluate(() => {
      const decode = HTMLImageElement.prototype.decode;
      window.restoreIconDecode = () => { HTMLImageElement.prototype.decode = decode; };
      HTMLImageElement.prototype.decode = function () {
        if (new URL(this.src).pathname.endsWith('/warrior_arms.png')) return Promise.reject(new Error('Test missing icon'));
        return decode.call(this);
      };
    });
    await signature.fill('另一页');
    await page.getByText('手记图未生成，请刷新后重试。',{exact:true}).waitFor();
    assert.equal(await button('复制图片').isDisabled(),true);
    await page.evaluate(() => window.restoreIconDecode());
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
    // Exercise the public invitation URL with this checkout's assets.
    await mobile.route('https://wow.ddctl.com/**', async route => {
      const request = new URL(route.request().url());
      if (request.pathname === '/js/track.js') return route.fulfill({contentType:'text/javascript',body:''});
      const localPath = request.pathname.startsWith('/trial/')
        ? request.pathname.slice('/trial/'.length) || './' : request.pathname;
      await route.fulfill({response: await mobile.request.get(new URL(localPath + request.search, base).href)});
    });
    await mobile.goto(url);
    assert.equal(await mobile.locator('.scene-camera canvas').count(),0);
    const sharedGuide = mobile.locator('.spec-guide');
    await sharedGuide.getByRole('button',{name:/^控制，/}).click();
    assert.match(await sharedGuide.locator('.axis-reading').innerText(),/控制.*限制/s);
    assert.match(await sharedGuide.locator('.guide-lore').innerText(),/格罗玛什/);
    assert.match(await mobile.locator('.profile-card').innerText(),/战士 · 武器/);
    assert.equal(await mobile.locator('.card-byline').textContent(),'署名　' + writer);
    assert.equal(await mobile.locator('.diary, .switch, .identity:visible').count(),0);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.goto(anonymousUrl + '&t=INTJ');
    await mobile.locator('.profile-card').waitFor();
    assert.match(await mobile.locator('.profile-card').innerText(),/战士 · 武器/);
    assert.doesNotMatch(await mobile.locator('.profile-card').innerText(),/MBTI|INTJ/);
    assert.equal(await mobile.locator('.card-byline').count(),0);
    const mobileInvitation = mobile.getByLabel('群聊邀请文案和链接');
    assert.ok((await mobileInvitation.inputValue()).endsWith('\n' + anonymousUrl));
    assert.equal(await mobileInvitation.inputValue(),anonymousMessage);
    await mobile.goto(url);
    await mobile.waitForSelector('.card-byline');
    assert.equal(await mobileInvitation.inputValue(),copiedInvitation);
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    await mobile.getByRole('button',{name:'跟上车队'}).click();
    await mobile.getByRole('heading',{name:'出门前的两盏灯'}).waitFor();
    const second = cases.find(c => c.id === 'druid_restoration');
    for (const [index,choice] of second.steps.entries()) {
      await mobile.locator('.answers button').nth(choice).click();
      if (index === 3) await mobile.getByRole('button',{name:'跟着守桥人去岔路'}).click();
    }
    assert.equal(await mobile.getByLabel('昵称（选填）').inputValue(),'');
    await mobile.getByLabel('昵称（选填）').fill('第二位旅人');
    const reply = await mobileInvitation.inputValue();
    assert.ok(reply.startsWith('第二位旅人分享了一个《魔兽世界》职业测试'));
    assert.match(reply,/我的测试结果是「德鲁伊 · 恢复」！/);
    const replyUrl = reply.split('\n').at(-1);
    assert.equal(new URLSearchParams(new URL(replyUrl).hash.slice(1)).get('s'),second.id);
    await mobile.locator('.png-preview:visible').waitFor();
    await mobile.goto(replyUrl);
    assert.equal(await mobile.locator('.card-byline').textContent(),'署名　第二位旅人');
    assert.equal(await mobile.locator('.profile-card strong').textContent(),'德鲁伊 · 恢复');
    await mobile.getByRole('button',{name:'开始我的故事'}).click();
    assert.equal(await mobile.getByLabel('你的称呼（选填）').inputValue(),'');

    // Replay the reported bridge example, including the scene that remembers the decision.
    const bridgePage = await ctx.newPage();
    await bridgePage.goto(base);
    await bridgePage.getByRole('button',{name:'跟上车队'}).click();
    const bridgeRoute = [1,4,1,1,1,1,2,3,3];
    for (const [i,option] of bridgeRoute.entries()) {
      if (i === 4) await bridgePage.getByRole('button',{name:'跟着守桥人去岔路'}).click();
      await bridgePage.locator('.answers button').nth(option - 1).click();
    }
    while (await bridgePage.evaluate(() => nextScene(answers)?.act === 4)) {
      await bridgePage.locator('.answers button').last().click();
    }
    assert.match(await bridgePage.locator('#paper').innerText(),/咱俩换边抬/);
    // Rewind past the optional bridge exchange and change the fate of the whistle.
    while (await bridgePage.locator('#paper h2').textContent() !== '药回来了，人呢') {
      await bridgePage.getByRole('button',{name:'返回上一步'}).click();
    }
    await bridgePage.locator('.answers button').first().click();
    while (await bridgePage.evaluate(() => nextScene(answers)?.act === 4)) {
      await bridgePage.locator('.answers button').last().click();
    }
    assert.match(await bridgePage.locator('#paper').innerText(),/把铜哨放回老人手里/);
    assert.doesNotMatch(await bridgePage.locator('#paper').innerText(),/咱俩换边抬/);
    const dawnUrl = new URL(base);
    dawnUrl.searchParams.set('sample','dawn');
    await bridgePage.goto(dawnUrl.href);
    await bridgePage.getByRole('heading',{name:'火边那盏灯'}).waitFor();
    await bridgePage.locator('.answers button').first().click();
    assert.equal(await bridgePage.locator('#paper > .spec-guide').getAttribute('data-spec'),'druid_restoration');
    await bridgePage.getByRole('button',{name:'返回上一步'}).click();
    await bridgePage.locator('.answers button').nth(2).click();
    assert.equal(await bridgePage.locator('#paper > .spec-guide').getAttribute('data-spec'),'priest_discipline');
    await bridgePage.close();

    // Use a complete adaptive route for every primary, then replay it via the controls.
    const specFiles = (await fs.readdir(require('node:path').join(__dirname,'../assets/icons/specs')))
      .filter(f => /^[a-z]+_[a-z]+\.png$/.test(f)).map(f => f.slice(0,-4)).sort();
    assert.deepEqual(cases.map(c=>c.id).sort(),specFiles);
    const queue = cases.slice();
    await Promise.all(Array.from({length:3},async () => {
      const test = await ctx.newPage();
      test.on('pageerror', error => errors.push(error.message));
      while (queue.length) {
        const c = queue.shift();
        await test.goto(base);
        await test.getByRole('button',{name:'跟上车队'}).click();
        for (const [index,choice] of c.steps.entries()) {
          const buttons = test.locator('.answers button');
          assert.equal(await buttons.count(),4);
          assert.equal(await buttons.nth(choice).textContent(),c.choices[index]);
          await buttons.nth(choice).click();
          const feedback = index < c.steps.length - 1 ? '#paper .arrival' : '#paper > p';
          assert.equal(await test.locator(feedback).first().textContent(),c.effects[index]);
          if (index === 3) await test.getByRole('button',{name:'跟着守桥人去岔路'}).click();
        }
        await test.getByText('翻看沿路的 ' + c.steps.length + ' 笔记录',{exact:true}).click();
        assert.ok(await test.evaluate(() => {
          const message = document.querySelector('.testimony').textContent;
          return answers.some((a,i) => sceneOfAnswer.get(a).combat && message.includes(a.memory));
        }),'The result quotes a combat decision this player made');
        assert.ok(await test.evaluate(() => {
          const message = document.querySelector('.testimony').textContent;
          for (const [method,{phrase,axis,sign}] of Object.entries(observedMethods)) {
            if (!message.includes(phrase)) continue;
            const acts = new Set();
            answers.forEach((answer,index) => {
              if (answer.methods.includes(method) && message.includes(answer.memory)) acts.add(sceneOfAnswer.get(answer).act);
            });
            return acts.size >= 2 && sign * SPEC_VECTORS[pick.id][axis] > 0 &&
              specializationPortraits[pick.id].journalMethods.includes(method);
          }
          return message.includes('各有各的缘由');
        }),'A recurring play style needs two quoted actions from different acts');
        assert.deepEqual(await test.locator('.diary li strong').allTextContents(),c.choices);
        assert.deepEqual(await test.locator('.diary li').evaluateAll(rows=>rows.map(li=>li.lastChild.textContent)),c.effects);
        assert.equal(await test.locator('.alternate-guide .spec-guide').getAttribute('data-spec'),c.peer);
        assert.ok(await test.evaluate(() => {
          const [first,second] = rankJourney(answers);
          return document.querySelector('.alternate-guide').open === (first.score-second.score <= SHARED_READING_GAP);
        }));
        await test.waitForFunction(() => document.querySelector('.seal img')?.naturalWidth > 0);
        assert.ok((await test.locator('.seal img').getAttribute('src')).endsWith('/'+c.id+'.png'));
        const guide = test.locator('#paper > .spec-guide');
        assert.equal(await guide.getAttribute('data-spec'),c.id);
        assert.ok((await guide.locator('.guide-summary').innerText()).length > 15);
        assert.ok((await guide.locator('.guide-lore strong').innerText()).length > 1);
        if (await guide.locator('.guide-lore details').count()) {
          await guide.getByText('查看人物出处',{exact:true}).click();
          const entry = guide.locator('.guide-lore details');
          if (await entry.getByRole('link',{name:/勇士记录/}).count()) {
            assert.ok((await entry.locator('p').innerText()).includes(await test.evaluate(id=>endings.get(id).spec,c.id)));
            assert.equal(await entry.getByRole('link',{name:/专精记录/}).count(),1);
          } else {
            assert.match(await entry.locator('p').innerText(),/游戏任务《.+》/);
            assert.equal(await entry.getByRole('link',{name:/任务记录/}).count(),1);
          }
        } else {
          const source = await guide.getByRole('link',{name:'查看人物出处 ↗'}).getAttribute('href');
          assert.match(source,/^https:\/\/(?:worldofwarcraft\.blizzard\.com\/|wow\.blizzard\.cn\/|db\.damijing\.com\/(?:quest|npc|underbog|instance)\/\d+$)/,c.id + ' 的人物出处必须指向魔兽世界资料');
        }
        for (const lore of await test.locator('.guide-lore').allTextContents()) {
          assert.doesNotMatch(lore,/风暴英雄|風暴英雄|暴雪英霸|時空樞紐|时空枢纽|Heroes of the Storm/i);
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
    console.log('PASS: camera pan across four edges, hold on exit, re-entry, reduced motion, ' + cases.length + ' different primary pages reached by adaptive choices, secondary pages, rewind, diary, 40 specialization portraits with character sources and eight selectable ratings, optional byline pixels, PNG and clipboard, named/anonymous/legacy links, mobile landing, archive visibility, music and silent story navigation.');
  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
