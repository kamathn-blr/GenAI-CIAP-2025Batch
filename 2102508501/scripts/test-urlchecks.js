const { checkUrl } = require('../api/_lib/urlChecks');

const tests = [
  ['https://www.microsoft.com', []],
  ['https://login.microsoft.com/signin', []],
  ['http://paypa1-secure-login.xyz/verify', ['lookalike_domain', 'suspicious_tld', 'no_https']],
  ['http://192.168.1.10/login', ['ip_address_host', 'no_https']],
  ['https://google.com@evil.com/login', ['at_symbol']],
  ['https://paypal.secure-login.xyz/account', ['brand_in_subdomain', 'suspicious_tld']]
];

let failed = false;
tests.forEach(([input, expected]) => {
  const findings = checkUrl(input);
  const rules = findings.filter((finding) => finding.severity !== 'info').map((finding) => finding.rule);
  console.log(`\n${input}\n`, findings);
  const missing = expected.filter((rule) => !rules.includes(rule));
  if (missing.length || (expected.length === 0 && rules.length)) {
    failed = true;
    console.error(`FAIL: expected ${expected.join(', ') || 'no findings'}, got ${rules.join(', ') || 'no findings'}`);
  }
});

if (failed) process.exit(1);
console.log('\nAll URL check tests passed.');
