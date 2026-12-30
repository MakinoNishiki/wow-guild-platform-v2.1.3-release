const { test } = require('node:test');
const assert = require('node:assert/strict');
const { templateResponse } = require('../../lib/auth-email/templates.cjs');
test('模板只公开清单中的固定版本 URL，校验指纹并提供不可变缓存', () => {
  const result = templateResponse('/auth-email/req227-v1/confirmation.html','GET');
  assert.equal(result.status,200);
  assert.match(result.headers['Cache-Control'],/immutable/);
  assert.match(result.body.toString(),/\{\{ \.Token \}\}/);
  assert.equal(templateResponse('/auth-email/templates/confirmation.html','GET').status,404);
  assert.equal(templateResponse('/auth-email/req227-v1/manifest.json','GET').status,404);
  assert.equal(templateResponse('/auth-email/req227-v1/../manifest.json','GET').status,404);
  assert.equal(templateResponse('/auth-email/req227-v1/recovery.html','POST').status,405);
  assert.equal(templateResponse('/index.html','GET'),null);
});

test('清单中每个邮件模板按 LF 原文提供，GET 和 HEAD 使用同一指纹', () => {
  const {createHash} = require('node:crypto');
  const {templates, version} = require('../../auth-email/manifest.json');
  for (const {file, sha256} of templates) {
    const url = '/auth-email/' + version + '/' + file;
    const get = templateResponse(url, 'GET');
    const head = templateResponse(url, 'HEAD');
    assert.equal(get.status, 200, file);
    assert.equal(head.status, 200, file);
    assert.equal(head.body, undefined);
    assert.equal(get.body.includes(13), false, file);
    assert.equal(createHash('sha256').update(get.body).digest('hex'), sha256);
    assert.equal(get.headers.ETag, '"'+sha256+'"');
    assert.equal(head.headers.ETag, get.headers.ETag);
  }
});

test('固定版本文件内容漂移时拒绝投递模板，不能沿用 immutable 缓存', () => {
  const fs = require('node:fs'), original = fs.readFileSync;
  fs.readFileSync = function(file,...args) {
    if (String(file).endsWith('confirmation.html')) return Buffer.from('tampered synthetic template');
    return original.call(this,file,...args);
  };
  try {
    const result = templateResponse('/auth-email/req227-v1/confirmation.html','GET');
    assert.equal(result.status,503);
    assert.equal(result.headers['Cache-Control'],'no-store');
  } finally { fs.readFileSync = original; }
});
