'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');

test('真实本机HTTP主站加载、公开配置不增字段、服务源码和发送路径不开放', async t => {
  const originalCreate = http.createServer, originalRead = fs.readFileSync;
  let server;
  // ---- 避免现有server读取本机.env；直接启动其HTTP处理器而非预热任务 ----
  fs.readFileSync = function(file, ...args) {
    if (String(file).endsWith('.env')) throw Error('test does not load credentials');
    return originalRead.call(this, file, ...args);
  };
  http.createServer = function(...args) { server = originalCreate(...args); return server; };
  Object.assign(process.env, { COZE_SUPABASE_URL: 'https://supabase.invalid', COZE_SUPABASE_ANON_KEY: 'synthetic-anon',
    RESEND_API_KEY: 'should-not-leak' });
  try { require('../../server.js'); } finally { http.createServer = originalCreate; fs.readFileSync = originalRead; }
  delete process.env.RESEND_API_KEY;
  const { createEmailService } = require('../../lib/email/index.cjs');
  await assert.rejects(createEmailService({ env: {}, logger: () => {} }).sendEmail({}), { code: 'EMAIL_CONFIG' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<html/);
  process.env.RESEND_API_KEY = 'should-not-leak';
  const config = await (await fetch(base + '/api/supabase-config')).json();
  assert.deepEqual(config, { url: 'https://supabase.invalid', anonKey: 'synthetic-anon' });
  for (const file of ['/.env', '/lib/email/index.cjs', '/scripts/email/smoke.cjs', '/test/email/service.test.cjs']) {
    assert.equal((await fetch(base + file)).status, 404, file);
  }
  const response = await fetch(base + '/api/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 405);
});
