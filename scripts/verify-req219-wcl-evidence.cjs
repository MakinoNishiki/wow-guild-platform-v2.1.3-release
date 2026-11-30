'use strict';

const assert = require('node:assert/strict');
const makeRoute = require('../lib/wclTankRoute.cjs');
const guild = '87b03d03-3f02-404d-b97d-e76b48da0ea1';
const code = 'FixtureTankABCD1';

function fixture() {
  const state = { allowed: new Set(['find-wcl']), linked: true, visibility: 'public', queries: 0 };
  const deps = {
    verifyTokenCached: async token => token === 'fixture' ? { id: 'tester' } : null,
    isGuildUuid: id => id === guild,
    hasGuildPermission: async (id, user, role) => state.allowed.has(role),
    supabaseRestGet: async () => ({ status: 200, body: state.linked ? [{ id: 'activity' }] : [] }),
    wclClientQuery: async (query, variables) => {
      assert.equal(variables.code, code);
      state.queries++;
      if (state.wclError) throw Object.assign(Error('服务器未配置 WCL 凭证'), { wclStatus: 500 });
      const fight = { id: 5, startTime: 0, endTime: 9000, encounterID: 3492, difficulty: 5, phaseTransitions: [] };
      let report;
      if (query.includes('visibility')) {
        report = { visibility: state.visibility, startTime: 1795264207757, fights: state.empty ? [] : [fight] };
      } else if (query.includes('playerDetails')) {
        report = { p5: { data: { playerDetails: { tanks: [
          { id: 4, guid: 333, name: '原始玩家私名', region: 'CN', server: '样本服', type: 'Druid', specs: [{ spec: 'Guardian' }] }
        ] } } } };
      } else {
        report = { ev: { data: [
          { fight: 5, type: 'cast', timestamp: 1100, abilityGameID: 1298367, sourceID: 21, targetID: 4 },
          { fight: 5, type: 'damage', timestamp: 1400, abilityGameID: 1298369, sourceID: 21, targetID: 4, amount: 58, absorbed: 11 }
        ], nextPageTimestamp: state.multiPage ? state.queries * 1000 : null } };
      }
      return { reportData: { report } };
    },
  };
  return { state, deps };
}

async function api() {
  const { state, deps } = fixture();
  const route = makeRoute(deps);
  const request = (token = 'fixture', source = code, guildId = guild) => new Promise((resolve, reject) => {
    let status;
    route({ headers: { authorization: token && 'Bearer ' + token } }, {
      writeHead(s, headers) { status = s; assert.match(headers['Cache-Control'], /no-store/); },
      end(data) { resolve({ status, body: JSON.parse(data) }); },
    }, {}, new URLSearchParams({ guildId, code: source })).catch(reject);
  });
  assert.equal((await request('')).status, 401);
  assert.equal((await request('expired')).status, 401);
  assert.equal((await request('fixture', code, 'bad')).status, 400);
  assert.equal((await request('fixture', 'invalid')).status, 400);
  state.allowed.clear();
  assert.equal((await request()).status, 403);
  state.allowed.add('stats'); state.linked = false;
  assert.equal((await request()).status, 403);
  assert.equal(state.queries, 0);
  state.linked = true;
  const first = await request();
  assert.equal(first.status, 200);
  assert.equal(first.body.fights[0].tanks[0].spec, '德鲁伊·守护');
  assert.deepEqual(first.body.fights[0].events[1], [1400, 'hit', 1298369, 21, 4, 58, 11]);
  assert.doesNotMatch(JSON.stringify(first), /原始玩家私名|样本服|"guid"/);
  state.allowed = new Set(['find-wcl']); state.linked = false;
  state.visibility = 'unlisted';
  assert.equal((await request()).status, 422);
  state.visibility = 'public'; state.wclError = true;
  assert.equal((await request()).status, 500);
  state.wclError = false;
  const other = await request('fixture', 'https://cn.warcraftlogs.com/reports/' + code + '?fight=7');
  assert.equal(other.status, 422);
  state.multiPage = true;
  assert.match((await request()).body.message, /单场战斗/);
  assert.equal((await request()).status, 429);
  console.log('API 校验通过：匿名、过期登录、公会权限、已关联报告、日志可见性、逐击、匿名化、场次、缺配置与查询上限。');
}

