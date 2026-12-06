// ---- playwright-cli run-code --filename=...；真实主站与 SDK，HTTP Auth 是合成替身 ----
async page => {
  const passed = [], errors = [], blocked = new Set(), outsideResponses = [];
  const check = (value, name) => { if (!value) throw new Error(name); passed.push(name); };
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    blocked.add(url.hostname); return route.abort();
  });
  page.on('pageerror', error => errors.push(error.name));
  page.on('response', response => { if (new URL(response.url()).hostname !== '127.0.0.1') outsideResponses.push(response.status()); });
  await page.goto('http://127.0.0.1:18229/?auth=login');
  await page.waitForFunction(() => window.AuthEmailUI?.enabled());
  await page.locator('#authLoginForm .auth-switch a').click();
  const email = 'browser-' + Date.now() + '@example.test';
  await page.locator('#regDisplayName').fill('浏览器合成团员');
  await page.locator('#regEmail').fill(email);
  await page.locator('#regPassword').fill('Browserpass123');
  await page.locator('#authRegisterBtn').click();
  await page.locator('#authEmailPanel').waitFor({ state:'visible' });
  check(await page.evaluate(() => !CloudSync.getCachedUser()), 'pending_registration_has_no_main_user');
  check(await page.evaluate(() => !localStorage.getItem('wow_raid_supabase')), 'pending_registration_has_no_main_storage');
  check(await page.locator('#authEmailResend').isDisabled(), 'signup_resend_cooldown');
  await page.locator('#authEmailCode').fill('000000');
  await page.locator('#authEmailSubmit').click();
  await page.waitForFunction(() => document.getElementById('authEmailHint').textContent.includes('无效'));
  check(await page.locator('#authEmailPanel').isVisible(), 'wrong_otp_stays_pending');
  await page.locator('#authEmailCode').fill('012345');
  await page.locator('#authEmailSubmit').click();
  await page.waitForFunction(() => !!CloudSync.getCachedUser());
  await page.locator('#authOverlay').waitFor({ state:'hidden' });
  check(await page.locator('#authOverlay').isHidden(), 'verified_registration_enters_main_site');
  check(await page.evaluate(() => !!localStorage.getItem('wow_raid_supabase')), 'verified_main_session_persists');
  // signup verify 的 OTP AMR 原生允许恢复类例外；普通原密码合同必须密码重登。
  await page.locator('#userMenuTrigger').click();
  await page.locator('#userMenuDropdown button').filter({ hasText:'退出登录' }).click();
  await page.locator('#iaLoginBtn').click();
  await page.locator('#authEmail').fill(email);
  await page.locator('#authPassword').fill('Browserpass123');
  await page.locator('#authLoginBtn').click();
  await page.locator('#authOverlay').waitFor({ state:'hidden' });
  await page.locator('#userMenuTrigger').click();
  await page.locator('#userMenuDropdown button').filter({ hasText:'账号设置' }).click();
  await page.locator('.uc-tab[data-tab="password"]').click();
  await page.locator('#ucPwCurrent').fill('wrong');
  await page.locator('#ucPwNew').fill('Browserpass456');
  await page.locator('#ucPwConfirm').fill('Browserpass456');
  await page.locator('#ucPwSubmitBtn').click();
  await page.waitForFunction(() => document.getElementById('ucPwHint').textContent.includes('当前密码错误'));
  check(await page.locator('#ucReauth').isHidden(), 'recent_session_does_not_require_otp');
  await page.locator('#ucPwCurrent').fill('Browserpass123');
  await page.locator('#ucPwSubmitBtn').click();
  await page.waitForFunction(() => !CloudSync.getCachedUser());
  await page.locator('#authLoginForm').waitFor({ state:'visible' });
  check(await page.evaluate(() => !localStorage.getItem('wow_raid_supabase')), 'successful_change_clears_main_storage');
  check(await page.locator('#ucPwNew').inputValue() === '', 'successful_change_clears_password_inputs');
  check((await page.locator('#authError').textContent()).includes('密码已修改'), 'password_change_persistent_login_notice');
  return { passed:passed.length, checks:passed, pageErrors:errors, blockedOrigins:[...blocked], externalResponses:outsideResponses.length };
}
