const { validateWebhookUrl, signPayload, verifySignature } = require('../api/_lib/webhook');

process.env.WEBHOOK_SECRET = 'test_secret';
let failed = false;
async function check(name, value) {
  const result = await value;
  console.log(`${result ? 'PASS' : 'FAIL'} ${name}`);
  if (!result) failed = true;
}

(async () => {
  await check('rejects HTTP', !(await validateWebhookUrl('http://example.com')).valid);
  await check('rejects localhost', !(await validateWebhookUrl('https://localhost/x')).valid);
  await check('rejects loopback', !(await validateWebhookUrl('https://127.0.0.1/x')).valid);
  await check('rejects link-local IP', !(await validateWebhookUrl('https://169.254.169.254/latest')).valid);
  await check('rejects URL credentials', !(await validateWebhookUrl('https://user:pass@example.com')).valid);
  // Avoid external DNS during this local unit test; production keeps this unset.
  process.env.ALLOW_PRIVATE_WEBHOOKS = 'true';
  await check('accepts HTTPS URL', (await validateWebhookUrl('https://example.com/hook')).valid);
  const body = '{"event":"test"}', timestamp = Math.floor(Date.now() / 1000);
  const signature = `t=${timestamp},v1=${signPayload(timestamp, body)}`;
  await check('verifies valid signature', verifySignature(signature, body));
  await check('rejects changed body', !verifySignature(signature, '{"event":"changed"}'));
  const old = timestamp - 301;
  await check('rejects old timestamp', !verifySignature(`t=${old},v1=${signPayload(old, body)}`, body));
  if (failed) process.exit(1);
})();
