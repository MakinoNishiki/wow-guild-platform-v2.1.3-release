'use strict';

// ---- 公开开关：人工声明是发布门禁，不代替生产安全事实 ----
function publicConfig(env, authUrl) {
  let url;
  try { url = new URL(authUrl); } catch { return { enabled:false }; }
  const loopback = ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  const approvals = ['LEGACY_OWNERSHIP','AUTH_ENTRYPOINTS','SESSION_BOUNDARIES','SMTP_AND_LIMITS'];
  const isolated = env.AUTH_EMAIL_MODE === 'isolated' && loopback && ['http:','https:'].includes(url.protocol);
  const production = env.AUTH_EMAIL_MODE === 'production' && url.protocol === 'https:'
    && approvals.every(key => env['AUTH_EMAIL_APPROVED_' + key] === 'true');
  if (!isolated && !production) return { enabled:false };
  return { enabled:true, otpLength:6, otpSeconds:600, resendSeconds:60 };
}

// ---- 只缩短已由 Auth 验真的缓存期限；解析 payload 不构成验签 ----
function tokenDeadline(token, now = Date.now()) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (!Number.isFinite(payload.exp)) return 0;
    return Math.min(now + 60000, payload.exp * 1000);
  } catch { return 0; }
}

module.exports = { publicConfig, tokenDeadline };
