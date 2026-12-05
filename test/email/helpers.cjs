'use strict';
const { EventEmitter } = require('node:events');
const ID = '49a3999c-0ce1-4ea6-ab68-afcd6dc2e794';
const ENV = { RESEND_API_KEY: 'unit-test-only-secret' };
const MESSAGE = { to: 'reader@example.com', subject: '通知', text: '正文' };

// ---- 只替换网络边界；所有校验、编排与响应处理均走真实模块 ----
function fakeRequest(status = 200, body = { id: ID }, action) {
  const calls = [];
  const request = (options, callback) => {
    const req = new EventEmitter();
    req.destroy = () => { req.destroyed = true; };
    req.end = payload => {
      calls.push({ options, payload });
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = status;
        res.complete = true;
        res.destroy = () => { res.destroyed = true; };
        if (action) return action({ req, res, callback });
        callback(res);
        res.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
        res.emit('end');
        res.emit('close');
      });
    };
    return req;
  };
  return { request, calls };
}
module.exports = { ID, ENV, MESSAGE, fakeRequest };
