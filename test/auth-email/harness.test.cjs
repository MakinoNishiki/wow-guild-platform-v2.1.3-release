const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { once } = require('node:events');
const { createCapture } = require('../../scripts/auth-email/capture.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { nativeErrorCode, isNativeRejection, runBaseline, safeResponseSummary } = require('../../scripts/auth-email/contracts.cjs');

async function command(socket, value) {
  const pending = once(socket, 'data');
  socket.write(value + '\r\n');
  return String((await pending)[0]);
}

test('raw native Auth wire error_code is distinct from numeric HTTP code', () => {
  assert.equal(nativeErrorCode({ status:400, data:{ code:400, error_code:'reauthentication_needed' } }), 'reauthentication_needed');
  assert.equal(nativeErrorCode({ status:400, data:{ code:400 } }), undefined);
  assert.equal(nativeErrorCode({ status:400, data:{ code:'reauthentication_needed' } }), 'reauthentication_needed');
});

test('rate limiting and server failures cannot pass an expected credential rejection', () => {
  assert.equal(isNativeRejection({ status:400, data:{ error_code:'current_password_required' } }, [400], ['current_password_required']), true);
  for (const status of [429,500,503]) {
    assert.equal(isNativeRejection({ status, data:{ error_code:'current_password_required' } }, [400], ['current_password_required']), false);
  }
});

test('baseline accepts the fixed native current_password_invalid rejection then proceeds to the valid update', async () => {
  const original = globalThis.fetch;
  let mailReads=0, logins=0;
  const sentinel = new Error('reached_valid_password_update');
  const session = 'fixture.' + Buffer.from(JSON.stringify({amr:[{method:'password'}]})).toString('base64url') + '.fixture';
  const response = (status,data) => ({status,headers:new Headers(),json:async()=>data});
  globalThis.fetch = async (url, options={}) => {
    const path = new URL(url).pathname;
    if (path === '/messages') return response(200,{messages:++mailReads === 1 ? [] : [{id:1,to:'req227-normal-1@example.test',raw:'Subject: fixture\r\n\r\n<p id="otp">012345</p>'}]});
    if (path === '/signup') return response(200,{});
    if (path === '/verify') return response(200,{access_token:'fixture-confirmation'});
    if (path === '/token') return ++logins === 1 ? response(400,{error_code:'email_not_confirmed'}) : response(200,{access_token:session});
    if (path === '/user') {
      const body=JSON.parse(options.body);
      if (!body.current_password) return response(400,{error_code:'current_password_required'});
      if (body.current_password === 'incorrect-fixture') return response(400,{error_code:'current_password_invalid'});
      throw sentinel;
    }
    throw new Error('unexpected_fixture_endpoint');
  };
  try { await assert.rejects(runBaseline(), error => error === sentinel); }
  finally { globalThis.fetch=original; }
});

test('HTTP diagnostics retain only safe endpoint status and known error code', () => {
  const summary=safeResponseSummary('/verify?token=synthetic-secret', {status:400,data:{error_code:'current_password_invalid',msg:'private body',access_token:'private-token'}});
  assert.deepEqual(summary,{name:'http_rejection',endpoint:'/verify',status:400,error_code:'current_password_invalid'});
  assert.equal(safeResponseSummary('/user',{status:500,data:{error_code:'private-unexpected-value'}}).error_code,'unknown_redacted');
});

test('SMTP fault mode records an actual rejection without storing mail', async () => {
  const capture = createCapture();
  await capture.listen(0, 0, '127.0.0.1');
  const base = `http://127.0.0.1:${capture.http.address().port}`;
  const socket = net.connect(capture.smtp.address().port, '127.0.0.1');
  try {
    await once(socket, 'data');
    await fetch(base + '/failure', { method:'POST' });
    await command(socket, 'EHLO localhost');
    await command(socket, 'MAIL FROM:<noreply@ddctl.com>');
    await command(socket, 'RCPT TO:<fault@example.test>');
    await command(socket, 'DATA');
    assert.match(await command(socket, 'Subject: fault\r\n\r\nfixture\r\n.'), /^451/);
    assert.equal((await (await fetch(base + '/health')).json()).rejected, 1);
    assert.equal(capture.messages.length, 0);
  } finally { socket.destroy(); await capture.close(); }
});

test('SMTP captures synthetic mail in memory and never relays', async () => {
  const capture = createCapture();
  await capture.listen(0, 0, '127.0.0.1');
  const socket = net.connect(capture.smtp.address().port, '127.0.0.1');
  try {
    await once(socket, 'data');
    assert.match(await command(socket, 'EHLO localhost'), /^250/);
    assert.match(await command(socket, 'MAIL FROM:<noreply@ddctl.com>'), /^250/);
    assert.match(await command(socket, 'RCPT TO:<sample@example.test>'), /^250/);
    assert.match(await command(socket, 'DATA'), /^354/);
    assert.match(await command(socket, 'Subject: isolated\r\n\r\nSample code 012345\r\n.'), /^250/);
    const response = await fetch(`http://127.0.0.1:${capture.http.address().port}/messages`);
    const data = await response.json();
    assert.equal(data.messages.length, 1);
    assert.equal(data.messages[0].to, 'sample@example.test');
    assert.match(data.messages[0].raw, /012345/);
    assert.equal((await fetch(`http://127.0.0.1:${capture.http.address().port}/health`)).status, 200);
  } finally { socket.destroy(); await capture.close(); }
});

test('capture rejects real recipient domains and unsupported relay/auth commands', async () => {
  const capture = createCapture();
  await capture.listen(0, 0, '127.0.0.1');
  const socket = net.connect(capture.smtp.address().port, '127.0.0.1');
  try {
    await once(socket, 'data');
    await command(socket, 'EHLO localhost');
    await command(socket, 'MAIL FROM:<noreply@ddctl.com>');
    assert.match(await command(socket, 'RCPT TO:<real@example.com>'), /^550/);
    assert.match(await command(socket, 'AUTH LOGIN'), /^502/);
    assert.match(await command(socket, 'DATA'), /^503/);
    assert.equal(capture.messages.length, 0);
  } finally { socket.destroy(); await capture.close(); }
});

test('template server refuses traversal and exposes only manifest slots', async () => {
  const capture = createCapture();
  await capture.listen(0, 0, '127.0.0.1');
  const base = `http://127.0.0.1:${capture.http.address().port}`;
  try {
    assert.equal((await fetch(base + '/.env')).status, 404);
    assert.equal((await fetch(base + '/templates/%2e%2e%2fserver.js')).status, 404);
    assert.equal((await fetch(base + '/templates/confirmation.html')).status, 200);
    assert.match(await (await fetch(base + '/templates/confirmation.html')).text(), /\{\{ \.Token \}\}/);
  } finally { await capture.close(); }
});

test('four versioned templates preserve independent OTP and notification contracts', () => {
  const root = path.resolve(__dirname, '../../auth-email');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.from.name, '魔兽管家');
  assert.equal(manifest.templates.length, 4);
  for (const item of manifest.templates) {
    const html = fs.readFileSync(path.join(root, 'templates', item.file), 'utf8');
    assert.equal(createHash('sha256').update(html).digest('hex'), item.sha256);
    assert.match(item.subject, /^【魔兽管家】/);
    assert.doesNotMatch(html, /<script|https?:\/\/|\.Data|\.Email|\.TokenHash/);
    if (item.slot === 'PASSWORD_CHANGED_NOTIFICATION') {
      assert.doesNotMatch(html, /\.Token|10分钟/);
      assert.match(html, /id="notice"/);
    } else {
      assert.match(html, /\{\{ \.Token \}\}/);
      assert.match(html, /10分钟/);
    }
  }
});
