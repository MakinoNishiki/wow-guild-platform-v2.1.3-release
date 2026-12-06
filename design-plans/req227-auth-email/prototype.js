/* ---- 仅交互评审：无Auth SDK、fetch、存储或真实发送 ---- */
(() => {
  const $ = selector => document.querySelector(selector);
  const flow = $('#flow');
  let state = { route: 'register', step: 'input', email: '', codeSent: false, seconds: 0 };
  let timer;
  const escape = value => value.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const masked = () => escape(state.email.replace(/^(.{1,2}).*(@.*)$/, '$1••••$2'));
  const scenario = () => $('#scenario').value;
  const oldSession = () => $('#session-age').value === 'old';
  const input = (id, label, type = 'password', placeholder = '') => `<label>${label}<input id="${id}" name="${id}" type="${type}" autocomplete="off" required placeholder="${placeholder}"></label>`;
  const button = (label, id = 'submit') => `<button class="rp-primary" id="${id}" type="submit">${label}</button>`;
  const links = text => `<div class="rp-links"><button class="rp-link" data-route="login">返回登录</button>${text || ''}</div>`;
  const title = (heading, copy, stage = '') => `<div class="rp-step">${stage || '账号安全'}</div><h2>${heading}</h2><p class="rp-description">${copy}</p>`;
  function clearSensitive() { flow.querySelectorAll('input').forEach(item => { item.value = ''; }); }
  function dirty() { return Array.from(flow.querySelectorAll('input')).some(item => item.value); }
  function route(next, force = false) {
    if (!force && dirty() && !confirm('内容尚未提交，确定放弃并离开吗？')) return;
    clearSensitive(); clearInterval(timer);
    state = { route: next, step: 'input', email: next === 'password' ? 'demo@example.test' : '', codeSent: false, seconds: 0 };
    history.replaceState(null, '', '#' + next); render();
  }
  function error(text) { $('#error').textContent = text; }
  function cooldown() {
    state.seconds = 60; updateCooldown(); clearInterval(timer);
    timer = setInterval(() => { state.seconds = Math.max(0, state.seconds - 1); updateCooldown(); if (!state.seconds) clearInterval(timer); }, 1000);
  }
  function updateCooldown() {
    const send = $('#send');
    if (!send) return;
    send.disabled = state.seconds > 0;
    send.textContent = state.seconds ? `${state.seconds}秒后可重发` : (state.codeSent ? '重新获取验证码' : '获取邮箱验证码');
  }
  function send() {
    if (scenario() === 'mailfail') return error('请求验证码暂时失败，请稍后重试。你的密码尚未因此改变。');
    state.codeSent = true; cooldown(); error('');
    $('#sent').textContent = '请求已受理，请检查收件箱及垃圾邮件。（本稿为演示）';
  }
  function validCode() {
    if (!state.codeSent) { error('请先获取邮箱验证码。'); return false; }
    if (scenario() === 'expired' || $('#otp').value !== '654321') { error('验证码无效或已过期，请检查后重试或重新获取。'); return false; }
    return true;
  }
  function passwordError() {
    const value = $('#new-password').value;
    if (value.length < 8 || !/[a-z]/i.test(value) || !/[0-9]/.test(value)) return '新密码至少8位，须包含字母和数字。';
    if (value !== $('#confirm-password').value) return '两次输入的新密码不一致。';
    return '';
  }
  function completed(registration = false) {
    clearSensitive(); clearInterval(timer);
    state.step = registration ? 'registered' : (scenario() === 'logoutfail' ? 'logoutfail' : 'complete'); render();
  }
  function updatePassword() {
    const issue = passwordError(); if (issue) return error(issue);
    if (scenario() === 'unknown') return error('修改结果暂时无法确认，请先尝试使用新密码登录，不要重复提交修改。');
    completed();
  }
  function render() {
    document.querySelectorAll('[data-route]').forEach(item => item.setAttribute('aria-current', item.dataset.route === state.route ? 'page' : 'false'));
    let html = '';
    if (state.step === 'app') {
      html = `<div class="rp-success-mark">✓</div>` + title('个人空间', '注册邮箱验证完成后，可以进入个人与公会功能。此处仅演示进入网站，不读取任何真实账号资料。') + '<div class="rp-alert">交互评审：正常初始化后的入口示意</div><button class="rp-primary" id="finish">返回交互评审</button>';
    } else if (['complete','registered','logoutfail'].includes(state.step)) {
      const registration = state.step === 'registered', failed = state.step === 'logoutfail';
      html = `<div class="rp-success-mark">✓</div>` + title(registration ? '邮箱验证完成' : '密码已修改', registration ? '你的注册邮箱已确认，可以继续使用魔兽管家。' : '请使用新密码重新登录。我们会向绑定邮箱发送安全提醒，实际到达可能稍有延迟。');
      if (failed) html += '<div class="rp-alert">密码已修改，但退出状态尚未确认。请重试退出，不要重复修改密码。</div>';
      if (scenario() === 'noticefail' && !registration) html += '<p class="rp-hint">安全提醒暂未确认到达，这不代表密码修改失败。</p>';
      html += `<button class="rp-primary" id="finish">${failed ? '重试退出' : registration ? '进入个人空间（演示）' : '返回登录'}</button>`;
    } else if (state.route === 'templates') {
      html = title('认证邮件预览', '四份独立中文模板。这里显示模板占位符，不是真实验证码或真实邮件。') + '<div class="rp-template-buttons">' + [['confirmation','注册确认'],['reauthentication','改密重新认证'],['recovery','找回密码'],['password-changed-notification','密码修改成功']].map(([file,name]) => `<button class="rp-secondary" data-template="${file}">${name}</button>`).join('') + '</div><iframe id="mail-preview" title="认证邮件模板预览" sandbox src="../../auth-email/templates/confirmation.html"></iframe>';
    } else if (state.step === 'code' || state.step === 'challenge') {
      const registration = state.route === 'register', challenge = state.step === 'challenge';
      html = title(challenge ? '验证绑定邮箱' : '请输入邮箱验证码', challenge ? '当前操作需要重新验证邮箱。获取验证码后，补交本次修改。' : registration ? '完成邮箱验证后，才能进入个人与公会功能。' : '验证注册邮箱后，即可设置新密码。', registration ? '注册 · 第2步' : '邮箱验证');
      html += `<p class="rp-description">邮箱：<span class="rp-email">${masked()}</span></p><form id="form"><label>邮箱验证码<div class="rp-inline"><input id="otp" name="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required placeholder="6位验证码"><button type="button" class="rp-secondary" id="send">获取邮箱验证码</button></div></label><p id="sent" class="rp-hint">${state.codeSent ? '如果该邮箱可用于本次操作，请检查收件箱及垃圾邮件。（演示）' : '请先获取绑定邮箱验证码。'}</p><p id="error" class="rp-error" role="alert"></p>${button(challenge ? '确认修改密码' : registration ? '验证邮箱' : '验证并继续')}</form>` + links(`<button class="rp-link" id="edit-email">${challenge ? '返回修改密码' : '更换邮箱'}</button>`);
    } else if (state.route === 'register') {
      html = title('开启你的冒险', '注册魔兽管家，管理个人角色与公会事务。', '注册 · 第1步') + `<form id="form">${input('display-name','显示名','text','你希望大家如何称呼你')}${input('email','邮箱','email','用于验证及找回密码')}${input('new-password','密码','password','至少8位，包含字母和数字')}${input('confirm-password','确认密码')}<p id="error" class="rp-error" role="alert"></p>${button('注册并验证邮箱')}</form>` + links();
    } else if (state.route === 'password' || (state.route === 'recovery' && state.step === 'new-password')) {
      const ordinary = state.route === 'password';
      html = title(ordinary ? '修改密码' : '设置新密码', ordinary ? '保留原密码验证。需要重新认证时，将通过绑定邮箱获取验证码。' : '注册邮箱已验证。本次重置不需要原密码。');
      html += `<form id="form">${ordinary ? input('current-password','原密码') : ''}${input('new-password','新密码','password','至少8位，包含字母和数字')}${input('confirm-password','确认新密码')}<p id="error" class="rp-error" role="alert"></p>${button(ordinary ? '修改密码' : '设置新密码')}</form>` + links();
    } else if (state.route === 'login') {
      html = title('重新登录', '请使用已确认的邮箱与当前密码登录。') + `<form id="form">${input('email','邮箱','email')}${input('login-password','密码')}<p id="error" class="rp-error" role="alert"></p>${button('登录')}</form>` + links('<button class="rp-link" data-route="recovery">忘记密码</button>');
    } else {
      html = title('找回密码', '输入注册邮箱，验证后即可设置新密码，无须原密码。', '找回 · 第1步') + `<form id="form">${input('email','注册邮箱','email','请输入注册时使用的邮箱')}<p id="error" class="rp-error" role="alert"></p>${button('获取邮箱验证码')}</form>` + links();
    }
    flow.innerHTML = html;
    flow.querySelectorAll('[data-route]').forEach(item => item.onclick = () => route(item.dataset.route));
    flow.querySelectorAll('[data-template]').forEach(item => item.onclick = () => { $('#mail-preview').src = '../../auth-email/templates/' + item.dataset.template + '.html'; });
    if ($('#send')) { $('#send').onclick = send; updateCooldown(); }
    if ($('#edit-email')) $('#edit-email').onclick = () => route(state.route);
    if ($('#finish')) $('#finish').onclick = () => {
      if (state.step === 'registered') { state.step = 'app'; render(); }
      else if (state.step === 'logoutfail') { state.step = 'complete'; render(); }
      else route(state.step === 'app' ? 'register' : 'login', true);
    };
    if ($('#form')) $('#form').onsubmit = event => { event.preventDefault(); submit(); };
  }
  function submit() {
    if (state.route === 'login') return error('登录页面交互沿用现有网站；本稿未连接账号，不会执行真实登录。');
    if (state.step === 'code' || state.step === 'challenge') {
      if (!validCode()) return;
      if (state.route === 'register') return completed(true);
      if (state.route === 'password') { if (scenario() === 'unknown') return error('修改结果暂时无法确认，请勿重复提交。'); return completed(); }
      state.step = 'new-password'; clearSensitive(); render(); return;
    }
    if (state.route === 'register' || state.route === 'recovery') {
      if (state.route === 'register' && passwordError()) return error(passwordError());
      if (state.route === 'recovery' && state.step === 'new-password') return updatePassword();
      if (scenario() === 'mailfail') return error('请求暂时失败，请稍后重试。');
      state.email = $('#email').value; clearSensitive(); state.step = 'code'; state.codeSent = true; render(); cooldown(); return;
    }
    if ($('#current-password').value !== 'Oldpass123') return error('原密码不正确，请重新输入。');
    if (passwordError()) return error(passwordError());
    if (oldSession()) { clearSensitive(); state.step = 'challenge'; state.codeSent = false; render(); return; }
    updatePassword();
  }
  document.querySelectorAll('.rp-guide [data-route]').forEach(item => item.onclick = () => route(item.dataset.route));
  $('#skip-cooldown').onclick = () => { state.seconds = 0; clearInterval(timer); updateCooldown(); };
  window.addEventListener('beforeunload', event => { if (dirty()) { event.preventDefault(); event.returnValue = ''; } });
  const initial = location.hash.slice(1);
  route(['register','password','recovery','templates','login'].includes(initial) ? initial : 'register', true);
})();
