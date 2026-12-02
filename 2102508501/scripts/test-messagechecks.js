const { checkMessage } = require('../api/_lib/messageChecks');

const tests = [
  ['Hi, lunch at 1pm tomorrow?', []],
  ['Dear customer, your account will be closed within 24 hours. Verify now and enter your password at http://bit.ly/abc', ['generic_greeting', 'urgency_language', 'credential_request', 'shortened_link']],
  ['From: support@paypal.com\nClick here to confirm: https://paypal-verify.example.net/login', ['sender_domain_mismatch']],
  ['From: support@paypal.com\nSee your receipt: https://www.paypal.com/receipt', []],
  ['Congratulations! Pay a processing fee in gift cards to claim your prize', ['payment_request']]
];

let failed = false;
tests.forEach(([input, expected]) => {
  const findings = checkMessage(input);
  const rules = findings.map((finding) => finding.rule);
  console.log(`\n${input}\n`, findings);
  const missing = expected.filter((rule) => !rules.includes(rule));
  const unexpected = expected.length === 0 && rules.length;
  if (missing.length || unexpected) {
    failed = true;
    console.error(`FAIL: expected ${expected.join(', ') || 'no findings'}, got ${rules.join(', ') || 'no findings'}`);
  }
});

if (failed) process.exit(1);
console.log('\nAll message check tests passed.');
