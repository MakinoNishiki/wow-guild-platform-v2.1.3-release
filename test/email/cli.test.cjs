'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const { runSmoke } = require('../../scripts/email/smoke.cjs');
const { createEmailService } = require('../../lib/email/index.cjs');
const { fakeRequest, ENV, ID } = require('./helpers.cjs');
const run = (file, args = [], env = {}) => spawnSync(process.execPath, [path.join(root, file), ...args], {
  cwd: root, env: { ...process.env, RESEND_API_KEY: 'must-not-use-this-key', ...env }, encoding: 'utf8', timeout: 5000,
});

test('显式授权路径用替身服务验证仅一封及安全输出，不执行真实发送', async () => {
  const wire = fakeRequest();
  const rows = [];
  const env = { ...ENV, EMAIL_SMOKE_TO: 'only@example.com', EMAIL_SMOKE_SUBJECT: '私密标题',
    EMAIL_SMOKE_TEXT: '私密正文', EMAIL_SMOKE_IDEMPOTENCY_KEY: 'manual/1' };
  const exit = await runSmoke({ args: ['--send-authorized'], env, write: row => rows.push(row),
    createService: options => createEmailService({ ...options, request: wire.request }) });
  assert.equal(exit, 0);
  assert.equal(wire.calls.length, 1);
  assert.deepEqual(JSON.parse(wire.calls[0].payload).to, ['only@example.com']);
  assert.deepEqual(rows, [{ provider: 'resend', status: 'accepted', messageId: ID }]);
});

test('真实联调失败只输出安全错误，门槛拒绝时不创建服务', async () => {
  const rows = [];
  let created = 0;
  const createService = () => { created++; throw Error('private-key'); };
  await runSmoke({ args: [], env: {}, write: row => rows.push(row), createService });
  assert.equal(created, 0);
  const env = { EMAIL_SMOKE_TO: 'a@example.com', EMAIL_SMOKE_SUBJECT: 'x', EMAIL_SMOKE_TEXT: 'x', EMAIL_SMOKE_IDEMPOTENCY_KEY: 'op' };
  const exit = await runSmoke({ args: ['--send-authorized'], env, write: row => rows.push(row), createService });
  assert.equal(exit, 1);
  assert.equal(created, 1);
  assert.equal(JSON.stringify(rows).includes('private-key'), false);
});

test('真实脚本无授权标志时零发送，即使Key与收件人已存在', () => {
  const output = run('scripts/email/smoke.cjs', [], { EMAIL_SMOKE_TO: 'test@example.com' });
  assert.equal(output.status, 2);
  assert.match(output.stdout + output.stderr, /EMAIL_SMOKE_AUTHORIZATION_REQUIRED/);
  assert.equal((output.stdout + output.stderr).includes('must-not-use-this-key'), false);
});

test('授权标志存在但参数缺失仍拒绝，不访问网络', () => {
  const output = run('scripts/email/smoke.cjs', ['--send-authorized'], {
    EMAIL_SMOKE_TO: '', EMAIL_SMOKE_SUBJECT: '', EMAIL_SMOKE_TEXT: '', EMAIL_SMOKE_IDEMPOTENCY_KEY: '',
  });
  assert.equal(output.status, 2);
  assert.match(output.stdout + output.stderr, /EMAIL_SMOKE_INPUT_REQUIRED/);
});

test('导入脚本零副作用，离线业务示例可运行', () => {
  const imported = spawnSync(process.execPath, ['-e', "require('./scripts/email/smoke.cjs'); require('./scripts/email/example.cjs')"],
    { cwd: root, encoding: 'utf8', timeout: 5000 });
  assert.equal(imported.status, 0);
  assert.equal(imported.stdout, '');
  assert.equal(imported.stderr, '');
  const output = run('scripts/email/example.cjs');
  assert.equal(output.status, 0);
  assert.match(output.stdout, /accepted/);
  assert.equal(output.stdout.includes('must-not-use-this-key'), false);
});
