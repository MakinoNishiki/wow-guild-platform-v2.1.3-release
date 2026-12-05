'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ID, ENV, MESSAGE, fakeRequest } = require('./helpers.cjs');
const { createEmailService } = require('../../lib/email/index.cjs');

function setup(env = ENV) {
  const wire = fakeRequest();
  const logs = [];
  const service = createEmailService({ env, request: wire.request, logger: log => logs.push(log) });
  return { ...wire, logs, service };
}

test('默认发件人、协议和受理结果正确，正文换行保留', async () => {
  const { service, calls, logs } = setup();
  const result = await service.sendEmail({ ...MESSAGE, html: '<p>正文</p>', text: 'a\nb' });
  assert.deepEqual(result, { provider: 'resend', status: 'accepted', messageId: ID });
  const { options, payload } = calls[0];
  assert.equal(options.hostname, 'api.resend.com');
  assert.equal(options.path, '/emails');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer unit-test-only-secret');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.equal(options.headers['Idempotency-Key'], undefined);
  assert.deepEqual(JSON.parse(payload), {
    from: 'DDCTL <noreply@ddctl.com>', to: ['reader@example.com'], subject: '通知', text: 'a\nb', html: '<p>正文</p>',
  });
  assert.equal(logs.length, 1);
  assert.equal(logs[0].messageId, ID);
});

test('规范化不改变收件人顺序/大小写，支持覆盖from及精确幂等键', async () => {
  const { service, calls } = setup();
  await service.sendEmail({ ...MESSAGE, to: [' A@example.com ', 'a@example.com'],
    from: { email: ' sender@ddctl.com ' }, idempotencyKey: 'event/operation-1' });
  const sent = JSON.parse(calls[0].payload);
  assert.deepEqual(sent.to, ['A@example.com', 'a@example.com']);
  assert.equal(sent.from, 'sender@ddctl.com');
  assert.equal(calls[0].options.headers['Idempotency-Key'], 'event/operation-1');
  await service.sendEmail({ ...MESSAGE, from: { email: 'sender@ddctl.com', name: '运营' } });
  assert.equal(JSON.parse(calls[1].payload).from, '运营 <sender@ddctl.com>');
});

test('带地址语法标点的显示名正确引用，不变成多个发件人', async () => {
  const { service, calls } = setup();
  await service.sendEmail({ ...MESSAGE, from: { email: 'sender@ddctl.com', name: 'DDCTL, Ops;Team' } });
  assert.equal(JSON.parse(calls[0].payload).from, '"DDCTL, Ops;Team" <sender@ddctl.com>');
  const custom = setup({ ...ENV, EMAIL_FROM_NAME: 'DDCTL (通知)' });
  await custom.service.sendEmail(MESSAGE);
  assert.equal(JSON.parse(custom.calls[0].payload).from, '"DDCTL (通知)" <noreply@ddctl.com>');
  await service.sendEmail({ ...MESSAGE, from: { email: 'sender@ddctl.com', name: 'Ops\\' } });
  assert.equal(JSON.parse(calls[1].payload).from, '"Ops\\\\" <sender@ddctl.com>');
});

for (const patch of [
  { RESEND_API_KEY: undefined }, { RESEND_API_KEY: '' }, { RESEND_API_KEY: '\nsecret' },
  { EMAIL_FROM_ADDRESS: '' }, { EMAIL_FROM_ADDRESS: '\nnoreply@ddctl.com' },
  { EMAIL_FROM_NAME: '' }, { EMAIL_FROM_NAME: 'DDCTL\t' },
  ...['', '999', '30001', '1.2', 'NaN', '-1', ' 1000'].map(EMAIL_TIMEOUT_MS => ({ EMAIL_TIMEOUT_MS })),
]) test(`配置错误零请求 ${JSON.stringify(patch)}`, async () => {
  const { service, calls } = setup({ ...ENV, ...patch });
  await assert.rejects(service.sendEmail(MESSAGE), { code: 'EMAIL_CONFIG', deliveryState: 'not_sent', retryable: false });
  assert.equal(calls.length, 0);
});

