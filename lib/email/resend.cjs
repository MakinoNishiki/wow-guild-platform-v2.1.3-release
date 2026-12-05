'use strict';
const https = require('node:https');
const { EmailDeliveryError, providerError } = require('./errors.cjs');
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function decode(status, bytes) {
  let body;
  try { body = JSON.parse(Buffer.concat(bytes).toString('utf8')); }
  catch { body = null; }
  if (status < 200 || status >= 300) throw providerError(status, body);
  if (!body || typeof body.id !== 'string' || !UUID.test(body.id)) throw new EmailDeliveryError('EMAIL_PROVIDER_RESPONSE', status);
  return { provider: 'resend', status: 'accepted', messageId: body.id };
}

function safeDestroy(stream) {
  try { stream?.destroy(); } catch { /* 销毁异常不得逃出结束路径 */ }
}

// ---- 单次请求的全部结束入口汇合；保留error接收器吸收迟到事件 ----
function sendResend(config, message, dependencies = {}) {
  const request = dependencies.request || https.request;
  const schedule = dependencies.setTimeout || setTimeout;
  const cancel = dependencies.clearTimeout || clearTimeout;
  return new Promise((resolve, reject) => {
    let done = false, req, response, timer;
    const finish = (error, result) => {
      if (done) return;
      done = true;
      cancel(timer);
      if (error) { safeDestroy(response); safeDestroy(req); reject(error); }
      else resolve(result);
    };
    const network = () => finish(new EmailDeliveryError('EMAIL_NETWORK'));
    const guarded = action => (...args) => {
      if (done) return;
      try { action(...args); } catch { network(); }
    };
    const onResponse = res => {
      // 即使请求已经结束，也必须接住该响应流的error。
      res.on('error', network);
      if (done) { safeDestroy(res); return; }
      response = res;
      let bytes = [], size = 0, ended = false;
      res.on('aborted', network);
      res.on('close', () => { if (!ended) network(); });
      res.on('data', guarded(chunk => {
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += data.length;
        if (size > 64 * 1024) return finish(new EmailDeliveryError('EMAIL_PROVIDER_RESPONSE', res.statusCode));
        bytes.push(data);
      }));
      res.on('end', guarded(() => {
        ended = true;
        if (res.complete === false) return network();
        try { finish(null, decode(res.statusCode, bytes)); }
        catch (error) { finish(error instanceof EmailDeliveryError ? error : new EmailDeliveryError('EMAIL_PROVIDER_RESPONSE')); }
        bytes = [];
      }));
    };
    try {
      timer = schedule(() => finish(new EmailDeliveryError('EMAIL_TIMEOUT')), config.timeoutMs);
      const headers = { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(message.body) };
      if (message.key !== undefined) headers['Idempotency-Key'] = message.key;
      req = request({ protocol: 'https:', hostname: 'api.resend.com', port: 443, path: '/emails', method: 'POST', agent: false, headers }, res => {
        try { onResponse(res); } catch { network(); }
      });
      req.on('error', network);
      req.on('close', () => { if (!response) network(); });
      req.end(message.body);
    } catch { network(); }
  });
}

module.exports = { sendResend };
