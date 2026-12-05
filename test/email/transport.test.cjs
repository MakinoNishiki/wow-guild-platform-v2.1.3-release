'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createEmailService } = require('../../lib/email/index.cjs');
const { ID, ENV, MESSAGE, fakeRequest } = require('./helpers.cjs');

const cases = [
  [401, 'validation_error', '', 'EMAIL_PROVIDER_AUTH', false, 'rejected'],
  [403, 'restricted_api_key', '', 'EMAIL_PROVIDER_AUTH', false, 'rejected'],
  [403, 'suspended_api_key', '', 'EMAIL_PROVIDER_AUTH', false, 'rejected'],
  [403, 'invalid_permission', '', 'EMAIL_PROVIDER_PERMISSION', false, 'rejected'],
  [403, 'validation_error', 'The `ddctl.com` domain is not verified. Please, add and verify your domain.', 'EMAIL_DOMAIN_UNVERIFIED', false, 'rejected'],
  [403, 'validation_error', 'You can only send testing emails to your own email address. please verify a domain at resend.com/domains', 'EMAIL_DOMAIN_UNVERIFIED', false, 'rejected'],
  [403, 'unknown', '', 'EMAIL_PROVIDER_REJECTED', false, 'rejected'],
  [400, 'validation_error', '', 'EMAIL_PROVIDER_REJECTED', false, 'rejected'],
  [422, 'missing_required_field', '', 'EMAIL_PROVIDER_REJECTED', false, 'rejected'],
  [409, 'invalid_idempotent_request', '', 'EMAIL_IDEMPOTENCY_CONFLICT', false, 'rejected'],
  [409, 'concurrent_idempotent_requests', '', 'EMAIL_IDEMPOTENCY_BUSY', true, 'unknown'],
  [409, 'unknown', '', 'EMAIL_PROVIDER_REJECTED', false, 'rejected'],
  [429, 'rate_limit_exceeded', '', 'EMAIL_RATE_LIMIT', true, 'rejected'],
  [429, 'daily_quota_exceeded', '', 'EMAIL_DAILY_QUOTA', false, 'rejected'],
  [429, 'monthly_quota_exceeded', '', 'EMAIL_MONTHLY_QUOTA', false, 'rejected'],
  [429, 'unknown', '', 'EMAIL_LIMIT_UNKNOWN', false, 'rejected'],
  [500, 'application_error', '', 'EMAIL_PROVIDER_UNAVAILABLE', true, 'unknown'],
  [503, 'service_unavailable', '', 'EMAIL_PROVIDER_UNAVAILABLE', true, 'unknown'],
  [302, '', '', 'EMAIL_PROVIDER_RESPONSE', false, 'unknown'],
  [418, '', '', 'EMAIL_PROVIDER_RESPONSE', false, 'unknown'],
];
cases.forEach(([status, name, message, code, retryable, deliveryState]) => {
  test(`错误映射 ${status} ${name}`, async () => {
    const logs = [];
    const wire = fakeRequest(status, { name, message: message || 'reader@example.com secret-body private-key' });
    const service = createEmailService({ env: ENV, request: wire.request, logger: row => logs.push(row) });
    await assert.rejects(service.sendEmail(MESSAGE), error => {
      assert.equal(error.name, 'EmailDeliveryError');
      assert.equal(error.code, code);
      assert.equal(error.httpStatus, status);
      assert.equal(error.deliveryState, deliveryState);
      assert.equal(error.retryable, retryable);
      assert.equal(error.cause, undefined);
      const output = JSON.stringify({ error, logs });
      for (const secret of ['reader@example.com', 'secret-body', 'private-key']) assert.equal(output.includes(secret), false);
      return true;
    });
    assert.equal(wire.calls.length, 1);
    assert.equal(logs.length, 1);
  });
});

for (const [status, code, retryable] of [[401, 'EMAIL_PROVIDER_AUTH', false], [403, 'EMAIL_PROVIDER_REJECTED', false],
  [429, 'EMAIL_LIMIT_UNKNOWN', false], [500, 'EMAIL_PROVIDER_UNAVAILABLE', true], [503, 'EMAIL_PROVIDER_UNAVAILABLE', true]]) {
  test(`非JSON错误响应仍使用HTTP状态安全分类 ${status}`, async () => {
    const wire = fakeRequest(status, '<html>private-key reader@example.com</html>');
    const service = createEmailService({ env: ENV, request: wire.request, logger: () => {} });
    await assert.rejects(service.sendEmail(MESSAGE), { code, retryable, httpStatus: status });
  });
}

for (const body of ['{broken', '', {}, { id: 'reader@example.com' }, { id: '\n' }, { id: ENV.RESEND_API_KEY }, { id: 'x'.repeat(70000) }]) {
  test(`坏响应和不安全ID拒绝 ${JSON.stringify(body).slice(0, 40)}`, async () => {
    const wire = fakeRequest(200, body);
    const service = createEmailService({ env: ENV, request: wire.request, logger: () => {} });
    await assert.rejects(service.sendEmail(MESSAGE), { code: 'EMAIL_PROVIDER_RESPONSE', deliveryState: 'unknown' });
  });
}