test('创建零请求、实例捕获配置快照，覆盖默认地址和名称', async () => {
  const env = { ...ENV, EMAIL_FROM_ADDRESS: 'service@ddctl.com', EMAIL_FROM_NAME: '通知', EMAIL_TIMEOUT_MS: '1000' };
  const { service, calls } = setup(env);
  assert.equal(calls.length, 0);
  env.EMAIL_FROM_ADDRESS = 'other@ddctl.com';
  await service.sendEmail(MESSAGE);
  assert.equal(JSON.parse(calls[0].payload).from, '通知 <service@ddctl.com>');
});

const invalid = [
  null, [], { ...MESSAGE, extra: true }, { ...MESSAGE, to: [] }, { ...MESSAGE, to: Array(51).fill('a@example.com') },
  ...['a', 'a@localhost', 'a@-example.com', '名@example.com', 'Name <a@example.com>', 'a@example.com,b@example.com',
    '\na@example.com', 'a@example.com\r', 'a@example.com\t', 'a@example.com\u0085'].map(to => ({ ...MESSAGE, to })),
  ...['', ' '.repeat(3), 'x'.repeat(201), '\nhello', 'hello\r'].map(subject => ({ ...MESSAGE, subject })),
  { ...MESSAGE, text: undefined }, { ...MESSAGE, text: '' }, { ...MESSAGE, html: '' }, { ...MESSAGE, text: 'a\0b' },
  ...['', 'a b', 'a\n', 'x'.repeat(257)].map(idempotencyKey => ({ ...MESSAGE, idempotencyKey })),
  ...[null, { email: 'bad' }, { email: 'a@example.com', name: '\nDDCTL' },
    { email: 'a@example.com', name: '<x>' }, { email: 'a@example.com', name: 'x'.repeat(101) },
    { email: 'a@example.com', unknown: true }].map(from => ({ ...MESSAGE, from })),
];
invalid.forEach((message, i) => test(`非法输入发送前拒绝 ${i}`, async () => {
  const { service, calls } = setup();
  await assert.rejects(service.sendEmail(message), { code: 'EMAIL_VALIDATION', deliveryState: 'not_sent' });
  assert.equal(calls.length, 0);
}));

test('HTML单独/纯文本单独/50收件人/200字符标题可用', async () => {
  const { service, calls } = setup();
  const { text, ...htmlOnly } = MESSAGE;
  await service.sendEmail({ ...htmlOnly, html: '<p>ok</p>' });
  await service.sendEmail({ ...MESSAGE, to: Array(50).fill('a@example.com'), subject: 'x'.repeat(200) });
  assert.equal(JSON.parse(calls[0].payload).text, undefined);
  assert.equal(JSON.parse(calls[1].payload).to.length, 50);
});

test('按UTF-8序列化字节限制正文而非字符数', async () => {
  const { service, calls } = setup();
  await assert.rejects(service.sendEmail({ ...MESSAGE, text: '中'.repeat(350000) }), { code: 'EMAIL_VALIDATION' });
  assert.equal(calls.length, 0);
  const base = { from: 'DDCTL <noreply@ddctl.com>', to: ['reader@example.com'], subject: '通知', text: '' };
  const length = 1024 * 1024 - Buffer.byteLength(JSON.stringify(base));
  await service.sendEmail({ ...MESSAGE, text: 'x'.repeat(length) });
  assert.equal(Buffer.byteLength(calls[0].payload), 1024 * 1024);
  await assert.rejects(service.sendEmail({ ...MESSAGE, text: 'x'.repeat(length + 1) }), { code: 'EMAIL_VALIDATION' });
});

test('安全日志不含私密输入，logger抛错不影响结果', async () => {
  const { service, logs } = setup();
  await service.sendEmail({ ...MESSAGE, idempotencyKey: 'private-operation' });
  const serialized = JSON.stringify(logs);
  for (const secret of ['reader@example.com', '通知', '正文', ENV.RESEND_API_KEY, 'private-operation', 'noreply@ddctl.com']) {
    assert.equal(serialized.includes(secret), false);
  }
  const wire = fakeRequest();
  const broken = createEmailService({ env: ENV, request: wire.request, logger: () => { throw Error('secret'); } });
  assert.equal((await broken.sendEmail(MESSAGE)).status, 'accepted');
});
