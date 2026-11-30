'use strict';

// A second, independent team used by the cross-roster browser regressions.
async function importTeam(page, view) {
  const specIds = [250,104,264,65,1468,257,258,102,266,62,62,263,254,266,269,71,254,259,251,259];
  const roster = specIds.map((specId, index) => ({
    name: '角色' + String(index + 1).padStart(2, '0'), realm: '测试服', specId,
  }));
  await page.selectOption('#preset', 'team');
  await page.click('[data-view="roster"]');
  await page.click('#import-roster');
  await page.fill('#raw', JSON.stringify({ format: 'wowbutler-raid', version: 1, roster }));
  await page.click('#apply-roster');
  await page.click('[data-view="' + view + '"]');
}

module.exports = { importTeam };
