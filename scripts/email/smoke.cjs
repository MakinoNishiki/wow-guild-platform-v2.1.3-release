'use strict';
const { createEmailService } = require('../../lib/email/index.cjs');

// ---- 标志只是防误触门槛；运行前必须已有人工授权记录 ----
async function runSmoke({ args = process.argv.slice(2), env = process.env, write = row => console.log(JSON.stringify(row)),
  createService = createEmailService } = {}) {
  if (args.length !== 1 || args[0] !== '--send-authorized') {
    write({ code: 'EMAIL_SMOKE_AUTHORIZATION_REQUIRED' });
    return 2;
  }
  const fields = ['EMAIL_SMOKE_TO', 'EMAIL_SMOKE_SUBJECT', 'EMAIL_SMOKE_TEXT', 'EMAIL_SMOKE_IDEMPOTENCY_KEY'];
  if (fields.some(field => typeof env[field] !== 'string' || !env[field].trim())) {
    write({ code: 'EMAIL_SMOKE_INPUT_REQUIRED' });
    return 2;
  }
  try {
    const email = createService({ env, logger: () => {} });
    const result = await email.sendEmail({ to: env.EMAIL_SMOKE_TO, subject: env.EMAIL_SMOKE_SUBJECT,
      text: env.EMAIL_SMOKE_TEXT, idempotencyKey: env.EMAIL_SMOKE_IDEMPOTENCY_KEY });
    write(result);
    return 0;
  } catch (error) {
    const { EmailDeliveryError } = require('../../lib/email/index.cjs');
    write(error instanceof EmailDeliveryError ? { code: error.code, deliveryState: error.deliveryState, retryable: error.retryable }
      : { code: 'EMAIL_SMOKE_FAILED' });
    return 1;
  }
}

if (require.main === module) {
  runSmoke().then(code => { process.exitCode = code; }).catch(() => {
    console.log(JSON.stringify({ code: 'EMAIL_SMOKE_FAILED' }));
    process.exitCode = 1;
  });
}
module.exports = { runSmoke };