for (const failure of ['request-throw', 'end-throw', 'request-error', 'request-close', 'response-error', 'aborted', 'close', 'incomplete', 'data-throw']) {
  test(`传输异常受控且迟到事件安全 ${failure}`, async () => {
    let req, res, callback;
    const logs = [];
    const wire = fakeRequest(200, null, state => {
      ({ req, res, callback } = state);
      if (failure === 'request-error') return req.emit('error', Error('private-key'));
      if (failure === 'request-close') return req.emit('close');
      callback(res);
      if (failure === 'response-error') return res.emit('error', Error('private-key'));
      if (failure === 'aborted') return res.emit('aborted');
      if (failure === 'close') return res.emit('close');
      if (failure === 'data-throw') return res.emit('data', { toString() { throw Error('private-key'); } });
      res.complete = false;
      res.emit('end');
    });
    let request = wire.request;
    if (failure === 'request-throw') request = () => { throw Error('private-key'); };
    if (failure === 'end-throw') request = () => {
      req = new EventEmitter(); req.destroy = () => {};
      req.end = () => { throw Error('private-key'); }; return req;
    };
    const service = createEmailService({ env: ENV, request, logger: row => logs.push(row) });
    await assert.rejects(service.sendEmail(MESSAGE), { code: 'EMAIL_NETWORK', deliveryState: 'unknown' });
    assert.equal(logs.length, 1);
    if (req) req.emit('error', Error('late'));
    if (res && !failure.startsWith('request-')) res.emit('error', Error('late'));
    if (callback) {
      const late = new EventEmitter(); late.destroy = () => {};
      callback(late); late.emit('error', Error('late'));
    }
    assert.equal(logs.length, 1);
  });
}

for (const phase of ['connect', 'body']) test(`硬截止覆盖${phase}且销毁/清理/单次结束`, async () => {
  let expire, cleared = 0, req, res, callback;
  const logs = [];
  const request = (options, cb) => {
    callback = cb;
    req = new EventEmitter(); req.destroy = () => { req.destroyed = true; };
    req.end = () => {
      if (phase !== 'body') return;
      res = new EventEmitter(); res.destroy = () => { res.destroyed = true; };
      res.statusCode = 200; cb(res); res.emit('data', Buffer.from('{'));
    };
    return req;
  };
  const service = createEmailService({ env: ENV, request, logger: row => logs.push(row),
    setTimeout: (fn, delay) => { assert.equal(delay, 10000); expire = fn; return 123; },
    clearTimeout: timer => { assert.equal(timer, 123); cleared++; } });
  const pending = service.sendEmail(MESSAGE);
  expire();
  await assert.rejects(pending, { code: 'EMAIL_TIMEOUT', deliveryState: 'unknown' });
  assert.equal(req.destroyed, true);
  if (res) assert.equal(res.destroyed, true);
  assert.equal(cleared, 1);
  req.emit('error', Error('late'));
  const late = new EventEmitter(); late.destroy = () => { late.destroyed = true; };
  callback(late); late.emit('error', Error('late'));
  assert.equal(late.destroyed, true);
  assert.equal(logs.length, 1);
});

test('真实Node流提前断开后进程继续运行，不只验证EventEmitter替身', async t => {
  const http = require('node:http');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Length': '200' });
    res.write('{');
    setImmediate(() => res.destroy());
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (options, callback) => http.request({ hostname: '127.0.0.1', port: server.address().port,
    method: 'POST', path: '/', headers: options.headers }, callback);
  const service = createEmailService({ env: ENV, request, logger: () => {} });
  await assert.rejects(service.sendEmail(MESSAGE), { code: 'EMAIL_NETWORK', deliveryState: 'unknown' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(1 + 1, 2);
});

test('同键同内容交供应商替身处理，冲突不换键、无键不自动生成', async () => {
  const seen = new Map();
  const keys = [];
  const wire = fakeRequest(200, null, ({ req, res, callback }) => {
    const call = wire.calls.at(-1), key = call.options.headers['Idempotency-Key'];
    keys.push(key);
    const conflict = key && seen.has(key) && seen.get(key) !== call.payload;
    if (key) seen.set(key, call.payload);
    res.statusCode = conflict ? 409 : 200;
    callback(res);
    res.emit('data', Buffer.from(JSON.stringify(conflict ? { name: 'invalid_idempotent_request' } : { id: ID })));
    res.emit('end');
  });
  const service = createEmailService({ env: ENV, request: wire.request, logger: () => {} });
  const input = { ...MESSAGE, idempotencyKey: 'business/1' };
  assert.deepEqual(await service.sendEmail(input), await service.sendEmail(input));
  await assert.rejects(service.sendEmail({ ...input, subject: '变更' }), { code: 'EMAIL_IDEMPOTENCY_CONFLICT' });
  await service.sendEmail(MESSAGE);
  assert.deepEqual(keys, ['business/1', 'business/1', 'business/1', undefined]);
});

test('成功后迟到error不推翻结果，真实timer清理且不输出第二条日志', async () => {
  let req, res, callback;
  const logs = [];
  let cleared = 0;
  const wire = fakeRequest(200, null, state => {
    ({ req, res, callback } = state);
    callback(res);
    res.emit('data', Buffer.from(JSON.stringify({ id: ID })));
    res.emit('end');
  });
  const service = createEmailService({ env: ENV, request: wire.request, logger: row => logs.push(row),
    clearTimeout: timer => { cleared++; clearTimeout(timer); } });
  assert.equal((await service.sendEmail(MESSAGE)).status, 'accepted');
  req.emit('error', Error('late')); res.emit('error', Error('late')); res.emit('close');
  assert.equal(logs.length, 1);
  assert.equal(logs[0].outcome, 'accepted');
  assert.equal(cleared, 1);
});
