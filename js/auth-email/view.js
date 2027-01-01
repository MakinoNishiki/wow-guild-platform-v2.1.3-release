/* ---- REQ-227：沿用主站表单、按钮与密码规则 ---- */
(function () {
  'use strict';
  const el = id => document.getElementById(id);
  const service = () => window.CloudSync.getAuthEmail();
  const enabled = () => window.CloudSync?.authEmailEnabled() === true;
  let working = false;
  let screen = '';
  let timer = null;
  let viewGeneration = 0;

  const errors = {
    invalid_email:'请输入有效邮箱，不能包含换行或控制字符',
    invalid_otp:'请输入邮件中的 6 位数字验证码', otp_expired:'验证码无效或已过期，请检查或重新获取',
    current_password_invalid:'当前密码错误', current_password_required:'请输入当前密码',
    reauthentication_needed:'当前会话需要邮箱重新认证，请获取验证码后再次确认',
    reauthentication_not_valid:'验证码无效或已过期，请重新获取',
    same_password:'新密码不能与当前密码相同', weak_password:'新密码不符合安全要求',
    over_email_send_rate_limit:'邮件请求过于频繁，请稍后重试', over_request_rate_limit:'操作过于频繁，请稍后再试',
    email_not_confirmed:'请先完成注册邮箱验证', session_not_found:'会话已失效，请重新登录',
    invalid_credentials:'邮箱或密码错误', user_already_exists:'如果该邮箱可注册，将收到验证邮件；已有账号可返回登录',
    session_missing:'请先登录', refresh_token_not_found:'会话已失效，请重新登录',
    account_changed:'登录账号已经变化，请重新开始', confirmation_disabled:'认证配置尚未通过邮箱确认检查，请联系运营',
    invalid_session:'未取得有效的邮箱确认会话，请重新开始',
    cooldown:'请等待倒计时结束后重发', busy:'正在处理，请稍候',
    logout_failed:'密码已修改，但退出所有设备未完成。请重试退出，不要重复修改密码。',
    already_changed:'密码已修改，请重试退出所有设备',
    operation_in_progress:'密码更新请求正在处理中，请等待结果后再离开',
    session_coordination_unavailable:'当前浏览器无法安全协调账号会话，请使用新版Chrome或Edge完成邮箱验证、修改或找回密码。现有账号仍可登录。',
    cancel_revoke_failed:'本页已清除恢复会话，但服务端撤销未确认。请勿共享本设备，并联系运营检查会话。',
  };
  function message(error) {
    if (error?.code === 'password_input') return error.display;
    if (errors[error?.code]) return errors[error.code];
    if (error?.status === 429) return '操作过于频繁，请稍后再试';
    if (error?.status >= 500) return '认证服务暂时不可用。发送或改密结果可能未知，请勿连续重试。';
    return '请求未完成，请检查网络后重试。若已提交改密，请先尝试用新密码登录。';
  }
  function hint(text, password = false) {
    const target = el(password ? 'ucPwHint' : 'authEmailHint');
    target.textContent = text;
    target.style.display = text ? '' : 'none';
    target.setAttribute('role','status');
    target.setAttribute('aria-live','polite');
  }
  function clearPasswords() {
    for (const id of ['regPassword','ucPwCurrent','ucPwNew','ucPwConfirm','authRecoveryNew','authRecoveryConfirm']) {
      if (el(id)) el(id).value = '';
    }
    window.updatePwStrength?.('reg'); window.updatePwStrength?.('uc');
  }
  function countdown() {
    if (!enabled()) return;
    const seconds = service().state().remaining;
    for (const id of ['authEmailResend','ucReauthSend']) {
      const button = el(id);
      button.disabled = working || seconds > 0;
      button.textContent = seconds ? seconds + ' 秒后重发' : '重新获取验证码';
    }
  }
  async function act(action, password = false) {
    if (working) return;
    working = true;
    const ticket = viewGeneration;
    hint('', password);
    const buttons = document.querySelectorAll('#authEmailPanel button, #tab-password button, #authRegisterForm button');
    const submitButton = el(password ? 'ucPwSubmitBtn' : el('authEmailPanel').hidden ? 'authRegisterBtn' : 'authEmailSubmit');
    const originalLabel = submitButton.textContent;
    submitButton.textContent = '处理中…';
    buttons.forEach(button => { button.disabled = true; });
    el(password ? 'tab-password' : 'authEmailPanel').setAttribute('aria-busy','true');
    try { await action(); }
    catch (error) {
      if (ticket === viewGeneration && error.code !== 'cancelled') hint(message(error), password);
      if (error.code === 'reauthentication_needed') el('ucReauth').hidden = false;
      if (service().state().passwordChanged && service().state().phase !== 'complete') showLogoutRetry(password);
    } finally {
      working = false;
      buttons.forEach(button => { button.disabled = false; });
      if (submitButton.textContent === '处理中…') submitButton.textContent = originalLabel;
      el(password ? 'tab-password' : 'authEmailPanel').removeAttribute('aria-busy');
      countdown();
      if (password) el('ucPwSubmitBtn').disabled = service().state().passwordChanged;
    }
  }
  function panel(next) {
    screen = next;
    for (const id of ['authLoginForm','authRegisterForm','authGuildForm']) el(id).style.display = 'none';
    el('authEmailPanel').hidden = false;
    el('authOverlay').style.display = 'flex';
    const otpScreen = ['signup','recovery'].includes(next);
    el('authEmailAddressField').hidden = next !== 'address';
    el('authEmailCodeField').hidden = !otpScreen;
    el('authRecoveryFields').hidden = next !== 'new_password';
    el('authEmailResend').hidden = !otpScreen;
    el('authEmailEdit').hidden = next !== 'signup';
    el('authEmailSubmit').hidden = false;
    el('authEmailLogoutRetry').hidden = true;
    el('authEmailBack').hidden = false;
    const titles = { address:'找回密码', signup:'验证注册邮箱', recovery:'验证注册邮箱', new_password:'设置新密码' };
    el('authEmailHeading').textContent = titles[next];
    el('authEmailSubmit').textContent = next === 'address' ? '获取验证码' : next === 'new_password' ? '设置新密码并退出所有设备' : '验证邮箱';
    el('authEmailDescription').textContent = next === 'address' ? '输入注册邮箱，无需原密码。'
      : next === 'signup' ? '请输入注册邮件中的验证码。验证通过后才会登录并初始化个人资料。'
      : next === 'recovery' ? '如果该邮箱可用于找回密码，将收到验证码。验证码 10 分钟内有效。'
      : '密码修改成功后将尝试退出该账号的所有设备。安全提醒由认证服务发送，页面无法确认投递。';
    el('authEmailCode').value = '';
    hint(''); countdown();
    el(next === 'address' ? 'authRecoveryEmail' : otpScreen ? 'authEmailCode' : 'authRecoveryNew').focus();
  }
  function showLogoutRetry(password) {
    clearPasswords();
    el(password ? 'ucPwLogoutRetry' : 'authEmailLogoutRetry').hidden = false;
    if (!password) { el('authEmailSubmit').hidden = true; el('authEmailBack').hidden = true; }
  }
  async function finished(result, recovery = false) {
    clearPasswords();
    el('ucReauthCode').value = '';
    el('ucReauth').hidden = true;
    el('ucPwLogoutRetry').hidden = true;
    if (window.CloudSync.getCachedUser()?.id && window.CloudSync.getCachedUser().id !== result.userId) {
      await service().cancel();
      el('authEmailPanel').hidden = true; el('authOverlay').style.display = 'none';
      window.showToast?.('恢复账号的密码已修改，当前另一账号保持登录', 'success');
      return;
    }
    // 网络撤销已成功，复用现有界面收尾，不再次提交改密/全局退出。
    if (typeof modalStack !== 'undefined') modalStack.slice().forEach(id => closeModal(id));
    window.showLoginForm(); window.CloudSync.showAuthView();
    window.showAuthNotice('密码已修改，已完成退出请求，请重新登录。安全邮件投递状态请以邮箱为准。');
  }
  async function register() {
    if (!enabled()) return;
    const password = el('regPassword').value;
    const rule = window.passwordRuleError(password);
    if (rule) { window.showAuthError(rule); return; }
    await act(async () => {
      await service().register(el('regEmail').value, password, el('regDisplayName').value.trim());
      el('regPassword').value = '';
      panel('signup');
    });
    if (el('authEmailPanel').hidden) window.showAuthError(el('authEmailHint').textContent);
  }
  async function submit() {
    await act(async () => {
      if (screen === 'address') {
        await service().recover(el('authRecoveryEmail').value); panel('recovery'); return;
      }
      if (screen === 'new_password') {
        validateNewPassword('authRecoveryNew','authRecoveryConfirm');
        await finished(await service().updateRecovery(el('authRecoveryNew').value), true); return;
      }
      const data = await service().verify(el('authEmailCode').value);
      el('authEmailCode').value = '';
      if (screen === 'recovery') { panel('new_password'); return; }
      await window.CloudSync.completeEmailRegistration();
      if (window.CloudSync.getCachedUser()?.id !== data.user.id) return;
      el('authEmailPanel').hidden = true;
      window.WBTrack?.event('user_register');
      if (window.returnToPublicEntry?.()) return;
      window.showAppView();
      window.iaSyncTopRight();
      if (typeof RaidReview === 'undefined' || !RaidReview.matches(location.hash)) window.iaSetHash('#/home');
      window.iaApplyRoute();
    });
  }
  function validateNewPassword(id, confirmId) {
    const rule = window.passwordRuleError(el(id).value);
    const text = rule || (el(id).value !== el(confirmId).value ? '两次输入的新密码不一致' : '');
    if (text) throw Object.assign(new Error(text), { code:'password_input', status:0, display:text });
  }
  async function changePassword() {
    const current = el('ucPwCurrent').value;
    try {
      if (!current) { hint('请输入当前密码',true); return; }
      validateNewPassword('ucPwNew','ucPwConfirm');
      if (current === el('ucPwNew').value) { hint('新密码不能与当前密码相同',true); return; }
    } catch (error) { hint(error.display,true); return; }
    await act(async () => {
      await finished(await service().changePassword(current, el('ucPwNew').value, el('ucReauthCode').value));
    }, true);
  }
  async function navigate() {
    if (enabled()) await service().cancel();
    viewGeneration++;
    el('authEmailPanel').hidden = true;
    el('authEmailCode').value = '';
    el('authRecoveryNew').value = el('authRecoveryConfirm').value = '';
  }
  async function init() {
    await window.CloudSync.init();
    el('authForgotPassword').hidden = !enabled();
    el('ucRecoverPassword').hidden = !enabled();
    el('authEmailResume').hidden = !enabled();
    if (!enabled()) return;
    const openRecovery = async () => { await navigate(); panel('address'); };
    el('authForgotPassword').addEventListener('click', openRecovery);
    el('ucRecoverPassword').addEventListener('click', openRecovery);
    el('authEmailResume').addEventListener('click', () => act(async () => {
      service().resumeRegistration(el('regEmail').value); panel('signup');
    }));
    el('authEmailEdit').addEventListener('click', () => act(async () => {
      const address = service().state().email;
      await service().cancel(); window.showRegisterForm(); el('regEmail').value = address; el('regEmail').focus();
    }));
    el('authEmailSubmit').addEventListener('click', submit);
    el('authEmailResend').addEventListener('click', () => act(() => service().resend()));
    el('authEmailBack').addEventListener('click', () => act(async () => { await service().cancel(); window.showLoginForm(); }));
    el('ucReauthSend').addEventListener('click', () => act(() => service().sendReauthentication(),true));
    el('ucPwLogoutRetry').addEventListener('click', () => act(async () => finished(await service().retrySignOut()),true));
    el('authEmailLogoutRetry').addEventListener('click', () => act(async () => finished(await service().retrySignOut(),true)));
    el('authEmailPanel').addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') { event.preventDefault(); submit(); } });
    timer = setInterval(countdown,1000);
    window.addEventListener('pagehide', () => { clearInterval(timer); clearPasswords(); });
  }
  window.AuthEmailUI = { enabled, register, changePassword, navigate, message };
  document.addEventListener(document.documentElement?.dataset?.wbReady || 'DOMContentLoaded', () => { init().catch(() => {}); });
})();
