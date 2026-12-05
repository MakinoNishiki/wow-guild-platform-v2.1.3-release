'use strict';
const { randomUUID } = require('node:crypto');
const { readConfig } = require('./config.cjs');
const { validateMessage } = require('./validation.cjs');
const { sendResend } = require('./resend.cjs');
const { EmailDeliveryError } = require('./errors.cjs');

// ---- 默认诊断只输出白名单结构，不接受原始请求或异常 ----
function logSafely(logger, row) {
  try { Promise.resolve(logger(row)).catch(() => {}); } catch { /* 日志失败不影响投递结果 */ }
}

function createEmailService(options = {}) {
  const config = readConfig(options.env === undefined ? process.env : options.env);
  const logger = options.logger || (row => console.info(JSON.stringify(row)));
  const now = options.now || Date.now;
  async function sendEmail(message) {
    const start = now();
    const row = { correlationId: randomUUID(), provider: 'resend' };
    try {
      if (!config) throw new EmailDeliveryError('EMAIL_CONFIG');
      const normalized = validateMessage(message, config);
      row.recipientCount = normalized.recipientCount;
      const result = await sendResend(config, normalized, options);
      Object.assign(row, { outcome: 'accepted', messageId: result.messageId });
      return result;
    } catch (raw) {
      const error = raw instanceof EmailDeliveryError ? raw : new EmailDeliveryError('EMAIL_NETWORK');
      Object.assign(row, { outcome: 'failed', errorCode: error.code });
      if (error.httpStatus !== undefined) row.httpStatus = error.httpStatus;
      throw error;
    } finally {
      row.durationMs = Math.max(0, now() - start);
      logSafely(logger, row);
    }
  }
  return Object.freeze({ sendEmail });
}

module.exports = { createEmailService, EmailDeliveryError };
