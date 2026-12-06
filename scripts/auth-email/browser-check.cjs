// ---- 交给playwright-cli run-code执行；不是Node单元测试 ----
async page => {
  const requests = [], errors = [], blockedOrigins = new Set(), externalResponses = [];
  await page.context().route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:18227') return route.continue();
    blockedOrigins.add(url.origin); return route.abort();
  });
  const passed = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', error => errors.push(error.name));
  page.on('response', response => { if (!response.url().startsWith('http://127.0.0.1:18227/')) externalResponses.push(response.status()); });
  const check = (value, name) => { if (!value) throw new Error(name); passed.push(name); };
  const text = () => page.locator('#flow').textContent();
  await page.goto('http://127.0.0.1:18227/');
  await page.locator('#display-name').fill('演示团员');
  await page.locator('#email').fill('demo@example.test');
  await page.locator('#new-password').fill('Sample1234');
  await page.locator('#confirm-password').fill('Sample1234');
  await page.locator('#submit').click();
  await page.locator('#otp').fill('000000');
  await page.locator('#submit').click();
  if (!(await page.locator('#error').textContent()).includes('无效')) throw new Error('Wrong demo code must stay on the verification form');
  await page.locator('#otp').fill('654321');
  await page.locator('#submit').click();
  await page.locator('#finish').click();
  if (!(await page.locator('#flow').textContent()).includes('个人空间')) throw new Error('Verified registration must continue to personal space, not another login');
  passed.push('register_wrong_code_then_confirm_and_enter_personal_space');
  await page.locator('.rp-guide [data-route=password]').click();
  await page.locator('#current-password').fill('wrong');
  await page.locator('#new-password').fill('Sample1234');
  await page.locator('#confirm-password').fill('Sample1234');
  await page.locator('#submit').click();
  check((await page.locator('#error').textContent()).includes('原密码不正确'), 'wrong_old_password_keeps_form');
  await page.locator('#current-password').fill('Oldpass123');
  await page.locator('#submit').click();
  check((await text()).includes('密码已修改') && await page.locator('#otp').count() === 0, 'recent_change_without_otp');
  await page.locator('#finish').click();
  check((await text()).includes('重新登录'), 'password_change_returns_to_login');
  await page.locator('.rp-controls summary').click();
  await page.locator('#session-age').selectOption('old');
  await page.locator('.rp-guide [data-route=password]').click();
  await page.locator('#current-password').fill('Oldpass123');
  await page.locator('#new-password').fill('Sample1234');
  await page.locator('#confirm-password').fill('Sample1234');
  await page.locator('#submit').click();
  check((await text()).includes('验证绑定邮箱'), 'old_session_requests_reauthentication');
  await page.locator('#send').click();
  check(await page.locator('#send').isDisabled(), 'sixty_second_resend_disabled');
  await page.locator('#scenario').selectOption('expired');
  await page.locator('#otp').fill('654321');
  await page.locator('#submit').click();
  check((await page.locator('#error').textContent()).includes('已过期'), 'expired_code_keeps_challenge');
  await page.locator('#skip-cooldown').click();
  check(await page.locator('#send').isEnabled(), 'review_cooldown_skip');
  await page.locator('#scenario').selectOption('normal');
  await page.locator('#submit').click();
  check((await text()).includes('密码已修改'), 'old_session_with_demo_code_completes');
  await page.locator('.rp-guide [data-route=recovery]').click();
  await page.locator('#email').fill('recover@example.test');
  await page.locator('#submit').click();
  check((await text()).includes('如果该邮箱可用于本次操作'), 'recovery_generic_feedback');
  await page.locator('#otp').fill('654321');
  await page.locator('#submit').click();
  check(await page.locator('#current-password').count() === 0, 'recovery_does_not_ask_old_password');
  await page.locator('#new-password').fill('Sample1234');
  await page.locator('#confirm-password').fill('Other1234');
  await page.locator('#submit').click();
  check((await page.locator('#error').textContent()).includes('不一致'), 'mismatched_password_keeps_form');
  await page.locator('#confirm-password').fill('Sample1234');
  await page.locator('#scenario').selectOption('logoutfail');
  await page.locator('#submit').click();
  check((await text()).includes('退出状态尚未确认'), 'saved_password_and_logout_failure_separated');
  await page.locator('#finish').click();
  await page.locator('#finish').click();
  check((await text()).includes('重新登录'), 'retry_logout_then_login');
  await page.locator('#scenario').selectOption('mailfail');
  await page.locator('.rp-guide [data-route=recovery]').click();
  await page.locator('#email').fill('recover@example.test');
  await page.locator('#submit').click();
  check((await page.locator('#error').textContent()).includes('失败'), 'send_failure_keeps_email_form');
  await page.locator('#scenario').selectOption('normal');
  await page.locator('#email').fill('');
  await page.locator('.rp-guide [data-route=templates]').click();
  const templates = [['confirmation','验证注册邮箱'],['reauthentication','确认本次密码修改'],['recovery','找回你的账号密码'],['password-changed-notification','密码修改成功']];
  const mailPage = await page.context().newPage();
  for (const [file, heading] of templates) {
    await page.locator(`[data-template="${file}"]`).click();
    check((await page.locator('#mail-preview').getAttribute('src')).includes(file + '.html'), 'template_button_' + file);
    // 模板iframe故意禁脚本；单独打开静态文件检查正文，不削弱sandbox以适配自动化。
    await mailPage.goto('http://127.0.0.1:18227/auth-email/templates/' + file + '.html');
    await mailPage.getByRole('heading', { name: heading, exact: true }).waitFor();
    const body = await mailPage.locator('body').textContent();
    check(file === 'password-changed-notification' ? !body.includes('.Token') : body.includes('{{ .Token }}'), 'template_preview_' + file);
  }
  await mailPage.close();
  for (const width of [1366, 1920]) {
    await page.setViewportSize({ width, height: width === 1366 ? 768 : 1080 });
    for (const route of ['register','password','recovery','templates']) {
      await page.locator(`.rp-guide [data-route=${route}]`).click();
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no_horizontal_overflow_${width}_${route}`);
    }
  }
  check(externalResponses.length === 0, 'no_external_response_with_browser_egress_block');
  check(await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0), 'no_credentials_or_state_persisted');
  check(errors.length === 0, 'no_browser_page_errors');
  await page.locator('#scenario').selectOption('normal');
  await page.locator('#session-age').selectOption('recent');
  await page.locator('.rp-guide [data-route=register]').click();
  return { passed: passed.length, checks: passed, blocked_injected_origins: [...blockedOrigins], page_errors: errors.length };
}
