import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as forgotPasswordPost } from '../app/api/auth/forgot-password/route.js';
import { isPasswordResetConfigured } from '../lib/db.js';

test('Password reset: fails closed when AUTH_SECRET is absent or too short', async () => {
  const previousSecret = process.env.AUTH_SECRET;
  const previousDatabaseUrl = process.env.DATABASE_URL;

  try {
    delete process.env.AUTH_SECRET;
    delete process.env.DATABASE_URL;
    assert.equal(isPasswordResetConfigured(), false);

    const response = await forgotPasswordPost(
      new Request('http://localhost:3000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-real-ip': '198.51.100.201' },
        body: JSON.stringify({ action: 'request', email: 'student@example.com' }),
      })
    );

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      ok: false,
      error: 'Password reset is not configured.',
    });

    process.env.AUTH_SECRET = 'too-short';
    assert.equal(isPasswordResetConfigured(), false);

    process.env.AUTH_SECRET = 'REPLACE_WITH_64_CHAR_RANDOM_HEX_SECRET';
    assert.equal(isPasswordResetConfigured(), false);
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