async function browserCheck(base) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const baseURL = new URL('/raid-planner/?preset=practice#view-plan', base);
    const origin = baseURL.origin;
    await page.route('**/api/supabase-config', route => route.fulfill({ json: { url: origin, anonKey: 'fixture-anon' } }));
    await page.goto(baseURL.href);
    const logs = page.locator('#tank-evidence details[data-tank-fold="logs"]');
    const openLogs = async () => {
      if (!await logs.getAttribute('open').then(open => open !== null)) await logs.locator(':scope > summary').click();
    };
    await openLogs();
    // Historical fights remain usable evidence inside a plan, independently of the roster selector.
    const reference = logs.locator('[data-tank="reference"] select');
    for (const number of [4,5]) {
      const key = 'YNn3RvaJHy2Fz9fC/' + number;
      await reference.selectOption(key);
      assert.equal(await reference.inputValue(), key);
      const pending = page.waitForEvent('download');
      await logs.getByRole('button', { name: '下载参考事件' }).click();
      const download = await pending;
      const sample = JSON.parse(await require('node:fs/promises').readFile(await download.path(), 'utf8')).fights[0];
      assert.equal(sample.fight, number);
      assert.equal(sample.report, 'YNn3RvaJHy2Fz9fC');
      assert(sample.events.length > 0);
    }
    const online = logs.getByRole('button', { name: '读取公开 WCL' });
    const input = logs.locator('.tank-online input');
    const status = logs.locator('.tank-file-status');
    await input.fill(code); await online.click();
    await status.filter({ hasText: '请先到魔兽管家首页登录' }).waitFor();
    const fileWait = page.waitForEvent('download');
    await logs.getByRole('button', { name: '下载参考事件' }).click();
    const file = await fileWait;
    const bundle = JSON.parse(await require('node:fs/promises').readFile(await file.path(), 'utf8'));
    bundle.fights[0].report = code;
    await logs.locator('input[type=file]').setInputFiles({
      name:'逐击样本.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(bundle)),
    });
    await status.filter({hasText:'已导入 1 场'}).waitFor();
    await page.reload(); await openLogs();
    assert.equal(await logs.locator('[data-tank="reference"] select').inputValue(), code + '/' + bundle.fights[0].fight);
    const user = { id: guild, aud: 'authenticated', role: 'authenticated', email: 'test@example.invalid' };
    const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
    const exp = Math.floor(Date.now()/1000) + 3600;
    const token = b64({typ:'JWT',alg:'HS256'})+'.'+b64({sub:user.id, exp, role:'authenticated'})+'.fixture';
    await page.evaluate(({user,token,exp,guild})=>{
      localStorage.setItem('wow_raid_supabase', JSON.stringify({access_token:token,token_type:'bearer',refresh_token:'fixture',expires_in:3600,expires_at:exp,user}));
      localStorage.setItem('wow_raid_last_guild:'+user.id,guild);
    },{user,token,exp,guild});
    await page.route('**/auth/v1/user', route=>route.fulfill({json:user}));
    const sample = structuredClone(bundle);
    sample.fights[0].report = 'SecondTankABCD12';
    const requestedCode = sample.fights[0].report;
    await page.route('**/api/wcl/tank-evidence?*', route=>{
      assert.equal(route.request().headers().authorization, 'Bearer '+token);
      assert.equal(new URL(route.request().url()).searchParams.get('guildId'),guild);
      assert.equal(new URL(route.request().url()).searchParams.get('code'), requestedCode);
      return route.fulfill({json:sample});
    });
    await page.reload(); await openLogs();
    await input.fill(requestedCode); await online.click();
    await status.filter({hasText:'已导入 1 场'}).waitFor();
    await input.fill(requestedCode); await online.click();
    await status.filter({hasText:'样本没有重复计入'}).waitFor();
    console.log('Chrome 正式路径校验通过：访客提示、下载、文件导入、刷新回读、登录会话下读取公开报告与重复去重。');
  } finally { await browser.close(); }
}

api().then(() => process.argv[2] && browserCheck(process.argv[2])).catch(e => { console.error(e); process.exitCode = 1; });
