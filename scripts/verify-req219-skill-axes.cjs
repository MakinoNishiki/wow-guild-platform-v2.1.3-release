const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const entry = new URL(process.argv[2] || pathToFileURL(resolve('design-plans/req219-tactics/index.html')));
entry.searchParams.set('preset', 'practice');
entry.hash = 'view-skills';
const records = [
  [196718, '黑暗', 300, '天赋技能'], [64843, '神圣赞美诗', 180, '天赋技能'],
  [147362, '反制射击', 24, '天赋技能'], [6552, '拳击', 15, '7级默认习得'],
  [1766, '脚踢', 15, '6级默认习得'], [116705, '切喉手', 15, '天赋技能'],
];

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const at = s => page.locator(s);
    const tab = id => at('[data-view="' + id + '"]').click();
    const optionIds = s => s.locator('option').evaluateAll(options => options
      .filter(o => o.value.startsWith('[')).map(o => JSON.parse(o.value)[1]));
    await page.goto(entry.href);
    const tag = at('#skill-tag');
    await tag.selectOption('target.ally');
    await tag.selectOption('role.interrupt');
    assert.match(await at('#skill-applied').innerText(), /敌方（随所选效果确定）/);
    assert.equal(await at('#skill-applied [data-tag-id="target.ally"]').count(), 0);
    assert.ok(await tag.locator('option[value="target.ally"]').evaluate(o => o.disabled));
    assert.ok(await at('#skill-definitions [data-tag-id="target.enemy"]').isDisabled());
    assert.ok(await at('#skills [data-skill="6552"]').isVisible());
    await at('#skill-applied [data-tag-id="role.interrupt"]').click();
    await tag.selectOption('role.dispel');
    assert.ok(await tag.locator('option[value="target.ally"]').evaluate(o => !o.disabled));
    assert.ok(await tag.locator('option[value="target.enemy"]').evaluate(o => !o.disabled));
    await at('#skill-reset').click();
    for (const [id, name, cd, condition] of records) {
      await at('#search').fill(name);
      const card = at('[data-skill="' + id + '"]');
      const text = await card.innerText();
      assert.ok(text.includes('基础冷却 ' + cd + ' 秒') && text.includes(condition), name);
      assert.ok(await card.locator('.spicon').evaluate(async img => { await img.decode(); return img.naturalWidth >= 56; }), name);
    }
    const talents = await page.evaluate(() => {
      const get = (spec, load = []) => TacticsAssignment.availableLoad({ spec, load }).map(l => [l.id,l.cd,l.charges]);
      return {
        basic: get('战士·防护'), rogue: get('盗贼·敏锐'), unknown: get('待确认'), hunter: get('猎人·射击'),
        override: get('战士·武器', [{id:6552,cd:12,charges:2}]),
        specs: [147362,116705,64843,196718].map(id => TacticsAssignment.spellById.get(id).specs),
      };
    });
    assert.deepEqual(talents.basic, [[6552,15,1]]);
    assert.deepEqual(talents.rogue, [[1766,15,1]]);
    assert.deepEqual(talents.unknown, []);
    assert.deepEqual(talents.hunter, []);
    assert.deepEqual(talents.override, [[6552,12,2]]);
    assert.deepEqual(talents.specs[0], ['猎人·野兽控制','猎人·射击']);
    assert.deepEqual(talents.specs[1], ['武僧·酒仙','武僧·踏风']);
    assert.deepEqual(talents.specs[2], ['牧师·神圣']);
    assert.deepEqual(talents.specs[3], ['恶魔猎手·浩劫','恶魔猎手·复仇','恶魔猎手·噬灭']);

    await tab('roster');
    const raw = await page.evaluate(() => {
      const people = TacticsData.roster(false);
      Object.assign(people[8], {name:'测试黑暗', spec:'恶魔猎手·浩劫', load:[]});
      Object.assign(people[9], {name:'测试神牧', spec:'牧师·神圣', load:[]});
      people[12].load = []; people[14].load = []; people[15].load = []; people[17].load = [];
      return TacticsRoster.exportText(people, []);
    });
    await at('#import-roster').click();
    await at('#raw').fill(raw);
    await at('#apply-roster').click();
    await at('#editor').waitFor({state:'hidden'});
    const box = (index, id) => at('[data-member="' + index + '"][data-spell="' + id + '"]');
    assert.equal(await box(8,196718).locator('xpath=ancestor::*[@data-use][1]').getAttribute('data-use'),'protection');
    assert.equal(await box(9,64843).locator('xpath=ancestor::*[@data-use][1]').getAttribute('data-use'),'recovery');
    assert.equal(await box(15,6552).locator('xpath=ancestor::*[@data-use][1]').getAttribute('data-use'),'interrupt');
    const personal = at('.member').nth(1).locator('[data-use="personal"]');
    assert.equal(await personal.evaluate(el=>el.open),false);
    await personal.locator('summary').click();
    await box(1,22812).uncheck();
    assert.ok(await personal.evaluate(el=>el.open));
    assert.ok(await box(1,22812).isVisible());
    for (const [i,id] of [[15,6552],[17,1766]]) {
      assert.ok(await box(i,id).isChecked() && await box(i,id).isDisabled());
    }
    for (const [i,id] of [[8,196718],[9,64843],[12,147362],[14,116705]]) {
      assert.equal(await box(i,id).isChecked(), false);
      await box(i,id).check();
    }
    await box(15,97462).check();
    await page.reload();
    await tab('roster');
    for (const [i,id] of [[8,196718],[9,64843],[12,147362],[14,116705]]) assert.ok(await box(i,id).isChecked());

    await tab('raid');
    const filter = at('[data-axis-filter]');
    const first = at('[data-assignee="0"]');
    await filter.selectOption('chance');
    assert.deepEqual(await optionIds(first),[196718]);
    await first.selectOption(JSON.stringify(['测试黑暗',196718]));
    assert.match(await at('.axis-row').first().innerText(),/15%几率规避/);
    await at('[data-assignee="1"]').selectOption(JSON.stringify(['测试黑暗',196718]));
    assert.match(await at('#axis-error-1').innerText(),/冷却/);
    await filter.selectOption('life');
    assert.deepEqual(await optionIds(at('[data-assignee="1"]')),[97462]);
    assert.equal(await first.inputValue(),JSON.stringify(['测试黑暗',196718]));
    await filter.selectOption('reduce');
    assert.ok((await optionIds(at('[data-assignee="1"]'))).every(id=>[51052,62618,98008,31821].includes(id)));
    await filter.selectOption('heal');
    assert.equal(await at('[data-assignee]').count(),0);
    await at('[data-edit-recovery="0"]').click();
    const healOptions = await optionIds(at('[data-recovery-editor="0"] [data-duty-role="primary"]'));
    assert.ok(healOptions.includes(64843) && healOptions.every(id=>[740,115310,64843].includes(id)));
    await at('[data-recovery-editor="0"] [data-duty-role="primary"]').selectOption(JSON.stringify(['测试神牧',64843]));
    await filter.selectOption('mana');
    assert.equal(await at('.axis-row').count(),0);
    assert.deepEqual(await at('#axis-extras-body [data-duty-template] option').allTextContents(), ['治疗资源窗口 · 治疗回蓝']);
    await tab('duties');
    await at('#duties [data-duty-row="malice"]').click();
    const primary = at('#duties [data-duty-role="primary"]');
    const interrupts = await optionIds(primary);
    for (const id of [147362,6552,1766,116705]) assert.ok(interrupts.includes(id), 'missing interrupt ' + id);
    assert.ok(!interrupts.includes(46968) && !interrupts.includes(196718) && !interrupts.includes(64843));
    await primary.selectOption(JSON.stringify(['山脊',6552]));
    await at('#duties [data-duty-row="malice2"]').click();
    await primary.selectOption(JSON.stringify(['山脊',6552]));
    assert.match(await at('#duties .duty-editor .duty-error').innerText(),/还差 5 秒/);
    await at('#duties [data-duty-scenario]').selectOption('m7');
    const controls = await optionIds(primary);
    assert.ok(controls.includes(119381));
    assert.ok(controls.every(id=>[119381,116844,46968,179057,1234195].includes(id)));
    assert.deepEqual(errors,[]);
    console.log('Chrome passed: six spell cards and game icons, core/talent and specializations, roster import/toggle/reload, six raid-axis filters, stage and cooldown rejection, M8 interrupt vs M7 control.');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
