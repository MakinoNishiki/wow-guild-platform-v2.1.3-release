'use strict';
const { EventEmitter } = require('node:events');
const { createEmailService } = require('../../lib/email/index.cjs');

// ---- 离线Provider边界；运行此示例不会访问互联网或读取.env ----
function exampleRequest(options, callback) {
  const req = new EventEmitter();
  req.destroy = () => {};
  req.end = () => queueMicrotask(() => {
    const res = new EventEmitter();
    res.statusCode = 200; res.complete = true; res.destroy = () => {};
    callback(res);
    res.emit('data', Buffer.from('{"id":"49a3999c-0ce1-4ea6-ab68-afcd6dc2e794"}'));
    res.emit('end');
  });
  return req;
}

async function exampleNotice(email) {
  try {
    return await email.sendEmail({ to: 'reviewer@example.com', subject: '业务通知示例',
      html: '<p>这是一封已渲染的示例邮件。</p>', text: '这是一封已渲染的示例邮件。',
      from: { email: 'noreply@ddctl.com', name: 'DDCTL' }, idempotencyKey: 'example-notice/operation-001' });
  } catch (error) {
    return { status: 'failed', code: error.code, deliveryState: error.deliveryState };
  }
}

if (require.main === module) {
  const email = createEmailService({ env: { RESEND_API_KEY: 'offline-example-only' }, request: exampleRequest, logger: () => {} });
  exampleNotice(email).then(result => console.log(JSON.stringify(result)));
}
module.exports = { exampleNotice };
