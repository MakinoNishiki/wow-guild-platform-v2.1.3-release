'use strict';
const { EmailDeliveryError } = require('./errors.cjs');
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/;

// ---- 头部字段先查原始控制字符，再做trim，避免清洗后误放行 ----
function header(value, max = Infinity) {
  if (typeof value !== 'string' || CONTROLS.test(value)) throw new Error('invalid');
  const text = value.trim();
  if (!text || text.length > max) throw new Error('invalid');
  return text;
}

function address(value) {
  const text = header(value, 254);
  const parts = text.split('@');
  if (parts.length !== 2) throw new Error('invalid');
  const [local, domain] = parts;
  if (!local || local.length > 64 || !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..')) throw new Error('invalid');
  const labels = domain.split('.');
  if (labels.length < 2 || labels.some(label => !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))) throw new Error('invalid');
  return text;
}

function displayName(value) {
  const name = header(value, 100);
  if (/[<>"]/.test(name)) throw new Error('invalid');
  return name;
}

function record(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).some(key => !allowed.includes(key))) throw new Error('invalid');
}

function sender(value) {
  record(value, ['email', 'name']);
  const email = address(value.email);
  return Object.hasOwn(value, 'name') ? formatSender(email, displayName(value.name)) : email;
}

function formatSender(email, name) {
  // 标点与反斜杠使用quoted display-name；JSON字符串转义适用于已拒绝控制符的名称。
  const quoted = [...name].some(char => '()<>@,;:\\".[]'.includes(char));
  return `${quoted ? JSON.stringify(name) : name} <${email}>`;
}

function content(value) {
  if (typeof value !== 'string' || !value.trim() || value.includes('\0')) throw new Error('invalid');
  return value;
}

function normalize(message, config) {
  record(message, ['to', 'subject', 'html', 'text', 'from', 'idempotencyKey']);
  const recipients = Array.isArray(message.to) ? message.to : [message.to];
  if (recipients.length < 1 || recipients.length > 50) throw new Error('invalid');
  const payload = { from: Object.hasOwn(message, 'from') ? sender(message.from) : config.from,
    to: Array.from(recipients, address), subject: header(message.subject, 200) };
  for (const field of ['html', 'text']) if (Object.hasOwn(message, field)) payload[field] = content(message[field]);
  if (!payload.html && !payload.text) throw new Error('invalid');
  const key = message.idempotencyKey;
  if (Object.hasOwn(message, 'idempotencyKey') && (typeof key !== 'string' || !/^[\x21-\x7e]{1,256}$/.test(key))) throw new Error('invalid');
  const body = JSON.stringify(payload);
  if (Buffer.byteLength(body, 'utf8') > 1024 * 1024) throw new Error('invalid');
  return { body, key, recipientCount: recipients.length };
}

function validateMessage(message, config) {
  try { return normalize(message, config); }
  catch { throw new EmailDeliveryError('EMAIL_VALIDATION'); }
}

module.exports = { header, address, displayName, formatSender, validateMessage };
