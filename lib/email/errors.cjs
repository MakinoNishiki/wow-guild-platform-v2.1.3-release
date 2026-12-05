'use strict';

// ---- 只保留本地安全文案；上游message/cause永不进入错误对象 ----
const DEFINITIONS = {
  EMAIL_CONFIG: ['邮件服务配置无效', 'not_sent', false],
  EMAIL_VALIDATION: ['邮件参数无效', 'not_sent', false],
  EMAIL_PROVIDER_AUTH: ['邮件服务凭据不可用', 'rejected', false],
  EMAIL_PROVIDER_PERMISSION: ['邮件服务权限不足', 'rejected', false],
  EMAIL_DOMAIN_UNVERIFIED: ['发件域名未通过验证或仍受测试限制', 'rejected', false],
  EMAIL_PROVIDER_REJECTED: ['邮件请求被供应商拒绝', 'rejected', false],
  EMAIL_IDEMPOTENCY_CONFLICT: ['邮件幂等键与原请求冲突', 'rejected', false],
  EMAIL_IDEMPOTENCY_BUSY: ['同一邮件请求仍在处理中', 'unknown', true],
  EMAIL_RATE_LIMIT: ['邮件请求过于频繁，请稍后核对重试', 'rejected', true],
  EMAIL_DAILY_QUOTA: ['邮件每日额度已耗尽，请等待重置或调整额度', 'rejected', false],
  EMAIL_MONTHLY_QUOTA: ['邮件每月额度已耗尽，请等待重置或调整额度', 'rejected', false],
  EMAIL_LIMIT_UNKNOWN: ['邮件请求受到供应商限制，请人工核对', 'rejected', false],
  EMAIL_PROVIDER_UNAVAILABLE: ['邮件供应商暂不可用，发送结果未知', 'unknown', true],
  EMAIL_NETWORK: ['邮件连接异常，发送结果未知', 'unknown', true],
  EMAIL_TIMEOUT: ['邮件发送超时，发送结果未知', 'unknown', true],
  EMAIL_PROVIDER_RESPONSE: ['邮件供应商响应异常，发送结果未知', 'unknown', false],
};

class EmailDeliveryError extends Error {
  constructor(code, httpStatus) {
    const [message, deliveryState, retryable] = DEFINITIONS[code];
    super(message);
    this.name = 'EmailDeliveryError';
    Object.assign(this, { code, deliveryState, retryable });
    if (Number.isInteger(httpStatus)) this.httpStatus = httpStatus;
  }
}

function providerError(status, body) {
  const name = body && typeof body.name === 'string' ? body.name : '';
  const known = {
    403: { restricted_api_key: 'EMAIL_PROVIDER_AUTH', suspended_api_key: 'EMAIL_PROVIDER_AUTH', invalid_permission: 'EMAIL_PROVIDER_PERMISSION' },
    409: { invalid_idempotent_request: 'EMAIL_IDEMPOTENCY_CONFLICT', concurrent_idempotent_requests: 'EMAIL_IDEMPOTENCY_BUSY' },
    429: { rate_limit_exceeded: 'EMAIL_RATE_LIMIT', daily_quota_exceeded: 'EMAIL_DAILY_QUOTA', monthly_quota_exceeded: 'EMAIL_MONTHLY_QUOTA' },
  };
  let code = Object.hasOwn(known[status] || {}, name) ? known[status][name] : null;
  if (status === 403 && name === 'validation_error' && typeof body.message === 'string' &&
      /domain is not verified|verify a domain at resend\.com\/domains/i.test(body.message)) code = 'EMAIL_DOMAIN_UNVERIFIED';
  if (!code) code = fallbackCode(status);
  return new EmailDeliveryError(code, status);
}

function fallbackCode(status) {
  if (status === 401) return 'EMAIL_PROVIDER_AUTH';
  if ([400, 403, 409, 422].includes(status)) return 'EMAIL_PROVIDER_REJECTED';
  if (status === 429) return 'EMAIL_LIMIT_UNKNOWN';
  if (status >= 500 && status <= 599) return 'EMAIL_PROVIDER_UNAVAILABLE';
  return 'EMAIL_PROVIDER_RESPONSE';
}

module.exports = { EmailDeliveryError, providerError };
