const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publicConfig, tokenDeadline } = require('../../lib/auth-email/config.cjs');

test('认证接入默认关闭，隔离模式只能连接 loopback 合成 Auth', () => {
  assert.deepEqual(publicConfig({}, 'https://auth.example.test'), { enabled:false });
  const env = { AUTH_EMAIL_MODE:'isolated' };
  assert.equal(publicConfig(env, 'https://production.example.test').enabled, false);
  assert.equal(publicConfig(env, 'http://127.0.0.1:18228').enabled, true);
  assert.equal(publicConfig(env, 'http://127.0.0.1.evil.test').enabled, false);
});

test('生产启用要求逐项人工门禁声明，公开配置不泄露服务端变量', () => {
  const env = { AUTH_EMAIL_MODE:'production', RESEND_API_KEY:'synthetic-secret' };
  assert.equal(publicConfig(env, 'https://auth.example.test').enabled, false);
  for (const key of ['LEGACY_OWNERSHIP','AUTH_ENTRYPOINTS','SESSION_BOUNDARIES','SMTP_AND_LIMITS']) {
    env['AUTH_EMAIL_APPROVED_' + key] = 'true';
  }
  const result = publicConfig(env, 'https://auth.example.test');
  assert.deepEqual(result, { enabled:true, otpLength:6, otpSeconds:600, resendSeconds:60 });
  assert.equal(publicConfig(env, 'http://auth.example.test').enabled, false);
});

test('Node 鉴权缓存不得超出 JWT exp，畸形或缺少期限不缓存', () => {
  const token = exp => 'e30.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.sig';
  assert.equal(tokenDeadline(token(110), 100000), 110000);
  assert.equal(tokenDeadline(token(200), 100000), 160000);
  assert.equal(tokenDeadline(token(99), 100000), 99000);
  assert.equal(tokenDeadline('opaque', 100000), 0);
  assert.equal(tokenDeadline(token('200'), 100000), 0);
});
