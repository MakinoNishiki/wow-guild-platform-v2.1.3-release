'use strict';
const { header, address, displayName, formatSender } = require('./validation.cjs');

// ---- 配置错误延迟到发送时报告，不阻断无邮件功能的主站启动 ----
function readConfig(env) {
  try {
    const apiKey = header(env.RESEND_API_KEY);
    if (!/^[\x21-\x7e]+$/.test(apiKey)) return null;
    const email = address(env.EMAIL_FROM_ADDRESS === undefined ? 'noreply@ddctl.com' : env.EMAIL_FROM_ADDRESS);
    const name = displayName(env.EMAIL_FROM_NAME === undefined ? 'DDCTL' : env.EMAIL_FROM_NAME);
    const rawTimeout = env.EMAIL_TIMEOUT_MS === undefined ? '10000' : env.EMAIL_TIMEOUT_MS;
    if (typeof rawTimeout !== 'string' || !/^\d+$/.test(rawTimeout)) return null;
    const timeoutMs = Number(rawTimeout);
    if (timeoutMs < 1000 || timeoutMs > 30000) return null;
    return Object.freeze({ apiKey, from: formatSender(email, name), timeoutMs });
  } catch { return null; }
}

module.exports = { readConfig };
