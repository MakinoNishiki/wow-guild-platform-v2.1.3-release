'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
async function verify() {
  const base = process.argv[2] || 'http://127.0.0.1:65374/design-plans/req219-tactics/?preset=practice';
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const at = (id) => page.locator('#' + id);
    const go = async () => {
      await page.goto(base + '#view-formation');
      await at('fm-detail').locator('h3').waitFor();
    };
    const bindings = () => at('fm-unit').locator('optgroup').first().locator('option').allTextContents();
    const copyTemplate = async () => {
      if (!(await at('fm-files').evaluate((e) => e.open))) await at('fm-files').locator('summary').click();
      const dl = page.waitForEvent('download');
      await at('fm-export').click();
      const file = await dl;
      return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
    };
    const putTemplate = async (t) => {
      await at('fm-file').setInputFiles({
        name: '测试模板.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(t)),
      });
    };
    const mapXY = async (x, y) =>
      at('fm-board').evaluate(
        (e, [x, y]) => {
          const p = new DOMPoint(x, y).matrixTransform(e.getScreenCTM());
          return [p.x, p.y];
        },
        [x, y],
      );
    const move = async (id, dx, dy) => {
      const unit = page.locator('#fm-board [data-unit="' + id + '"]');
      const geometry = async () =>
        unit.evaluate((e) => [e.transform.baseVal[0].matrix.e, e.transform.baseVal[0].matrix.f]);
      const start = await geometry();
      const a = await mapXY(...start),
        b = await mapXY(start[0] + dx, start[1] + dy);
      await page.mouse.move(...a);
      await page.mouse.down();
      await page.mouse.move(...b, { steps: 8 });
      await page.mouse.up();
      const end = await geometry();
      assert(Math.abs(end[0] - start[0] - dx) < 2 && Math.abs(end[1] - start[1] - dy) < 2, 'drag ' + id);
    };
    await go();
    assert.match(await at('fm-summary').textContent(), /20\/20/);
    assert.equal(await at('fm-board').locator('[data-unit^="p"]').count(), 20);
    const positions = () => at('fm-board').locator('[data-unit^="p"]').evaluateAll(nodes =>
      Object.fromEntries(nodes.map(n => [n.dataset.unit, n.getAttribute('transform')])));
    const gameSize = await page.evaluate(async () => {
      const img = new Image();
      img.src = document.querySelector('#fm-terrain image').getAttribute('href');
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
    assert.deepEqual(gameSize, [2123, 1188]);
    const pickup = await positions();
    await page.getByRole('button', { name: '战术底图' }).click();
    assert.equal(await at('fm-terrain').locator('image').count(), 0);
    assert.deepEqual(await positions(), pickup);
    await page.reload();
    assert.equal(await page.getByRole('button', { name: '战术底图' }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: '游戏场景' }).click();
    await at('fm-steps').locator('[data-step=shield]').click();
    await at('fm-board').scrollIntoViewIfNeeded();
    await move('egg3', 28, 18);
    await at('fm-unit').selectOption('p3');
    const original = await at('fm-person').inputValue();
    const order = await bindings();
    const initialRoster = await page.evaluate(() =>
      Array.from(document.querySelector('#fm-person').options)
        .slice(1)
        .map((o) => o.value),
    );
    await at('fm-lock').check();
    await at('fm-steps').locator('[data-step=bubble]').click();
    assert.equal(await at('formation').locator('[data-route],[data-way],#fm-waypoint,#fm-all-routes').count(), 0);
    await at('fm-board').scrollIntoViewIfNeeded();
    await move('p3', 21, -10);
    await at('fm-board').focus();
    await page.keyboard.press('ArrowRight');
    const bubble = await positions();
    const selectStep = id => at('fm-steps').locator('[data-step=' + id + ']').click();
    await selectStep('pickup');
    const startPositions = await positions();
    await at('fm-play').click();
    await page.waitForFunction(() => +document.querySelector('#fm-seek').value >= 2.22);
    await at('fm-play').click();
    const paused = await positions();
    assert.notEqual(paused.p3, startPositions.p3);
    assert.notEqual(paused.p3, bubble.p3);
    await page.waitForTimeout(180);
    assert.deepEqual(await positions(), paused);
    await page.getByRole('button', { name: '战术底图' }).click();
    assert.deepEqual(await positions(), paused);
    await at('fm-seek').fill('3');
    assert.deepEqual(await positions(), bubble);
    await at('fm-play').click();
    await at('fm-play').filter({ hasText: '重新播放' }).waitFor({ timeout: 15000 });
    const endPositions = await positions();
    await selectStep('adds');
    assert.deepEqual(await positions(), endPositions);
    await at('fm-play').click();
    await page.locator('[data-view=brief]').click();
    const stopped = await at('fm-seek').inputValue();
    await page.waitForTimeout(160);
    assert.equal(await at('fm-seek').inputValue(), stopped);
    await page.locator('[data-view=formation]').click();
    await selectStep('bubble');
    await at('fm-files').locator('summary').click();
    await at('fm-name').fill('三号蛋进罩落点');
    await at('fm-name').press('Tab');
    await at('fm-save').click();
    const template = await copyTemplate();
    assert(!JSON.stringify(template).includes(original), 'template contains a player');
    assert(template.frames.shield.positions.egg3 && template.frames.bubble.positions.p3);
    assert.equal(template.version, 4);
    assert(!JSON.stringify(template.frames).includes('routes'));
    assert(Object.keys(template.frames.first.positions).length === 0);
    const storedId = await at('preset').inputValue();
    const roster = await page.evaluate(
      (id) => JSON.parse(localStorage.getItem('wb:req219:formation:1:' + id)).people,
      storedId,
    );
    assert.equal(roster.length, 20);
    await page.reload();
    await at('fm-unit').selectOption('p3');
    assert.equal(await at('fm-person').inputValue(), original);
    assert(await at('fm-lock').isChecked());
    assert.deepEqual(await copyTemplate(), template);
    await at('fm-roster').click();
    const next = roster.map((p) => (p.name === original ? { ...p, name: '新到替补-测试服' } : p));
    await at('raw').fill(JSON.stringify({ format: 'wowbutler-roster', version: 1, roster: next }));
    await at('import-summary').filter({ hasText: '20 人' }).waitFor();
    await at('apply-roster').click();
    assert(await at('formation').isVisible(), 'return to the edited map after roster import');
    assert.match(await at('fm-summary').innerText(), /19\/20/);
    await at('fm-summary').click();
    assert.equal(await at('fm-unit').inputValue(), 'p3');
    assert.match(await at('fm-detail').innerText(), /锁定成员已离队/);
    await at('fm-detail')
      .getByRole('button', { name: /采用替补/ })
      .click();
    assert.match(await at('fm-summary').innerText(), /20\/20/);
    assert.equal(await at('fm-person').inputValue(), '新到替补-测试服');
    assert.deepEqual(
      (await bindings()).filter((_, i) => i !== 2),
      order.filter((_, i) => i !== 2),
    );
    assert.deepEqual(await copyTemplate(), template);
    await at('fm-save').click();
    await page.reload();
    await at('fm-unit').selectOption('p3');
    assert.equal(await at('fm-person').inputValue(), '新到替补-测试服');
    const planDownload = page.waitForEvent('download');
    await at('fm-share').click();
    const portable = JSON.parse(await fs.readFile(await (await planDownload).path(), 'utf8'));
    assert.equal(portable.assigned.p3, '新到替补-测试服');
    assert(initialRoster.includes(original));
    await at('fm-impact').selectOption('hold');
    await page.locator('[data-view=brief]').click();
    await at('brief-member').selectOption('新到替补-测试服');
    assert.match(await at('brief-personal').textContent(), /3 号蛋搬运[\s\S]*留守首领/);
    await page.locator('[data-view=formation]').click();
    const changed = await copyTemplate();
    assert.equal(changed.slots[2].impact, 'hold');
    await putTemplate({ version: 99 });
    await at('fm-status').filter({ hasText: '不匹配' }).waitFor();
    assert.deepEqual(await copyTemplate(), changed);
    page.once('dialog', (d) => d.accept());
    await putTemplate(template);
    await at('fm-status').filter({ hasText: '已载入模板' }).waitFor();
    assert.deepEqual(await copyTemplate(), template);
    // A fresh context can apply the same geometry to the independent example roster.
    const other = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await other.goto(base.split('?')[0] + '?preset=pull5#view-formation');
    await other.locator('#fm-unit option').first().waitFor({ state: 'attached' });
    await other.locator('#fm-files summary').click();
    await other
      .locator('#fm-file')
      .setInputFiles({
        name: '公会模板.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(template)),
      });
    await other.locator('#fm-status').filter({ hasText: '已载入模板' }).waitFor();
    await other.locator('#fm-unit').selectOption('p3');
    assert.match(await other.locator('#fm-person').inputValue(), /角色/);
    assert.equal(await other.locator('#fm-name').inputValue(), template.name);
    assert(await other.locator('#formation').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    other.once('dialog', (d) => d.accept());
    await other
      .locator('#fm-file')
      .setInputFiles({
        name: '含名单方案.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(portable)),
      });
    await other.locator('#fm-status').filter({ hasText: '已载入完整出团方案' }).waitFor();
    await other.locator('#fm-unit').selectOption('p3');
    assert.equal(await other.locator('#fm-person').inputValue(), '新到替补-测试服');
    const legacy = structuredClone(template);
    legacy.version = 1;
    for (const f of Object.values(legacy.frames)) {
      f.positions = {};
      f.routes = { p3: [[501, 160]] };
    }
    legacy.frames.bubble.positions.p3 = [500, 231];
    const converted = await other.evaluate(async t => (await TacticsFormation.readFile(t)).template, legacy);
    assert.deepEqual(converted.frames.bubble.positions.p3, [480, 370]);
    assert.equal(converted.version, 4);
    assert(!JSON.stringify(converted.frames).includes('routes'));
    assert(await other.locator('#fm-lock').isChecked());
    await other.locator('#fm-save').click();
    await other.reload();
    await other.locator('#fm-unit').selectOption('p3');
    assert.equal(await other.locator('#fm-person').inputValue(), '新到替补-测试服');
    const invalid = structuredClone(portable);
    invalid.assigned.p1 = invalid.assigned.p3;
    await other
      .locator('#fm-file')
      .setInputFiles({
        name: '错误分工.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(invalid)),
      });
    await other
      .locator('#fm-status')
      .filter({ hasText: /重复分工|不一致/ })
      .waitFor();
    assert.equal(await other.locator('#fm-person').inputValue(), '新到替补-测试服');
    await other.evaluate(t => {
      const key = 'wb:req219:formation:1:' + document.querySelector('#preset').value;
      const data = JSON.parse(localStorage.getItem(key));
      data.template = t;
      localStorage.setItem(key, JSON.stringify(data));
    }, legacy);
    await other.reload();
    await other.locator('#fm-status').filter({ hasText: '旧版手调落点已换算' }).waitFor();
    await other.locator('#fm-unit').selectOption('p3');
    await other.locator('[data-step=bubble]').click();
    assert.equal(await other.locator('#fm-board [data-unit=p3]').getAttribute('transform'), 'translate(480 370)');
    assert.equal(await other.locator('#fm-person').inputValue(), '新到替补-测试服');
    await other.locator('#fm-save').click();
    await other.reload();
    await other.locator('[data-step=bubble]').click();
    assert.equal(await other.locator('#fm-board [data-unit=p3]').getAttribute('transform'), 'translate(480 370)');
    await other.close();
    // Confirm a newly required skill leaves a visible error if missing.
    await at('fm-unit').selectOption('p3');
    await at('fm-detail').locator('.fm-rule summary').click();
    await at('fm-skill').selectOption('62618');
    assert.match(await at('fm-detail').innerText(), /核对该成员的专精与已确认技能/);
    assert.deepEqual(errors, []);
    console.log(
      'PASS 游戏原图、双底图同位、逐帧播放/暂停/定位/重播、编辑落点、旧模板迁移、20人实拖、键盘、锁定换人、保存刷新、文件往返、个人作业与窄屏',
    );
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
