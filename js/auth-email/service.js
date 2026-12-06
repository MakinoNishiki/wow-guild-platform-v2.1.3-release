/* ---- REQ-227：原生 Auth 编排，不生成/保存/验证服务端 OTP ---- */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AuthEmailService = factory();
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const failure = code => Object.assign(new Error(code), { code });

  function normalizeEmail(value) {
    if (typeof value !== 'string' || /[\x00-\x1f\x7f]/.test(value)) throw failure('invalid_email');
    const email = value.trim();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw failure('invalid_email');
    return email;
  }

  function otp(value) {
    if (typeof value !== 'string' || !/^\d{6}$/.test(value)) throw failure('invalid_otp');
    return value;
  }

  function unwrap(result) {
    if (result.error) throw result.error;
    return result.data;
  }

  function createAuthEmail({ main, makeClient, getUserId, now = Date.now, onGlobalSignOut = () => {},
    promote = tokens => main.auth.setSession(tokens), canCoordinate = () => true }) {
    let client = null;
    let phase = 'idle';
    let email = '';
    let generation = 0;
    let busy = false;
    let updating = false;
    let needsReauth = false;
    let passwordChanged = false;
    let targetId = null;
    let recoveryUser = null;
    const cooldowns = new Map();

    function state() { return { phase, email, busy, needsReauth, passwordChanged, remaining:remaining() }; }
    function remaining() { return Math.max(0, Math.ceil(((cooldowns.get(phase + ':' + email.toLowerCase()) || 0) - now()) / 1000)); }
    function check(ticket) { if (ticket !== generation) throw failure('cancelled'); }
    async function run(action) {
      if (!canCoordinate()) throw failure('session_coordination_unavailable');
      if (busy) throw failure('busy');
      busy = true;
      const ticket = generation;
      try { return await action(ticket); }
      finally { if (ticket === generation) busy = false; }
    }
    function reserve() {
      if (remaining()) throw failure('cooldown');
      cooldowns.set(phase + ':' + email.toLowerCase(), now() + 60000);
    }
    function reset() {
      generation++;
      client?.auth.stopAutoRefresh?.();
      client = null;
      phase = 'idle'; email = ''; busy = false;
      needsReauth = false; passwordChanged = false; targetId = null; recoveryUser = null;
    }
    function resumeRegistration(address) {
      if (!canCoordinate()) throw failure('session_coordination_unavailable');
      if (busy || (passwordChanged && phase !== 'complete')) throw failure('busy');
      if (getUserId()) throw failure('account_changed');
      const normalized = normalizeEmail(address);
      reset(); email = normalized; phase = 'signup'; client = makeClient();
      return state();
    }
    async function register(address, password, displayName) {
      if (busy || (passwordChanged && phase !== 'complete')) throw failure('busy');
      if (getUserId()) throw failure('account_changed');
      const normalized = normalizeEmail(address);
      reset(); email = normalized; phase = 'signup'; client = makeClient();
      return run(async ticket => {
        reserve();
        const data = unwrap(await client.auth.signUp({ email, password, options:{ data:{ display_name:displayName } } }));
        check(ticket);
        if (data?.session) throw failure('confirmation_disabled');
        return state();
      });
    }
    async function verify(value) {
      const token = otp(value);
      return run(async ticket => {
        if (!['signup','recovery'].includes(phase) || !client) throw failure('invalid_state');
        const type = phase === 'signup' ? 'signup' : 'recovery';
        const verifying = client;
        const data = unwrap(await verifying.auth.verifyOtp({ email, token, type }));
        if (ticket !== generation) {
          await verifying.auth.signOut({ scope:'local' }).catch(() => {});
        }
        check(ticket);
        if (!data?.session || !data.user?.email_confirmed_at
          || data.user.email?.toLowerCase() !== email.toLowerCase()) throw failure('invalid_session');
        if (phase === 'recovery') {
          targetId = data.user.id; recoveryUser = data.user; phase = 'recovery_verified';
          return data;
        }
        if (getUserId()) throw failure('account_changed');
        unwrap(await promote({ access_token:data.session.access_token, refresh_token:data.session.refresh_token }, () => ticket === generation));
        check(ticket);
        phase = 'verified';
        return data;
      });
    }
    async function recover(address) {
      if (busy || (passwordChanged && phase !== 'complete')) throw failure('busy');
      const normalized = normalizeEmail(address);
      reset(); email = normalized; phase = 'recovery'; client = makeClient();
      return run(async ticket => {
        reserve();
        unwrap(await client.auth.resetPasswordForEmail(email));
        check(ticket); return state();
      });
    }
    async function resend() {
      return run(async ticket => {
        if (!['signup','recovery'].includes(phase)) throw failure('invalid_state');
        reserve();
        const result = phase === 'signup' ? await client.auth.resend({ type:'signup', email })
          : await client.auth.resetPasswordForEmail(email);
        unwrap(result); check(ticket); return state();
      });
    }
    async function changeContext(ticket) {
      if (phase === 'change' && targetId === getUserId()) return;
      if (!getUserId()) throw failure('session_missing');
      const data = unwrap(await main.auth.getSession());
      check(ticket);
      if (!data?.session || data.session.user.id !== getUserId()) throw failure('account_changed');
      client = makeClient(); phase = 'change'; targetId = data.session.user.id;
      email = data.session.user.email;
      unwrap(await client.auth.setSession({ access_token:data.session.access_token, refresh_token:data.session.refresh_token }));
      check(ticket);
    }
    async function finishSignOut() {
      const result = await client.auth.signOut({ scope:'global' });
      if (result.error) throw failure('logout_failed');
      const id = targetId;
      await onGlobalSignOut(id);
      phase = 'complete';
      return { passwordChanged:true, signedOut:true, userId:id };
    }
    async function update(attributes, ticket) {
      if (passwordChanged) throw failure('already_changed');
      updating = true;
      try {
        const result = await client.auth.updateUser(attributes);
        check(ticket);
        if (result.error) {
          if (result.error.code === 'reauthentication_needed') needsReauth = true;
          throw result.error;
        }
        passwordChanged = true;
        try { return await finishSignOut(); } catch { throw failure('logout_failed'); }
      } finally { updating = false; }
    }
    async function changePassword(currentPassword, password, nonce) {
      if (passwordChanged) throw failure('already_changed');
      return run(async ticket => {
        await changeContext(ticket);
        if (targetId !== getUserId()) throw failure('account_changed');
        const attributes = { password, current_password:currentPassword };
        if (nonce) attributes.nonce = otp(nonce);
        return update(attributes, ticket);
      });
    }
    async function sendReauthentication() {
      return run(async ticket => {
        if (phase !== 'change' || !needsReauth || targetId !== getUserId()) throw failure('invalid_state');
        reserve(); unwrap(await client.auth.reauthenticate()); check(ticket); return state();
      });
    }
    async function updateRecovery(password) {
      if (passwordChanged) throw failure('already_changed');
      return run(ticket => {
        if (phase !== 'recovery_verified' || !recoveryUser) throw failure('invalid_state');
        return update({ password }, ticket);
      });
    }
    async function cancel() {
      if (updating) throw failure('operation_in_progress');
      if (passwordChanged && phase !== 'complete') throw failure('logout_failed');
      const old = client;
      const revoke = phase === 'recovery_verified';
      reset();
      if (revoke) {
        const result = await old.auth.signOut({ scope:'local' });
        if (result.error) throw failure('cancel_revoke_failed');
      }
    }
    return { state, register, resumeRegistration, verify, recover, resend, changePassword, sendReauthentication,
      updateRecovery, retrySignOut:() => run(() => {
        if (!passwordChanged || phase === 'complete') throw failure('invalid_state');
        return finishSignOut();
      }), cancel };
  }
  return { createAuthEmail, normalizeEmail };
});
