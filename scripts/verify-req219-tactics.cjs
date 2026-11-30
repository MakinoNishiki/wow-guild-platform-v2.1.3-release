const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const review = pathToFileURL(path.resolve(__dirname, '../design-plans/req219-tactics/index.html')).href;
const entryUrl = new URL(process.argv[2] || review);
if (!entryUrl.searchParams.has('preset')) entryUrl.searchParams.set('preset', 'practice');
const target = entryUrl.href;
const expectedSkillIds = [
  118, 339, 408, 740, 774, 871, 1766, 2139, 5782, 6552, 6940, 8122, 15487, 22812, 22842, 29166, 31821,
  33206, 45524, 46968, 48792, 49576, 51052, 57994, 61336, 62618, 64843, 97462, 98008,
  102342, 115078, 115310, 116705, 116844, 119381, 147362, 179057, 187650, 196718, 217832, 358385, 1234195,
];

async function verifyUnitHud(page, ids) {
  const spellImages = new Set();
  for (const size of [
    { width: 1366, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    for (const id of ids) {
      await page.locator('#boss').selectOption(id);
      const branches = ['1290779', '1310764'].includes(id) ? ['main', 'backup', 'miss'] : [''];
      for (const branch of branches) {
        if (branch) await page.locator('#motion-branch').selectOption(branch);
        const samples = await page.locator('#motion-seek').evaluate(
          (seek, { id, branch }) => {
            const svg = document.querySelector('.motion-field'),
              seen = new Set(),
              images = new Set(),
              errors = [];
            const collision = (a, b) =>
              Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
              Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            const start = id === '1310764' ? 3.2 : 2.2;
            for (let n = 0; n <= 20; n++) {
              seek.value = (Number(seek.max) * n) / 20;
              seek.dispatchEvent(new Event('input', { bubbles: true }));
              const active = [...svg.querySelectorAll('.motion-unit-effect, .motion-unit-cast')].filter(
                (h) =>
                  h.getAttribute('display') !== 'none' && Number(getComputedStyle(h.parentElement).opacity) > 0,
              );
              const frame = svg.getBoundingClientRect(),
                rects = [];
              for (const h of active) {
                const box = h.getBoundingClientRect();
                seen.add(h.dataset.spell);
                images.add(h.querySelector('image').getAttribute('href'));
                if (h.classList.contains('motion-unit-cast')) {
                  const owner = h.parentElement;
                  const bar = h.querySelector('.motion-hud-back').getBoundingClientRect();
                  const unit = owner.querySelector(':scope > circle').getBoundingClientRect();
                  const name = owner.querySelector(':scope > text').getBoundingClientRect();
                  const title = h.querySelector('.motion-cast-name').getBoundingClientRect();
                  const timer = h.querySelector('.motion-cast-timer').getBoundingClientRect();
                  const icon = h.querySelector('image').getBoundingClientRect();
                  const center = (rect) => rect.left + rect.width / 2;
                  if (
                    Math.abs(center(bar) - center(unit)) > 0.5 ||
                    Math.abs(center(title) - center(unit)) > 0.5 ||
                    bar.width > 1.35 * name.width ||
                    bar.width < 0.75 * name.width ||
                    bar.bottom >= unit.top ||
                    unit.top - bar.bottom > unit.height * 0.35 ||
                    timer.left < icon.right ||
                    timer.right > bar.right ||
                    title.bottom > timer.top
                  ) {
                    errors.push('读条偏离施法者/姓名或遮住数字 @' + seek.value);
                  }
                  if (n === 0) {
                    const saved = owner.getAttribute('transform');
                    for (const x of [32, svg.viewBox.baseVal.width - 32]) {
                      owner.setAttribute('transform', 'translate(' + x + ' 63)');
                      const moved = h.getBoundingClientRect(),
                        actor = owner.querySelector('circle').getBoundingClientRect();
                      if (
                        Math.abs(center(moved) - center(actor)) > 0.5 ||
                        moved.left < frame.left ||
                        moved.right > frame.right ||
                        moved.top < frame.top
                      ) {
                        errors.push('左右边缘移动时读条未跟随');
                      }
                    }
                    owner.setAttribute('transform', saved);
                  }
                }
                if (
                  box.left < frame.left ||
                  box.top < frame.top ||
                  box.right > frame.right ||
                  box.bottom > frame.bottom ||
                  rects.some((other) => collision(other, box) > 2) ||
                  h.querySelector('text').getBoundingClientRect().right >
                    h.querySelector('rect').getBoundingClientRect().right + 0.5
                )
                  errors.push('图标或文字溢出 / 遮挡 @' + seek.value);
                rects.push(box);
              }
              const t = Number(seek.value);
              if (branch === 'miss' && t >= start && t < start + 6) {
                const affected = active.filter(
                  (h) => h.classList.contains('motion-unit-effect') && h.dataset.spell === id,
                );
                const expected =
                  (id === '1310764' ? '昏迷' : '伤害') + Math.ceil(start + 6 - t - 0.000001) + '秒';
                if (
                  affected.length !== 2 ||
                  affected.some((h) => h.querySelector('text').textContent !== expected)
                )
                  errors.push('受影响玩家倒计时 @' + t);
              }
              if (
                branch &&
                branch !== 'miss' &&
                t >= start &&
                (!active.some((h) => h.dataset.state === 'interrupted') ||
                  active.some((h) => h.classList.contains('motion-unit-effect') && h.dataset.spell === id))
              )
                errors.push('成功打断仍有全团效果 @' + t);
            }
            return { seen: [...seen], images: [...images], errors };
          },
          { id, branch },
        );
        assert.deepEqual(samples.errors, [], id + ' ' + branch + ' at width ' + size.width);
        assert.ok(samples.seen.includes(id), '缺少当前机制的场内图标 ' + id);
        if (branch === 'main') assert.ok(samples.seen.includes('57994'));
        if (branch === 'backup') assert.ok(samples.seen.includes('2139'));
        samples.images.forEach((url) => spellImages.add(url));
      }
    }
  }
  await page.evaluate(
    async (paths) => {
      for (const path of paths) {
        const image = new Image();
        image.src = path;
        await image.decode();
      }
    },
    [...spellImages],
  );
  await page.setViewportSize({ width: 1366, height: 900 });
}

async function verifySkillTagLibrary(browser) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  try {
    const at = (selector) => page.locator(selector);
    const visibleIds = () => at('.skill').evaluateAll(cards => cards.map(c => Number(c.dataset.skill)));
    await page.goto(target.split('#')[0] + '#view-tags');
    assert.ok(await at('#skill-dictionary').evaluate(details => details.open));
    assert.equal(await at('#mechanic-view').isVisible(), false);
    assert.equal(await at('#skill-spec').isDisabled(), true);
    const inventory = await page.evaluate(() => {
      const definitions = TacticsTags.groups.flatMap(group => group.entries);
      const problems = [];
      for (const spell of TacticsData.spells) {
        const spellTags = [...TacticsTags.ids(spell)].map(id => TacticsTags.byId.get(id));
        for (const [group, labels] of [['role',spell.roles],['effect',spell.tags]]) {
          for (const label of labels) {
            if (!spellTags.some(tag => tag?.group === group && tag.label === label)) {
              problems.push(spell.id + ' ' + group + '/' + label);
            }
          }
        }
        for (const group of ['target','count']) {
          if (spellTags.filter(tag => tag?.group === group).length !== 1) problems.push(spell.id + ' ' + group);
        }
      }
      return {
        definitions: definitions.map(tag => tag.id),
        missingDefinitions: definitions.filter(tag => !tag.definition.trim()).map(tag => tag.id),
        buttons: [...document.querySelectorAll('#skill-definitions [data-tag-id]')].map(button => button.dataset.tagId),
        options: [...document.querySelectorAll('#skill-tag option')].map(option => option.value).filter(Boolean),
        problems,
      };
    });
    assert.equal(new Set(inventory.definitions).size, inventory.definitions.length);
    assert.deepEqual(inventory.buttons, inventory.definitions);
    assert.deepEqual(inventory.options, inventory.definitions);
    assert.deepEqual(inventory.missingDefinitions, []);
    assert.deepEqual(inventory.problems, []);
    assert.equal((await visibleIds()).length, expectedSkillIds.length);
    for (const [effect, example] of [
      ['stun', 408], ['incapacitate', 115078], ['fear', 5782], ['root', 339], ['polymorph', 118], ['pull', 49576],
    ]) {
      await at('#skill-tag').selectOption('effect.' + effect);
      assert.ok((await visibleIds()).includes(example), effect);
      await at('#skill-reset').click();
    }
    await at('#skill-class').selectOption('战士');
    assert.deepEqual((await at('#skill-spec option').allTextContents()).sort(), ['全部专精','武器','狂怒','防护'].sort());
    await at('#skill-spec').selectOption('防护');
    await at('#skill-tag').selectOption('target.self');
    assert.deepEqual(await visibleIds(), [871]);
    await at('#skill-tag').selectOption('effect.stun');
    assert.deepEqual(await visibleIds(), [46968]);
    assert.match(await at('#skill-applied').innerText(), /作用对象：敌方/);
    assert.ok(await at('#skill-definitions button[data-tag-id="target.self"]').isDisabled());
    await at('#skill-applied [data-tag-id="effect.stun"]').click();
    await at('#skill-tag').selectOption('target.self');
    assert.deepEqual(await visibleIds(), [871]);
    await at('#skill-reset').click();
    const pull = at('#skill-definitions button[data-tag-id="effect.pull"]');
    await pull.click();
    assert.equal(await pull.getAttribute('aria-pressed'), 'true');
    assert.match(await at('#skill-definition').innerText(), /拉向/);
    await pull.click();
    assert.equal((await visibleIds()).length, expectedSkillIds.length);
    await pull.click();
    assert.deepEqual(await visibleIds(), [49576]);
    await at('[data-skill="49576"] [data-tag-id="count.one"]').click();
    assert.deepEqual(await visibleIds(), [49576]);
    await at('#skill-tag').selectOption('shape.area');
    assert.equal(await at('.skill').count(), 0);
    await at('#skill-reset').click();
    assert.equal((await visibleIds()).length, expectedSkillIds.length);
    assert.ok(await at('#skill-reset').isDisabled());
    await at('[data-view="plan"]').click();
    await at('#open-library').click();
    assert.equal(new URL(page.url()).hash, '#view-skills');
    assert.equal(await at('#skill-library').isVisible(), true);
  } finally {
    await page.close();
  }
}

async function readUnmodifiedPlan(page) {
  return page.evaluate(() => {
    const { presets, roster, spells } = TacticsData;
    const people = roster(false);
    const practice = presets.practice;
    return {
      skills: spells.map(({ id, cd, duration, detail }) => ({ id, cd, duration, detail })),
      loadouts: people.map(({ name, load }) => ({ name, load })),
      tank: TacticsAssignment.solve(practice.times, people, {}),
      raid: TacticsAssignment.raidPlan(practice.raidWindows, people, {}),
    };
  });
}

async function verifySkillEnhancements(browser) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entry = new URL(target);
    entry.searchParams.set('r', '7');
    const at = selector => page.locator(selector);
    entry.hash = 'view-plan';
    await page.goto(entry.href);
    const baseTankText = await at('#rounds').innerText();
    await at('[data-view="raid"]').click();
    assert.match(await at('#raid-coverage').innerText(),/伤前保护 3 \/ 3 · 伤后抬血 2 \/ 3/);
    const baseRaidText = await at('#raid-rows').innerText();
    entry.hash = 'view-enhancements';
    await page.goto(entry.href);
    assert.ok(await at('#skill-enhanced-only').isChecked());
    const reviewedIds = await at('.skill').evaluateAll(cards => cards.map(card => Number(card.dataset.skill)));
    for (const id of [774, 6940, 22812, 61336, 102342]) assert.ok(reviewedIds.includes(id));
    assert.ok(reviewedIds.length < expectedSkillIds.length);
    const ruleErrors = await page.evaluate(() => {
      const invalid = [];
      for (const [id, data] of Object.entries(TacticsModifiersData)) {
        const spell = TacticsAssignment.spellById.get(Number(id));
        for (const rule of data.rules) {
          if (!spell || !rule.specs.length || rule.specs.some((s) => !spell.specs.includes(s))) invalid.push(id + '/' + rule.id + '/专精');
          if (!rule.source?.startsWith('https://') || !rule.changes.length) invalid.push(id + '/' + rule.id + '/依据');
          if (rule.addedTags?.some((tag) => !TacticsTags.byId.has(tag))) invalid.push(id + '/' + rule.id + '/标签');
          for (const change of rule.changes) {
            if (!Number.isFinite(data.metrics[change.metric]?.base) || !Number.isFinite(change.value) ||
                !['set','add','multiply'].includes(change.op)) invalid.push(id + '/' + rule.id + '/数值');
          }
        }
      }
      return invalid;
    });
    assert.deepEqual(ruleErrors, []);
    const baseline = await readUnmodifiedPlan(page);
    const card = id => at('.skill[data-skill="' + id + '"]');
    const bark = card(22812);
    const instincts = card(61336);
    const iron = card(102342);
    const sacrifice = card(6940);
    const rejuv = card(774);
    const hero = bark.locator('select[data-hero-tree]');
    const flower = bark.locator('input[data-rule-id="bark-flower-walk"]');
    const set = rejuv.locator('select[data-set-pieces]');
    const proc = rejuv.locator('input[data-trigger="源生已触发"]');
    const metric = async (panel, key, original, result) => {
      const row = panel.locator('.modifier-result[data-metric="' + key + '"]');
      const text = (await row.textContent()).split('（');
      assert.ok(text[0].endsWith(original), key + ' ' + text[0]);
      assert.equal(text[1], result ? '试算 ' + result + '）' : undefined, key);
    };
    const rawDescription = await iron.locator(':scope > p').first().innerText();
    await bark.locator('select[data-build-spec]').selectOption('德鲁伊·守护');
    await instincts.locator('select[data-build-spec]').selectOption('德鲁伊·守护');
    const oakskin = bark.locator('input[data-rule-id="bark-oakskin"]');
    await metric(bark, 'mitigation', '20%');
    await oakskin.check();
    await metric(bark, 'mitigation', '20%', '30%，+10 个百分点');
    await metric(instincts, 'mitigation', '50%', '60%，+10 个百分点');
    await oakskin.uncheck();
    await metric(instincts, 'mitigation', '50%');
    await bark.locator('input[data-rule-id="bark-improved"]').check();
    await metric(bark, 'duration', '8秒', '12秒，+4秒');
    await bark.locator('select[data-build-spec]').selectOption('德鲁伊·恢复');
    await metric(bark, 'duration', '8秒');
    assert.ok(await flower.isDisabled());
    await hero.selectOption('荒野追猎者');
    await flower.check();
    await metric(bark, 'moveSpeed', '0%', '10%，+10 个百分点');
    await metric(bark, 'healTargets', '0人', '3人，+3人');
    await hero.selectOption('');
    assert.ok(await flower.isDisabled());
    await metric(bark, 'moveSpeed', '0%');
    await metric(bark, 'healTargets', '0人');
    const improvedIron = iron.locator('input[data-rule-id="ironbark-improved"]');
    await improvedIron.check();
    await metric(iron, 'cooldown', '90秒', '70秒，-20秒');
    assert.equal(await iron.locator(':scope > p').first().innerText(), rawDescription);
    assert.deepEqual(await readUnmodifiedPlan(page), baseline);
    await improvedIron.uncheck();
    await metric(iron, 'cooldown', '90秒');
    await sacrifice.locator('[data-build-spec]').selectOption('圣骑士·防护');
    await sacrifice.locator('[data-rule-id="sacrifice-of-the-just"]').check();
    await metric(sacrifice, 'cooldown', '120秒', '60秒，-60秒');
    await sacrifice.locator('[data-build-spec]').selectOption('圣骑士·惩戒');
    await metric(sacrifice, 'cooldown', '120秒');
    await sacrifice.locator('[data-build-spec]').selectOption('圣骑士·神圣');
    assert.match(await sacrifice.locator('.skill-modifiers').innerText(), /待核实/);
    assert.equal(await sacrifice.locator('[data-rule-id], .modifier-result').count(), 0);
    await rejuv.locator('select[data-build-spec]').selectOption('德鲁伊·平衡');
    assert.match(await rejuv.locator('.skill-modifiers').innerText(), /待核实/);
    assert.equal(await rejuv.locator('.modifier-result').count(), 0);
    await rejuv.locator('select[data-build-spec]').selectOption('德鲁伊·恢复');
    await set.selectOption('1');
    assert.ok(await proc.isDisabled());
    await metric(rejuv, 'procChance', '0%');
    await set.selectOption('2');
    await metric(rejuv, 'procChance', '0%', '15%，+15 个百分点');
    assert.ok(!await proc.isChecked());
    await metric(rejuv, 'hotBonus', '0%');
    await metric(rejuv, 'procDuration', '0秒');
    const wave = card(46968);
    await wave.locator('[data-build-spec]').selectOption('战士·防护');
    const hitThree = wave.locator('input[data-trigger="命中至少 3 个目标"]');
    const earth = wave.locator('[data-rule-id="shockwave-rumbling-earth"]');
    assert.ok(await hitThree.isDisabled());
    await earth.check();
    await metric(wave, 'range', '10码', '16码，+6码');
    await metric(wave, 'cooldown', '40秒');
    await hitThree.check();
    await metric(wave, 'cooldown', '40秒', '25秒，-15秒');
    await wave.locator('[data-hero-tree]').selectOption('巨神兵');
    const bone = wave.locator('[data-rule-id="shockwave-boneshaker"]');
    await bone.check();
    await metric(wave, 'stun', '2秒', '3秒，+1秒');
    await wave.locator('[data-rule-id="shockwave-earthquaker"]').check();
    assert.ok(!await bone.isChecked());
    await metric(wave, 'stun', '2秒');
    await metric(wave, 'cooldown', '40秒', '20秒，-20秒');
    await earth.uncheck();
    assert.ok(await hitThree.isDisabled());
    assert.ok(!await hitThree.isChecked());
    await metric(wave, 'cooldown', '40秒', '35秒，-5秒');
    const sweep = card(119381);
    const rankOne = sweep.locator('[data-rule-id="leg-ancient-arts-rank1"]');
    await rankOne.check();
    await metric(sweep, 'cooldown', '60秒', '55秒，-5秒');
    await sweep.locator('[data-rule-id="leg-ancient-arts-rank2"]').check();
    await metric(sweep, 'cooldown', '60秒', '50秒，-10秒');
    assert.ok(!await rankOne.isChecked());
    const chains = card(45524);
    await chains.locator('[data-rule-id="chains-proliferating-chill"]').check();
    await chains.locator('[data-rule-id="chains-ice-prison"]').check();
    assert.match(await chains.locator('.modifier-values').innerText(), /强化后可用 · 多目标、定身/);
    await metric(chains, 'targets', '1个', '2个，+1个');
    await proc.check();
    await metric(rejuv, 'hotBonus', '0%', '15%，+15 个百分点');
    await metric(rejuv, 'procDuration', '0秒', '8秒，+8秒');
    await set.selectOption('4');
    await metric(rejuv, 'hotBonus', '0%', '15%，+15 个百分点');
    await metric(rejuv, 'procDuration', '0秒', '16秒，+16秒');
    await set.selectOption('2');
    await metric(rejuv, 'procDuration', '0秒', '8秒，+8秒');
    await set.selectOption('4');
    await proc.uncheck();
    await metric(rejuv, 'hotBonus', '0%');
    await metric(rejuv, 'procDuration', '0秒');
    await proc.check();
    await set.selectOption('1');
    await set.selectOption('4');
    assert.ok(!await proc.isChecked());
    await metric(rejuv, 'procDuration', '0秒');
    await at('#skill-enhanced-only').uncheck();
    assert.equal(await at('.skill').count(), expectedSkillIds.length);
    const unreviewed = expectedSkillIds.find(id => !reviewedIds.includes(id));
    const unavailable = at('[data-skill="' + unreviewed + '"] .skill-modifiers');
    assert.equal(await unavailable.count(), 0);
    await at('#skill-enhanced-only').check();
    assert.equal(await at('.skill').count(), reviewedIds.length);
    await improvedIron.check();
    await proc.check();
    assert.deepEqual(await readUnmodifiedPlan(page), baseline);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await rejuv.getByText('正式服数据依据').click();
    assert.ok(await rejuv.locator('.modifier-source a').count() >= 3);
    await page.setViewportSize({ width: 1366, height: 900 });
    await at('[data-view="plan"]').click();
    assert.equal(await at('#rounds').innerText(), baseTankText);
    await at('[data-view="raid"]').click();
    assert.equal(await at('#raid-rows').innerText(), baseRaidText);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function verifyDutiesAndEvidence(browser) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const at = (selector) => page.locator(selector);
    const clickRow = (id) => at('[data-duty-row="' + id + '"]').click();
    await page.goto(target.split('#')[0] + '#view-duties');
    const primary = at('[data-duty-role="primary"]');
    const result = at('.duty-result');
    await clickRow('malice');
    const link = at('.duty-editor a.wb-term[href="#mechanic-1290779"]');
    await link.hover();
    assert.match(await page.getByRole('tooltip').innerText(), /恶意[\s\S]*厄鳞守卫[\s\S]*1.5 秒/);
    await at('[data-wb-glossary-toggle]').uncheck();
    await link.focus();
    assert.equal(await page.getByRole('tooltip').isVisible(), false);
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#mechanic-1290779');
    assert.equal(await at('#boss').inputValue(), '1290779');
    await page.reload();
    assert.equal(await at('#boss').inputValue(), '1290779');
    assert.ok(await at('#motion-branch').isVisible());
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await at('#motion-branch').selectOption('miss');
    await at('#next').click();
    await at('#next').click();
    assert.match(await at('.motion-unit-effect:visible text').first().textContent(), /伤害6秒/);
    await at('#play').click();
    await page.waitForFunction(
      () => document.querySelector('.motion-unit-effect[display="inline"] text')?.textContent === '伤害5秒',
    );
    await at('#play').click();
    await at('[data-view="duties"]').click();
    await clickRow('malice');
    const shaman = JSON.stringify(['潮汐', 57994]);
    await primary.selectOption(shaman);
    await at('[data-duty-role="backup"]').selectOption(JSON.stringify(['织光', 2139]));
    assert.match(await result.innerText(), /潮汐[\s\S]*风剪/);
    await clickRow('malice2');
    await primary.selectOption(shaman);
    assert.equal(await primary.inputValue(), '');
    assert.match(await at('.duty-editor .duty-error').innerText(), /还差 20 秒/);
    await clickRow('malice');
    await at('[data-duty-outcome]').selectOption('backup');
    assert.match(await result.innerText(), /织光[\s\S]*法术反制/);
    await clickRow('malice2');
    await primary.selectOption(shaman);
    assert.equal(await primary.inputValue(), shaman);
    assert.equal(await at('#duties [data-duty-row="mana"], #duties [data-duty-row^="w"]').count(),0);
    await at('[data-view="raid"]').click();
    assert.match(await at('.axis-row').nth(0).locator('.axis-recovery').innerText(),/00:50[\s\S]*还魂术/);
    assert.match(await at('.axis-row').nth(1).locator('.axis-recovery').innerText(),/01:50[\s\S]*宁静/);
    const zone=JSON.stringify(['城壁',51052]);
    await at('[data-assignee="0"]').selectOption(zone);
    assert.equal(await at('[data-assignee="0"]').inputValue(),zone);
    await at('[data-assignee="2"]').selectOption(zone);
    assert.match(await at('#axis-error-2').innerText(),/集合点/);
    await at('[data-assignee="2"]').selectOption(JSON.stringify(['山脊',97462]));
    assert.match(await at('.axis-row').nth(2).innerText(),/受击前 · 提高生命上限/);
    await at('[data-edit-recovery="1"]').click();
    assert.ok((await result.innerText()).includes('宁静'));
    assert.equal(await at('[data-duty-at]').inputValue(),'01:50');
    await at('[data-duty-outcome]').selectOption('skip');
    assert.match(await at('#raid-coverage').innerText(),/伤后抬血 2 \/ 2（跳过 1）/);
    await at('[data-duty-outcome]').selectOption('primary');
    await at('[data-edit-recovery="1"]').click();
    const newImpact=at('[data-impact-time="1"]');
    await newImpact.fill('01:55'); await newImpact.press('Enter'); await newImpact.blur();
    assert.match(await at('.axis-row').nth(1).locator('.axis-recovery').innerText(),/02:00/);
    await at('#axis-add summary').click();
    const addWindow=at('#axis-add-form');
    await addWindow.locator('[name="at"]').fill('04:00');
    await addWindow.locator('[name="end"]').fill('04:04');
    await addWindow.locator('button').click();
    assert.equal(await at('.axis-row').count(),4);
    assert.match(await at('.axis-row').last().innerText(),/04:00–04:04[\s\S]*04:05/);
    assert.deepEqual(await at('#preset option').evaluateAll(options => options.map(option => option.value)), ['team','practice']);
    await at('#preset').selectOption('team');
    assert(await at('#team-empty').isVisible());
    await at('#preset').selectOption('practice');
    assert.equal(await at('.axis-row').count(),4);
    assert.equal(await at('[data-assignee="0"]').inputValue(),zone);
    await at('[data-remove-window="3"]').click();
    assert.equal(await at('.axis-row').count(),3);
    const migrated=await page.evaluate(()=>{
      const slot=JSON.stringify(['城壁',51052]);
      const d={people:TacticsData.roster(false),windows:structuredClone(TacticsData.presets.practice.raidWindows),
        raidLocks:{},raidPlan:[],duties:{scenario:'m7',sheets:{m8:{edits:{w0:{at:44000,primaryKey:slot},
          w1heal:{primaryKey:JSON.stringify(['青枝',740])}},added:[{id:'extra1',at:400000,need:'life',name:'加血上限'}],next:2}}}};
      const first=TacticsRaid.snapshot(d,'practice'), second=TacticsRaid.snapshot(d,'practice');
      const physical=TacticsAssignment.fitsWindow({id:51052},{start:4000,end:5000,school:'物理',formation:'stack'});
      const people=d.people.filter(p=>['城壁','山脊'].includes(p.name));
      const two=d.windows.slice(0,2).map((w,i)=>({...w,formation:i?'spread':'stack'}));
      const repacked=TacticsAssignment.raidPlan(two,people,{},[JSON.stringify(['山脊',97462]),null]);
      return {windows:second.windows.length,at:first.windows[0].castAt,key:first.windows[0].chosen?.key,
        heal:first.windows[1].recovery.used,casts:first.history.filter(r=>r.key===slot && r.time===44000).length,physical,
        repacked:repacked.map(k=>k&&JSON.parse(k)[1])};
    });
    assert.deepEqual(migrated,{windows:4,at:44000,key:zone,heal:JSON.stringify(['青枝',740]),casts:1,physical:false,repacked:[51052,97462]});
    await at('#axis-extras summary').click();
    await clickRow('mana');
    await at('[data-duty-target]').selectOption('星河');
    assert.match(await result.innerText(), /激活[\s\S]*→ 星河/);
    await at('[data-duty-template]').selectOption('heal');
    await at('[data-duty-newtime]').fill('04:50');
    await at('#axis-extras-body .duty-add button[type="submit"]').click();
    assert.match(await at('.duty-editor h4').innerText(), /团队抬血/);
    assert.equal(await at('[data-duty-at]').inputValue(), '04:50');
    await at('[data-duty-remove]').click();
    assert.equal(await at('[data-duty-row^="extra"]').count(), 0);
    await at('[data-view="duties"]').click();
    await at('[data-duty-scenario]').selectOption('m7');
    await clickRow('cc1');
    await at('[data-duty-blocked]').selectOption('星河');
    assert.match(await result.innerText(), /山脊[\s\S]*震荡波/);
    await at('[data-duty-control]').selectOption('群体昏迷');
    assert.doesNotMatch(await primary.innerText(), /平心之环/);
    await at('[data-view="plan"]').click();
    const tank = at('#tank-evidence');
    const currentRound = at('#rounds [aria-pressed="true"]');
    assert.equal(await tank.locator('[data-tank-fold="edit"]').getAttribute('open'), null);
    assert.equal(await tank.locator('[data-tank-fold="logs"]').getAttribute('open'), null);
    assert.equal(await at('#tank-external').getAttribute('open'), null);
    assert.equal(await at('#tank-lineup').getAttribute('open'), null);
    await tank.locator('[data-tank-fold="edit"] > summary').click();
    assert.equal(await tank.locator('[data-tank="strategy"] select').inputValue(), 'auto');
    assert.match(await tank.locator('.tank-callout').innerText(), /苍原 开 树皮术[\s\S]*狂暴回复/);
    assert.match(await currentRound.innerText(), /苍原[\s\S]*树皮术/);
    assert.doesNotMatch(await currentRound.innerText(), /狂暴回复/);
    await tank.locator('[data-tank="strategy"] select').selectOption('external');
    assert.match(await tank.locator('.tank-callout').innerText(), /青枝 给 苍原[\s\S]*铁木树皮[\s\S]*留给后续/);
    assert.match(await currentRound.innerText(), /苍原[\s\S]*青枝[\s\S]*铁木树皮/);
    await tank.locator('[data-tank-fold="logs"] > summary').click();
    await tank.locator('[data-tank="reference"] select').selectOption('YNn3RvaJHy2Fz9fC/1');
    assert.match(
      await tank.locator('.tank-source').innerText(),
      /第 1 把[\s\S]*9 击[\s\S]*同专精对照[\s\S]*11 把/,
    );
    await tank.locator('.tank-source details').first().locator('summary').click();
    assert.equal(await tank.locator('.tank-source table tr').count(), 10);
    await tank.locator('[data-tank="target"] select').selectOption('城壁');
    assert.match(await tank.locator('.tank-source').innerText(), /样本不足/);
    await page.reload();
    assert.equal(await tank.locator('[data-tank="target"] select').inputValue(), '城壁');
    assert.equal(await tank.locator('[data-tank="strategy"] select').inputValue(), 'external');
    await tank.locator('[data-tank-fold="edit"] > summary').click();
    await tank.locator('[data-tank-fold="logs"] > summary').click();
    await tank.locator('[data-tank="target"] select').selectOption('苍原');
    await tank.locator('[data-tank="reference"] select').selectOption('');
    await tank.getByRole('button', { name: /本轮借牺牲，下轮留生存本能/ }).click();
    assert.match(await tank.locator('.tank-primary').innerText(), /牺牲祝福/);
    assert.match(await tank.locator('.tank-callout').innerText(), /把生存本能留给 01:40/);
    assert.match(await currentRound.innerText(), /牺牲祝福/);
    if (new URL(page.url()).protocol.startsWith('http')) {
      await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
    } else {
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
    }
    await at('#copy-tank-assignment').click();
    await page.waitForFunction(()=>document.getElementById('tank-copy-state').textContent.length>0);
    const tankWork=await page.evaluate(async()=>{
      if(!document.querySelector('#tank-copy-text').hidden) return document.querySelector('#tank-copy-text').value;
      return navigator.clipboard.readText();
    });
    assert.match(tankWork,/乌拉特克[\s\S]*第1轮 00:40[\s\S]*辉誓 给 苍原 牺牲祝福[\s\S]*第2轮 01:40[\s\S]*苍原 开 生存本能[\s\S]*第3轮 02:40/);
    await at('[data-round="1"]').click();
    assert.match(await tank.locator('.tank-primary').innerText(), /生存本能/);
    assert.match(await currentRound.innerText(), /苍原[\s\S]*生存本能/);
    await tank.locator('[data-tank="target"] select').selectOption('城壁');
    assert.match(await tank.locator('.tank-callout').innerText(), /冰封之韧/);
    assert.match(await currentRound.innerText(), /城壁[\s\S]*冰封之韧/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const at = (selector) => page.locator(selector);
    const view = (key) => at('[data-view="' + key + '"]').click();
    const round = (index) => at('[data-round="' + index + '"]');
    const value = (selector) => at(selector).innerText();
    await page.goto(target);
    await view('raid');
    assert.match(await value('#raid-coverage'), /3 \/ 3/);
    await at('#raid [data-window="1"]').click();
    assert.equal(await at('#boss').inputValue(), '1287265');
    await at('#back-to-assignment').click();
    assert.ok(await at('#raid').isVisible());
    assert.ok(await at('#raid [data-window="1"]').evaluate((b) => b === document.activeElement));
    const barrier = at('.axis-row .positive [data-term-id="spell.62618"]').first();
    const colorOf = (node) => node.evaluate((el) => getComputedStyle(el).color);
    assert.equal(await colorOf(barrier), 'rgb(255, 255, 255)');
    assert.equal(
      await colorOf(at('.axis-row .positive [data-term-id="spell.98008"]').first()),
      'rgb(0, 112, 222)',
    );
    await barrier.hover();
    const spellTip = page.getByRole('tooltip');
    assert.match(await spellTip.locator('.wb-tip-title').innerText(), /真言术：障[\s\S]*天赋/);
    assert.deepEqual(await spellTip.locator('.wb-tip-stats span').allTextContents(), [
      '4% 法力值',
      '40 码范围',
      '瞬发',
      '3 分钟冷却',
    ]);
    assert.match(await spellTip.locator('p').innerText(), /20%[\s\S]*10 秒/);
    assert.match(await spellTip.locator('.wb-tip-owner').innerText(), /牧师 · 戒律/);
    await page.keyboard.press('Escape');
    const coils = at('#raid-rows [data-term-id="encounter-spell.1287265"]').first();
    await coils.hover();
    assert.match(await spellTip.innerText(), /史诗 · 乌拉特克[\s\S]*733,398[\s\S]*10 码[\s\S]*5 秒/);
    assert.doesNotMatch(await spellTip.innerText(), /连续两次|团减应/);
    assert.equal(await spellTip.locator('.wb-tip-marks').count(), 0);
    await at('#raid-rows [data-term-id="encounter-spell.1296301"]').focus();
    assert.match(await spellTip.innerText(), /35 码内[\s\S]*35 码外/);
    assert.equal(await spellTip.locator('.wb-tip-marks').count(), 0);
    await at('[data-wb-glossary-toggle]').uncheck();
    await barrier.hover();
    assert.equal(await spellTip.isVisible(), false);
    assert.equal(await colorOf(barrier), 'rgb(255, 255, 255)');
    await at('[data-wb-glossary-toggle]').check();
    await at('#out').selectOption('辉誓');
    await at('#in').selectOption('雾舟');
    assert.match(await value('#swap-preview'), /团队减伤 3 → 3 窗[\s\S]*02:30 恶臭痛击[\s\S]*集结呐喊/);
    assert.equal(
      await colorOf(at('#swap-preview [data-term-id="spell.31821"]').first()),
      'rgb(245, 140, 186)',
    );
    await at('#in').selectOption('金穗');
    assert.match(await value('#swap-preview'), /3 → 3 窗[\s\S]*金穗 · 光环掌握/);
    await at('#in').selectOption('雾舟');
    await at('[data-assignee="0"]').selectOption(JSON.stringify(['白砾', 62618]));
    await at('[data-assignee="1"]').selectOption(JSON.stringify(['白砾', 62618]));
    assert.equal(await at('[data-assignee="1"]').inputValue(), '');
    assert.match(await value('#changes'), /冲突/);
    assert.match(await value('#axis-error-1'), /冷却|秒|已指定/);
    assert.equal(await at('[data-assignee="1"]').getAttribute('aria-invalid'), 'true');
    await at('.analysis-evidence summary').click();
    if (target.startsWith('http'))
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: new URL(target).origin,
      });
    else
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
      );
    await at('#copy-evidence').click();
    const copied = await page.evaluate(async () =>
      JSON.parse(
        document.getElementById('evidence-text').hidden
          ? await navigator.clipboard.readText()
          : document.getElementById('evidence-text').value,
      ),
    );
    assert.equal(copied.roster.length, 20);
    assert.equal(copied.after[2].chosen.id, 97462);
    assert.deepEqual(JSON.parse(copied.teamAxis.windows[1].recovery.used), ['青枝',740]);
    assert.ok(copied.teamAxis.resources.every(r=>r.need==='mana'));
    assert.ok(copied.teamDuties.rows.every(r=>r.need==='kick'||r.need==='cc'));
    assert.equal(copied.before[2].chosen.id, 31821);
    assert.equal(copied.before[2].chosen.durationSeconds, 8);
    assert.equal(copied.tank.recommendations.length, 3);
    assert.equal(copied.tank.recommendations[0].mode, 'self');
    assert.equal(copied.tank.recommendations[0].tankName, '苍原');
    assert.deepEqual(JSON.parse(copied.tank.recommendations[0].protectionKey), ['苍原', 22812]);
    assert.ok(copied.teamDuties.rows.some(row => row.id === 'malice'));
    await at('#replace').click();
    assert.match(await value('#raid-coverage'), /3 \/ 3/);
    assert.equal(await at('[data-assignee="0"]').inputValue(), JSON.stringify(['白砾', 62618]));
    await at('#out').selectOption('雾舟');
    await at('#in').selectOption('金穗');
    await at('#replace').click();
    assert.match(await value('#raid-coverage'), /3 \/ 3/);
    await require('./req219-browser-team-fixture.cjs').importTeam(page,'raid');
    assert.match(await value('#raid-coverage'), /0 \/ 3/);
    await view('roster');
    await at('[data-member="2"][data-spell="98008"]').check();
    await at('[data-member="3"][data-spell="31821"]').check();
    await view('raid');
    assert.match(await value('#raid-coverage'), /1 \/ 3/);
    assert.match(await at('.axis-row').first().innerText(), /00:45–00:49[\s\S]*灵魂链接图腾/);
    await view('roster');
    await at('[data-aura="3"]').check();
    await view('raid');
    assert.match(await value('#raid-coverage'), /2 \/ 3/);
    await at('[data-position="0"]').selectOption('spread');
    assert.match(await at('.axis-row').first().innerText(), /光环掌握|待补位/);
    assert.doesNotMatch(await at('.axis-row').first().locator('p').first().innerText(), /灵魂链接图腾/);
    await page.reload();
    assert.equal(await at('#preset').inputValue(), 'team');
    // The next exercise starts from a fresh training roster. Preset and lineup
    // now survive a normal reload, so explicitly reset this isolated QA context.
    await page.evaluate(() => localStorage.clear());
    await page.goto(target);
    await view('plan');
    assert.match(await value('#coverage'), /3 \/ 3/);
    await round(1).click();
    await at('#tank-external > summary').click();
    assert.match(await value('#details'), /青枝[\s\S]*还差 30 秒/);
    await round(0).click();
    await at('#lock').click();
    await round(1).click();
    await at('#pick').selectOption(JSON.stringify(['青枝', 102342]));
    assert.equal(await at('#lock').isDisabled(), true);
    assert.match(await value('#forecast'), /30 秒/);
    assert.equal(await at('#pick').getAttribute('aria-invalid'), 'true');
    await at('#tank-lineup > summary').click();
    await at('#out').selectOption('青枝');
    await at('#in').selectOption('溪桥');
    await at('#replace').click();
    await round(0).click();
    assert.match(await at('#lock').innerText(), /锁定所选安排/);
    assert.doesNotMatch(await value('#details'), /青枝/);
    assert.match(await value('#coverage'), /3 \/ 3/);
    assert.match(await value('#changes'), /青枝 下场，溪桥 上场/);

    await view('roster');
    assert.equal(await at('.member').count(), 20);
    await at('#edit').click();
    const original = await at('#raw').inputValue();
    await at('#raw').fill(original.split('\n').slice(1).join('\n'));
    assert.ok(await at('#editor button.gold').isDisabled());
    assert.match(await value('#error'), /19 名/);
    await at('#raw').fill(original.replace('溪桥', '来客-测试服'));
    await at('#editor button.gold').click();
    await view('roster');
    assert.match(await value('#members'), /来客-测试服/);

    await require('./req219-browser-team-fixture.cjs').importTeam(page,'plan');
    assert.match(await value('#coverage'), /0 \/ 3/);
    assert.match(await round(1).innerText(), /01:40/);
    await view('roster');
    await at('[data-member="3"][data-spell="6940"]').check();
    await view('plan');
    assert.match(await value('#coverage'), /2 \/ 3/);
    assert.match(await round(0).innerText(), /角色04-测试服 给 角色01-测试服 牺牲祝福/);
    assert.match(await round(1).innerText(), /保护待补位/);
    assert.match(await round(2).innerText(), /牺牲祝福/);
    await round(1).click();
    assert.match(await value('#details'), /还差 60 秒/);
    // The imported lineup has no reserves. Enter one before swapping.
    await view('roster');
    await at('#bench-editor > summary').click();
    await at('#bench-name').fill('溪桥');
    await at('#bench-spec').selectOption('德鲁伊·恢复');
    await at('#bench-add button[type="submit"]').click();
    await view('plan');
    await at('#out').selectOption('角色03-测试服');
    await at('#in').selectOption('溪桥');
    await at('#replace').click();
    await view('roster');
    await at('[data-member="2"][data-spell="102342"]').check();
    await view('plan');
    assert.match(await value('#coverage'), /3 \/ 3/);
    assert.match(await round(1).innerText(), /溪桥 给 角色02-测试服 铁木树皮/);
    await at('#preset').selectOption('practice');
    assert.equal(await at('.round').count(), 3);
    await at('#preset').selectOption('team');
    assert.match(await value('#coverage'), /3 \/ 3/);
    await view('roster');
    await at('#import-roster').click();
    const addonRoster = Array.from({length:20}, (_, i) => ({name:'团员' + String(i+1).padStart(2,'0'),realm:'白银之手'}));
    await at('#raw').fill(JSON.stringify({format:'wowbutler-raid',version:1,roster:addonRoster}));
    const firstSpec = at('#import-preview select').first();
    await firstSpec.selectOption('德鲁伊·恢复');
    await at('#apply-roster').click();
    assert.match(await value('.member:first-child'), /团员01-白银之手[\s\S]*德鲁伊·恢复/);
    await at('[data-member="0"][data-spell="102342"]').check();
    const downloadPromise = page.waitForEvent('download');
    await at('#save-roster').click();
    const download = await downloadPromise;
    const filePath = await download.path();
    await page.reload();
    await at('#import-roster').click();
    await at('#roster-file').setInputFiles(filePath);
    await at('#import-preview b').first().waitFor();
    await at('#apply-roster').click();
    assert.match(await value('.member:first-child'), /团员01-白银之手/);
    assert.ok(await at('[data-member="0"][data-spell="102342"]').isChecked());

    await view('guide');
    const journalRow = (id) => at('#encounter-journal [data-section="' + id + '"]');
    const markerKeys = (id) => journalRow(id).locator(':scope > .journal-heading [data-mark]').evaluateAll(nodes => nodes.map(n => n.dataset.mark));
    assert.deepEqual(await markerKeys(1290779), ['interrupt', 'deadly']);
    assert.deepEqual(await markerKeys(1298367), ['tank']);
    assert.deepEqual(await markerKeys(1286834), ['healer']);
    assert.deepEqual(await markerKeys(1302505), ['damage']);
    assert.deepEqual(await markerKeys(1295905), ['mythic']);
    await journalRow(1290779).locator('[data-mark="interrupt"] .wb-term').hover();
    assert.match(await spellTip.innerText(), /可打断技能[\s\S]*读条/);
    await journalRow(1302505).locator('[data-mark="damage"] .wb-term').focus();
    assert.match(await spellTip.innerText(), /伤害输出预警[\s\S]*转火/);
    await at('[data-wb-glossary-toggle]').uncheck();
    await journalRow(1290779).getByRole('button', {name: '恶意'}).click();
    assert.match(await value('#mechanic-alerts'), /1.5 秒[\s\S]*500,309/);
    assert.match(await at('#mechanic-alerts a.source-link').getAttribute('href'), /1290779\?dd=16/);
    assert.equal(await at('#boss').inputValue(), '1290779');
    assert.deepEqual(await markerKeys(1318329), ['deadly']);
    assert.deepEqual(await markerKeys(1306086), ['mythic']);
    await journalRow(1318329).getByRole('button', { name: '钙化尸骸' }).click();
    assert.match(await value('#mechanic-alerts'), /毒蛇之咬的子效果[\s\S]*穿透免疫[\s\S]*1,250,110/);
    assert.equal(await spellTip.isVisible(), false);
    await at('[data-wb-glossary-toggle]').check();
    const stage = (id) => at('[data-stage="' + id + '"]').click();
    const filter = (id) => at('[data-filter="' + id + '"]').click();
    const count = () => at('#encounter-journal [data-section]').count();
    assert.equal(await count(), 13);
    for (const [id, expected] of [['tank', 1], ['healer', 1], ['damage', 1], ['interrupt', 2], ['deadly', 4]]) {
      await filter(id);
      assert.equal(await count(), expected);
    }
    await filter('interrupt');
    await stage('p2');
    assert.equal(await count(), 1);
    assert.equal(await at('#boss').inputValue(), '1290779');
    await stage('interlude');
    assert.equal(await count(), 0);
    assert.equal(await at('#play').count(), 0);
    await at('[data-clear-filter]').click();
    assert.equal(await count(), 3);
    await stage('p3');
    await filter('interrupt');
    assert.equal(await at('#boss').inputValue(), '1310764');
    for (const [branch, result] of [['main', /风剪.*中断/], ['backup', /法术反制.*中断/], ['miss', /全团昏迷/]]) {
      await at('#motion-branch').selectOption(branch);
      await at('#next').click();
      await at('#next').click();
      assert.match(await value('.motion-readout'), result);
    }
    await stage('all');
    await filter('all');
    const ids = await at('#boss option').evaluateAll(options => options.map(o => o.value));
    for (const id of ids) {
      await at('#boss').selectOption(id);
      await at('#next').click();
      assert.match(await value('.motion-step'), /^2 \/ /);
    }
    await verifyUnitHud(page, ids);
    await at('#boss').selectOption('1292403');
    await at('#play').click();
    await page.waitForFunction(() => Number(document.querySelector('#motion-seek').value) > 0.25);
    await at('#play').click();
    await at('#next').click();
    await at('#motion-seek').fill('4');
    assert.match(await value('.motion-readout'), /孵化/);
    const before = await at('#mechanic-view').boundingBox();
    await at('#journal-toggle').click();
    assert.equal(await at('#guide-handbook').isVisible(), false);
    assert.ok((await at('#mechanic-view').boundingBox()).width > before.width);
    await at('#journal-toggle').click();
    await at('#search').fill('铁木');
    assert.equal(await at('.skill').count(), 1);
    assert.match(await value('.skill'), /90 秒/);
    await at('#search').fill('');
    const catalogIds = await at('.skill').evaluateAll(cards => cards.map(card => Number(card.dataset.skill)));
    assert.deepEqual(catalogIds.sort((a, b) => a - b), expectedSkillIds);
    await at('[data-skill="871"] .skill-title .wb-term').scrollIntoViewIfNeeded();
    await page.mouse.move(2, 2);
    await at('[data-skill="871"] .skill-title .wb-term').focus();
    assert.deepEqual(await spellTip.locator('.wb-tip-stats span').allTextContents(), ['瞬发', '3 分钟冷却']);
    for (const card of await at('[data-skill]').all()) {
      assert.equal(
        await colorOf(card.locator('.skill-title .wb-term')),
        await colorOf(card.locator('.spec-family b')),
      );
    }
    assert.match(
      await at('[data-skill="871"] .spec-badge img').getAttribute('src'),
      /warrior_protection\.png$/,
    );
    assert.equal(await at('[data-skill="6940"] .spec-badge').count(), 3);
    await at('#boss').selectOption('1298367');
    assert.equal(await at('#mechanic-alerts [data-term-id="journal.tank"]').count(), 1);
    await at('#boss').selectOption('1295905');
    assert.equal(await at('[data-mode="mob"]').isVisible(), false);
    await at('#boss').selectOption('1310764');
    assert.match(await value('#mechanic-alerts'), /可打断/);
    assert.equal(await at('#media-pane video, #media-pane iframe').count(), 0);
    await at('[data-mode="mob"]').click();
    await at('#media-pane img').first().evaluate((img) => img.decode());
    assert.equal(await at('#media-pane img').first().evaluate((img) => img.naturalWidth), 600);
    await at('#media-pane img').first().click();
    assert.ok(await at('dialog[open]').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await at('dialog[open]').count(), 0);
    await at('[data-mode="film"]').click();
    assert.ok(await at('#media-pane a[href*="bilibili.com"]').count() > 0);
    await page.route('**/videos/venomous-abyss/ulatek/*.mp4', route => route.abort());
    await at('.em-chapters select').selectOption('alternate');
    await at('.em-watch').getByText(/备用片段加载失败/).waitFor();
    assert.match(await at('#media-pane video').getAttribute('src'), /acidicExplosion\.mp4$/);
    await at('#boss').selectOption('1292403');
    assert.match(await value('#media-pane'), /卵/);
    await at('[data-mode="map"]').click();
    await at('[data-clip="wave-touches-egg"]').click();
    assert.equal(new URL(await at('#media-pane iframe').getAttribute('src')).searchParams.get('t'), '178');
    await stage('p3');
    assert.equal(await at('[data-clip="wave-touches-egg"]').count(), 0);
    assert.equal(await at('[data-mode="mob"]').isVisible(), false);
    await at('[data-mode="map"]').click();
    assert.equal(await at('#media-pane video, #media-pane iframe').count(), 0);
    await at('#glossary-index > summary').click();
    const term = (id) => at('#terms [data-term-id="' + id + '"]');
    const tip = page.getByRole('tooltip');
    await term('school.fire').hover();
    assert.match(await tip.innerText(), /伤害系别[\s\S]*火焰/);
    assert.equal(await tip.locator('.wb-tip-stats').count(), 0);
    await term('effect.bleed').focus();
    assert.match(await tip.innerText(), /持续效果[\s\S]*流血/);
    await page.keyboard.press('Tab');
    assert.match(await tip.innerText(), /冷却时间/);
    await page.keyboard.press('Escape');
    assert.equal(await tip.isVisible(), false);
    await term('school.arcane').click();
    assert.match(await tip.innerText(), /奥术/);
    const toggle = at('[data-wb-glossary-toggle]');
    await toggle.uncheck();
    await term('school.fire').hover();
    assert.equal(await tip.isVisible(), false);
    assert.equal(await term('school.fire').getAttribute('tabindex'), '-1');
    await page.reload();
    assert.equal(await toggle.isChecked(), false);
    if (target.startsWith('http')) {
      const other = await page.context().newPage();
      await other.goto(target);
      await other.locator('[data-wb-glossary-toggle]').check();
      await page.waitForFunction(() => document.querySelector('[data-wb-glossary-toggle]').checked);
      await other.close();
    }
    await toggle.check();
    if (await at('#glossary-index').getAttribute('open') === null) await at('#glossary-index > summary').click();
    await at('.term-example .wb-term').hover();
    assert.match(await tip.innerText(), /火焰/);
    assert.match(await value('.term-example'), /1,200 点火焰伤害/);
    const actual = await page.evaluate(() => {
      const { remaining, solve, parseList, stringify } = TacticsAssignment;
      const a = { name: '甲', spec: '德鲁伊·恢复', load: [{ id: 102342, cd: 90, charges: 1 }] };
      const b = { ...a, name: '乙' };
      const [candidate] = TacticsAssignment.candidates([a]);
      const key = candidate.key;
      const use = (time) => ({ time, key });
      const ground = { name: '屏障', spec: '牧师·戒律', load: [{ id: 62618, cd: 180, charges: 1 }] };
      const windows = [1000, 4500, 10999, 11000].map((start) => ({ start, end: start, formation: 'stack' }));
      const groundCoverage = TacticsAssignment.raidPlan(windows, [ground], {});
      const sample = document.createElement('p');
      sample.textContent = '流血伤害、流血效果与 3,210 点自然伤害；未登记词。';
      WBGlossary.decorate(sample);
      WBGlossary.decorate(sample);
      const people = TacticsData.roster(false);
      function rejected(list) {
        try {
          parseList(list);
          return false;
        } catch {
          return true;
        }
      }
      return {
        aliases: [...sample.querySelectorAll('[data-term-id]')].map((n) => n.dataset.termId),
        numeric: sample.textContent.includes('3,210 点自然伤害'),
        atBoundary: [remaining(candidate, [use(0)], 89999), remaining(candidate, [use(0)], 90000)],
        charges: [59000, 90000, 179999, 180000].map((t) =>
          remaining({ ...candidate, charges: 2 }, [use(0), use(30000)], t),
        ),
        sequential: [179999, 180000].map((t) =>
          remaining({ ...candidate, charges: 2 }, [use(0), use(30000), use(90000)], t),
        ),
        independent: solve([0, 60000], [a, b], {}).filter(Boolean).length,
        activeUntilExpiry: groundCoverage.map(Boolean),
        roundTrip: JSON.stringify(parseList(stringify(people))) === JSON.stringify(people),
        invalidSpec: rejected(stringify(people).replace('德鲁伊·恢复', '法师·冰霜')),
        duplicateName: rejected(stringify(people).replace('苍原', '城壁')),
        missingImages: [...document.querySelectorAll('#guide img')]
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.src),
      };
    });
    assert.deepEqual(actual, {
      aliases: ['effect.bleed', 'effect.bleed', 'school.nature'],
      numeric: true,
      atBoundary: [1, 0],
      charges: [31, 0, 0, 0],
      sequential: [1, 0],
      independent: 2,
      activeUntilExpiry: [true, true, true, false],
      roundTrip: true,
      invalidSpec: true,
      duplicateName: true,
      missingImages: [],
    });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await view('raid');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const touch = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
    await touch.goto(target + '#view-guide');
    await touch.locator('#glossary-index > summary').tap();
    await touch.locator('#terms [data-term-id="effect.bleed"]').tap();
    assert.match(await touch.getByRole('tooltip').innerText(), /持续效果/);
    await touch.locator('#glossary-index > summary').tap();
    assert.equal(await touch.getByRole('tooltip').isVisible(), false);
    await touch.close();
    await verifySkillTagLibrary(browser);
    await verifySkillEnhancements(browser);
    await verifyDutiesAndEvidence(browser);
    assert.deepEqual(errors, []);
    console.log(
      'Chrome passed: tank and raid assignments, unified impact protection and recovery, cooldown conflicts, recorded tank hits and comparable fights, M8 interrupts and M7 control, team and practice switching, roster import and backup, 42 skills and talent/hero/S2 set previews isolated from scheduling, journal filters and deep links, HUD scenarios, reduced-motion timers, Chinese chapters and fallback, creature zoom and narrow layouts.',
    );
  } finally {
    await browser.close();
  }
}
verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
