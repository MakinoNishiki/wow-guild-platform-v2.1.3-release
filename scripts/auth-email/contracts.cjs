'use strict';
const fs = require('node:fs');
const { randomBytes, createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const AUTH = 'http://auth:9999', CAPTURE = 'http://capture:8025';
const report = { environment: 'req227-isolated-contracts', phase: process.argv[2] || 'base', passed: 0, failed: 0, checks: [], observations: [] };
const expect = (value, label) => { if (!value) throw new Error(label); report.passed++; report.checks.push(label); };
const password = () => 'Req227-' + randomBytes(16).toString('hex') + 'A1';
let sequence = 0;
// GoTrue初始wire使用error_code；2024-01-01协议使用字符串code，数字code不是业务码。
function nativeErrorCode(response) {
  return response.data.error_code || (typeof response.data.code === 'string' ? response.data.code : undefined);
}
function isNativeRejection(response, statuses, codes) {
  return statuses.includes(response.status) && codes.includes(nativeErrorCode(response));
}
const SAFE_ERROR_CODES = new Set(['email_not_confirmed','current_password_required','current_password_invalid',
  'reauthentication_needed','reauthentication_not_valid','otp_expired','bad_jwt','jwt_expired',
  'refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired',
  'over_request_rate_limit','over_email_send_rate_limit','unexpected_failure','validation_failed','same_password']);
function safeResponseSummary(endpoint, response) {
  const code = nativeErrorCode(response);
  return {name:response.status >= 400 ? 'http_rejection' : 'http_result',
    endpoint:new URL(endpoint, AUTH).pathname, status:response.status,
    error_code:code === undefined ? null : SAFE_ERROR_CODES.has(code) ? code : 'unknown_redacted'};
}

// ---- 固定隔离地址，禁止接受环境变量中的生产URL/Key ----
async function request(endpoint, { method = 'POST', body, token } = {}) {
  const response = await fetch(AUTH + endpoint, {
    method, redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.227', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const location = response.headers.get('location');
  let data = {};
  try { data = await response.json(); } catch {}
  const result = { status: response.status, data, location };
  if (response.status >= 400 || (method === 'PUT' && new URL(endpoint, AUTH).pathname === '/user')) {
    report.observations.push(safeResponseSummary(endpoint, result));
  }
  return result;
}
function methods(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).amr.map(item => item.method); }
  catch { return []; }
}
function decodeMail(raw) {
  const body = raw.slice(raw.indexOf('\r\n\r\n') + 4);
  if (/Content-Transfer-Encoding: base64/i.test(raw)) return Buffer.from(body.replace(/\s/g, ''), 'base64').toString('utf8');
  if (/Content-Transfer-Encoding: quoted-printable/i.test(raw)) {
    return Buffer.from(body.replace(/=\r?\n/g, '').replace(/=([A-Fa-f0-9]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1').toString('utf8');
  }
  return body;
}
async function messages() { return (await (await fetch(CAPTURE + '/messages')).json()).messages; }
async function mail(email, after = 0, notice = false) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const found = (await messages()).find(item => item.id > after && item.to === email && (notice ? /id=["']notice["']/.test(decodeMail(item.raw)) : /id=["']otp["']/.test(decodeMail(item.raw))));
    if (found) return found;
    await delay(100);
  }
  throw new Error('smtp_message_missing');
}
function code(item) {
  const value = decodeMail(item.raw).match(/id=["']otp["'][^>]*>\s*([0-9]{6})\s*</);
  if (!value) throw new Error('native_six_digit_code_missing');
  return value[1];
}
async function signIn(actor) {
  return request('/token?grant_type=password', { body: { email: actor.email, password: actor.password } });
}
async function actor(name = 'sample') {
  const value = { email: `req227-${name}-${++sequence}@example.test`, password: password() };
  const before = (await messages()).length;
  const result = await request('/signup', { body: value });
  expect(result.status === 200 && !result.data.access_token, 'registration_pending_without_session');
  const unconfirmed = await signIn(value);
  expect(isNativeRejection(unconfirmed, [400,403], ['email_not_confirmed']), 'unconfirmed_password_login_rejected');
  value.code = code(await mail(value.email, before));
  return value;
}
async function verify(value, type = 'signup', mode = 'post-code') {
  const hash = createHash('sha224').update(value.email + value.code).digest('hex');
  if (mode === 'get-hash') {
    const response = await request(`/verify?type=${type}&token=${hash}`, { method: 'GET' });
    const fragment = response.location ? new URL(response.location).hash.slice(1) : '';
    const params = new URLSearchParams(fragment);
    return { ...response, data: { access_token: params.get('access_token'), refresh_token: params.get('refresh_token'), error_code: params.get('error_code') } };
  }
  const body = mode === 'post-hash' ? { type, token_hash: hash } : { type, email: value.email, token: value.code };
  return request('/verify', { body });
}
async function confirmed(name) {
  const value = await actor(name);
  const verified = await verify(value);
  expect(Boolean(verified.data.access_token), 'signup_verification_issues_session');
  return value;
}
async function change(token, body) { return request('/user', { method: 'PUT', token, body }); }
async function globalLogout(session, otherRefresh) {
  const result = await request('/logout?scope=global', { token: session.access_token });
  expect(result.status === 204, 'explicit_global_logout_confirmed');
  const refresh = await request('/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } });
  const refreshRejected = value => isNativeRejection(value, [400,401], ['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired']) || (value.status === 400 && value.data.error === 'invalid_grant');
  expect(refreshRejected(refresh), 'current_refresh_rejected_after_global');
  if (otherRefresh) expect(refreshRejected(await request('/token?grant_type=refresh_token', { body: { refresh_token: otherRefresh } })), 'other_refresh_rejected_after_global');
  const access = await request('/user', { method: 'GET', token: session.access_token });
  report.observations.push({ name: 'access_after_global', status: access.status });
}

async function typeMatrix() {
  for (const mode of ['post-code', 'post-hash', 'get-hash']) {
    for (const source of ['signup', 'recovery', 'magiclink', 'otp']) {
      for (const type of ['signup', 'email', 'recovery', 'magiclink']) {
        const value = source === 'signup' ? await actor('matrix') : await confirmed('matrix');
        if (source !== 'signup') {
          const before = (await messages()).length;
          const endpoint = source === 'recovery' ? '/recover' : '/' + source;
          const sent = await request(endpoint, { body: { email: value.email, create_user: false } });
          expect(sent.status === 200, 'matrix_native_send_accepted');
          value.code = code(await mail(value.email, before));
        }
        const result = await verify(value, type, mode);
        const accepted = Boolean(result.data.access_token);
        const expected = source === 'signup' ? ['signup', 'email'].includes(type) : type !== 'signup';
        expect(accepted === expected, 'fixed_v2_189_type_acceptance_matches_source');
        if (!accepted) expect(isNativeRejection(result, mode === 'get-hash' ? [303] : [403], ['otp_expired']), 'incompatible_type_rejected_for_expected_native_reason');
        let updateStatus = null;
        if (accepted) {
          const update = await change(result.data.access_token, { password: password() });
          updateStatus = update.status;
          // 记录OTP/IsRecovery原生例外；不将type标签当独立授权边界。
          expect(update.status === 200, 'native_otp_session_current_password_exception');
        }
        report.observations.push({ mode, source, type, status: result.status, accepted, amr: methods(result.data.access_token || ''), no_current_password_status: updateStatus });
      }
    }
  }
}

async function base() {
  const value = await confirmed('normal');
  let session = (await signIn(value)).data;
  const otherSession = (await signIn(value)).data;
  expect(methods(session.access_token).includes('password'), 'password_grant_session_identified');
  expect(isNativeRejection(await change(session.access_token, { password: password() }), [400], ['current_password_required']), 'ordinary_missing_current_password_rejected');
  expect(isNativeRejection(await change(session.access_token, { current_password: 'incorrect-fixture', password: password() }), [400], ['current_password_invalid']), 'ordinary_wrong_current_password_rejected');
  let before = (await messages()).length;
  const next = password();
  expect((await change(session.access_token, { current_password: value.password, password: next })).status === 200, 'recent_session_correct_password_without_nonce');
  expect(/密码已修改/.test(decodeMail((await mail(value.email, before, true)).raw)), 'native_success_notice_received_in_capture');
  value.password = next;
  await globalLogout(session, otherSession.refresh_token);
  const logoutActor = await confirmed('logout');
  const logoutA = (await signIn(logoutActor)).data;
  const logoutB = (await signIn(logoutActor)).data;
  const liveB = await request('/token?grant_type=refresh_token', { body: { refresh_token: logoutB.refresh_token } });
  expect(liveB.status === 200, 'standalone_other_refresh_live_before_global_without_password_change');
  await globalLogout(logoutA, liveB.data.refresh_token);
  const old = await confirmed('old');
  const oldSession = (await signIn(old)).data;
  // 只写新建测试卷；不输出密码/会话。另一阶段由固定SQL老化此合成会话。
  fs.writeFileSync('/state/private.json', JSON.stringify({ old: { email: old.email, password: old.password }, session: oldSession }), { mode: 0o600 });
}

async function aged() {
  const { old, session } = JSON.parse(fs.readFileSync('/state/private.json', 'utf8'));
  const missing = await change(session.access_token, { current_password: old.password, password: password() });
  expect(isNativeRejection(missing, [400], ['reauthentication_needed']), 'aged_session_requires_native_nonce');
  const before = (await messages()).length;
  expect((await request('/reauthenticate', { method: 'GET', token: session.access_token })).status === 200, 'native_reauthentication_sends_code');
  const nonce = code(await mail(old.email, before));
  expect((await request('/reauthenticate', { method: 'GET', token: session.access_token })).status === 429, 'reauthentication_native_sixty_second_cooldown');
  const changedPassword = password();
  expect((await change(session.access_token, { current_password: old.password, password: changedPassword, nonce })).status === 200, 'aged_password_and_nonce_accepted');
  await mail(old.email, before, true);
  old.password = changedPassword;
  await globalLogout(session);
  const recovery = await confirmed('recovery');
  const recoveryBefore = (await messages()).length;
  expect((await request('/recover', { body: { email: recovery.email } })).status === 200, 'native_recovery_send');
  recovery.code = code(await mail(recovery.email, recoveryBefore));
  const recoverySession = (await verify(recovery, 'recovery')).data;
  const updated = password();
  expect((await change(recoverySession.access_token, { password: updated })).status === 200, 'recovery_password_update_without_old_password');
  expect((await change(recoverySession.access_token, { password: password() })).status === 200, 'native_recovery_session_can_update_again_before_logout');
  await globalLogout(recoverySession);
  // 通知失败是独立结果，不会重做密码更新。
  const failureActor = await confirmed('noticefailure');
  const ordinary = (await signIn(failureActor)).data;
  const refusedBefore = (await (await fetch(CAPTURE + '/health')).json()).rejected;
  await fetch(CAPTURE + '/failure', { method: 'POST' });
  const afterFailure = password();
  const update = await change(ordinary.access_token, { current_password: failureActor.password, password: afterFailure });
  expect(update.status === 200, 'password_update_survives_notice_smtp_failure');
  expect((await (await fetch(CAPTURE + '/health')).json()).rejected > refusedBefore, 'password_notice_was_actually_attempted_and_rejected');
  failureActor.password = afterFailure;
  const latestSession = await signIn(failureActor);
  expect(latestSession.status === 200, 'new_password_works_despite_notice_failure');
  await globalLogout(ordinary, latestSession.data.refresh_token);
  await fetch(CAPTURE + '/failure', { method: 'DELETE' });
  const expiryActor = await confirmed('expiry');
  const expirySession = (await signIn(expiryActor)).data;
  expect((await request('/user', { method:'GET', token:expirySession.access_token })).status === 200, 'independent_unlogged_out_expiry_session_initially_valid');
  const claims = JSON.parse(Buffer.from(expirySession.access_token.split('.')[1], 'base64url'));
  const remaining = claims.exp * 1000 - Date.now() + 2000;
  expect(remaining <= 90000, 'isolated_jwt_lifetime_bounded');
  if (remaining > 0) await delay(remaining);
  expect(isNativeRejection(await request('/user', { method:'GET', token:expirySession.access_token }), [401,403], ['bad_jwt','jwt_expired']), 'access_rejected_after_isolated_expiry');
}

async function main() {
  if (process.env.REQ227_RUN_CONTRACTS !== 'isolated') throw new Error('isolated_execution_required');
  const marker = await (await fetch(CAPTURE + '/health')).json();
  expect(marker.environment === 'req227-isolated-capture' && marker.outbound === false, 'isolated_capture_marker_verified');
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try {
      const response = await request('/health', { method: 'GET' });
      if (response.status === 200) { expect(/2\.189\.0/.test(response.data.version || ''), 'fixed_official_auth_health_version'); ready = true; break; }
    } catch {}
    await delay(1000);
  }
  expect(ready, 'auth_ready');
  if (report.phase === 'base') await base();
  else if (report.phase === 'aged') await aged();
  else if (report.phase === 'matrix') await typeMatrix();
  else throw new Error('unknown_phase');
}
if (require.main === module) {
  main().catch(error => {
    report.failed++;
    report.checks.push(/^[a-z0-9_]+$/.test(error.message) ? error.message : 'contract_execution_error');
  }).finally(() => console.log(JSON.stringify(report)));
}
module.exports = { nativeErrorCode, isNativeRejection, runBaseline:base, safeResponseSummary };
// 仅新增隔离边界入口复用固定内部地址，不改变已验收 base/aged/matrix。
module.exports.boundaryTools = { request, actor, verify, signIn, confirmed, mail, code, decodeMail, messages, password, expect, report };
