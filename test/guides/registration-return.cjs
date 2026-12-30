'use strict';
// BUG-179. Use the real homepage, SDK, guide router and disposable guide DB.
// All registration and email verification traffic ends at the in-memory fixture.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { start } = require('./share.cjs');
const root = path.resolve(__dirname, '../..');

async function exercise(browser, t, scenario) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  const errors = [], requests = [], events = [], navigations = [];
  const user = { ...t.accounts.author, email: 'author@example.test', email_confirmed_at: new Date().toISOString() };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = [{alg:'HS256', typ:'JWT'}, {sub:user.id, role:'authenticated', exp}]
    .map(v => Buffer.from(JSON.stringify(v)).toString('base64url')).join('.') + '.synthetic-signature';
  const session = {user, access_token:access, refresh_token:'fixture-refresh', token_type:'bearer', expires_in:3600, expires_at:exp};
  page.on('pageerror', err => errors.push(err.message));
  await page.exposeFunction('recordEvent', row => events.push(row));
  await page.addInitScript(() => { window.__wbTrackTestSink = window.recordEvent; });
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname;
    const json = (value, status = 200) => route.fulfill({json:value, status});
    if (url.origin !== t.origin) {
      if (req.isNavigationRequest()) errors.push('unexpected external navigation');
      return route.abort();
    }
    if (p === '/') {
      if (req.isNavigationRequest()) navigations.push(p);
      return route.fulfill({path:path.join(root, 'index.html')});
    }
    if (/^\/(?:css|js|assets)\/[\w./-]+\.(?:css|js|svg|png|woff2?)$/.test(p) && !p.includes('..')) {
      return route.fulfill({path:path.join(root, p)});
    }
    if (p === '/api/supabase-config') return json({url:t.origin, anonKey:'test-local-only'});
    if (p === '/api/auth-email-config') return json({enabled:true});
    if (p.startsWith('/auth/v1/')) {
      requests.push(p);
      if (p === '/auth/v1/signup') return json({user:{...user, email_confirmed_at:null}});
      if (p === '/auth/v1/verify') {
        const body = req.postDataJSON();
        if (body.type !== 'signup' || body.email !== user.email) errors.push('unexpected verification request');
        return body.token === '123456' ? json(session) : json({error_code:'otp_expired', msg:'Invalid code'},403);
      }
      if (p === '/auth/v1/token') return json(session);
      if (p === '/auth/v1/user') return json(user);
      errors.push('unexpected auth endpoint');
      return json({},404);
    }
    if (p.startsWith('/rest/v1/')) return json([]);
    if (p.startsWith('/api/guides/')) {
      const headers = req.headers();
      if (headers.authorization === 'Bearer ' + access) headers.authorization = 'Bearer author';
      return route.continue({headers});
    }
    if (p.startsWith('/api/')) return json({});
    return route.continue();
  });
  const registrations = () => events.filter(e => e.event === 'user_register').map(e => e.props);
  const article = scenario === 'article';
  const external = scenario === 'external';
  const home = scenario === 'home';
  const target = '/guides/#' + (article ? 'post/' + t.id : 'editor');
  try {
    if (home) {
      await page.goto(t.origin + '/');
      await page.waitForURL(t.origin + '/#/home');
      assert.equal(await page.isVisible('#authOverlay'),false);
      await page.click('#iaLoginBtn');
    } else if (external) {
      await page.goto(t.origin + '/?auth=login&returnTo=' + encodeURIComponent('https://example.invalid/guides/#editor'));
    } else {
      await page.goto(article ? t.url : t.origin + target);
      await page.locator(article ? '#like' : '#continue').click();
    }
    await page.locator('#authLoginBtn').waitFor();
    assert.equal(new URL(page.url()).search, '');
    if (scenario === 'login') {
      await page.fill('#authEmail',user.email);
      await page.fill('#authPassword','LocalOnly123');
      await page.click('#authLoginBtn');
    } else {
      await page.getByText('立即注册',{exact:true}).click();
      await page.fill('#regDisplayName',user.user_metadata.display_name);
      await page.fill('#regEmail',user.email);
      await page.fill('#regPassword','LocalOnly123');
      await page.click('#authRegisterBtn');
      await page.fill('#authEmailCode','000000');
      await page.click('#authEmailSubmit');
      await page.locator('#authEmailHint:visible').waitFor();
      assert.ok(await page.isVisible('#authEmailPanel'));
      assert.deepEqual(registrations(),[]);
      assert.equal(new URL(page.url()).pathname, '/');
      await page.fill('#authEmailCode','123456');
      await page.click('#authEmailSubmit');
    }
    if (external || home) {
      await page.locator('#authOverlay').waitFor({state:'hidden'});
      assert.equal(page.url(),t.origin + '/#/home');
    } else {
      await page.waitForURL(t.origin + target);
      await page.locator(article ? '.post h1' : '#saveDraft').waitFor();
      if (article) assert.equal(await page.textContent('.post h1'), '如何把爆发留给下一次转火？');
      assert.equal(await page.isVisible('#login'),false);
    }
    const methods = requests.filter(p => p !== '/auth/v1/user');
    assert.deepEqual(methods,scenario === 'login' ? ['/auth/v1/token'] : ['/auth/v1/signup','/auth/v1/verify','/auth/v1/verify']);
    assert.deepEqual(registrations(),scenario === 'login' ? [] : [{}]);
    assert.deepEqual(navigations, ['/'], 'the main page must not reload and discard returnTo');
    assert.doesNotMatch(JSON.stringify(events), /(?:author@example\.test|LocalOnly123|"123456"|returnTo=|fixture-refresh)/);
    assert.deepEqual(errors,[]);
    console.log('PASS',scenario,'user_register:',registrations().length);
    return events.filter(e => e.event === 'user_register');
  } finally { await page.close(); }
}

async function checkRegistration(browser) {
  const t = await start(), events = [];
  try {
    for (const name of ['article','editor','external','login','home']) events.push(...await exercise(browser,t,name));
    return events;
  } finally { await t.close(); }
}
module.exports = checkRegistration;

if (require.main === module) (async () => {
  const browser = await chromium.launch();
  try { await checkRegistration(browser); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
